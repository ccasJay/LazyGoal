import {
  browserControlIntentCommandBinding,
  type BrowserControlIntentCommand,
  type BrowserSessionInputCommand,
  type BrowserSessionInputReceipt,
} from "../../../../packages/web-contracts/src/index";

/** 取消仅携带不透明的 Goal、Run 与输入身份，无正文或授权。 */
export type StopIntent = Extract<BrowserControlIntentCommand, { kind: "session_input" }> & {
  readonly input: Extract<BrowserSessionInputCommand, { kind: "interrupt" }>;
};

/** 浏览器最多等六秒确认 Stop；超时只影响观察，不撤销宿主命令。 */
export const STOP_SUBMIT_TIMEOUT_MS = 6_000;
/** 单次主动核验同样有界，无论连接或响应正文是否返回。 */
export const STOP_CHECK_TIMEOUT_MS = 3_000;

/** 区分中断与继续执行；同一输入身份适用于初次提交和重试。 */
export function isStopIntent(intent: BrowserControlIntentCommand): intent is StopIntent {
  return intent.kind === "session_input" && intent.input.kind === "interrupt";
}

/** 不使用不同 Goal、Run 或命令的收据结算本次 Stop。 */
export function matchesStopReceipt(intent: StopIntent, receipt: BrowserSessionInputReceipt): boolean {
  return receipt.kind === "interrupt" && receipt.goalId === intent.goalId
    && receipt.inputId === intent.intentId && receipt.targetRunId === intent.input.runId
    && (receipt.status !== "applied" || receipt.appliedRunId === intent.input.runId);
}

function key(projectId: string | null, goalId: string): string {
  return "lazygoal:pending-stop:" + JSON.stringify([projectId, goalId]);
}

/** 恢复本标签页、此项目及此 Goal 的未结算身份。恢复不重发命令。 */
export function readStopAttempt(projectId: string | null, goalId: string): StopIntent | undefined {
  try {
    const raw = window.sessionStorage.getItem(key(projectId, goalId));
    if (raw === null) return undefined;
    const result = browserControlIntentCommandBinding.read(JSON.parse(raw), "reject");
    if (!result.ok || !isStopIntent(result.data) || result.data.goalId !== goalId
      || result.data.intentId !== result.data.input.inputId) return undefined;
    return result.data;
  } catch { return undefined; }
}

/** 写入待核验身份，不包含连接凭证、消息或 Activity。 */
export function rememberStopAttempt(projectId: string | null, intent: StopIntent): void {
  try {
    window.sessionStorage.setItem(key(projectId, intent.goalId), JSON.stringify(intent));
  } catch { /* 存储受限时保留内存意图。 */ }
}

/** 只清除相同输入；旧 Run 的迟到结果不能清掉较新的 Stop。 */
export function forgetStopAttempt(projectId: string | null, intent: StopIntent): void {
  try {
    if (readStopAttempt(projectId, intent.goalId)?.intentId === intent.intentId) {
      window.sessionStorage.removeItem(key(projectId, intent.goalId));
    }
  } catch { /* 不影响已确认的服务端状态。 */ }
}
