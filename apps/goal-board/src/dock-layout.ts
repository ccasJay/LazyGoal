import { GOAL_INFORMATION_MAX_WIDTH, GOAL_INFORMATION_MIN_WIDTH } from "./goal-information-layout";

/** 底边的区域开关与 Main 入口，按下状态来自实际所见。 */
export type DockPanel = "workspace" | "chat" | "architecture" | "preview" | "tree" | "details" | "inspection";
export type FocusRegion = "chat" | "architecture" | "preview";
type Side = "chat" | "tree" | "details";
type MainRegion = "architecture" | "preview" | "inspection";
type Room = "wide" | "medium" | "narrow";

/**
 * 工作区的常规侧栏布局。Main 的标签和暂时专注均不属于此偏好。
 * @example
 * ```ts
 * const preference: DockPreference = { open: ["chat", "tree"], side: "chat" };
 * ```
 */
export interface DockPreference {
  readonly open: readonly Side[];
  readonly side: Side;
}

export const DEFAULT_DOCK: DockPreference = { open: ["chat"], side: "chat" };

export function decodeDockPreference(value: unknown): DockPreference | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const { open, side } = value as Record<string, unknown>;
  const isSide = (panel: unknown): panel is Side => panel === "chat" || panel === "tree" || panel === "details";
  // 旧停靠偏好只迁移侧栏；中央图与预览的显隐改由 Main 标签控制。
  if (!Array.isArray(open) || !open.every(panel => isSide(panel) || panel === "architecture" || panel === "preview") || !isSide(side)) return undefined;
  return { open: [...new Set(open.filter(isSide))], side };
}

export function setDockPanel(preference: DockPreference, panel: Side, open: boolean): DockPreference {
  return {
    open: open ? [...new Set([...preference.open, panel])] : preference.open.filter(item => item !== panel),
    side: open ? panel : preference.side,
  };
}

export function dockRoom(width: number): Room {
  return width >= 1320 ? "wide" : width >= 880 ? "medium" : "narrow";
}

/** 根据外壳的稳定宽度决定可见侧栏；专注不接触任何已保存设置。 */
export function dockAppearance(input: {
  width: number;
  preference: DockPreference;
  navigator: boolean;
  narrowPanel: "chat" | "tree" | "details" | "main" | null;
  focusRegion: FocusRegion | null;
  mainRegion?: MainRegion;
  enabled: ReadonlySet<DockPanel>;
  project: boolean;
  draft: boolean;
  detailsWidth: number;
}) {
  const { width, enabled, preference, project, draft, focusRegion, mainRegion, narrowPanel } = input;
  const room = dockRoom(width);
  const wants = (panel: Side) => enabled.has(panel) && preference.open.includes(panel);
  const open = new Set<DockPanel>();
  const names: string[] = [];
  const sizes: string[] = [];
  let detailsLimit = GOAL_INFORMATION_MIN_WIDTH, detailsSize = GOAL_INFORMATION_MIN_WIDTH;
  const add = (name: string, size: string) => { names.push(name); sizes.push(size); };
  const addMain = () => { add("stage", "minmax(0,1fr)"); if (mainRegion !== undefined) open.add(mainRegion); };

  if (focusRegion === "chat") {
    add("chat", "minmax(0,1fr)");
    open.add("chat");
  } else if (focusRegion !== null) {
    addMain();
  } else if (room === "narrow") {
    const selected = input.navigator ? "workspace" : project ? null : narrowPanel;
    if (selected !== null && selected !== "main" && enabled.has(selected)) {
      add(selected, "minmax(0,1fr)");
      open.add(selected);
    } else addMain();
  } else {
    const nav = input.navigator && enabled.has("workspace");
    const chosen = ([preference.side, "chat", "tree", "details"] as const).find(wants);
    const auxiliary = ([preference.side, "tree", "details"] as const).find(panel => panel !== "chat" && wants(panel));
    const right = project ? undefined : room === "wide" ? auxiliary : chosen === "tree" || chosen === "details" ? chosen : undefined;
    const chat = !project && (room === "wide" ? wants("chat") : chosen === "chat");
    const chatMain = chat && draft;
    const navWidth = nav ? 208 : 0;
    const chatWidth = chat && !chatMain ? 318 : 0;
    detailsLimit = Math.min(GOAL_INFORMATION_MAX_WIDTH, Math.max(GOAL_INFORMATION_MIN_WIDTH, width - navWidth - chatWidth - 480));
    detailsSize = Math.min(detailsLimit, Math.max(GOAL_INFORMATION_MIN_WIDTH, input.detailsWidth));
    if (nav) { open.add("workspace"); add("workspace", `${navWidth}px`); }
    if (chat) { open.add("chat"); add("chat", chatMain ? "minmax(0,1fr)" : `${chatWidth}px`); }
    if (!chatMain) addMain();
    if (right !== undefined) {
      open.add(right);
      add(right, right === "tree" ? "204px" : `${detailsSize}px`);
    }
  }
  return { room, open, detailsSize, detailsLimit, areas: `"${names.join(" ")}"`, columns: sizes.join(" "), hasStage: names.includes("stage") };
}
