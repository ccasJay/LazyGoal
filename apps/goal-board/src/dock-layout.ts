import { GOAL_INFORMATION_MAX_WIDTH, GOAL_INFORMATION_MIN_WIDTH } from "./goal-information-layout";

/** 实际可显隐的工作区区域；查看历史与主内容共享位置而不占用 Chat。 */
export type DockPanel = "workspace" | "chat" | "architecture" | "preview" | "tree" | "details" | "inspection";
const panels = ["chat", "architecture", "preview", "tree", "details"] as const;
type PreferencePanel = typeof panels[number];
type Room = "wide" | "medium" | "narrow";

/**
 * 工作区布局偏好。不记录 Goal、文件内容、当前执行或窄窗临时状态。
 * @example
 * ```ts
 * const preference: DockPreference = { open: ["chat", "architecture"], main: "architecture", side: "chat", split: 57 };
 * ```
 */
export interface DockPreference {
  readonly open: readonly PreferencePanel[];
  readonly main: "architecture" | "preview";
  readonly side: "chat" | "tree" | "details";
  readonly split: number;
}

export const DEFAULT_DOCK: DockPreference = { open: ["chat"], main: "architecture", side: "chat", split: 57 };

export function decodeDockPreference(value: unknown): DockPreference | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const { open, main, side, split } = value as Record<string, unknown>;
  if (!Array.isArray(open) || !open.every((panel): panel is PreferencePanel => panels.some(allowed => allowed === panel)) ||
      (main !== "architecture" && main !== "preview") || (side !== "chat" && side !== "tree" && side !== "details") ||
      typeof split !== "number" || !Number.isFinite(split) || split < 25 || split > 75) return undefined;
  return { open: [...new Set(open)], main, side, split };
}

export function setDockPanel(preference: DockPreference, panel: PreferencePanel, open: boolean): DockPreference {
  const next = open ? [...new Set([...preference.open, panel])] : preference.open.filter(item => item !== panel);
  return { ...preference, open: next,
    main: open && (panel === "architecture" || panel === "preview") ? panel : preference.main,
    side: open && (panel === "chat" || panel === "tree" || panel === "details") ? panel : preference.side,
  };
}

export function dockRoom(width: number): Room {
  return width >= 1320 ? "wide" : width >= 880 ? "medium" : "narrow";
}

export function dockAppearance(input: {
  width: number;
  height: number;
  preference: DockPreference;
  navigator: boolean;
  focused: DockPanel | null;
  enabled: ReadonlySet<DockPanel>;
  project: boolean;
  inspection: boolean;
  detailsWidth: number;
}) {
  const { width, height, enabled, preference, focused, project, inspection } = input;
  const room = dockRoom(width);
  const wants = (panel: PreferencePanel) => enabled.has(panel) && preference.open.includes(panel);
  const openCentral = ([preference.main, preference.main === "architecture" ? "preview" : "architecture"] as const).filter(wants);
  const chosenAux = ([preference.side, "chat", "tree", "details"] as const).find(wants);
  const chosenRight = ([preference.side, "tree", "details"] as const).find(panel => panel !== "chat" && wants(panel));
  const open = new Set<DockPanel>();
  const columns: string[] = [];
  const sizes: string[] = [];
  const add = (name: string, size: string) => { columns.push(name); sizes.push(size); };
  let center: "empty" | "project" | DockPanel | "split" = "empty";
  let axis: "horizontal" | "vertical" = "vertical";
  let stageSize = width;
  let detailsLimit = GOAL_INFORMATION_MIN_WIDTH, detailsSize = GOAL_INFORMATION_MIN_WIDTH;
  if (room === "narrow") {
    const panel = input.navigator ? "workspace" : project ? null : focused && enabled.has(focused) ? focused : null;
    if (panel === "workspace" || panel === "chat" || panel === "tree" || panel === "details") {
      open.add(panel);
      add(panel, "minmax(0,1fr)");
    } else {
      add("stage", "minmax(0,1fr)");
      if (project) center = "project";
      else if (panel === "architecture" || panel === "preview" || (panel === "inspection" && inspection)) {
        center = panel;
        open.add(panel);
      }
    }
  } else {
    const nav = input.navigator && enabled.has("workspace");
    const right = project ? undefined : room === "wide" ? chosenRight : chosenAux === "tree" || chosenAux === "details" ? chosenAux : undefined;
    const chat = !project && (room === "wide" ? wants("chat") : chosenAux === "chat");
    const chatMain = chat && !inspection && openCentral.length === 0;
    const navWidth = nav ? 208 : 0, chatWidth = chat && !chatMain ? 318 : 0;
    detailsLimit = Math.min(GOAL_INFORMATION_MAX_WIDTH, Math.max(GOAL_INFORMATION_MIN_WIDTH, width - navWidth - chatWidth - 480));
    detailsSize = Math.min(detailsLimit, Math.max(GOAL_INFORMATION_MIN_WIDTH, input.detailsWidth));
    const rightWidth = right === "details" ? detailsSize : right === "tree" ? 204 : 0;
    if (nav) { open.add("workspace"); add("workspace", `${navWidth}px`); }
    if (chat) { open.add("chat"); add("chat", chatMain ? "minmax(0,1fr)" : `${chatWidth}px`); }
    stageSize = width - navWidth - chatWidth - rightWidth - Number(nav) - Number(chat) - Number(!!right);
    if (!chatMain) {
      add("stage", "minmax(0,1fr)");
      if (project) center = "project";
      else if (inspection && enabled.has("inspection")) { center = "inspection"; open.add("inspection"); }
      else if (openCentral.length === 2 && room === "wide" && ((stageSize >= 1040 && height >= 425) || (stageSize >= 620 && height >= 690))) {
        axis = stageSize >= 1040 && height >= 425 ? "horizontal" : "vertical";
        center = "split";
        openCentral.forEach(panel => open.add(panel));
      } else if (openCentral[0]) { center = openCentral[0]; open.add(openCentral[0]); }
    }
    if (right) { open.add(right); add(right, `${rightWidth}px`); }
  }
  return { room, open, center, axis, stageSize, detailsSize, detailsLimit, areas: `"${columns.join(" ")}"`, columns: sizes.join(" "), hasStage: columns.includes("stage") } as const;
}

/** 缩放窗口只限制本次分割，不覆盖用户保存的布局。 */
export function dockSplitLimits(axis: "horizontal" | "vertical", span: number) {
  const min = Math.max(25, (axis === "horizontal" ? 495 : 370) / Math.max(span, 1) * 100);
  const max = Math.min(75, 100 - (axis === "horizontal" ? 410 : 242) / Math.max(span, 1) * 100);
  return { min: Math.min(min, 75), max: Math.min(75, Math.max(min, max)) };
}
