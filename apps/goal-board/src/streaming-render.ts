import type { BrowserRunStatus } from "../../../packages/web-contracts/src/index";

/**
 * 流式正文的有界按来源渲染状态。
 *
 * @remarks
 * 临时正文按 Runtime 正文来源键独立累积，不再由一条全局字符串承载：换源时旧来源
 * 保留自己的正文，新来源单独累积，因此不同调用／块的正文不会接在同一条尾部。
 * 每个来源的正文有界，超出上限时显式标记截断而不是丢弃开头。整块响应与从存储恢复
 * 的正式消息不经过本状态。
 */

/** 单个来源的临时正文或公开思考流。 */
export interface LivePreviewSource {
  /** Runtime 正文或推理来源键；同一块的所有增量累积到同一条内容。 */
  readonly sourceKey: string;
  /** 所属 Run 身份。 */
  readonly runId: string;
  /** 来源通道；省略时按普通公开正文 `"text"` 处理，`"reasoning"` 不进入正式正文投影。 */
  readonly channel?: "text" | "reasoning";
  /** 所属的真实执行单元；用于将公开思考流按事件流顺序与同单元工具/活动对齐。 */
  readonly executionUnitId?: string;
  /** 已累积的公开正文或思考文本；超过上限时保留前缀。 */
  readonly content: string;
  /**
   * 已接纳的未截断正文总长度（UTF-16 code unit）。
   *
   * @remarks
   * 位置判定以此为准，因此公开投影截断不会让后续增量被误判为重复或跳跃。
   */
  readonly acceptedLength: number;
  /** 最近一次接纳增量的订阅游标；`0` 表示尚无游标事实。 */
  readonly cursor: number;
  /** 该来源的可见正文是否已被截断；截断后不再追加正文。 */
  readonly truncated: boolean;
}

/**
 * 按来源索引的临时正文状态。
 *
 * @remarks
 * 状态只保留最近打开的有限来源；更早的来源在结算后被释放。
 */
export interface LivePreviewState {
  /** 按开启顺序排列的临时正文来源。 */
  readonly sources: readonly LivePreviewSource[];
}

/** 一段到达的公开正文或公开思考增量。 */
export interface TextDeltaInput {
  /** Runtime 正文或推理来源键。 */
  readonly sourceKey: string;
  /** 所属 Run 身份。 */
  readonly runId: string;
  /** 来源通道；省略时按普通公开正文 `"text"` 处理。 */
  readonly channel?: "text" | "reasoning";
  /** 所属的真实执行单元；缺失时不推断。 */
  readonly executionUnitId?: string;
  /** 本次增量的公开文本。 */
  readonly text: string;
  /** 本次正文在未截断块正文中的起始位置（UTF-16 code unit）。 */
  readonly startOffset: number;
  /** 本次增量的订阅游标；`0` 表示未知。 */
  readonly cursor: number;
  /** 发布侧是否已截断本次正文。 */
  readonly truncated: boolean;
}

/**
 * 增量接纳结果。
 *
 * @remarks
 * `ignored` 表示未见来源从非零位置开始；`duplicate` 表示游标或区间已经处理；
 * `gap` 表示已接纳来源出现位置跳跃或部分重叠，调用方需要结束当前观察并重新同步。
 */
export type TextDeltaOutcome = "applied" | "ignored" | "duplicate" | "gap";

/** 同时保留的临时正文来源上限。 */
export const MAX_LIVE_PREVIEW_SOURCES = 4;
/** 同时保留的公开思考来源上限；多步工具调用期间保留各步思考以维持事件流顺序。 */
export const MAX_LIVE_REASONING_SOURCES = 16;
/** 单个来源的公开正文上限（UTF-16 code unit）。 */
export const MAX_LIVE_PREVIEW_LENGTH = 64_000;

/**
 * 判断异步状态读取完成后，是否可以丢弃实时正文投影。
 *
 * @param input - 读取期间正文来源、增量和接收版本是否变化。
 * @returns 只有读取期间没有新的或待处理正文，且当前没有同 Run 实时来源时才返回 `true`。
 * @example
 * ```ts
 * canResetLivePreviewAfterSync({
 *   textRevisionAtReadStart: 4, currentTextRevision: 4, hasPendingText: false, hasLiveSource: false,
 * });
 * ```
 */
