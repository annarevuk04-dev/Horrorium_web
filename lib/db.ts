import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";

// Neon дає sslmode=require. verify-full це та сама повна перевірка сертифіката, яку pg робить зараз, але вже без попередження.
const url = process.env.DATABASE_URL?.trim().replace("sslmode=require", "sslmode=verify-full");

/** База акаунтів (Neon). null, якщо її не підключено: тоді сайт працює без входу. */
export const db = url ? new Pool({ connectionString: url, max: 2, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10_000 }) : null;

if (db) {
  // Neon сам розриває зʼєднання, коли засинає. Без обробника це зупинило б увесь сервер.
  db.on("error", (error) => console.warn("База розірвала зʼєднання:", error.message));
  attachDatabasePool(db);
}
