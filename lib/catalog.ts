import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { displayTitle } from "./labels";
import { fold, typos } from "./spelling";
import type { Film } from "./types";

/** folded: ті самі назви, зведені до одного написання. */
type Entry = { film: Film; names: string[]; haystack: string; folded: string[]; foldedHaystack: string };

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
    const folded = names.map(fold);
    // Пробіли по краях потрібні, щоб шукати ціле слово.
    return { film, names, haystack: names.join(" | "), folded, foldedHaystack: ` ${folded.join(" | ")} ` };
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

type Match = { film: Film; exactness: number };

/** Останнім словом запиту може бути рік: «сяйво 1980». Але «Dracula 2000» це вся назва, тож пробуємо обидва варіанти. */
function readings(needle: string): { text: string; year?: number }[] {
  const [, text, year] = needle.match(/^(.+) ((?:18|19|20)\d\d)$/) ?? [];
  return year ? [{ text: needle }, { text, year: Number(year) }] : [{ text: needle }];
}

/** Фільми, у назвах яких є всі слова запиту, хоч би й в іншому написанні. */
function named(needle: string) {
  const asked = readings(needle).map((reading) => {
    const folded = fold(reading.text);
    const foldedWords = folded.split(" ");
    // В іншому написанні шукаємо лише ціле слово, інакше «голод» знаходив би «Холодне повітря».
    const words = reading.text.split(" ").map((word, i) => ({ word, folded: ` ${foldedWords[i]} ` }));
    return { ...reading, folded, words };
  });
  const matches: Match[] = [];
  for (const { film, names, haystack, folded, foldedHaystack } of catalog().entries) {
    let exactness = -1;
    for (const { text, year, folded: foldedText, words } of asked) {
      if (year && film.year !== year) continue;
      if (!words.every((item) => haystack.includes(item.word) || foldedHaystack.includes(item.folded))) continue;
      exactness = Math.max(exactness,
        names.includes(text) ? 4
          : folded.includes(foldedText) ? 3
            : names.some((name) => name.startsWith(text)) ? 2
              : folded.some((name) => name.startsWith(foldedText)) ? 1 : 0);
    }
    if (exactness >= 0) matches.push({ film, exactness });
  }
  return matches;
}

/** Фільми з найсхожішими назвами, коли в запиті помилка. Неправильний рік теж рахуємо за одну помилку. */
function similar(needle: string) {
  const asked = readings(needle).map(({ text, year }) => ({
    year,
    // Ті самі слова трапляються в багатьох назвах, тож кожне порівнюємо один раз.
    words: fold(text).split(" ").map((word) => ({ word, seen: new Map<string, number>() })),
  }));
  let best = Infinity;
  let matches: Match[] = [];
  for (const { film, folded } of catalog().entries) {
    for (const { year, words } of asked) {
      for (const name of folded) {
        const parts = name.split(" ");
        let mistakes = Number(!!year && film.year !== year);
        for (const { word, seen } of words) {
          let closest = Infinity;
          for (const part of parts) {
            let count = seen.get(part);
            if (count === undefined) seen.set(part, (count = typos(word, part)));
            if (count < closest) closest = count;
          }
          mistakes += closest;
          if (mistakes > best) break;
        }
        if (mistakes === Infinity || mistakes > best) continue;
        if (mistakes < best) [best, matches] = [mistakes, []];
        // Назва без зайвих слів імовірніше саме та, яку шукають.
        const exactness = Number(parts.length === words.length);
        const last = matches.at(-1);
        if (last?.film === film) last.exactness = Math.max(last.exactness, exactness);
        else matches.push({ film, exactness });
      }
    }
  }
  return matches;
}

/** Усі фільми, що підходять під пошук і фільтри, ще без порядку. guessed: точної назви немає, це схожі. */
function matching(query: Query): { matches: Match[]; guessed: boolean } {
  const needle = normalize(query.q);
  // Запит із самих розділових знаків не має показувати весь архів.
  if (query.q && !needle) return { matches: [], guessed: false };

  let matches = needle ? named(needle) : catalog().films.map((film) => ({ film, exactness: 0 }));
  // Схожі шукаємо, лише коли такої назви немає в усьому каталозі, а не тоді, коли її сховали фільтри.
  const guessed = !matches.length;
  if (guessed) matches = similar(needle);

  return {
    guessed,
    matches: matches.filter(({ film }) =>
      film.rating >= query.minRating &&
      (!query.maxRuntime || (!!film.runtime && film.runtime <= query.maxRuntime)) &&
      (!query.director || film.directors.includes(query.director)) &&
      (!query.decade || decadeOf(film.year) === query.decade) &&
      (!query.tag || film.tags.includes(query.tag)) &&
      (!query.genre || film.genres.includes(query.genre)) &&
      (!query.country || film.countries.includes(query.country))),
  };
}

export function searchCatalog(query: Query) {
  const { matches, guessed } = matching(query);
  const compare = COMPARE[query.sort];
  // Для сортування за замовчуванням точний збіг назви важливіший за популярність.
  matches.sort((a, b) => (query.sort === "popular" ? b.exactness - a.exactness : 0) || compare(a.film, b.film));

  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(query.page, pages);
  return {
    total: matches.length,
    guessed: guessed && matches.length > 0,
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
  let pool = only ?? matching(query).matches.map(({ film }) => film).filter((film) => !skip.has(film.id));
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
