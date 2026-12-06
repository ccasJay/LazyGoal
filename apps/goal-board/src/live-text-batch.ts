/**
 * 高频流式文本增量的按帧合并缓冲边界。
 *
 * @remarks
 * SSE `assistant_text_delta` 可能逐字符高频到达；每个 delta 直接提交 React 状态会放大重渲染与强制同步布局。
 * 本缓冲在调度帧内把增量提交给调用方：字符串载荷按到达顺序拼接后一次提交，结构化载荷按到达顺序逐项提交；
 * 两种情况都只在本帧内提交一次调度事件。缓冲与状态分离，因此 `clear` 只丢弃未提交增量，不负责重置
 * 调用方已累积的最终态。默认调度在 rAF 后用 50ms 计时器作 watchdog：可见窗口保持帧刷新，隐藏或暂停时仍推进。
 * 本缓冲不产生最终文本真值，只保证提交次数不超过帧率量级且顺序、内容与到达一致。
 *
 * @example
 * ```ts
 * const batcher = createTextBatcher((delta) => setLiveText((current) => (current + delta).slice(-8_000)));
 * batcher.push(text);      // 安排合并；同帧后续 push 一并提交
 * batcher.clear();         // 换阶段清屏时丢弃未提交增量
 * batcher.dispose();       // 流断开时取消已排程帧
 * ```
 */
export interface TextBatcher<TPayload = string> {
  /** 追加一段增量并确保已安排合并帧；同帧内多次调用只产生一次提交。 */
  push(payload: TPayload): void;
  /** 丢弃尚未提交且满足谓词的载荷；来源作废时用它阻止排队帧重建正文。 */
  discard(predicate: (payload: TPayload) => boolean): void;
  /** 立即提交尚未提交的增量；结算边界用它保证尾部不丢。 */
  flush(): void;
  /** 丢弃尚未提交的全部增量；清除后残留排程帧为空操作，不影响新流。 */
  clear(): void;
  /** 取消已排程的合并帧并清空缓冲；仅用于流关闭或组件卸载。 */
  dispose(): void;
}

/** 合并帧调度器契约：返回取消函数，重复取消必须安全。 */
export type TextBatchScheduler = (callback: () => void) => () => void;

/** requestAnimationFrame 与隐藏页计时器的最小调度宿主。 */
export interface FrameSchedulerHost {
  /** 浏览器帧回调；不可用时省略。 */
  readonly requestAnimationFrame?: (callback: (timestamp: number) => void) => number;
  /** 取消未执行的浏览器帧。 */
  readonly cancelAnimationFrame?: (frameId: number) => void;
  /** 创建有界 fallback 计时器。 */
  readonly setTimeout: (callback: () => void, delayMs: number) => FrameSchedulerTimerId;
  /** 取消 fallback 计时器。 */
  readonly clearTimeout: (timerId: FrameSchedulerTimerId) => void;
  /** 读取与 rAF 时间戳同源的单调时钟。 */
  readonly now: () => number;
}

/** 浏览器或 Node 计时器返回的句柄。 */
export type FrameSchedulerTimerId = number | ReturnType<typeof globalThis.setTimeout>;

/** 帧调度回调；`fallback` 表示动画帧没有及时执行。 */
export type FrameSchedulerCallback = (timestamp: number, fallback: boolean) => void;

const FRAME_FALLBACK_DELAY_MS = 50;

function defaultFrameSchedulerHost(): FrameSchedulerHost {
  if (typeof window !== "undefined") {
    return {
      ...(typeof window.requestAnimationFrame === "function" ? {
        requestAnimationFrame: window.requestAnimationFrame.bind(window),
        cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
      } : {}),
      setTimeout: (callback, delayMs) => window.setTimeout(callback, delayMs),
      clearTimeout: (timerId) => {
        if (typeof timerId === "number") window.clearTimeout(timerId);
        else globalThis.clearTimeout(timerId);
      },
      now: () => performance.now(),
    };
  }
  return {
    setTimeout: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
    clearTimeout: (timerId) => globalThis.clearTimeout(timerId),
    now: () => Date.now(),
  };
}