export function canResetLivePreviewAfterSync(input: {
  readonly textRevisionAtReadStart: number;
  readonly currentTextRevision: number;
  readonly hasPendingText: boolean;
  readonly hasLiveSource: boolean;
}): boolean {
  return input.textRevisionAtReadStart === input.currentTextRevision
    && !input.hasPendingText
    && !input.hasLiveSource;
}

/**
 * 判断 Activity 刷新能否清理当前 Run 的临时正文。
 *
 * @remarks
 * 调用方必须传入刚从控制状态读取的 Run 状态，不能使用触发异步 Activity 请求时捕获的旧闭包值。
 * 同一 Run 的公开正文在运行、等待或成功结算后仍可读；正式消息按来源接管，不因无关消息刷新而清空。
 * @param input - 最新 Run 身份与状态、当前预览来源，以及成功结算追赶状态。
 * @returns 当前预览仍由实时展示拥有时返回 `true`。
 * @example
 * ```ts
 * shouldPreserveLivePreviewOnActivityRefresh({
 *   currentRun: { runId: "run-1", status: "running" },
 *   sources: [{ sourceKey: "model_text:call-1:0", runId: "run-1", content: "Hi", acceptedLength: 2, cursor: 1, truncated: false }],
 *   pendingSources: [],
 *   terminalRevealActive: false,
 * });
 * ```
 */
export function shouldPreserveLivePreviewOnActivityRefresh(input: {
  readonly currentRun: { readonly runId: string; readonly status: BrowserRunStatus } | undefined;
  readonly sources: readonly LivePreviewSource[];
  readonly pendingSources: readonly { readonly sourceKey: string; readonly runId: string }[];
  readonly terminalRevealActive: boolean;
}): boolean {
  const currentRun = input.currentRun;
  if (currentRun === undefined) return false;
  if (input.terminalRevealActive) return true;
  return (currentRun.status === "running" || currentRun.status === "waiting" || currentRun.status === "completed")
    && (input.sources.some((source) => source.runId === currentRun.runId)
      || input.pendingSources.some((source) => source.runId === currentRun.runId));
}

/**
 * 创建空的临时正文状态。
 *
 * @returns 没有任何来源的初始状态。
 * @example
 * ```ts
 * createLivePreviewState();
 * ```
 */
export function createLivePreviewState(): LivePreviewState {
  return { sources: [] };
}

/**
 * 打开一个来源。
 *
 * @remarks
 * 同一来源重复打开只更新其 Run 身份；来源数超出上限时释放最早的来源。
 *
 * @param state - 当前状态。
 * @param source - 来源身份。
 * @returns 更新后的状态。
 * @example
 * ```ts
 * openSource(state, { sourceKey: "model_text:call-1:0", runId: "run-1" });
 * ```
 */
export function openSource(
  state: LivePreviewState,
  source: { readonly sourceKey: string; readonly runId: string },
): LivePreviewState {
  const existing = state.sources.find((item) => item.sourceKey === source.sourceKey);
  if (existing !== undefined) {
    return {
      sources: state.sources.map((item) => item.sourceKey === source.sourceKey
        ? { ...item, runId: source.runId }
        : item),
    };
  }
  const next: LivePreviewSource = {
    sourceKey: source.sourceKey,
    runId: source.runId,
    content: "",
    acceptedLength: 0,
    cursor: 0,
    truncated: false,
  };
  return { sources: [...state.sources, next].slice(-MAX_LIVE_PREVIEW_SOURCES) };
}

/**
 * 接纳一段来源增量。
 *
 * @remarks
 * 未见来源只由位置 `0` 开启；已有来源按块内下一位置追加。已处理游标或完整重复
 * 区间直接忽略；位置跳跃与部分重叠报告 `gap`，由调用方结束当前观察。来源可见正文
 * 一旦截断就不再追加，后续分片不会重建它。
 *
 * @param state - 当前状态。
 * @param delta - 增量与其来源身份、块内位置和游标。
 * @returns 更新后的状态与接纳结果。
 * @example
 * ```ts
 * const { state: next } = applyTextDelta(state, {
 *   sourceKey: "model_text:call-1:0", runId: "run-1", text: "hi", startOffset: 0, cursor: 3, truncated: false,
 * });
 * ```
 */
