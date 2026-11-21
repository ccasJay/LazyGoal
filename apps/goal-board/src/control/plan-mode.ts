import type { BrowserControlIntentCommand } from "../../../../packages/web-contracts/src/index";
import { beginControlIntent } from "./reducer";
import type { ControlIntentState, ControlState } from "./types";

/**
 * 预约下一轮 Plan Mode 的冻结控制意图。
 *
 * @remarks
 * 身份由 `(goalId, runId, intentId)` 共同确定；页面只在同一目标上以同一身份重送，
 * 不得改写任何字段。
 *
 * @example
 * ```ts
 * const intent: PlanModeIntent = { kind: "plan_mode", intentId: "intent-1", goalId: "goal-1", runId: "run-1" };
 * ```
 */
export type PlanModeIntent = Extract<BrowserControlIntentCommand, { readonly kind: "plan_mode" }>;

/** 同标签页记录未决预约的存储键。 */
export const PLAN_MODE_STORAGE_KEY = "lazygoal.plan-mode-reservation";

const UNSETTLED_PHASES: ReadonlySet<ControlIntentState["phase"]> = new Set(["pending", "accepted", "unknown"]);

/**
 * 读取同标签页中尚未结算的冻结预约。
 *
 * @remarks
 * 不可读、内容不是数组或条目缺少稳定身份时按无记录处理；读取只恢复核验入口，
 * 不推断预约已经保存。
 *
 * @param storage - 同标签页存储；省略时使用 `sessionStorage`。
 * @returns 冻结的预约意图；没有记录时返回空数组。
 * @example
 * ```ts
 * const intents = readStoredPlanModeIntents();
 * ```
 */
export function readStoredPlanModeIntents(storage: Storage | undefined = defaultStorage()): readonly PlanModeIntent[] {
  if (storage === undefined) return [];
  let raw: string | null;
  try {
    raw = storage.getItem(PLAN_MODE_STORAGE_KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  return Array.isArray(parsed) ? parsed.filter(isPlanModeIntent) : [];
}

/**
 * 在网络提交前记录冻结意图。
 *
 * @remarks
 * 记录失败表示页面无法在刷新后恢复该目标的核验入口，调用方必须中止提交并向用户
 * 说明原因，而不是带着无法恢复的预约继续发送。
 *
 * @param intent - 即将提交的冻结意图。
 * @param storage - 同标签页存储；省略时使用 `sessionStorage`。
 * @throws 存储不可用或写入被拒绝时抛出原始错误。
 * @example
 * ```ts
 * rememberPlanModeIntent({ kind: "plan_mode", intentId, goalId, runId });
 * ```
 */
export function rememberPlanModeIntent(
  intent: PlanModeIntent,
  storage: Storage | undefined = defaultStorage(),
): void {
  if (storage === undefined) throw new Error("plan_mode_storage_unavailable");
  const stored = readStoredPlanModeIntents(storage);
  const index = stored.findIndex((entry) => entry.intentId === intent.intentId);
  const next = index < 0
    ? [...stored, intent]
    : stored.map((entry, position) => position === index ? intent : entry);
  storage.setItem(PLAN_MODE_STORAGE_KEY, JSON.stringify(next));
}

/**
 * 让记录与实际未决意图保持一致。
 *
 * @remarks
 * 已确认、明确拒绝或过期的预约不再保留；没有未决预约时删除记录。该同步是
 * 尽力而为的镜像，写入失败不改变内存中的门禁。
 *
 * @param intents - 当前控制状态保留的全部意图。
 * @param storage - 同标签页存储；省略时使用 `sessionStorage`。
 * @returns 无。
 * @example
 * ```ts
 * syncPlanModeIntents(state.intents);
 * ```
 */
export function syncPlanModeIntents(
  intents: readonly ControlIntentState[],
  storage: Storage | undefined = defaultStorage(),
): void {
  if (storage === undefined) return;
  const unsettled = intents
    .filter((entry) => entry.intent.kind === "plan_mode" && UNSETTLED_PHASES.has(entry.phase))
    .map((entry) => entry.intent as PlanModeIntent);
  try {
    if (unsettled.length === 0) storage.removeItem(PLAN_MODE_STORAGE_KEY);
    else storage.setItem(PLAN_MODE_STORAGE_KEY, JSON.stringify(unsettled));
  } catch {
    // 镜像失败只损失刷新后的核验入口；内存门禁仍然有效。
  }
}

/**
 * 把同标签页记录的预约接回控制状态。
 *
 * @remarks
 * 恢复的意图以 `unknown` 登记：整页刷新前请求可能已被受理，调用方必须先按目标
 * 核验再结算，不得直接当作已确认。
 *
 * @param state - 尚未登记预约的控制状态。
 * @param storage - 同标签页存储；省略时使用 `sessionStorage`。
 * @returns 接回未决预约后的状态。
 * @example
 * ```ts
 * const restored = restorePlanModeIntents(createControlState());
 * ```
 */
export function restorePlanModeIntents(
  state: ControlState,
  storage: Storage | undefined = defaultStorage(),
): ControlState {
  return readStoredPlanModeIntents(storage).reduce(
    (current, intent) => beginControlIntent(current, intent, "unknown"),
    state,
  );
}

/**
 * 判断当前 Goal 是否存在尚未结算的 Plan Mode 预约。
 *
 * @remarks
 * 预约开始提交到确认、明确拒绝或过期之前，同一 Goal 的普通消息提交与再次预约都必须
 * 经过这一门禁，避免普通 Run 抢先消费未结算的模式意图。
 *
 * @param intents - 当前控制状态保留的全部意图。
 * @param goalId - 目标 Goal 的稳定标识。
 * @returns 存在 `pending`、`accepted` 或 `unknown` 阶段的预约时为 `true`。
 * @example
 * ```ts
 * if (hasUnsettledPlanModeIntent(state.intents, goalId)) return;
 * ```
 */
export function hasUnsettledPlanModeIntent(
  intents: readonly ControlIntentState[],
  goalId: string,
): boolean {
  return intents.some((entry) => entry.intent.kind === "plan_mode"
    && entry.intent.goalId === goalId
    && UNSETTLED_PHASES.has(entry.phase));
}

function isPlanModeIntent(value: unknown): value is PlanModeIntent {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return candidate.kind === "plan_mode"
    && isStableId(candidate.intentId)
    && isStableId(candidate.goalId)
    && isStableId(candidate.runId);
}

function isStableId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function defaultStorage(): Storage | undefined {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
}
