import type { BrowserGoalSessionState, BrowserSessionInputCommand } from "../../../packages/web-contracts/src/index";
import type { ControlIntentState } from "./control/types";
import { isStopIntent } from "./control/stop-intent";

/** 工作台动作的稳定身份。 */
export type WorkbenchActionId = "send_message" | "steer" | "stop" | "resume";

/** 动作在界面上的分组。 */
export type WorkbenchActionGroup = "message" | "run";

/**
 * 动作不可用的稳定原因。
 *
 * @remarks
 * 原因用于解释当前渲染为什么禁用动作，不是授权判断。执行入口仍必须按控制协议
 * 重新校验目标、Run、连接与在途命令。
 */
export type WorkbenchUnavailableReason =
  | "no-goal-selected"
  | "session-unreadable"
  | "command-in-flight"
  | "connection-reconnecting"
  | "state-stale"
  | "send-unavailable"
  | "run-not-running"
  | "interaction-pending"
  | "stop-in-progress"
  | "stop-outcome-unknown"
  | "recovery-unavailable";

/**
 * 一个动作在本次渲染中的可用性。
 *
 * @remarks
 * `available: true` 只表示渲染时没有已知阻断条件，不代表已授权；不可用分支必须
 * 携带原因，供界面展示与测试断言。
 *
 * @example
 * ```ts
 * const action: WorkbenchAction = { id: "stop", label: "Pause Run", group: "run", available: false, reason: "command-in-flight" };
 * ```
 */
export type WorkbenchAction =
  | {
      readonly id: WorkbenchActionId;
      readonly label: string;
      readonly group: WorkbenchActionGroup;
      readonly available: true;
    }
  | {
      readonly id: WorkbenchActionId;
      readonly label: string;
      readonly group: WorkbenchActionGroup;
      readonly available: false;
      readonly reason: WorkbenchUnavailableReason;
    };

/** 按稳定身份索引的动作集合。 */
export type WorkbenchActions = Readonly<Record<WorkbenchActionId, WorkbenchAction>>;

/**
 * 派生动作可用性所需的当前事实。
 *
 * @remarks
 * `connected` 与 `stale` 来自连接观察，`busy` 来自在途控制意图，`sessionUnreadable`
 * 表示会话读取失败，`stopOutcomeUnknown` 表示当前 Run 的暂停结果需要核验。派生只读这些值，
 * 不缓存结果，也不修改任何控制状态。
 *
 * @example
 * ```ts
 * const actions = selectWorkbenchActions({
 *   session, busy: false, connected: true, stale: false,
 *   sessionUnreadable: false, canSendText: true, stopping: false, stopOutcomeUnknown: false,
 * });
 * ```
 */
export interface WorkbenchActionContext {
  /** 当前选中的 Goal 会话；未选择 Goal 时为 `null`。 */
  readonly session: BrowserGoalSessionState | null;
  /** 是否有尚未结算的控制意图。 */
  readonly busy: boolean;
  /** 观察连接是否仍然建立。 */
  readonly connected: boolean;
  /** 最后确认的状态是否可能过期。 */
  readonly stale: boolean;
  /** 当前会话是否读取失败。 */
  readonly sessionUnreadable: boolean;
  /** 当前状态是否允许发送文本。 */
  readonly canSendText: boolean;
  /** 当前 Run 是否已受理停止请求。 */
  readonly stopping: boolean;
  /** 当前 Run 是否已有结果不明的停止请求。 */
  readonly stopOutcomeUnknown: boolean;
}

/**
 * 派生当前可用的工作台动作。
 *
 * @remarks
 * 需要最新状态的新决定在连接重建或状态过期时不可用；停止既有 Run 属于安全操作，
 * 不受这两项限制，但同一 Run 存在尚未结算的暂停请求时不可重复提交。返回结果只描述本次渲染，
 * 不构成授权。
 *
 * @param context - 当前会话、连接与在途命令事实。
 * @returns 按身份索引的四个动作。
 * @example
 * ```ts
 * const actions = selectWorkbenchActions(context);
 * if (!actions.steer.available) console.log(workbenchReasonText(actions.steer.reason));
 * ```
 */
