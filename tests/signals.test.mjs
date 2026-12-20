import { signals } from "../src/signals.ts";
import test from "node:test";
import assert from "node:assert/strict";
test("local patterns explain matches and leave ordinary text alone", () => {
  assert.deepEqual(signals("sample@example.org"), ["Possible email address"]);
  assert.deepEqual(signals("Vivo en Madrid"), ["Possible location disclosure"]);
  assert.deepEqual(signals("2024-10-21"), []);
});
