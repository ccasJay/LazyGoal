import type { BrowserTrajectoryEntry } from "../../../packages/web-contracts/src/index";

/** 仅为当前已加载事件推导列表归组，不修改事件记录的 Step 索引。 */
export function displayStepBySequence(entries: readonly Pick<BrowserTrajectoryEntry, "sequence" | "eventType" | "stepIndex">[], options: { infer?: boolean; boundaries?: readonly number[] } = {}): Map<number, number> {
  const steps = new Map<number, number>();
  let activeStep: number | undefined;
  const boundaries = [...(options.boundaries ?? [])].sort((a, b) => a - b);
  let boundaryIndex = 0;
  for (const entry of entries) {
    while (boundaryIndex < boundaries.length && boundaries[boundaryIndex]! <= entry.sequence) { activeStep = undefined; boundaryIndex++; }
    if (["run_completed", "run_failed", "run_cancelled"].includes(entry.eventType)) {
      activeStep = undefined;
      continue;
    }
    if (entry.stepIndex !== undefined) activeStep = entry.stepIndex;
    if (entry.stepIndex !== undefined || (options.infer !== false && activeStep !== undefined)) steps.set(entry.sequence, activeStep!);
  }
  return steps;
}

export function trajectoryStepLabel(entry: Pick<BrowserTrajectoryEntry, "sequence" | "eventType" | "stepIndex"> | undefined, steps: ReadonlyMap<number, number>): string {
  if (entry === undefined) return "Not recorded";
  if (entry.stepIndex !== undefined) return `Step ${entry.stepIndex}`;
  if (["run_created", "run_started", "run_completed", "run_failed", "run_cancelled"].includes(entry.eventType)) return "Run";
  const step = steps.get(entry.sequence);
  return step === undefined ? "Not recorded" : `Step ${step} (display group)`;
}
