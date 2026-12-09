import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_DOCK, decodeDockPreference, dockAppearance, setDockPanel, type DockPanel } from "../src/dock-layout";
import { decodeWorkspacePreferences, encodeWorkspacePreferences } from "../src/workspace-preferences";

const enabled = new Set<DockPanel>(["workspace", "chat", "architecture", "preview", "tree", "details", "inspection"]);
const preference = setDockPanel(DEFAULT_DOCK, "tree", true);
const plan = (width: number, options: Partial<Parameters<typeof dockAppearance>[0]> = {}) =>
  dockAppearance({ width, preference, navigator: true, narrowPanel: "main", focusRegion: null, mainRegion: "preview", enabled,
    project: false, draft: false, detailsWidth: 344, ...options });

test("同一主区只显示激活标签；项目、Chat 和辅助树保留既定槽位", () => {
  assert.deepEqual([...plan(1440).open], ["workspace", "chat", "preview", "tree"]);
  assert.equal(plan(1440).areas, '"workspace chat stage tree"');
  assert.equal(plan(1440, { mainRegion: "architecture" }).areas, plan(1440).areas);
  assert.deepEqual([...plan(1120).open], ["workspace", "preview", "tree"]);
  assert.equal(plan(1120, { preference: setDockPanel(preference, "chat", true) }).areas, '"workspace chat stage"');
});

test("专注只改变可见区域，常规布局可原样恢复", () => {
  const original = plan(1440);
  assert.deepEqual([...plan(1440, { focusRegion: "chat" }).open], ["chat"]);
  assert.equal(plan(1440, { focusRegion: "chat" }).hasStage, false);
  assert.deepEqual([...plan(1440, { focusRegion: "architecture", mainRegion: "architecture" }).open], ["architecture"]);
  assert.deepEqual([...plan(390, { focusRegion: "preview" }).open], ["preview"]);
  assert.deepEqual(plan(1440), original);
});

test("窄窗 Main、Chat、项目导航就地切换；最后一个标签关闭仍有主区", () => {
  assert.deepEqual([...plan(390).open], ["workspace"]);
  assert.deepEqual([...plan(390, { navigator: false }).open], ["preview"]);
  assert.deepEqual([...plan(390, { navigator: false, narrowPanel: "chat" }).open], ["chat"]);
  const empty = plan(390, { navigator: false, mainRegion: undefined });
  assert.equal(empty.hasStage, true);
  assert.deepEqual([...empty.open], []);
});

test("偏好只保存侧栏；旧中央开关不变成新标签", () => {
  const prefs = { sidebarCollapsed: false, activityWidth: "standard" as const, selectedGoalId: null, view: "Activity" as const };
  assert.deepEqual(decodeWorkspacePreferences(encodeWorkspacePreferences({ ...prefs, dock: preference })), {
    kind: "valid", value: { ...prefs, dock: preference },
  });
  assert.deepEqual(decodeDockPreference({ open: ["architecture", "chat", "preview", "tree"], side: "tree", split: 57, main: "preview" }), preference);
  assert.equal(decodeDockPreference({ ...preference, open: ["workspace"] }), undefined);
});
