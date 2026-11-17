import assert from "node:assert/strict";
import test from "node:test";
import { displayStepBySequence, trajectoryStepLabel } from "../src/trajectory-display-step";

test("unscoped program calls follow the visible Step until the next Step", () => {
  const steps = displayStepBySequence([
    { sequence: 1, eventType: "run_started" },
    { sequence: 5, eventType: "model_repair_attempt_started", stepIndex: 1 },
    { sequence: 10, eventType: "decision_received" },
    { sequence: 12, eventType: "model_repair_attempt_started", stepIndex: 2 },
    { sequence: 19, eventType: "tool_started" },
    { sequence: 27, eventType: "tool_started" },
    { sequence: 51, eventType: "model_repair_attempt_started", stepIndex: 3 },
    { sequence: 208, eventType: "run_completed" },
    { sequence: 209, eventType: "context_epoch_closed" },
  ]);
  assert.deepEqual([...steps], [[5, 1], [10, 1], [12, 2], [19, 2], [27, 2], [51, 3]]);
});

test("a page without a visible Step start leaves earlier events ungrouped", () => {
  assert.deepEqual([...displayStepBySequence([
    { sequence: 102, eventType: "tool_started" },
    { sequence: 115, eventType: "model_repair_attempt_started", stepIndex: 4 },
  ])], [[115, 4]]);
});


test("detail distinguishes recorded and display-only Step from run boundaries", () => {
  const entries = [
    { sequence: 1, eventType: "run_started" },
    { sequence: 2, eventType: "decision_received", stepIndex: 3 },
    { sequence: 3, eventType: "tool_started" },
    { sequence: 4, eventType: "run_completed" },
  ];
  const steps = displayStepBySequence(entries);
  assert.equal(trajectoryStepLabel(entries[0], steps), "Run");
  assert.equal(trajectoryStepLabel(entries[1], steps), "Step 3");
  assert.equal(trajectoryStepLabel(entries[2], steps), "Step 3 (display group)");
  assert.equal(trajectoryStepLabel(entries[3], steps), "Run");
  assert.equal(trajectoryStepLabel(undefined, steps), "Not recorded");
});

test("filtered windows and unverified page boundaries never propagate Step context", () => {
  const entries = [
    { sequence: 1, eventType: "tool_started" },
    { sequence: 2, eventType: "decision_received", stepIndex: 2 },
    { sequence: 3, eventType: "tool_started" },
    { sequence: 4, eventType: "tool_finished" },
    { sequence: 5, eventType: "decision_received", stepIndex: 4 },
    { sequence: 6, eventType: "tool_started" },
  ];
  const boundary = displayStepBySequence(entries, { boundaries: [4] });
  assert.equal(trajectoryStepLabel(entries[0], boundary), "Not recorded");
  assert.equal(trajectoryStepLabel(entries[2], boundary), "Step 2 (display group)");
  assert.equal(trajectoryStepLabel(entries[3], boundary), "Not recorded");
  assert.equal(trajectoryStepLabel(entries[5], boundary), "Step 4 (display group)");
  const filtered = displayStepBySequence(entries, { infer: false });
  assert.equal(trajectoryStepLabel(entries[1], filtered), "Step 2");
  assert.equal(trajectoryStepLabel(entries[2], filtered), "Not recorded");
});
