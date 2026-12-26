import type { Film } from "./types";

// Перетворює відповідь TMDB на фільм каталогу. Цим самим кодом користуються і сайт,
// і scripts/build-catalog.mjs, тому тут немає нічого, крім типів і чистих функцій.

export type TmdbMovie = {
  id: number;
  imdb_id: string | null;
  title: string;
  original_title: string;
  release_date: string;
  runtime: number | null;
  vote_average: number;
  vote_count: number;
  poster_path: string | null;
  genres: { id: number }[];
  production_countries: { iso_3166_1: string }[];
  credits: { crew: { name: string; job: string }[] };
  translations: { translations: { iso_639_1: string; data: { title: string } }[] };
  alternative_titles: { titles: { iso_3166_1: string; title: string }[] };
};

/** Додаткові частини відповіді, без яких toFilm не працює. */
export const FILM_PARTS = "credits,translations,alternative_titles";

const GENRE_IDS: Record<number, string> = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary",
  18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History", 10402: "Music", 9648: "Mystery",
  10749: "Romance", 878: "Sci-Fi", 53: "Thriller", 10752: "War", 37: "Western",
};

/** Оцінка від кількох людей нічого не каже, тож до цієї кількості голосів вважаємо, що рейтингу ще немає. */
const MIN_VOTES = 5;

const unique = <T,>(items: T[]) => [...new Set(items)];
const isLatin = (text: string) => /^[\p{Script=Latin}\p{Script=Common}\p{M}]+$/u.test(text) && /\p{L}/u.test(text);

/** Id з IMDb, бо саме за ними збережено списки. Коли його немає, складаємо свій із номера TMDB. */
export const filmId = (movie: Pick<TmdbMovie, "id" | "imdb_id">) =>
  /^tt\d+$/.test(movie.imdb_id ?? "") ? movie.imdb_id! : `tmdb-${movie.id}`;

/** countries: країни, для яких на сайті є назва. */
export function toFilm(movie: TmdbMovie, countries: Record<string, unknown>): Film {
  const { title, original_title: original } = movie;
  const produced = movie.production_countries.map((c) => c.iso_3166_1);
  const uk = movie.translations.translations.find((t) => t.iso_639_1 === "uk")?.data.title;
  // «リング» ніхто не шукатиме ієрогліфами, тож додаємо назви латинкою («Ringu»), під якими фільм знають.
  const aka = isLatin(original)
    ? []
    : unique(movie.alternative_titles.titles.filter((t) => produced.includes(t.iso_3166_1)).map((t) => t.title))
        .filter((name) => isLatin(name) && name !== title)
        .slice(0, 3);
  return {
    id: filmId(movie),
    tmdb: movie.id,
    title,
    original: original !== title ? original : undefined,
    uk: uk && /[а-яіїєґ]/i.test(uk) && uk !== title ? uk : undefined,
    aka: aka.length ? aka : undefined,
    year: Number(movie.release_date.slice(0, 4)),
    runtime: movie.runtime || undefined,
    rating: movie.vote_count >= MIN_VOTES ? Math.round(movie.vote_average * 10) / 10 : 0,
    votes: movie.vote_count,
    genres: movie.genres.flatMap((g) => GENRE_IDS[g.id] ?? []),
    tags: [],
    directors: unique(movie.credits.crew.filter((p) => p.job === "Director").map((p) => p.name)),
    countries: produced.filter((code) => Object.hasOwn(countries, code)),
    poster: movie.poster_path ?? undefined,
  };
}
