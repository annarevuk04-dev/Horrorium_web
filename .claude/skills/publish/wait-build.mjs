// Чекає, доки Vercel збере останній коміт, і перевіряє, що сторінки відкриваються.
import { execFileSync } from "node:child_process";

const SITE = "https://horrorium-web.vercel.app";
const PAGES = { "/": 200, "/privacy": 200, "/lists": 200, "/for-you": 200, "/film/tt0081505": 200, "/api/library": 401 };
const EVERY = 20_000; // GitHub без входу дозволяє 60 запитів на годину
const sha = process.argv[2] ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let state = "pending";
for (let i = 0; i < 90 && state === "pending"; i++) {
  if (i) await sleep(EVERY);
  const res = await fetch(`https://api.github.com/repos/annarevuk04-dev/Horrorium_web/commits/${sha}/status`).catch(() => null);
  if (res?.ok) state = (await res.json()).state;
}
console.log(`Збірка ${sha.slice(0, 7)}: ${state}`);
let bad = state !== "success";
for (const [page, expected] of Object.entries(PAGES)) {
  const status = await fetch(SITE + page).then((res) => res.status, () => 0);
  if (status !== expected) bad = true;
  console.log(`${status} ${page}${status === expected ? "" : ` (мало бути ${expected})`}`);
}
process.exitCode = bad ? 1 : 0;
