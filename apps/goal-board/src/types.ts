import type {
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
  planCommandDefinition,
  supergoalCommandDefinition,
  type ModelCommandEffect,
  type SlashCommandEffect,
} from "../../../packages/slash-command/src/index";
import { BrowserApiError } from "./api";

export type GoalStatus = "Ready" | "Running" | "Needs input" | "Completed" | "Stopped";
export type SessionTab = "Board" | "Activity" | "Plan" | "Trajectory";
export type MetricsState = { readonly kind: "ready"; readonly value: SessionMetricsSnapshot } | { readonly kind: "error" };
export type QueuedInput = { readonly messageId: string; readonly content: string };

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
  | { readonly kind: "approve_task"; readonly runId: string; readonly requestId: string }
  | {
      readonly kind: "approve_plan_route_revision";
      readonly runId: string;
      readonly requestId: string;
    }
  | {
      readonly kind: "reject_plan_route_revision";
      readonly runId: string;
      readonly requestId: string;
    }
  | {
      readonly kind: "feedback_task";
      readonly runId: string;
      readonly requestId: string;
      readonly feedback: string;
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
    case "approve_task":
      return { kind: "approve_task" };
    case "approve_plan_route_revision":
      return { kind: "approve_plan_route_revision" };
    case "reject_plan_route_revision":
      return { kind: "reject_plan_route_revision" };
    case "feedback_task":
      return { kind: "feedback_task", feedback: command.feedback };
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
    case "approve_task":
      return { kind: "approve_task", runId: view.runId, requestId };
    case "approve_plan_route_revision":
      return { kind: "approve_plan_route_revision", runId: view.runId, requestId };
    case "reject_plan_route_revision":
      return { kind: "reject_plan_route_revision", runId: view.runId, requestId };
    case "feedback_task":
      return { kind: "feedback_task", runId: view.runId, requestId, feedback: response.feedback };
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

export const statuses: readonly GoalStatus[] = [
  "Ready",
  "Running",
  "Needs input",
  "Completed",
  "Stopped",
];

export const slashCommands = createSlashCommandRegistry<SlashCommandEffect>();
slashCommands.register(planCommandDefinition);
slashCommands.register(modelCommandDefinition);
slashCommands.register(compactCommandDefinition);
slashCommands.register(supergoalCommandDefinition);

export type ModelPickerTarget =
  | { readonly kind: "draft" }
  | { readonly kind: "goal"; readonly goalId: string; readonly runId: string };

export function statusFromRun(status: BrowserGoalListItem["runStatus"]): GoalStatus {
  switch (status) {
    case "created": return "Ready";
    case "running": return "Running";
    case "waiting": return "Needs input";
    case "completed": return "Completed";
    case "failed":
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
 * 计算 Goal 卡片的状态标签与样式类名。
 *
 * @remarks
 * 统一看板卡片与详情状态：异常失败明确标记为 Failed（配合红色样式）；正常或用户终止标记为 Stopped。
 */
export function cardStatusPresentation(status: BrowserGoalListItem["runStatus"]): StatusPresentation {
  switch (status) {
    case "created":
      return { label: "Ready", className: "ready" };
    case "running":
      return { label: "Running", className: "running" };
    case "waiting":
      return { label: "Needs input", className: "needs-input" };
    case "completed":
      return { label: "Completed", className: "completed" };
    case "failed":
      return { label: "Failed", className: "failed" };
    case "cancelled":
      return { label: "Stopped", className: "stopped" };
  }
}

/**
 * 计算会话详情页顶部状态的指示样式。
 */
export function sessionStatusTone(session: BrowserGoalSessionState): string {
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
      return "completed";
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
  if (session.pendingAction?.status === "outcome_unknown") return "Outcome needs review";
  if (session.pendingAction?.status === "awaiting_approval") return "Awaiting approval";
  if (session.pendingAction?.status === "approved") return "Action accepted";
  if (session.interaction?.kind === "task_approval") return "Awaiting task approval";
  if (session.interaction !== undefined) return "Awaiting your response";
  if (session.runStatus === "cancelled") return "Stopped";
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

export function metricCoverage(metrics: Pick<SessionMetricsSnapshot, "coverage" | "missingCalls">): string | null {
  if (metrics.coverage === "unavailable") return "Usage unavailable";
  if (metrics.coverage === "partial") return metrics.missingCalls > 0
    ? `${metrics.missingCalls} call${metrics.missingCalls === 1 ? "" : "s"} unreported`
    : "Partial coverage";
  return null;
}

export function committedStepCount(value: BrowserGoalSession): number {
  return value.runs.reduce((total, run) => total + run.steps.length, 0);
}

export function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Updated";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
}

export function errorMessage(error: unknown): string {
  if (error instanceof BrowserApiError) {
    switch (error.code) {
      case "unauthorized": return "This browser link has expired. Restart `lazygoal web` and open its new link.";
      case "goal_busy": return "Another Goal is active. Check its progress before trying again.";
      case "plan_mode_busy": return "Plan Mode can only be selected before this Run starts or after it ends.";
      case "plan_mode_failed": return "The local service could not save the Plan Mode selection.";
      case "model_not_selectable": return "This model is unavailable. Choose another model from the current provider.";
      case "reasoning_effort_unsupported": return "This model does not support the selected thinking effort.";
      case "model_switch_not_allowed": return "This Run cannot change models at its current step.";
      case "model_catalog_authentication": return "Model catalog authentication failed. Check the provider credentials.";
      case "model_catalog_permission": return "The provider denied access to its model catalog.";
      case "model_catalog_protocol": return "The provider returned an invalid model catalog.";
      case "model_catalog_unavailable": return "The model catalog is unavailable. Retry after the provider connection recovers.";
      case "model_selection_failed": return "The local service could not save this model selection.";
      case "model_restore_failed": return "The saved model binding could not be restored. This Run was not advanced.";
      case "invalid_model_selection": return "Choose a valid model from this list.";
      case "goal_not_found": return "This Goal is no longer available in the current workspace.";
      case "context_compaction_unavailable": return "The working window cannot be compacted right now. Wait for the current action to settle, then retry /compact.";
      case "activity_read_failed": return "This Goal's saved Activity could not be read. Its local history may be from an incompatible version.";
      case "stale_run":
      case "stale_request":
      case "action_not_waiting":
      case "goal_not_waiting": return "The session changed. The latest saved state is being loaded.";
      case "structured_interaction_required": return "Use the answer or approval form shown for this request.";
      case "request_too_large": return "This request is too long. Shorten it and try again.";
      case "goal_id_conflict": return "A Goal with this request identity already exists.";
      case "input_conflict": return "A request with this identity was already submitted. Reload the board before retrying.";
      case "execution_unavailable": return "The local execution service is unavailable, so this Goal was not started. Retry in a moment. If it keeps failing, start `lazygoal web` with a shorter TMPDIR: local Worker sockets are limited to roughly 100 characters.";
      case "create_failed": return "The local service could not finish creating this Goal. Your draft is kept; retry to try again.";
      case "profile_not_found": return "The selected Agent profile is no longer available. Choose another profile and retry.";
      case "goal_unreadable": return "The saved Goal for this request could not be read. Its local data may be from an incompatible version.";
      case "service_shutting_down": return "The local service is shutting down. Restart `lazygoal web` before retrying.";
      case "invalid_plan_mode_command": return "This session cannot change Plan Mode because its Run identity is invalid.";
      case "invalid_goal_input":
      case "invalid_message": return "Enter a non-empty Goal or message.";
      default: return `The local service could not complete this request (${error.code}).`;
    }
  }
  if (error instanceof Error && error.message === "browser_session_token_missing") {
    return "Open the local link printed by `lazygoal web` to connect this board.";
  }
  if (error instanceof Error && error.message === "Failed to fetch") {
    return "Could not reach the local service. Check that LazyGoal is still running, then retry.";
  }
  return "Could not load the latest saved state. Retry to reconnect.";
}

export type BrowserInputDispatch =
  | { readonly kind: "text"; readonly content: string }
  | { readonly kind: "plan" }
  | { readonly kind: "model" }
  | { readonly kind: "compact" }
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
      return result.effect.kind === "enter_plan_mode"
        ? { kind: "plan" }
        : result.effect.kind === "compact_context"
          ? { kind: "compact" }
          : result.effect.kind === "promote_supervisor"
            ? { kind: "supervisor" }
            : { kind: "model" };
  }
}
