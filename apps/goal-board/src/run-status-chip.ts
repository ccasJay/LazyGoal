import type { BrowserRunStatus } from "../../../packages/web-contracts/src/index";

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
  completed:   { label: "Completed",   tone: "ui-chip-ok" },
  failed:      { label: "Failed",      tone: "ui-chip-bad" },
  cancelled:   { label: "Stopped",     tone: "ui-chip-plain" },
  interrupted: { label: "Interrupted", tone: "ui-chip-warn" },
  loading:     { label: "Loading",     tone: "ui-chip-plain" },
} as const satisfies Record<RunChipState, { label: string; tone: string }>;

/** The current Run follows live Goal state; a historical Run never borrows its status. */
export function runStatusChip(runId: string, recorded: BrowserRunStatus | undefined, current: CurrentRunChipState) {
  const state = runId === current.id
    ? current.interrupted ? "interrupted" : current.status
    : recorded ?? "loading";
  return { state, ...chips[state] };
}
