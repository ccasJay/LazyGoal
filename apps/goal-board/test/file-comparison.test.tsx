import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FileComparison, compareFileText } from "../src/files/FileComparison";

test("long files open at the first differing line with bounded excerpts on both sides", () => {
  const lines = Array.from({ length: 250 }, (_, index) => `text ${index + 1}`);
  const edited = lines.with(119, "edited 120");
  const comparison = compareFileText(lines.join("\n"), edited.join("\n"));
  assert.equal(comparison.firstDifference, 120);
  assert.equal(comparison.excerpts?.draft.range, "Lines 117–124");
  assert.match(comparison.excerpts?.draft.text ?? "", /edited 120/);
  assert.doesNotMatch(comparison.excerpts?.disk.text ?? "", /text 135/);
  const rendered = renderToStaticMarkup(<FileComparison id="comparison" regionRef={null}
    disk={lines.join("\n")} draft={edited.join("\n")} path="fixture.txt" onClose={() => {}} />);
  assert.match(rendered, /First difference: line 120/);
  assert.match(rendered, /Show full files/);
  assert.match(rendered, /aria-label="File comparison"/);
});

test("short texts stay complete, equal text and line ending changes are distinguished", () => {
  assert.equal(compareFileText("base\n", "draft\n").firstDifference, 1);
  assert.equal(compareFileText("base\n", "draft\n").excerpts, undefined);
  assert.equal(compareFileText("same\r\ntext", "same\ntext").lineEndingsDiffer, true);
  assert.equal(compareFileText("same", "same").lineEndingsDiffer, false);
  const nearEnd = compareFileText("short", Array.from({ length: 30 }, (_, i) => i === 0 ? "short" : `line ${i + 1}`).join("\n"));
  assert.equal(nearEnd.firstDifference, 2);
  assert.equal(nearEnd.excerpts?.disk.text, "short");
});
