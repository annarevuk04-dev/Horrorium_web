// Збирає data/catalog.json: повнометражні жахи з TMDB, доповнені Вікіданими.
// Піджанри беремо з обох джерел: коди wd і tmdb у lib/labels.json.
//   npm run catalog              довантажити з TMDB лише те, чого ще немає в data/raw
//   npm run catalog -- --fresh   завантажити все заново, разом зі свіжими рейтингами (близько 15 хвилин)
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { FILM_PARTS, toFilm } from "../lib/tmdb-film.ts";

// На Vercel між збірками зберігається лише .next/cache, тож без цього щоразу завантажували б усе заново.
const RAW = new URL(process.env.VERCEL ? "../.next/cache/tmdb.jsonl" : "../data/raw/tmdb.jsonl", import.meta.url);
const OUT = new URL("../data/catalog.json", import.meta.url);
const ENV = new URL("../.env.local", import.meta.url);
const labels = JSON.parse(readFileSync(new URL("../lib/labels.json", import.meta.url), "utf8"));
const PORN = "Q185529";
const HORROR = "27";
const MIN_RUNTIME = 60;
const FIRST_DAY = "1890-01-01";
const PER_SECOND = 30; // TMDB просить не більше ніж близько 40 запитів на секунду
const MAX_AGE = 150 * 24 * 3600 * 1000; // умови TMDB дозволяють зберігати дані не довше 6 місяців

if (existsSync(ENV)) process.loadEnvFile(ENV);
const TOKEN = process.env.TMDB_TOKEN?.trim();
if (!TOKEN) throw new Error("Немає ключа TMDB: додай TMDB_TOKEN у файл .env.local, як описано в .env.example, або в Environment Variables на Vercel.");

const started = Date.now();
const today = new Date(started).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Запит разом із читанням відповіді: якщо вона обірветься на півдорозі, це теж невдача, яку можна повторити. */
async function request(url, options) {
  try {
    const res = await fetch(url, options);
    return { ok: res.ok, status: res.status, wait: Number(res.headers.get("retry-after")), data: res.ok ? await res.json() : null };
  } catch (error) {
    return { ok: false, status: error.message };
  }
}

// 1. TMDB: перелік фільмів, рейтинги, голоси, режисери, країни, постери
let slot = 0;
async function tmdb(path, params, attempt = 1) {
  slot = Math.max(slot + 1000 / PER_SECOND, Date.now());
  await sleep(slot - Date.now());
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  url.search = new URLSearchParams(params).toString();
  const headers = {};
  if (TOKEN.startsWith("eyJ")) headers.Authorization = `Bearer ${TOKEN}`;
  else url.searchParams.set("api_key", TOKEN);
  const res = await request(url, { headers, signal: AbortSignal.timeout(20_000) });
  if (res.ok) return res.data;
  if (res.status === 404) return null; // фільм на TMDB видалили
  if (attempt === 5 || res.status === 401) throw new Error(`TMDB ${path}: ${res.status}`);
  await sleep((res.wait || attempt * 2) * 1000);
  return tmdb(path, params, attempt + 1);
}

async function inParallel(items, work) {
  const queue = items.values();
  await Promise.all(Array.from({ length: 24 }, async () => { for (const item of queue) await work(item); }));
}

/** TMDB віддає не більше 500 сторінок на запит, тож завеликий проміжок часу ділимо навпіл. */
async function discover(from, to, found, extra) {
  const params = {
    with_genres: HORROR, include_adult: "false", "with_runtime.gte": MIN_RUNTIME, "vote_count.gte": 1,
    "primary_release_date.gte": from, "primary_release_date.lte": to, sort_by: "primary_release_date.asc", ...extra,
  };
  const first = await tmdb("/discover/movie", params);
  if (first.total_pages >= 500) {
    const middle = (Date.parse(from) + Date.parse(to)) / 2;
    const day = (time) => new Date(time).toISOString().slice(0, 10);
    await Promise.all([discover(from, day(middle), found, extra), discover(day(middle + 86_400_000), to, found, extra)]);
    return;
  }
  const add = (page) => page.results.forEach((movie) => found.add(movie.id));
  add(first);
  const pages = Array.from({ length: Math.max(0, first.total_pages - 1) }, (_, i) => i + 2);
  await inParallel(pages, async (page) => add(await tmdb("/discover/movie", { ...params, page })));
}

