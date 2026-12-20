import test from "node:test";
import assert from "node:assert/strict";
import { shortlist, compare, reminder } from "../src/review.ts";
import { deadlines, renew } from "../session.mjs";
const rows = Array.from({ length: 60 }, (_, i) => ({
  kind: i ? "Comment" : "Post",
  id: "ref" + i,
  text: "sample",
  date: "2020-02-01",
  url: "link" + i,
}));
test("shortlist stays fixed and excludes protected records", () => {
  const marks = Object.fromEntries(rows.map((x) => [x.id, "Review"]));
  marks.ref1 = "Keep";
  const draft = shortlist(rows, marks);
  assert.deepEqual(shortlist(rows, marks, 50), rows.slice(51));
  assert.equal(draft.length, 50);
  assert.equal(draft[1].id, "ref2");
  assert.equal(draft.at(-1).id, "ref50");
});
test("absence and partial exports do not imply removal", () => {
  const marks = {
    ref0: "Keep",
    ref1: "Reported",
    ref2: "Keep",
    ref3: "Review",
    ref4: "Reported",
  };
  const later = [
    rows[1],
    { ...rows[2], text: "new" },
    { ...rows[3], url: "unrelated" },
  ];
  assert.deepEqual(
    compare(rows, marks, later).map((r) => r.result),
    [
      "Type not supplied",
      "Unchanged",
      "Edited",
      "Different metadata",
      "Absent from file",
    ],
  );
  assert.equal(marks.ref2, "Keep");
});
test("calendar exports contain neutral text and reject malformed dates", () => {
  const uid = crypto.randomUUID();
  const file = reminder("2027-03-01", uid);
  assert.match(file, /SUMMARY:Private follow-up/);
  assert.match(file, /DATE:20270301/);
  assert.throws(() => reminder("2027-02-30", uid));
  assert.throws(() => reminder("2027-02-28", uid + "\nDESCRIPTION:x"));
});
test("idle lock cannot be revived and active sessions have a fixed ceiling", () => {
  const s = { account: "a", ...deadlines(0) };
  assert.equal(renew(s, 300000), false);
  const active = { account: "b", ...deadlines(0) };
  for (let t = 200000; t < 1800000; t += 200000)
    assert.equal(renew(active, t), true);
  assert.equal(active.until, 1800000);
  assert.equal(renew(active, 1800000), false);
  assert.equal(renew(deadlines(0), 1), false);
});
