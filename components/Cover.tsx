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
  hand: (
    <>
      <rect x="24" y="46" width="48" height="46" rx="15" />
      <rect x="24" y="22" width="10.5" height="44" rx="5.2" />
      <rect x="36.5" y="9" width="10.5" height="50" rx="5.2" />
      <rect x="49" y="7" width="10.5" height="50" rx="5.2" />
      <rect x="61.5" y="17" width="10.5" height="44" rx="5.2" />
      <rect x="70" y="42" width="11.5" height="38" rx="5.7" transform="rotate(32 75 72)" />
      <path d="M31 69c9-14 25-14 34 0-9 14-25 14-34 0z" fill="var(--detail)" />
      <circle cx="48" cy="69" r="5.5" />
    </>
  ),
  drips: <path d="M4 6h92v30c0 8-12 8-12 0v-4c0-6-9-6-9 0v34c0 9-13 9-13 0V44c0-6-9-6-9 0v40c0 10-14 10-14 0V40c0-6-9-6-9 0v18c0 8-12 8-12 0V34c0-6-9-6-9 0v8c0 7-5 7-5 0z" />,
  mask: (
    <>
      <path d="M12 12c25 9 51 9 76 0 5 40-7 68-38 80C19 80 7 52 12 12z" />
      <path d="M23 45c2-15 19-15 22 0-6-6-16-6-22 0zM55 45c3-15 20-15 22 0-6-6-16-6-22 0zM22 56c17 8 39 8 56 0-3 19-14 27-28 27S25 75 22 56z" fill="var(--detail)" />
      <path d="M34 60l6 10 6-9zM54 61l6 9 6-10z" />
    </>
  ),
  phone: (
    <>
      <path d="M40 4c-16 4-24 22-24 40s8 36 24 40l13-6c3-1 4-4 3-7l-4-13c-1-3-4-5-7-4l-7 1c-3-7-3-15 0-22l7 1c3 1 6-1 7-4l4-13c1-3 0-6-3-7z" />
      <path d="M46 82c3 12 12 12 14 4s8-10 12-2 10 4 10-4-6-10-10-14 2-12 10-12" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  bone: (
    <g transform="rotate(-42 50 50)">
      <rect x="16" y="41" width="68" height="18" />
      <circle cx="14" cy="39" r="12" />
      <circle cx="14" cy="61" r="12" />
      <circle cx="86" cy="39" r="12" />
      <circle cx="86" cy="61" r="12" />
    </g>
  ),
  gasmask: (
    <>
      <path d="M50 6C24 6 12 25 14 47c1 15 9 24 20 28h32c11-4 19-13 20-28C88 25 76 6 50 6z" />
      <circle cx="32" cy="42" r="12.5" fill="var(--detail)" />
      <circle cx="68" cy="42" r="12.5" fill="var(--detail)" />
      <circle cx="50" cy="75" r="21" fill="var(--detail)" />
      <circle cx="50" cy="75" r="17" />
      <path d="M40 67h20v3.5H40zM37 73.5h26V77H37zM40 80h20v3.5H40z" fill="var(--detail)" />
    </>
  ),
  tree: (
    <>
      <path d="M50 3l22 28H62l19 27H69l20 28H56v11H44V86H11l20-28H19l19-27H28z" />
      <path d="M33 52l13 6c-3 7-12 5-13-6zM67 52l-13 6c3 7 12 5 13-6zM34 68l6 5 5-5 5 5 5-5 5 5 6-5-6 12-5-4-5 4-5-4-5 4z" fill="var(--detail)" />
    </>
  ),
  book: (
    <>
      <path d="M50 24C38 14 22 12 5 16v64c17-4 33-2 45 8 12-10 28-12 45-8V16c-17-4-33-2-45 8z" />
      <path d="M48.5 25h3v60h-3zM14 30c9-1 18 0 26 4v4c-8-4-17-5-26-4zM14 43c9-1 18 0 26 4v4c-8-4-17-5-26-4zM14 56c9-1 18 0 26 4v4c-8-4-17-5-26-4zM86 30c-9-1-18 0-26 4v4c8-4 17-5 26-4zM86 43c-9-1-18 0-26 4v4c8-4 17-5 26-4zM86 56c-9-1-18 0-26 4v4c8-4 17-5 26-4z" fill="var(--detail)" />
    </>
  ),
  reel: (
    <>
      <circle cx="46" cy="48" r="42" />
      <path d="M46 82h50v8H46z" />
      <g fill="var(--detail)">
        <circle cx="46" cy="22" r="10.5" />
        <circle cx="70.7" cy="40" r="10.5" />
        <circle cx="61.3" cy="69" r="10.5" />
        <circle cx="30.7" cy="69" r="10.5" />
        <circle cx="21.3" cy="40" r="10.5" />
        <circle cx="46" cy="48" r="4.5" />
      </g>
    </>
  ),
};

const BY_TAG: Record<string, (keyof typeof MOTIFS)[]> = {
  vampire: ["fangs", "window"], werewolf: ["moon", "claws"], nature: ["claws", "moon"], ghost: ["ghost", "door", "window"],
  supernatural: ["ghost", "keyhole", "moon"], slasher: ["blade", "eye"], giallo: ["blade", "eye", "keyhole"],
  psychological: ["spiral", "stairs"], gothic: ["window", "stairs"], "found-footage": ["eye"], satanic: ["keyhole", "moon"],
  monster: ["claws", "eye"], zombie: ["door", "claws"], "scifi-horror": ["eye", "spiral"],
  body: ["hand"], splatter: ["drips"], "comedy-horror": ["mask"], teen: ["phone"], cannibal: ["bone"], apocalypse: ["gasmask"],
  christmas: ["tree"], anthology: ["book"], silent: ["reel"],
};
/** Для фільмів без піджанру. Ялинки, кістки й решти промовистих малюнків тут немає, щоб не вводити в оману. */
const FALLBACK: (keyof typeof MOTIFS)[] = ["moon", "fangs", "eye", "keyhole", "stairs", "door", "spiral", "blade", "claws", "ghost", "window"];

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
  const size = longest > 14 || title.length > 55 ? "xs" : longest > 11 || title.length > 34 ? "s" : longest > 8 || title.length > 18 ? "m" : "l";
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
