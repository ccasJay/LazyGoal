import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Chunk } from "@codemirror/merge";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { FileComparison } from "../src/files/FileComparison";
import { changeLocation, readOnlyDiffExtensions } from "../src/files/ReadOnlyFileDiff";

const doc = (text: string) => EditorState.create({ doc: text }).doc;

test("a long comparison locates each changed block, including pure additions and removals", () => {
  const lines = Array.from({ length: 250 }, (_, i) => `unchanged row ${i + 1}`);
  const edited = [...lines];
  edited[119] = "replacement for line 120";
  edited.splice(199, 2);
  edited.splice(24, 0, "draft-only row");
  const disk = doc(lines.join("\n")), draft = doc(edited.join("\n"));
  const changes = Chunk.build(disk, draft);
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
