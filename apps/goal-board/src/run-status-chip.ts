import type { BrowserRunStatus } from "../../../packages/web-contracts/src/index";

/**
 * 当前 Goal 已加载的 Run 状态。只可用于匹配 id 的 Run；历史条目不得借用中断标记。
 * @example
 * ```ts
 * const active: CurrentRunChipState = { id: "run-1", status: "running", interrupted: true };
 * ```
 */
export interface CurrentRunChipState {
  readonly id: string;
  readonly status: BrowserRunStatus;
  readonly interrupted: boolean;
}

type RunChipState = BrowserRunStatus | "interrupted" | "loading";
const chips = {
  created:     { label: "Starting",    tone: "ui-chip-plain" },
  running:     { label: "Running",     tone: "ui-chip-accent" },
  waiting:     { label: "Waiting",     tone: "ui-chip-warn" },
  completed:   { label: "Finished",    tone: "ui-chip-plain" },
  failed:      { label: "Failed",      tone: "ui-chip-bad" },
  cancelled:   { label: "Stopped",     tone: "ui-chip-plain" },
  interrupted: { label: "Interrupted", tone: "ui-chip-warn" },
  loading:     { label: "Loading",     tone: "ui-chip-plain" },
} as const satisfies Record<RunChipState, { label: string; tone: string }>;

/**
 * 当前 Run 的徽章跟随已加载的 Goal 状态；历史 Run 使用各自记录。
 * `completed` 只表示 Run 已结束，不携带独立验收结果。
 */
export function runStatusChip(runId: string, recorded: BrowserRunStatus | undefined, current: CurrentRunChipState) {
  const state = runId === current.id
    ? current.interrupted ? "interrupted" : current.status
    : recorded ?? "loading";
  return { state, ...chips[state] };
}
