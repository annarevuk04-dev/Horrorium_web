import Link from "next/link";
import type { Film } from "@/lib/types";
import { FilmCard } from "./FilmCard";
import { CheckIcon, PlusIcon } from "./icons";

export type StarterShelf = { name: string; about: string; films: Film[] };

/** Перше відкриття «Моїх списків»: замість порожньої сторінки три полиці, з яких легко почати. onDone є, коли вже щось позначено. */
export function Starters({ shelves, onDone }: { shelves: StarterShelf[]; onDone?: () => void }) {
  const done = onDone && <button type="button" className="button primary" onClick={onDone}>Готово, до моїх списків</button>;
  return (
    <>
      <div className="starters-head">
        <p className="lead">
          {onDone ? "Можна позначити ще кілька." : "Тут поки порожньо, тож ось три полиці для початку."} Кнопка{" "}
          <span className="key"><CheckIcon /><span className="sr-only">із галочкою</span></span> позначає переглянуте, а{" "}
          <span className="key"><PlusIcon /><span className="sr-only">із плюсом</span></span> те, що хочеться подивитися.
        </p>
        {done}
      </div>
      {shelves.map(({ name, about, films }) => films.length > 0 && (
        <section key={name} className="starters">
          <h2>{name}</h2>
          <p>{about}</p>
          <ul className="grid picker">{films.map((film) => <FilmCard key={film.id} film={film} />)}</ul>
        </section>
      ))}
      <div className="row starters-foot">
        {done}
        <Link href="/" className="button">Шукати в архіві</Link>
      </div>
    </>
  );
}
