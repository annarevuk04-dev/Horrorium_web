"use client";
import { useSyncExternalStore } from "react";
import type { Seed } from "./types";

// Списки користувача живуть у localStorage цього браузера.
// Коли зʼявляться акаунти, достатньо буде замінити load і save на запити до бази.

export type Status = "seen" | "want";
/** at: коли фільм позначено. fear: рівень страху від 1 до 5. */
type Mark = { status?: Status; vote?: 1 | -1; fear?: number; note?: string; at: number };
export type CustomList = { id: string; name: string; films: string[] };
export type Library = { marks: Record<string, Mark>; lists: CustomList[]; hideSeen: boolean };

const KEY = "horrorium:library";
const EMPTY: Library = { marks: {}, lists: [], hideSeen: false };

let state: Library | undefined;
const listeners = new Set<() => void>();

function load(): Library {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return saved && typeof saved === "object" ? { ...EMPTY, ...saved } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function save(next: Library) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Приватний режим або переповнене сховище: списки працюватимуть до закриття вкладки.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  // Зміни в сусідній вкладці теж підхоплюємо.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    state = load();
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const current = () => (state ??= load());

/** На сервері й до гідратації повертає null: списки ще невідомі. */
export const useLibrary = () => useSyncExternalStore<Library | null>(subscribe, current, () => null);

function updateMark(id: string, change: Partial<Mark>) {
  const library = current();
  const before = library.marks[id];
  const mark: Mark = { ...before, ...change, at: before?.at ?? Date.now() };
  if (mark.status !== before?.status) mark.at = Date.now();
  const marks = { ...library.marks };
  // Щоденник не стираємо разом із позначкою: повернеш «Переглянуто», і запис буде на місці.
  if (mark.status || mark.fear || mark.note) marks[id] = mark;
  else delete marks[id];
  save({ ...library, marks });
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

export const setHideSeen = (hideSeen: boolean) => save({ ...current(), hideSeen });

export function createList(name: string, film?: string) {
  const list: CustomList = { id: crypto.randomUUID(), name, films: film ? [film] : [] };
  save({ ...current(), lists: [...current().lists, list] });
  return list.id;
}

export const deleteList = (id: string) =>
  save({ ...current(), lists: current().lists.filter((list) => list.id !== id) });

export function toggleInList(listId: string, film: string) {
  const lists = current().lists.map((list) => {
    if (list.id !== listId) return list;
    const films = list.films.includes(film) ? list.films.filter((id) => id !== film) : [film, ...list.films];
    return { ...list, films };
  });
  save({ ...current(), lists });
}

export const filmsWithStatus = (library: Library, status: Status) =>
  Object.entries(library.marks)
    .filter(([, mark]) => mark.status === status)
    .sort(([, a], [, b]) => b.at - a.at)
    .map(([id]) => id);

export const seedsFrom = (library: Library): Seed[] =>
  filmsWithStatus(library, "seen").map((id) => ({ id, vote: library.marks[id].vote }));
