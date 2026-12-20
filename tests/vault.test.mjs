import { seal, openBox } from "../src/vault.ts";
import test from "node:test";
import assert from "node:assert/strict";
test("encrypted snapshots bind login and deadline", async () => {
  const pass = "temporary test only";
  const box = await seal(
    "account",
    pass,
    { text: "private record" },
    Date.now() + 60000,
  );
  assert.equal((await openBox("account", pass, box)).text, "private record");
  await assert.rejects(openBox("different", pass, box));
  await assert.rejects(
    openBox("account", pass, { ...box, expires: box.expires + 1 }),
  );
  await assert.rejects(openBox("account", pass, { ...box, expires: 0 }));
});
