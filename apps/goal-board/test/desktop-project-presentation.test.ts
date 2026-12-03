import assert from "node:assert/strict";
import { test } from "node:test";

import type { BrowserGoalListItem } from "../../../packages/web-contracts/src/index";
import type { DesktopRegisteredProject } from "../src/desktop-projects";
import {
  isFolderSetupFailure,
  mainFolderOf,
  selectFolderRowState,
  selectGoalRowState,
  selectGoalScopeBlock,
  selectProjectRowState,
} from "../src/desktop-project-presentation";
import { DesktopProjectError } from "../src/desktop-projects";

function project(overrides: Partial<DesktopRegisteredProject> = {}): DesktopRegisteredProject {
  return {
    projectId: "project-1",
    name: "Desktop Suite",
    mainFolderId: "folder-1",
    folders: [
      { folderId: "folder-1", path: "/workspace/alpha", branch: "feat/desktop", missing: false },
      { folderId: "folder-2", path: "/workspace/beta", branch: null, missing: false },
    ],
    state: "opened",
    ...overrides,
  };
}

function goal(workspace?: BrowserGoalListItem["execution"], overrides: Partial<BrowserGoalListItem> = {}): BrowserGoalListItem {
  return {
    goalId: "goal-1",
    runId: "run-1",
    intent: "Improve project recovery",
    workflowPhase: "executing",
    runStatus: "running",
    ...(workspace === undefined ? {} : { execution: workspace }),
    updatedAt: "2026-12-03T10:00:00.000Z",
    archived: false,
    ...overrides,
  };
}

test("项目行使用登记名称并标记当前项目", () => {
  assert.deepEqual(selectProjectRowState(project(), "project-1"), {
    name: "Desktop Suite",
    current: true,
  });
  assert.deepEqual(selectProjectRowState(project(), "project-2"), {
    name: "Desktop Suite",
    current: false,
  });
});

test("项目行只在不可用时携带原因", () => {
  const unavailable = selectProjectRowState(
    project({ state: "unavailable", error: "project_main_folder_required" }),
    null,
  );
  assert.match(unavailable.notice ?? "", /Set a main folder before opening this project/);
  assert.deepEqual(selectProjectRowState(project({ state: "closed" }), null), {
    name: "Desktop Suite",
    current: false,
  });
});

test("主目录显示 Main 标签且不提供 Set as main", () => {
  const folder = project().folders[0]!;
  assert.deepEqual(selectFolderRowState(folder, "folder-1"), {
    label: "alpha",
    main: true,
    showMainTag: true,
    showSetAsMain: false,
    missing: false,
  });
});

test("非主目录提供 Set as main 且不显示 Main 标签", () => {
  const folder = project().folders[1]!;
  assert.deepEqual(selectFolderRowState(folder, "folder-1"), {
    label: "beta",
    main: false,
    showMainTag: false,
    showSetAsMain: true,
    missing: false,
  });
});

test("没有主目录时每个目录都提供 Set as main", () => {
  const rows = project({ mainFolderId: null }).folders.map(folder => selectFolderRowState(folder, null));
  assert.deepEqual(rows.map(row => row.showSetAsMain), [true, true]);
  assert.deepEqual(rows.map(row => row.showMainTag), [false, false]);
});

test("mainFolderOf 只解析本项目仍存在的目录", () => {
  assert.equal(mainFolderOf(project())?.folderId, "folder-1");
  assert.equal(mainFolderOf(project({ mainFolderId: null })), null);
  assert.equal(mainFolderOf(project({ mainFolderId: "folder-9" })), null);
});

test("本地执行的 Goal 行以原目录末段表达位置", () => {
  const row = selectGoalRowState(
    goal({ state: "inactive", committedThroughSequence: 3, workspace: { mode: "shared", root: "/workspace/alpha", projectRoot: "/workspace/alpha" } }),
    project(),
  );
  assert.deepEqual(row, { title: "Improve project recovery", locationLabel: "alpha", locationPath: "/workspace/alpha" });
});

