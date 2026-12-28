// Порівняння назв, написаних по-різному або з помилкою. Працює з текстом після normalize() з lib/catalog.ts.

/**
 * Зводить різні написання до одного: Гелловін, Геловін і Хелловін або Ґодзілла й Годзілла мають збігатися.
 * Подвоєння в римських числах лишаємо, інакше друга частина стане третьою.
 */
export const fold = (text: string) =>
  text
    .split(" ")
    .map((word) => (/^[ivx]+$/.test(word) ? word : word.replace(/ґ/g, "г").replace(/(\p{L})\1+/gu, "$1").replace(/^г/, "х")))
    .join(" ");

/** Скільки помилок пробачаємо: у короткому слові одна літера вже робить інше слово, а в числах помилок не шукаємо. */
const allowed = (word: string) => (word.length < 4 || /^\d+$/.test(word) ? 0 : word.length < 8 ? 1 : 2);

/** Скільки літер треба змінити, додати, прибрати або поміняти місцями із сусідньою. Infinity, якщо забагато. */
export function typos(word: string, other: string) {
  if (word === other) return 0;
  const limit = allowed(word);
  if (Math.abs(word.length - other.length) > limit || !limit) return Infinity;
  let before: number[] = [];
  let last = Array.from({ length: other.length + 1 }, (_, i) => i);
  for (let i = 1; i <= word.length; i++) {
    const row = [i];
    for (let j = 1; j <= other.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + Number(word[i - 1] !== other[j - 1]));
      if (i > 1 && j > 1 && word[i - 1] === other[j - 2] && word[i - 2] === other[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    [before, last] = [last, row];
  }
  return last[other.length] <= limit ? last[other.length] : Infinity;
}
