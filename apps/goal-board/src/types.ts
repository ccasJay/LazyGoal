import type {
  BrowserExecutionState,
  BrowserGoalListItem,
  BrowserGoalSession,
  BrowserGoalSessionState,
  BrowserSessionMessage,
  BrowserSessionStep,
  BrowserModelCatalog,
  BrowserModelOption,
  BrowserWorkspaceContext,
  SessionMetricsSnapshot,
} from "../../../packages/web-contracts/src/index";
import {
  createSlashCommandRegistry,
  compactCommandDefinition,
  modelCommandDefinition,
  supergoalCommandDefinition,
  specCommandDefinition,
  type ModelCommandEffect,
  type SlashCommandEffect,
} from "../../../packages/slash-command/src/index";
import { BrowserApiError } from "./api";
import { isDesktopRuntime } from "./api-connection";

export type GoalStatus = "Ready" | "Running" | "Needs input" | "Interrupted" | "Finished" | "Failed" | "Stopped";
export type SessionTab = "Activity" | "Plan" | "Trajectory";
/**
 * Goal 会话指标的页面状态。
 *
 * @remarks
 * `stale` 表示读取或订阅暂时失败，界面继续显示 `value` 中的上次成功快照并标记其时效；
 * `error` 不携带数字：`unavailable` 表示首次读取就失败，`gone` 表示目标已不存在。
 */
export type MetricsState =
  | { readonly kind: "ready"; readonly value: SessionMetricsSnapshot }
  | { readonly kind: "stale"; readonly value: SessionMetricsSnapshot }
  | { readonly kind: "error"; readonly reason: "unavailable" | "gone" };

/**
 * 页面层交互提交：携带当前 Run 与等待身份，由 useRunCommands 映射为统一 respond 输入。
 */
export type BrowserGoalInteractionCommand =
  | { readonly kind: "skip_question"; readonly runId: string; readonly requestId: string }
  | {
      readonly kind: "reply_to_question";
      readonly runId: string;
      readonly requestId: string;
      readonly content: string;
    }
  | {
      readonly kind: "answer_ask_user";
      readonly runId: string;
      readonly requestId: string;
      readonly answers: readonly {
        readonly questionId: string;
        readonly optionIds: readonly string[];
        readonly otherText?: string;
      }[];
    }
  | {
      readonly kind: "approve_action";
      readonly runId: string;
      readonly actionId: string;
      readonly scope?: "action" | "goal" | "workspace";
    }
  | {
      /**
       * 批准同一工具的修订参数版本。
       *
       * @remarks 携带预检返回的审阅引用；服务端重新计算后不一致时明确拒绝。
       */
      readonly kind: "approve_action_revision";
      readonly runId: string;
      readonly actionId: string;
      readonly input: unknown;
      readonly reviewRef: string;
      readonly scope?: "action" | "goal" | "workspace";
    }
  | {
      /** 明确允许结果未知的操作按获批版本再次执行。 */
      readonly kind: "retry_unknown_action";
      readonly runId: string;
      readonly actionId: string;
      readonly recoveryRef: string;
    }
  | {
      /** 拒绝结果未知的操作再次执行。 */
      readonly kind: "decline_unknown_action_retry";
      readonly runId: string;
      readonly actionId: string;
      readonly recoveryRef: string;
      readonly reason: string;
    }
  | { readonly kind: "reject_action"; readonly runId: string; readonly actionId: string; readonly reason: string };

/** 把页面交互命令映射为统一会话输入的 respond 载荷。 */
export function toSessionInteractionResponse(
  command: BrowserGoalInteractionCommand,
): import("../../../packages/web-contracts/src/index").BrowserSessionInteractionResponse {
  switch (command.kind) {
    case "skip_question":
      return { kind: "skip_question" };
    case "reply_to_question":
      return { kind: "reply_to_question", content: command.content };
    case "answer_ask_user":
      return {
        kind: "answer_ask_user",
        answers: command.answers.map((answer) => ({
          questionId: answer.questionId,
          optionIds: answer.optionIds,
          ...(answer.otherText === undefined ? {} : { otherText: answer.otherText }),
        })),
      };
    case "approve_action":
      return {
        kind: "approve_action",
        actionId: command.actionId,
        ...(command.scope === undefined ? {} : { scope: command.scope }),
      };
    case "approve_action_revision":
      return {
        kind: "approve_action_revision",
        actionId: command.actionId,
        input: command.input as import("../../../packages/web-contracts/src/index").BrowserJsonValue,
        reviewRef: command.reviewRef,
        ...(command.scope === undefined ? {} : { scope: command.scope }),
      };
    case "retry_unknown_action":
      return { kind: "retry_unknown_action", actionId: command.actionId, recoveryRef: command.recoveryRef };
    case "decline_unknown_action_retry":
      return {
        kind: "decline_unknown_action_retry",
        actionId: command.actionId,
        recoveryRef: command.recoveryRef,
        reason: command.reason,
      };
    case "reject_action":
      return { kind: "reject_action", actionId: command.actionId, reason: command.reason };
  }
}

