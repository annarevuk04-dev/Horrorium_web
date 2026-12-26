import { findFilm } from "@/lib/films";

/** Перенаправляє на постер TMDB. Якщо постера немає, на сторінці лишається намальована обкладинка. */
export async function GET(_request: Request, { params }: RouteContext<"/api/poster/[id]">) {
  const { id } = await params;
  const poster = (await findFilm(id))?.poster;
  if (!poster) return new Response(null, { status: 404 });
  return new Response(null, {
    status: 302,
    headers: { Location: `https://image.tmdb.org/t/p/w342${poster}`, "Cache-Control": "public, max-age=86400" },
  });
}
