"use client";
import { useLayoutEffect, useState } from "react";
import { PlayIcon } from "./icons";

/** Плеєр YouTube підключається лише після натискання, тож сторінка відкривається швидко. */
export function Trailer({ videoId, title }: { videoId: string; title: string }) {
  const [open, setOpen] = useState(false);

  // Next.js не прибирає сторінку після переходу, а лише ховає, і плеєр міг би грати далі. Тому прибираємо його самі.
  useLayoutEffect(() => () => setOpen(false), []);

  if (open) {
    return (
      <iframe className="trailer" src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`}
        title={`Трейлер: ${title}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" />
    );
  }
  return (
    <button type="button" className="trailer trailer-button" onClick={() => setOpen(true)}
      style={{ backgroundImage: `url(https://i.ytimg.com/vi/${videoId}/hqdefault.jpg)` }}>
      <span className="button primary"><PlayIcon /> Дивитися трейлер</span>
    </button>
  );
}
