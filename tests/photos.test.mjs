import { checkSize, dimensions } from "../src/dimensions.ts";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
test("decode bounded PNG and JPEG headers before opening images", () => {
  const png = new Uint8Array(readFileSync("public/192.png"));
  assert.deepEqual(dimensions(png.buffer), [192, 192]);
  const jpeg = Uint8Array.from([
    255,
    216,
    255,
    192,
    0,
    17,
    8,
    0,
    100,
    0,
    50,
    ...Array(20).fill(0),
  ]);
  assert.deepEqual(dimensions(jpeg.buffer), [50, 100]);
  assert.throws(() => dimensions(new ArrayBuffer(100)));
  assert.throws(() => checkSize(3000, 9000));
  assert.throws(() => checkSize(0, 4));
});