/**
 * 同时安排浏览器帧和短计时器，确保隐藏或被暂停的 WebView 仍会推进流式状态。
 *
 * @remarks
 * 可见页面通常由 rAF 在下一帧完成；若 rAF 未及时回调，计时器接管并把 `fallback` 标为 `true`。
 * 两条路径共享一次性闸门，最多调用一次回调。调用返回的函数可取消尚未运行的两种调度。
 * @param callback - 调度触发时接收单调时间与触发来源。
 * @param host - 浏览器调度宿主；测试可注入可控时钟和帧队列。
 * @returns 取消两种尚未完成的调度。
 * @example
 * ```ts
 * const cancel = scheduleFrameWithFallback((time, fallback) => reveal(time, fallback));
 * ```
 */
export function scheduleFrameWithFallback(
  callback: FrameSchedulerCallback,
  host: FrameSchedulerHost = defaultFrameSchedulerHost(),
): () => void {
  let settled = false;
  let frameId: number | undefined;
  let timerId: FrameSchedulerTimerId | undefined;

  const finish = (timestamp: number, fallback: boolean): void => {
    if (settled) return;
    settled = true;
    if (timerId !== undefined) host.clearTimeout(timerId);
    if (fallback && frameId !== undefined) host.cancelAnimationFrame?.(frameId);
    callback(timestamp, fallback);
  };

  timerId = host.setTimeout(() => finish(host.now(), true), FRAME_FALLBACK_DELAY_MS);
  frameId = host.requestAnimationFrame?.((timestamp) => finish(timestamp, false));

  return () => {
    if (settled) return;
    settled = true;
    if (timerId !== undefined) host.clearTimeout(timerId);
    if (frameId !== undefined) host.cancelAnimationFrame?.(frameId);
  };
}

function defaultScheduler(callback: () => void): () => void {
  return scheduleFrameWithFallback(() => callback());
}

/**
 * 创建按帧合并的增量缓冲。
 *
 * @param apply - 每个合并帧的提交回调；字符串载荷为该帧拼接后的增量，其它载荷按到达顺序逐项回调。
 * @param schedule - 合并帧调度器，默认 rAF/`setTimeout` 退化；测试可注入手动调度器。
 * @returns 按 {@link TextBatcher} 契约封装的缓冲实例。
 */
export function createTextBatcher<TPayload = string>(
  apply: (delta: TPayload) => void,
  schedule: TextBatchScheduler = defaultScheduler,
): TextBatcher<TPayload> {
  let buffered: TPayload[] = [];
  let frame: number | null = null;
  let cancelled: (() => void) | undefined;

  function flush(): void {
    frame = null;
    cancelled = undefined;
    flushPayloads();
  }

  return {
    push(payload: TPayload) {
      buffered.push(payload);
      if (frame === null) {
        frame = Number.POSITIVE_INFINITY;
        cancelled = schedule(flush);
      }
    },
    flush() {
      if (frame !== null) {
        cancelled?.();
        frame = null;
        cancelled = undefined;
      }
      flushPayloads();
    },
    discard(predicate: (payload: TPayload) => boolean) {
      buffered = buffered.filter((payload) => !predicate(payload));
    },
    clear() {
      buffered = [];
    },
    dispose() {
      buffered = [];
      if (frame !== null) {
        cancelled?.();
        frame = null;
        cancelled = undefined;
      }
    },
  };

  function flushPayloads(): void {
    if (buffered.length === 0) return;
    const payloads = buffered;
    buffered = [];
    if (typeof payloads[0] === "string") {
      apply((payloads as readonly string[]).join("") as TPayload);
      return;
    }
    for (const payload of payloads) apply(payload);
  }
}
