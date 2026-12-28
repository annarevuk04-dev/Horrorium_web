import assert from "node:assert/strict";
import { test } from "node:test";
import { parseChange } from "@/lib/account-library";
import { mergeLocal } from "@/lib/import-local";
import type { CustomList, Library, Mark } from "@/lib/types";

// Перенесення записів браузера в акаунт. Помилка тут коштує людині записів: після перенесення вони зникають із браузера.

const library = (marks: Record<string, Mark> = {}, lists: CustomList[] = []): Library => ({ marks, lists, hideSeen: false });
const FILM = "tt0000001";

/** Те, що дійде до бази: зміна проходить через JSON і перевірку на сервері. */
function saved(change: unknown) {
  const rows = parseChange(JSON.parse(JSON.stringify(change)));
  assert.ok(rows, "сервер відхилив би цю зміну, і не перенеслося б нічого");
  return Object.fromEntries(rows.map(({ kind, key, data }) => [`${kind} ${key}`, JSON.parse(JSON.stringify(data))]));
}

/** Що стане з одним фільмом, який є і в акаунті, і в браузері. */
function join(account: Mark, local: Mark) {
  const { library: merged, change, left } = mergeLocal(library({ [FILM]: account }), library({ [FILM]: local }));
  assert.deepEqual(left.marks, {});
  assert.deepEqual(merged.marks[FILM], change.marks[FILM], "на екрані й у базі має бути те саме");
  return saved(change)[`mark ${FILM}`];
}

test("фільм, якого немає в акаунті, переноситься з усіма полями", () => {
  // Required: нове поле позначки не пройде typecheck, доки його не додати сюди, а тоді тест перевірить, чи воно доходить до бази.
  const mark: Required<Mark> = { status: "seen", vote: 1, fear: 4, note: "Не дивитися вночі", at: 1000 };
  const { change, left } = mergeLocal(library(), library({ [FILM]: mark, "tmdb-694": { status: "want", at: 2000 } }));
  assert.deepEqual(saved(change), { [`mark ${FILM}`]: mark, "mark tmdb-694": { status: "want", at: 2000 } });
  assert.deepEqual(left, library());
});

test("порожній запис акаунта доповнюється всіма полями з браузера", () => {
  const mark: Required<Mark> = { status: "seen", vote: -1, fear: 2, note: "Нотатка", at: 1000 };
  assert.deepEqual(join({ at: 5000 }, mark), { ...mark, at: 5000 });
});

test("запис акаунта головний: браузер його не затирає", () => {
  const account: Mark = { status: "seen", vote: 1, fear: 5, at: 5000 };
  assert.deepEqual(join(account, { status: "want", fear: 1, at: 1000 }), account);
  assert.deepEqual(join(account, { status: "seen", vote: -1, fear: 1, at: 1000 }), account);
});

test("браузер доповнює лише те, чого в акаунті бракує", () => {
  assert.deepEqual(
    join({ status: "seen", fear: 3, at: 5000 }, { status: "seen", vote: -1, fear: 1, note: "З браузера", at: 1000 }),
    { status: "seen", vote: -1, fear: 3, note: "З браузера", at: 5000 });
});

test("оцінка лишається тільки в переглянутого фільму", () => {
  assert.deepEqual(join({ status: "want", at: 5000 }, { status: "seen", vote: 1, fear: 2, at: 1000 }), { status: "want", fear: 2, at: 5000 });
});

test("дві різні нотатки зберігаються обидві", () => {
  assert.equal(join({ note: "З акаунта", at: 5000 }, { note: "З браузера", at: 1000 }).note, "З акаунта\n\nЗ браузера");
  assert.equal(join({ note: "З акаунта", at: 5000 }, { note: "   ", at: 1000 }).note, "З акаунта");
});

test("повторне перенесення нічого не подвоює", () => {
  const local = library({ [FILM]: { status: "seen", note: "З браузера", at: 1000 } }, [{ id: "local", name: "Осінь", films: [FILM] }]);
  const account = library({ [FILM]: { status: "seen", note: "З акаунта", at: 5000 } });
  const first = mergeLocal(account, local).library;
  assert.deepEqual(mergeLocal(first, local).library, first);
});

test("нотатки, що разом задовгі, лишаються обидві: одна в акаунті, друга в браузері", () => {
  const account = library({ [FILM]: { note: "а".repeat(1500), at: 5000 } });
  const local = library({ [FILM]: { status: "seen", fear: 5, note: "б".repeat(1500), at: 1000 } });
  const { library: merged, change, left } = mergeLocal(account, local);
  assert.deepEqual(merged.marks, account.marks);
  assert.deepEqual(change.marks, {});
  assert.deepEqual(left.marks, local.marks);
});

