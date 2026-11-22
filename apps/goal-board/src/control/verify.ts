import type { BrowserControlIntentCommand } from "../../../../packages/web-contracts/src/index";
import { permissionProfilesEqual } from "../permission-profile";
import { browserApi } from "../api";
import type { ControlVerification } from "./types";

/** 核验结论；只有 `not_applied` 允许以原身份重试，`expired` 表示目标 Run 已变化。 */
export type { ControlVerification };

/**
 * 按原意图身份核验一次结果不明的命令。
 *
 * @remarks
 * 复用各资源现有身份与修订，不建立通用收据存储：SessionInput 查 `inputId`
 * 收据，权限档位查当前三轴值与 revision，边界豁免查列表中的 `id`，Goal 查存在与
 * 归档状态，模型选择查当前目录，审批预检查当前 `pendingAction`。Plan Mode 读取
 * 目标终态的 `nextRunMode`：只有同一 Goal 的当前 Run 已显示预约才算确认，Run
 * 已变化时原意图过期。读取失败一律返回 `unknown`，不推断“未执行”。
 *
 * @param intent - 原始冻结意图。
 * @returns 核验结论。
 * @example
 * ```ts
 * const verification = await verifyControlIntent(intent);
 * ```
 */
export async function verifyControlIntent(intent: BrowserControlIntentCommand): Promise<ControlVerification> {
  switch (intent.kind) {
    case "create_session":
      return verifyCreateSession(intent.goalId, intent.inputId);
    case "session_input":
      return verifySessionInput(intent.goalId, intent.input.inputId);
    case "plan_mode":
      return verifyPlanModeReservation(intent.goalId, intent.runId);
    case "model_selection":
      return verifyModelSelection(intent.modelId);
    case "permission_profile":
      return verifyPermissionProfile(intent.profile, intent.expectedRevision);
    case "exemption_revoke":
      return verifyExemptionRevoked(intent.goalId, intent.runId, intent.exemptionId);
    case "goal_archive":
      return verifyGoalArchive(intent.goalId, intent.archived);
    case "goal_delete":
      return verifyGoalDeleted(intent.goalId);
    case "action_review":
      return verifyActionStillWaiting(intent.goalId, intent.actionId);
  }
}

async function verifyCreateSession(goalId: string, inputId: string): Promise<ControlVerification> {
  try {
    const state = await browserApi.readGoalSessionState(goalId);
    if (state.goal.goalId !== goalId) return "unknown";
  } catch {
    return "not_applied";
  }
  try {
    const receipt = await browserApi.readInputReceipt(goalId, inputId);
    if (!receipt.ok) return "unknown";
    return receiptVerdict(receipt);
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

async function verifyPlanModeReservation(goalId: string, runId: string): Promise<ControlVerification> {
  let state: Awaited<ReturnType<typeof browserApi.readGoalSessionState>>;
  try {
    state = await browserApi.readGoalSessionState(goalId);
  } catch {
    return "unknown";
  }
  const goal = state.goal;
  if (goal.goalId !== goalId) return "unknown";
  if (goal.currentRunId !== runId) return "expired";
  if (goal.nextRunMode === "plan") return "applied";
  if (goal.currentRunMode === "plan" && goal.runStatus === "created") return "applied";
  return "not_applied";
}

async function verifyModelSelection(modelId: string): Promise<ControlVerification> {
  try {
    const catalog = await browserApi.listModels();
    return catalog.currentModelId === modelId ? "applied" : "not_applied";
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

async function verifyGoalArchive(goalId: string, archived: boolean): Promise<ControlVerification> {
  try {
    const list = await browserApi.listGoals();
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
