import { findFilms } from "@/lib/films";

/** Дані для списків користувача: приймає id, повертає фільми в тому ж порядку. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!Array.isArray(body?.ids)) return Response.json({ error: "Очікую { ids: string[] }" }, { status: 400 });
  const ids = body.ids.slice(0, 5000).filter((id: unknown): id is string => typeof id === "string");
  return Response.json({ films: await findFilms(ids) });
}
