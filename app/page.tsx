import Link from "next/link";
import { Suspense } from "react";
import { EveningPick } from "@/components/EveningPick";
import { FilmCard } from "@/components/FilmCard";
import { Filters, type Values } from "@/components/Filters";
import { HideSeen } from "@/components/HideSeen";
import { Shelf } from "@/components/Shelf";
import { FIRST_DECADE, SORTS, catalog, decades, parseQuery, searchCatalog, type Query } from "@/lib/catalog";
import { COUNTRIES, FILM_FORMS, GENRES, TAGS, formatNumber, plural } from "@/lib/labels";

const byName = (group: Record<string, string>) =>
  Object.entries(group).sort(([, a], [, b]) => a.localeCompare(b, "uk"));
const OPTIONS = { sorts: Object.entries(SORTS), tags: byName(TAGS), genres: byName(GENRES), countries: byName(COUNTRIES) };

export default function HomePage({ searchParams }: PageProps<"/">) {
  const total = catalog().films.length;
  const title = (
    <h1 className="home-title">
      <span>{formatNumber(total)} {plural(total, FILM_FORMS)} жахів</span>{" "}
      <span>Знайди свій наступний</span>
    </h1>
  );
  return (
    <Suspense fallback={<>{title}<p className="status">Відкриваю архів…</p></>}>
      <Archive searchParams={searchParams} title={title} />
    </Suspense>
  );
}

function toParams(query: Query, change: { decade?: number | null; page?: number } = {}) {
  const params = new URLSearchParams();
  const decade = change.decade === undefined ? query.decade : change.decade;
  if (query.q) params.set("q", query.q);
  if (query.director) params.set("director", query.director);
  if (query.sort !== "popular") params.set("sort", query.sort);
  if (decade) params.set("decade", String(decade));
  if (query.tag) params.set("tag", query.tag);
  if (query.genre) params.set("genre", query.genre);
  if (query.country) params.set("country", query.country);
  if (query.minRating) params.set("rating", String(query.minRating));
  if (!query.autoVotes) params.set("votes", String(query.minVotes));
  if (change.page && change.page > 1) params.set("page", String(change.page));
  return params.size ? `/?${params}` : "/";
}

async function Archive({ searchParams, title }: { searchParams: PageProps<"/">["searchParams"]; title: React.ReactNode }) {
  const query = parseQuery(await searchParams);
  const { films, total, page, pages } = searchCatalog(query);
  const values: Values = {
    q: query.q,
    director: query.director ?? "",
    sort: query.sort,
    decade: query.decade ? String(query.decade) : "",
    tag: query.tag ?? "",
    genre: query.genre ?? "",
    country: query.country ?? "",
    rating: query.minRating ? String(query.minRating) : "",
    votes: query.autoVotes ? "" : String(query.minVotes),
  };
  const active = toParams(query) !== "/";

  return (
    <>
      <Filters key={toParams(query)} title={title} values={values} options={OPTIONS} active={active}
        autoVotes={query.autoVotes ? (query.minVotes ? `Авто: від ${formatNumber(query.minVotes)}` : "Авто: усі фільми") : "Авто"}
        shelf={<Shelf decades={decades()} first={FIRST_DECADE} selected={query.decade} hrefFor={(decade) => toParams(query, { decade })} />} />

      <div className="under-shelf">
        <EveningPick search={toParams(query).slice(1)} rated={query.minRating > 0} />
        <div className="results-head">
          <p role="status">
            {total ? `Знайдено ${formatNumber(total)} ${plural(total, FILM_FORMS)}` : "Нічого не знайдено"}
            {query.director && `, режисура: ${query.director}`}
            {pages > 1 && `, сторінка ${page} з ${formatNumber(pages)}`}
          </p>
          <HideSeen />
        </div>
      </div>
      {total === 0 && (
        <p>Спробуй оригінальну назву, прибери частину фільтрів або <Link href="/">повернись до всього архіву</Link>.</p>
      )}

      <ul className="grid">{films.map((film) => <FilmCard key={film.id} film={film} hideable />)}</ul>

      {pages > 1 && (
        <nav className="pager" aria-label="Сторінки">
          {page > 1 && <Link className="button" href={toParams(query, { page: page - 1 })}>Назад</Link>}
          {page < pages && <Link className="button primary" href={toParams(query, { page: page + 1 })}>Далі</Link>}
        </nav>
      )}
    </>
  );
}
