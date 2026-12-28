import assert from "node:assert/strict";
import { test } from "node:test";
import { fold, typos } from "@/lib/spelling";

test("різні написання зводяться до одного", () => {
  for (const word of ["гелловін", "геловін", "хелловін", "ґеловін"]) assert.equal(fold(word), "хеловін", word);
  assert.equal(fold("мій ґанок"), "мій ханок");
  assert.equal(fold("стара нагода"), "стара нагода", "г усередині слова не чіпаємо");
  assert.equal(fold("2000 1922"), "2000 1922");
  assert.equal(fold("part iii xxii"), "part iii xxii");
});

test("помилка це зайва, пропущена, інша літера або дві переставлені", () => {
  for (const word of ["замокк", "замк", "зомок", "змаок"]) assert.equal(typos(word, "замок"), 1, word);
  assert.equal(typos("замок", "замок"), 0);
});

test("що довше слово, то більше помилок пробачаємо", () => {
  assert.equal(typos("дім", "дим"), Infinity);
  assert.equal(typos("гора", "гори"), 1);
  assert.equal(typos("примара", "примуру"), Infinity);
  assert.equal(typos("екзорсис", "екзорцист"), 2);
  assert.equal(typos("екзарсис", "екзорцист"), Infinity);
});

test("у числах помилок не шукаємо", () => {
  assert.equal(typos("1980", "1981"), Infinity);
  assert.equal(typos("1980", "1980"), 0);
});