export function applyTextDelta(
  state: LivePreviewState,
  delta: TextDeltaInput,
): { readonly state: LivePreviewState; readonly outcome: TextDeltaOutcome } {
  const existing = state.sources.find((item) => item.sourceKey === delta.sourceKey);
  if (existing === undefined) return openFromDelta(state, delta);
  if (existing.truncated) return { state, outcome: "ignored" };
  if (isProcessedCursor(existing, delta)) return { state, outcome: "duplicate" };
  const end = delta.startOffset + delta.text.length;
  if (end <= existing.acceptedLength) return { state, outcome: "duplicate" };
  if (delta.startOffset !== existing.acceptedLength) return { state, outcome: "gap" };
  return { state: appendToExisting(state, existing, delta, end), outcome: "applied" };
}

/**
 * 判断未知来源的非零偏移是否需要先读取已保存正文前缀。
 *
 * @remarks
 * 迟到订阅不能凭空补造缺失前缀；但已作废、已接管或被容量淘汰的来源，其迟到分片应忽略，
 * 不应重复触发恢复读取。
 * @param state - 当前连接已接纳的实时正文。
 * @param delta - 新到达的正文分片。
 * @param retiredSourceKeys - 已明确结束展示生命周期的来源身份。
 * @returns 只有来源未知、偏移非零且未退役时返回 `true`。
 * @example
 * ```ts
 * needsTextSourceCheckpoint(state, delta, retiredSourceKeys);
 * ```
 */
export function needsTextSourceCheckpoint(
  state: LivePreviewState,
  delta: TextDeltaInput,
  retiredSourceKeys: ReadonlySet<string>,
): boolean {
  return delta.startOffset > 0
    && readSource(state, delta.sourceKey) === undefined
    && !retiredSourceKeys.has(delta.sourceKey);
}


/**
 * 用已保存的同 Run、同来源前缀恢复一段已观察到的非零偏移增量。
 *
 * @param checkpoint - Activity 或已提交推送的正文前缀。
 * @param delta - 缺少正文前缀的真实增量。
 * @returns 可直接呈现的前缀及尚未覆盖的增量尾部；检查点不匹配或仍不足时不恢复。
 */
export function resumeTextFromCheckpoint(
  checkpoint: { readonly sourceKey: string; readonly runId: string; readonly content: string; readonly truncated: boolean },
  delta: TextDeltaInput,
): { readonly prefix: TextDeltaInput; readonly suffix?: TextDeltaInput } | undefined {
  if (checkpoint.runId !== delta.runId || checkpoint.sourceKey !== delta.sourceKey
    || delta.startOffset === 0 || checkpoint.content.length < delta.startOffset) return undefined;
  const overlap = checkpoint.content.length - delta.startOffset;
  if (checkpoint.content.slice(delta.startOffset, delta.startOffset + delta.text.length) !== delta.text.slice(0, overlap)) {
    return undefined;
  }
  return {
    prefix: {
      sourceKey: checkpoint.sourceKey, runId: checkpoint.runId, text: checkpoint.content,
      startOffset: 0, cursor: 0, truncated: checkpoint.truncated,
    },
    ...(!checkpoint.truncated && overlap < delta.text.length
      ? { suffix: { ...delta, text: delta.text.slice(overlap), startOffset: checkpoint.content.length } }
      : {}),
  };
}

function boundSources(sources: readonly LivePreviewSource[]): readonly LivePreviewSource[] {
  const texts = sources.filter((item) => (item.channel ?? "text") === "text");
  const reasonings = sources.filter((item) => item.channel === "reasoning");
  if (texts.length <= MAX_LIVE_PREVIEW_SOURCES && reasonings.length <= MAX_LIVE_REASONING_SOURCES) {
    return sources;
  }
  const keptTextKeys = new Set(texts.slice(-MAX_LIVE_PREVIEW_SOURCES).map((item) => item.sourceKey));
  const keptReasoningKeys = new Set(reasonings.slice(-MAX_LIVE_REASONING_SOURCES).map((item) => item.sourceKey));
  return sources.filter((item) => item.channel === "reasoning"
    ? keptReasoningKeys.has(item.sourceKey)
    : keptTextKeys.has(item.sourceKey));
}

function openFromDelta(
  state: LivePreviewState,
  delta: TextDeltaInput,
): { readonly state: LivePreviewState; readonly outcome: TextDeltaOutcome } {
  if (delta.startOffset !== 0) return { state, outcome: "ignored" };
  const truncated = delta.truncated || delta.text.length > MAX_LIVE_PREVIEW_LENGTH;
  const opened: LivePreviewSource = {
    sourceKey: delta.sourceKey,
    runId: delta.runId,
    ...(delta.channel === undefined ? {} : { channel: delta.channel }),
    ...(delta.executionUnitId === undefined ? {} : { executionUnitId: delta.executionUnitId }),
    content: truncated ? delta.text.slice(0, MAX_LIVE_PREVIEW_LENGTH) : delta.text,
    acceptedLength: delta.text.length,
    cursor: delta.cursor,
    truncated,
  };
  return {
    state: { sources: boundSources([...state.sources, opened]) },
    outcome: "applied",
  };
}

