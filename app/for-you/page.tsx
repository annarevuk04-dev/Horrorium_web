import type { Metadata } from "next";
import { ForYou } from "@/components/ForYou";
import { catalog, decadeOf } from "@/lib/catalog";

export const metadata: Metadata = { title: "Для тебе" };

/** Відомі фільми різних років і режисерів: з них легко почати позначати переглянуте. */
function starters(limit = 18) {
  const decades = new Map<number, number>();
  const directors = new Set<string>();
  return catalog().films.filter((film) => {
    const decade = decadeOf(film.year);
    const used = decades.get(decade) ?? 0;
    const director = film.directors[0];
    if (used >= 4 || !director || directors.has(director) || !film.tags.length) return false;
    decades.set(decade, used + 1);
    directors.add(director);
    return true;
  }).slice(0, limit);
}

export default function ForYouPage() {
  return <><h1>Для тебе</h1><ForYou starters={starters()} /></>;
}
