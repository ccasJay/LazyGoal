import { GOAL_INFORMATION_MAX_WIDTH, GOAL_INFORMATION_MIN_WIDTH } from "./goal-information-layout";

/** 底边的区域开关与 Main 入口，按下状态来自实际所见。 */
export type DockPanel = "workspace" | "chat" | "architecture" | "preview" | "tree" | "details" | "inspection";
/** 专注作用于停靠区，不随 Main 中的活动标签改变。 */
export type FocusRegion = "chat" | "main";
type Side = "chat" | "tree" | "details";
type MainRegion = "architecture" | "preview" | "inspection";
type Room = "wide" | "medium" | "narrow";

export const DOCK_COLUMNS = {
  workspace: { min: 176, initial: 208, max: 360 },
  chat: { min: 280, initial: 318 },
  tree: { min: 172, initial: 204, max: 360 },
} as const;
export const DOCK_MAIN_MIN = 400;
const CHAT_SPLIT_GROWTH_ROOM = 64;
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
    const bounds = DOCK_COLUMNS[column];
    if (typeof width !== "number" || !Number.isFinite(width) || width < bounds.min || width > Number.MAX_SAFE_INTEGER
      || ("max" in bounds && (!Number.isInteger(width) || width > bounds.max))) return undefined;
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
  gap?: number;
}) {
  const { width, enabled, preference, project, draft, focusRegion, mainRegion, narrowPanel } = input;
  const room = dockRoom(width);
  const gap = input.gap ?? 1;
  const wants = (panel: Side) => enabled.has(panel) && preference.open.includes(panel);
  const open = new Set<DockPanel>();
  const slots: DockSlot[] = [];
  let sizes = "minmax(0,1fr)";
  let detailsLimit = GOAL_INFORMATION_MIN_WIDTH, detailsSize = GOAL_INFORMATION_MIN_WIDTH;
  const boundaries: Partial<Record<DockColumn, DockColumnBoundary>> = {};
  let split: DockSplit | undefined;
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
    const fluid = chat && (draft || mainRegion === undefined) ? "chat" : "stage";
    if (nav) add("workspace");
    if (chat) add("chat");
    if (fluid === "stage") add("stage");
    if (right !== undefined) add(right);
    const fixed = slots.filter((slot): slot is DockColumn | "details" => slot !== fluid && slot !== "stage");
    const fluidMin = fluid === "stage" ? DOCK_MAIN_MIN : DOCK_COLUMNS.chat.min;
    const limits = (slot: DockColumn | "details") => slot === "details"
      ? { min: GOAL_INFORMATION_MIN_WIDTH, max: GOAL_INFORMATION_MAX_WIDTH, target: input.detailsWidth }
      : { min: DOCK_COLUMNS[slot].min, max: slot === "chat" ? width : DOCK_COLUMNS[slot].max,
        target: preference.widths?.[slot] ?? DOCK_COLUMNS[slot].initial };
    const usable = width - (slots.length - 1) * gap;
    let roomAboveMinimum = Math.max(0, usable - fluidMin
      - fixed.reduce((total, slot) => total + limits(slot).min, 0));
    const sideTargets: Partial<Record<DockColumn | "details", number>> = {};
    if (chat && fluid === "stage") {
      // 分隔线需要可移动的余量；先收窄项目栏，再收窄右栏，不修改保存的宽度。
      let sideExtra = Math.max(0, roomAboveMinimum - (DOCK_COLUMNS.chat.initial - DOCK_COLUMNS.chat.min) - CHAT_SPLIT_GROWTH_ROOM);
      for (const slot of [...fixed].reverse()) {
        if (slot === "chat") continue;
        const { min, max, target } = limits(slot);
        const size = Math.min(min + sideExtra, max, Math.max(min, target));
        sideTargets[slot] = size;
        sideExtra -= size - min;
      }
    }
    const occupied: Partial<Record<DockColumn | "details", number>> = {};
    for (const slot of fixed) {
      const { min, max, target } = limits(slot);
      const size = Math.min(min + roomAboveMinimum, max, Math.max(min, sideTargets[slot] ?? target));
      occupied[slot] = size;
      roomAboveMinimum -= size - min;
    }
    sizes = slots.map(slot => slot === fluid || slot === "stage" ? `minmax(${fluidMin}px,1fr)` : `${occupied[slot]}px`).join(" ");
    for (const slot of fixed) {
      const size = occupied[slot] ?? limits(slot).min;
      const { min, max } = limits(slot);
      if (slot === "details") {
        detailsSize = size;
        detailsLimit = Math.max(size, Math.floor(Math.min(max, size + roomAboveMinimum)));
      } else {
        const adjacentChat = slot === "workspace" ? occupied.chat : undefined;
        boundaries[slot] = adjacentChat === undefined
          ? { width: size, min, max: slot === "chat" ? Math.min(max, size + roomAboveMinimum)
            : Math.max(size, Math.floor(Math.min(max, size + roomAboveMinimum))) }
          : {
              width: size,
              min,
              max: Math.max(size, Math.floor(Math.min(max, size + adjacentChat - DOCK_COLUMNS.chat.min))),
              adjacentChat,
            };
      }
    }
    if (boundaries.chat !== undefined) {
      const remaining = usable - Object.values(occupied).reduce((total, size) => total + size, 0);
      const tracks = slots.map(slot => ({ slot, width: slot === "stage" ? remaining : occupied[slot]! }));
      const left = occupied.workspace === undefined ? 0 : occupied.workspace + gap;
      split = { width, tracks, origin: left + gap / 2, chat: boundaries.chat };
    }
  }
  return { room, open, detailsSize, detailsLimit, boundaries, split, areas: `"${slots.join(" ")}"`, columns: sizes, hasStage: slots.includes("stage") };
}

