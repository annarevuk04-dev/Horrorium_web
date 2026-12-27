import "server-only";
import { catalog, decadeOf, getFilm } from "./catalog";
import { findFilms } from "./films";
import { COUNTRIES, GENRES, TAGS, displayTitle, formatDecade } from "./labels";
import { getTmdbRecommendations } from "./tmdb";
import type { Film, Recommendation, Seed } from "./types";

// Як це працює: кожен фільм розкладаємо на ознаки (піджанр, режисер, країна…).
// Ознаки переглянутих фільмів складаються у «профіль смаку», а решта каталогу
// оцінюється за тим, наскільки вона на цей профіль схожа.

const WEIGHTS = { tag: 3, director: 2.5, genre: 1.2, country: 0.6, decade: 0.6 };

function features(film: Film): [key: string, weight: number][] {
  return [
    ...film.tags.map((t) => [`tag:${t}`, WEIGHTS.tag] as [string, number]),
    ...film.directors.map((d) => [`director:${d}`, WEIGHTS.director] as [string, number]),
    ...film.genres.map((g) => [`genre:${g}`, WEIGHTS.genre] as [string, number]),
    ...film.countries.map((c) => [`country:${c}`, WEIGHTS.country] as [string, number]),
    [`decade:${decadeOf(film.year)}`, WEIGHTS.decade],
  ];
}

/** Середньозважений рейтинг: 9,7 від сотні глядачів важить менше, ніж 8,2 від десяти тисяч. */
const trustedRating = ({ rating, votes }: Film) => (rating * votes + 6 * 200) / (votes + 200);

function buildIndex() {
  // Фільми з надто малою кількістю голосів або слабким рейтингом не радимо.
  const pool = catalog().films.filter((film) => film.votes >= 20 && film.rating >= 5.5);
  const frequency = new Map<string, number>();
  for (const film of pool) for (const [key] of features(film)) frequency.set(key, (frequency.get(key) ?? 0) + 1);
  // Рідкісна ознака («джало») каже про смак більше, ніж поширена («трилер»).
  const rarity = (key: string) => Math.log(pool.length / (frequency.get(key) ?? 1)) / Math.log(pool.length);
  return { pool, rarity };
}
let cache: ReturnType<typeof buildIndex> | undefined;

const seedWeight = (seed: Seed) => (seed.vote === 1 ? 2 : seed.vote === -1 ? -1.5 : 1);

function describe(key: string) {
  const [kind, value] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  if (kind === "tag") return TAGS[value]?.toLowerCase();
  if (kind === "director") return value;
  if (kind === "genre") return GENRES[value]?.toLowerCase();
  if (kind === "country") return COUNTRIES[value];
  return formatDecade(Number(value));
}

export async function recommend(
  seeds: Seed[],
  { exclude = [], limit = 24, hidden = false }: { exclude?: string[]; limit?: number; hidden?: boolean } = {},
): Promise<Recommendation[]> {
  const { byTmdb } = catalog();
  const { pool, rarity } = (cache ??= buildIndex());
  const votes = new Map(seeds.map((seed) => [seed.id, seed]));
  const known = (await findFilms(seeds.map((seed) => seed.id))).map((film) => ({
    film,
    weight: seedWeight(votes.get(film.id)!),
    keys: new Set(features(film).map(([key]) => key)),
  }));
  if (!known.some((k) => k.weight > 0)) return [];

  const profile = new Map<string, number>();
  for (const { film, weight } of known) {
    for (const [key, importance] of features(film)) {
      profile.set(key, (profile.get(key) ?? 0) + (weight * importance * rarity(key)) / Math.sqrt(known.length));
    }
  }

  // Якщо є ключ TMDB, додаємо поради «ті, хто дивився це, дивилися й…» для найулюбленіших фільмів.
  const neighbours = new Map<string, Film>();
  const favourites = known.filter((k) => k.weight > 0).sort((a, b) => b.weight - a.weight).slice(0, 10);
  const lists = await Promise.all(favourites.map(({ film }) => getTmdbRecommendations(film.tmdb)));
  lists.forEach((list, i) => {
    for (const tmdbId of list ?? []) {
      const id = byTmdb.get(tmdbId)?.id;
      if (id && !neighbours.has(id)) neighbours.set(id, favourites[i].film);
    }
  });

  // Порівнюємо за номером TMDB: той самий фільм міг потрапити у списки з іншим id.
  const skip = new Set([...known.map((k) => k.film.tmdb), ...exclude.map((id) => getFilm(id)?.tmdb)]);
  const scored = pool
    .filter((film) => !skip.has(film.tmdb) && (!hidden || film.votes < 500))
    .map((film) => {
      const own = features(film);
      const taste = own.reduce((sum, [key]) => sum + (profile.get(key) ?? 0), 0) / Math.sqrt(own.length);
      const quality = (trustedRating(film) - 6) * 0.6 + Math.log10(film.votes) * 0.15;
      return { film, score: taste + quality + (neighbours.has(film.id) ? 2 : 0) };
    })
    .sort((a, b) => b.score - a.score);

  const perDirector = new Map<string, number>();
  const result: Recommendation[] = [];
  for (const { film } of scored) {
    if (result.length === limit) break;
    // Не більше двох фільмів одного режисера, щоб добірка була різною.
    const director = film.directors[0];
    if (director) {
      const used = perDirector.get(director) ?? 0;
      if (used >= 2) continue;
      perDirector.set(director, used + 1);
    }
    result.push({ film, reason: explain(film) });
  }
  return result;

  function explain(film: Film) {
    const own = features(film).map(([key, importance]) => ({ key, value: importance * rarity(key) }));
    const best = known
      .filter((k) => k.weight > 0)
      .map((k) => {
        const shared = own.filter(({ key }) => k.keys.has(key)).sort((a, b) => b.value - a.value);
        return { film: k.film, shared, total: k.weight * shared.reduce((sum, s) => sum + s.value, 0) };
      })
      .sort((a, b) => b.total - a.total)[0];
    const neighbour = neighbours.get(film.id);
    if (!best.shared.length) return neighbour ? `Глядачам «${displayTitle(neighbour)}» це теж заходить` : "Високий рейтинг серед жахів";
    const common = best.shared.slice(0, 2).map(({ key }) => describe(key)).filter(Boolean).join(", ");
    return `Спільне з «${displayTitle(best.film)}»: ${common}`;
  }
}
