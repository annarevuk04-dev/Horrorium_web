import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cover, decadeKey } from "@/components/Cover";
import { Diary } from "@/components/Diary";
import { FilmActions } from "@/components/FilmActions";
import { FilmCard } from "@/components/FilmCard";
import { Trailer } from "@/components/Trailer";
import { findFilm } from "@/lib/films";
import { COUNTRIES, GENRES, TAGS, altTitle, displayTitle, formatNumber, formatRating, formatRuntime, plural } from "@/lib/labels";
import { recommend } from "@/lib/recommend";
import { getDetails } from "@/lib/tmdb";
import type { Film } from "@/lib/types";
import { getWiki, ukrainianFacts, ukrainianIntro } from "@/lib/wikipedia";

type Props = PageProps<"/film/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const film = await findFilm((await params).id);
  return { title: film ? `${displayTitle(film)} (${film.year})` : "Фільм не знайдено" };
}

export default function FilmPage({ params }: Props) {
  return (
    <Suspense fallback={<p className="status">Дістаю фільм з полиці…</p>}>
      <FilmView params={params} />
    </Suspense>
  );
}

async function FilmView({ params }: Pick<Props, "params">) {
  const film = await findFilm((await params).id);
  if (!film) notFound();
  const alt = altTitle(film);
  // Шрифт заголовка широкий: найдовше слово має вміститися в рядок, а вся назва приблизно в чотири.
  const title = displayTitle(film);
  const longest = Math.max(title.length / 3.5, ...title.split(/\s+/).map((word) => word.length));
  const facts = [String(film.year), film.runtime && formatRuntime(film.runtime), ...film.countries.map((c) => COUNTRIES[c])];

  return (
    <article>
      <div className="film-band" data-decade={decadeKey(film.year)}>
        <div className="film-head">
          <div className="film-box">
            <div className="film-spine" aria-hidden="true"><span>{title}</span><span>{film.year}</span></div>
            <div className="film-cover"><Cover film={film} large /></div>
            {film.rating > 0 && (
              <a className="sticker" href={`https://www.themoviedb.org/movie/${film.tmdb}`} target="_blank" rel="noreferrer">
                <strong>{formatRating(film.rating)}</strong> на TMDB
              </a>
            )}
          </div>
          <div className="film-info">
            <h1 style={{ "--longest": longest } as React.CSSProperties}>{title}</h1>
            {alt && <p className="film-alt">{alt}</p>}
            <p>{facts.filter(Boolean).join(", ")}</p>
            {film.directors.length > 0 && (
              <p>
                Режисура:{" "}
                {film.directors.map((name, i) => (
                  <span key={name}>{i > 0 && ", "}<Link href={`/?director=${encodeURIComponent(name)}`}>{name}</Link></span>
                ))}
              </p>
            )}
            <p>
              {formatNumber(film.votes)} {plural(film.votes, ["голос", "голоси", "голосів"])} на TMDB{film.rating === 0 && ", для рейтингу замало"}
              {film.id.startsWith("tt") && (
                <>. <a href={`https://www.imdb.com/title/${film.id}/`} target="_blank" rel="noreferrer">Рейтинг на IMDb</a></>
              )}
            </p>
            <p className="chips">
              {film.tags.map((tag) => <Link key={tag} href={`/?tag=${tag}`}>{TAGS[tag]}</Link>)}
              {film.genres.map((genre) => <Link key={genre} href={`/?genre=${genre}`}>{GENRES[genre] ?? genre}</Link>)}
            </p>
            <FilmActions id={film.id} />
          </div>
        </div>
      </div>

      <Diary id={film.id} />

      <div className="film-body">
        <Suspense fallback={<p className="status">Шукаю опис і трейлер…</p>}><About film={film} /></Suspense>
      </div>

      <section className="film-facts">
        <h2>Цікаві факти</h2>
        <Suspense fallback={<p className="status">Збираю факти українською…</p>}><Facts film={film} /></Suspense>
      </section>

      <Suspense><Similar film={film} /></Suspense>
    </article>
  );
}

