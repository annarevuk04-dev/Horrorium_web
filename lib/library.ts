"use client";
import { useSyncExternalStore } from "react";
import { createSync, type Problem } from "./account-sync";
import { mergeLocal } from "./import-local";
import type { Change, CustomList, Library, Mark, Seed, Status, User } from "./types";

export type { Status };

// Без входу списки живуть у localStorage цього браузера, а після входу лише в акаунті.
// Записи браузера вхід не чіпає: перенести їх в акаунт пропонує ImportOffer, а доти після виходу вони знову на місці.

export type Account = "loading" | "guest" | "user" | "unavailable";
/** local: скільки записів лежить у цьому браузері окремо від акаунта. skipped: людина вирішила їх не переносити. */
type Session = { account: Account; problem: Problem; name: string; local: { marks: number; lists: number }; skipped: boolean };

const KEY = "horrorium:library";
const SKIP_KEY = "horrorium:import-skipped"; // id акаунта, до якого людина відмовилася переносити записи
const EMPTY: Library = { marks: {}, lists: [], hideSeen: false };

const REFRESH_AFTER = 30_000;

let state: Library | undefined;
const UNKNOWN: Session = { account: "loading", problem: null, name: "", local: { marks: 0, lists: 0 }, skipped: false };
let session = UNKNOWN;
let sync: ReturnType<typeof createSync> | undefined;
let connected: string | undefined;
let readAt = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function load(): Library {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return saved && typeof saved === "object" ? { ...EMPTY, ...saved } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function save(next: Library, change: Change) {
  if (!state) return;
  state = next;
  if (sync) sync.send(change);
  else {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Приватний режим або переповнене сховище: списки працюватимуть до закриття вкладки.
    }
  }
  notify();
}

function setSession(change: Partial<Session>) {
  session = { ...session, ...change };
  notify();
}

/** Викликає шапка сайту, щойно стало відомо, хто на сайті. "unavailable": акаунт є, але база не відповідає. */
export function connect(user: User | null | "unavailable") {
  const key = user === null ? "guest" : user === "unavailable" ? user : user.id;
  if (connected === key) return;
  connected = key;
  state = undefined;
  sync = undefined;
  if (user === null) {
    state = load();
    setSession({ account: "guest", problem: null });
  } else if (user === "unavailable") {
    setSession({ account: "unavailable", problem: null });
  } else {
    sync = createSync(user.id, (problem) => {
      if (session.problem !== problem) setSession({ problem });
    });
    setSession({ account: "loading", problem: null, name: user.name, ...inspectLocal(user.id) });
    refresh();
  }
}

/** Перечитує акаунт: на іншому пристрої могли зʼявитися нові записи. */
async function refresh() {
  const from = sync;
  if (!from?.idle()) return;
  readAt = Date.now();
  const fresh = await from.read();
  if (sync !== from) return;
  if (fresh) {
    state = fresh;
    setSession({ account: "user" });
  } else if (!state) setSession({ account: "unavailable" });
}

/** Повторна спроба після збою бази. */
export function reconnect() {
  if (!sync) return location.reload();
  setSession({ account: "loading" });
  refresh();
}

