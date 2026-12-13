import assert from "node:assert/strict";
import test from "node:test";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { history, historyField, undoDepth } from "@codemirror/commands";
import { createFileEditorDrafts, fileDraftText, isDirtyFileDraft } from "../src/files/file-editor-drafts";

const source = (text: string, version = "v1") => ({ text, version, hasPrevious: false });

test("only the first real edit creates a draft against the already verified live revision", () => {
  const store = createFileEditorDrafts();
  const base = source("line\r\n");
  store.change("scope", "a", "line\n", base);
  assert.equal(store.read("scope", "a"), undefined);
  store.change("scope", "a", "direct input\n", base);
  const first = store.read("scope", "a")!;
  assert.equal(first.base, base.text);
  assert.equal(first.version, "v1");
  assert.equal(fileDraftText(first), "direct input\r\n");
  store.change("scope", "a", "line\n", source("other", "v2"));
  assert.equal(store.read("scope", "a")?.version, "v1");
  assert.equal(store.hasUnsavedChanges(), false);
  assert.equal(store.beginSave("scope", "a"), undefined);
});

test("source drafts preserve CRLF, scope, and edits typed during a save", () => {
  const store = createFileEditorDrafts();
  store.start("hostA/projectA/goalA/root", "index.ts", source("file\r\n"));
  const scope = "hostA/projectA/goalA/root", path = "index.ts";
  assert.equal(isDirtyFileDraft(store.read(scope, path)), false);
  store.change(scope, path, "first\n");
  const submitted = store.beginSave(scope, path)!;
  assert.equal(fileDraftText(submitted), "first\r\n");
  assert.equal(store.read(scope, path)?.save?.kind, "saving");
  assert.equal(store.read("hostA/projectB/goalA/root", path), undefined);
  store.change(scope, path, "later\n");
  store.acceptSave(scope, path, submitted, source("first\r\n", "v2"));
  const current = store.read(scope, path)!;
  assert.equal(current.base, "first\r\n");
  assert.equal(current.version, "v2");
  assert.equal(fileDraftText(current), "later\r\n");
  assert.equal(current.save?.kind, "saved");
  assert.equal(store.hasUnsavedChanges(), true);
  store.discard(scope, path);
  assert.equal(store.hasUnsavedChanges(), false);
});

test("previous version is loaded as a new dirty draft against current disk, without touching a dirty draft", () => {
  const store = createFileEditorDrafts();
  store.start("scope", "a", source("current\n"));
  const existing = store.read("scope", "a")!;
  assert.equal(store.loadPrevious("scope", "a", existing, "previous\r\n"), true);
  const restored = store.read("scope", "a")!;
  assert.equal(restored.base, "current\n");
  assert.equal(fileDraftText(restored), "previous\r\n");
  assert.equal(restored.version, "v1");
  assert.equal(store.loadPrevious("scope", "a", restored, "don't replace"), false);
});


test("pending Save prevents another request or discard; failure keeps the draft until a matching disk check", () => {
  const store = createFileEditorDrafts();
  store.start("scope", "a", source("original"));
  store.change("scope", "a", "draft");
  const submitted = store.beginSave("scope", "a")!;
  assert.equal(store.isSaving("scope", "a"), true);
  assert.equal(store.beginSave("scope", "a"), undefined);
  assert.equal(store.isSaving("another scope", "a"), false);
  store.change("scope", "a", "original");
  assert.equal(isDirtyFileDraft(store.read("scope", "a")), false);
  assert.equal(store.hasUnsavedChanges(), true);
  store.change("scope", "a", "draft");
  store.discard("scope", "a");
  assert.equal(store.read("scope", "a")?.text, "draft");
  store.failSave("scope", "a", submitted, "Check the disk file.");
  assert.equal(store.isSaving("scope", "a"), false);
  assert.equal(store.read("scope", "a")?.save?.kind, "failed");
  store.confirmDisk("scope", "a", "v2", submitted.generation);
  store.confirmDisk("scope", "a", "v1", submitted.generation + 1);
  assert.equal(store.beginSave("scope", "a"), undefined);
  store.confirmDisk("scope", "a", "v1", submitted.generation);
  assert.equal(store.beginSave("scope", "a")?.text, "draft");
});

test("CodeMirror history and selection are scoped to the exact live draft and reset on deliberate reload", () => {
  const store = createFileEditorDrafts();
  const locator = "hostA/projectA/goalA/root", path = "same.txt";
  store.start(locator, path, source("base"));
  const draft = store.read(locator, path)!;
  const fields = { history: historyField };
  const initial = EditorState.create({ doc: "base", extensions: [history()] });
  const entered = initial.update({ changes: { from: 4, insert: " edit" }, selection: { anchor: 6 }, userEvent: "input" }).state;
  const view = { state: entered.toJSON(fields), scroll: EditorView.scrollIntoView(6) };
  store.change(locator, path, entered.doc.toString());
  store.rememberView(locator, path, draft.generation, entered.doc.toString(), view);
  assert.equal(store.readView("hostA/projectB/goalA/root", path, draft.generation), undefined);
  assert.equal(store.readView(locator, "other.txt", draft.generation), undefined);
  const persistedState = store.readView(locator, path, draft.generation)?.state;
  const reopened = EditorState.fromJSON(persistedState, { extensions: [history()] }, fields);
  assert.equal(reopened.selection.main.anchor, 6);
  assert.equal(undoDepth(reopened), 1);
  store.discard(locator, path);
  store.start(locator, path, source("base edit"));
  const replacement = store.read(locator, path)!;
  assert.notEqual(replacement.generation, draft.generation);
  store.rememberView(locator, path, draft.generation, "base edit", view);
  assert.equal(store.readView(locator, path, replacement.generation), undefined);
  store.rememberView(locator, path, replacement.generation, "base edit", view);
  assert.equal(store.loadPrevious(locator, path, replacement, "previous"), true);
  assert.equal(store.readView(locator, path, replacement.generation), undefined);
});

test("disk refresh rebases a saved buffer but never overwrites dirty or in-flight edits", () => {
  const store = createFileEditorDrafts();
  const scope = "scope";
  const path = "code.ts";
  const first = { text: "prior", version: "v1", hasPrevious: false };
  store.change(scope, path, "mine", first);
  const submitted = store.beginSave(scope, path)!;
  store.adoptCleanDisk(scope, path, { text: "external", version: "v2", hasPrevious: false });
  assert.equal(store.read(scope, path)?.save?.kind, "saving");
  assert.equal(fileDraftText(store.read(scope, path)!), "mine");
  store.acceptSave(scope, path, submitted, { ...first, text: "mine", version: "v2" });
  assert.equal(isDirtyFileDraft(store.read(scope, path)), false);
  store.adoptCleanDisk(scope, path, { text: "external", version: "v3", hasPrevious: true });
  assert.equal(fileDraftText(store.read(scope, path)!), "external");
  assert.equal(store.read(scope, path)?.version, "v3");
  store.change(scope, path, "draft");
  store.adoptCleanDisk(scope, path, undefined);
  assert.equal(fileDraftText(store.read(scope, path)!), "draft");
  store.change(scope, path, "external");
  store.adoptCleanDisk(scope, path, undefined);
  assert.equal(store.read(scope, path), undefined);
});
