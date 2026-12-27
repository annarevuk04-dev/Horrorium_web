import { parseChange, readLibrary, writeLibrary } from "@/lib/account-library";
import { getUser } from "@/lib/auth";

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * Чий це запит, вирішує лише сесія. X-Account каже, чий акаунт відкрито у вкладці: якщо в сусідній увійшов хтось інший,
 * записи не мають потрапити до чужого акаунта.
 */
async function owner(request: Request) {
  const user = await getUser(request.headers);
  return user && user.id === request.headers.get("X-Account") ? user.id : null;
}

async function answer(request: Request, work: (user: string) => Promise<Response>) {
  try {
    const user = await owner(request);
    return user ? await work(user) : reply({ error: "Увійди ще раз" }, 401);
  } catch (error) {
    if (error instanceof RangeError) return reply({ error: error.message }, 413);
    console.warn("База акаунтів недоступна:", error instanceof Error ? error.message : error);
    return reply({ error: "База зараз недоступна" }, 503);
  }
}

export const GET = (request: Request) => answer(request, async (user) => reply(await readLibrary(user)));

export const PATCH = (request: Request) => answer(request, async (user) => {
  const rows = parseChange(await request.json().catch(() => null));
  if (!rows) return reply({ error: "Незрозуміла зміна" }, 400);
  if (rows.length) await writeLibrary(user, rows);
  return reply({ saved: rows.length });
});
