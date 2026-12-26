"use client";
import Link from "next/link";
import { displayTitle, formatRating } from "@/lib/labels";
import { toggleStatus, useLibrary } from "@/lib/library";
import type { Film } from "@/lib/types";
import { Cover } from "./Cover";
import { CheckIcon, PlusIcon } from "./icons";

export function FilmCard({ film, note, hideable = false }: { film: Film; note?: React.ReactNode; hideable?: boolean }) {
  const library = useLibrary();
  const status = library?.marks[film.id]?.status;
  const title = displayTitle(film);
  if (hideable && library?.hideSeen && status === "seen") return null;
  return (
    <li className="card" data-seen={hideable && status === "seen"}>
      <Link href={`/film/${film.id}`} className="card-link">
        <span className="card-box">
          <Cover film={film} />
          {film.rating > 0 && (
            <span className="sticker" title="Рейтинг TMDB">
              <span className="sr-only">Рейтинг TMDB </span>
              {formatRating(film.rating)}
            </span>
          )}
        </span>
        <span className="card-rail">
          <span className="card-label">
            <strong className="card-title">{title}</strong>
            <span>{film.year}</span>
            {note && <span className="card-note">{note}</span>}
          </span>
        </span>
      </Link>
      <div className="card-actions">
        <button type="button" aria-pressed={status === "seen"} title="Переглянуто"
          aria-label={`Переглянуто: ${title}`} onClick={() => toggleStatus(film.id, "seen")}>
          <CheckIcon />
        </button>
        <button type="button" aria-pressed={status === "want"} title="Хочу подивитися"
          aria-label={`Хочу подивитися: ${title}`} onClick={() => toggleStatus(film.id, "want")}>
          <PlusIcon />
        </button>
      </div>
    </li>
  );
}
