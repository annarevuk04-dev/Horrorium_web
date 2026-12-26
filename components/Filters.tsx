"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export type Values = Record<"q" | "director" | "sort" | "decade" | "tag" | "genre" | "country" | "rating" | "votes", string>;
type Options = Record<"sorts" | "tags" | "genres" | "countries", [string, string][]>;

type Props = { values: Values; options: Options; active: boolean; autoVotes: string; title: React.ReactNode; shelf: React.ReactNode };

export function Filters({ values, options, active, autoVotes, title, shelf }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // На телефоні фільтри згорнуті, щоб фільми було видно одразу. Активні показуємо розгорнутими.
  const used = [values.tag, values.genre, values.country, values.rating, values.votes].filter(Boolean).length;
  const [open, setOpen] = useState(used > 0);

  function apply(form: HTMLFormElement) {
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      const text = String(value).trim();
      if (text && !(key === "sort" && text === "popular")) params.set(key, text);
    }
    startTransition(() => router.push(params.size ? `/?${params}` : "/", { scroll: false }));
  }

  const select = (name: keyof Values, label: string, items: [string, string][]) => (
    <label className="field">
      <span>{label}</span>
      <select name={name} defaultValue={values[name]} onChange={(e) => apply(e.currentTarget.form!)}>
        {items.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );

  return (
    <form action="/" className="filters" role="search" aria-busy={pending}
      onSubmit={(e) => { e.preventDefault(); apply(e.currentTarget); }}>
      <div className="home-head">
        {title}
        <div className="search">
          <input type="search" name="q" defaultValue={values.q} placeholder="Назва фільму" aria-label="Пошук за назвою фільму" />
          <button type="submit" className="button primary">Знайти</button>
        </div>
      </div>
      {shelf}
      {values.director && <input type="hidden" name="director" value={values.director} />}
      {values.decade && <input type="hidden" name="decade" value={values.decade} />}
      {/* Рейка під полицею: фільтри вставлені в неї, як цінники */}
      <div className="fields rail" data-open={open}>
        {select("sort", "Сортування", options.sorts)}
        <button type="button" className="button fields-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          Фільтри{used > 0 && `: ${used}`}
        </button>
        {select("tag", "Піджанр", [["", "Усі"], ...options.tags])}
        {select("genre", "Поєднання з", [["", "Будь-яке"], ...options.genres])}
        {select("country", "Країна", [["", "Усі"], ...options.countries])}
        {select("rating", "Рейтинг TMDB", [["", "Будь-який"], ["5", "від 5"], ["6", "від 6"], ["7", "від 7"], ["8", "від 8"]])}
        {select("votes", "Голосів на TMDB", [["", autoVotes], ["1", "Усі фільми"], ["10", "від 10"], ["100", "від 100"], ["1000", "від 1 000"], ["10000", "від 10 000"]])}
      </div>
      {active && <Link href="/" scroll={false} className="reset">Скинути все й показати весь архів</Link>}
    </form>
  );
}
