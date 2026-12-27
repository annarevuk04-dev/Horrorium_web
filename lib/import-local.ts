import type { Change, Library, Mark } from "./types";

// Переносить записи браузера в акаунт так, щоб нічого не загубилося.
// Коли той самий фільм є і там, і там, головний запис акаунта, а браузер лише доповнює те, чого в ньому бракує.

const FILM = /^(tt|tmdb-)\d{1,12}$/;
const MAX_NOTE = 2000;
const MAX_FILMS = 5000;

/** null, якщо обидві нотатки не вміщаються в одну: тоді запис лишається в браузері. */
function joinMarks(account: Mark, local: Mark): Mark | null {
  const status = account.status ?? local.status;
  // Якщо нотатка з браузера вже є в акаунті (перенесення обірвалося й повторилося), вдруге її не додаємо.
  const extra = local.note?.trim() && !account.note?.includes(local.note) ? local.note : undefined;
  const note = [account.note?.trim() && account.note, extra].filter(Boolean).join("\n\n") || undefined;
  if (note && note.length > MAX_NOTE) return null;
  return {
    status,
    vote: status === "seen" ? (account.vote ?? local.vote) : undefined,
    fear: account.fear ?? local.fear,
    note,
    at: account.at,
  };
}

/** change: що надіслати в акаунт. left: що перенести не можна, воно лишається в браузері. */
export function mergeLocal(account: Library, local: Library) {
  const library: Library = { ...account, marks: { ...account.marks }, lists: [...account.lists] };
  const left: Library = { marks: {}, lists: [], hideSeen: local.hideSeen };
  const change = { marks: {}, lists: {} } satisfies Change as Required<Pick<Change, "marks" | "lists">>;

  for (const [id, saved] of Object.entries(local.marks)) {
    const mark = { ...saved, at: Number.isSafeInteger(saved.at) ? saved.at : Date.now() };
    const before = account.marks[id];
    const joined = before ? joinMarks(before, mark) : mark;
    if (FILM.test(id) && joined) library.marks[id] = change.marks[id] = joined;
    else left.marks[id] = saved;
  }

  for (const list of local.lists) {
    // Списки з однаковою назвою стають одним.
    const at = library.lists.findIndex((item) => item.id === list.id || item.name.trim() === list.name.trim());
    const before = library.lists[at];
    const films = [...new Set([...(before?.films ?? []), ...list.films])];
    if (films.length > MAX_FILMS || !films.every((id) => FILM.test(id))) {
      left.lists.push(list);
      continue;
    }
    const next = { id: before?.id ?? list.id, name: before?.name ?? list.name, films };
    if (before) library.lists[at] = next;
    else library.lists.push(next);
    change.lists[next.id] = { name: next.name, films };
  }
  return { library, change, left };
}
