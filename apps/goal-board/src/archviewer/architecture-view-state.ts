import type { ArchitectureSelection } from "./architecture-graph";
import { workspacePreferenceKey } from "../workspace-preferences";

/** ArchViewer 浏览记录 Cookie 名称前缀；与工作区布局偏好分开保存。 */
export const ARCHITECTURE_VIEW_PREFERENCE_PREFIX = "lazygoal_archviewer_";

/** 手动缩放允许的最小倍率。 */
export const ARCHITECTURE_MIN_ZOOM = 0.3;

/** Fit to canvas 保留节点内容的可读性；超过视口的部分继续通过平移查看。 */
export const ARCHITECTURE_MIN_FIT_ZOOM = 0.75;

/**
 * 计算 Fit to canvas 采用的倍率；可用空间不含画布留白。
 *
 * @returns 空间或图尺寸不可用时返回 `undefined`；否则在可读下限和 100% 之间。
 * @example
 * ```ts
 * fitArchitectureZoom(360, 500, 2000, 400); // 0.75
 * ```
 */
export function fitArchitectureZoom(
  width: number,
  height: number,
  graphWidth: number,
  graphHeight: number,
): number | undefined {
  if (width <= 0 || height <= 0 || graphWidth <= 0 || graphHeight <= 0) return undefined;
  return Math.max(ARCHITECTURE_MIN_FIT_ZOOM, Math.min(width / graphWidth, height / graphHeight, 1));
}


/** 画布允许的最大缩放。 */
export const ARCHITECTURE_MAX_ZOOM = 2;

/** 单次缩放操作的步长。 */
export const ARCHITECTURE_ZOOM_STEP = 0.1;

/**
 * 可跨会话恢复的 Architecture 浏览现场。
 *
 * @remarks
 * 记录只描述浏览位置：当前层级、选择、缩放、箭头开关与画布滚动偏移。
 * 图数据、源码与预览弹窗仍由各自入口重新加载，不进入这份记录。
 * 记录按工作区根目录隔离，不同 worktree 或不同项目互不覆盖。
 *
 * @example
 * ```ts
 * const state: ArchitectureViewState = {
 *   scopeId: "packages/runtime",
 *   selection: { kind: "connection", key: "a.ts->b.ts" },
 *   zoom: 1.2,
 *   showArrows: false,
 *   scrollLeft: 240,
 *   scrollTop: 180,
 * };
 * ```
 */
export interface ArchitectureViewState {
  /** 当前层级节点 `id`；工作区概览为 `null`。 */
  readonly scopeId: string | null;
  /** 当前节点或连线选择；未选择时为 `null`。 */
  readonly selection: ArchitectureSelection;
  /** 画布缩放比例；有限、正数且不超过 `ARCHITECTURE_MAX_ZOOM`。可恢复此前保存的低倍率。 */
  readonly zoom: number;
  /** 是否显示同层依赖箭头。 */
  readonly showArrows: boolean;
  /** 画布横向滚动偏移；读取时按实际画布边界收敛。 */
  readonly scrollLeft: number;
  /** 画布纵向滚动偏移；读取时按实际画布边界收敛。 */
  readonly scrollTop: number;
}

/**
 * 一份浏览记录的解码结果。
 *
 * @remarks
 * `absent` 表示该工作区从未保存过记录；`invalid` 表示存储内容缺失字段、
 * 类型不符或数值越界。解码不做默认填充，也不尝试部分恢复。
 *
 * @example
 * ```ts
 * const decoded = decodeArchitectureViewState(readCookie(name));
 * ```
 */
export type ArchitectureViewStateDecode =
  | { readonly kind: "absent" }
  | { readonly kind: "valid"; readonly value: ArchitectureViewState }
  | { readonly kind: "invalid"; readonly reason: string };

/**
 * 由工作区根目录派生浏览记录 Cookie 名称。
 *
 * @param workspaceRoot - 服务端报告的当前工作区根目录。
 * @returns 只包含稳定短键的 Cookie 名称。
 *
 * @example
 * ```ts
 * architectureViewPreferenceCookieName("/repo"); // "lazygoal_archviewer_1x2y3z"
 * ```
 */
export function architectureViewPreferenceCookieName(workspaceRoot: string): string {
  return `${ARCHITECTURE_VIEW_PREFERENCE_PREFIX}${workspacePreferenceKey(workspaceRoot)}`;
}

/**
 * 编码浏览现场，供 Cookie 保存。
 *
 * @param state - 当前画布浏览位置。
 * @returns 可直接写入 Cookie 的编码值。
 *
 * @example
 * ```ts
 * document.cookie = `${name}=${encodeArchitectureViewState(state)}; path=/`;
 * ```
 */
export function encodeArchitectureViewState(state: ArchitectureViewState): string {
  return encodeURIComponent(JSON.stringify(state));
}

