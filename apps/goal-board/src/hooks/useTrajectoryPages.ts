import { useCallback, useEffect, useRef, useState } from "react";
import type { BrowserTrajectoryPage } from "../../../../packages/web-contracts/src/index";
import { browserApi } from "../api";
import { errorText } from "../trajectory-failure";
import {
  EMPTY_TRAJECTORY_PAGE_WINDOW,
  receiveTrajectoryPage,
  type TrajectoryPageWindow,
} from "../trajectory-page-window";
import {
  REPLACE_TRAJECTORY_PAGE,
  trajectoryPageNavigation,
  trajectoryPageScopeKey,
  trajectoryPageSearch,
  type TrajectoryPageArrival,
  type TrajectoryPageNavigation,
  type TrajectoryPageRequest,
  type TrajectoryPageScope,
} from "../trajectory-page-request";

/**
 * 轨迹分页窗口的读取结果与浏览入口。
 *
 * @remarks
 * 只有当前有效请求会写入这些状态；`committedThroughSequence` 读取最近一次有效响应的水位，
 * 供不随分页重跑的请求复用同一提交边界。
 *
 * @example
 * ```tsx
 * const pages = useTrajectoryPages({ scope, request, onReset, onArrive });
 * ```
 */
export interface TrajectoryPages {
  /** 最近一次有效响应；窗口重置后为 `null`。 */
  readonly page: BrowserTrajectoryPage | null;
  /** 保留的页面窗口与当前浏览位置。 */
  readonly pageWindow: TrajectoryPageWindow;
  /** 当前是否仍在读取有效请求。 */
  readonly loading: boolean;
  /** 当前有效请求的失败说明；被取消的请求不会写入。 */
  readonly error: string | null;
  /** 最近一次有效响应的提交水位；供不随分页重跑的请求读取。 */
  readonly committedThroughSequence: () => number | undefined;
  /** 在已保留的页面之间移动浏览位置，不发起请求。 */
  readonly showPage: (index: number) => void;
}

/** 一次有效响应的写入目标。 */
interface PageResponseWriter {
  readonly pageRef: { current: BrowserTrajectoryPage | null };
  readonly setPage: (page: BrowserTrajectoryPage | null) => void;
  readonly setPageWindow: (update: (current: TrajectoryPageWindow) => TrajectoryPageWindow) => void;
  readonly setLoading: (loading: boolean) => void;
  readonly setError: (error: string | null) => void;
  /** 读取最新的到达回调，避免请求期间回调身份变化影响有效响应。 */
  readonly arrival: { current: (arrival: TrajectoryPageArrival) => void };
}

/** 把有效响应写入页面、窗口与定位回调；已取消的请求不写入任何状态。 */
function applyTrajectoryPage(
  writer: PageResponseWriter,
  next: BrowserTrajectoryPage,
  navigation: TrajectoryPageNavigation,
  signal: AbortSignal,
): void {
  if (signal.aborted) return;
  writer.pageRef.current = next;
  writer.setPage(next);
  writer.setPageWindow(current => receiveTrajectoryPage(current, next, navigation));
  writer.arrival.current({ page: next, navigation });
}

/** 记录有效请求的失败；已取消的请求保持静默。 */
function failTrajectoryPage(writer: PageResponseWriter, reason: unknown, signal: AbortSignal): void {
  if (!signal.aborted) writer.setError(errorText(reason));
}

/** 结束有效请求的加载态；已取消的请求交给下一次请求收尾。 */
function finishTrajectoryPage(writer: PageResponseWriter, signal: AbortSignal): void {
  if (!signal.aborted) writer.setLoading(false);
}

/**
 * 持有轨迹分页窗口，并按请求描述读取页面。
 *
 * @remarks
 * 窗口身份变化时重置为单页并忽略遗留游标；游标请求沿用当前显示的提交水位。成功、失败
 * 与结束处理都只写入当前有效请求，取消后的响应不会改动页面、窗口、加载态或错误。
 *
 * @param options - 窗口身份、本次请求意图与页面侧的重置、到达回调。
 * @returns 有效响应、窗口、加载与失败状态，以及窗口内浏览入口。
 * @example
 * ```tsx
 * const pages = useTrajectoryPages({
 *   scope: { goalId, runId, category, range, executionUnitId, refresh },
 *   request,
 *   onReset: clearPageFocus,
 *   onArrive: applyPageArrival,
 * });
 * ```
 */
export function useTrajectoryPages({
  scope,
  request,
  onReset,
  onArrive,
}: {
  /** 当前浏览窗口的身份。 */
  readonly scope: TrajectoryPageScope;
  /** 下一次读取的意图；窗口身份变化时会被替换请求取代。 */
  readonly request: TrajectoryPageRequest;
  /** 窗口被重置时清理页面侧定位状态。 */
  readonly onReset: () => void;
  /** 有效响应到达时交给页面处理定位与详情。 */
  readonly onArrive: (arrival: TrajectoryPageArrival) => void;
}): TrajectoryPages {
  const [page, setPage] = useState<BrowserTrajectoryPage | null>(null);
  const [pageWindow, setPageWindow] = useState<TrajectoryPageWindow>(EMPTY_TRAJECTORY_PAGE_WINDOW);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pageRef = useRef<BrowserTrajectoryPage | null>(null);
  const scopeKeyRef = useRef<string | null>(null);
  const latestScope = useRef(scope);
  const callbacks = useRef({ onReset, onArrive });
  latestScope.current = scope;
  callbacks.current = { onReset, onArrive };

  const scopeKey = trajectoryPageScopeKey(scope);

  useEffect(() => {
    const current = latestScope.current;
    const controller = new AbortController();
    const scopeChanged = scopeKeyRef.current !== scopeKey;
    if (scopeChanged) {
      scopeKeyRef.current = scopeKey;
      pageRef.current = null;
      setPage(null);
      setPageWindow(EMPTY_TRAJECTORY_PAGE_WINDOW);
      callbacks.current.onReset();
    }
    const effective = scopeChanged ? REPLACE_TRAJECTORY_PAGE : request;
    const writer: PageResponseWriter = {
      pageRef,
      setPage,
      setPageWindow,
      setLoading,
      setError,
      arrival: { current: arrival => callbacks.current.onArrive(arrival) },
    };
    setLoading(true);
    setError(null);
    void browserApi
      .trajectory(current.goalId, trajectoryPageSearch(current, effective, pageRef.current?.committedThroughSequence), controller.signal)
      .then(next => applyTrajectoryPage(writer, next, trajectoryPageNavigation(effective), controller.signal))
      .catch(reason => failTrajectoryPage(writer, reason, controller.signal))
      .finally(() => finishTrajectoryPage(writer, controller.signal));
    return () => controller.abort();
  }, [scopeKey, request]);

  const committedThroughSequence = useCallback(() => pageRef.current?.committedThroughSequence, []);

  const showPage = useCallback((index: number) => {
    setPageWindow(current => ({ ...current, viewIndex: Math.max(0, Math.min(current.pages.length - 1, index)) }));
  }, []);

  return { page, pageWindow, loading, error, committedThroughSequence, showPage };
}
