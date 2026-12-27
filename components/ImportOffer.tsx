"use client";
import { useState } from "react";
import { plural } from "@/lib/labels";
import { moveLocal, skipLocal, useSession } from "@/lib/library";

const describe = ({ marks, lists }: { marks: number; lists: number }) =>
  [
    marks && `${marks} ${plural(marks, ["позначка", "позначки", "позначок"])}`,
    lists && `${lists} ${plural(lists, ["список", "списки", "списків"])}`,
  ].filter(Boolean).join(" і ");

/** Після входу пропонує перенести в акаунт записи, зроблені в цьому браузері раніше. Вирішує людина: браузер може бути спільним. */
export function ImportOffer() {
  const { account, name, local, skipped } = useSession();
  const [step, setStep] = useState<"ask" | "busy" | "failed">("ask");
  const [moved, setMoved] = useState("");

  if (account !== "user") return null;
  if (moved) {
    return (
      <section className="offer" role="status">
        <p><strong>Перенесено: {moved}.</strong> Тепер ці записи в акаунті й видно з будь-якого пристрою.</p>
        <button type="button" className="button" onClick={() => setMoved("")}>Добре</button>
      </section>
    );
  }
  if (skipped || !(local.marks + local.lists)) return null;

  async function move() {
    setStep("busy");
    const before = describe(local);
    const done = await moveLocal();
    setStep(done ? "ask" : "failed");
    if (done) setMoved(before);
  }

  return (
    <section className="offer" aria-label="Записи з цього браузера">
      <div>
        <p><strong>У цьому браузері є записи, зроблені без входу: {describe(local)}.</strong></p>
        <p>
          {step === "failed"
            ? "Перенести не вдалося, у браузері все лишилося як було. Спробуй ще раз."
            : `Перенести їх в акаунт «${name}»? Якщо фільм уже є в акаунті, його запис лишиться, а нотатки збережуться обидві.`}
        </p>
      </div>
      <div className="row">
        <button type="button" className="button" disabled={step === "busy"} onClick={move}>{step === "busy" ? "Переношу…" : "Перенести"}</button>
        <button type="button" className="button" disabled={step === "busy"} onClick={skipLocal}>Не переносити</button>
      </div>
    </section>
  );
}