/** 当前窗口中 Chat / Main 共用边界的原始几何；起拖后冻结直到提交或取消。 */
type DockSplit = {
  readonly width: number;
  readonly tracks: readonly { readonly slot: DockSlot; readonly width: number }[];
  /** Chat 左边缘加右侧接缝半宽；用于计算分隔线中心。 */
  readonly origin: number;
  readonly chat: DockColumnBoundary;
};

/** 普通拖动的临时栏宽；不写回偏好，也不进入专注模式。 */
export type DockSplitPose = {
  readonly columns: string;
  readonly chatWidth: number;
};

/**
 * 将 Chat 的请求宽度限制在普通范围，只有 Chat 和 Main 互让空间。
 *
 * @example
 * ```ts
 * if (plan.split) dockSplitPose(plan.split, 480);
 * ```
 */
export function dockSplitPose(split: DockSplit, requestedWidth: number): DockSplitPose {
  const chatWidth = Math.min(split.chat.max, Math.max(split.chat.min, requestedWidth));
  const gain = chatWidth - split.chat.width;
  const columns = split.tracks.map(({ slot, width }) =>
    `${slot === "chat" ? chatWidth : slot === "stage" ? width - gain : width}px`).join(" ");
  return { columns, chatWidth };
}

const SPLIT_EDGE_ZONE = 8;
const SPLIT_RESTORE_DISTANCE = 144;

/**
 * 由松手时相对于工作区左边缘的指针位置选择专注区域；返回空表示普通分栏。
 * 普通分栏只在对应窗边进入专注。已专注时，反拉达到恢复距离才退出，不改保存的栏宽。
 *
 * @example
 * ```ts
 * if (plan.split) dockSplitFocusOnRelease(plan.split, 4, null); // Main 专注
 * ```
 */
export function dockSplitFocusOnRelease(split: DockSplit, x: number, from: FocusRegion | null): FocusRegion | null {
  if (from !== null) {
    const distance = from === "chat" ? split.width - x : x;
    return distance < SPLIT_RESTORE_DISTANCE ? from : null;
  }
  if (x <= SPLIT_EDGE_ZONE) return "main";
  if (x >= split.width - SPLIT_EDGE_ZONE) return "chat";
  return null;
}
