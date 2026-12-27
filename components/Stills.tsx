"use client";
/* eslint-disable @next/next/no-img-element -- TMDB уже віддає зображення потрібного розміру */
import { useLayoutEffect, useRef, useState } from "react";
import { BackIcon, CloseIcon, NextIcon } from "./icons";

const src = (path: string, width: 780 | 1280) => `https://image.tmdb.org/t/p/w${width}${path}`;

/** Кадри з фільму. Натиснутий відкривається поверх сторінки, далі їх можна гортати кнопками, клавішами або пальцем. */
export function Stills({ paths, title }: { paths: string[]; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLUListElement>(null);
  const target = useRef(0); // куди гортаємо: під час швидких натискань стрічка ще в дорозі
  const moving = useRef(false); // стрічка їде туди сама, без пальця
  const [current, setCurrent] = useState(0);
  const alt = (i: number) => `Кадр ${i + 1} із фільму «${title}»`;

  // Next.js не прибирає сторінку після переходу, а лише ховає, тож вікно закриваємо самі.
  useLayoutEffect(() => {
    const element = dialog.current;
    return () => element?.close();
  }, []);

  function show(i: number, behavior: ScrollBehavior) {
    target.current = i;
    moving.current = true;
    setCurrent(i);
    strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior });
  }

  function step(by: number) {
    const next = (target.current + by + paths.length) % paths.length;
    // З останнього кадру на перший перескакуємо, а не мотаємо всю стрічку назад.
    show(next, Math.abs(next - target.current) === 1 ? "auto" : "instant");
  }

  function onScroll({ currentTarget: { scrollLeft, clientWidth } }: React.UIEvent<HTMLUListElement>) {
    const position = scrollLeft / clientWidth;
    const i = Math.round(position);
    // Проміжні кадри дорогою до потрібного не рахуємо
    if (Math.abs(position - i) > 0.01 || (moving.current && i !== target.current)) return;
    moving.current = false;
    target.current = i;
    setCurrent(i);
  }

  const takeOver = () => { moving.current = false; };

  function onKeyDown(event: React.KeyboardEvent) {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by || paths.length < 2) return;
    event.preventDefault();
    step(by);
  }

  return (
    <>
      <ul className="stills">
        {paths.map((path, i) => (
          <li key={path}>
            <button type="button" aria-haspopup="dialog" onClick={() => { dialog.current?.showModal(); show(i, "instant"); }}>
              <img src={src(path, 780)} alt={alt(i)} loading="lazy" />
            </button>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} className="viewer" aria-label={`Кадри з фільму «${title}»`} onKeyDown={onKeyDown}
        onClick={({ target }) => { if (!(target as Element).closest("img, button")) dialog.current?.close(); }}>
        <button type="button" className="button viewer-close" onClick={() => dialog.current?.close()}><CloseIcon /> Закрити</button>
        <ul ref={strip} tabIndex={-1} onScroll={onScroll} onTouchStart={takeOver} onWheel={takeOver}>
          {paths.map((path, i) => (
            <li key={path} aria-hidden={i !== current}>
              {/* Поки велике зображення завантажується, видно мале */}
              <img src={src(path, 1280)} alt={alt(i)} loading="lazy" style={{ backgroundImage: `url(${src(path, 780)})` }} />
            </li>
          ))}
        </ul>
        {paths.length > 1 && (
          <div className="viewer-nav">
            <button type="button" className="button" aria-label="Попередній кадр" onClick={() => step(-1)}><BackIcon /></button>
            <p aria-live="polite"><span className="sr-only">Кадр </span>{current + 1} із {paths.length}</p>
            <button type="button" className="button" aria-label="Наступний кадр" onClick={() => step(1)}><NextIcon /></button>
          </div>
        )}
      </dialog>
    </>
  );
}
