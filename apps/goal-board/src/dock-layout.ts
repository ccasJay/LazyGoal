import { GOAL_INFORMATION_MAX_WIDTH, GOAL_INFORMATION_MIN_WIDTH } from "./goal-information-layout";

/** 底边的区域开关与 Main 入口，按下状态来自实际所见。 */
export type DockPanel = "workspace" | "chat" | "architecture" | "preview" | "tree" | "details" | "inspection";
export type FocusRegion = "chat" | "architecture" | "preview";
type Side = "chat" | "tree" | "details";
type MainRegion = "architecture" | "preview" | "inspection";
type Room = "wide" | "medium" | "narrow";

export const DOCK_COLUMNS = {
  workspace: { min: 176, initial: 208, max: 360 },
  chat: { min: 280, initial: 318, max: 720 },
  tree: { min: 172, initial: 204, max: 360 },
} as const;
export const DOCK_MAIN_MIN = 400;
export type DockColumn = keyof typeof DOCK_COLUMNS;
type DockSlot = DockColumn | "stage" | "details";
type DockWidths = Partial<Record<DockColumn, number>>;

/** 可移动边界的当前几何；数值均为主栏实际像素宽度。 */
export type DockColumnBoundary = {
  width: number;
  min: number;
  max: number;
  adjacentChat?: number;
};

const columnNames = Object.keys(DOCK_COLUMNS) as DockColumn[];

/**
 * 工作区的常规侧栏布局。宽度是用户选择值；窄窗、空间收紧和专注不写回应用后的实际宽度。
 * @example
 * ```ts
 * const preference: DockPreference = { open: ["chat", "tree"], side: "chat" };
 * ```
 */
export interface DockPreference {
  readonly open: readonly Side[];
  readonly side: Side;
  /** 仅保存明确调整的栏宽。没有值的栏使用默认宽度。 */
  readonly widths?: Readonly<DockWidths>;
}

export const DEFAULT_DOCK: DockPreference = { open: ["chat"], side: "chat" };

export function decodeDockPreference(value: unknown): DockPreference | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const { open, side, widths } = value as Record<string, unknown>;
  const isSide = (panel: unknown): panel is Side => panel === "chat" || panel === "tree" || panel === "details";
  // 旧停靠偏好只迁移侧栏；中央图与预览的显隐改由 Main 标签控制。
  if (!Array.isArray(open) || !open.every(panel => isSide(panel) || panel === "architecture" || panel === "preview") || !isSide(side)) return undefined;
  const preference = { open: [...new Set(open.filter(isSide))], side };
  if (widths === undefined) return preference;
  if (typeof widths !== "object" || widths === null || Array.isArray(widths)) return undefined;
  const accepted: DockWidths = {};
  for (const column of columnNames) {
    const width = (widths as Record<string, unknown>)[column];
    if (width === undefined) continue;
    const { min, max } = DOCK_COLUMNS[column];
    if (typeof width !== "number" || !Number.isInteger(width) || width < min || width > max) return undefined;
    accepted[column] = width;
  }
  return { ...preference, widths: accepted };
}

export function setDockPanel(preference: DockPreference, panel: Side, open: boolean): DockPreference {
  return {
    ...preference,
    open: open ? [...new Set([...preference.open, panel])] : preference.open.filter(item => item !== panel),
    side: open ? panel : preference.side,
  };
}

export function dockRoom(width: number): Room {
  return width >= 1320 ? "wide" : width >= 880 ? "medium" : "narrow";
}

/** 按当前可用范围调整边界。项目与固定 Chat 相邻时，两栏之间分配同一段空间。 */
export function resizeDockColumn(column: DockColumn, boundary: DockColumnBoundary, requested: number): DockWidths {
  const width = Math.min(boundary.max, Math.max(boundary.min, Math.round(requested)));
  if (width === boundary.width) return {};
  if (column === "workspace" && boundary.adjacentChat !== undefined) {
    return { workspace: width, chat: boundary.adjacentChat + boundary.width - width };
  }
  return { [column]: width };
}

