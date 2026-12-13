import type { BrowserModelInputSummary, BrowserModelRepairAttemptStartedPayload, BrowserTrajectoryDetail, BrowserTrajectoryEntry, BrowserTrajectoryRun } from "../../../packages/web-contracts/src/index";

/**
 * 从服务端轨迹目录或直达事件页取得稳定的 Run 序号，不用已加载页数推算。
 * @remarks 目录不包含直达目标时仍保留选中项；事件页未到达前只显示身份。
 * @example
 * ```ts
 * const options = trajectoryRunOptions(runs, runId, page?.run, currentRun.id);
 * ```
 */
export function trajectoryRunOptions(
  runs: readonly BrowserTrajectoryRun[],
  runId: string,
  pageRun: BrowserTrajectoryRun | undefined,
  currentRunId: string,
) {
  const label = (run: BrowserTrajectoryRun) => `Run ${run.runOrder + 1}${run.runId === currentRunId ? " (current)" : ""}`;
  const options = runs.map(run => ({ runId: run.runId, label: label(run) }));
  if (!runs.some(run => run.runId === runId)) {
    options.push({ runId, label: pageRun?.runId === runId ? label(pageRun) : runId.slice(0, 12) });
  }
  return options;
}

/**
 * 只关联已加载且归属一致的显式反馈，不为显示原因预取事件或跨页猜测。
 * @example
 * ```ts
 * const source = outputRetrySource(detail.event, entries);
 * ```
 */
export function outputRetrySource(event: BrowserTrajectoryDetail["event"], entries: readonly BrowserTrajectoryEntry[]) {
  if (event.eventType !== "model_repair_attempt_started") return undefined;
  const payload = event.payload as unknown as BrowserModelRepairAttemptStartedPayload;
  const retry = payload.outputRetry;
  if (!retry || !event.executionUnitId || !payload.stage) return undefined;
  return entries.find(entry => entry.eventId === retry.feedbackEventId
    && entry.eventType === "model_repair_feedback_recorded" && entry.sequence < event.sequence
    && entry.executionUnitId === event.executionUnitId && entry.modelStage === payload.stage
    && entry.stepIndex === event.stepIndex);
}

/**
 * 仅给服务端明确标注为输出拒绝的反馈加警示色，未知或续写反馈用中性样式。
 * @example
 * ```ts
 * const tone = feedbackTone(entry);
 * ```
 */
export function feedbackTone(entry: BrowserTrajectoryEntry) {
  return entry.title === "Output rejected" ? "rejected" : "feedback";
}

/**
 * 当前事件页中可证明的请求结果；Prepared 不意味着供应商已收到请求。
 * @example
 * ```ts
 * const result = requestResult(call, calls, entries);
 * ```
 */
export type RequestResult = { status: "prepared" | "accepted" | "rejected" | "feedback"; label: string; entry?: BrowserTrajectoryEntry };

/**
 * 优先用 callId 关联成功帧；模型反馈仅在同执行单元、同阶段的严格时间窗口内关联。
 * @remarks 缺页、过滤或相同准备时间导致归属不明确时保留 Prepared，不补造结果。
 */
export function requestResult(call: BrowserModelInputSummary, calls: readonly BrowserModelInputSummary[], entries: readonly BrowserTrajectoryEntry[], allowFeedback = true): RequestResult {
  const accepted = entries.find(entry => entry.eventType === "model_context_frame" && entry.modelCallId === call.callId);
  if (accepted) return { status: "accepted", label: "Output accepted", entry: accepted };
  if (!allowFeedback || !call.executionUnitId) return { status: "prepared", label: "Input prepared" };
  const peers = calls.filter(other => other.executionUnitId === call.executionUnitId && other.stage === call.stage);
  const start = Date.parse(call.occurredAt);
  if (!Number.isFinite(start) || peers.some(other => other.callId !== call.callId && Date.parse(other.occurredAt) === start)) return { status: "prepared", label: "Input prepared" };
  const nextAttemptTimes = entries.filter(entry => entry.eventType === "model_repair_attempt_started" && entry.executionUnitId === call.executionUnitId && entry.modelStage === call.stage && Date.parse(entry.occurredAt) > start).map(entry => Date.parse(entry.occurredAt));
  const end = Math.min(...peers.filter(other => Date.parse(other.occurredAt) > start).map(other => Date.parse(other.occurredAt)), ...nextAttemptTimes);
  const feedback = entries.filter(entry => entry.eventType === "model_repair_feedback_recorded" && entry.executionUnitId === call.executionUnitId && entry.modelStage === call.stage && Date.parse(entry.occurredAt) > start && Date.parse(entry.occurredAt) < end);
  if (feedback.length !== 1) return { status: "prepared", label: "Input prepared" };
  const entry = feedback[0]!;
  return { status: feedbackTone(entry), label: entry.title, entry };
}
