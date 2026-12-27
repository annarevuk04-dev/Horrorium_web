import Link from "next/link";
import { FILM_FORMS, formatDecade, formatNumber, plural } from "@/lib/labels";

type Props = {
  decades: { decade: number; count: number; titles: string[] }[];
  first: number;
  selected?: number;
  hrefFor: (decade: number | null) => string;
};

/** Псевдовипадкове число 0..1: полиця нерівна, як справжня, але щоразу однакова. */
const jitter = (seed: number) => {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

/** Полиця з касетами: широкий корінець підписаний десятиліттям, поруч стоять його найвідоміші фільми. */
export function Shelf({ decades, first, selected, hrefFor }: Props) {
  return (
    <nav className="shelf" aria-label="Десятиліття">
      {decades.map(({ decade, count, titles }) => {
        const current = selected === decade;
        return (
          <Link key={decade} href={hrefFor(current ? null : decade)} scroll={false} className="decade"
            data-decade={Math.min(decade, 2020)} data-dim={!!selected && !current} aria-current={current || undefined}>
            <span className="spine">
              <span className="spine-year">{decade === first ? "до 1930" : formatDecade(decade)}</span>
              <span className="spine-count">{formatNumber(count)}<span className="sr-only"> {plural(count, FILM_FORMS)}</span></span>
            </span>
            {titles.map((title, i) => (
              <span key={title} className="tape" aria-hidden="true" style={{
                height: `${Math.round(80 + jitter(decade + i) * 17)}%`,
                "--tint": `${Math.round(8 + jitter(decade * 3 + i) * 26)}%`,
              } as React.CSSProperties}>{title}</span>
            ))}
          </Link>
        );
      })}
    </nav>
  );
}
