"use client";
import { useEffect, useState } from "react";
import { connect, saveNow, useSession } from "@/lib/library";
import type { User } from "@/lib/types";

async function post(path: string, body: object) {
  const res = await fetch(`/api/auth/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export function AccountMenu({ user, enabled }: { user: User | null | "unavailable"; enabled: boolean }) {
  const { account, problem } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = typeof user === "object" ? user?.id : user;

  useEffect(() => connect(user), [id]); // eslint-disable-line react-hooks/exhaustive-deps -- важить лише те, чий це акаунт

  // Якщо вхід не вдався, Google і Better Auth повертають людину сюди з ?error=…
  useEffect(() => {
    const url = new URL(location.href);
    const code = url.searchParams.get("error");
    if (!code) return;
    url.searchParams.delete("error");
    url.searchParams.delete("error_description");
    history.replaceState(history.state, "", url);
    // access_denied: людина сама закрила вхід, це не помилка.
    if (code !== "access_denied") queueMicrotask(() => setError("Не вдалося ввійти. Спробуй ще раз."));
  }, []);

  if (!enabled) return null;

  async function signIn() {
    setBusy(true);
    setError("");
    try {
      const here = location.pathname + location.search;
      const { url } = await post("sign-in/social", { provider: "google", callbackURL: here, errorCallbackURL: location.pathname });
      location.assign(url);
    } catch {
      setError("Не вдалося ввійти. Спробуй ще раз.");
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      if (!(await saveNow()) && !confirm("Останні зміни ще не збережено. Вийти й втратити їх?")) return setBusy(false);
      await post("sign-out", {});
      location.reload();
    } catch {
      setError("Не вдалося вийти. Спробуй ще раз.");
      setBusy(false);
    }
  }

  const message = error || (account === "unavailable" && "Акаунт зараз недоступний. Онови сторінку за хвилину.")
    || (problem === "retry" && "Не вдалося зберегти зміни. Пробую ще раз.")
    || (problem === "login" && "Зміни не зберігаються: увійди ще раз.")
    || (problem === "rejected" && "Останню зміну не збережено. Онови сторінку.");

  return (
    <div className="account">
      {user && user !== "unavailable" && <span className="account-name" title={user.name}>{user.name}</span>}
      {user === null || problem === "login"
        ? <button type="button" className="button small" disabled={busy} onClick={signIn}>Увійти через Google</button>
        : user !== "unavailable" && <button type="button" className="button small" disabled={busy} onClick={signOut}>Вийти</button>}
      <p role="status">{message}</p>
    </div>
  );
}
