import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { displayTitle } from "./labels";
import type { Film } from "./types";

type Entry = { film: Film; names: string[]; haystack: string };

export const PAGE_SIZE = 30;
export const FIRST_DECADE = 1920; // усе, що раніше, теж потрапляє сюди

/** «Curée, La» і «curee la» мають знаходити одне й те саме. */
export const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\p{M}'’ʼ`]/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function load() {
  const file = path.join(process.cwd(), "data", "catalog.json");
  const films = JSON.parse(readFileSync(file, "utf8")) as Film[];
  const entries: Entry[] = films.map((film) => {
    const names = [film.title, film.original, film.uk, ...(film.aka ?? [])].filter((n): n is string => !!n).map(normalize);
    return { film, names, haystack: names.join(" | ") };
  });
  return {
    films,
    entries,
    byId: new Map(films.map((film) => [film.id, film])),
    byTmdb: new Map(films.map((film) => [film.tmdb, film])),
  };
}

// Каталог читається з диска один раз і далі живе в памʼяті сервера.
let cache: ReturnType<typeof load> | undefined;
export const catalog = () => (cache ??= load());

/** Фільм міг потрапити у списки ще до того, як TMDB дізналася його id з IMDb, тож номер TMDB теж приймаємо. */
export const getFilm = (id: string) =>
  id.startsWith("tmdb-") ? catalog().byTmdb.get(Number(id.slice(5))) : catalog().byId.get(id);

export const decadeOf = (year: number) => Math.max(FIRST_DECADE, Math.floor(year / 10) * 10);

/** Скільки фільмів у кожному десятилітті і які з них найвідоміші: їхні назви стоять на корінцях полиці. */
export function decades(famous = 3) {
  const found = new Map<number, { count: number; titles: string[] }>();
  // Каталог уже впорядкований за кількістю голосів, тож перші назви й є найвідомішими.
  for (const film of catalog().films) {
    const decade = decadeOf(film.year);
    const entry = found.get(decade) ?? { count: 0, titles: [] };
    entry.count++;
    // Довша назва не вміститься на корінці.
    const title = displayTitle(film);
    if (entry.titles.length < famous && title.length <= 20 && !entry.titles.includes(title)) entry.titles.push(title);
    found.set(decade, entry);
  }
  return [...found].sort(([a], [b]) => a - b).map(([decade, entry]) => ({ decade, ...entry }));
}

export const SORTS = {
  popular: "Найвідоміші",
  rating: "Рейтинг TMDB",
  newest: "Спочатку нові",
  oldest: "Спочатку старі",
  obscure: "Найменш відомі",
} as const;
export type Sort = keyof typeof SORTS;

export type Query = {
  q: string;
  director?: string; // за посиланням зі сторінки фільму, поля у формі немає
  sort: Sort;
  decade?: number;
  tag?: string;
  genre?: string;
  country?: string;
  minRating: number;
  maxRuntime: number; // хвилини, 0 означає «будь-яка»
  page: number;
};

type RawParams = Record<string, string | string[] | undefined>;

export function parseQuery(params: RawParams): Query {
  const get = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
  };
  const number = (key: string) => {
    const value = Number(get(key));
    return Number.isFinite(value) && value > 0 ? value : 0;
  };
  const q = (get("q") ?? "").slice(0, 100);
  const director = get("director")?.slice(0, 100);
  const rawSort = get("sort");
  const sort: Sort = rawSort && Object.hasOwn(SORTS, rawSort) ? (rawSort as Sort) : "popular";
  return {
    q,
    director,
    sort,
    decade: number("decade") || undefined,
    tag: get("tag"),
    genre: get("genre"),
    country: get("country"),
    minRating: number("rating"),
    maxRuntime: number("runtime"),
    page: Math.max(1, Math.floor(number("page")) || 1),
  };
}

/**
 * Рейтинг для сортування: що менше голосів, то ближче він до середнього (6,3).
 * Інакше нагорі опинилися б фільми з десятком захоплених голосів. Фільми без рейтингу йдуть останніми.
 */
const weighted = ({ rating, votes }: Film) => (rating ? (rating * votes + 6.3 * 300) / (votes + 300) : 0);

const COMPARE: Record<Sort, (a: Film, b: Film) => number> = {
  popular: (a, b) => b.votes - a.votes,
  rating: (a, b) => weighted(b) - weighted(a) || b.votes - a.votes,
  newest: (a, b) => b.year - a.year || b.votes - a.votes,
  oldest: (a, b) => a.year - b.year || b.votes - a.votes,
  obscure: (a, b) => a.votes - b.votes || b.rating - a.rating,
};

/** Усі фільми, що підходять під пошук і фільтри, ще без порядку. */
function matching(query: Query) {
  const needle = normalize(query.q);
  const words = needle ? needle.split(" ") : [];
  const matches: { film: Film; exactness: number }[] = [];

  // Запит із самих розділових знаків не має показувати весь архів.
  if (query.q && !needle) return matches;

  for (const { film, names, haystack } of catalog().entries) {
    if (film.rating < query.minRating) continue;
    if (query.maxRuntime && !(film.runtime && film.runtime <= query.maxRuntime)) continue;
    if (query.director && !film.directors.includes(query.director)) continue;
    if (query.decade && decadeOf(film.year) !== query.decade) continue;
    if (query.tag && !film.tags.includes(query.tag)) continue;
    if (query.genre && !film.genres.includes(query.genre)) continue;
    if (query.country && !film.countries.includes(query.country)) continue;
    if (!words.every((word) => haystack.includes(word))) continue;
    const exactness = !needle ? 0 : names.includes(needle) ? 2 : names.some((n) => n.startsWith(needle)) ? 1 : 0;
    matches.push({ film, exactness });
  }
  return matches;
}

export function searchCatalog(query: Query) {
  const matches = matching(query);
  const compare = COMPARE[query.sort];
  // Для сортування за замовчуванням точний збіг назви важливіший за популярність.
  matches.sort((a, b) => (query.sort === "popular" ? b.exactness - a.exactness : 0) || compare(a.film, b.film));

  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(query.page, pages);
  return {
    total: matches.length,
    pages,
    page,
    films: matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((match) => match.film),
  };
}

// Нижче цього рейтингу фільм на вечір не пропонуємо, якщо людина сама не вибрала інший.
const PICK_RATING = 6;
// Архів показує всі фільми, а на вечір радимо ті, які бачило хоч трохи людей.
const PICK_VOTES = 30;

/** Випадковий фільм на вечір. drawn: уже витягнуті касети, останню витягнуто щойно. */
export function pickFilm(query: Query, { only, seen, drawn }: { only?: Film[]; seen: string[]; drawn: string[] }) {
  const skip = new Set(seen);
  let pool = only ?? matching(query).map(({ film }) => film).filter((film) => !skip.has(film.id));
  if (!only && !query.q && !query.director) {
    const known = pool.filter((film) => film.votes >= PICK_VOTES);
    if (known.length) pool = known;
  }
  if (!only && !query.minRating) {
    const good = pool.filter((film) => film.rating >= PICK_RATING);
    if (good.length) pool = good;
  }
  // Спершу те, чого ще не витягували. Коли все вже було, починаємо знову, лише б не двічі поспіль те саме.
  const used = new Set(drawn);
  const fresh = pool.filter((film) => !used.has(film.id));
  const others = pool.filter((film) => film.id !== drawn.at(-1));
  const from = fresh.length ? fresh : others.length ? others : pool;
  return from[Math.floor(Math.random() * from.length)] ?? null;
}
