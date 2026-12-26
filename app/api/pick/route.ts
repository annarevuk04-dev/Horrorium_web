import { parseQuery, pickFilm } from "@/lib/catalog";
import { findFilms } from "@/lib/films";

const ids = (value: unknown) =>
  Array.isArray(value) ? value.slice(0, 5000).filter((id): id is string => typeof id === "string") : [];

/** Випадковий фільм на вечір: з архіву за поточними фільтрами або лише з переданого списку (only). */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.search !== "string") {
    return Response.json({ error: "Очікую { search: string, only?: string[], seen?: string[], drawn?: string[] }" }, { status: 400 });
  }
  const query = parseQuery(Object.fromEntries(new URLSearchParams(body.search)));
  const only = Array.isArray(body.only) ? await findFilms(ids(body.only)) : undefined;
  return Response.json({ film: pickFilm(query, { only, seen: ids(body.seen), drawn: ids(body.drawn) }) });
}
