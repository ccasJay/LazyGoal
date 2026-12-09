import assert from "node:assert/strict";
import { test } from "node:test";

import {
  decodeWorkspacePreferences,
  encodeWorkspacePreferences,
  restoreNotice,
  planWorkspaceRestore,
  selectWorkspaceRestoreState,
  workspacePreferenceCookieName,
  workspacePreferenceKey,
  type WorkspaceLayout,
} from "../src/workspace-preferences";

const layout: WorkspaceLayout = {
  sidebarCollapsed: false,
  activityWidth: "wide",
  selectedGoalId: "goal-1",
  view: "Activity",
};

test("同一工作区得到稳定键，不同工作区互不覆盖", () => {
  assert.equal(workspacePreferenceKey("/repo/one"), workspacePreferenceKey("/repo/one"));
  assert.notEqual(workspacePreferenceKey("/repo/one"), workspacePreferenceKey("/repo/two"));
});

test("cookie 名称不包含本机绝对路径", () => {
  const name = workspacePreferenceCookieName("/Users/example/private/repo");
  assert.doesNotMatch(name, /Users|private|repo/);
  assert.match(name, /^lazygoal_workspace_[a-z0-9]+$/);
});

test("编码后可以完整解码", () => {
  const decoded = decodeWorkspacePreferences(encodeWorkspacePreferences(layout));
  assert.deepEqual(decoded, { kind: "valid", value: layout });
});

test("缺失、不可解析与字段不合法分别报告", () => {
  assert.deepEqual(decodeWorkspacePreferences(undefined), { kind: "absent" });
  assert.equal(decodeWorkspacePreferences("").kind, "absent");
  assert.deepEqual(decodeWorkspacePreferences("%7Bbroken"), { kind: "invalid", reason: "unreadable" });
  const missing = encodeURIComponent(JSON.stringify({ sidebarCollapsed: false }));
  assert.equal(decodeWorkspacePreferences(missing).kind, "invalid");
  const wrongView = encodeURIComponent(JSON.stringify({ ...layout, view: "Settings" }));
  assert.deepEqual(decodeWorkspacePreferences(wrongView), { kind: "invalid", reason: "view" });
  const wrongWidth = encodeURIComponent(JSON.stringify({ ...layout, activityWidth: "full" }));
  assert.deepEqual(decodeWorkspacePreferences(wrongWidth), { kind: "invalid", reason: "activity-width" });
});

test("旧 Board 会话偏好归一为同一 Goal 的 Activity", () => {
  const legacy = encodeURIComponent(JSON.stringify({ ...layout, view: "Board" }));
  assert.deepEqual(decodeWorkspacePreferences(legacy), {
    kind: "valid",
    value: { ...layout, view: "Activity" },
  });
});

test("身份未就绪时不应用已保存位置", () => {
  assert.deepEqual(
    selectWorkspaceRestoreState({ identity: "pending", decode: { kind: "valid", value: layout }, goalAvailable: true }),
    { kind: "awaiting-identity" },
  );
  assert.deepEqual(
    selectWorkspaceRestoreState({ identity: "unavailable", decode: { kind: "absent" }, goalAvailable: true }),
    { kind: "defaulted", reason: "identity-unavailable" },
  );
});

test("缺失或损坏的偏好退回默认并保留原因", () => {
  assert.deepEqual(
    selectWorkspaceRestoreState({ identity: "ready", decode: { kind: "absent" }, goalAvailable: true }),
    { kind: "defaulted", reason: "no-preference" },
  );
  assert.deepEqual(
    selectWorkspaceRestoreState({ identity: "ready", decode: { kind: "invalid", reason: "view" }, goalAvailable: true }),
    { kind: "defaulted", reason: "unreadable" },
  );
});

test("所选 Goal 不存在时退回默认而不是套用旧位置", () => {
  assert.deepEqual(
    selectWorkspaceRestoreState({ identity: "ready", decode: { kind: "valid", value: layout }, goalAvailable: false }),
    { kind: "defaulted", reason: "goal-unavailable" },
  );
  assert.deepEqual(
    selectWorkspaceRestoreState({ identity: "ready", decode: { kind: "valid", value: layout }, goalAvailable: true }),
    { kind: "restored", value: layout },
  );
});

test("未保存过位置时不打扰用户", () => {
  assert.equal(restoreNotice({ kind: "defaulted", reason: "no-preference" }), undefined);
  assert.match(restoreNotice({ kind: "defaulted", reason: "unreadable" }) ?? "", /default layout/);
  assert.match(restoreNotice({ kind: "defaulted", reason: "goal-unavailable" }) ?? "", /no longer available/);
  assert.match(restoreNotice({ kind: "defaulted", reason: "identity-unavailable" }) ?? "", /could not be identified/);
  assert.equal(restoreNotice({ kind: "restored", value: layout }), undefined);
});

const visitedAtlas = {
  kind: "valid" as const,
  value: { ...layout, selectedGoalId: "old-waiting", view: "Trajectory" as const },
};
const atlasGoals = [{ goalId: "old-waiting", archived: false }, { goalId: "clicked", archived: false }];

test("A→B→A 的显式 Goal 在身份或 Goal 列表最后到达时都优先，且不继承旧 Goal 的 Tab", () => {
  // 穷举到达先后，而不是睡眠猜测请求时序：undefined 是仍在途的列表，[] 是已确认的空列表。
  for (const goals of [undefined, atlasGoals, []]) {
    const result = planWorkspaceRestore(visitedAtlas, goals, true);
    assert.deepEqual(result, { kind: "restored", desktopCollapsed: false, activityWidth: "wide", session: null });
  }
});

test("只切项目时仍恢复上次 Goal / Tab；真正空或已归档则明确回到项目概览", () => {
  for (const goals of [undefined, atlasGoals]) {
    assert.deepEqual(planWorkspaceRestore(visitedAtlas, goals, false), {
      kind: "restored", desktopCollapsed: false, activityWidth: "wide",
      session: { goalId: "old-waiting", tab: "Trajectory" },
    });
  }
  for (const goals of [[], [{ goalId: "old-waiting", archived: true }]]) {
    const plan = planWorkspaceRestore(visitedAtlas, goals, false);
    assert.equal(plan.kind, "defaulted");
    if (plan.kind === "defaulted") assert.match(plan.notice ?? "", /project overview/);
  }
});

test("同一工作区保存宽屏 Goal 信息栏，旧布局仍默认关闭", () => {
  const goalInformation = { open: true, width: 386 };
  assert.deepEqual(decodeWorkspacePreferences(encodeWorkspacePreferences({ ...layout, goalInformation })), {
    kind: "valid", value: { ...layout, goalInformation },
  });
  assert.deepEqual(decodeWorkspacePreferences(encodeWorkspacePreferences(layout)), { kind: "valid", value: layout });
  for (const value of [{ open: true, width: 700 }, { open: false, width: 333.3 }, { open: "true", width: 344 }, null]) {
    assert.deepEqual(decodeWorkspacePreferences(encodeURIComponent(JSON.stringify({ ...layout, goalInformation: value }))), {
      kind: "invalid", reason: "goal-information",
    });
  }
});
