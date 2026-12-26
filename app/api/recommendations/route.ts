import { recommend } from "@/lib/recommend";
import type { Seed } from "@/lib/types";

const isSeed = (value: unknown): value is Seed =>
  typeof value === "object" && value !== null && typeof (value as Seed).id === "string";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!Array.isArray(body?.seeds)) return Response.json({ error: "Очікую { seeds: Seed[] }" }, { status: 400 });
  const exclude = Array.isArray(body.exclude) ? body.exclude.filter((id: unknown) => typeof id === "string") : [];
  const items = await recommend(body.seeds.filter(isSeed).slice(0, 5000), { exclude, hidden: body.hidden === true });
  return Response.json({ items });
}
