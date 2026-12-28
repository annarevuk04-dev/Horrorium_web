// Чи не потрапили ключі з .env.local у підготовлений коміт або в код для браузера. Самих значень не показує.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

process.chdir(path.resolve(import.meta.dirname, "../../.."));
if (!existsSync(".env.local")) throw new Error("Немає .env.local: звіряти нема з чим");
const keys = Object.entries(parseEnv(readFileSync(".env.local", "utf8"))).filter(([, value]) => value.trim().length >= 8);
const staged = execFileSync("git", ["diff", "--cached"], { encoding: "utf8", maxBuffer: 2 ** 28 });
const bundle = existsSync(".next/static")
  ? readdirSync(".next/static", { recursive: true }).filter((name) => name.endsWith(".js"))
      .map((name) => readFileSync(path.join(".next/static", name), "utf8")).join("\n")
  : "";
if (!staged) console.log("Увага: до коміту ще нічого не додано.");
if (!bundle) console.log("Увага: зібраного коду немає, його не перевірено.");
const leaked = keys.filter(([, value]) => staged.includes(value.trim()) || bundle.includes(value.trim())).map(([name]) => name);
console.log(`Перевірено ключів: ${keys.length}. ${leaked.length ? `ВИТІК: ${leaked.join(", ")}` : "Витоків немає."}`);
process.exitCode = leaked.length ? 1 : 0;
