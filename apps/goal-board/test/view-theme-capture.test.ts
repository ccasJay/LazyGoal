import assert from "node:assert/strict";
import test from "node:test";
import { assertFramePalette } from "../../desktop/ui-harness/support/theme-frame.mjs";

function frame(paper: number, ink = paper) {
  const width = 64, height = 32, data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    const value = i % 68 === 0 ? ink : paper;
    data.set([value, value, value, 255], i);
  }
  return { width, height, data };
}

test("theme evidence requires its actual palette, independent of the screenshot filename", () => {
  const day = frame(245, 31), night = frame(31, 241);
  assertFramePalette(day, "day");
  assertFramePalette(night, "night");
  assert.throws(() => assertFramePalette(day, "night"), /not a populated night frame/);
  assert.throws(() => assertFramePalette(night, "day"), /not a populated day frame/);
});

test("blank or transparent frames cannot pass as a populated view", () => {
  assert.throws(() => assertFramePalette(frame(255), "day"));
  assert.throws(() => assertFramePalette(frame(0), "night"));
  const image = frame(250, 42);
  image.data.fill(0);
  assert.throws(() => assertFramePalette(image, "day"));
});