async function About({ film }: { film: Film }) {
  const [details, wiki] = await Promise.all([getDetails(film.tmdb), getWiki(film.id)]);
  // Опис із TMDB перекладати за допомогою ШІ не можна, тож без українського беремо вступ із Вікіпедії.
  const intro = !details?.overview.uk && wiki ? await ukrainianIntro(wiki) : null;
  const uk = details?.overview.uk || intro?.text;
  const en = details?.overview.en || wiki?.intro?.text;
  const search = `${film.title} ${film.year} trailer`;
  return (
    <>
      <div>
        <section>
          <h2>Про фільм</h2>
          {uk || en ? (
            <p className="prose" lang={uk ? "uk" : "en"}>{uk || en}</p>
          ) : (
            <p>{wiki ? "Опису цього фільму поки немає." : "Вікіпедія зараз не відповідає. Онови сторінку за хвилину."}</p>
          )}
          {intro && (
            <p className="sources">
              {intro.translated && "Перекладено автоматично, можливі неточності. "}
              Джерело: <a href={intro.article.url} target="_blank" rel="noreferrer">{intro.article.title} ({intro.translated ? "англійською" : "українською"})</a>
            </p>
          )}
        </section>
        {details && <WhereToWatch watch={details.watch} />}
      </div>
      <div>
        <section>
          <h2>Трейлер</h2>
          {details?.trailer ? (
            <Trailer videoId={details.trailer} title={displayTitle(film)} />
          ) : (
            <a className="button" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(search)}`} target="_blank" rel="noreferrer">
              Шукати трейлер на YouTube
            </a>
          )}
        </section>
        {!!details?.cast.length && (
          <section>
            <h2>У ролях</h2>
            <ul className="cast" lang="en">
              {details.cast.map((person) => (
                <li key={person.id}><strong>{person.name}</strong>{person.character && <span>{person.character}</span>}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {!!details?.stills.length && (
        <section className="stills-section">
          <h2>Кадри</h2>
          <ul className="stills">
            {details.stills.map((path, i) => (
              <li key={path}>
                <a href={`https://image.tmdb.org/t/p/w1280${path}`} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- TMDB уже віддає зображення потрібного розміру */}
                  <img src={`https://image.tmdb.org/t/p/w780${path}`} alt={`Кадр ${i + 1} із фільму «${displayTitle(film)}»`} loading="lazy" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

type Watch = NonNullable<Awaited<ReturnType<typeof getDetails>>>["watch"];

/** Прямих посилань на сервіси TMDB не дає, тож кнопка веде на її сторінку з ними. JustWatch треба вказувати за умовами. */
function WhereToWatch({ watch }: { watch: Watch }) {
  return (
    <section>
      <h2>Де подивитися</h2>
      {watch ? (
        <>
          <ul className="services">
            {watch.services.map((service) => (
              <li key={service.id}>
                {/* eslint-disable-next-line @next/next/no-img-element -- маленький логотип одразу потрібного розміру */}
                {service.logo && <img src={`https://image.tmdb.org/t/p/w92${service.logo}`} alt="" width="44" height="44" loading="lazy" />}
                <span><strong>{service.name}</strong>{service.ways.join(", ")}</span>
              </li>
            ))}
          </ul>
          <a className="button" href={watch.link} target="_blank" rel="noreferrer">Перейти до перегляду через TMDB</a>
        </>
      ) : (
        <p>Легальних варіантів для України не знайдено.</p>
      )}
      <p className="sources">Дані для України: <a href="https://www.justwatch.com" target="_blank" rel="noreferrer">JustWatch</a></p>
    </section>
  );
}

async function Facts({ film }: { film: Film }) {
  const wiki = await getWiki(film.id);
  if (!wiki) return <p>Вікіпедія зараз не відповідає. Онови сторінку за хвилину.</p>;
  const { facts, translated, missing } = await ukrainianFacts(wiki);
  const sources = wiki.articles.map(({ lang, title, url }) => (
    <a key={lang} href={url} target="_blank" rel="noreferrer">{title} ({lang === "uk" ? "українською" : "англійською"})</a>
  ));
  return (
    <>
      {facts.length > 0 && (
        <>
          <FactList facts={facts.slice(0, 4)} />
          {facts.length > 4 && (
            <details className="more-facts">
              <summary className="button">Показати ще {facts.length - 4}</summary>
              <FactList facts={facts.slice(4)} />
            </details>
          )}
        </>
      )}
      {missing > 0 && <p>{facts.length > 0 ? "Решту фактів" : "Факти"} зараз не вдалося перекласти. Вони є в англійській статті.</p>}
      {!wiki.facts.length && <p>У Вікіпедії поки немає фактів про створення цього фільму.</p>}
      {translated && <p className="sources">Факти з англійської статті перекладено автоматично, можливі неточності.</p>}
      {sources.length > 0 && <p className="sources">Джерело: {sources.flatMap((s, i) => (i ? [", ", s] : [s]))}</p>}
    </>
  );
}

function FactList({ facts }: { facts: { text: string; section: string }[] }) {
  return (
    <ul className="facts">
      {facts.map((fact, i) => (
        <li key={fact.text}>
          {(i === 0 || fact.section !== facts[i - 1].section) && <h3>{fact.section}</h3>}
          <p>{fact.text}</p>
        </li>
      ))}
    </ul>
  );
}

async function Similar({ film }: { film: Film }) {
  const items = await recommend([{ id: film.id }], { limit: 6 });
  if (!items.length) return null;
  return (
    <section className="similar">
      <h2>Схожі фільми</h2>
      <ul className="grid">{items.map((item) => <FilmCard key={item.film.id} film={item.film} />)}</ul>
    </section>
  );
}