/**
 * 把持久化的 respond 载荷还原为页面交互命令。
 *
 * @remarks
 * 用于从冻结的控制意图重建可重试决定；`requestId` 取当前等待交互的稳定引用。
 *
 * @param view - 当前等待交互的规范引用。
 * @param response - 已提交的控制载荷。
 * @returns 页面交互命令。
 * @example
 * ```ts
 * const command = fromSessionInteractionResponse(view, input.response);
 * ```
 */
export function fromSessionInteractionResponse(
  view: { readonly runId: string; readonly requestId?: string; readonly actionId?: string },
  response: import("../../../packages/web-contracts/src/index").BrowserSessionInteractionResponse,
): BrowserGoalInteractionCommand {
  const requestId = view.requestId ?? view.actionId ?? "";
  switch (response.kind) {
    case "skip_question":
      return { kind: "skip_question", runId: view.runId, requestId };
    case "reply_to_question":
      return { kind: "reply_to_question", runId: view.runId, requestId, content: response.content };
    case "answer_ask_user":
      return { kind: "answer_ask_user", runId: view.runId, requestId, answers: response.answers };
    case "approve_action":
      return {
        kind: "approve_action",
        runId: view.runId,
        actionId: response.actionId,
        ...(response.scope === undefined ? {} : { scope: response.scope }),
      };
    case "approve_action_revision":
      return {
        kind: "approve_action_revision",
        runId: view.runId,
        actionId: response.actionId,
        input: response.input,
        reviewRef: response.reviewRef,
        ...(response.scope === undefined ? {} : { scope: response.scope }),
      };
    case "retry_unknown_action":
      return { kind: "retry_unknown_action", runId: view.runId, actionId: response.actionId, recoveryRef: response.recoveryRef };
    case "decline_unknown_action_retry":
      return {
        kind: "decline_unknown_action_retry",
        runId: view.runId,
        actionId: response.actionId,
        recoveryRef: response.recoveryRef,
        reason: response.reason,
      };
    case "reject_action":
      return { kind: "reject_action", runId: view.runId, actionId: response.actionId, reason: response.reason };
  }
}

export const slashCommands = createSlashCommandRegistry<SlashCommandEffect>();
slashCommands.register(modelCommandDefinition);
slashCommands.register(compactCommandDefinition);
slashCommands.register(supergoalCommandDefinition);
slashCommands.register(specCommandDefinition);

export type ModelPickerTarget =
  | { readonly kind: "draft" }
  | { readonly kind: "goal"; readonly goalId: string; readonly runId: string };

type RunStatus = BrowserGoalListItem["runStatus"];

export function isTerminalRun(status: RunStatus): boolean {
  return status === "completed" || status === "failed" || status === "cancelled";
}

/** 中断取决于服务端执行事实，不单凭持久化的 Run 阶段推断。结算中的终态仍以 Run 终态呈现。 */
export function isInterruptedRun(status: RunStatus, execution?: BrowserExecutionState): boolean {
  return execution === "recoverable" && !isTerminalRun(status);
}

export function statusFromRun(status: RunStatus, execution?: BrowserExecutionState): GoalStatus {
  if (isInterruptedRun(status, execution)) return "Interrupted";
  switch (status) {
    case "created": return "Ready";
    case "running": return "Running";
    case "waiting": return "Needs input";
    case "completed": return "Finished";
    case "failed": return "Failed";
    case "cancelled": return "Stopped";
  }
}

export function statusClass(status: GoalStatus): string {
  return status.toLowerCase().replaceAll(" ", "-");
}

export interface StatusPresentation {
  readonly label: string;
  readonly className: string;
}

/**
 * 计算 Goal 列表与详情入口的状态标签与样式类名。
 *
 * @remarks
 * Finished 表示 Run 已结束，不确认 Goal 达成。Failed 与 Stopped 分别保留异常失败和停止。
 */
export function cardStatusPresentation(
  status: RunStatus,
  execution?: BrowserExecutionState,
  waitingFor?: BrowserGoalListItem["waitingFor"],
): StatusPresentation {
  const statusLabel = statusFromRun(status, execution);
  if (statusLabel !== "Needs input") return { label: statusLabel, className: statusClass(statusLabel) };
  switch (waitingFor) {
    case "ask_user":
    case "blocked": return { label: "Needs input", className: "needs-input" };
    case "action_approval": return { label: "Awaiting approval", className: "needs-input" };
    case "action_recovery": return { label: "Outcome needs review", className: "needs-input" };
    case undefined: return { label: "Waiting", className: "waiting" };
  }
}

