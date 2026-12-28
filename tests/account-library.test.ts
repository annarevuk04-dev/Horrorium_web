import assert from "node:assert/strict";
import { test } from "node:test";
import { parseChange } from "@/lib/account-library";
import type { Mark } from "@/lib/types";

// Перевірка змін, які надсилає браузер, перед записом у базу.

const FILM = "tt0000001";
const mark = (fields: object) => parseChange({ marks: { [FILM]: { at: 1000, ...fields } } });
const list = (fields: object, id = "my-list") => parseChange({ lists: { [id]: { name: "Осінь", films: [FILM], ...fields } } });
const accepted = (rows: unknown, message?: string) => assert.notEqual(rows, null, message);
const rejected = (rows: unknown, message?: string) => assert.equal(rows, null, message);

test("усі поля позначки зберігаються", () => {
  // Required: нове поле позначки не пройде typecheck, доки його не додати сюди, а тоді тест перевірить toMark.
  const full: Required<Mark> = { status: "seen", vote: -1, fear: 5, note: "Не дивитися вночі", at: 1000 };
  assert.deepEqual(parseChange({ marks: { [FILM]: full } }), [{ kind: "mark", key: FILM, data: full }]);
});

test("усі дозволені значення проходять", () => {
  for (const status of ["seen", "want"]) accepted(mark({ status }), status);
  for (const vote of [1, -1]) accepted(mark({ vote }), `vote ${vote}`);
  for (const fear of [1, 2, 3, 4, 5]) accepted(mark({ fear }), `fear ${fear}`);
  accepted(mark({ note: "а".repeat(2000) }));
  accepted(mark({}), "щоденник переживає зняття позначки, тому status необовʼязковий");
  accepted(parseChange({ marks: { "tmdb-694": { status: "want", at: 1000 } } }));
});

test("неправильна позначка відхиляється", () => {
  const wrong = [
    { status: "watched" }, { status: null }, { vote: 0 }, { vote: 2 }, { vote: "1" },
    { fear: 0 }, { fear: 6 }, { fear: 2.5 }, { fear: "3" }, { note: 5 }, { note: "а".repeat(2001) },
    { at: undefined }, { at: "1000" }, { at: 1.5 },
  ];
  for (const fields of wrong) rejected(mark(fields), JSON.stringify(fields).slice(0, 60));
  for (const value of ["seen", 1, true, []]) rejected(parseChange({ marks: { [FILM]: value } }), JSON.stringify(value));
});

test("зайві поля до бази не потрапляють", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(mark({ fear: 3, user_id: "чужий" }))), [{ kind: "mark", key: FILM, data: { fear: 3, at: 1000 } }]);
  assert.deepEqual(list({ id: "інший", owner: "чужий" }), [{ kind: "list", key: "my-list", data: { name: "Осінь", films: [FILM] } }]);
  assert.deepEqual(parseChange({ user: "чужий" }), []);
});

test("null означає «стерти»", () => {
  assert.deepEqual(parseChange({ marks: { [FILM]: null }, lists: { "my-list": null } }), [
    { kind: "mark", key: FILM, data: null },
    { kind: "list", key: "my-list", data: null },
  ]);
});

test("незрозумілий id фільму відхиляється, навіть коли його стирають", () => {
  for (const id of ["", "tt", "694", "tmdb-", "ttabc", "tt1 ", `${FILM}\n`, "tt1234567890123", "__proto__"]) {
    const marks = (value: unknown) => ({ marks: Object.fromEntries([[id, value]]) });
    rejected(parseChange(marks({ at: 1000 })), JSON.stringify(id));
    rejected(parseChange(marks(null)), `${JSON.stringify(id)}, стирання`);
  }
});

test("список: правильний проходить, неправильний відхиляється", () => {
  assert.deepEqual(list({ films: [FILM, "tmdb-694"] }), [{ kind: "list", key: "my-list", data: { name: "Осінь", films: [FILM, "tmdb-694"] } }]);
  accepted(list({ films: [] }));
  accepted(list({ name: "а".repeat(60) }));
  accepted(list({}, "a".repeat(64)));
  accepted(list({ films: Array(5000).fill(FILM) }));

  rejected(list({ name: "   " }));
  rejected(list({ name: "а".repeat(61) }));
  rejected(list({ name: undefined }));
  rejected(list({ films: "tt0000001" }));
  rejected(list({ films: [FILM, "щось"] }));
  rejected(list({ films: [1] }));
  rejected(list({ films: Array(5001).fill(FILM) }));
  rejected(list({}, "a".repeat(65)));
  rejected(list({}, "мій список"));
});

test("«Сховати переглянуті» зберігається лише як так або ні", () => {
  assert.deepEqual(parseChange({ hideSeen: true }), [{ kind: "setting", key: "hideSeen", data: true }]);
  assert.deepEqual(parseChange({ hideSeen: false }), [{ kind: "setting", key: "hideSeen", data: false }]);
  for (const hideSeen of [null, 1, "true"]) rejected(parseChange({ hideSeen }));
});

test("одна помилка відхиляє всю зміну, а не зберігає її частину", () => {
  rejected(parseChange({ marks: { [FILM]: { status: "seen", at: 1000 }, tt0000002: { fear: 9, at: 1000 } } }));
  rejected(parseChange({ marks: { [FILM]: { status: "seen", at: 1000 } }, lists: { "my-list": { name: "" } } }));
});

test("те, що взагалі не схоже на зміну, відхиляється", () => {
  for (const change of [null, undefined, "marks", 5, [], { marks: [] }, { marks: null }, { lists: "a" }]) rejected(parseChange(change), JSON.stringify(change));
  assert.deepEqual(parseChange({}), []);
});

test("завелика зміна відхиляється", () => {
  const marks = (count: number) => ({ marks: Object.fromEntries(Array.from({ length: count }, (_, i) => [`tt${i}`, { at: 1000 }])) });
  assert.equal(parseChange(marks(20_000))?.length, 20_000);
  rejected(parseChange(marks(20_001)));
});
