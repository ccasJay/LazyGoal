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
    // 先保住所有可交互栏的下限，按从左往右的顺序分配偏好，Main 取剩余。
    const usable = width - (slots.length - 1) * gap;
    let roomAboveMinimum = Math.max(0, usable - fluidMin
      - fixed.reduce((total, slot) => total + limits(slot).min, 0));
    const occupied: Partial<Record<DockColumn | "details", number>> = {};
    for (const slot of fixed) {
      const { min, max, target } = limits(slot);
      const size = Math.min(min + roomAboveMinimum, max, Math.max(min, target));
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
      split = { width, gap, tracks, origin: left + gap / 2, chat: boundaries.chat };
    }
  }
  return { room, open, detailsSize, detailsLimit, boundaries, split, areas: `"${slots.join(" ")}"`, columns: sizes, hasStage: slots.includes("stage") };
}

/** 当前窗口中 Chat / Main 共用边界的原始几何；起拖后冻结直到提交或取消。 */
type DockSplit = {
  readonly width: number;
  readonly gap: number;
  readonly tracks: readonly { readonly slot: DockSlot; readonly width: number }[];
  /** Chat 左边缘加右侧接缝半宽；用于计算分隔线中心。 */
  readonly origin: number;
  readonly chat: DockColumnBoundary;
};

/** 共享边界的实时布局；预览不更改任何偏好或停靠开关。 */
export type DockSplitPose = {
  readonly columns: string;
  readonly gap: number;
  readonly x: number;
  readonly chatWidth: number;
  /** 非空时另一侧进入不可交互的收纳预览。 */
  readonly focus: FocusRegion | null;
  readonly full: boolean;
};

const SPLIT_OVERSHOOT = 32;
const SPLIT_EDGE_ZONE = 8;
const SPLIT_RESTORE_DISTANCE = 144;

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * 由分隔线位置计算普通互让或专注预览。同一位置始终得到同一布局，反拖没有门槛循环。
 *
 * @remarks
 * 普通态只在 Chat 与 Main 之间分配宽度。继续越过普通墙 32px 才收纳其他栏，至窗口边缘达
 * 专注态；从已专注边缘向内则反向打开原分栏，不产生新宽度偏好。
 * @example
 * ```ts
 * if (plan.split) const pose = dockSplitPose(plan.split, x, null);
 * ```
 */
export function dockSplitPose(split: DockSplit, x: number, from: FocusRegion | null): DockSplitPose {
  const low = split.origin + split.chat.min;
  const high = split.origin + split.chat.max;
  let focus: FocusRegion | null = from;
  let amount = 0;
  // 以原始分栏为恢复目标，不用窄窗或专注时的宽度覆盖它。
  const chatWidth = from === null ? between(x - split.origin, split.chat.min, split.chat.max) : split.chat.width;
  if (from !== null) {
    const distance = from === "chat" ? split.width - x : x;
    amount = 1 - between(distance / SPLIT_RESTORE_DISTANCE, 0, 1);
  } else if (x > high + SPLIT_OVERSHOOT) {
    focus = "chat";
    amount = between((x - high - SPLIT_OVERSHOOT) / Math.max(1, split.width - SPLIT_EDGE_ZONE - high - SPLIT_OVERSHOOT), 0, 1);
  } else if (x < low - SPLIT_OVERSHOOT) {
    focus = "main";
    amount = between((low - SPLIT_OVERSHOOT - x) / Math.max(1, low - SPLIT_OVERSHOOT - SPLIT_EDGE_ZONE), 0, 1);
  }
  // 固定原网格槽位以保持分隔线和面板实例，并把空出的宽度全部交给专注目标。
  const gap = split.gap * (1 - amount);
  const target = focus === "chat" ? "chat" : "stage";
  const gain = chatWidth - split.chat.width;
  let position = 0;
  const sizes = split.tracks.map(({ slot, width }) => {
    const ordinary = slot === "chat" ? chatWidth : slot === "stage" ? width - gain : width;
    const adjusted = (1 - amount) * ordinary + (slot === target ? amount * split.width : 0);
    return adjusted;
  });
  for (let i = 0; i < split.tracks.length; i++) {
    position += sizes[i]!;
    if (split.tracks[i]!.slot === "chat") { position += gap / 2; break; }
    position += gap;
  }
  return { columns: sizes.map(size => `${size}px`).join(" "), gap, x: position, chatWidth,
    focus: amount > 0 ? focus : null, full: amount === 1 };
}
