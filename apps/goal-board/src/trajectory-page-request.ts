import type { BrowserTrajectoryPage } from "../../../packages/web-contracts/src/index";

/**
 * 从 Activity 打开同一 Run 的执行单元或固定水位内的确切事件。
 *
 * @remarks
 * 程序子调用定位到记录序号，而不是从子执行单元的名称推断关系。
 *
 * @example
 * ```ts
 * const target: TrajectoryJump = { runId: "run-1", sequence: 7, watermark: 18 };
 * ```
 */
export type TrajectoryJump = { readonly runId: string } & (
  | { readonly executionUnitId: string }
  | { readonly sequence: number; readonly watermark: number }
);
export type TrajectoryTarget = TrajectoryJump & { readonly nonce: number };

/**
 * 轨迹浏览窗口的身份。
 *
 * @remarks
 * 任一字段变化都视为新的查询：窗口被重置为单页，且不会沿用上一次的游标。
 *
 * @example
 * ```ts
 * const scope: TrajectoryPageScope = { ...current, category: "decision" };
 * ```
 */
export type TrajectoryPageScope = {
  /** 目标 Goal 标识。 */
  readonly goalId: string;
  /** 当前浏览的 Run 标识。 */
  readonly runId: string;
  /** 事件分类筛选；“All events” 表示不筛选。 */
  readonly category: string;
  /** 时间线选中的提交序号范围。 */
  readonly range: readonly [number, number] | null;
  /** 执行单元筛选；只在从执行单元跳入时存在。 */
  readonly executionUnitId: string | undefined;
  /** 从已提交活动定位时，沿用该预览的可见水位。 */
  readonly watermark?: number;
  /** 刷新代次；重试时递增以重新读取同一窗口。 */
  readonly refresh: number;
};

/**
 * 一次轨迹页读取的意图。
 *
 * @remarks
 * `replace` 替换整个窗口；`prepend` 与 `append` 携带游标并沿用当前提交水位。请求描述
 * 同时决定查询参数与窗口写入方式，两者不会各自漂移。
 *
 * @example
 * ```ts
 * setRequest({ kind: "prepend", cursor: earlierCursor });
 * ```
 */
export type TrajectoryPageRequest =
  | { readonly kind: "replace" }
  | { readonly kind: "prepend"; readonly cursor: string }
  | { readonly kind: "append"; readonly cursor: string };

/** 一次响应写入窗口的方向，与请求意图同名。 */
export type TrajectoryPageNavigation = TrajectoryPageRequest["kind"];

/** 一次有效响应及其写入窗口的方向。 */
export interface TrajectoryPageArrival {
  /** 服务端返回的轨迹页。 */
  readonly page: BrowserTrajectoryPage;
  /** 该页写入窗口的方向。 */
  readonly navigation: TrajectoryPageNavigation;
}

/** 用当前窗口替换分页视图的请求。 */
export const REPLACE_TRAJECTORY_PAGE: TrajectoryPageRequest = { kind: "replace" };

/**
 * 计算窗口身份键。
 *
 * @param scope - 当前窗口身份。
 * @returns 内容相同则相等、任一字段变化则不同的键。
 * @example
 * ```ts
 * if (scopeKeyRef.current !== trajectoryPageScopeKey(scope)) resetWindow();
 * ```
 */
export function trajectoryPageScopeKey(scope: TrajectoryPageScope): string {
  return JSON.stringify([
    scope.goalId,
    scope.runId,
    scope.category,
    scope.range,
    scope.executionUnitId,
    scope.watermark,
    scope.refresh,
  ]);
}

/**
 * 请求意图对应的窗口写入方向。
 *
 * @param request - 本次读取的请求描述。
 * @returns 传给 `receiveTrajectoryPage` 的方向。
 * @example
 * ```ts
 * const navigation = trajectoryPageNavigation(request);
 * ```
 */
export function trajectoryPageNavigation(request: TrajectoryPageRequest): TrajectoryPageNavigation {
  return request.kind;
}

/**
 * 组装一次轨迹页请求的查询参数。
 *
 * @remarks
 * 替换请求只带窗口身份；游标请求额外带游标、方向与当前已显示窗口的提交水位，避免
 * 翻页期间的新提交混入正在浏览的历史。
 *
 * @param scope - 窗口身份：Run、分类、范围与执行单元。
 * @param request - 替换窗口或带游标的前后翻页。
 * @param watermark - 当前已显示窗口的提交水位；游标请求沿用它。
 * @returns 可直接交给 `browserApi.trajectory` 的查询参数。
 * @example
 * ```ts
 * const params = trajectoryPageSearch(scope, { kind: "append", cursor }, committedThroughSequence);
 * ```
 */
export function trajectoryPageSearch(
  scope: TrajectoryPageScope,
  request: TrajectoryPageRequest,
  watermark: number | undefined,
): URLSearchParams {
  const params = new URLSearchParams({ runId: scope.runId });
  if (scope.category !== "All events") params.set("category", scope.category);
  if (scope.range !== null) {
    params.set("fromSequence", String(scope.range[0]));
    params.set("toSequence", String(scope.range[1]));
  }
  if (scope.executionUnitId !== undefined) params.set("executionUnitId", scope.executionUnitId);
  if (request.kind === "replace") {
    if (scope.watermark !== undefined) params.set("watermark", String(scope.watermark));
    return params;
  }
  params.set("cursor", request.cursor);
  params.set("direction", request.kind === "prepend" ? "backward" : "forward");
  if (watermark !== undefined) params.set("watermark", String(watermark));
  return params;
}
