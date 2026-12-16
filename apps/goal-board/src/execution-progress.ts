import type { BrowserGoalEvent } from "../../../packages/web-contracts/src/index";

/**
 * 当前连接实际观察到的公开执行阶段，不作为持久化历史或 Runtime 状态。
 *
 * @remarks
 * 最多保留 20 条；只保存事件语义与安全摘要，不复制正文、参数或推理。浏览器接收时间
 * 用于识别长时间没有新输出，不代表服务端运行时长。
 *
 * @example
 * ```ts
 * const entries = recordExecutionProgress([], event, Date.now(), 1);
 * ```
 */
export interface ExecutionProgressEntry {
  /** 当前连接内递增的展示身份。 */
  readonly id: number;
  /** 本连接内的事件发生顺序；同一节点更新时保持不变。 */
  readonly order: number;
  /** 实际来源 Run；后继 Run 不继承前一 Run 的提示。 */
  readonly runId: string;
  /** 最后观察的公开事件种类。 */
  readonly kind: string;
  /** 用户可理解的工作描述。 */
  readonly label: string;
  /** 如有，保存工具操作或失败的安全摘要。 */
  readonly detail?: string;
  /** 最近收到同一操作公开事件的浏览器时间（毫秒）。 */
  readonly lastObservedAt: number;
  /** 已知的执行单元；用于归入对应步骤及定位真实轨迹。 */
  readonly executionUnitId?: string;
  /** 工具事件的真实 Action 身份；用于归入对应步骤，不能按相邻位置猜测。 */
  readonly actionId?: string;
}

/** 同一模型调用的正文与公开推理均表示收到新响应。 */
export function isModelOutput(kind: ExecutionProgressEntry["kind"] | undefined): boolean {
  return kind === "assistant_text_delta" || kind === "assistant_reasoning_delta";
}

/**
 * 将有意义的进度变化追加到当前连接的有界记录中。
 * @remarks 同类正文与公开推理增量不追加条目，只更新该条目的最近接收时间。
 * @param entries - 此连接已观察的进度。
 * @param event - 已通过 wire 校验的公开事件。
 * @param observedAt - 浏览器实际接收时间。
 * @param order - 本连接内的事件发生顺序；仅新建条目时使用。
 * @returns 最多 20 条新记录；无语义变化时返回原引用。
 */
export function recordExecutionProgress(entries: readonly ExecutionProgressEntry[], event: BrowserGoalEvent, observedAt: number, order: number): readonly ExecutionProgressEntry[] {
  if (event.type !== "activity") return entries;
  const activity = event.activity;
  let label: string;
  let detail: string | undefined;
  switch (activity.kind) {
    case "model_started":
      label = activity.stage === "decide" ? "Choosing next action…"
        : activity.stage === "think" ? "Thinking…" : "Waiting for model…";
      break;
    case "model_completed":
      label = "Processing response…";
      break;
    case "step_started":
      label = "Starting next step…";
      break;
    case "assistant_reasoning_delta":
      label = "Thinking…";
      break;
    case "assistant_text_delta":
      label = "Writing response…";
      break;
    case "tool_started":
      label = "Running tool…";
      detail = activity.inputSummary;
      break;
    case "tool_finished":
      label = "Processing tool result…";
      break;
    case "tool_attempt_failed":
      label = `Tool attempt ${activity.attempt} failed`;
      detail = activity.reason;
      break;
    case "tool_attempt_started":
      label = `Running tool attempt ${activity.attempt}`;
      break;
    default: return entries;
  }
  const previous = entries.at(-1);
  const actionId = "actionId" in activity ? activity.actionId : undefined;
  const origin = actionId === undefined
    ? previous?.runId === event.runId && (previous.kind === "model_started" || isModelOutput(previous.kind))
      && (activity.kind === "model_completed" || isModelOutput(activity.kind)) ? previous : undefined
    : [...entries].reverse().find(entry => entry.runId === event.runId && entry.actionId === actionId);
  const executionUnitId = "executionUnitId" in activity ? activity.executionUnitId : origin?.executionUnitId;
  if (previous?.runId === event.runId && previous.kind === activity.kind && previous.label === label && previous.detail === detail
    && previous.actionId === actionId && previous.executionUnitId === executionUnitId
    && activity.kind !== "model_started" && activity.kind !== "tool_started" && activity.kind !== "step_started") {
    return [...entries.slice(0, -1), { ...previous, lastObservedAt: observedAt }];
  }
  return [...entries, {
    id: (previous?.id ?? 0) + 1, order, runId: event.runId, kind: activity.kind, label, lastObservedAt: observedAt,
    ...(detail === undefined ? {} : { detail }),
    ...(executionUnitId === undefined ? {} : { executionUnitId }),
    ...(actionId === undefined ? {} : { actionId }),
  }].slice(-20);
}
