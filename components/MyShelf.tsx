import Link from "next/link";
import { displayTitle, FEAR, FILM_FORMS, formatDecade, formatNumber, formatRating, formatRuntime, plural, TAGS } from "@/lib/labels";
import type { Film, Mark } from "@/lib/types";
import { Cover, decadeKey } from "./Cover";

const DECADES = Array.from({ length: 11 }, (_, i) => 1920 + i * 10);
const decadeName = (decade: number) => (decade === DECADES[0] ? "до 1930" : formatDecade(decade));

/** Найбільше касет, що стоять разом і не розриваються на два ряди: більше не вмістить екран телефона. */
const GROUP = 10;

/** Ширина корінця в rem: довший фільм товщий, але назва має вміститися і на найтоншому. */
const thickness = (film: Film) => Math.min(2.6, Math.max(1.4, (film.runtime ?? 90) / 70));

/** Понад добу показуємо в добах, інакше годин набігає забагато, щоб їх уявити. */
function formatTotal(minutes: number) {
  const days = Math.floor(minutes / 1440);
  if (!days) return formatRuntime(minutes);
  const hours = Math.floor((minutes % 1440) / 60);
  return `${formatNumber(days)} ${plural(days, ["доба", "доби", "діб"])}${hours ? ` ${hours} год` : ""}`;
}

/** Переглянуті фільми касетами на полиці. Висота корінця показує страх, товщина тривалість. */
export function MyShelf({ films, marks }: { films: Film[]; marks: Record<string, Mark> }) {
  const fearOf = (film: Film) => marks[film.id]?.fear ?? 0;
  const scared = films.filter(fearOf);
  const average = scared.reduce((sum, film) => sum + fearOf(film), 0) / scared.length;
  const minutes = films.reduce((sum, film) => sum + (film.runtime ?? 0), 0);

  const counts = new Map<string, number>();
  for (const tag of films.flatMap((film) => film.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const favourite = [...counts].sort(([, a], [, b]) => b - a)[0]?.[0];

  // Коли найвищу оцінку мають кілька фільмів, показуємо той, про який є нотатка, а з таких позначений останнім.
  const [scariest] = scared.sort((a, b) =>
    fearOf(b) - fearOf(a) || Number(!!marks[b.id].note) - Number(!!marks[a.id].note) || marks[b.id].at - marks[a.id].at);

  const groups = DECADES.flatMap((decade) => {
    const tapes = films.filter((film) => decadeKey(film.year) === decade).sort((a, b) => a.year - b.year || b.votes - a.votes);
    const parts = Math.max(1, Math.ceil(tapes.length / GROUP));
    const size = Math.ceil(tapes.length / parts); // ділимо порівну, щоб наприкінці не стояла самотня касета
    return Array.from({ length: parts }, (_, i) => ({ decade, start: i * size, tapes: tapes.slice(i * size, (i + 1) * size) }));
  });
  const missing = groups.filter(({ tapes }) => !tapes.length).map(({ decade }) => decade);

  return (
    <>
      <h2 className="sr-only">Твоя полиця</h2>
      <ul className="my-shelf">
        {groups.map(({ decade, start, tapes }) => {
          const width = tapes.reduce((sum, film) => sum + thickness(film), 0);
          return (
            <li key={`${decade}-${start}`} className="my-group" data-decade={decade} data-empty={!tapes.length}
              style={{ flex: `${width || 1} 1 ${width || 3.5}rem`, maxWidth: `${Math.max(3.5, width * 1.8)}rem` }}>
              <span className="my-decade">{decadeName(decade)}</span>
              <span className="my-tapes">
                {tapes.map((film, i) => {
                  const fear = fearOf(film);
                  const about = `${displayTitle(film)}, ${film.year}. ${fear ? `Страх ${fear} із 5` : "Страх не оцінено"}`;
                  return (
                    <Link key={film.id} href={`/film/${film.id}`} className="my-tape" title={about} aria-label={about} style={{
                      flexGrow: thickness(film),
                      height: `${45 + fear * 11}%`,
                      "--tint": `${[0, 14, 6, 22][(start + i) % 4]}%`,
                    } as React.CSSProperties}>
                      <span>{displayTitle(film)}</span>
                      {fear > 0 && <strong>{fear}</strong>}
                    </Link>
                  );
                })}
              </span>
            </li>
          );
        })}
      </ul>
      <dl className="my-facts">
        <Fact label="На полиці" value={`${formatNumber(films.length)} ${plural(films.length, FILM_FORMS)}`} />
        <Fact label="Разом перед екраном" value={formatTotal(minutes)} />
        <Fact label="Найчастіший піджанр" value={favourite ? TAGS[favourite] : "Ще невідомо"} />
        <Fact label="Страх у середньому" value={scared.length ? `${formatRating(average)} із 5` : "Ще без оцінок"} />
      </dl>
      <p className="my-legend">
        Що вища касета, то було страшніше. Що товща, то довший фільм.
        {scared.length < films.length && " Найнижчі касети без цифри ще чекають на оцінку страху."}
      </p>

      <div className="my-below">
        <section>
          <h2>Найстрашніше</h2>
          {scariest ? (
            <div className="scariest">
              <Link href={`/film/${scariest.id}`} className="scariest-box" aria-label={displayTitle(scariest)}><Cover film={scariest} /></Link>
              <div>
                <p className="scariest-title"><Link href={`/film/${scariest.id}`}>{displayTitle(scariest)}</Link>, {scariest.year}</p>
                <p>{FEAR[fearOf(scariest) - 1]}, {fearOf(scariest)} із 5</p>
                {marks[scariest.id].note && <p className="scariest-note">{marks[scariest.id].note}</p>}
              </div>
            </div>
          ) : (
            <p>Відкрий сторінку переглянутого фільму й познач, наскільки було страшно. Найстрашніший зʼявиться тут.</p>
          )}
        </section>
        {missing.length > 0 && (
          <section>
            <h2>Порожні місця на полиці</h2>
            <p>Із цих десятиліть ще немає жодного фільму. Обери десятиліття, щоб пошукати там перший.</p>
            <div className="row">
              {missing.map((decade) => (
                <Link key={decade} href={`/?decade=${decade}#films`} className="my-missing" data-decade={decade}>{decadeName(decade)}</Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}
