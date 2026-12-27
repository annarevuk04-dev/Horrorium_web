"use client";
import type { Change, Library } from "./types";

// Зміни показуємо одразу, а в акаунт надсилаємо невеликими порціями, по одній за раз. Не вдалося: пробуємо знову.

/** retry: ще пробуємо. login: сесія закінчилася або ввійшов хтось інший. rejected: сервер не прийняв зміну. */
export type Problem = "retry" | "login" | "rejected" | null;

const DELAY = 600; // щоб нотатка не йшла на сервер після кожної літери
const RETRIES = [3000, 10_000, 30_000];
const KEEPALIVE_LIMIT = 60_000; // браузер дозволяє дописати після закриття сторінки не більше 64 КБ

export function createSync(user: string, onProblem: (problem: Problem) => void) {
  let waiting: Change = {};
  let sending = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const headers = { "Content-Type": "application/json", "X-Account": user };
  const empty = () => Object.keys(waiting).length === 0;
  const idle = () => !sending && empty();
  // Пізніша зміна того самого фільму чи списку замінює ранішу.
  const merge = (older: Change, newer: Change): Change => ({
    ...older,
    ...newer,
    ...((older.marks || newer.marks) && { marks: { ...older.marks, ...newer.marks } }),
    ...((older.lists || newer.lists) && { lists: { ...older.lists, ...newer.lists } }),
  });

  async function flush() {
    clearTimeout(timer);
    if (sending || empty()) return;
    const change = waiting;
    waiting = {};
    sending = true;
    let status = 0;
    try {
      const body = JSON.stringify(change);
      const res = await fetch("/api/library", { method: "PATCH", headers, body, keepalive: body.length * 3 < KEEPALIVE_LIMIT });
      status = res.status;
    } catch {
      // Немає звʼязку: status лишається 0.
    }
    sending = false;
    if (status === 200) {
      failures = 0;
      onProblem(null);
      if (!empty()) timer = setTimeout(flush, DELAY);
      return;
    }
    if (status === 400 || status === 413) return onProblem("rejected");
    waiting = merge(change, waiting);
    if (status === 401) return onProblem("login");
    onProblem("retry");
    timer = setTimeout(flush, RETRIES[Math.min(failures++, RETRIES.length - 1)]);
  }

  return {
    idle,
    flush,
    send(change: Change) {
      waiting = merge(waiting, change);
      clearTimeout(timer);
      timer = setTimeout(flush, DELAY);
    },
    /** Надсилає зміну одразу й каже, чи база її зберегла. */
    async push(change: Change): Promise<boolean> {
      try {
        return (await fetch("/api/library", { method: "PATCH", headers, body: JSON.stringify(change) })).ok;
      } catch {
        return false;
      }
    },
    /** null, якщо акаунт не відповів або за цей час щось змінилося тут. */
    async read(): Promise<Library | null> {
      try {
        const res = await fetch("/api/library", { headers });
        if (res.status === 401) onProblem("login");
        return res.ok && idle() ? await res.json() : null;
      } catch {
        return null;
      }
    },
  };
}