export function selectWorkbenchActions(context: WorkbenchActionContext): WorkbenchActions {
  const liveReason = liveStateReason(context);
  const runStatus = context.session?.runStatus;
  const interruption = context.session?.interruption;
  return {
    send_message: action("send_message", "Send message", "message",
      liveReason ?? (context.canSendText ? undefined : "send-unavailable")),
    steer: action("steer", "Steer", "run",
      liveReason
      ?? (runStatus !== "running" ? "run-not-running"
        : context.stopOutcomeUnknown ? "stop-outcome-unknown"
          : context.stopping || (interruption !== undefined && interruption.status !== "finished") ? "interaction-pending"
            : undefined)),
    stop: action("stop", "Pause Run", "run",
      sharedReason(context)
      ?? (runStatus !== "running" && runStatus !== "waiting" ? "run-not-running"
        : context.stopOutcomeUnknown ? "stop-outcome-unknown"
          : context.stopping ? "stop-in-progress" : undefined)),
    resume: action("resume", "Resume Run", "run",
      liveReason
      ?? (interruption?.status === "requested" ? "stop-in-progress"
        : context.session?.execution?.state === "recoverable" ? undefined : "recovery-unavailable")),
  };
}

/**
 * 把稳定原因转换成用户可见说明。
 *
 * @param reason - 不可用原因。
 * @returns 英文说明，用于按钮标题或可访问描述。
 * @example
 * ```ts
 * workbenchReasonText("state-stale"); // "State may be out of date until the next sync."
 * ```
 */
export function workbenchReasonText(reason: WorkbenchUnavailableReason): string {
  switch (reason) {
    case "no-goal-selected": return "Select a Goal first.";
    case "session-unreadable": return "Reload this Goal before changing it.";
    case "command-in-flight": return "Wait for the current command to finish.";
    case "connection-reconnecting": return "Reconnecting to the local service.";
    case "state-stale": return "State may be out of date until the next sync.";
    case "send-unavailable": return "This Goal cannot accept a message in its current state.";
    case "run-not-running": return "This action needs a running Run.";
    case "interaction-pending": return "Finish the current stop request first.";
    case "stop-in-progress": return "This Run is already stopping.";
    case "stop-outcome-unknown": return "Check or retry the existing stop request.";
    case "recovery-unavailable": return "This Run is not recoverable in this process.";
  }
}

/**
 * 判断当前 Goal／Run 是否有尚未结算的暂停命令。
 *
 * @remarks
 * 未知结果仍可能已被 Runtime 接受；只能核验或用原身份重试，不得新建另一条暂停命令。
 * 已应用和已拒绝的命令不再阻止新的暂停操作。
 *
 * @param intents - 页面当前保留的控制意图。
 * @param goalId - 当前 Goal 的稳定标识。
 * @param runId - 当前 Run 的稳定标识。
 * @returns 是否存在阶段为 `pending`、`accepted` 或 `unknown` 的暂停命令。
 * @example
 * ```ts
 * const blocked = hasBlockingStopIntent(intents, "goal-1", "run-1");
 * ```
 */
export function hasBlockingStopIntent(
  intents: readonly ControlIntentState[],
  goalId: string,
  runId: string,
): boolean {
  return currentStopIntent(intents, goalId, runId) !== undefined;
}

/** 当前可见的未结算 Stop；已结束和不同 Run 的旧身份不进入控制区。 */
export function selectCurrentStopIntent(
  intents: readonly ControlIntentState[], session: BrowserGoalSessionState | null,
): ControlIntentState | undefined {
  return session !== null && (session.runStatus === "running" || session.runStatus === "waiting")
    ? currentStopIntent(intents, session.goalId, session.currentRunId) : undefined;
}

function currentStopIntent(intents: readonly ControlIntentState[], goalId: string, runId: string): ControlIntentState | undefined {
  return intents.find(({ intent, phase }) => isStopIntent(intent) && intent.goalId === goalId && intent.input.runId === runId
    && (phase === "pending" || phase === "accepted" || phase === "unknown"));
}