/** Чекає, доки все збережеться. false, якщо зберегти не вдалося. */
export async function saveNow() {
  for (let i = 0; i < 30 && sync && !sync.idle(); i++) {
    await sync.flush();
    if (session.problem) break;
    if (!sync.idle()) await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return sync?.idle() ?? true;
}

function onVisibility() {
  if (document.visibilityState === "hidden") sync?.flush();
  else if (state && Date.now() - readAt > REFRESH_AFTER) refresh();
}

function onUnload(event: BeforeUnloadEvent) {
  if (session.problem && sync && !sync.idle()) event.preventDefault();
}

function onStorage(event: StorageEvent) {
  // Зміни в сусідній вкладці теж підхоплюємо.
  if (event.key !== KEY || session.account !== "guest") return;
  state = load();
  notify();
}

function subscribe(listener: () => void) {
  if (!listeners.size) {
    window.addEventListener("storage", onStorage);
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("visibilitychange", onVisibility);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("beforeunload", onUnload);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

/** Доки списки невідомі, зміни не діють: save їх відкине. */
const current = () => state ?? EMPTY;
export const useSession = () => useSyncExternalStore(subscribe, () => session, () => UNKNOWN);

function inspectLocal(user: string) {
  const { marks, lists } = load();
  let skipped = false;
  try {
    skipped = localStorage.getItem(SKIP_KEY) === user;
  } catch {
    // Сховище закрите: тоді й переносити нічого.
  }
  return { local: { marks: Object.keys(marks).length, lists: lists.length }, skipped };
}

/** «Не переносити»: більше не питаємо цей акаунт, але в «Моїх списках» кнопка лишається. */
export function skipLocal() {
  try {
    localStorage.setItem(SKIP_KEY, connected ?? "");
  } catch {
    // Не запамʼятали: спитаємо наступного разу.
  }
  setSession({ skipped: true });
}

/** Переносить записи браузера в акаунт. У браузері стирає їх, лише коли база підтвердила запис. */
export async function moveLocal() {
  const to = sync;
  if (!to || !(await saveNow())) return false;
  const fresh = await to.read();
  if (!fresh || sync !== to) return false;
  const { library, change, left } = mergeLocal(fresh, load());
  if (!(await to.push(change))) return false;
  const rest = Object.keys(left.marks).length + left.lists.length;
  try {
    if (rest) localStorage.setItem(KEY, JSON.stringify(left));
    else localStorage.removeItem(KEY);
  } catch {
    // Стерти не вдалося: записи вже в акаунті, а повторне перенесення нічого не зіпсує.
  }
  if (rest) skipLocal();
  if (sync !== to) return true;
  // Поки зберігали, людина могла щось змінити: тоді її зміни головніші, а решту дочитає refresh.
  if (to.idle()) state = library;
  setSession(inspectLocal(connected ?? ""));
  return true;
}

/** null на сервері, до гідратації і доки акаунт завантажується: списки ще невідомі. */
export const useLibrary = () => useSyncExternalStore<Library | null>(subscribe, () => state ?? null, () => null);

function updateMark(id: string, change: Partial<Mark>) {
  const library = current();
  const before = library.marks[id];
  const mark: Mark = { ...before, ...change, at: before?.at ?? Date.now() };
  if (mark.status !== before?.status) mark.at = Date.now();
  const marks = { ...library.marks };
  // Щоденник не стираємо разом із позначкою: повернеш «Переглянуто», і запис буде на місці.
  if (mark.status || mark.fear || mark.note) marks[id] = mark;
  else delete marks[id];
  save({ ...library, marks }, { marks: { [id]: marks[id] ?? null } });
}

/** Повторне натискання знімає позначку. Оцінка має сенс лише для переглянутого фільму. */
export function toggleStatus(id: string, status: Status) {
  const next = current().marks[id]?.status === status ? undefined : status;
  updateMark(id, next === "seen" ? { status: next } : { status: next, vote: undefined });
}

export function toggleVote(id: string, vote: 1 | -1) {
  updateMark(id, { status: "seen", vote: current().marks[id]?.vote === vote ? undefined : vote });
}

export const toggleFear = (id: string, fear: number) =>
  updateMark(id, { fear: current().marks[id]?.fear === fear ? undefined : fear });

export const setNote = (id: string, note: string) => updateMark(id, { note: note || undefined });

export const setHideSeen = (hideSeen: boolean) => save({ ...current(), hideSeen }, { hideSeen });

export function createList(name: string, film?: string) {
  const list: CustomList = { id: crypto.randomUUID(), name, films: film ? [film] : [] };
  save({ ...current(), lists: [...current().lists, list] }, { lists: { [list.id]: { name, films: list.films } } });
  return list.id;
}

export const deleteList = (id: string) =>
  save({ ...current(), lists: current().lists.filter((list) => list.id !== id) }, { lists: { [id]: null } });

export function toggleInList(listId: string, film: string) {
  const list = current().lists.find(({ id }) => id === listId);
  if (!list) return;
  const films = list.films.includes(film) ? list.films.filter((id) => id !== film) : [film, ...list.films];
  const lists = current().lists.map((item) => (item === list ? { ...list, films } : item));
  save({ ...current(), lists }, { lists: { [listId]: { name: list.name, films } } });
}

export const filmsWithStatus = (library: Library, status: Status) =>
  Object.entries(library.marks)
    .filter(([, mark]) => mark.status === status)
    .sort(([, a], [, b]) => b.at - a.at)
    .map(([id]) => id);

export const seedsFrom = (library: Library): Seed[] =>
  filmsWithStatus(library, "seen").map((id) => ({ id, vote: library.marks[id].vote }));