function isProcessedCursor(existing: LivePreviewSource, delta: TextDeltaInput): boolean {
  return delta.cursor > 0 && existing.cursor > 0 && delta.cursor <= existing.cursor;
}

function appendToExisting(
  state: LivePreviewState,
  existing: LivePreviewSource,
  delta: TextDeltaInput,
  end: number,
): LivePreviewState {
  const content = `${existing.content}${delta.text}`;
  const truncated = delta.truncated || content.length > MAX_LIVE_PREVIEW_LENGTH;
  return {
    sources: state.sources.map((item) => item.sourceKey === existing.sourceKey
      ? {
        ...item,
        content: truncated ? content.slice(0, MAX_LIVE_PREVIEW_LENGTH) : content,
        acceptedLength: end,
        cursor: Math.max(item.cursor, delta.cursor),
        truncated,
      }
      : item),
  };
}

/**
 * 结算一个来源。
 *
 * @remarks
 * 结算表示该来源不会再继续累积；正文保留到正式消息接管或被显式释放为止。
 *
 * @param state - 当前状态。
 * @param sourceKey - 来源身份。
 * @returns 更新后的状态。
 * @example
 * ```ts
 * settleSource(state, "model_text:call-1:0");
 * ```
 */
export function settleSource(state: LivePreviewState, sourceKey: string): LivePreviewState {
  return { sources: state.sources.filter((item) => item.sourceKey !== sourceKey) };
}

/**
 * 释放某个 Run 的全部临时正文来源。
 *
 * @remarks
 * 换 Goal、切换 Run 或正式消息接管后调用；只释放临时正文，不影响正式消息与候选。
 *
 * @param state - 当前状态。
 * @param runId - Run 身份；省略时释放全部来源。
 * @returns 更新后的状态。
 * @example
 * ```ts
 * releaseSources(state, "run-1");
 * ```
 */
export function releaseSources(state: LivePreviewState, runId?: string): LivePreviewState {
  if (runId === undefined) return createLivePreviewState();
  return { sources: state.sources.filter((item) => item.runId !== runId) };
}

/**
 * 由已提交正式消息接管同来源的临时正文。
 *
 * @remarks
 * 只释放命中来源的临时正文；调用方在同一个状态更新里同时呈现已读到的正式消息，
 * 因此不会出现先清空再补回的中间态。未命中的来源（保存结果未知或读到无关 Activity）
 * 继续保留。
 *
 * @param state - 当前状态。
 * @param committedSourceKeys - 已读到的正式消息来源键。
 * @returns 更新后的状态；没有命中时返回原对象。
 * @example
 * ```ts
 * takeoverCommittedSources(state, new Set(["model_text:call-1:0"]));
 * ```
 */
export function takeoverCommittedSources(
  state: LivePreviewState,
  committedSourceKeys: ReadonlySet<string>,
): LivePreviewState {
  if (committedSourceKeys.size === 0) return state;
  const sources = state.sources.filter((source) => !committedSourceKeys.has(source.sourceKey));
  return sources.length === state.sources.length ? state : { sources };
}

/**
 * 取得某个来源当前的临时正文。
 *
 * @param state - 当前状态。
 * @param sourceKey - 来源身份。
 * @returns 该来源的正文；不存在时返回 `undefined`。
 * @example
 * ```ts
 * readSource(state, "model_text:call-1:0")?.content;
 * ```
 */
export function readSource(state: LivePreviewState, sourceKey: string): LivePreviewSource | undefined {
  return state.sources.find((item) => item.sourceKey === sourceKey);
}

/**
 * 取得某个 Run 最近的临时正文来源。
 *
 * @param state - 当前状态。
 * @param runId - Run 身份。
 * @returns 最近的来源；不存在时返回 `undefined`。
 * @example
 * ```ts
 * latestSource(state, "run-1");
 * ```
 */
export function latestSource(state: LivePreviewState, runId: string): LivePreviewSource | undefined {
  return [...state.sources].reverse().find((item) => item.runId === runId && (item.channel ?? "text") === "text");
}
