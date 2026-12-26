"use client";
import { useState } from "react";

/** Справжній постер поверх намальованої обкладинки: на сторінці фільму одразу, на полицях при наведенні (див. globals.css). */
export function Poster({ id, eager }: { id: string; eager: boolean }) {
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  if (state === "missing") return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- TMDB уже віддає зображення потрібного розміру
    <img
      className="poster"
      data-ready={state === "ready"}
      src={`/api/poster/${id}`}
      alt=""
      loading={eager ? "eager" : "lazy"}
      onLoad={() => setState("ready")}
      onError={() => setState("missing")}
      // Картинка могла завантажитися ще до того, як React підключив обробники.
      ref={(img) => {
        if (img?.complete && state === "loading") setState(img.naturalWidth ? "ready" : "missing");
      }}
    />
  );
}
