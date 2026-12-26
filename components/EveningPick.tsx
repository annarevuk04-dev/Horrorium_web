"use client";
import Link from "next/link";
import { useState } from "react";
import { displayTitle, formatRating, formatRuntime, TAGS } from "@/lib/labels";
import { filmsWithStatus, useLibrary } from "@/lib/library";
import type { Film } from "@/lib/types";
import { Cover } from "./Cover";
import { usePost } from "./usePost";

/** «Витягнути касету навмання»: випадковий фільм за фільтрами архіву або зі списку бажаного. */
export function EveningPick({ search, rated }: { search: string; rated: boolean }) {
  const library = useLibrary();
  const [onlyWant, setOnlyWant] = useState(false);
  const [body, setBody] = useState<string | null>(null);
  // Уже витягнуті касети, щоб не показувати їх знову, доки є інші.
  const [drawn, setDrawn] = useState<string[]>([]);
  const { data, failed, loading } = usePost<{ film: Film | null }>("/api/pick", body);
  const want = library ? filmsWithStatus(library, "want") : [];
  const nothingWanted = !!library && onlyWant && !want.length;
  const busy = body !== null && loading;
  const film = data?.film;

  function draw() {
    if (!library) return;
    const next = film ? [...drawn.filter((id) => id !== film.id), film.id] : drawn;
    setDrawn(next);
    // attempt робить кожен запит новим, навіть коли підходить той самий єдиний фільм.
    setBody(JSON.stringify({
      search,
      drawn: next,
      attempt: crypto.randomUUID(),
      ...(onlyWant ? { only: want } : { seen: filmsWithStatus(library, "seen") }),
    }));
  }

  return (
    <section className="pick" aria-busy={busy}>
      <div className="pick-controls">
        <h2>Не знаєш, що дивитися ввечері?</h2>
        <div className="row">
          <button type="button" className="button" disabled={nothingWanted} onClick={draw}>
            {film ? "Витягнути іншу касету" : "Витягнути касету навмання"}
          </button>
          <label className="check">
            <input type="checkbox" checked={onlyWant} onChange={(e) => setOnlyWant(e.target.checked)} />
            Лише зі списку бажаного
          </label>
        </div>
        <p className="pick-hint">
          {nothingWanted
            ? "Список «Хочу подивитися» порожній. Додай фільми плюсиком на обкладинках."
            : onlyWant
              ? "Вибираю з усього списку «Хочу подивитися», фільтри не враховую."
              : `Вибираю за твоїми фільтрами, без переглянутих${rated ? "" : ", передусім з рейтингом від 6"}.`}
        </p>
      </div>
      <div role="status">
        {failed ? (
          <p>Не вдалося витягнути касету. Спробуй ще раз.</p>
        ) : film ? (
          <Link key={film.id} href={`/film/${film.id}`} className="pick-film">
            <span className="pick-box"><Cover film={film} /></span>
            <span className="pick-info">
              <strong>{displayTitle(film)}</strong>
              <span>{[film.year, film.runtime && formatRuntime(film.runtime)].filter(Boolean).join(", ")}</span>
              {film.rating > 0 && <span>Рейтинг TMDB {formatRating(film.rating)}</span>}
              {film.tags.length > 0 && <span>{film.tags.slice(0, 3).map((tag) => TAGS[tag]).join(", ")}</span>}
              <span className="pick-open">Відкрити фільм</span>
            </span>
          </Link>
        ) : data ? (
          <p>За цими фільтрами непереглянутого немає. Прибери частину фільтрів.</p>
        ) : null}
      </div>
    </section>
  );
}
