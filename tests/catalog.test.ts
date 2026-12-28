import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { PAGE_SIZE, parseQuery, searchCatalog } from "@/lib/catalog";
import type { Film } from "@/lib/types";

// Пошук, фільтри й сортування архіву на вигаданому каталозі. Справжнього каталогу в git немає, і тести його не читають.

let number = 0;
const film = (id: string, fields: Partial<Film>): Film =>
  ({ id, tmdb: ++number, title: id, year: 1955, rating: 0, votes: 0, genres: [], tags: [], directors: [], countries: [], ...fields });

const main = { tags: ["main"] };
const FILMS = [
  film("castle", { ...main, title: "Castle", uk: "Замок", year: 1980, runtime: 120, rating: 8, votes: 10_000, directors: ["Anna Black"], countries: ["GB"] }),
  film("castle-two", { ...main, title: "Castle Two", year: 1989, runtime: 121, rating: 7, votes: 1000, genres: ["Comedy"] }),
  film("curee", { tags: ["main", "vampire"], title: "The Prey", original: "Curée, La", year: 1990, runtime: 90, rating: 6, votes: 500 }),
  film("awful", { ...main, title: "Old Castle", year: 1975, runtime: 91, rating: 3, votes: 2000 }),
  // Десятка від жменьки людей.
  film("lucky", { ...main, title: "Lucky", aka: ["Shchaslyvchyk"], year: 2001, runtime: 80, rating: 10, votes: 5 }),
  // Голосів замало для рейтингу, тривалість невідома.
  film("unrated", { ...main, title: "Old", year: 1915, rating: 0, votes: 2 }),
  // Ще дві сторінки фільмів без рейтингу й тривалості.
  ...Array.from({ length: PAGE_SIZE * 2 }, (_, i) => film(`filler-${i}`, { tags: ["filler"] })),
];

const home = process.cwd();
const folder = mkdtempSync(path.join(tmpdir(), "horrorium-"));

before(() => {
  // Каталог читається з теки, де запущено сайт, і лише під час першого пошуку.
  mkdirSync(path.join(folder, "data"));
  writeFileSync(path.join(folder, "data", "catalog.json"), JSON.stringify(FILMS));
  process.chdir(folder);
});

after(() => {
  process.chdir(home);
  rmSync(folder, { recursive: true });
});

/** Пошук так, як його робить сторінка: від параметрів адреси до списку фільмів. */
const search = (params: Record<string, string>) => searchCatalog(parseQuery(params));
const ids = (params: Record<string, string>) => search(params).films.map(({ id }) => id);
const found = (params: Record<string, string>, expected: string[]) => assert.deepEqual(ids(params).sort(), [...expected].sort());

test("адреса без параметрів дає звичайні налаштування", () => {
  assert.deepEqual(parseQuery({}), {
    q: "", director: undefined, sort: "popular", decade: undefined, tag: undefined, genre: undefined, country: undefined,
    minRating: 0, maxRuntime: 0, page: 1,
  });
});

test("усі параметри адреси доходять до запиту", () => {
  assert.deepEqual(
    parseQuery({ q: " замок ", director: "Anna Black", sort: "rating", decade: "1980", tag: "main", genre: "Comedy", country: "GB", rating: "6.5", runtime: "90", page: "3" }),
    { q: "замок", director: "Anna Black", sort: "rating", decade: 1980, tag: "main", genre: "Comedy", country: "GB", minRating: 6.5, maxRuntime: 90, page: 3 });
});

test("зіпсована адреса не ламає пошук", () => {
  for (const value of ["", "abc", "-5", "0", "NaN", "Infinity"]) {
    const query = parseQuery({ rating: value, runtime: value, decade: value, page: value });
    assert.deepEqual([query.minRating, query.maxRuntime, query.decade, query.page], [0, 0, undefined, 1], JSON.stringify(value));
  }
  for (const sort of ["щось", "toString", "__proto__"]) assert.equal(parseQuery({ sort }).sort, "popular", sort);
  assert.equal(parseQuery({ page: "2.7" }).page, 2);
  assert.equal(parseQuery({ q: ["перший", "другий"] }).q, "перший");
  assert.equal(parseQuery({ q: "а".repeat(500) }).q.length, 100);
});

