// Тимчасова база й сайт із вигаданим акаунтом. Запуск і пояснення в SKILL.md поруч.
import { execFileSync, spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const DIR = path.join(os.tmpdir(), "horrorium-test");
const STATE = path.join(DIR, "pids.json");
const DB_PORT = 5439;
const [command, ...flags] = process.argv.slice(2);
const dev = flags.includes("--dev");
const port = dev ? 3101 : 3100;

const isOpen = (at) => new Promise((resolve) => {
  const socket = net.connect(at, "127.0.0.1", () => { socket.destroy(); resolve(true); });
  socket.on("error", () => resolve(false));
});
async function waitFor(at) {
  for (let i = 0; i < 100; i++) {
    if (await isOpen(at)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Порт ${at} не відповідає, журнал у ${DIR}`);
}
function stop() {
  if (!existsSync(STATE)) return console.log("Запущеного немає.");
  for (const pid of JSON.parse(readFileSync(STATE, "utf8"))) {
    try { process.kill(-pid); } catch { /* уже зупинено */ }
  }
  rmSync(STATE);
  console.log("Тимчасовий сайт і базу зупинено.");
}
function run(name, args, cwd, env) {
  const log = openSync(path.join(DIR, `${name}.log`), "w");
  const child = spawn(process.execPath, args, { cwd, env, detached: true, stdio: ["ignore", log, log] });
  child.unref();
  const pids = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : [];
  writeFileSync(STATE, JSON.stringify([...pids, child.pid]));
}

async function start() {
  if (existsSync(STATE)) stop();
  await new Promise((resolve) => setTimeout(resolve, 500));
  for (const at of [DB_PORT, port]) if (await isOpen(at)) throw new Error(`Порт ${at} зайнятий чужою програмою`);
  if (!dev && !existsSync(path.join(ROOT, ".next/BUILD_ID"))) throw new Error("Спершу npm run build");
  mkdirSync(DIR, { recursive: true });
  const server = path.join(DIR, "node_modules/@electric-sql/pglite-socket/dist/scripts/server.js");
  if (!existsSync(server)) {
    writeFileSync(path.join(DIR, "package.json"), "{}");
    execFileSync("npm", ["install", "--no-audit", "--no-fund", "@electric-sql/pglite@0.6.4", "@electric-sql/pglite-socket@0.3.5"], { cwd: DIR, stdio: "inherit" });
  }

  const site = `http://t.localhost:${port}`;
  // Змінні оточення головніші за .env.local, тому справжня база лишається осторонь.
  const env = {
    ...process.env,
    DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${DB_PORT}/postgres`,
    BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
    BETTER_AUTH_URL: site,
  };
  run("db", [server, "-p", String(DB_PORT), "-m", "20"], DIR, process.env);
  await waitFor(DB_PORT);
  execFileSync(process.execPath, ["scripts/setup-db.mjs"], { cwd: ROOT, env, stdio: "inherit" });

  const { Pool } = createRequire(path.join(ROOT, "package.json"))("pg");
  const db = new Pool({ connectionString: env.DATABASE_URL, max: 1 });
  const token = randomBytes(24).toString("hex");
  await db.query(`insert into "user"(id,name,email,"emailVerified","createdAt","updatedAt") values('user-t','Тест','t@example.test',true,now(),now())`);
  await db.query(`insert into session(id,"expiresAt",token,"createdAt","updatedAt","userId") values('session-t',now()+interval '9 days',$1,now(),now(),'user-t')`, [token]);
  const marks = flags.find((flag) => flag.startsWith("--marks="))?.slice(8).split(",") ?? [];
  for (const [i, mark] of marks.entries()) {
    const [id, fear] = mark.split(":");
    const data = { status: "seen", at: Date.now() - (marks.length - i) * 1000, ...(fear ? { fear: Number(fear) } : {}) };
    await db.query("insert into library_item(user_id,kind,key,data) values('user-t','mark',$1,$2)", [id, JSON.stringify(data)]);
  }
  await db.end();

  run("site", ["node_modules/next/dist/bin/next", dev ? "dev" : "start", "-p", String(port)], ROOT, env);
  await waitFor(port);
  const cookie = encodeURIComponent(`${token}.${createHmac("sha256", env.BETTER_AUTH_SECRET).update(token).digest("base64")}`);
  console.log(`\nСайт: ${site}/lists\nВхід вигаданого користувача (у консолі браузера на цій адресі):\ndocument.cookie="better-auth.session_token=${cookie}; path=/"; location.reload()`);
}

if (command === "start") await start().catch((error) => { console.error(error.message); if (existsSync(STATE)) stop(); process.exitCode = 1; });
else if (command === "stop") stop();
else console.log("Команди: start [--dev] [--marks=tt0081505:5,…] або stop");
