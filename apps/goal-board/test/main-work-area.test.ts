import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_MAIN, activateMainTab, closeMainTab, createMainTabsMemory, mainTabTitle, openMainDocument, openMainFiles, openMainTool, pinMainTab } from "../src/main-work-area";
import type { RecordedCode } from "../src/files/files-state";

const record: RecordedCode = {
  path: "src/main.ts", text: "historical sample", startLine: 1, endLine: 1, continuation: false, eof: true,
  truncated: false, goalId: "a", runId: "history-run", actionId: "read", eventId: "event", sequence: 12, watermark: 12,
};
const current = { kind: "current", path: "src/main.ts", line: 2 } as const;
const source = { kind: "function", path: "src/main.ts", anchor: "sample-anchor", title: "sample" } as const;

test("Main 启动器重复点击只复用，历史、磁盘和签名源码不互相覆盖", () => {
  let state = openMainDocument(EMPTY_MAIN, current);
  const original = state.active;
  state = openMainTool(state, "architecture");
  assert.equal(openMainTool(state, "architecture"), state);
  state = openMainDocument(state, source);
  assert.equal(state.tabs.length, 3);
  assert.equal(openMainDocument(state, source).tabs.length, 3);
  state = openMainDocument(state, { kind: "record", record });
  assert.equal(state.tabs.length, 4);
  assert.equal(mainTabTitle(state.tabs[3]!).label, "Run record: main.ts");
  state = openMainTool(state, "trajectory");
  state = activateMainTab(state, original!);
  assert.equal(state.tabs[0]?.kind, "document");
  assert.deepEqual(state.tabs[0]?.kind === "document" && state.tabs[0].target, current);
});

test("仅未固定的普通树预览可以替换；关闭当前选右邻，关闭最后一项仍是原 Goal", () => {
  let state = openMainFiles(EMPTY_MAIN);
  assert.equal(state.active, "files");
  state = openMainDocument(state, current, true);
  assert.equal(state.tabs.length, 1);
  state = pinMainTab(state, state.active!);
  state = openMainDocument(state, { kind: "current", path: "src/a.ts" }, true);
  state = openMainDocument(state, { kind: "current", path: "src/b.ts" }, true);
  assert.deepEqual(state.tabs.map(tab => mainTabTitle(tab).title), ["main.ts", "b.ts"]);
  state = openMainTool(state, "architecture");
  state = activateMainTab(state, state.tabs[1]!.id);
  state = closeMainTab(state, state.active!);
  assert.equal(state.active, "architecture");
  state = closeMainTab(state, "architecture");
  assert.equal(state.active, state.tabs[0]!.id);
  state = closeMainTab(state, state.active!);
  assert.equal(state.active, null);
  assert.equal(state.tabs.length, 0);
});

test("跨项目只记安全相对文档位置，不把历史正文、签名或授权写进记忆", () => {
  const memory = createMainTabsMemory();
  const red = "host/project-a/goal/root-a", blue = "host/project-b/goal/root-b";
  let state = openMainDocument(EMPTY_MAIN, { ...current, record });
  state = openMainTool(state, "architecture");
  state = openMainDocument(state, { kind: "record", record });
  state = openMainDocument(state, source);
  memory.remember(red, state);
  const restored = memory.read(red)!;
  assert.deepEqual(restored.tabs.map(tab => mainTabTitle(tab).title), ["main.ts", "Architecture"]);
  assert.deepEqual(restored.tabs[0]?.kind === "document" && restored.tabs[0].target, current);
  assert.equal(restored.active, "architecture");
  assert.equal(memory.read(blue), undefined);
  assert.equal(memory.read("new-host/project-a/goal/root-a"), undefined);
  assert.doesNotMatch(JSON.stringify(restored), /historical sample|sample-anchor/);
  memory.remember(blue, openMainDocument(EMPTY_MAIN, { kind: "current", path: "../secret" }));
  assert.equal(memory.read(blue), undefined);
});