/** Піджанри за тегами TMDB: для кожного піджанру питаємо всі фільми, що мають хоча б один із його тегів. */
async function readTags() {
  const byTag = new Map();
  await Promise.all(Object.entries(labels.tags).map(async ([tag, { tmdb: ids }]) => {
    byTag.set(tag, new Set());
    await discover(FIRST_DAY, today, byTag.get(tag), { with_keywords: ids.join("|") });
  }));
  return byTag;
}

/** Залишаємо лише те, що потрібне каталогу: повна відповідь у десятки разів більша. */
const slim = (movie) => ({
  at: started,
  id: movie.id,
  imdb_id: movie.imdb_id,
  adult: movie.adult,
  title: movie.title,
  original_title: movie.original_title,
  release_date: movie.release_date,
  runtime: movie.runtime,
  vote_average: movie.vote_average,
  vote_count: movie.vote_count,
  poster_path: movie.poster_path,
  genres: movie.genres,
  production_countries: movie.production_countries,
  credits: { crew: movie.credits.crew.filter((p) => p.job === "Director").map(({ name, job }) => ({ name, job })) },
  translations: { translations: movie.translations.translations.filter((t) => t.iso_639_1 === "uk") },
  alternative_titles: movie.alternative_titles,
});

function readSaved() {
  const saved = new Map();
  if (!existsSync(RAW) || process.argv.includes("--fresh")) return saved;
  for (const line of readFileSync(RAW, "utf8").split("\n")) {
    if (!line.endsWith("}")) continue; // останній рядок міг обірватися, якщо скрипт зупинили
    const movie = JSON.parse(line);
    if (started - movie.at < MAX_AGE) saved.set(movie.id, movie);
  }
  return saved;
}

/** Подробиці кожного фільму. Пишемо їх на диск одразу, щоб після зупинки не починати спочатку. */
async function readMovies(ids) {
  const saved = readSaved();
  writeFileSync(RAW, [...saved.values()].map((movie) => `${JSON.stringify(movie)}\n`).join(""));
  const missing = ids.filter((id) => !saved.has(id));
  console.log(`Фільмів на TMDB: ${ids.length}, завантажую ${missing.length}…`);
  let done = 0;
  await inParallel(missing, async (id) => {
    const movie = await tmdb(`/movie/${id}`, { language: "en-US", append_to_response: FILM_PARTS });
    if (movie) {
      saved.set(id, slim(movie));
      appendFileSync(RAW, `${JSON.stringify(saved.get(id))}\n`);
    }
    if (++done % 2000 === 0) console.log(`  ${done} з ${missing.length}`);
  });
  return ids.flatMap((id) => saved.get(id) ?? []);
}

