import { useEffect, useRef, useState } from "react";

import type { BrowserArchitectureSourceRevision } from "../../../../packages/web-contracts/src/index";

/** 两次源码版本检查之间的间隔。 */
const CHECK_INTERVAL_MS = 5_000;

/** 源码更新检查的当前图版本、加载标识与刷新状态。 */
export interface ArchitectureSourceUpdatesOptions {
  /** 读取当前 Goal 执行目录的源码版本；随 Goal 切换替换。 */
  readonly readSourceRevision: (signal?: AbortSignal) => Promise<BrowserArchitectureSourceRevision>;
  /** 当前显示图的源码版本；尚无成功扫描结果时为 `undefined`。 */
  readonly graphRevision?: string;
  /** 当前成功图对应的加载标识；尚无成功结果时为 `undefined`。 */
  readonly loadId?: number;
  /** 是否正在重新扫描图；刷新期间暂停检查并取消在途请求。 */
  readonly refreshing: boolean;
}

interface SourceRevisionCheck {
  /** 发起检查时的成功加载标识。 */
  readonly loadId: number;
  readonly sourceRevision: string;
}

/**
 * 周期性检查扫描范围的源码版本，判断当前图上是否有待应用的源码修改。
 *
 * @remarks
 * 只在已有成功图且未在刷新时检查，同一时刻最多一个请求。每次检查结果绑定到发起
 * 检查时的加载标识：只有当前加载对应的结果参与比较，新图加载后旧结果立即失效并
 * 立即检查一次。结果与当前图的 `sourceRevision` 不同即返回 `true` 并暂停后续检查。
 * 切回可见页面、窗口重新聚焦或刷新成功后立即检查；检查失败忽略本次结果，保留
 * 当前图并在下一次间隔重试。页面卸载或刷新开始时中止在途请求，迟到的旧响应不会
 * 影响新的比较基准。
 *
 * @param options - 当前图版本、加载标识与刷新状态。
 * @returns 当前显示的图是否需要重新扫描。
 *
 * @example
 * ```ts
 * const updateAvailable = useArchitectureSourceUpdates({ graphRevision, loadId, refreshing });
 * ```
 */
export function useArchitectureSourceUpdates(options: ArchitectureSourceUpdatesOptions): boolean {
  const [checkResult, setCheckResult] = useState<SourceRevisionCheck | undefined>(undefined);
  const updateAvailable = options.loadId !== undefined
    && options.graphRevision !== undefined
    && checkResult !== undefined
    && checkResult.loadId === options.loadId
    && checkResult.sourceRevision !== options.graphRevision;

  const readSourceRevisionRef = useRef(options.readSourceRevision);
  useEffect(() => {
    readSourceRevisionRef.current = options.readSourceRevision;
  });

  useEffect(() => {
    if (options.loadId === undefined || options.graphRevision === undefined || options.refreshing) return;
    if (updateAvailable) return;
    const loadId = options.loadId;
    let disposed = false;
    let timer: number | undefined;
    let inFlight: AbortController | undefined;

    const check = async () => {
      if (disposed || inFlight !== undefined) return;
      const controller = new AbortController();
      inFlight = controller;
      try {
        const result = await readSourceRevisionRef.current(controller.signal);
        if (!disposed && !controller.signal.aborted) {
          setCheckResult({ loadId, sourceRevision: result.sourceRevision });
        }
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
  }, [options.graphRevision, options.loadId, options.refreshing, updateAvailable]);

  return updateAvailable;
}
