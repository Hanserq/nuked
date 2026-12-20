import test from "node:test";
import assert from "node:assert/strict";
import { decide, record } from "../src/decisions.ts";
test("bulk Keep leaves reported outcomes untouched and clears review", () => {
  const original = { a: "Review", b: "Reported", c: "Keep" };
  const result = decide(original, ["a", "b", "c", "d"], "Keep");
  assert.deepEqual(result.event.ids, ["a", "d"]);
  assert.deepEqual(result.marks, {
    a: "Keep",
    b: "Reported",
    c: "Keep",
    d: "Keep",
  });
  assert.equal(original.a, "Review");
});
test("10000 repeatable local decisions preserve Keep until explicit release", () => {
  let marks = {},
    history = [],
    seed = 91;
  for (let i = 0; i < 10000; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const id = String(seed % 37),
      status = [undefined, "Keep", "Review", "Reported"][(seed >>> 12) % 4];
    const result = decide(marks, [id], status);
    if (marks[id] === "Keep" && status) assert.equal(result.marks[id], "Keep");
    if (status === "Reported" && marks[id] !== "Review")
      assert.equal(result.event.ids.length, 0);
    if (result.event.ids.length) history = record(history, result.event);
    marks = result.marks;
  }
  assert.equal(history.length, 200);
});