test("нотатки рівно на межі довжини ще переносяться", () => {
  const note = join({ note: "а".repeat(1000), at: 5000 }, { note: "б".repeat(998), at: 1000 }).note;
  assert.equal(note.length, 2000);
});

test("запис із незрозумілим id лишається в браузері й не заважає решті", () => {
  const odd: Mark = { status: "seen", at: 1000 };
  const { change, left } = mergeLocal(library(), library({ "../film": odd, [FILM]: odd }));
  assert.deepEqual(Object.keys(saved(change)), [`mark ${FILM}`]);
  assert.deepEqual(left.marks, { "../film": odd });
});

test("позначка без дати переноситься з теперішньою", () => {
  const before = Date.now();
  const { change } = mergeLocal(library(), library({ [FILM]: { status: "seen" } as Mark }));
  assert.ok(saved(change)[`mark ${FILM}`].at >= before);
});

test("новий список додається, а списки акаунта лишаються", () => {
  const mine = { id: "a", name: "Осінь", films: ["tt0000001"] };
  const other = { id: "b", name: "Зима", films: ["tt0000002", "tt0000003"] };
  const { library: merged, change, left } = mergeLocal(library({}, [mine]), library({}, [other]));
  assert.deepEqual(merged.lists, [mine, other]);
  assert.deepEqual(saved(change), { "list b": { name: "Зима", films: other.films } });
  assert.deepEqual(left.lists, []);
});

test("списки з однаковою назвою стають одним, без втрат і повторів", () => {
  const { library: merged, change } = mergeLocal(
    library({}, [{ id: "a", name: "Осінь", films: ["tt0000001", "tt0000002"] }]),
    library({}, [
      { id: "b", name: " Осінь ", films: ["tt0000002", "tt0000003"] },
      { id: "c", name: "Осінь", films: ["tt0000004"] },
    ]));
  const films = ["tt0000001", "tt0000002", "tt0000003", "tt0000004"];
  assert.deepEqual(merged.lists, [{ id: "a", name: "Осінь", films }]);
  assert.deepEqual(saved(change), { "list a": { name: "Осінь", films } });
});

test("той самий список з іншою назвою не дублюється й лишає назву з акаунта", () => {
  const { library: merged, change } = mergeLocal(
    library({}, [{ id: "a", name: "Осінь", films: ["tt0000001"] }]),
    library({}, [{ id: "a", name: "Зима", films: ["tt0000002"] }]));
  assert.deepEqual(merged.lists, [{ id: "a", name: "Осінь", films: ["tt0000001", "tt0000002"] }]);
  assert.deepEqual(saved(change), { "list a": { name: "Осінь", films: ["tt0000001", "tt0000002"] } });
});

test("список, який база не прийме, лишається в браузері цілим", () => {
  const many = Array.from({ length: 3000 }, (_, i) => `tt1${i}`);
  const account = library({}, [{ id: "a", name: "Осінь", films: many }]);
  const long = { id: "b", name: "Осінь", films: many.map((id) => id.replace("tt1", "tt2")) };
  const odd = { id: "c", name: "Зима", films: ["tt0000001", "щось"] };
  const { library: merged, change, left } = mergeLocal(account, library({}, [long, odd]));
  assert.deepEqual(merged.lists, account.lists);
  assert.deepEqual(change.lists, {});
  assert.deepEqual(left.lists, [long, odd]);
});

test("перенесення не змінює самих вхідних записів і не чіпає решти акаунта", () => {
  const account: Library = {
    marks: { [FILM]: { status: "seen", at: 5000 }, tt0000009: { fear: 5, note: "Моє", at: 6000 } },
    lists: [{ id: "a", name: "Осінь", films: [FILM] }],
    hideSeen: true,
  };
  const local = library({ [FILM]: { note: "З браузера", at: 1000 } }, [{ id: "b", name: "Осінь", films: ["tt0000002"] }]);
  const copies = structuredClone([account, local]);
  const { library: merged, change } = mergeLocal(account, local);
  assert.deepEqual([account, local], copies);
  assert.deepEqual(merged.marks.tt0000009, account.marks.tt0000009);
  assert.equal(merged.hideSeen, true);
  assert.deepEqual(Object.keys(change.marks), [FILM]);
});
