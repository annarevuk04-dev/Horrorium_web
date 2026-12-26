// Збирає data/catalog.json: усі повнометражні жахи з рейтингом IMDb.
//   npm run catalog              взяти вже завантажені файли IMDb з data/raw
//   npm run catalog -- --fresh   спершу завантажити свіжі файли (близько 240 МБ)
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";

const RAW = new URL("../data/raw/", import.meta.url);
const OUT = new URL("../data/catalog.json", import.meta.url);
const labels = JSON.parse(readFileSync(new URL("../lib/labels.json", import.meta.url), "utf8"));
const FILES = ["title.ratings.tsv.gz", "title.basics.tsv.gz"];
const PORN = "Q185529";

// 1. Файли IMDb
mkdirSync(RAW, { recursive: true });
await Promise.all(
  FILES.map(async (name) => {
    if (existsSync(new URL(name, RAW)) && !process.argv.includes("--fresh")) return;
    console.log(`Завантажую ${name}…`);
    const res = await fetch(`https://datasets.imdbws.com/${name}`);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(new URL(name, RAW)));
  }),
);

const readRows = (name) =>
  createInterface({ input: createReadStream(new URL(name, RAW)).pipe(createGunzip()), crlfDelay: Infinity });

async function readImdb() {
  const ratings = new Map();
  for await (const line of readRows(FILES[0])) {
    const [id, rating, votes] = line.split("\t");
    ratings.set(id, [Number(rating), Number(votes)]);
  }
  const films = new Map();
  for await (const line of readRows(FILES[1])) {
    if (!line.includes("Horror")) continue;
    const [id, type, title, original, adult, year, , runtime, genreList] = line.split("\t");
    const genres = genreList.split(",");
    const score = ratings.get(id);
    if (!genres.includes("Horror") || (type !== "movie" && type !== "tvMovie") || adult !== "0") continue;
    if (!score || year === "\\N") continue;
    films.set(id, {
      id,
      title,
      original: original !== title ? original : undefined,
      year: Number(year),
      runtime: runtime === "\\N" ? undefined : Number(runtime),
      rating: score[0],
      votes: score[1],
      genres: genres.filter((g) => g !== "Horror"),
      tags: [],
      directors: [],
      countries: [],
    });
  }
  return films;
}

// 2. Вікідані: піджанри, режисери, країни, українські назви
async function sparql(query, attempt = 1) {
  const res = await fetch("https://query.wikidata.org/sparql", {
    method: "POST",
    headers: {
      "User-Agent": "Horrorium/0.1 (non-commercial film catalogue)",
      Accept: "application/sparql-results+json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ query }),
    signal: AbortSignal.timeout(60_000),
  }).catch((error) => ({ ok: false, status: error.message }));
  if (res.ok) {
    const { results } = await res.json();
    return results.bindings.map((row) =>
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
  const horror = "?f wdt:P136/wdt:P279* wd:Q200092; wdt:P345 ?imdb";
  const article = (lang) => `?a schema:about ?f; schema:isPartOf <https://${lang}.wikipedia.org/>; schema:name ?v.`;
  const [genres, directors, countries] = await Promise.all([
    sparql(`SELECT ?f ?imdb ?v { ${horror}; wdt:P136 ?v. }`),
    sparql(`SELECT ?imdb ?v { ${horror}; wdt:P57 ?v. }`),
    sparql(`SELECT ?imdb ?v { ${horror}; wdt:P495 ?v. }`),
  ]);
  // Адреси статей беремо наперед, щоб сторінка фільму не робила зайвих запитів до Вікімедіа.
  const [ukArticles, enArticles] = await Promise.all(
    ["uk", "en"].map((lang) => sparql(`SELECT ?imdb ?v { ${horror}. ${article(lang)} }`)),
  );
  const unique = (rows, key) => [...new Set(rows.map((r) => r[key]))].filter((id) => /^Q\d+$/.test(id));
  const [ukTitles, directorNames] = await Promise.all([
    namesFor(unique(genres, "f"), "uk"),
    namesFor(unique(directors, "v"), "en"),
  ]);
  return { genres, directors, countries, ukTitles, directorNames, articles: { uk: ukArticles, en: enArticles } };
}

const invert = (group) =>
  new Map(Object.entries(group).flatMap(([key, { wd }]) => wd.map((id) => [id, key])));

console.time("Готово за");
const [films, wiki] = await Promise.all([readImdb(), readWikidata()]);
const tagOf = invert(labels.tags);
const countryOf = invert(labels.countries);
const add = (id, field, value) => {
  const film = films.get(id);
  if (film && value && !film[field].includes(value)) film[field].push(value);
};

for (const { f, imdb, v } of wiki.genres) {
  if (v === PORN) films.delete(imdb);
  add(imdb, "tags", tagOf.get(v));
  const film = films.get(imdb);
  // «Будка (фільм, 1972)» → «Будка»
  const uk = wiki.ukTitles.get(f)?.replace(/\s*\([^)]*\)$/, "");
  if (film && uk && /[а-яіїєґ]/i.test(uk) && uk !== film.title) film.uk = uk;
}
for (const { imdb, v } of wiki.directors) add(imdb, "directors", wiki.directorNames.get(v));
for (const { imdb, v } of wiki.countries) add(imdb, "countries", countryOf.get(v));
for (const [lang, rows] of Object.entries(wiki.articles)) {
  for (const { imdb, v } of rows) {
    const film = films.get(imdb);
    if (film) film.wiki = { ...film.wiki, [lang]: v };
  }
}

const list = [...films.values()].sort((a, b) => b.votes - a.votes);
if (list.length < 20_000) throw new Error(`Підозріло мало фільмів: ${list.length}. Старий каталог не змінено.`);
writeFileSync(OUT, `[\n${list.map((film) => JSON.stringify(film)).join(",\n")}\n]\n`);

const count = (test) => list.filter(test).length;
console.log(`Фільмів: ${list.length}`);
console.log(`  з піджанром: ${count((f) => f.tags.length)}, з режисером: ${count((f) => f.directors.length)}`);
console.log(`  з країною: ${count((f) => f.countries.length)}, з українською назвою: ${count((f) => f.uk)}, зі статтею у Вікіпедії: ${count((f) => f.wiki)}`);
console.timeEnd("Готово за");
