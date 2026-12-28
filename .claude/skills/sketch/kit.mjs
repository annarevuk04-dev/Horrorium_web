// Заготовка для ескізів: стилі, шрифти й намальовані обкладинки сайту в одному файлі HTML. Приклад у SKILL.md.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const read = (name) => readFileSync(path.join(ROOT, name), "utf8");

// Малюнки й правила беремо просто з Cover.tsx, щоб ескіз не відставав від сайту.
const source = read("components/Cover.tsx");
const block = (name) => {
  const start = source.indexOf("= {", source.indexOf(`const ${name}`)) + 3;
  return source.slice(start, source.indexOf("\n};", start));
};
const MOTIFS = {};
for (const [, name, jsx] of block("MOTIFS").matchAll(/\n {2}(\w+): ([\s\S]*?)(?=\n {2}\w+: |$)/g)) {
  MOTIFS[name] = jsx.replace(/,\s*$/, "").replace(/^\(\s*|\s*\)$/g, "").replace(/<\/?>/g, "")
    .replace(/strokeWidth/g, "stroke-width").replace(/strokeLinecap/g, "stroke-linecap").replace(/strokeLinejoin/g, "stroke-linejoin");
}
const BY_TAG = new Function(`return {${block("BY_TAG")}}`)();
const FALLBACK = new Function(`return ${source.match(/const FALLBACK[^=]*= (\[[^\]]*\])/)[1]}`)();

const films = new Map(JSON.parse(read("data/catalog.json")).map((film) => [film.id, film]));
export function film(id) {
  const found = films.get(id);
  if (!found) throw new Error(`Фільму ${id} немає в каталозі`);
  return { ...found, name: found.uk ?? found.title, decade: Math.min(2020, Math.max(1920, Math.floor(found.year / 10) * 10)) };
}

export function cover({ id, name, year, tags, directors, decade }) {
  const number = Number(id.replace(/\D/g, ""));
  const fitting = [...new Set(tags.flatMap((tag) => BY_TAG[tag] ?? []))];
  const motifs = fitting.length ? fitting : FALLBACK;
  const longest = Math.max(...name.split(/\s+/).map((word) => word.length));
  const size = longest > 14 || name.length > 55 ? "xs" : longest > 11 || name.length > 34 ? "s" : longest > 8 || name.length > 18 ? "m" : "l";
  const layout = ["frame", "bleed", "dark"][Math.floor(number / 7) % 3];
  return `<span class="cover" data-decade="${decade}" data-layout="${layout}"><span class="cover-title" data-size="${size}">${name}</span>`
    + `<svg class="cover-art" viewBox="0 0 100 100" fill="currentColor">${MOTIFS[motifs[number % motifs.length]]}</svg>`
    + `<span class="cover-foot">${directors[0] ?? year}</span></span>`;
}

/** Шрифти зібраного сайту, лише кирилиця й латинка. */
function fonts() {
  const chunks = path.join(ROOT, ".next/static/chunks");
  const css = readdirSync(chunks).filter((name) => name.endsWith(".css")).map((name) => readFileSync(path.join(chunks, name), "utf8")).join("\n");
  const seen = new Set();
  return [...css.matchAll(/@font-face\{[^}]*\}/g)].flatMap(([face]) => {
    const file = face.match(/media\/([^)"]+)/)?.[1];
    if (!file || seen.has(file) || !/unicode-range:(U\+301,|U\+\?\?)/i.test(face) || !/Sofia|Dela|Caveat/.test(face)) return [];
    seen.add(file);
    const data = readFileSync(path.join(ROOT, ".next/static/media", file)).toString("base64");
    return face.replace(/url\([^)]*\)/, `url(data:font/woff2;base64,${data})`);
  }).join("\n");
}

const BASE = `:root{--font-text:"Sofia Sans";--font-display:"Sofia Sans Extra Condensed";--font-heading:"Dela Gothic One";--font-hand:"Caveat"}
.switch{position:sticky;top:0;z-index:99;display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;padding:.5rem 1rem;background:#fff;color:#222;font-size:1rem}
.switch button{border:1px solid #999;background:#fff;color:#222;border-radius:6px;padding:.375rem .875rem}.switch button[aria-pressed=true]{background:#222;color:#fff}
[hidden]{display:none!important}.cover{width:100%}`;

/** Одна сторінка з перемикачем варіантів. Кожен варіант лежить у <div id="v0">, "v1"… */
export function page(out, { title, current = "", variants, css = "", js = "" }) {
  const nav = ["Архів", "Мої списки", "Для тебе"].map((name) => `<a${name === current ? ' aria-current="page"' : ""}>${name}</a>`).join("");
  const header = `<header class="site-header"><a class="wordmark">Horrorium</a><nav>${nav}</nav></header>`;
  writeFileSync(out, `<!doctype html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}: ескізи</title>
<style>${fonts()}${read("app/globals.css")}${BASE}${css}</style><body>
<div class="switch">${variants.map(({ name }, i) => `<button type="button" data-to="v${i}" aria-pressed="${!i}">${name}</button>`).join("")}<span>Ескіз, нічого не зберігається</span></div>
${variants.map(({ html }, i) => `<div id="v${i}"${i ? " hidden" : ""}>${header}<main>${html}</main></div>`).join("")}
<script>for(const b of document.querySelectorAll("[data-to]"))b.onclick=()=>{for(const x of document.querySelectorAll("[data-to]")){x.setAttribute("aria-pressed",x===b);document.getElementById(x.dataset.to).hidden=x!==b}scrollTo(0,0)};
${js}</script></body></html>`);
}
