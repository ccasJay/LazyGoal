import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_DOCK, DOCK_COLUMNS, DOCK_MAIN_MIN, decodeDockPreference, dockAppearance, dockSplitFocusOnRelease, dockSplitPose, resizeDockColumn, setDockPanel,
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

test("Goal 没有主区标签时 Chat 占满空间，打开主区工具后恢复分栏", () => {
  for (const width of [1120, 1440]) {
    const options = { preference: DEFAULT_DOCK, mainRegion: undefined };
    assert.equal(plan(width, options).areas, '"workspace chat"');
    assert.equal(plan(width, options).hasStage, false);
    assert.equal(plan(width, { ...options, mainRegion: "architecture" }).areas, '"workspace chat stage"');
  }
  assert.equal(plan(1440, { preference: setDockPanel(DEFAULT_DOCK, "chat", false), mainRegion: undefined }).hasStage, true);
});

test("专注只改变可见区域，常规布局可原样恢复", () => {
  const original = plan(1440);
  assert.deepEqual([...plan(1440, { focusRegion: "chat" }).open], ["chat"]);
  assert.equal(plan(1440, { focusRegion: "chat" }).hasStage, false);
  assert.deepEqual([...plan(1440, { focusRegion: "main", mainRegion: "architecture" }).open], ["architecture"]);
  assert.deepEqual([...plan(390, { focusRegion: "main" }).open], ["preview"]);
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

test("同时打开 Chat 与 Main 时临时收窄项目栏，分隔线仍能移动", () => {
  const saved = { ...DEFAULT_DOCK, widths: { workspace: 360, chat: 318 } };
  for (const width of [880, 1024]) {
    const { split, boundaries } = plan(width, { preference: saved, gap: 0.5 });
    assert.ok(split);
    assert.ok(boundaries.workspace!.width < saved.widths.workspace);
    assert.ok(split.chat.max > split.chat.min);
    const tracks = widths(dockSplitPose(split, split.chat.max));
    assert.equal(tracks[0], boundaries.workspace!.width);
    assert.equal(tracks[2], DOCK_MAIN_MIN);
  }
  const wide = plan(1600, { preference: saved });
  assert.equal(wide.boundaries.workspace?.width, 360);
  assert.equal(wide.split?.chat.width, 318);
  assert.deepEqual(saved.widths, { workspace: 360, chat: 318 });
});

test("宽窗的辅助栏不能耗尽 Chat 的可拖空间；拖动不挤压侧栏", () => {
  const saved = { ...preference, widths: { workspace: 360, chat: 318, tree: 360 } };
  const { split, boundaries } = plan(1320, { preference: saved });
  assert.ok(split);
  assert.ok(split.chat.max > split.chat.width);
  assert.ok(boundaries.workspace!.width >= DOCK_COLUMNS.workspace.min);
  assert.ok(boundaries.tree!.width >= DOCK_COLUMNS.tree.min);
  assert.deepEqual(widths(dockSplitPose(split, split.chat.max)),
    [boundaries.workspace!.width, split.chat.max, DOCK_MAIN_MIN, boundaries.tree!.width]);
});

test("只持久化有效的宽度数值，不因隐藏栏丢失偏好", () => {
  const widths: Partial<Record<DockColumn, number>> = { workspace: 252, chat: 388, tree: 235 };
  const hidden = setDockPanel({ ...preference, widths }, "tree", false);
  const prefs = { sidebarCollapsed: false, activityWidth: "standard" as const, selectedGoalId: null, view: "Activity" as const, dock: hidden };
  assert.deepEqual(decodeWorkspacePreferences(encodeWorkspacePreferences(prefs)), { kind: "valid", value: prefs });
  for (const width of [null, [], { workspace: 40 }, { chat: Number.MAX_SAFE_INTEGER + 1 }, { tree: 200.1 }, { workspace: "252" }]) {
    assert.equal(decodeDockPreference({ ...preference, widths: width }), undefined);
  }
});


const widths = (pose: ReturnType<typeof dockSplitPose>) => pose.columns.split(" ").map(track => Number.parseFloat(track));

test("共享接缝在普通态按实际空余计算两栏界限，不挤动两侧停靠栏", () => {
  const split = plan(1920, { gap: 0.5 }).split!;
  assert.equal(split.chat.max, 1106.5, "普通态上限由窗口和 Main 最小宽度决定");
  const left = dockSplitPose(split, split.chat.min);
  const right = dockSplitPose(split, split.chat.max);
  assert.deepEqual(widths(left), [208, 280, 1226.5, 204]);
  assert.deepEqual(widths(right), [208, 1106.5, 400, 204]);
  assert.equal(decodeDockPreference({ ...preference, widths: { chat: 1106.5 } })?.widths?.chat, 1106.5);
  const saved = decodeDockPreference({ ...preference, widths: { chat: 1040 } })!;
  assert.equal(plan(1920, { preference: saved }).split?.chat.width, 1040);
  assert.equal(plan(1120, { preference: setDockPanel(saved, "chat", true) }).split?.chat.width, 510);
  assert.equal(plan(1920, { preference: saved }).split?.chat.width, 1040);
});

test("拖到窗边也不挤压停靠栏；只有在窗边松手才切换专注", () => {
  const split = plan(1440, { gap: 0.5 }).split!;
  const minWidths = widths(dockSplitPose(split, split.chat.min));
  const maxWidths = widths(dockSplitPose(split, split.chat.max));
  for (const x of [0, 8, 9, 200]) {
    assert.deepEqual(widths(dockSplitPose(split, x - split.origin)), minWidths);
  }
  for (const x of [1300, 1431, 1432, 1440]) {
    assert.deepEqual(widths(dockSplitPose(split, x - split.origin)), maxWidths);
  }
  assert.equal(dockSplitFocusOnRelease(split, 9, null), null);
  assert.equal(dockSplitFocusOnRelease(split, 1431, null), null);
  assert.equal(dockSplitFocusOnRelease(split, 8, null), "main");
  assert.equal(dockSplitFocusOnRelease(split, 1432, null), "chat");
});

test("从专注边缘反拖松手才恢复分栏；窄窗、无 Chat 或无 Main 时没有该接缝", () => {
  const initial = plan(1440, { preference: { ...preference, widths: { chat: 504, tree: 224 } }, gap: 0.5 });
  const split = initial.split!;
  assert.equal(dockSplitFocusOnRelease(split, 1297, "chat"), "chat");
  assert.equal(dockSplitFocusOnRelease(split, 143, "main"), "main");
  assert.equal(dockSplitFocusOnRelease(split, 1296, "chat"), null);
  assert.equal(dockSplitFocusOnRelease(split, 144, "main"), null);
  for (const layout of [plan(390), plan(1440, { draft: true }), plan(1440, { preference: setDockPanel(preference, "chat", false) })]) {
    assert.equal(layout.split, undefined);
  }
  assert.deepEqual([...plan(1440, { focusRegion: "main", mainRegion: "inspection" }).open], ["inspection"]);
});
