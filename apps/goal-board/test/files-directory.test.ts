import assert from "node:assert/strict";
import test from "node:test";
import { receiveDirectory } from "../src/files/directory-state";

test("跨页只追加当前目录同一游标的新路径", () => {
  const file = (name: string) => ({ kind: "file" as const, name, path: "a/"+name });
  const initial = receiveDirectory("a", undefined, undefined, { path: "a", entries: [file("1")], nextCursor: "next" });
  assert.deepEqual(receiveDirectory("a", initial, "next", { path: "a", entries: [file("2")] }).entries.map(x=>x.name), ["1","2"]);
  assert.throws(() => receiveDirectory("a", initial, "old", { path: "a", entries: [] }));
  assert.throws(() => receiveDirectory("a", initial, "next", { path: "b", entries: [] }));
  assert.throws(() => receiveDirectory("a", initial, "next", { path: "a", entries: [file("1")] }));
  assert.deepEqual(receiveDirectory("a", initial, undefined, { path: "a", entries: [] }).entries, []);
});
