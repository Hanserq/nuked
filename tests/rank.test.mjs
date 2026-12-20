import { rank, validMatch } from "../src/rank.ts";
import test from "node:test";
import assert from "node:assert/strict";
test("ranks multilingual terms without selecting an action", () => {
  const docs = [
    "trip",
    "trip to café",
    "CAFÉ trip trip",
    "मैं नहीं",
    '"trip" /s',
    "nothing",
  ];
  const results = rank(docs, "trip café मैं");
  assert.deepEqual(
    results.slice(0, 2).map((m) => m.index),
    [1, 2],
  );
  assert.ok(results.every((m) => validMatch(m, docs)));
  assert.equal(results.find((m) => m.index === 4).context, true);
  assert.equal(results.length, 5);
  assert.throws(() => rank(docs, "!"));
  assert.equal(validMatch({ ...results[0], index: 88 }, docs), false);
  assert.equal(validMatch({ ...results[0], end: 99 }, docs), false);
});