/**
 * 计算会话详情页顶部状态的指示样式。
 */
export function sessionStatusTone(session: BrowserGoalSessionState): string {
  if (isInterruptedRun(session.runStatus, session.execution?.state)) return "interrupted";
  if (
    session.pendingAction?.status === "outcome_unknown" ||
    session.pendingAction?.status === "awaiting_approval" ||
    session.interaction !== undefined
  ) {
    return "needs-input attention";
  }
  switch (session.runStatus) {
    case "failed":
      return "failed";
    case "cancelled":
      return "stopped";
    case "completed":
      return "finished";
    case "running":
      return "running";
    case "waiting":
      return "needs-input";
    case "created":
      return "ready";
    default:
      return "default";
  }
}

export function sessionStatus(session: BrowserGoalSessionState): string {
  if (isInterruptedRun(session.runStatus, session.execution?.state)) return "Interrupted";
  if (session.pendingAction?.status === "outcome_unknown") return "Outcome needs review";
  if (session.pendingAction?.status === "awaiting_approval") return "Awaiting approval";
  if (session.pendingAction?.status === "approved") return "Action accepted";
  if (session.interaction?.kind === "question") return "Needs answer";
  if (session.interaction?.kind === "action_approval") return "Awaiting approval";
  if (session.interaction?.kind === "action_recovery") return "Outcome needs review";
  if (session.runStatus === "cancelled" || session.runStatus === "completed") return statusFromRun(session.runStatus);
  return session.runStatus.charAt(0).toUpperCase() + session.runStatus.slice(1);
}


export function metricNumber(value: number | null): string {
  return value === null ? "—" : new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function metricPercent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

export function metricSpeed(value: number | null): string {
  return value === null ? "—" : new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value);
}

export function committedStepCount(value: BrowserGoalSession): number {
  return value.runs.reduce((total, run) => total + run.steps.length, 0);
}

/**
 * 返回 Goal 用于侧栏、卡片与面包屑的展示标题。
 *
 * @remarks
 * 优先使用服务端摘要并持久化的 `title`；历史数据或空标题时自动回退到原始 `intent`。
 *
 * @param goal - 含可选摘要标题与原始意图的 Goal 投影对象。
 * @returns 用于界面主标题展示的非空字符串。
 * @example
 * ```ts
 * goalDisplayTitle({ title: "Review IPC commits", intent: "Please review ..." }); // "Review IPC commits"
 * ```
 */
export function goalDisplayTitle(goal: { readonly title?: string; readonly intent: string }): string {
  const title = goal.title?.trim();
  return title && title.length > 0 ? title : goal.intent;
}

