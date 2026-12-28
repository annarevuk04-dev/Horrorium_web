"use client";
import Link from "next/link";
import { useState } from "react";
import { FILM_FORMS, plural } from "@/lib/labels";
import { filmsWithStatus, seedsFrom, useLibrary } from "@/lib/library";
import type { Film, Recommendation } from "@/lib/types";
import { FilmCard } from "./FilmCard";
import { usePost } from "./usePost";

const ENOUGH = 3;

export function ForYou({ starters }: { starters: Film[] }) {
  const library = useLibrary();
  const [hidden, setHidden] = useState(false);
  // Кого впізнали на старті, позначають підряд, тож добірку показуємо після третього фільму або на прохання.
  const [ready, setReady] = useState(false);
  const seeds = library ? seedsFrom(library) : [];
  const liked = seeds.filter((seed) => seed.vote !== -1).length;
  const usable = liked >= ENOUGH || (ready && liked > 0);
  const body = library && usable ? JSON.stringify({ seeds, exclude: filmsWithStatus(library, "want"), hidden }) : null;
  const { data, failed, loading, retry } = usePost<{ items: Recommendation[] }>("/api/recommendations", body);

  if (!library) return <p className="status">Відкриваю твої позначки…</p>;
  if (!usable) {
    return (
      <>
        <p className="lead">
          Що з цього вже переглянуто? Познач {ENOUGH} фільми, і тут зʼявиться добірка під твій смак.
        </p>
        <div className="results-head">
          <p role="status">Позначено {liked} із {ENOUGH}</p>
          {liked > 0 && <button type="button" className="button" onClick={() => setReady(true)}>Показати добірку вже зараз</button>}
        </div>
        <ul className="grid picker">{starters.map((film) => <FilmCard key={film.id} film={film} />)}</ul>
        <p className="hint">Не бачиш знайомого? <Link href="/">Знайди його в архіві</Link>.</p>
      </>
    );
  }
  return (
    <>
      <p className="lead">
        Добірка на основі {seeds.length} {plural(seeds.length, ["переглянутого фільму", "переглянутих фільмів", "переглянутих фільмів"])}.
        Став «Сподобалось» або «Не моє» на сторінках фільмів, і вона стане точнішою.
      </p>
      <label className="check">
        <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
        Лише маловідомі
      </label>
      {failed ? (
        <div className="empty"><p>Не вдалося скласти добірку.</p><button type="button" className="button" onClick={retry}>Спробувати ще раз</button></div>
      ) : !data ? (
        <p className="status">Складаю добірку…</p>
      ) : (
        <>
          <p className="status" role="status">{loading ? "Оновлюю добірку…" : `${data.items.length} ${plural(data.items.length, FILM_FORMS)}`}</p>
          <ul className="grid">{data.items.map(({ film, reason }) => <FilmCard key={film.id} film={film} note={reason} />)}</ul>
        </>
      )}
    </>
  );
}