/**
 * 解码并校验存储中的浏览现场。
 *
 * @remarks
 * Cookie 是界面侧唯一的运行时校验边界：内容可能缺失、被截断或被修改。
 * 任何不满足契约的记录都返回 `invalid`。选择必须精确匹配节点或连线形状；
 * 缩放与滚动偏移必须是有限数值，缩放还必须为正数且不超过最大倍率。
 * 恢复已保存的低倍率时保留原值。
 *
 * @param raw - Cookie 原始值；缺失时传 `undefined`。
 * @returns 解码结果。
 *
 * @example
 * ```ts
 * if (decodeArchitectureViewState(raw).kind === "invalid") useDefaultCanvas();
 * ```
 */
export function decodeArchitectureViewState(raw: string | undefined): ArchitectureViewStateDecode {
  if (raw === undefined || raw.length === 0) return { kind: "absent" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeURIComponent(raw));
  } catch {
    return { kind: "invalid", reason: "unreadable" };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { kind: "invalid", reason: "not-an-object" };
  }
  const record = parsed as Record<string, unknown>;

  const scopeId = record.scopeId;
  if (scopeId !== null && (typeof scopeId !== "string" || scopeId.length === 0)) {
    return { kind: "invalid", reason: "scope" };
  }

  const selection = decodeSelection(record.selection);
  if (selection === undefined) return { kind: "invalid", reason: "selection" };

  const zoom = record.zoom;
  if (
    typeof zoom !== "number"
    || !Number.isFinite(zoom)
    || zoom <= 0
    || zoom > ARCHITECTURE_MAX_ZOOM
  ) {
    return { kind: "invalid", reason: "zoom" };
  }

  if (typeof record.showArrows !== "boolean") {
    return { kind: "invalid", reason: "show-arrows" };
  }

  const scrollLeft = record.scrollLeft;
  const scrollTop = record.scrollTop;
  if (!isScrollOffset(scrollLeft) || !isScrollOffset(scrollTop)) {
    return { kind: "invalid", reason: "scroll" };
  }

  return {
    kind: "valid",
    value: {
      scopeId,
      selection,
      zoom,
      showArrows: record.showArrows,
      scrollLeft,
      scrollTop,
    },
  };
}

/**
 * 计算放大一步后的倍率。
 *
 * @remarks
 * 从浏览记录恢复的低倍率继续放大时，以当前实际倍率为起点增加一个步长，
 * 不会先跳回手动缩放下限。结果不超过 `ARCHITECTURE_MAX_ZOOM`。
 *
 * @param current - 当前倍率。
 * @returns 放大一个步长后的倍率。
 *
 * @example
 * ```ts
 * increaseZoom(0.05); // 0.15
 * ```
 */
export function increaseZoom(current: number): number {
  return Math.min(current + ARCHITECTURE_ZOOM_STEP, ARCHITECTURE_MAX_ZOOM);
}

/**
 * 计算缩小一步后的倍率。
 *
 * @remarks
 * 从正常倍率缩小时最低停在 `ARCHITECTURE_MIN_ZOOM`。若当前恢复的倍率已经低于下限，
 * 继续缩小保持当前倍率，不向 30% 回跳。
 *
 * @param current - 当前倍率。
 * @returns 缩小一个步长后的倍率，或当前倍率。
 *
 * @example
 * ```ts
 * decreaseZoom(1); // 0.9
 * decreaseZoom(0.05); // 0.05
 * ```
 */
export function decreaseZoom(current: number): number {
  if (current <= ARCHITECTURE_MIN_ZOOM) return current;
  return Math.max(current - ARCHITECTURE_ZOOM_STEP, ARCHITECTURE_MIN_ZOOM);
}

/**
 * 格式化工具栏中的缩放百分比。
 *
 * @remarks
 * 低于 10% 的倍率保留一位小数，便于显示从浏览记录恢复的低倍率；
 * 其余倍率继续显示整数百分比。
 *
 * @param zoom - 当前倍率。
 * @returns 供工具栏显示的百分比文本。
 *
 * @example
 * ```ts
 * formatZoomPercent(0.068); // "6.8%"
 * formatZoomPercent(0.42); // "42%"
 * ```
 */
export function formatZoomPercent(zoom: number): string {
  const percent = zoom * 100;
  return percent < 10 ? `${percent.toFixed(1)}%` : `${Math.round(percent)}%`;
}

function decodeSelection(value: unknown): ArchitectureSelection | undefined {
  if (value === null) return null;
  if (typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  if (record.kind === "node") {
    return typeof record.nodeId === "string" && record.nodeId.length > 0
      ? { kind: "node", nodeId: record.nodeId }
      : undefined;
  }
  if (record.kind === "connection") {
    return typeof record.key === "string" && record.key.length > 0
      ? { kind: "connection", key: record.key }
      : undefined;
  }
  return undefined;
}

function isScrollOffset(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