export function errorMessage(error: unknown): string {
  if (error instanceof BrowserApiError) {
    switch (error.code) {
      case "unauthorized": return isDesktopRuntime()
        ? "This app is no longer signed in to the local service. Reopen the app to restore access."
        : "This connection has expired. Restart the app.";
      case "goal_busy": return "Another Goal is active. Check its progress before trying again.";
      case "model_not_selectable": return "This model is unavailable. Choose another model from the current provider.";
      case "model_selection_required": return "Choose an available model for this Goal before sending.";
      case "reasoning_effort_unsupported": return "This model does not support the selected thinking effort.";
      case "model_switch_not_allowed": return "This Run cannot change models at its current step.";
      case "model_catalog_timeout": return "Loading models timed out. Check the connection and retry.";
      case "model_catalog_authentication": return "Model catalog authentication failed. Check the provider credentials.";
      case "model_catalog_permission": return "The provider denied access to its model catalog.";
      case "model_catalog_protocol": return "The provider returned an invalid model catalog.";
      case "model_catalog_unavailable": return "The model catalog is unavailable. Retry after the provider connection recovers.";
      case "model_selection_failed": return "The local service could not save this model selection.";
      case "model_selection_not_applied": return "The model change was not saved. Your recovery draft is unchanged; choose a model to retry.";
      case "model_restore_failed": return "The saved model binding could not be restored. This Run was not advanced.";
      case "invalid_model_selection": return "Choose a valid model from this list.";
      case "goal_not_found":
      case "GOAL_NOT_FOUND": return "This Goal is no longer available in the current workspace.";
      case "context_compaction_unavailable":
      case "CONTEXT_COMPACTION_UNAVAILABLE": return "The working window cannot be compacted right now. Wait for the current action to settle, then retry /compact.";
      case "BUSY": return "This Goal is busy. Wait for the current Run to settle, then try again.";
      case "RUN_NOT_RUNNING": return "This Run is no longer active, so the steer message was not sent.";
      case "RUN_NOT_FOUND": return "This session moved to a newer Run. Reload and try again.";
      case "STEER_CONFLICT": return "This steer message conflicts with an earlier submission. Edit your message and try again.";
      case "CONTINUATION_UNAVAILABLE": return "This Goal cannot accept a follow-up message right now.";
      case "QUEUE_PAUSED": return "Continue or clear the message queue before starting another Run.";
      case "RUN_CONTROL_UNAVAILABLE": return "Run control is temporarily unavailable. Try again in a moment.";
      case "TEXT_TOO_LARGE":
      case "QUEUE_TEXT_TOO_LARGE": return "This message is too long. Shorten it and try again.";
      case "INVALID_INPUT": return "Enter a non-empty message before sending.";
      case "INPUT_CONFLICT": return "A request with this identity was already submitted. Reload the board before retrying.";
      case "SPEC_UNAVAILABLE": return "Finish the current Run before starting a Spec Run.";
      case "SPEC_CHECKER_UNAVAILABLE": return "Spec writing is unavailable because the local Python checker could not be started.";
      case "ATTACHMENT_INVALID": return "Only ordinary UTF-8 text files and code selections are supported.";
      case "ATTACHMENT_STALE": return "The file or architecture changed. Remove the attachment and select it again.";
      case "ATTACHMENT_UNAVAILABLE": return "An attachment is no longer available in this Goal. Remove it or choose it again.";
      case "ATTACHMENT_TOO_LARGE": return "Use up to four attachments, 32 KiB in total.";
      case "skill_unavailable":
      case "SKILL_UNAVAILABLE": return "This skill is unavailable or has changed. Choose it again or remove the skill before sending.";
      case "activity_read_failed": return "This Goal's saved Activity could not be read. Its local history may be from an incompatible version.";
      case "stale_run":
      case "stale_request":
      case "stale_revision":
      case "action_not_waiting":
      case "goal_not_waiting": return "The session changed. The latest saved state is being loaded.";
      case "structured_interaction_required": return "Use the answer or approval form shown for this request.";
      case "request_too_large": return "This request is too long. Shorten it and try again.";
      case "goal_id_conflict": return "A Goal with this request identity already exists.";
      case "input_conflict": return "A request with this identity was already submitted. Reload the board before retrying.";
      case "execution_unavailable": return isDesktopRuntime()
        ? "The local execution service is unavailable, so this Goal was not started. Retry in a moment. If it keeps failing, restart the app."
        : "The local execution service is unavailable, so this Goal was not started. Retry in a moment. If it keeps failing, restart the app with a shorter TMPDIR: local Worker sockets are limited to roughly 100 characters.";
      case "project_not_open": return "This project is closed. Reopen it from the project list to continue.";
      case "create_failed": return "Could not create the Goal. Draft kept. Retry.";
      case "profile_not_found": return "The Agent definition is unavailable. Reopen the project and retry.";
      case "goal_unreadable": return "The saved Goal for this request could not be read. Its local data may be from an incompatible version.";
      case "service_shutting_down": return "The local service is shutting down. Restart LazyGoal Desktop before retrying.";
      case "invalid_goal_input":
      case "invalid_message": return "Enter a non-empty Goal or message.";
      default: return `The local service could not complete this request (${error.code}).`;
    }
  }
  if (error instanceof Error && error.message === "browser_session_token_missing") {
    return "Open this workspace from LazyGoal Desktop to connect it.";
  }
  if (error instanceof Error && error.message === "Failed to fetch") {
    return "Could not reach the local service. Check that LazyGoal is still running, then retry.";
  }
  return "Could not load the latest saved state. Retry to reconnect.";
}

export type BrowserInputDispatch =
  | { readonly kind: "text"; readonly content: string }
  | { readonly kind: "model" }
  | { readonly kind: "compact" }
  | { readonly kind: "spec"; readonly requirement: string }
  | { readonly kind: "supervisor" }
  | { readonly kind: "error"; readonly message: string };

export async function dispatchBrowserInput(input: string): Promise<BrowserInputDispatch> {
  const result = await slashCommands.dispatch(input);
  switch (result.kind) {
    case "text":
      return { kind: "text", content: input };
    case "escaped_text":
      return { kind: "text", content: result.content };
    case "rejected":
      return { kind: "error", message: result.message };
    case "executed":
      if (result.effect.kind === "compact_context") return { kind: "compact" };
      if (result.effect.kind === "promote_supervisor") return { kind: "supervisor" };
      if (result.effect.kind === "start_spec") return { kind: "spec", requirement: result.effect.requirement };
      return { kind: "model" };
  }
}