// 2. Вікідані: піджанри, українські назви, статті у Вікіпедії
async function sparql(query, attempt = 1) {
  const res = await request("https://query.wikidata.org/sparql", {
    method: "POST",
    headers: {
      "User-Agent": "Horrorium/0.1 (non-commercial film catalogue)",
      Accept: "application/sparql-results+json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ query }),
    signal: AbortSignal.timeout(60_000),
  });
  if (res.ok) {
    return res.data.results.bindings.map((row) =>
      Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v.value.replace(/^http:\/\/www\.wikidata\.org\/entity\//, "")])),
    );
  }
  if (attempt === 3) throw new Error(`Вікідані не відповіли: ${res.status}`);
  await new Promise((resolve) => setTimeout(resolve, attempt * 5000));
  return sparql(query, attempt + 1);
}

/** Назви довантажуємо порціями: один великий запит не вкладається в ліміт часу Вікіданих. */
async function namesFor(ids, lang) {
  const names = new Map();
  const queue = [];
  for (let i = 0; i < ids.length; i += 1500) queue.push(ids.slice(i, i + 1500));
  await Promise.all(
    [1, 2, 3].map(async () => {
      for (let batch = queue.pop(); batch; batch = queue.pop()) {
        const values = batch.map((id) => `wd:${id}`).join(" ");
        const rows = await sparql(`SELECT ?e ?l { VALUES ?e { ${values} } ?e rdfs:label ?l. FILTER(LANG(?l)="${lang}") }`);
        for (const { e, l } of rows) names.set(e, l);
      }
    }),
  );
  return names;
}

async function readWikidata() {
  const horror = "?f wdt:P136/wdt:P279* wd:Q200092.";
  const article = (lang) => `?a schema:about ?f; schema:isPartOf <https://${lang}.wikipedia.org/>; schema:name ?v.`;
  const [ids, genres, uk, en] = await Promise.all([
    sparql(`SELECT ?f ?imdb ?tmdb { ${horror} OPTIONAL { ?f wdt:P345 ?imdb } OPTIONAL { ?f wdt:P4947 ?tmdb } }`),
    sparql(`SELECT ?f ?v { ${horror} ?f wdt:P136 ?v. }`),
    ...["uk", "en"].map((lang) => sparql(`SELECT ?f ?v { ${horror} ${article(lang)} }`)),
  ]);
  const entities = [...new Set(ids.map((row) => row.f))].filter((id) => /^Q\d+$/.test(id));
  return { ids, genres, articles: { uk, en }, ukTitles: await namesFor(entities, "uk") };
}

const invert = (group) =>
  new Map(Object.entries(group).flatMap(([key, { wd }]) => wd.map((id) => [id, key])));

for (const file of [RAW, OUT]) mkdirSync(new URL(".", file), { recursive: true });
console.time("Готово за");
const found = new Set();
const [wiki, tagged] = await Promise.all([readWikidata(), readTags(), discover(FIRST_DAY, today, found)]);
// Вікідані нових фільмів не додають: там жахами названо й «Убити Білла», і «Гравітацію».

const films = new Map(); // за номером TMDB
const byImdb = new Map();
for (const movie of await readMovies([...found])) {
  if (movie.adult || !movie.vote_count || !(movie.runtime >= MIN_RUNTIME)) continue;
  if (!movie.release_date || movie.release_date > today) continue;
  const film = toFilm(movie, labels.countries);
  const twin = byImdb.get(film.id);
  if (twin && twin.votes >= film.votes) continue; // той самий фільм на TMDB додали двічі
  if (twin) films.delete(twin.tmdb);
  films.set(film.tmdb, film);
  byImdb.set(film.id, film);
}

const tagOf = invert(labels.tags);
const filmOf = new Map();
for (const { f, imdb, tmdb: id } of wiki.ids) {
  const film = films.get(Number(id)) ?? byImdb.get(imdb);
  if (film) filmOf.set(f, film);
}
for (const { f, v } of wiki.genres) {
  const film = filmOf.get(f);
  if (!film) continue;
  if (v === PORN) films.delete(film.tmdb);
  const tag = tagOf.get(v);
  if (tag && !film.tags.includes(tag)) film.tags.push(tag);
  // «Будка (фільм, 1972)» → «Будка»
  const uk = wiki.ukTitles.get(f)?.replace(/\s*\([^)]*\)$/, "");
  if (uk && /[а-яіїєґ]/i.test(uk) && uk !== film.title) film.uk = uk;
}
// Вікідані точніші, але знають мало фільмів, тож теги TMDB дописуємо після них
for (const [tag, ids] of tagged) {
  for (const id of ids) {
    const film = films.get(id);
    if (film && !film.tags.includes(tag)) film.tags.push(tag);
  }
}
for (const [lang, rows] of Object.entries(wiki.articles)) {
  for (const { f, v } of rows) {
    const film = filmOf.get(f);
    if (film) film.wiki = { ...film.wiki, [lang]: v };
  }
}

const list = [...films.values()].sort((a, b) => b.votes - a.votes);
if (list.length < 20_000) throw new Error(`Підозріло мало фільмів: ${list.length}. Старий каталог не змінено.`);
writeFileSync(OUT, `[\n${list.map((film) => JSON.stringify(film)).join(",\n")}\n]\n`);

const count = (test) => list.filter(test).length;
console.log(`Фільмів: ${list.length}, з рейтингом: ${count((f) => f.rating)}, з id IMDb: ${count((f) => f.id.startsWith("tt"))}`);
console.log(`  з піджанром: ${count((f) => f.tags.length)}, з режисером: ${count((f) => f.directors.length)}, з постером: ${count((f) => f.poster)}`);
console.log(`  з країною: ${count((f) => f.countries.length)}, з українською назвою: ${count((f) => f.uk)}, зі статтею у Вікіпедії: ${count((f) => f.wiki)}`);
console.timeEnd("Готово за");
