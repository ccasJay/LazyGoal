import type { BrowserActivityPage, BrowserGoalEvent } from "../../../packages/web-contracts/src/index";

/**
 * 已保存消息在 SSE 推送到达后、Activity 页更新前的短暂展示副本。
 *
 * @remarks
 * 只保存服务端已经确认提交的正文；对应 Activity 消息覆盖该版本后，页面投影才移除此副本。
 *
 * @example
 * ```ts
 * const message = display.committedMessages[0];
 * ```
 */
export interface CommittedMessagePresentation {
  /** 消息所属 Goal。 */
  readonly goalId: string;
  /** 消息所属 Run。 */
  readonly runId: string;
  /** 已保存消息的稳定身份。 */
  readonly messageId: string;
  /** 推送携带的有界正文。 */
  readonly content: string;
  /** 已保存正文的完整 UTF-16 长度。 */
  readonly contentLength: number;
  /** 推送正文是否被截断。 */
  readonly truncated: boolean;
  /** Runtime 消息来源键；可关联仍在增长的实时正文。 */
  readonly sourceKey?: string;
  /** Runtime 消息用途。 */
  readonly purpose?: "process" | "answer" | "notice";
  /** 保存该消息时的 Goal 提交修订。 */
  readonly commitRevision: number;
  /** 消息在所属 Run 已提交事实流中的稳定位置。 */
  readonly position: { readonly afterSequence: number; readonly order: number };
}

/**
 * 会话正文流的临时展示状态。
 *
 * @remarks
 * `liveText` 来自公开正文事件；`committedMessages` 缓存已确认提交、但还没有进入当前
 * Activity 页的消息。来源键用于消除它与同源实时正文之间的暂时重复。
 *
 * @example
 * ```ts
 * const display = EMPTY_SESSION_OUTPUT_DISPLAY;
 * ```
 */
export interface SessionOutputDisplay {
  /** 普通正文或思考增量的临时显示值。 */
  readonly liveText: string;
  /** 已保存但尚未出现在 Activity 页中的消息副本；按消息身份有界去重。 */
  readonly committedMessages: readonly CommittedMessagePresentation[];
}

const MAX_COMMITTED_MESSAGES = 8;

/** 没有临时正文或推送答复时的会话输出状态。 */
export const EMPTY_SESSION_OUTPUT_DISPLAY: SessionOutputDisplay = {
  liveText: "",
  committedMessages: [],
};

/** 已提交过程消息可用于恢复丢失前缀的实时正文来源。 */
export interface ProcessTextCheckpoint {
  /** Runtime 正文来源键。 */
  readonly sourceKey: string;
  /** 所属 Run 身份。 */
  readonly runId: string;
  /** 已保存的同源正文前缀。 */
  readonly content: string;
  /** 已保存的正文前缀是否截断。 */
  readonly truncated: boolean;
}

/**
 * 合并 Activity 页与推送缓存中的同源 process 检查点。
 *
 * @remarks
 * Activity 页可能晚于 worker 的 `message_committed` 推送到达。按来源键去重并选择较长的
 * 已保存前缀，供实时流从非零偏移恢复；不把未保存的实时后缀伪造成检查点。
 * @param page - 当前 Goal 的正式 Activity 页。
 * @param display - 已确认提交、暂存在推送缓存中的消息。
 * @param goalId - 当前选中 Goal 身份。
 * @param runId - 当前正在执行的 Run 身份。
 * @returns 同一来源只保留最长的已提交 process 正文。
 * @example
 * ```ts
 * const checkpoints = processTextCheckpoints(page, display, "goal-1", "run-1");
 * ```
 */
export function processTextCheckpoints(
  page: BrowserActivityPage,
  display: SessionOutputDisplay,
  goalId: string,
  runId: string,
): readonly ProcessTextCheckpoint[] {
  if (page.goalId !== goalId) return [];
  const checkpoints = new Map<string, ProcessTextCheckpoint>();
  for (const item of page.items) {
    if (item.type !== "message" || item.role !== "assistant" || item.purpose !== "process"
      || item.runId !== runId || item.sourceKey === undefined || item.content.length === 0) continue;
    checkpoints.set(item.sourceKey, {
      sourceKey: item.sourceKey,
      runId: item.runId,
      content: item.content,
      truncated: item.truncated === true,
    });
  }
  for (const item of display.committedMessages) {
    if (item.goalId !== goalId || item.runId !== runId || item.purpose !== "process"
      || item.sourceKey === undefined || item.content.length === 0) continue;
    const current = checkpoints.get(item.sourceKey);
    if (current !== undefined && current.content.length >= item.content.length) continue;
    checkpoints.set(item.sourceKey, {
      sourceKey: item.sourceKey,
      runId: item.runId,
      content: item.content,
      truncated: item.truncated,
    });
  }
  return [...checkpoints.values()];
}

