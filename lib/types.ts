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
