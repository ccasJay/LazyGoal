import assert from "node:assert/strict";
import test from "node:test";
import { insertBracket } from "@codemirror/autocomplete";
import { history } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { foldable, foldEffect, foldedRanges } from "@codemirror/language";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { highlightTree } from "@lezer/highlight";
import { fileCodeEditMode, fileCodeNavigation, fileCodeSnapshotFields } from "../src/files/file-code-ergonomics";
import { languageFor, syntaxColors } from "../src/files/file-code-language";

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

test("Go、HTML、CSS、YAML 以相应语言解析和着色，未知类型保持纯文本", async () => {
  const samples = [
    ["hello.GO", "package main", "package"],
    ["index.htm", '<p title="hello">README</p>', "title"],
    ["styles.css", ".main { color: green; }", "color"],
    ["tests.yaml", 'enabled: true\nname: "local"', "enabled"],
    ["tests.yml", 'enabled: true\nname: "local"', "enabled"],
  ];
  for (const [path, doc, token] of samples) {
    const support = await languageFor(path);
    assert.ok(!Array.isArray(support), path);
    const tree = support.language.parser.parse(doc);
    const colored: string[] = [];
    highlightTree(tree, syntaxColors, (from, to) => colored.push(doc.slice(from, to)));
    assert.ok(colored.includes(token), `${path}: ${token} 未着色`);
  }
  for (const path of ["sample.txt", "docs.go/readme", ".html"]) assert.deepEqual(await languageFor(path), []);
});

test("Markdown 源码识别 GFM 表格，标题、链接与围栏内容都有可区分的样式", async () => {
  const doc = "# Release guide\n\nRead the [guide](https://example.invalid).\n\n```sh\nhello editor\n```\n\n| Build | Status |\n| --- | --- |\n| tests | passed |";
  const support = await languageFor("GUIDE.MARKDOWN");
  assert.ok(!Array.isArray(support));
  const tree = support.language.parser.parse(doc);
  assert.ok(tree.topNode.getChild("Table")?.getChild("TableHeader"));
  const parts = new Map<string, string>();
  highlightTree(tree, syntaxColors, (from, to, style) => parts.set(doc.slice(from, to), style));
  const styles = ["Release guide", "guide", "hello editor", "Build"].map(text =>
    [...parts].find(([part]) => part.trim() === text)?.[1]);
  assert.ok(styles.every(Boolean));
  const [heading, link, code, tableHeading] = styles;
  assert.notEqual(heading, link);
  assert.notEqual(code, heading);
  assert.equal(tableHeading, heading);
});
