import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_DOCK, decodeDockPreference, dockAppearance, dockSplitLimits, setDockPanel, type DockPanel } from "../src/dock-layout";
import { createDockFileMemory } from "../src/files/files-state";
import { decodeWorkspacePreferences, encodeWorkspacePreferences } from "../src/workspace-preferences";

const enabled = new Set<DockPanel>(["workspace", "chat", "architecture", "preview", "tree", "details", "inspection"]);
const all = setDockPanel(setDockPanel(setDockPanel(DEFAULT_DOCK, "architecture", true), "tree", true), "preview", true);
const plan = (width: number, height: number, options: Partial<Parameters<typeof dockAppearance>[0]> = {}) =>
  dockAppearance({ width, height, preference: all, navigator: true, focused: "preview", enabled, project: false, inspection: false, detailsWidth: 344, ...options });

test("宽屏图与签名预览上下共存，额外宽屏可左右共存，短窗不悄悄挤压代码", () => {
  const wide = plan(1440, 868);
  assert.deepEqual([...wide.open], ["workspace", "chat", "preview", "architecture", "tree"]);
  assert.equal(wide.stageSize, 707);
  assert.equal(wide.axis, "vertical");
  assert.equal(wide.center, "split");
  assert.equal(plan(1920, 868).axis, "horizontal");
  const short = plan(1440, 628);
  assert.deepEqual([...short.open], ["workspace", "chat", "preview", "tree"]);
  assert.equal(short.center, "preview");
  assert.equal(dockSplitLimits("vertical", 690).min > 50, true);
});

test("中窗区域被停放时不能显示为已按下；Goal 信息和树共享右侧实际位置", () => {
  const medium = plan(1120, 768);
  assert.deepEqual([...medium.open], ["workspace", "preview", "tree"]);
  const chat = plan(1120, 768, { preference: setDockPanel(all, "chat", true) });
  assert.deepEqual([...chat.open], ["workspace", "chat", "preview"]);
  const info = plan(1440, 868, { preference: setDockPanel(all, "details", true), detailsWidth: 460 });
  assert(info.open.has("details"));
  assert(!info.open.has("tree"));
  assert.equal(info.detailsSize, 434);
});

test("窄窗在当前区域明示可见；关闭最后一区不改变已选 Goal", () => {
  assert.deepEqual([...plan(390, 688).open], ["workspace"]);
  const doc = plan(390, 688, { navigator: false });
  assert.deepEqual([...doc.open], ["preview"]);
  assert.equal(doc.center, "preview");
  const empty = plan(390, 688, { navigator: false, focused: null });
  assert.equal(empty.center, "empty");
  assert.deepEqual([...empty.open], []);
  assert.equal(plan(390, 688, { navigator: false, project: true }).center, "project");
  assert.equal(plan(390, 688, { navigator: false, focused: "inspection", inspection: true }).center, "inspection");
});

test("偏好编码只持久化布局；旧记录可读，拒绝不支持的面板及非法尺寸", () => {
  const prefs = { sidebarCollapsed: false, activityWidth: "standard" as const, selectedGoalId: null, view: "Activity" as const };
  assert.deepEqual(decodeWorkspacePreferences(encodeWorkspacePreferences(prefs)), { kind: "valid", value: prefs });
  assert.deepEqual(decodeWorkspacePreferences(encodeWorkspacePreferences({ ...prefs, dock: all })), { kind: "valid", value: { ...prefs, dock: all } });
  assert.equal(decodeDockPreference({ ...all, open: [...all.open, "workspace"] }), undefined);
  assert.equal(decodeDockPreference({ ...all, split: Infinity }), undefined);
  assert.equal(decodeDockPreference({ ...all, split: 2 }), undefined);
});


test("跨项目只保存同作用域的当前文档相对位置，不缓存签名或内容", () => {
  const memory = createDockFileMemory();
  const a = "host:atlas:goal:root-a", b = "host:boreal:goal:root-b";
  memory.remember(a, { kind: "current", path: "src/source.ts", line: 5 });
  memory.remember(b, { kind: "current", path: "src/source.ts", line: 20 });
  assert.deepEqual(memory.read(a), { kind: "current", path: "src/source.ts", line: 5 });
  assert.deepEqual(memory.read(b), { kind: "current", path: "src/source.ts", line: 20 });
  assert.equal(memory.read("new-host:atlas:goal:root-a"), undefined);
  memory.remember(b, { kind: "function", path: "src/source.ts", anchor: "signed", title: "handle" });
  assert.equal(memory.read(b), undefined);
  memory.remember(b, { kind: "current", path: "../secret" });
  assert.equal(memory.read(b), undefined);
});
