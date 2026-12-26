import "server-only";
import { cacheLife } from "next/cache";

// Ключі читаються лише на сервері. Сюди надсилаємо тільки текст Вікіпедії: дані TMDB її умови забороняють давати ШІ.
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
const TOKEN = process.env.CLOUDFLARE_AI_TOKEN?.trim();

// Друга модель запасна: на випадок, якщо перша помилиться або її вимкнуть.
const MODELS = ["@cf/aisingapore/gemma-sea-lion-v4-27b-it", "@cf/google/gemma-4-26b-a4b-it"];

const PROMPT = `Ти перекладаєш українською уривки зі статей Вікіпедії про фільми.
- Пиши природною грамотною українською. Не додавай і не пропускай фактів.
- Назви фільмів, книжок і пісень бери в лапки «». Якщо не знаєш усталеної української назви, лиши оригінальну.
- Назви видань, студій і гуртів лишай латиницею.
- Імена людей передавай українською, однаково в усіх уривках.
- Визнач стать мовця з тексту й дотримуйся її.
- Поверни JSON {"facts": [...]}: стільки ж рядків і в тому самому порядку, як отримано.`;

// Коли безкоштовний денний ліміт вичерпано, не турбуємо Cloudflare даремно.
let pausedUntil = 0;

async function ask(model: string, article: string, texts: string[]): Promise<string[]> {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/v1/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(25_000),
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 3000,
      messages: [
        { role: "system", content: PROMPT },
        { role: "user", content: `Стаття: ${article}\n${JSON.stringify(texts)}` },
      ],
      // Без цього Gemma 4 довго «міркує» і не вкладається в час.
      chat_template_kwargs: { enable_thinking: false },
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "facts",
          strict: true,
          schema: {
            type: "object",
            properties: { facts: { type: "array", items: { type: "string" }, minItems: texts.length, maxItems: texts.length } },
            required: ["facts"],
            additionalProperties: false,
          },
        },
      },
    }),
  });
  if (res.status === 429) pausedUntil = Date.now() + 10 * 60_000;
  if (!res.ok) throw new Error(`${model}: HTTP ${res.status}`);
  const data = await res.json();
  const facts: unknown = JSON.parse(data.choices[0].message.content).facts;
  const valid = Array.isArray(facts) && facts.length === texts.length
    && facts.every((fact) => typeof fact === "string" && /[а-яіїєґ]/i.test(fact));
  if (!valid) throw new Error(`${model}: відповідь не збігається із запитом`);
  return facts.map((fact: string) => fact.trim());
}

// «remote» зберігає переклад у спільному кеші Vercel, а не в памʼяті одного сервера, тож фільм перекладається один раз.
// Помилки не ловимо: збій не має закешуватися.
async function translate(article: string, texts: string[]) {
  "use cache: remote";
  cacheLife("max");
  let failure: unknown;
  for (const model of MODELS) {
    if (Date.now() < pausedUntil) break;
    try {
      return await ask(model, article, texts);
    } catch (error) {
      failure = error;
      console.warn("Переклад:", error instanceof Error ? error.message : error);
    }
  }
  throw failure ?? new Error("пауза після HTTP 429");
}

/** Переклад українською або null, якщо ключа немає чи Cloudflare не відповідає. */
export async function toUkrainian(article: string, texts: string[]): Promise<string[] | null> {
  if (!ACCOUNT || !TOKEN) return null;
  try {
    return await translate(article, texts);
  } catch {
    return null;
  }
}
