export type Film = {
  id: string; // IMDb id, наприклад tt0081505, а якщо його немає, tmdb-694
  tmdb: number;
  title: string;
  original?: string;
  uk?: string;
  aka?: string[]; // назви латинкою, лише для пошуку
  year: number;
  runtime?: number;
  rating: number; // 0, якщо голосів замало для оцінки
  votes: number;
  genres: string[];
  tags: string[];
  directors: string[];
  countries: string[];
  poster?: string; // шлях до зображення на TMDB
  wiki?: { uk?: string; en?: string }; // назви статей у Вікіпедії
};

export type Recommendation = { film: Film; reason: string };

export type Seed = { id: string; vote?: 1 | -1 };

export type User = { id: string; name: string };

export type Status = "seen" | "want";
/** at: коли фільм позначено. fear: рівень страху від 1 до 5. */
export type Mark = { status?: Status; vote?: 1 | -1; fear?: number; note?: string; at: number };
export type CustomList = { id: string; name: string; films: string[] };
export type Library = { marks: Record<string, Mark>; lists: CustomList[]; hideSeen: boolean };
/** Зміна, яку браузер надсилає в акаунт. null означає «стерти». */
export type Change = {
  marks?: Record<string, Mark | null>;
  lists?: Record<string, Omit<CustomList, "id"> | null>;
  hideSeen?: boolean;
};
