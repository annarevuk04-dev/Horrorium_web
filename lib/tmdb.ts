import "server-only";
import { cacheLife } from "next/cache";

// Ключ читається лише на сервері й ніколи не потрапляє в браузер.
const TOKEN = process.env.TMDB_TOKEN?.trim();
export const tmdbEnabled = !!TOKEN;

// Країна, для якої показуємо, де подивитися фільм.
const COUNTRY = "UA";
const OFFERS = { flatrate: "за підпискою", free: "безкоштовно", ads: "безкоштовно з рекламою", rent: "оренда", buy: "купівля" };
const MAX_STILLS = 6;

type Find = { movie_results: { id: number; poster_path: string | null }[] };
type Video = { key: string; site: string; type: string; official: boolean; iso_639_1: string };
type Provider = { provider_id: number; provider_name: string; logo_path: string | null };
type Offers = { link: string } & Partial<Record<keyof typeof OFFERS, Provider[]>>;
type Details = {
  id: number;
  overview: string;
  tagline: string;
  title: string;
  backdrop_path: string | null;
  videos: { results: Video[] };
  credits: { cast: { id: number; name: string; character: string }[] };
  images: { backdrops: { file_path: string }[] };
  "watch/providers": { results: Record<string, Offers | undefined> };
  translations: { translations: { iso_639_1: string; data: { overview: string } }[] };
};
type Recommended = { results: { title: string; release_date?: string }[] };

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  // TMDB видає два види ключів: довгий токен (eyJ…) і короткий API key. Підходить будь-який.
  const headers: HeadersInit = {};
  if (TOKEN!.startsWith("eyJ")) headers.Authorization = `Bearer ${TOKEN}`;
  else url.searchParams.set("api_key", TOKEN!);
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`TMDB ${path}: HTTP ${res.status}`);
  return res.json();
}

// Помилки не ловимо всередині "use cache", інакше збій закешувався б на дні.
async function find(imdbId: string) {
  "use cache";
  cacheLife("days");
  const { movie_results } = await tmdb<Find>(`/find/${imdbId}`, { external_source: "imdb_id" });
  const movie = movie_results[0];
  return movie ? { id: movie.id, poster: movie.poster_path } : null;
}

async function details(tmdbId: number) {
  "use cache";
  cacheLife("days");
  const data = await tmdb<Details>(`/movie/${tmdbId}`, {
    language: "uk-UA",
    append_to_response: "videos,credits,translations,images,watch/providers",
    include_video_language: "uk,en,null",
    include_image_language: "null", // лише кадри без написів
  });
  const english = data.translations.translations.find((t) => t.iso_639_1 === "en" && t.data.overview)?.data.overview;
  const rank = (v: Video) =>
    (v.type === "Trailer" ? 4 : 0) + (v.official ? 1 : 0) + (v.iso_639_1 === "uk" ? 2 : 0);
  const trailer = data.videos.results
    .filter((v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser"))
    .sort((a, b) => rank(b) - rank(a))[0];
  return {
    title: data.title,
    overview: data.overview || english || "",
    overviewLang: data.overview ? "uk" : "en",
    trailer: trailer?.key ?? null,
    stills: data.images.backdrops.slice(0, MAX_STILLS).map((image) => image.file_path),
    watch: whereToWatch(data["watch/providers"].results[COUNTRY]),
    cast: data.credits.cast.slice(0, 8).map(({ id, name, character }) => ({ id, name, character })),
  };
}

/** TMDB групує сервіси за способом перегляду, а нам зручніше навпаки: сервіс і все, що він пропонує. */
function whereToWatch(offers: Offers | undefined) {
  if (!offers) return null;
  const services = new Map<number, { id: number; name: string; logo: string | null; ways: string[] }>();
  for (const [kind, way] of Object.entries(OFFERS) as [keyof typeof OFFERS, string][]) {
    for (const { provider_id: id, provider_name: name, logo_path: logo } of offers[kind] ?? []) {
      const service = services.get(id) ?? { id, name, logo, ways: [] };
      service.ways.push(way);
      services.set(id, service);
    }
  }
  return services.size ? { link: offers.link, services: [...services.values()] } : null;
}

async function recommended(tmdbId: number) {
  "use cache";
  cacheLife("days");
  const { results } = await tmdb<Recommended>(`/movie/${tmdbId}/recommendations`, { language: "en-US" });
  return results.map((r) => ({ title: r.title, year: Number(r.release_date?.slice(0, 4)) || 0 }));
}

async function safely<T>(work: () => Promise<T | null>): Promise<T | null> {
  if (!TOKEN) return null;
  try {
    return await work();
  } catch (error) {
    console.warn("TMDB недоступний:", error instanceof Error ? error.message : error);
    return null;
  }
}

export const getPosterPath = (imdbId: string) => safely(async () => (await find(imdbId))?.poster ?? null);

export const getDetails = (imdbId: string) =>
  safely(async () => {
    const movie = await find(imdbId);
    return movie && details(movie.id);
  });

export const getTmdbRecommendations = (imdbId: string) =>
  safely(async () => {
    const movie = await find(imdbId);
    return movie && recommended(movie.id);
  });
