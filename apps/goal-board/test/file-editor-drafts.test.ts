import assert from "node:assert/strict";
import test from "node:test";
import { createFileEditorDrafts, fileDraftText, isDirtyFileDraft } from "../src/files/file-editor-drafts";

const source = (text: string, version = "v1") => ({ text, version, hasPrevious: false });

test("source drafts preserve CRLF, scope, and edits typed during a save", () => {
  const store = createFileEditorDrafts();
  store.start("hostA/projectA/goalA/root", "index.ts", source("file\r\n"));
  const scope = "hostA/projectA/goalA/root", path = "index.ts";
  assert.equal(isDirtyFileDraft(store.read(scope, path)), false);
  store.change(scope, path, "first\n");
  const submitted = store.read(scope, path)!;
  assert.equal(fileDraftText(submitted), "first\r\n");
  assert.equal(store.read("hostA/projectB/goalA/root", path), undefined);
  store.change(scope, path, "later\n");
  store.acceptSave(scope, path, submitted, source("first\r\n", "v2"));
  const current = store.read(scope, path)!;
  assert.equal(current.base, "first\r\n");
  assert.equal(current.version, "v2");
  assert.equal(fileDraftText(current), "later\r\n");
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


test("one file cannot start an extra save while another request is pending", () => {
  const store = createFileEditorDrafts();
  const finish = store.beginSave("scope", "a");
  assert.equal(store.isSaving("scope", "a"), true);
  assert.equal(store.beginSave("scope", "a"), undefined);
  assert.equal(store.isSaving("another scope", "a"), false);
  finish!();
  assert.equal(store.isSaving("scope", "a"), false);
});
