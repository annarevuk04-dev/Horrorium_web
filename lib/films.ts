import "server-only";
import { getFilm } from "./catalog";
import { getTmdbFilm } from "./tmdb";
import type { Film } from "./types";

// У списках і щоденнику можуть бути фільми, яких у каталозі вже немає: наприклад, TMDB не вважає
// їх жахами. Такі фільми шукаємо на TMDB за тим самим id, щоб жоден запис не загубився.

const KNOWN_ID = /^(tt\d{7,10}|tmdb-\d{1,9})$/;
const MAX_LOOKUPS = 200; // щоб один запит не змусив нас тисячі разів звертатися до TMDB
const AT_ONCE = 10;

/** Фільм з каталогу, а якщо його там немає, то з TMDB. Id завжди той, за яким просили: до нього привʼязані записи. */
export async function findFilm(id: string): Promise<Film | null> {
  const film = getFilm(id) ?? (KNOWN_ID.test(id) ? await getTmdbFilm(id) : null);
  return film && { ...film, id };
}

/** Те саме для цілого списку. Порядок зберігається, а чого не знайшлося, того у відповіді немає. */
export async function findFilms(ids: string[]): Promise<Film[]> {
  const found = new Map<string, Film | null>();
  const lost = ids.filter((id) => !getFilm(id)).slice(0, MAX_LOOKUPS).values();
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (const id of lost) found.set(id, await findFilm(id));
  }));
  return ids.flatMap((id) => {
    const film = getFilm(id);
    return film ? { ...film, id } : (found.get(id) ?? []);
  });
}
