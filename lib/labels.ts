import type { Film } from "./types";
import labels from "./labels.json";

const pick = (group: Record<string, { uk: string }>) =>
  Object.fromEntries(Object.entries(group).map(([key, value]) => [key, value.uk])) as Record<string, string>;

export const TAGS = pick(labels.tags);
export const COUNTRIES = pick(labels.countries);
export const GENRES: Record<string, string> = labels.genres;

export const displayTitle = (film: Film) => film.uk ?? film.title;

/** Оригінальна назва, якщо вона відрізняється від показаної. */
export const altTitle = (film: Film) => (film.uk ? film.title : film.original);

export const formatNumber = (value: number) => value.toLocaleString("uk-UA");

export const formatRating = (value: number) => value.toFixed(1).replace(".", ",");

export function formatRuntime(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} год`, rest && `${rest} хв`].filter(Boolean).join(" ");
}

/** plural(3, ["фільм", "фільми", "фільмів"]) → «фільми» */
export function plural(count: number, forms: [string, string, string]) {
  const tens = count % 100;
  const ones = count % 10;
  if (tens > 10 && tens < 20) return forms[2];
  if (ones === 1) return forms[0];
  if (ones > 1 && ones < 5) return forms[1];
  return forms[2];
}

export const FILM_FORMS: [string, string, string] = ["фільм", "фільми", "фільмів"];

/** Сорокові й двотисячні мають інші закінчення: 1940-ві, 2000-ні, решта 1980-ті. */
export const formatDecade = (decade: number) => `${decade}-${decade === 1940 ? "ві" : decade === 2000 ? "ні" : "ті"}`;

/** Рівні страху в щоденнику, від 1 до 5. */
export const FEAR = ["Не страшно", "Трохи моторошно", "Страшно", "Дуже страшно", "Сплю зі світлом"];
