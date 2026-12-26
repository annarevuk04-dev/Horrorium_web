import "server-only";
import { cacheLife } from "next/cache";
import { cache } from "react";
import { getFilm } from "./catalog";
import { toUkrainian } from "./translate";

export type Fact = { text: string; section: string; lang: "uk" | "en" };
export type WikiArticle = { lang: "uk" | "en"; title: string; url: string };
export type WikiInfo = { intro: { text: string; lang: "uk" | "en" } | null; facts: Fact[]; articles: WikiArticle[] };

const MAX_FACTS = 8;
const ENOUGH_FACTS = 4;
const GOOD_INTRO = 150;

// Беремо лише розділи про створення фільму та його вплив. «Сюжет» пропускаємо, щоб не було спойлерів.
const GOOD_SECTIONS = {
  uk: /факт|виробництв|створення|зйомк|знімання|кастинг|підбір актор|музик|саундтрек|спецефект|історія|вплив|спадщин|локаці|сценарі|розробка/i,
  en: /trivia|production|development|writing|casting|filming|photography|effects|music|score|soundtrack|legacy|influence|impact|title|design|make-?up|location|inspiration/i,
};
const BAD_SECTIONS = {
  uk: /сюжет|ролях|актори|персонаж|приміт|посилання|джерела|див\. також|нагород|касов|критик/i,
  en: /plot|synopsis|^cast$|characters|references|notes|external|see also|further|bibliography|track ?list|home media|box office|accolades|awards|sequel|remake/i,
};
// Слова, що зазвичай видають справді цікаву деталь.
const HOOKS = {
  uk: /спочатку|вперше|перш|справжн|реальн|насправді|відмов|натхн|імпровіз|замість|заборон|бюджет|єдин|через те|таємн|випадков|кубик|\d/gi,
  en: /originally|first choice|first|real|actual|refused|turned down|inspired|improvis|instead|banned|budget|only|secret|accident|injur|cameo|invented|nightmare|based on|never|\d/gi,
};

// Вікімедіа обмежує частоту запитів (HTTP 429) і каже, скільки зачекати. Доти її не турбуємо.
let pausedUntil = 0;

// Заголовки англійських розділів перекладаємо, щоб сторінка читалася однією мовою.
const SECTION_NAMES: [RegExp, string][] = [
  [/pre-?production/i, "Підготовка"], [/post-?production|editing/i, "Монтаж"], [/writing|script|screenplay/i, "Сценарій"],
  [/cast/i, "Вибір акторів"], [/film(ing)? location|location/i, "Місця зйомок"], [/filming|photography|principal/i, "Зйомки"],
  [/effect|make-?up|creature/i, "Спецефекти"], [/music|score|soundtrack/i, "Музика"], [/inspiration/i, "Джерела натхнення"],
  [/title/i, "Назва"], [/design|sets?\b/i, "Художнє оформлення"], [/development|conception|origin/i, "Задум"],
  [/legacy|influence|impact|reassessment|retrospective/i, "Вплив і спадщина"], [/release|marketing/i, "Вихід на екрани"],
];

/** Назва розділу українською, а для невідомого англійського розділу загальна «Зі створення фільму». */
const sectionName = ({ section, lang }: Fact) =>
  lang === "uk" ? section : (SECTION_NAMES.find(([pattern]) => pattern.test(section))?.[1] ?? "Зі створення фільму");

