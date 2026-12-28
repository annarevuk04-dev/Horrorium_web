"use client";
import { FEAR } from "@/lib/labels";
import { setNote, toggleFear, useLibrary, useSession } from "@/lib/library";

/** Картка «Мій перегляд»: зʼявляється на сторінці фільму, щойно його позначено переглянутим. */
export function Diary({ id }: { id: string }) {
  const mark = useLibrary()?.marks[id];
  const { account } = useSession();
  if (mark?.status !== "seen") return null;
  const fear = mark.fear ?? 0;
  return (
    <section className="diary">
      <h2>Мій перегляд</h2>
      <fieldset>
        <legend>Наскільки було страшно?</legend>
        <div className="row">
          {FEAR.map((label, i) => (
            <button key={label} type="button" className="fear" title={label} aria-label={`${i + 1} із 5: ${label}`}
              aria-pressed={fear === i + 1} data-on={i < fear} onClick={() => toggleFear(id, i + 1)}>
              {i + 1}
            </button>
          ))}
        </div>
        <p role="status">{fear ? FEAR[fear - 1] : "Ще без оцінки"}</p>
      </fieldset>
      <label>
        Нотатка
        <textarea rows={3} maxLength={2000} value={mark.note ?? ""} onChange={(e) => setNote(id, e.target.value)}
          placeholder="Що вразило найбільше?" />
        <small>{account === "user" ? "Зберігається сама у твоєму акаунті." : "Зберігається сама, лише в цьому браузері."}</small>
      </label>
    </section>
  );
}
