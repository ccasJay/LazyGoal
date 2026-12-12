import assert from "node:assert/strict";
import test from "node:test";
import { SearchQuery } from "@codemirror/search";
import { EditorState } from "@codemirror/state";
import { countFileSearchMatches, fileSearchCountLabel } from "../src/files/file-search-panel";

test("file search derives its count from CodeMirror case and word matching", t => {
  t.mock.method(performance, "now", () => 0);
  const state = EditorState.create({ doc: "Cat cat scatter Cat" });
  const query = new SearchQuery({ search: "Cat", caseSensitive: true, wholeWord: true });
  const count = countFileSearchMatches(query, state)!;
  assert.equal(count.ranges.length, 2);
  assert.equal(fileSearchCountLabel(count, { from: 0, to: 3 }), "1/2");
  assert.equal(fileSearchCountLabel(count, { from: 4, to: 7 }), "—/2");
});

test("file search does not assign a false ordinal to overlapping or zero-width selections", t => {
  t.mock.method(performance, "now", () => 0);
  const state = EditorState.create({ doc: "aaa" });
  const overlapping = countFileSearchMatches(new SearchQuery({ search: "aa" }), state)!;
  assert.equal(fileSearchCountLabel(overlapping, { from: 0, to: 2 }), "1/1");
  assert.equal(fileSearchCountLabel(overlapping, { from: 1, to: 3 }), "—/1");
  const zeroWidth = countFileSearchMatches(new SearchQuery({ search: "(?=a)", regexp: true }), state)!;
  assert.equal(zeroWidth.ranges.length, 3);
  assert.equal(fileSearchCountLabel(zeroWidth, { from: 0, to: 0 }), "—/3");
  assert.equal(countFileSearchMatches(new SearchQuery({ search: "[", regexp: true }), state), undefined);
});

test("file search caps large counts and returns no count for over-budget scans", t => {
  const now = t.mock.method(performance, "now", () => 0);
  const query = new SearchQuery({ search: "x" });
  const capped = countFileSearchMatches(query, EditorState.create({ doc: "x".repeat(1001) }))!;
  assert.equal(fileSearchCountLabel(capped, { from: 0, to: 1 }), "1/1000+");
  assert.equal(countFileSearchMatches(query, EditorState.create({ doc: "x".repeat(100_001) })), undefined);
  assert.equal(countFileSearchMatches(new SearchQuery({ search: "x", regexp: true }),
    EditorState.create({ doc: "x".repeat(4097) })), undefined);
  now.mock.mockImplementation(() => 13);
  const small = EditorState.create({ doc: "x" });
  assert.equal(countFileSearchMatches(query, small)?.ranges.length, 1);
  now.mock.mockImplementationOnce(() => 0);
  assert.equal(countFileSearchMatches(new SearchQuery({ search: "x", regexp: true }), small), undefined);
});
