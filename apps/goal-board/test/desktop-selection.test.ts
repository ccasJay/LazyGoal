import assert from "node:assert/strict";
import { test } from "node:test";

import {
  discardProjectIntent,
  startProjectFromFolder,
  requestProjectIntent,
  requestSidebarFocus,
  takeProjectIntent,
  takeSidebarFocus,
} from "../src/desktop-selection";
import { clearConnection, readConnectionState, setConnection } from "../src/api-connection";
import { describeProjectState, pathDisplayName } from "../src/desktop-project-presentation";
import type { DesktopRegisteredProject } from "../src/desktop-projects";

test("takeProjectIntent 只把意图交给记录时的项目并消费一次", () => {
  assert.equal(takeProjectIntent("project-1"), null);

  requestProjectIntent("project-1", { kind: "draft" });
  assert.deepEqual(takeProjectIntent("project-1"), { kind: "draft" });
  assert.equal(takeProjectIntent("project-1"), null);
});

test("takeProjectIntent 只有目标项目匹配时才消费意图", () => {
  requestProjectIntent("project-1", { kind: "goal", goalId: "goal-1" });

  assert.equal(takeProjectIntent("project-2"), null);
  assert.deepEqual(takeProjectIntent("project-1"), { kind: "goal", goalId: "goal-1" });
  assert.equal(takeProjectIntent("project-1"), null);
});

test("discardProjectIntent 在界面切到其他项目时丢弃遗留意图", () => {
  requestProjectIntent("project-1", { kind: "draft" });
  discardProjectIntent("project-1");
  assert.deepEqual(takeProjectIntent("project-1"), { kind: "draft" });

  requestProjectIntent("project-1", { kind: "draft" });
  discardProjectIntent("project-2");
  assert.equal(takeProjectIntent("project-1"), null);
});

test("describeProjectState 只报告阻塞打开的原因", () => {
  const base: DesktopRegisteredProject = {
    projectId: "project-1",
    name: "Desktop Suite",
    mainFolderId: null,
    folders: [],
    state: "closed",
  };
  assert.equal(describeProjectState(base), undefined);
  assert.equal(describeProjectState({ ...base, state: "opened" }), undefined);
  assert.match(
    describeProjectState({ ...base, state: "unavailable", error: "directory_missing" }) ?? "",
    /main folder of this project is missing/,
  );
  assert.match(
    describeProjectState({
      ...base,
      state: "failed",
      error: "project_goal_unreadable",
      diagnosis: { goalId: "goal-1", category: "invalid_snapshot" },
    }) ?? "",
    /goal-1.*invalid_snapshot/,
  );
});

test("pathDisplayName 使用路径末段作为展示名称", () => {
  assert.equal(pathDisplayName("/workspace/alpha"), "alpha");
  assert.equal(pathDisplayName("/"), "/");
});

test("侧栏焦点请求只消费一次", () => {
  assert.equal(takeSidebarFocus(), null);

  requestSidebarFocus("project-1/project");
  assert.equal(takeSidebarFocus(), "project-1/project");
  assert.equal(takeSidebarFocus(), null);
});

test("新的焦点请求替换尚未消费的目标行", () => {
  requestSidebarFocus("project-1/project");
  requestSidebarFocus("project-2/new");
  assert.equal(takeSidebarFocus(), "project-2/new");
});

test("目录选择取消或宿主切换不登记、相同已打开项目不重复创建或发送", async () => {
  const connection = { baseUrl: "http://127.0.0.1:1", token: "unit-fixture", hostEpoch: "one" };
  const previous = globalThis.fetch;
  const writes: string[] = [];
  globalThis.fetch = async url => { writes.push(String(url)); throw new Error("Unexpected write"); };
  const project: DesktopRegisteredProject = { projectId: "existing", name: "Work", mainFolderId: "f",
    state: "opened", folders: [{ folderId: "f", path: "/work", branch: null, missing: false }] };
  try {
    setConnection(connection);
    await startProjectFromFolder([], async () => null);
    await startProjectFromFolder([], async () => { setConnection({ ...connection, hostEpoch: "two" }); return "/work"; });
    assert.equal(readConnectionState().selectedWorkspaceId, null);
    await assert.rejects(startProjectFromFolder([project, { ...project, projectId: "other" }], async () => "/work"), /project_folder_ambiguous/);
    await startProjectFromFolder([project], async () => "/work");
    assert.equal(readConnectionState().selectedWorkspaceId, "existing");
    assert.deepEqual(takeProjectIntent("existing"), { kind: "draft" });
    assert.deepEqual(writes, []);
  } finally { clearConnection(); globalThis.fetch = previous; }
});
