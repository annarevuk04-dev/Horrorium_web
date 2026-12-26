export type Film = {
  id: string; // IMDb id, наприклад tt0081505
  title: string;
  original?: string;
  uk?: string;
  year: number;
  runtime?: number;
  rating: number;
  votes: number;
  genres: string[];
  tags: string[];
  directors: string[];
  countries: string[];
  wiki?: { uk?: string; en?: string }; // назви статей у Вікіпедії
};

export type Recommendation = { film: Film; reason: string };

export type Seed = { id: string; vote?: 1 | -1 };
