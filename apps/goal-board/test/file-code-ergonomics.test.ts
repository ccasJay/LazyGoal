import assert from "node:assert/strict";
import test from "node:test";
import { insertBracket } from "@codemirror/autocomplete";
import { history } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { foldable, foldEffect, foldedRanges } from "@codemirror/language";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { fileCodeEditMode, fileCodeNavigation, fileCodeSnapshotFields } from "../src/files/file-code-ergonomics";

const configuration = (editable: boolean) => [fileCodeNavigation, history(), javascript({ typescript: true }), fileCodeEditMode(editable, () => {})];

test("completion-free writable input pairs brackets and quotes, while read-only input cannot touch the document", () => {
  const writable = EditorState.create({ extensions: configuration(true) });
  const open = insertBracket(writable, "(");
  assert.equal(open?.state.doc.toString(), "()");
  assert.equal(open?.state.selection.main.head, 1);
  const quote = insertBracket(open!.state, '"');
  assert.equal(quote?.state.doc.toString(), '("")');
  assert.equal(quote?.state.selection.main.head, 2);

  const readonly = EditorState.create({ doc: "history source", extensions: configuration(false) });
  assert.equal(readonly.readOnly, true);
  assert.equal(readonly.facet(EditorView.editable), false);
  assert.equal(readonly.facet(EditorView.inputHandler).length, 0);
  assert.equal(readonly.update({ changes: { from: 0, insert: "(" }, userEvent: "input.type" }).state.doc.toString(), "history source");
  assert.equal(readonly.facet(EditorState.allowMultipleSelections), true);
});

test("typing a closing brace reindents from the language syntax", () => {
  const text = "function work() {\n    work();\n    ";
  const before = EditorState.create({ doc: text, selection: { anchor: text.length }, extensions: configuration(true) });
  const after = before.update({
    changes: { from: text.length, insert: "}" }, selection: { anchor: text.length + 1 }, userEvent: "input.type",
  }).state;
  assert.equal(after.doc.line(3).text, "}");
  assert.equal(after.selection.main.head, after.doc.length);
});

test("editor snapshots round-trip independent cursors and folding", () => {
  const doc = "function work() {\n  work();\n}\nconst value = 1;\n";
  const extensions = configuration(true);
  const initial = EditorState.create({ doc, extensions });
  const range = foldable(initial, initial.doc.line(1).from, initial.doc.line(1).to);
  assert.ok(range);
  const selection = EditorSelection.create([EditorSelection.cursor(1), EditorSelection.cursor(doc.length - 2)], 1);
  const folded = initial.update({ selection, effects: foldEffect.of(range) }).state;
  const restored = EditorState.fromJSON(folded.toJSON(fileCodeSnapshotFields), { extensions }, fileCodeSnapshotFields);
  assert.deepEqual(restored.selection.toJSON(), selection.toJSON());
  const ranges: Array<{ from: number; to: number }> = [];
  foldedRanges(restored).between(0, restored.doc.length, (from, to) => { ranges.push({ from, to }); });
  assert.deepEqual(ranges, [range]);
});