test("worktree 执行的 Goal 行标记 Worktree 且保留绝对路径", () => {
  const row = selectGoalRowState(
    goal({ state: "inactive", committedThroughSequence: 3, workspace: { mode: "worktree", root: "/workspace/.worktrees/goal-1", projectRoot: "/workspace/alpha" } }),
    project(),
  );
  assert.deepEqual(row, {
    title: "Improve project recovery",
    locationLabel: "Worktree",
    locationPath: "/workspace/.worktrees/goal-1",
  });
});

test("原目录已从项目移除时 Goal 行给出可读提示", () => {
  const row = selectGoalRowState(
    goal({ state: "inactive", committedThroughSequence: 3, workspace: { mode: "shared", root: "/workspace/gamma", projectRoot: "/workspace/gamma" } }),
    project(),
  );
  assert.equal(row.locationLabel, "gamma");
  assert.equal(row.locationNotice, "Folder removed from this project");
});

test("目录已从磁盘删除时 Goal 行提示缺失", () => {
  const detached = project({
    folders: [{ folderId: "folder-1", path: "/workspace/alpha", branch: null, missing: true }],
  });
  const row = selectGoalRowState(
    goal({ state: "inactive", committedThroughSequence: 3, workspace: { mode: "shared", root: "/workspace/alpha", projectRoot: "/workspace/alpha" } }),
    detached,
  );
  assert.equal(row.locationNotice, "Folder missing on disk");
});

test("没有执行位置的 Goal 行说明尚未确定位置", () => {
  assert.deepEqual(selectGoalRowState(goal(), project()), {
    title: "Improve project recovery",
    locationLabel: "No execution folder",
  });
});

test("Goal 标题缺失时回退到意图首行", () => {
  const row = selectGoalRowState(goal(undefined, { intent: "First line\nsecond line" }), project());
  assert.equal(row.title, "First line");
});

test("已挂载的执行目录不阻止继续", () => {
  assert.equal(
    selectGoalScopeBlock({
      project: project(),
      workspace: { mode: "shared", root: "/workspace/alpha", projectRoot: "/workspace/alpha" },
    }),
    undefined,
  );
});

test("已移除的原目录阻止继续并给出原位置", () => {
  assert.deepEqual(
    selectGoalScopeBlock({
      project: project(),
      workspace: { mode: "worktree", root: "/workspace/.worktrees/goal-1", projectRoot: "/workspace/gamma" },
    }),
    {
      reason: "folder-removed",
      message: "Reattach the original folder to continue this Goal.",
      path: "/workspace/gamma",
    },
  );
});

test("缺失的目录阻止继续并指出该目录", () => {
  const detached = project({
    folders: [{ folderId: "folder-1", path: "/workspace/alpha", branch: null, missing: true }],
  });
  assert.deepEqual(
    selectGoalScopeBlock({
      project: detached,
      workspace: { mode: "shared", root: "/workspace/alpha", projectRoot: "/workspace/alpha" },
    }),
    {
      reason: "execution-directory-missing",
      message: "The execution directory is missing.",
      path: "/workspace/alpha",
    },
  );
});

test("没有主目录时新建 Goal 被拒绝且没有路径可指", () => {
  assert.deepEqual(selectGoalScopeBlock({ project: project({ mainFolderId: null }) }), {
    reason: "main-folder-required",
    message: "Set a main folder to start this Goal.",
  });
});

test("主目录缺失时新建 Goal 指出该目录", () => {
  const detached = project({
    folders: [{ folderId: "folder-1", path: "/workspace/alpha", branch: null, missing: true }],
  });
  assert.deepEqual(selectGoalScopeBlock({ project: detached }), {
    reason: "execution-directory-missing",
    message: "The execution directory is missing.",
    path: "/workspace/alpha",
  });
});

test("主目录存在时新建 Goal 可以开始", () => {
  assert.equal(selectGoalScopeBlock({ project: project() }), undefined);
});

test("只有目录配置类失败在打开后被项目概览接管", () => {
  assert.equal(isFolderSetupFailure(new DesktopProjectError("project_main_folder_required")), true);
  assert.equal(isFolderSetupFailure(new DesktopProjectError("directory_missing")), true);
  assert.equal(isFolderSetupFailure(new DesktopProjectError("project_locked")), false);
  assert.equal(isFolderSetupFailure(new Error("network")), false);
});
