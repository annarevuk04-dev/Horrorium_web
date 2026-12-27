// Створює в базі таблиці, яких бракує. Наявних даних не чіпає, тож запускати можна скільки завгодно.
// Запуск: npm run db. На Vercel це робить кожна збірка.
import { existsSync } from "node:fs";
import { getMigrations } from "better-auth/db/migration";
import { Pool } from "pg";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const connectionString = process.env.DATABASE_URL?.trim().replace("sslmode=require", "sslmode=verify-full");
if (!connectionString) {
  console.log("DATABASE_URL немає: базу пропускаю, сайт працюватиме без входу.");
  process.exit(0);
}

const db = new Pool({ connectionString, max: 1 });
try {
  // user, session, account, verification: таблиці Better Auth
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations({ database: db });
  await runMigrations();
  await db.query(`
    create table if not exists library_item (
      user_id text not null references "user" (id) on delete cascade,
      kind text not null,
      key text not null,
      data jsonb not null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      primary key (user_id, kind, key)
    )`);
  const changed = [...toBeCreated, ...toBeAdded].map(({ table }) => table);
  console.log(`База готова. ${changed.length ? `Створено або доповнено: ${changed.join(", ")}.` : "Усе вже було на місці."}`);
} finally {
  await db.end();
}
