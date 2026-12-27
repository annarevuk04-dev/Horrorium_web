import "server-only";
import { betterAuth } from "better-auth";
import { headers } from "next/headers";
import { db } from "./db";
import type { User } from "./types";

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, BETTER_AUTH_SECRET, BETTER_AUTH_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
const DAY = 24 * 60 * 60;

/** null, доки немає бази або ключів Google: тоді кнопки входу не видно, а списки живуть у браузері. */
export const auth = db && GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && BETTER_AUTH_SECRET
  ? betterAuth({
      database: db,
      secret: BETTER_AUTH_SECRET,
      // Google повертає людину лише на адресу, записану в його налаштуваннях, тож вона має бути сталою.
      baseURL: BETTER_AUTH_URL ?? (VERCEL_PROJECT_PRODUCTION_URL ? `https://${VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
      socialProviders: {
        google: { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET, prompt: "select_account" },
      },
      account: { encryptOAuthTokens: true },
      session: { expiresIn: 90 * DAY }, // входити знову доведеться раз на три місяці
      telemetry: { enabled: false },
    })
  : null;

/** Хто зараз на сайті. null, якщо людина не ввійшла. Збій бази кидає помилку. */
export async function getUser(from?: Headers): Promise<User | null> {
  if (!auth) return null;
  const session = await auth.api.getSession({ headers: from ?? (await headers()) });
  return session && { id: session.user.id, name: session.user.name };
}
