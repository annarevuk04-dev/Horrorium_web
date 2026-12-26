import "server-only";
import { catalog, decadeOf, normalize } from "./catalog";
import { COUNTRIES, GENRES, TAGS, displayTitle } from "./labels";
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

/** Середньозважений рейтинг, як у IMDb Top 250: 9,7 від тисячі глядачів важить менше, ніж 8,4 від мільйона. */
const trustedRating = ({ rating, votes }: Film) => (rating * votes + 5.8 * 5000) / (votes + 5000);

const titleKey = (title: string, year: number) => `${normalize(title)}|${year}`;

function buildIndex() {
  // Фільми з надто малою кількістю голосів або слабким рейтингом не радимо.
  const pool = catalog().films.filter((film) => film.votes >= 300 && film.rating >= 5.3);
  const frequency = new Map<string, number>();
  for (const film of pool) for (const [key] of features(film)) frequency.set(key, (frequency.get(key) ?? 0) + 1);
  const byTitle = new Map<string, string>();
  for (const film of pool) {
    for (const title of [film.title, film.original]) {
      if (title && !byTitle.has(titleKey(title, film.year))) byTitle.set(titleKey(title, film.year), film.id);
    }
  }
  // Рідкісна ознака («джало») каже про смак більше, ніж поширена («трилер»).
  const rarity = (key: string) => Math.log(pool.length / (frequency.get(key) ?? 1)) / Math.log(pool.length);
  return { pool, byTitle, rarity };
}
let cache: ReturnType<typeof buildIndex> | undefined;

const seedWeight = (seed: Seed) => (seed.vote === 1 ? 2 : seed.vote === -1 ? -1.5 : 1);

function describe(key: string) {
  const [kind, value] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  if (kind === "tag") return TAGS[value]?.toLowerCase();
  if (kind === "director") return value;
  if (kind === "genre") return GENRES[value]?.toLowerCase();
  if (kind === "country") return COUNTRIES[value];
  return `${value}-ті`;
}

export async function recommend(
  seeds: Seed[],
  { exclude = [], limit = 24, hidden = false }: { exclude?: string[]; limit?: number; hidden?: boolean } = {},
): Promise<Recommendation[]> {
  const { byId } = catalog();
  const { pool, byTitle, rarity } = (cache ??= buildIndex());
  const known = seeds.flatMap((seed) => {
    const film = byId.get(seed.id);
    return film ? [{ film, weight: seedWeight(seed), keys: new Set(features(film).map(([key]) => key)) }] : [];
  });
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
  const lists = await Promise.all(favourites.map(({ film }) => getTmdbRecommendations(film.id)));
  lists.forEach((list, i) => {
    for (const { title, year } of list ?? []) {
      const id = [year, year - 1, year + 1].map((y) => byTitle.get(titleKey(title, y))).find(Boolean);
      if (id && !neighbours.has(id)) neighbours.set(id, favourites[i].film);
    }
  });

  const skip = new Set([...seeds.map((s) => s.id), ...exclude]);
  const scored = pool
    .filter((film) => !skip.has(film.id) && (!hidden || film.votes < 15_000))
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