test("без фільтрів архів показує весь каталог, зокрема фільми без рейтингу", () => {
  assert.equal(search({}).total, FILMS.length);
  assert.ok(ids({ tag: "main" }).includes("unrated"));
});

test("фільтр рейтингу: межа включно, фільми без рейтингу сховано", () => {
  found({ rating: "7" }, ["castle", "castle-two", "lucky"]);
  found({ rating: "7.1" }, ["castle", "lucky"]);
  found({ rating: "1" }, ["castle", "castle-two", "curee", "awful", "lucky"]);
});

test("фільтр тривалості: межа включно, фільми з невідомою тривалістю сховано", () => {
  found({ runtime: "90" }, ["curee", "lucky"]);
  found({ runtime: "105" }, ["curee", "lucky", "awful"]);
  found({ runtime: "120" }, ["curee", "lucky", "awful", "castle"]);
});

test("фільтр десятиліття: від першого до останнього року, а все до 1920 разом із двадцятими", () => {
  found({ decade: "1980" }, ["castle", "castle-two"]);
  found({ decade: "1990" }, ["curee"]);
  found({ decade: "1920" }, ["unrated"]);
});

test("фільтри піджанру, жанру, країни й режисера", () => {
  found({ tag: "vampire" }, ["curee"]);
  found({ genre: "Comedy" }, ["castle-two"]);
  found({ country: "GB" }, ["castle"]);
  found({ director: "Anna Black" }, ["castle"]);
  found({ tag: "немає такого" }, []);
});

test("кілька фільтрів діють разом", () => {
  found({ decade: "1980", rating: "7", runtime: "120" }, ["castle"]);
  found({ q: "castle", runtime: "105" }, ["awful"]);
});

test("пошук знаходить назву будь-якою мовою, без огляду на регістр, наголоси й розділові знаки", () => {
  found({ q: "ЗАМОК" }, ["castle"]);
  found({ q: "curee la" }, ["curee"]);
  found({ q: "La Curée!" }, ["curee"]);
  found({ q: "shchas" }, ["lucky"]);
});

test("пошук дивиться лише на назви, а самі розділові знаки не показують увесь архів", () => {
  found({ q: "Anna Black" }, []);
  found({ q: "?!" }, []);
});

test("за замовчуванням точна назва перша, далі ті, що з неї починаються, хоч би скільки було голосів", () => {
  assert.deepEqual(ids({ q: "old" }), ["unrated", "awful"]);
  assert.deepEqual(ids({ q: "castle" }), ["castle", "castle-two", "awful"]);
  assert.deepEqual(ids({ q: "castle", sort: "oldest" }), ["awful", "castle", "castle-two"], "інше сортування важливіше за точність назви");
});

test("сортування за рейтингом: десятка від кількох людей не перша, фільми без рейтингу останні", () => {
  assert.deepEqual(ids({ tag: "main", sort: "rating" }), ["castle", "castle-two", "lucky", "curee", "awful", "unrated"]);
});

test("решта сортувань", () => {
  assert.deepEqual(ids({ tag: "main" }), ["castle", "awful", "castle-two", "curee", "lucky", "unrated"]);
  assert.deepEqual(ids({ tag: "main", sort: "obscure" }), ["unrated", "lucky", "curee", "castle-two", "awful", "castle"]);
  assert.deepEqual(ids({ tag: "main", sort: "newest" }), ["lucky", "curee", "castle-two", "castle", "awful", "unrated"]);
  assert.deepEqual(ids({ tag: "main", sort: "oldest" }), ["unrated", "awful", "castle", "castle-two", "curee", "lucky"]);
});

test("сторінки не гублять і не повторюють фільмів, а завеликий номер веде на останню", () => {
  const pages = ["1", "2", "3"].map((page) => search({ page }));
  assert.deepEqual(pages.map(({ films }) => films.length), [PAGE_SIZE, PAGE_SIZE, 6]);
  assert.equal(new Set(pages.flatMap(({ films }) => films.map(({ id }) => id))).size, FILMS.length);
  assert.deepEqual(search({ page: "99" }), pages[2]);
  assert.deepEqual(search({ q: "немає такого", page: "5" }), { total: 0, pages: 1, page: 1, films: [] });
});
