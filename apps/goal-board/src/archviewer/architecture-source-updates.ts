import { useEffect, useState } from "react";

import { browserApi } from "../api";

/** 两次源码版本检查之间的间隔。 */
const CHECK_INTERVAL_MS = 5_000;

/** 源码更新检查的当前图版本与刷新状态。 */
export interface ArchitectureSourceUpdatesOptions {
  /** 当前显示图的源码版本；尚无成功扫描结果时为 `undefined`。 */
  readonly graphRevision?: string;
  /** 是否正在重新扫描图；刷新期间暂停检查并取消在途请求。 */
  readonly refreshing: boolean;
}

/**
 * 周期性检查扫描范围的源码版本，判断当前图上是否有待应用的源码修改。
 *
 * @remarks
 * 只在已有成功图且未在刷新时检查，同一时刻最多一个请求。检查结果与当前图的
 * `sourceRevision` 不同即返回 `true` 并暂停后续检查；刷新成功后当前图版本更新，
 * 提示随之消失并立即检查一次。切回可见页面、窗口重新聚焦或刷新成功后立即检查；
 * 检查失败忽略本次结果，保留当前图并在下一次间隔重试。页面卸载或刷新开始时
 * 中止在途请求，旧响应不会覆盖新的比较基准。
 *
 * @param options - 当前图版本与刷新状态。
 * @returns 当前显示的图是否需要重新扫描。
 *
 * @example
 * ```ts
 * const updateAvailable = useArchitectureSourceUpdates({ graphRevision, refreshing });
 * ```
 */
export function useArchitectureSourceUpdates(options: ArchitectureSourceUpdatesOptions): boolean {
  const [latestRevision, setLatestRevision] = useState<string | undefined>(undefined);
  const updateAvailable = options.graphRevision !== undefined
    && latestRevision !== undefined
    && latestRevision !== options.graphRevision;

  useEffect(() => {
    if (options.graphRevision === undefined || options.refreshing || updateAvailable) return;
    let disposed = false;
    let timer: number | undefined;
    let inFlight: AbortController | undefined;

    const check = async () => {
      if (disposed || inFlight !== undefined) return;
      const controller = new AbortController();
      inFlight = controller;
      try {
        const result = await browserApi.readArchitectureSourceRevision(controller.signal);
        if (!disposed && !controller.signal.aborted) setLatestRevision(result.sourceRevision);
      } catch {
        // 检查失败保留当前图，下一次间隔继续重试。
      } finally {
        if (inFlight === controller) inFlight = undefined;
      }
    };

    const schedule = () => {
      timer = window.setTimeout(async () => {
        await check();
        if (!disposed) schedule();
      }, CHECK_INTERVAL_MS);
    };

    void check().finally(() => {
      if (!disposed) schedule();
    });

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void check();
    };
    const onFocus = () => {
      void check();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);

    return () => {
      disposed = true;
      if (timer !== undefined) window.clearTimeout(timer);
      inFlight?.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
    };
  }, [options.graphRevision, options.refreshing, updateAvailable]);

  return updateAvailable;
}