/**
 * 判断当前 Goal／Run 是否有结果不明的暂停命令。
 *
 * @param intents - 页面当前保留的控制意图。
 * @param goalId - 当前 Goal 的稳定标识。
 * @param runId - 当前 Run 的稳定标识。
 * @returns 是否需要核验该 Run 的既有暂停命令。
 * @example
 * ```ts
 * const needsReview = hasUnknownStopIntent(intents, "goal-1", "run-1");
 * ```
 */
export function hasUnknownStopIntent(
  intents: readonly ControlIntentState[],
  goalId: string,
  runId: string,
): boolean {
  return intents.some((entry) => entry.phase === "unknown"
    && entry.intent.kind === "session_input"
    && entry.intent.goalId === goalId
    && entry.intent.input.kind === "interrupt"
    && entry.intent.input.runId === runId);
}

/**
 * 派生当前 Run 暂停状态所需的会话与控制事实。
 *
 * @remarks
 * `session` 为 `null` 表示没有当前会话，Goal 与 Run 身份只在同一会话内存在；
 * `localPauseRunId` 是页面已提交且尚未结算的暂停命令目标 Run。派生只读取这些值。
 *
 * @example
 * ```ts
 * const facts: StopFactsContext = {
 *   intents: control.state.intents, session, localPauseRunId: stoppingRunId,
 * };
 * ```
 */
export interface StopFactsContext {
  /** 页面当前保留的控制意图。 */
  readonly intents: readonly ControlIntentState[];
  /** 当前选中的 Goal 会话；未选择 Goal 时为 `null`。 */
  readonly session: BrowserGoalSessionState | null;
  /** 页面已提交、尚未结算的暂停命令目标 Run。 */
  readonly localPauseRunId: string | null;
}

/**
 * 当前 Run 的暂停状态。
 *
 * @remarks
 * `stopping` 只表达页面侧正在停止：本地暂停命令在途，或存在结果明确的阻塞意图。
 * 结果不明的暂停只由 `outcomeUnknown` 表达，避免把待核验当成正在停止。
 * `runtimeStopping` 独立表达 Runtime 尚未结束的停止请求。
 *
 * @example
 * ```ts
 * const facts: StopFacts = { localRequested: false, outcomeUnknown: true, stopping: false, runtimeStopping: false };
 * ```
 */
export interface StopFacts {
  /** 页面已提交本地暂停命令且尚未结算。 */
  readonly localRequested: boolean;
  /** 当前 Run 的暂停结果不明，需要先核验。 */
  readonly outcomeUnknown: boolean;
  /** 页面是否把当前 Run 视为正在停止。 */
  readonly stopping: boolean;
  /** Runtime 是否还有未完成的停止请求。 */
  readonly runtimeStopping: boolean;
}

/**
 * 派生当前 Run 的暂停状态。
 *
 * @remarks
 * 工作台动作与等待交互区共用同一份 `stopping`；结果不明时它保持 `false`，由
 * `outcomeUnknown` 单独阻止新的暂停命令。Runtime 的停止只来自会话状态，不依赖本地意图。
 *
 * @param context - 当前会话、控制意图与暂停命令事实。
 * @returns 本次渲染的暂停状态。
 * @example
 * ```ts
 * const stop = selectStopFacts(context);
 * if (stop.stopping) showStopProgress();
 * ```
 */
export function selectStopFacts(context: StopFactsContext): StopFacts {
  const intents = currentRunStopIntents(context.intents, context.session);
  const localRequested = context.localPauseRunId !== null && context.localPauseRunId === context.session?.currentRunId;
  return {
    localRequested,
    outcomeUnknown: intents.outcomeUnknown,
    stopping: localRequested || (intents.blocking && !intents.outcomeUnknown),
    runtimeStopping: runtimeStopping(context.session?.interruption),
  };
}

function currentRunStopIntents(
  intents: readonly ControlIntentState[],
  session: BrowserGoalSessionState | null,
): { readonly blocking: boolean; readonly outcomeUnknown: boolean } {
  if (session === null) return { blocking: false, outcomeUnknown: false };
  return {
    blocking: hasBlockingStopIntent(intents, session.goalId, session.currentRunId),
    outcomeUnknown: hasUnknownStopIntent(intents, session.goalId, session.currentRunId),
  };
}

