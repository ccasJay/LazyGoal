import assert from "node:assert/strict";
import { test } from "node:test";

import { registerAndSelectFolder } from "../src/desktop-selection";
import { clearConnection, readConnectionState, setConnection } from "../src/api-connection";
import { describeProjectState, pathDisplayName } from "../src/desktop-project-presentation";
import type { DesktopRegisteredProject } from "../src/desktop-projects";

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

test("目录选择取消或宿主切换不登记、相同已打开项目不重复创建或发送", async () => {
  const connection = { baseUrl: "http://127.0.0.1:1", token: "unit-fixture", hostEpoch: "one" };
  const previous = globalThis.fetch;
  const writes: string[] = [];
  globalThis.fetch = async url => { writes.push(String(url)); throw new Error("Unexpected write"); };
  const project: DesktopRegisteredProject = { projectId: "existing", name: "Work", mainFolderId: "f",
    state: "closed", folders: [{ folderId: "f", path: "/work", branch: null, missing: false }] };
  try {
    setConnection(connection);
    await registerAndSelectFolder([], async () => null);
    await registerAndSelectFolder([], async () => { setConnection({ ...connection, hostEpoch: "two" }); return "/work"; });
    assert.equal(readConnectionState().selectedWorkspaceId, null);
    await assert.rejects(registerAndSelectFolder([project, { ...project, projectId: "other" }], async () => "/work"), /project_folder_ambiguous/);
    await registerAndSelectFolder([project], async () => "/work");
    assert.equal(readConnectionState().selectedWorkspaceId, "existing");
    assert.deepEqual(writes, []);
  } finally { clearConnection(); globalThis.fetch = previous; }
});