/** 根据外壳的稳定宽度决定区域位置和分隔线范围，不接触用户保存的宽度。 */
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
  const slots: DockSlot[] = [];
  let sizes = "minmax(0,1fr)";
  let detailsLimit = GOAL_INFORMATION_MIN_WIDTH, detailsSize = GOAL_INFORMATION_MIN_WIDTH;
  const boundaries: Partial<Record<DockColumn, DockColumnBoundary>> = {};
  const add = (slot: DockSlot) => {
    slots.push(slot);
    if (slot !== "stage") open.add(slot);
    else if (mainRegion !== undefined) open.add(mainRegion);
  };

  if (focusRegion === "chat") add("chat");
  else if (focusRegion !== null) add("stage");
  else if (room === "narrow") {
    const selected = input.navigator ? "workspace" : project ? null : narrowPanel;
    add(selected !== null && selected !== "main" && enabled.has(selected) ? selected : "stage");
  } else {
    const nav = input.navigator && enabled.has("workspace");
    const chosen = ([preference.side, "chat", "tree", "details"] as const).find(wants);
    const auxiliary = ([preference.side, "tree", "details"] as const).find(panel => panel !== "chat" && wants(panel));
    const right = project ? undefined : room === "wide" ? auxiliary : chosen === "tree" || chosen === "details" ? chosen : undefined;
    const chat = !project && (room === "wide" ? wants("chat") : chosen === "chat");
    const fluid = chat && draft ? "chat" : "stage";
    if (nav) add("workspace");
    if (chat) add("chat");
    if (fluid === "stage") add("stage");
    if (right !== undefined) add(right);
    const fixed = slots.filter((slot): slot is DockColumn | "details" => slot !== fluid && slot !== "stage");
    const fluidMin = fluid === "stage" ? DOCK_MAIN_MIN : DOCK_COLUMNS.chat.min;
    const limits = (slot: DockColumn | "details") => slot === "details"
      ? { min: GOAL_INFORMATION_MIN_WIDTH, max: GOAL_INFORMATION_MAX_WIDTH, target: input.detailsWidth }
      : { ...DOCK_COLUMNS[slot], target: preference.widths?.[slot] ?? DOCK_COLUMNS[slot].initial };
    // 为每条半像素接缝向上留 1px。先保住所有栏的下限，再分配从左到右的偏好，Main 取剩余。
    let roomAboveMinimum = Math.max(0, width - (slots.length - 1) - fluidMin
      - fixed.reduce((total, slot) => total + limits(slot).min, 0));
    const occupied: Partial<Record<DockColumn | "details", number>> = {};
    for (const slot of fixed) {
      const { min, max, target } = limits(slot);
      const size = Math.min(min + roomAboveMinimum, max, Math.max(min, target));
      occupied[slot] = size;
      roomAboveMinimum -= size - min;
    }
    sizes = slots.map(slot => slot === fluid ? `minmax(${fluidMin}px,1fr)`
      : slot === "stage" ? "minmax(0,1fr)" : `${occupied[slot]}px`).join(" ");
    for (const slot of fixed) {
      const size = occupied[slot] ?? limits(slot).min;
      const { min, max } = limits(slot);
      if (slot === "details") {
        detailsSize = size;
        detailsLimit = Math.min(max, size + roomAboveMinimum);
      } else {
        const adjacentChat = slot === "workspace" ? occupied.chat : undefined;
        boundaries[slot] = adjacentChat === undefined
          ? { width: size, min, max: Math.min(max, size + roomAboveMinimum) }
          : {
              width: size,
              min: Math.max(min, size + adjacentChat - DOCK_COLUMNS.chat.max),
              max: Math.min(max, size + adjacentChat - DOCK_COLUMNS.chat.min),
              adjacentChat,
            };
      }
    }
  }
  return { room, open, detailsSize, detailsLimit, boundaries, areas: `"${slots.join(" ")}"`, columns: sizes, hasStage: slots.includes("stage") };
}
