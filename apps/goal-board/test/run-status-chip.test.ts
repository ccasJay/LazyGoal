import assert from "node:assert/strict";
import test from "node:test";
import type { BrowserRunStatus } from "../../../packages/web-contracts/src/index";
import { runStatusChip } from "../src/run-status-chip";

const current = { id: "active", status: "running", interrupted: false } as const;
test("ended Runs use a neutral Finished badge while failures remain explicit", () => {
  const cases = [
    ["created", "Starting", "ui-chip-plain"], ["running", "Running", "ui-chip-accent"],
    ["waiting", "Waiting", "ui-chip-warn"], ["completed", "Finished", "ui-chip-plain"],
    ["failed", "Failed", "ui-chip-bad"], ["cancelled", "Stopped", "ui-chip-plain"],
  ] as const satisfies ReadonlyArray<readonly [BrowserRunStatus, string, string]>;
  for (const [state, label, tone] of cases) {
    assert.deepEqual(runStatusChip("older", state, current), { state, label, tone });
  }
});

test("live state supersedes stale catalog status only for the current Run", () => {
  const interrupted = { ...current, interrupted: true };
  assert.deepEqual(runStatusChip(current.id, "completed", interrupted), { state: "interrupted", label: "Interrupted", tone: "ui-chip-warn" });
  assert.equal(runStatusChip(current.id, "completed", { ...current, status: "waiting" }).label, "Waiting");
  assert.equal(runStatusChip("older", "cancelled", interrupted).label, "Stopped");
  assert.deepEqual(runStatusChip("older", undefined, interrupted), { state: "loading", label: "Loading", tone: "ui-chip-plain" });
});
