"use client";
import Link from "next/link";
import { useState } from "react";
import { createList, deleteList, filmsWithStatus, moveLocal, reconnect, toggleInList, toggleStatus, useLibrary, useSession, type Status } from "@/lib/library";
import { displayTitle, FEAR } from "@/lib/labels";
import type { Film } from "@/lib/types";
import { FilmCard } from "./FilmCard";
import { MyShelf } from "./MyShelf";
import { Starters, type StarterShelf } from "./Starters";
import { usePost } from "./usePost";

const SORTS: Record<string, [label: string, compare: ((a: Film, b: Film) => number) | null]> = {
  added: ["Нещодавно додані", null],
  rating: ["Рейтинг TMDB", (a, b) => b.rating - a.rating],
  year: ["Рік", (a, b) => b.year - a.year],
  title: ["Назва", (a, b) => displayTitle(a).localeCompare(displayTitle(b), "uk")],
};

export function Lists({ starters }: { starters: StarterShelf[] }) {
  const library = useLibrary();
  const { account, local, skipped } = useSession();
  const [selected, setSelected] = useState("seen");
  const [sort, setSort] = useState("added");
  const [name, setName] = useState("");
  const [starting, setStarting] = useState(false);

  // Полиці для початку вмикає порожня бібліотека, а перша позначка їх не ховає: інакше не позначити кілька фільмів
  // підряд. Щойно зʼявляється щось не з цих полиць, людина вже має власні списки, тож показуємо їх.
  const marked = Object.entries(library?.marks ?? {}).filter(([, mark]) => mark.status).map(([id]) => id);
  const known = new Set(starters.flatMap(({ films }) => films.map(({ id }) => id)));
  const own = !!library?.lists.length || marked.some((id) => !known.has(id));
  if (library && !starting && !own && !marked.length) setStarting(true);
  if (starting && own) setStarting(false);

  const lists = library
    ? [
        { id: "seen", name: "Переглянуто", films: filmsWithStatus(library, "seen"), custom: false },
        { id: "want", name: "Хочу подивитися", films: filmsWithStatus(library, "want"), custom: false },
        ...library.lists.map((list) => ({ ...list, custom: true })),
      ]
    : [];
  // Підсумок складається з переглянутих. Доки їх немає, немає й вкладки, а lists[0] це «Переглянуто».
  const summary = selected === "summary" && !!lists[0]?.films.length;
  const list = lists.find((item) => item.id === selected) ?? lists[0];
  const showStarters = starting && list?.id === "seen" && !summary;
  const { data, failed, loading, retry } = usePost<{ films: Film[] }>(
    "/api/films",
    list?.films.length && !showStarters ? JSON.stringify({ ids: list.films }) : null,
  );
  if (account === "unavailable") {
    return <div className="empty"><p>Не вдалося відкрити твої списки: акаунт зараз не відповідає.</p><button type="button" className="button" onClick={reconnect}>Спробувати ще раз</button></div>;
  }
  if (!list) return <p className="status">Відкриваю списки…</p>;

  const films = list.films.length ? (data?.films ?? []).filter((film) => list.films.includes(film.id)) : [];
  // Чого не знає TMDB, того не показати карткою, але запис людини має лишатися видимим.
  const lost = loading || failed || !data ? [] : list.films.filter((id) => !data.films.some((film) => film.id === id));
  // Щоденник показуємо лише для переглянутих: у бажаному старий запис тільки заважав би.
  const diary = (id: string) => (library?.marks[id]?.status === "seen" ? library.marks[id] : undefined);
  const fearOf = (id: string) => diary(id)?.fear ?? 0;
  const sorts = list.films.some(fearOf)
    ? { ...SORTS, fear: ["Найстрашніші", (a, b) => fearOf(b.id) - fearOf(a.id)] satisfies (typeof SORTS)[string] }
    : SORTS;
  const order = sort in sorts ? sort : "added";
  const compare = sorts[order][1];
  if (compare) films.sort(compare);

  const open = (id: string) => {
    setSelected(id);
    if (marked.length) setStarting(false);
  };

  return (
    <>
      <div className="tabs" data-starting={showStarters} role="group" aria-label="Списки">
        {lists.map((item) => (
          <button key={item.id} type="button" aria-pressed={!summary && item.id === list.id} onClick={() => open(item.id)}>
            {item.name} <span>{item.films.length}</span>
          </button>
        ))}
        {lists[0].films.length > 0 && (
          <button type="button" aria-pressed={summary} onClick={() => open("summary")}>Підсумок</button>
        )}
      </div>
      {!summary && !showStarters && <div className="toolbar">
        {list.films.length > 1 && (
          <label className="field">
            <span>Сортування</span>
            <select value={order} onChange={(e) => setSort(e.target.value)}>
              {Object.entries(sorts).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        )}
        <form className="inline-form" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setSelected(createList(name.trim()));
          setName("");
        }}>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60}
            placeholder="Назва нового списку" aria-label="Назва нового списку" />
          <button type="submit" className="button">Створити список</button>
        </form>
        {list.custom && (
          <button type="button" className="button danger" onClick={() => {
            if (confirm(`Видалити список «${list.name}»? Повернути його не можна.`)) deleteList(list.id);
          }}>Видалити список</button>
        )}
      </div>}

      {showStarters ? (
        <Starters shelves={starters} onDone={marked.length ? () => open(lists[0].films.length ? "seen" : "want") : undefined} />
      ) : !list.films.length ? (
        <div className="empty">
          <p>Тут поки порожньо. {list.custom
            ? "Відкрий сторінку фільму й обери «Додати до власного списку»."
            : "Познач фільми в архіві кнопками на обкладинках."}</p>
          <Link href="/" className="button primary">До архіву</Link>
        </div>
      ) : failed ? (
        <div className="empty"><p>Не вдалося завантажити фільми.</p><button type="button" className="button" onClick={retry}>Спробувати ще раз</button></div>
      ) : loading && !films.length ? (
        <p className="status">Збираю фільми…</p>
      ) : summary && films.length > 0 ? (
        <MyShelf films={films} marks={library?.marks ?? {}} />
      ) : (
        <ul className="grid">
          {films.map((film) => (
            <FilmCardInList key={film.id} film={film} note={diaryNote(diary(film.id))} onRemove={list.custom ? () => toggleInList(list.id, film.id) : undefined} />
          ))}
        </ul>
      )}
      {lost.length > 0 && (
        <section className="lost">
          <h2>Без картки</h2>
          <p>TMDB зараз нічого не показує про ці фільми. Твої позначки й нотатки на місці.</p>
          <ul>
            {lost.map((id) => (
              <li key={id}>
                {id.startsWith("tt")
                  ? <a href={`https://www.imdb.com/title/${id}/`} target="_blank" rel="noreferrer">Фільм {id} на IMDb</a>
                  : <span>Фільм {id}</span>}
                {diaryNote(diary(id))}
                <button type="button" className="button small" onClick={() => {
                  if (list.custom) toggleInList(list.id, id);
                  else toggleStatus(id, list.id as Status);
                }}>Прибрати зі списку</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="hint">
        {account === "user"
          ? "Списки й щоденник зберігаються у твоєму акаунті."
          : "Списки й щоденник зберігаються лише в цьому браузері. Якщо очистити його дані, вони зникнуть."}
      </p>
      {account === "user" && skipped && local.marks + local.lists > 0 && (
        <p className="hint">
          У цьому браузері є ще записи, зроблені без входу. Їх видно, коли вийти з акаунта.{" "}
          <button type="button" className="button small" onClick={async () => {
            if (!(await moveLocal())) alert("Перенести не вдалося, у браузері все лишилося як було. Спробуй ще раз.");
          }}>Перенести в акаунт</button>
        </p>
      )}
    </>
  );
}

/** Запис зі щоденника на етикетці під коробкою. Повний текст нотатки лишається на сторінці фільму. */
function diaryNote(mark?: { fear?: number; note?: string }) {
  if (!mark?.fear && !mark?.note) return undefined;
  return (
    <>
      {mark.fear && <span className="card-fear">Страх {mark.fear} із 5: {FEAR[mark.fear - 1].toLowerCase()}</span>}
      {mark.note && <span className="card-diary">{mark.note}</span>}
    </>
  );
}

function FilmCardInList({ film, note, onRemove }: { film: Film; note: React.ReactNode; onRemove?: () => void }) {
  if (!onRemove) return <FilmCard film={film} note={note} />;
  return (
    <li className="card-slot">
      <ul><FilmCard film={film} note={note} /></ul>
      <button type="button" className="button small" onClick={onRemove}>Прибрати зі списку</button>
    </li>
  );
}