async function api<T>(host: string, params: Record<string, string>): Promise<T> {
  if (Date.now() < pausedUntil) throw new Error(`${host}: пауза після HTTP 429`);
  const url = new URL(`https://${host}/w/api.php`);
  url.search = new URLSearchParams({ format: "json", formatversion: "2", ...params }).toString();
  const res = await fetch(url, {
    headers: { "User-Agent": "Horrorium/0.1 (non-commercial film catalogue)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 429) pausedUntil = Date.now() + (Number(res.headers.get("retry-after")) || 30) * 1000;
  if (!res.ok) throw new Error(`${host}: HTTP ${res.status}`);
  const data = await res.json();
  // MediaWiki може повернути помилку з кодом 200. Без цієї перевірки збій виглядав би як «статті немає».
  if (data.error) throw new Error(`${host}: ${data.error.code}`);
  return data;
}

const toArticles = (titles: { uk?: string; en?: string }): WikiArticle[] =>
  (["uk", "en"] as const).flatMap((lang) => {
    const title = titles[lang];
    const slug = title && encodeURIComponent(title.replaceAll(" ", "_"));
    return title ? [{ lang, title, url: `https://${lang}.wikipedia.org/wiki/${slug}` }] : [];
  });

/** Для фільмів, статей яких немає в каталозі: шукає їх у Вікіданих за id з IMDb або номером TMDB. */
async function findArticles(id: string): Promise<WikiArticle[]> {
  const found = await api<{ query: { search: { title: string }[] } }>("www.wikidata.org", {
    action: "query",
    list: "search",
    srsearch: `haswbstatement:${id.startsWith("tmdb-") ? `P4947=${id.slice(5)}` : `P345=${id}`}`,
    srlimit: "3",
  });
  const entity = found.query.search[0]?.title;
  if (!entity) return [];
  const data = await api<{ entities: Record<string, { sitelinks?: Record<string, { title: string }> }> }>(
    "www.wikidata.org",
    { action: "wbgetentities", ids: entity, props: "sitelinks", sitefilter: "ukwiki|enwiki" },
  );
  const links = data.entities[entity]?.sitelinks ?? {};
  return toArticles({ uk: links.ukwiki?.title, en: links.enwiki?.title });
}

async function readArticle({ lang, title }: WikiArticle) {
  const data = await api<{ query: { pages: { extract?: string }[] } }>(`${lang}.wikipedia.org`, {
    action: "query",
    prop: "extracts",
    explaintext: "1",
    exsectionformat: "wiki",
    redirects: "1",
    titles: title,
  });
  const text = data.query.pages[0]?.extract ?? "";
  const [intro] = text.split(/^==/m, 1);
  return { intro: shorten(intro.trim().split("\n")[0] ?? "", lang, 600), facts: extractFacts(text, lang) };
}

/** Перші цілі речення абзацу в межах ліміту. Ніколи не ріже посеред речення. */
function shorten(paragraph: string, lang: "uk" | "en", limit: number) {
  const clean = paragraph.replace(/\s+/g, " ").trim();
  let result = "";
  for (const { segment } of new Intl.Segmenter(lang, { granularity: "sentence" }).segment(clean)) {
    if ((result + segment).trim().length > limit) break;
    result += segment;
  }
  return result.trim();
}

function extractFacts(text: string, lang: "uk" | "en"): Fact[] {
  const path: string[] = [];
  const candidates: (Fact & { score: number; order: number })[] = [];
  for (const line of text.split("\n")) {
    const heading = line.match(/^(={2,6})\s*(.+?)\s*\1\s*$/);
    if (heading) {
      const depth = heading[1].length - 2;
      path.length = depth;
      path[depth] = heading[2];
      continue;
    }
    const sections = path.filter(Boolean);
    if (!sections.some((s) => GOOD_SECTIONS[lang].test(s)) || sections.some((s) => BAD_SECTIONS[lang].test(s))) continue;
    const fact = shorten(line, lang, 380);
    if (fact.length < 70 || !/[.!?»"”)]$/.test(fact)) continue;
    const hooks = new Set(fact.toLowerCase().match(HOOKS[lang])).size;
    const bonus = sections.some((s) => /факт|trivia/i.test(s)) ? 5 : 0;
    candidates.push({ text: fact, section: sections.at(-1)!, lang, score: hooks + bonus, order: candidates.length });
  }
  const perSection = new Map<string, number>();
  return candidates
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .filter(({ section, score }) => {
      const used = perSection.get(section) ?? 0;
      perSection.set(section, used + 1);
      return score >= 5 || used < 2;
    })
    .slice(0, MAX_FACTS)
    .sort((a, b) => a.order - b.order)
    .map(({ text, section, lang }) => ({ text, section, lang }));
}

async function loadWiki(id: string): Promise<WikiInfo> {
  "use cache";
  cacheLife("days");
  const known = getFilm(id)?.wiki;
  const articles = known ? toArticles(known) : await findArticles(id);
  const pages = [];
  let facts: Fact[] = [];
  // Українська стаття перша. Англійську читаємо, лише якщо фактів замало: так удвічі менше запитів.
  for (const article of articles) {
    if (facts.length >= ENOUGH_FACTS) break;
    const page = await readArticle(article);
    pages.push({ ...page, lang: article.lang });
    facts = [...facts, ...page.facts].slice(0, MAX_FACTS);
  }
  // Українські статті часто починаються одним коротким реченням. Тоді краще взяти змістовніший вступ з англійської.
  const withIntro = pages.find((page) => page.intro.length >= GOOD_INTRO) ?? pages.find((page) => page.intro);
  return { intro: withIntro ? { text: withIntro.intro, lang: withIntro.lang } : null, facts, articles };
}

/** cache() обʼєднує однакові виклики в межах однієї сторінки: опис і факти беруться за один раз.
 * null означає, що Вікіпедія не відповіла; порожні facts, що фактів там немає. */
export const getWiki = cache(async (id: string): Promise<WikiInfo | null> => {
  try {
    return await loadWiki(id);
  } catch (error) {
    console.warn("Вікіпедія недоступна:", error instanceof Error ? error.message : error);
    return null;
  }
});

/** Усі факти українською: англійські перекладає. missing: скільки фактів перекласти не вдалося, їх не показуємо. */
export async function ukrainianFacts({ facts, articles }: WikiInfo) {
  const english = facts.filter((fact) => fact.lang === "en");
  const article = articles.find(({ lang }) => lang === "en");
  const texts = english.length && article ? await toUkrainian(article.title, english.map((fact) => fact.text)) : [];
  return {
    facts: facts.flatMap((fact) => {
      const text = fact.lang === "uk" ? fact.text : texts?.[english.indexOf(fact)];
      return text ? [{ text, section: sectionName(fact) }] : [];
    }),
    translated: !!texts?.length,
    missing: texts ? 0 : english.length,
  };
}

/** Вступ статті українською, за потреби перекладений. null, якщо вступу немає або перекласти не вдалося. */
export async function ukrainianIntro({ intro, articles }: WikiInfo) {
  const article = articles.find(({ lang }) => lang === intro?.lang);
  if (!intro || !article) return null;
  if (intro.lang === "uk") return { text: intro.text, article, translated: false };
  const text = (await toUkrainian(article.title, [intro.text]))?.[0];
  return text ? { text, article, translated: true } : null;
}
