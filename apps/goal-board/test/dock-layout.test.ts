import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_DOCK, DOCK_COLUMNS, DOCK_MAIN_MIN, decodeDockPreference, dockAppearance, resizeDockColumn, setDockPanel,
  type DockColumn, type DockPanel } from "../src/dock-layout";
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

const columns = ["workspace", "chat", "tree"] as const;

function pixelTracks(layout: ReturnType<typeof plan>) {
  return layout.columns.split(" ").map(track => Number(/\d+/.exec(track)?.[0]));
}

test("三条外层分隔线限制对应栏宽，项目边界只在相邻两栏间让出空间", () => {
  const { boundaries } = plan(1440);
  assert.deepEqual(Object.keys(boundaries), [...columns]);
  assert.deepEqual(boundaries.workspace, { min: 176, max: 246, width: 208, adjacentChat: 318 });
  assert.deepEqual(resizeDockColumn("workspace", boundaries.workspace!, 900), { workspace: 246, chat: 280 });
  assert.deepEqual(resizeDockColumn("workspace", boundaries.workspace!, 125.2), { workspace: 176, chat: 350 });
  assert.deepEqual(resizeDockColumn("chat", boundaries.chat!, 281.7), { chat: 282 });
  assert.deepEqual(resizeDockColumn("tree", boundaries.tree!, 0), { tree: 172 });
  assert.deepEqual(resizeDockColumn("tree", boundaries.tree!, 204), {});
  assert.deepEqual(Object.keys(plan(1440, { navigator: false }).boundaries), ["chat", "tree"]);
  assert.deepEqual(Object.keys(plan(1120).boundaries), ["workspace", "tree"]);
  assert.deepEqual(Object.keys(plan(390).boundaries), []);
  assert.deepEqual(Object.keys(plan(1440, { focusRegion: "chat" }).boundaries), []);
  assert.deepEqual(Object.keys(plan(1440, { draft: true, preference: DEFAULT_DOCK }).boundaries), ["workspace"]);
});

test("中宽窗真正预留每栏下限，压窄后默认恢复原用户宽度", () => {
  const custom = { ...preference, widths: { workspace: 336, chat: 534, tree: 320 } };
  const variants = [custom, setDockPanel(custom, "chat", true), setDockPanel(custom, "details", true)];
  for (const width of [880, 960, 1120, 1319, 1320, 1440, 2200]) {
    for (const variant of variants) {
      const layout = plan(width, { preference: variant, detailsWidth: 460 });
      const sizes = pixelTracks(layout);
      assert.ok(sizes.reduce((sum, size) => sum + size, sizes.length - 1) <= width, `${width}: ${layout.columns}`);
      assert.ok(sizes.includes(DOCK_MAIN_MIN));
      for (const column of columns) {
        const boundary = layout.boundaries[column];
        if (boundary === undefined) continue;
        assert.ok(boundary.width >= DOCK_COLUMNS[column].min, `${width}: ${column}`);
        assert.ok(boundary.min <= boundary.width && boundary.width <= boundary.max, `${width}: ${column}`);
      }
    }
  }
  assert.deepEqual(plan(390, { preference: custom }).boundaries, {});
  assert.deepEqual(Object.fromEntries(columns.map(column => [column, plan(2200, { preference: custom }).boundaries[column]?.width])), custom.widths);
  assert.deepEqual(custom.widths, { workspace: 336, chat: 534, tree: 320 });
});

test("只持久化有效的宽度数值，不因隐藏栏丢失偏好", () => {
  const widths: Partial<Record<DockColumn, number>> = { workspace: 252, chat: 388, tree: 235 };
  const hidden = setDockPanel({ ...preference, widths }, "tree", false);
  const prefs = { sidebarCollapsed: false, activityWidth: "standard" as const, selectedGoalId: null, view: "Activity" as const, dock: hidden };
  assert.deepEqual(decodeWorkspacePreferences(encodeWorkspacePreferences(prefs)), { kind: "valid", value: prefs });
  for (const width of [null, [], { workspace: 40 }, { chat: 99999 }, { tree: 200.1 }, { workspace: "252" }]) {
    assert.equal(decodeDockPreference({ ...preference, widths: width }), undefined);
  }
});
