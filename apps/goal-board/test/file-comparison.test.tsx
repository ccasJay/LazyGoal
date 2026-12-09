import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Chunk } from "@codemirror/merge";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { FileComparison } from "../src/files/FileComparison";
import { changeLocation, hasReviewContext, readOnlyDiffExtensions, reviewLineTotals } from "../src/files/ReadOnlyFileDiff";

const doc = (text: string) => EditorState.create({ doc: text }).doc;

test("a long comparison locates each changed block, including pure additions and removals", () => {
  const lines = Array.from({ length: 250 }, (_, i) => `unchanged row ${i + 1}`);
  const edited = [...lines];
  edited[119] = "replacement for line 120";
  edited.splice(199, 2);
  edited.splice(24, 0, "draft-only row");
  const disk = doc(lines.join("\n")), draft = doc(edited.join("\n"));
  const changes = Chunk.build(disk, draft);
  assert.deepEqual(reviewLineTotals(changes, disk, draft), { added: 2, removed: 3 });
  assert.equal(hasReviewContext(changes, disk, "a"), true);
  assert.deepEqual(changes.map(c => changeLocation(c, disk, draft)), [
    { side: "b", label: "Added line 25" }, { side: "b", label: "Changed line 121" }, { side: "a", label: "Removed lines 200–201" },
  ]);
});

test("empty sides, final newlines and line endings do not fabricate changed lines", () => {
  for (const [a, b] of [["same", "same"], ["same\r\ntext\r\n", "same\ntext\n"]]) {
    assert.deepEqual(Chunk.build(doc(a), doc(b)), []);
  }
  for (const [a, b, expected] of [["", "first", /^Added line 1$/], ["last", "", /^Removed line 1$/],
    ["last", "last\n", /^Changed lines? /], ["last\nextra", "last", /^Changed|Removed/]] as const) {
    const disk = doc(a), draft = doc(b);
    const [change] = Chunk.build(disk, draft);
    assert.ok(change);
    assert.match(changeLocation(change, disk, draft).label, expected);
  }
});

test("review totals count precise highlighted rows only, never an approximate group or a virtual EOF row", () => {
  for (const [a, b, added, removed] of [
    ["old", "new", 1, 1], ["", "new\n", 1, 0], ["old\n", "", 0, 1],
    ["", "\n\n", 2, 0], ["a\r\nb\r\n", "a\nb\n", 0, 0],
  ] as const) {
    const disk = doc(a), draft = doc(b);
    assert.deepEqual(reviewLineTotals(Chunk.build(disk, draft), disk, draft), { added, removed });
  }
  const disk = doc("previous"), draft = doc("revised");
  const [c] = Chunk.build(disk, draft);
  const approximate = new Chunk(c.changes, c.fromA, c.toA, c.fromB, c.toB, false);
  assert.equal(reviewLineTotals([approximate], disk, draft), undefined);
});

test("context toggle requires an actual collapsible span, not just a large file", () => {
  const lines = Array.from({ length: 13 }, (_, i) => `row ${i}`);
  const disk = doc(lines.join("\n"));
  assert.equal(hasReviewContext([], doc("one row"), "a"), false);
  assert.equal(hasReviewContext([], disk, "a"), true);
  const changed = doc(lines.map((_, i) => `replacement ${i}`).join("\n"));
  assert.equal(hasReviewContext(Chunk.build(disk, changed), changed, "b"), false);
});

test("both comparison documents accept cursor movement but reject document edits", () => {
  for (const side of ["On disk code", "Your draft code"]) {
    const state = EditorState.create({ doc: "protected", extensions: readOnlyDiffExtensions(side) });
    assert.equal(state.readOnly, true);
    assert.equal(state.facet(EditorView.editable), false);
    assert.equal(state.update({ changes: { from: 0, to: 9, insert: "other" } }).state.doc.toString(), "protected");
    assert.equal(state.update({ selection: { anchor: 0, head: 4 } }).state.selection.main.to, 4);
  }
  const rendered = renderToStaticMarkup(<FileComparison id="comparison" regionRef={null} disk="a" draft="b" path="file.ts" onClose={() => {}} />);
  assert.match(rendered, /aria-label="File comparison"/);
  assert.doesNotMatch(rendered, /Accept change|Reject change|Revert|Save/);
});