function runtimeStopping(interruption: BrowserGoalSessionState["interruption"]): boolean {
  return interruption !== undefined && interruption.status !== "finished";
}

/**
 * 一条结果不明、需要按原身份核验的动作提交。
 *
 * @remarks
 * `intentId` 是原提交身份；核验、重试与放弃都必须沿用它，不得生成新身份。
 * `retryLabel` 区分不同动作的重试文案。
 *
 * @example
 * ```ts
 * const unresolved: UnverifiedWorkbenchAction = {
 *   intentId: "intent-1", actionId: "stop", label: "Pause Run",
 *   message: "Pause Run result is unknown. Verify it before retrying.",
 *   retryLabel: "Retry same identity",
 * };
 * ```
 */
export interface UnverifiedWorkbenchAction {
  /** 原控制意图身份。 */
  readonly intentId: string;
  /** 对应的动作身份。 */
  readonly actionId: WorkbenchActionId;
  /** 展示名称。 */
  readonly label: string;
  /** 行内说明；已区分结果不明与尚未确认。 */
  readonly message: string;
  /** 重试按钮文案。 */
  readonly retryLabel: string;
}

/**
 * 把未结算的控制意图投影为结果不明的动作。
 *
 * @remarks
 * 只投影结果不明且属于工作台动作的会话输入；
 * 应答、Run 重试和压缩由各自入口处理。仅返回指定 Goal 的结果，顺序沿用
 * 意图提交顺序。
 *
 * @param intents - 当前控制意图列表。
 * @param goalId - 当前会话所属 Goal 的稳定标识。
 * @returns 结果不明的动作列表；没有时为数组。
 * @example
 * ```ts
 * const unresolved = selectUnverifiedWorkbenchActions(state.intents, "goal-1");
 * ```
 */
export function selectUnverifiedWorkbenchActions(
  intents: readonly ControlIntentState[],
  goalId: string,
): readonly UnverifiedWorkbenchAction[] {
  const unresolved: UnverifiedWorkbenchAction[] = [];
  for (const entry of intents) {
    const { intent } = entry;
    if (entry.phase !== "unknown" || intent.kind !== "session_input" || intent.goalId !== goalId) continue;
    const mapped = intent.input.kind === "message" && intent.input.delivery === "queue"
      ? { actionId: "send_message" as const, label: "Queued message" }
      : unverifiedActionOf(intent.input.kind);
    if (mapped !== undefined) {
      unresolved.push({
        intentId: intent.intentId,
        ...mapped,
        message: `${mapped.label} result is unknown. Verify it before retrying.`,
        retryLabel: "Retry same identity",
      });
    }
  }
  return unresolved;
}

function unverifiedActionOf(
  kind: BrowserSessionInputCommand["kind"],
): { readonly actionId: WorkbenchActionId; readonly label: string } | undefined {
  switch (kind) {
    case "message": return { actionId: "send_message", label: "Message" };
    case "spec": return { actionId: "send_message", label: "Spec request" };
    case "steer": return { actionId: "steer", label: "Steer" };
    case "interrupt": return { actionId: "stop", label: "Pause Run" };
    case "resume": return { actionId: "resume", label: "Resume Run" };
    case "queue_control": return { actionId: "send_message", label: "Queue action" };
    case "respond":
    case "retry":
    case "compact":
      return undefined;
  }
}

function action(
  id: WorkbenchActionId,
  label: string,
  group: WorkbenchActionGroup,
  reason: WorkbenchUnavailableReason | undefined,
): WorkbenchAction {
  return reason === undefined ? { id, label, group, available: true } : { id, label, group, available: false, reason };
}

function sharedReason(context: WorkbenchActionContext): WorkbenchUnavailableReason | undefined {
  if (context.session === null) return "no-goal-selected";
  if (context.sessionUnreadable) return "session-unreadable";
  return context.busy ? "command-in-flight" : undefined;
}

function liveStateReason(context: WorkbenchActionContext): WorkbenchUnavailableReason | undefined {
  const shared = sharedReason(context);
  if (shared !== undefined) return shared;
  if (!context.connected) return "connection-reconnecting";
  return context.stale ? "state-stale" : undefined;
}
