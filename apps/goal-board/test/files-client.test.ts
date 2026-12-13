import assert from "node:assert/strict";
import test from "node:test";
import { browserApi, BrowserApiError } from "../src/api";
import { clearConnection, selectWorkspace, setConnection } from "../src/api-connection";
import { fileError } from "../src/files/file-errors";
import { readCurrentFile } from "../src/files/current-file";

test("文件读取始终选择显式项目、GET 与无缓存，保持空文本和合法路径编码", async () => {
  const original = globalThis.fetch;
  setConnection({ hostEpoch: "test-files", baseUrl: "http://127.0.0.1:1234", token: "synthetic-test-token" });
  selectWorkspace("other");
  const paths: URL[] = [];
  globalThis.fetch = async (url, init) => {
    const u = new URL(String(url)); paths.push(u);
    assert.equal(init?.method ?? "GET", "GET");
    assert.equal(init?.cache, "no-store");
    assert.equal(init?.body, undefined);
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer synthetic-test-token");
    assert.match(u.pathname, /^\/api\/projects\/chosen\/api\/goals\/g-1\/files\//);
    switch (u.pathname.split("/").at(-1)) {
      case "directory": return Response.json({ path: "sub", entries: [], nextCursor: "same-scope" });
      case "text": return Response.json({ path: "sub/a #1.ts", text: "" });
      case "function": return Response.json({ path: "sub/a #1.ts", text: "export function f() {}", line: 1 });
    }
    throw Error("unexpected endpoint");
  };
  try {
    assert.equal((await browserApi.goalDirectory("chosen","g-1","sub","p+=1")).nextCursor, "same-scope");
    assert.equal((await browserApi.goalFileText("chosen","g-1","sub/a #1.ts")).text, "");
    assert.equal((await browserApi.goalFunctionSource("chosen","g-1","sub/a #1.ts","server /+")).line, 1);
    assert.deepEqual(paths.map(u => Object.fromEntries(u.searchParams)), [
      { path: "sub", cursor: "p+=1" }, { path: "sub/a #1.ts" }, { path: "sub/a #1.ts", anchor: "server /+" },
    ]);
  } finally { globalThis.fetch = original; clearConnection(); }
});

test("目录不可用、未登记、内容越界及过期函数各有明确恢复说明", () => {
  const codes = ["goal_root_missing","goal_root_unmounted","goal_root_unassigned","file_access_denied","directory_cursor_stale",
    "function_unavailable","function_source_changed","file_too_large","file_not_text","file_not_regular","file_not_found"];
  const messages = codes.map(code => fileError(new BrowserApiError(code,403,false)));
  assert.equal(new Set(messages).size, codes.length);
  assert.match(messages[4]!, /first page/);
  assert.match(messages[6]!, /Refresh the architecture graph/);
});

test("当前文件被拒绝编辑后只使用同项目、同路径独立获准的磁盘文本，不误报保留了草稿", async t => {
  const scope = { projectId: "project", goalId: "goal", hostEpoch: "host" };
  const calls: string[] = [];
  let denied = false;
  t.mock.method(browserApi, "goalFileEditor", async (projectId: string, goalId: string, path: string) => {
    calls.push([projectId, goalId, path, "editor"].join("/"));
    throw new BrowserApiError("file_metadata_unsupported", 415, false);
  });
  t.mock.method(browserApi, "goalFileText", async (projectId: string, goalId: string, path: string) => {
    calls.push([projectId, goalId, path, "text"].join("/"));
    if (denied) throw new BrowserApiError("file_access_denied", 403, false);
    return { text: "disk", path };
  });
  for (const name of ["question-report.md", "package.json"]) {
    const disk = await readCurrentFile(scope, name);
    assert.equal(disk.text, "disk");
    assert.equal(disk.writable, undefined);
    assert.match(disk.readOnlyReason!, /metadata/);
    assert.doesNotMatch(disk.readOnlyReason!, /draft/i);
    assert.deepEqual(calls.splice(0), [`project/goal/${name}/editor`, `project/goal/${name}/text`]);
  }
  denied = true;
  await assert.rejects(readCurrentFile(scope, "question-report.md"), { code: "file_access_denied" });
});

test("获准编辑只读一次，错位响应或取消不能改为另一次只读预览", async t => {
  const scope = { projectId: "project", goalId: "goal", hostEpoch: "host" };
  const source = { text: "file", path: "a", version: "signed", hasPrevious: false };
  const ctl = new AbortController();
  t.mock.method(browserApi, "goalFileEditor", async () => {
    ctl.signal.throwIfAborted();
    return source;
  });
  const preview = t.mock.method(browserApi, "goalFileText");
  const file = await readCurrentFile(scope, "a");
  assert.equal(file.writable?.version, source.version);
  assert.equal(file.text, source.text);
  await assert.rejects(readCurrentFile(scope, "b"));
  ctl.abort();
  await assert.rejects(readCurrentFile(scope, "a", ctl.signal));
  assert.equal(preview.mock.callCount(), 0);
});
