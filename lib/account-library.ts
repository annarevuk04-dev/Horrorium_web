import "server-only";
import { db } from "./db";
import type { Change, CustomList, Library, Mark } from "./types";

// Кожна позначка і кожен список це окремий рядок бази. Тому два пристрої, що змінюють різні фільми, не затирають роботу одне одного.
type Kind = "mark" | "list" | "setting";
type Row = { kind: Kind; key: string; data: unknown };

const FILM = /^(tt|tmdb-)\d{1,12}$/;
const LIST = /^[\w-]{1,64}$/;
const MAX_FILMS = 5000;
const MAX_ROWS = 20_000; // щоб один акаунт не зайняв усю безкоштовну базу

export async function readLibrary(user: string): Promise<Library> {
  const { rows } = await db!.query<Row>(
    "select kind, key, data from library_item where user_id = $1 order by created_at, key", [user]);
  const library: Library = { marks: {}, lists: [], hideSeen: false };
  for (const { kind, key, data } of rows) {
    if (kind === "mark") library.marks[key] = data as Mark;
    else if (kind === "list") library.lists.push({ id: key, ...(data as Omit<CustomList, "id">) });
    else if (key === "hideSeen") library.hideSeen = data === true;
  }
  return library;
}

export async function writeLibrary(user: string, rows: Row[]) {
  const kept = rows.filter((row) => row.data !== null);
  const gone = rows.filter((row) => row.data === null);
  const client = await db!.connect();
  try {
    await client.query("begin");
    if (gone.length) {
      await client.query(
        "delete from library_item where user_id = $1 and (kind, key) in (select * from unnest($2::text[], $3::text[]))",
        [user, gone.map((row) => row.kind), gone.map((row) => row.key)]);
    }
    if (kept.length) {
      await client.query(
        `insert into library_item (user_id, kind, key, data)
         select $1, * from unnest($2::text[], $3::text[], $4::jsonb[])
         on conflict (user_id, kind, key) do update set data = excluded.data, updated_at = now()`,
        [user, kept.map((row) => row.kind), kept.map((row) => row.key), kept.map((row) => JSON.stringify(row.data))]);
      const { rows: [{ count }] } = await client.query<{ count: number }>(
        "select count(*)::int as count from library_item where user_id = $1", [user]);
      if (count > MAX_ROWS) throw new RangeError("Забагато записів в акаунті");
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const optional = <T>(value: unknown, allowed: readonly T[]) => value === undefined || allowed.includes(value as T);

function toMark(value: unknown): Mark | null {
  if (!isObject(value)) return null;
  const { status, vote, fear, note, at } = value as Partial<Mark>;
  if (!optional(status, ["seen", "want"]) || !optional(vote, [1, -1]) || !optional(fear, [1, 2, 3, 4, 5])) return null;
  if (note !== undefined && (typeof note !== "string" || note.length > 2000)) return null;
  return Number.isSafeInteger(at) ? { status, vote, fear, note, at: at! } : null;
}

function toList(value: unknown): Omit<CustomList, "id"> | null {
  if (!isObject(value)) return null;
  const { name, films } = value as Partial<CustomList>;
  if (typeof name !== "string" || !name.trim() || name.length > 60) return null;
  if (!Array.isArray(films) || films.length > MAX_FILMS || !films.every((id) => typeof id === "string" && FILM.test(id))) return null;
  return { name, films };
}

/** Перетворює зміну з браузера на рядки бази. null, якщо в ній є щось незрозуміле: браузеру не довіряємо. */
export function parseChange(change: Change | unknown): Row[] | null {
  if (!isObject(change)) return null;
  const rows: Row[] = [];
  for (const [kind, group, key, parse] of [["mark", change.marks, FILM, toMark], ["list", change.lists, LIST, toList]] as const) {
    if (group === undefined) continue;
    if (!isObject(group)) return null;
    for (const [id, value] of Object.entries(group)) {
      const data = value === null ? null : parse(value);
      if (!key.test(id) || (value !== null && !data)) return null;
      rows.push({ kind, key: id, data });
    }
  }
  if (change.hideSeen !== undefined) {
    if (typeof change.hideSeen !== "boolean") return null;
    rows.push({ kind: "setting", key: "hideSeen", data: change.hideSeen });
  }
  return rows.length <= MAX_ROWS ? rows : null;
}
