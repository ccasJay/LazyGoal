import type { BrowserActivityPage, BrowserGoalEvent } from "../../../packages/web-contracts/src/index";

/**
 * 已保存答复在 SSE 推送到达后、Activity 页更新前的短暂展示副本。
 *
 * @remarks
 * 只保存服务端已经确认提交的正文；对应 Activity 消息载入后，页面投影会移除此副本。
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
  /** 保存该消息时的 Goal 提交修订。 */
  readonly commitRevision: number;
  /** 消息在所属 Run 已提交事实流中的稳定位置。 */
  readonly position: { readonly afterSequence: number; readonly order: number };
}

/**
 * 会话正文流的临时展示状态。
 *
 * @remarks
 * `liveText` 与 `liveActivity` 来自公开执行事件；`committedMessages` 只缓存已确认提交、
 * 但还没有进入当前 Activity 页的答复。消息提交与正文预览使用不同生命周期。
 *
 * @example
 * ```ts
 * const display = EMPTY_SESSION_OUTPUT_DISPLAY;
 * ```
 */
export interface SessionOutputDisplay {
  /** 普通正文或思考增量的临时显示值。 */
  readonly liveText: string;
  /** 当前运行活动提示。 */
  readonly liveActivity: string;
  /** 已保存但尚未出现在 Activity 页中的最终答复；有界。 */
  readonly committedMessages: readonly CommittedMessagePresentation[];
}

const MAX_COMMITTED_MESSAGES = 8;

/** 没有临时正文或推送答复时的会话输出状态。 */
export const EMPTY_SESSION_OUTPUT_DISPLAY: SessionOutputDisplay = {
  liveText: "",
  liveActivity: "",
  committedMessages: [],
};

/**
 * 把已提交消息推送归约为临时展示状态。
 *
 * @remarks
 * 没有正文的通知仅触发 Activity 读取，不改变临时正文；有界正文可立即接管当前展示。
 * 其它事件由对应的流状态处理器负责。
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
    commitRevision: message.commitRevision,
    position: message.position,
  };
  const committedMessages = [
    ...current.committedMessages.filter((item) => item.messageId !== message.messageId),
    committed,
  ].slice(-MAX_COMMITTED_MESSAGES);
  return { ...current, liveText: "", liveActivity: "", committedMessages };
}

/**
 * 移除已出现在正式 Activity 页中的推送答复副本。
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
  const messageIds = new Set(page.items.filter((item) => item.type === "message").map((item) => item.messageId));
  const committedMessages = current.committedMessages.filter((message) => !messageIds.has(message.messageId));
  return committedMessages.length === current.committedMessages.length
    ? current
    : { ...current, committedMessages };
}
