import type { BrowserGoalSessionState, BrowserInteractionKind } from "../../../packages/web-contracts/src/index";

/**
 * 当前会话在等待状态下的一次性展示条件。
 *
 * @remarks
 * 只读取已提交窄状态中的 `runStatus`、`interaction` 与 `pendingAction.status`。
 * `interaction` 表示是否展示交互表单与底部控件，`guide` 提供浏览历史时的浮动提示，
 * `recording` 与 `processing` 是两种互斥的底部说明。非 `waiting` 状态不展示其中任何一项。
 *
 * @example
 * ```ts
 * const waiting = selectWaitingArea(session);
 * if (waiting.interaction) renderWaitingControls();
 * ```
 */
export interface WaitingArea {
  /** 是否展示交互表单与底部控件；只有待处理 Action 时同样为真。 */
  readonly interaction: boolean;
  /** 浏览历史时浮动提示的文案；不需要用户决定时为 `undefined`。 */
  readonly guide: string | undefined;
  /** 已批准的 Action 是否正在记录。 */
  readonly recording: boolean;
  /** 是否展示等待 Runtime 处理的说明。 */
  readonly processing: boolean;
}

const idleWaitingArea: WaitingArea = {
  interaction: false,
  guide: undefined,
  recording: false,
  processing: false,
};

/**
 * 汇总当前会话的等待区展示条件。
 *
 * @remarks
 * 交互表单与底部控件由同一项决定；浮动提示只取决于是否存在等待用户决定的交互或
 * Action 状态。`pendingAction` 单独存在时仍保留底部控件，但只有 `awaiting_approval`
 * 与 `outcome_unknown` 会产生提示，`approved` 只显示正在记录的说明。
 *
 * @param session - 当前已提交的窄会话状态；未选择 Goal 时为 `null`。
 * @returns 本次渲染的等待区条件；非 `waiting` 状态全部关闭。
 * @example
 * ```ts
 * const { interaction, guide } = selectWaitingArea(session);
 * ```
 */
export function selectWaitingArea(session: BrowserGoalSessionState | null): WaitingArea {
  if (session === null || session.runStatus !== "waiting") return idleWaitingArea;
  const { interaction, pendingAction } = session;
  if (interaction !== undefined) {
    return { interaction: true, guide: interactionGuide(interaction.kind), recording: false, processing: false };
  }
  if (pendingAction === undefined) return { ...idleWaitingArea, processing: true };
  const recording = pendingAction.status === "approved";
  return {
    interaction: true,
    guide: recording ? undefined : "Awaiting your response",
    recording,
    processing: false,
  };
}

/** 浮动提示文案：审批类交互与应答类交互分别表述。 */
function interactionGuide(kind: BrowserInteractionKind): string {
  return kind === "action_approval" || kind === "action_recovery"
    ? "Awaiting action approval"
    : "Awaiting your response";
}
