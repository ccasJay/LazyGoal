import assert from "node:assert/strict";
import { test } from "node:test";
import { browserApi } from "../src/api";
import { acceptControlSnapshot, beginControlIntent, settleControlIntent, verifyControlIntent as reduceVerification } from "../src/control/reducer";
import { forgetStopAttempt, readStopAttempt, rememberStopAttempt, type StopIntent } from "../src/control/stop-intent";
import { verifyControlIntent } from "../src/control/verify";
import { hasBlockingStopIntent, selectCurrentStopIntent, selectWorkbenchActions } from "../src/workbench-actions";
import { controlSnapshot, stateWith } from "./control-fixtures";

const stop: StopIntent = {
  kind: "session_input", intentId: "stop-1", goalId: "goal-1",
  input: { kind: "interrupt", inputId: "stop-1", runId: "run-1" },
};

test("Stop retains only the original identity across reload and isolates different projects", t => {
  const entries = new Map<string, string>();
  const backup = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (backup === undefined) Reflect.deleteProperty(globalThis, "window");
    else Object.defineProperty(globalThis, "window", backup);
  });
  Object.defineProperty(globalThis, "window", { configurable: true, value: {
    sessionStorage: {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, value),
      removeItem: (key: string) => entries.delete(key),
    },
  } });
  rememberStopAttempt("project-1", stop);
  assert.deepEqual(readStopAttempt("project-1", stop.goalId), stop);
  assert.equal(readStopAttempt("other-project", stop.goalId), undefined);
  const later: StopIntent = { ...stop, intentId: "stop-2", input: { ...stop.input, inputId: "stop-2", runId: "run-2" } };
  rememberStopAttempt("project-1", later);
  forgetStopAttempt("project-1", stop);
  assert.deepEqual(readStopAttempt("project-1", stop.goalId), later);
  forgetStopAttempt("project-1", later);
  assert.equal(readStopAttempt("project-1", stop.goalId), undefined);
});

test("Stop is admitted without claiming the Run stopped; stale verification does not downgrade it", () => {
  const initial = controlSnapshot();
  const initialState = stateWith(initial);
  const submitting = beginControlIntent(initialState, stop);
  const unknown = settleControlIntent(submitting, { intentId: stop.intentId, status: "unknown" });
  assert.equal(selectCurrentStopIntent(unknown.intents, initial.goal)?.phase, "unknown");
  assert.equal(hasBlockingStopIntent(unknown.intents, "goal-1", "run-1"), true);
  assert.equal(hasBlockingStopIntent(unknown.intents, "goal-1", "run-2"), false);
  const admitted = reduceVerification(unknown, stop.intentId, "admitted");
  assert.equal(selectCurrentStopIntent(admitted.intents, initial.goal)?.phase, "accepted");
  const stillAdmitted = reduceVerification(admitted, stop.intentId, "not_applied");
  assert.equal(selectCurrentStopIntent(stillAdmitted.intents, initial.goal)?.phase, "accepted");
  assert.equal(settleControlIntent(stillAdmitted, { intentId: stop.intentId, status: "unknown" }), stillAdmitted);
  assert.equal(selectWorkbenchActions({
    session: { ...initial.goal, runStatus: "running" }, busy: false, connected: true, stale: false,
    sessionUnreadable: false, canSendText: false, stopping: true, stopOutcomeUnknown: false,
  }).steer.available, false);

  const interruptedSession = { ...initial.session, commitRevision: 3, runStatus: "cancelled" as const,
    interruption: { requestId: stop.intentId, status: "finished" as const, outcomeUnknown: false } };
  const ownTerminal = acceptControlSnapshot(stillAdmitted, {
    ...initial, session: interruptedSession, goal: { ...initial.goal, runStatus: "cancelled" },
  });
  assert.equal(ownTerminal.intents[0]?.phase, "applied");
  assert.equal(hasBlockingStopIntent(ownTerminal.intents, "goal-1", "run-1"), false);

  const staleRun = acceptControlSnapshot(unknown, {
    ...initial, session: { ...initial.session, runId: "run-2", commitRevision: 4 },
    goal: { ...initial.goal, currentRunId: "run-2" },
  });
  assert.equal(staleRun.intents.length, 0);
  assert.equal(settleControlIntent(staleRun, { intentId: stop.intentId, status: "unknown" }), staleRun);

  const rejected = reduceVerification(admitted, stop.intentId, "rejected");
  assert.equal(rejected.intents[0]?.phase, "rejected");
  assert.equal(hasBlockingStopIntent(rejected.intents, stop.goalId, stop.input.runId), false);
});

test("Stop uses bounded calls, treats an ambiguous 503 as unknown, and validates the actual targeted Run", async t => {
  const backup = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#fixture" } } });
  try {
    const signals: AbortSignal[] = [];
    const receipt = {
      goalId: stop.goalId, targetRunId: stop.input.runId, inputId: stop.intentId, kind: "interrupt",
      sequence: 1, status: "pending", admittedAtRevision: 0,
    };
    let reply = Response.json({ intentId: stop.intentId, status: "rejected", error: "input_admission_failed" }, { status: 503 });
    t.mock.method(globalThis, "fetch", async (_: RequestInfo | URL, init?: RequestInit) => {
      assert.ok(init?.signal);
      signals.push(init.signal);
      return reply;
    });
    assert.deepEqual(await browserApi.submitControl(stop), { intentId: stop.intentId, status: "unknown" });
    reply = Response.json({ ok: true, found: true, receipt });
    assert.equal(await verifyControlIntent(stop), "admitted");
    reply = Response.json({ ok: true, found: true, receipt: { ...receipt, status: "applied", appliedRunId: "run-2" } });
    assert.equal(await verifyControlIntent(stop), "unknown");
    reply = Response.json({ ok: true, found: true, receipt: { ...receipt, status: "rejected", rejection: "RUN_NOT_RUNNING" } });
    assert.equal(await verifyControlIntent(stop), "rejected");
    reply = Response.json({ ok: true, found: false });
    assert.equal(await verifyControlIntent(stop), "not_applied");
    assert.equal(signals.length, 5);
  } finally {
    if (backup === undefined) Reflect.deleteProperty(globalThis, "window");
    else Object.defineProperty(globalThis, "window", backup);
  }
});
