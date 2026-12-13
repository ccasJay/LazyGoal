import assert from "node:assert/strict";
import { test } from "node:test";
import type { BrowserModelInputSummary, BrowserTrajectoryDetail, BrowserTrajectoryEntry } from "../../../packages/browser/src/index";
import { outputRetrySource, requestResult, trajectoryRunOptions } from "../src/trajectory-presentation";

const call = (id: string, time: number): BrowserModelInputSummary => ({ goalId: "goal", runId: "run", callId: id, executionUnitId: "unit", stepIndex: 2, stage: "decide", occurredAt: new Date(time).toISOString(), systemVersion: "hash", firstSystem: false, systemChanged: false, previousCallId: null, messages: [], omittedMessageCount: 0 });
const feedback = (sequence: number, time: number): BrowserTrajectoryEntry => ({ eventId: `event-${sequence}`, sequence, occurredAt: new Date(time).toISOString(), eventType: "model_repair_feedback_recorded", category: "decision", executionUnitId: "unit", stepIndex: 2, modelStage: "decide", title: "Output rejected", preview: "path: required", previewTruncated: false });

test("committed feedback belongs to one prepared request, not another retry or stage", () => {
  const calls = [call("first", 100), call("second", 200), call("third", 300)];
  const entries = [feedback(20, 150), feedback(24, 250), feedback(28, 350)];
  assert.deepEqual(calls.map(value => requestResult(value, calls, entries).entry?.sequence), [20, 24, 28]);
  assert.equal(requestResult(calls[0]!, calls, [{ ...entries[0]!, executionUnitId: "other" }]).status, "prepared");
  assert.equal(requestResult(calls[0]!, calls, [{ ...entries[0]!, modelStage: "think" }]).status, "prepared");
  assert.equal(requestResult(calls[0]!, calls, entries, false).status, "prepared");
});

test("continuations and neutral historical feedback are not failed model requests", () => {
  const first = call("first", 100);
  assert.equal(requestResult(first, [first], [feedback(1, 150)]).status, "rejected");
  for (const title of ["Continuation needed", "Model response feedback"]) {
    const result = requestResult(first, [first], [{ ...feedback(1, 150), title }]);
    assert.equal(result.status, "feedback");
    assert.equal(result.label, title);
  }
});

test("an output retry links only its own earlier, loaded rejection", () => {
  const source = feedback(7, 100);
  const event = {
    eventType: "model_repair_attempt_started", sequence: 9, executionUnitId: "unit", stepIndex: 2,
    payload: {
      type: "model_repair_attempt_started", stage: "decide", attempt: 2,
      outputRetry: { feedbackEventId: source.eventId, code: "INVALID_JSON" },
    },
  } as BrowserTrajectoryDetail["event"];
  assert.equal(outputRetrySource(event, [source]), source);
  assert.equal(outputRetrySource(event, []), undefined);
  assert.equal(outputRetrySource({ ...event, payload: { type: event.eventType, attempt: 2 } }, [source]), undefined);
  for (const other of [{ eventId: "other" }, { sequence: 10 }, { stepIndex: 3 }, { executionUnitId: "other" }, { modelStage: "think" as const }]) {
    assert.equal(outputRetrySource(event, [{ ...source, ...other }]), undefined);
  }
});

test("ambiguous timing and duplicate feedback do not fabricate a result; accepted frames use call identity", () => {
  const first = call("first", 100);
  assert.equal(requestResult(first, [first, call("same-time", 100)], [feedback(1, 150)]).status, "prepared");
  assert.equal(requestResult(first, [first], [feedback(1, 150), feedback(2, 160)]).status, "prepared");
  assert.equal(requestResult(first, [first], [{ ...feedback(1, 120), eventType: "model_repair_attempt_started" }, feedback(2, 150)]).status, "prepared");
  const accepted: BrowserTrajectoryEntry = { ...feedback(3, 170), eventType: "model_context_frame", modelCallId: "first" };
  assert.equal(requestResult(first, [first], [accepted]).status, "accepted");
  assert.equal(requestResult(first, [first], [{ ...accepted, modelCallId: "other" }]).status, "prepared");
});

test("a direct jump outside the loaded Run directory retains the selected Run and stable numbers across pages", () => {
  const runs = Array.from({ length: 121 }, (_, index) => ({
    runId: `id-${120 - index}`, runOrder: 120 - index, current: index === 0,
    status: "completed" as const, committedThroughSequence: 8,
  }));
  const first = runs.slice(0, 100);
  const old = runs.at(-1)!;
  const loading = trajectoryRunOptions(first, old.runId, first[2], "id-120");
  assert.deepEqual(loading.at(-1), { runId: old.runId, label: old.runId });
  const jumped = trajectoryRunOptions(first, old.runId, old, "id-120");
  assert.equal(jumped[0]?.label, "Run 121 (current)");
  assert.equal(jumped[99]?.label, "Run 22");
  assert.deepEqual(jumped.at(-1), { runId: old.runId, label: "Run 1" });
  const all = trajectoryRunOptions(runs, old.runId, old, "id-120");
  assert.equal(all.length, runs.length);
  assert.deepEqual(all.slice(0, 100), jumped.slice(0, 100));
  assert.deepEqual(all.at(-1), jumped.at(-1));
});