/**
 * 把已提交消息推送归约为临时展示状态。
 *
 * @remarks
 * 有界正文先放入消息副本，时间线按来源键与仍在增长的实时正文去重；只含身份的通知
 * 仅触发 Activity 读取。其它事件由对应的流状态处理器负责。
 *
 * @param current - 当前输出展示状态。
 * @param event - 会话输出事件。
 * @returns 新的已提交正文状态；事件不属于有正文的消息推送时返回 `undefined`。
 * @example
 * ```ts
 * const next = applySessionOutputEvent(display, event);
 * ```
 */
export function applySessionOutputEvent(
  current: SessionOutputDisplay,
  event: BrowserGoalEvent,
): SessionOutputDisplay | undefined {
  if (event.type !== "message_committed") return undefined;
  const message = event.message;
  if (message.content === undefined) return undefined;
  const content = message.content;
  const contentLength = message.contentLength ?? content.length;
  const truncated = message.truncated === true;
  const committed: CommittedMessagePresentation = {
    goalId: event.goalId,
    runId: message.runId,
    messageId: message.messageId,
    content: truncated ? content.slice(0, contentLength) : content,
    contentLength,
    truncated,
    ...(message.sourceKey === undefined ? {} : { sourceKey: message.sourceKey }),
    ...(message.purpose === undefined ? {} : { purpose: message.purpose }),
    commitRevision: message.commitRevision,
    position: message.position,
  };
  const committedMessages = [
    ...current.committedMessages.filter((item) => item.messageId !== message.messageId),
    committed,
  ].slice(-MAX_COMMITTED_MESSAGES);
  return { ...current, liveText: "", committedMessages };
}

/**
 * 收集可以接管实时正文的已提交来源。
 *
 * @remarks
 * 已确认的 message push 可能先于 Activity 页到达。两种来源都可用于同源交接，但
 * process 消息只有在所属 Run 已完成后才可接管；推送消息还必须属于当前 Goal 且其
 * Run 已出现在 Activity 页中，避免删除唯一一份可见正文。
 *
 * @param page - 当前 Goal 的正式 Activity 页。
 * @param display - 已确认提交、暂存在推送展示缓存中的消息。
 * @param completedRunIds - 允许过程消息接管的已结算 Run。
 * @param coversObservedText - 已保存过程正文是否覆盖同源临时正文。
 * @returns 正式页面或推送缓存中可用于接管的来源键。
 * @example
 * ```ts
 * const sources = collectCommittedTextSourceKeys(page, display, new Set(["run-1"]));
 * ```
 */
export function collectCommittedTextSourceKeys(
  page: BrowserActivityPage,
  display: SessionOutputDisplay,
  completedRunIds: ReadonlySet<string>,
  coversObservedText: (sourceKey: string, content: string) => boolean = () => true,
): ReadonlySet<string> {
  const sourceKeys = new Set<string>();
  for (const item of page.items) {
    if (item.type !== "message" || item.sourceKey === undefined) continue;
    if (item.purpose === "process" && (!completedRunIds.has(item.runId) || !coversObservedText(item.sourceKey, item.content))) continue;
    sourceKeys.add(item.sourceKey);
  }

  const pageRunIds = new Set(page.runs.map((run) => run.runId));
  for (const message of display.committedMessages) {
    if (message.goalId !== page.goalId || message.sourceKey === undefined || !pageRunIds.has(message.runId)) continue;
    if (message.purpose === "process" && (!completedRunIds.has(message.runId) || !coversObservedText(message.sourceKey, message.content))) continue;
    sourceKeys.add(message.sourceKey);
  }
  return sourceKeys;
}

/**
 * 仅移除其正文与用途已被正式 Activity 页覆盖的推送副本。
 *
 * @param current - 当前输出展示状态。
 * @param page - 最新正式 Activity 页。
 * @returns 页面已经包含的答复副本已移除的状态。
 * @example
 * ```ts
 * const next = reconcileCommittedMessages(display, activityPage);
 * ```
 */
export function reconcileCommittedMessages(
  current: SessionOutputDisplay,
  page: BrowserActivityPage,
): SessionOutputDisplay {
  const saved = new Map(page.items.flatMap((item) => item.type === "message" ? [[item.messageId, item] as const] : []));
  const committedMessages = current.committedMessages.filter((message) => !activityCoversMessage(saved.get(message.messageId), message));
  return committedMessages.length === current.committedMessages.length
    ? current
    : { ...current, committedMessages };
}

/**
 * 判断同一消息的 Activity 版本是否覆盖服务端推送；较短的过程检查点不能覆盖同 ID 的正式答复。
 *
 * @param item - 相同 ID 的 Activity 消息（未加载时省略）。
 * @param message - 已确认提交的推送正文。
 * @returns 已读取足以取代推送的版本。
 */
export function activityCoversMessage(
  item: Extract<BrowserActivityPage["items"][number], { type: "message" }> | undefined,
  message: CommittedMessagePresentation,
): boolean {
  if (item === undefined || item.runId !== message.runId) return false;
  if (item.purpose === "answer" && message.purpose === "process") return true;
  return item.purpose === message.purpose && item.contentLength >= message.contentLength;
}
