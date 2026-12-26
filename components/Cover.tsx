import { altTitle, displayTitle } from "@/lib/labels";
import type { Film } from "@/lib/types";
import { Poster } from "./Poster";
import { Wear } from "./Wear";

/** Малюнок на обкладинці залежить від піджанру, а якщо він невідомий, від id фільму. */
const MOTIFS: Record<string, React.ReactNode> = {
  moon: <path d="M64 8a43 43 0 1 0 28 60A36 36 0 0 1 64 8z" />,
  fangs: <path d="M12 26c22 12 54 12 76 0-2 14-6 22-12 28L68 86 58 50c-6 1-10 1-16 0L32 86l-8-32c-6-6-10-14-12-28z" />,
  eye: (
    <>
      <path d="M4 50c22-32 70-32 92 0-22 32-70 32-92 0z" />
      <circle cx="50" cy="50" r="17" fill="var(--detail)" />
      <circle cx="50" cy="50" r="6" />
    </>
  ),
  keyhole: <path d="M50 14a20 20 0 0 0-10 37L30 88h40L60 51a20 20 0 0 0-10-37z" />,
  stairs: <path d="M6 94V82h16V68h16V54h16V40h16V26h16V12h8v82z" />,
  door: (
    <>
      <path d="M30 8h40v84H30z" />
      <path d="M30 8l26 10v84L30 92z" fill="var(--detail)" />
      <circle cx="50" cy="56" r="2.5" />
    </>
  ),
  spiral: (
    <path
      d="M50 50c0-5 8-5 8 2s-12 10-17 1 4-22 16-20 20 18 11 30-32 14-42 0 2-42 22-46 42 14 42 36"
      fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round"
    />
  ),
  blade: <path d="M60 4c12 18 12 40 2 60H46V4zM46 68h15v26c0 4-15 4-15 0z" />,
  claws: <path d="M22 8c2 32-2 58-12 84 18-24 24-52 12-84zM46 8c2 32-2 58-12 84 18-24 24-52 12-84zM70 8c2 32-2 58-12 84 18-24 24-52 12-84zM92 14c1 26-2 48-10 70 15-20 20-44 10-70z" />,
  ghost: (
    <>
      <path d="M22 92V44a28 28 0 0 1 56 0v48l-9-9-9 9-10-9-10 9-9-9z" />
      <ellipse cx="40" cy="46" rx="5" ry="8" fill="var(--detail)" />
      <ellipse cx="60" cy="46" rx="5" ry="8" fill="var(--detail)" />
    </>
  ),
  window: (
    <>
      <path d="M16 10h68v80H16z" />
      <path d="M47 10h6v80h-6zM16 45h68v6H16zM60 90V70a7 7 0 1 1 14 0v20z" fill="var(--detail)" />
    </>
  ),
};

const BY_TAG: Record<string, (keyof typeof MOTIFS)[]> = {
  vampire: ["fangs", "window"], werewolf: ["moon", "claws"], nature: ["claws", "moon"], ghost: ["ghost", "door", "window"],
  supernatural: ["ghost", "keyhole", "moon"], slasher: ["blade", "eye"], giallo: ["blade", "eye", "keyhole"],
  psychological: ["spiral", "stairs"], gothic: ["window", "stairs"], "found-footage": ["eye"], satanic: ["keyhole", "moon"],
  monster: ["claws", "eye"], zombie: ["door", "claws"], "scifi-horror": ["eye", "spiral"],
};
const FALLBACK = Object.keys(MOTIFS);

/** Три композиції, щоб полиця не виглядала надрукованою за одним шаблоном. */
const LAYOUTS = ["frame", "bleed", "dark"];

export function Cover({ film, large = false }: { film: Film; large?: boolean }) {
  const title = displayTitle(film);
  const fitting = [...new Set(film.tags.flatMap((tag) => BY_TAG[tag] ?? []))];
  const choices = fitting.length ? fitting : FALLBACK;
  const number = Number(film.id.replace(/\D/g, ""));
  const motif = choices[number % choices.length];
  // На сторінці фільму назва стоїть поруч, тому велика обкладинка показує лише малюнок.
  const layout = large ? "emblem" : LAYOUTS[Math.floor(number / 7) % LAYOUTS.length];
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  const size = longest > 14 ? "xs" : longest > 11 || title.length > 34 ? "s" : longest > 8 || title.length > 18 ? "m" : "l";
  return (
    <div className="cover" data-decade={decadeKey(film.year)} data-layout={layout} aria-hidden="true">
      {!large && <span className="cover-title" data-size={size}>{title}</span>}
      <svg className="cover-art" viewBox="0 0 100 100" fill="currentColor">{MOTIFS[motif]}</svg>
      {!large && <span className="cover-foot">{film.directors[0] ?? altTitle(film) ?? film.year}</span>}
      {process.env.NEXT_PUBLIC_POSTERS && <Poster id={film.id} eager={large} />}
      <Wear seed={number} />
    </div>
  );
}

export const decadeKey = (year: number) => Math.min(2020, Math.max(1920, Math.floor(year / 10) * 10));
