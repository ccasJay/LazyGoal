import type { BrowserControlIntentCommand } from "../../../../packages/web-contracts/src/index";
import { permissionProfilesEqual } from "../permission-profile";
import { BrowserApiError, browserApi } from "../api";
import type { ControlVerification } from "./types";
import { isStopIntent, matchesStopReceipt, STOP_CHECK_TIMEOUT_MS, type StopIntent } from "./stop-intent";

/** 核验结论；只有 `not_applied` 允许以原身份重试，`expired` 表示目标 Run 已变化。 */
export type { ControlVerification };

/**
 * 按原意图身份核验一次结果不明的命令。
 *
 * @remarks
 * 复用各资源现有身份与修订，不建立通用收据存储：SessionInput 查 `inputId`
 * 收据，权限档位查当前三轴值与 revision，边界豁免查列表中的 `id`，Goal 查存在与
 * 归档状态，模型选择查当前目录，审批预检查当前 `pendingAction`。
 * 读取失败一律返回 `unknown`，不推断“未执行”。
 *
 * @param intent - 原始冻结意图。
 * @param archiveProjectId - 归档命令所属项目；省略则核验当前工作区。
 * @returns 核验结论。
 * @example
 * ```ts
 * const verification = await verifyControlIntent(intent);
 * ```
 */
export async function verifyControlIntent(intent: BrowserControlIntentCommand, archiveProjectId?: string): Promise<ControlVerification> {
  switch (intent.kind) {
    case "create_session":
      return verifyCreateSession(intent.goalId, intent.inputId);
    case "session_input":
      return isStopIntent(intent) ? verifyStopReceipt(intent) : verifySessionInput(intent.goalId, intent.input.inputId);
    case "model_selection":
      return verifyModelSelection(intent);
    case "permission_profile":
      return verifyPermissionProfile(intent.profile, intent.expectedRevision);
    case "exemption_revoke":
      return verifyExemptionRevoked(intent.goalId, intent.runId, intent.exemptionId);
    case "architecture_proposal_dismiss":
      return "unknown";
    case "goal_archive":
      return verifyGoalArchive(intent.goalId, intent.archived, archiveProjectId);
    case "goal_delete":
      return verifyGoalDeleted(intent.goalId);
    case "action_review":
      return verifyActionStillWaiting(intent.goalId, intent.actionId);
  }
}

/**
 * 核验首条消息的持久收据；pending 已预留原身份，未发布到队列，只允许原样完成提交。
 * 只有明确的 Goal 404 或未命中收据才允许重试。读取失败不能视为未创建。
 * @example await verifyCreateSession(goalId, inputId);
 */
export async function verifyCreateSession(goalId: string, inputId: string): Promise<ControlVerification> {
  try {
    const result = await browserApi.readInputReceipt(goalId, inputId);
    if (!result.ok) return "unknown";
    if (!result.found) return "not_applied";
    const receipt = result.receipt;
    if (receipt?.goalId !== goalId || receipt.inputId !== inputId || receipt.kind !== "message") return "unknown";
    if (receipt.status === "pending") return "unpublished";
    if (receipt.status === "cleared") return "expired";
    return receipt.status === "applied" ? "applied" : "unknown";
  } catch (error) {
    return error instanceof BrowserApiError && error.status === 404 && error.code.toLowerCase() === "goal_not_found"
      ? "not_applied" : "unknown";
  }
}

async function verifyStopReceipt(intent: StopIntent): Promise<ControlVerification> {
  try {
    const result = await browserApi.readInputReceipt(intent.goalId, intent.intentId, AbortSignal.timeout(STOP_CHECK_TIMEOUT_MS));
    if (!result.ok) return "unknown";
    if (!result.found) return "not_applied";
    if (!matchesStopReceipt(intent, result.receipt)) return "unknown";
    if (result.receipt.status === "rejected") return "rejected";
    return result.receipt.status === "pending" || result.receipt.status === "applied" ? "admitted" : "unknown";
  } catch {
    return "unknown";
  }
}

async function verifySessionInput(goalId: string, inputId: string): Promise<ControlVerification> {
  try {
    const receipt = await browserApi.readInputReceipt(goalId, inputId);
    if (!receipt.ok) return "unknown";
    return receiptVerdict(receipt);
  } catch {
    return "unknown";
  }
}

/**
 * 按持久化受理状态给出核验结论。
 *
 * @remarks
 * 只有 `applied` 收据能证明决定已保存；`pending` 表示已受理但尚未应用，必须继续
 * 可核验，不得显示为已保存。只有未命中收据才允许用原身份重试。
 */
function receiptVerdict(
  receipt: { readonly found: boolean; readonly receipt?: { readonly status: string } },
): ControlVerification {
  if (!receipt.found) return "not_applied";
  return receipt.receipt?.status === "applied" ? "applied" : "unknown";
}

async function verifyModelSelection(
  intent: Extract<BrowserControlIntentCommand, { readonly kind: "model_selection" }>,
): Promise<ControlVerification> {
  try {
    const state = await browserApi.readGoalSessionState(intent.goalId);
    if (state.goal.currentRunId !== intent.runId) return "expired";
    const { current } = await browserApi.listModelSources({
      goalId: intent.goalId,
      runId: intent.runId,
    });
    // A Goal without a saved selection cannot confirm the requested model change.
    if (current === undefined) return "unknown";
    if (current.modelId === intent.modelId && current.name === intent.name) return "applied";
    if (intent.commitRevision === undefined) return "not_applied";
    if (state.session?.runId === intent.runId && state.session.commitRevision === intent.commitRevision) {
      return "not_applied";
    }
    return "unknown";
  } catch {
    return "unknown";
  }
}

async function verifyPermissionProfile(
  profile: Extract<BrowserControlIntentCommand, { readonly kind: "permission_profile" }>["profile"],
  expectedRevision: number,
): Promise<ControlVerification> {
  try {
    const result = await browserApi.getPermissionProfile();
    if (!result.ok) return "unknown";
    if (permissionProfilesEqual(result.profile, profile)) return "applied";
    return result.revision === expectedRevision ? "not_applied" : "unknown";
  } catch {
    return "unknown";
  }
}

async function verifyExemptionRevoked(
  goalId: string,
  runId: string,
  exemptionId: string,
): Promise<ControlVerification> {
  try {
    const result = await browserApi.listPermissionExemptions(goalId, runId);
    if (!result.ok) return "unknown";
    return result.exemptions.some((exemption) => exemption.id === exemptionId && exemption.status !== "revoked")
      ? "not_applied"
      : "applied";
  } catch {
    return "unknown";
  }
}

async function verifyGoalArchive(goalId: string, archived: boolean, projectId?: string): Promise<ControlVerification> {
  try {
    const list = await browserApi.listGoals(undefined, projectId);
    const goal = list.goals.find((item) => item.goalId === goalId);
    if (goal === undefined) return "unknown";
    return goal.archived === archived ? "applied" : "not_applied";
  } catch {
    return "unknown";
  }
}

async function verifyGoalDeleted(goalId: string): Promise<ControlVerification> {
  try {
    const list = await browserApi.listGoals();
    return list.goals.some((item) => item.goalId === goalId) ? "not_applied" : "applied";
  } catch {
    return "unknown";
  }
}

async function verifyActionStillWaiting(goalId: string, actionId: string): Promise<ControlVerification> {
  try {
    const state = await browserApi.readGoalSessionState(goalId);
    return state.goal.pendingAction?.actionId === actionId ? "not_applied" : "unknown";
  } catch {
    return "unknown";
  }
}
