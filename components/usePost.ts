"use client";
import { useEffect, useState } from "react";

/** Надсилає POST щоразу, коли змінюється тіло запиту. Поки вантажиться нове, показує попередні дані. */
export function usePost<T>(url: string, body: string | null) {
  const [result, setResult] = useState<{ body: string; data?: T; failed?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (body === null) return;
    const controller = new AbortController();
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: T) => setResult({ body, data }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ body, failed: true });
      });
    return () => controller.abort();
  }, [url, body, attempt]);
  return {
    data: result?.data,
    failed: result?.body === body && !!result?.failed,
    loading: result?.body !== body,
    retry: () => {
      setResult(null);
      setAttempt((n) => n + 1);
    },
  };
}
