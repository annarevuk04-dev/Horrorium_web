import "server-only";
import { cacheLife } from "next/cache";
import sharp from "sharp";

const MAX_STILLS = 6;
// На TMDB той самий кадр часто є кілька разів: в іншій обрізці чи з іншою яскравістю.
// Тому шукаємо зменшену копію одного кадру всередині іншого. Пороги підібрано на 800 фільмах каталогу.
const ALIKE = 0.8; // майже напевно той самий кадр, а зрідка просто схожий
const SAME = 0.88; // точно той самий
const WIDTH = 32;
const HEIGHT = 18;
const SCALES = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.42];

/** Зменшений чорно-білий кадр. diff: відхилення від середньої яскравості, length: довжина цього вектора. */
type Thumb = { scale: number; width: number; height: number; pixels: Buffer; diff: Float32Array; length: number };

async function toThumbs(path: string): Promise<Thumb[] | null> {
  const res = await fetch(`https://image.tmdb.org/t/p/w300${path}`, { signal: AbortSignal.timeout(5000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`кадр ${path}: HTTP ${res.status}`);
  const image = sharp(Buffer.from(await res.arrayBuffer())).flatten().greyscale().toColourspace("b-w");
  return Promise.all(SCALES.map(async (scale) => {
    const width = Math.round(WIDTH * scale);
    const height = Math.round(HEIGHT * scale);
    const pixels = await image.clone().resize(width, height, { fit: "fill" }).raw().toBuffer();
    const mean = pixels.reduce((sum, value) => sum + value, 0) / pixels.length;
    const diff = Float32Array.from(pixels, (value) => value - mean);
    return { scale, width, height, pixels, diff, length: Math.hypot(...diff) };
  }));
}

/** Наскільки кадр part схожий на якусь частину кадру whole: від 0 до 1. crops: шукати й сильно обрізані. Яскравість і контраст не мають значення. */
function findInside(whole: Thumb[], part: Thumb[], crops: boolean) {
  const { pixels } = whole[0];
  let best = 0;
  for (const { scale, width, height, diff, length } of part) {
    const small = scale < 0.6;
    if (length < 1 || (small && !crops)) continue; // length < 1: суцільний колір
    for (let top = 0; top <= HEIGHT - height; top++) {
      for (let left = 0; left <= WIDTH - width; left++) {
        let sum = 0, squares = 0, product = 0;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const value = pixels[(top + y) * WIDTH + left + x];
            sum += value;
            squares += value * value;
            product += value * diff[y * width + x];
          }
        }
        const spread = squares - (sum * sum) / (width * height);
        if (spread < 1) continue;
        const score = product / (Math.sqrt(spread) * length);
        // Маленький шматок легко сплутати з чужим, тому там віримо лише дуже точному збігу.
        if (score > best && (!small || score >= SAME)) best = score;
      }
    }
  }
  return best;
}

async function distinct(paths: string[]) {
  "use cache";
  cacheLife("days");
  const thumbs = await Promise.all(paths.map(toThumbs));
  const frames = paths.flatMap((path, i) => (thumbs[i] ? [{ path, thumbs: thumbs[i] }] : []));
  const chosen: typeof frames = [];
  const choose = (limit: number, crops: boolean) => {
    for (const frame of frames) {
      if (chosen.length === MAX_STILLS) return;
      if (chosen.includes(frame)) continue;
      const likeness = Math.max(0, ...chosen.map((other) =>
        Math.max(findInside(frame.thumbs, other.thumbs, crops), findInside(other.thumbs, frame.thumbs, crops))));
      if (likeness < limit) chosen.push(frame);
    }
  };
  choose(ALIKE, true);
  choose(SAME, false); // кадрів замало: беремо й сумнівні, щоб не загубити різних
  return chosen.map((frame) => frame.path);
}

/** До шести різних кадрів. Якщо порівняти не вдалося, перші шість як є. */
export async function pickStills(paths: string[]) {
  if (paths.length < 2) return paths;
  try {
    return await distinct(paths);
  } catch (error) {
    console.warn("Кадри не порівняно:", error instanceof Error ? error.message : error);
    return paths.slice(0, MAX_STILLS);
  }
}
