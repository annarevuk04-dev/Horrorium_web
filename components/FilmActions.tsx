"use client";
import { useState } from "react";
import { createList, toggleInList, toggleStatus, toggleVote, useLibrary } from "@/lib/library";
import { CheckIcon, DislikeIcon, LikeIcon, PlusIcon } from "./icons";

export function FilmActions({ id }: { id: string }) {
  const library = useLibrary();
  const [name, setName] = useState("");
  const mark = library?.marks[id];
  return (
    <div className="actions">
      <div className="row">
        <button type="button" className="button" aria-pressed={mark?.status === "seen"} onClick={() => toggleStatus(id, "seen")}>
          <CheckIcon /> Переглянуто
        </button>
        <button type="button" className="button" aria-pressed={mark?.status === "want"} onClick={() => toggleStatus(id, "want")}>
          <PlusIcon /> Хочу подивитися
        </button>
      </div>
      {mark?.status === "seen" && (
        <div className="row">
          <span>Як тобі?</span>
          <button type="button" className="button small" aria-pressed={mark.vote === 1} onClick={() => toggleVote(id, 1)}>
            <LikeIcon /> Сподобалось
          </button>
          <button type="button" className="button small" aria-pressed={mark.vote === -1} onClick={() => toggleVote(id, -1)}>
            <DislikeIcon /> Не моє
          </button>
        </div>
      )}
      <details className="list-picker">
        <summary>Додати до власного списку</summary>
        {library?.lists.map((list) => (
          <label key={list.id} className="check">
            <input type="checkbox" checked={list.films.includes(id)} onChange={() => toggleInList(list.id, id)} />
            {list.name}
          </label>
        ))}
        <form className="inline-form" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          createList(name.trim(), id);
          setName("");
        }}>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60}
            placeholder="Наприклад, На Гелловін" aria-label="Назва нового списку" />
          <button type="submit" className="button small">Створити й додати</button>
        </form>
      </details>
    </div>
  );
}
