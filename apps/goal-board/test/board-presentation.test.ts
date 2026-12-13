import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  BrowserGoalSessionState,
  BrowserGoalSession,
} from "../../packages/web-contracts/src/index";

test("cardStatusPresentation 精确区分 Failed 与 Stopped 状态", async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: { hash: "" } },
  });

  try {
    const { cardStatusPresentation } = await import("../src/types");

    assert.deepEqual(cardStatusPresentation("failed"), {
      label: "Failed",
      className: "failed",
    });
    assert.deepEqual(cardStatusPresentation("cancelled"), {
      label: "Stopped",
      className: "stopped",
    });
    assert.deepEqual(cardStatusPresentation("completed"), {
      label: "Finished",
      className: "finished",
    });
    assert.deepEqual(cardStatusPresentation("running"), {
      label: "Running",
      className: "running",
    });
    assert.deepEqual(cardStatusPresentation("waiting"), {
      label: "Waiting",
      className: "waiting",
    });
    assert.deepEqual(cardStatusPresentation("created"), {
      label: "Ready",
      className: "ready",
    });
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("sessionStatus 与 sessionStatusTone 保持一致性", async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: { hash: "" } },
  });

  try {
    const { sessionStatus, sessionStatusTone } = await import("../src/types");

    const baseSession: BrowserGoalSession = {
      goalId: "g-1",
      intent: "测试目标",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      archived: false,
      runStatus: "failed",
      currentRunId: "r-1",
      messages: [],
      runs: [],
    };

    assert.equal(sessionStatus(baseSession), "Failed");
    assert.equal(sessionStatusTone(baseSession), "failed");
    const finishedSession = { ...baseSession, runStatus: "completed" as const };
    assert.equal(sessionStatus(finishedSession), "Finished");
    assert.equal(sessionStatusTone(finishedSession), "finished");

    const stoppedSession: BrowserGoalSession = {
      ...baseSession,
      runStatus: "cancelled",
    };
    assert.equal(sessionStatus(stoppedSession), "Stopped");
    assert.equal(sessionStatusTone(stoppedSession), "stopped");

    const waitingApprovalSession: BrowserGoalSession = {
      ...baseSession,
      runStatus: "waiting",
      pendingAction: {
        actionId: "a-1",
        status: "awaiting_approval",
        executionUnitId: "u-1",
        proposal: "执行危险指令",
      },
    };
    assert.equal(sessionStatus(waitingApprovalSession), "Awaiting approval");
    assert.equal(sessionStatusTone(waitingApprovalSession), "needs-input attention");
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("search and toolbar label a recoverable nonterminal Run Interrupted and return to Running after recovery", async () => {
  const { cardStatusPresentation, sessionStatus, sessionStatusTone, statusFromRun } = await import("../src/types");
  const session: BrowserGoalSessionState = {
    goalId: "g-1",
    currentRunId: "r-1",
    currentRunStepCount: 1,
    earlierRunCount: 0,
    intent: "Recover the saved work",
    runStatus: "running",
    history: {
      messages: { included: false, source: "activity" },
      steps: { included: false, source: "activity" },
      stages: { included: false, source: "activity" },
    },
    execution: { state: "recoverable", committedThroughSequence: 10 },
  };

  for (const runStatus of ["created", "running", "waiting"] as const) {
    assert.deepEqual(cardStatusPresentation(runStatus, "recoverable"), { label: "Interrupted", className: "interrupted" });
    assert.equal(statusFromRun(runStatus, "recoverable"), "Interrupted");
    assert.equal(sessionStatus({ ...session, runStatus }), "Interrupted");
    assert.equal(sessionStatusTone({ ...session, runStatus }), "interrupted");
  }

  const active = { ...session, execution: { state: "active" as const, committedThroughSequence: 10 } };
  assert.equal(sessionStatus(active), "Running");
  assert.equal(sessionStatusTone(active), "running");
  assert.equal(cardStatusPresentation(active.runStatus, active.execution.state).label, "Running");
  assert.equal(cardStatusPresentation("running").label, "Running"); // Older wire with no execution projection.
  assert.equal(cardStatusPresentation("waiting", "active", "blocked").label, "Needs input");
  assert.equal(cardStatusPresentation("waiting", "active", "ask_user").label, "Needs input");
  assert.equal(cardStatusPresentation("waiting", "active", "action_approval").label, "Awaiting approval");
  assert.equal(cardStatusPresentation("waiting", "active", "action_recovery").label, "Outcome needs review");
  for (const [runStatus, label] of [["completed", "Finished"], ["failed", "Failed"], ["cancelled", "Stopped"]] as const) {
    assert.equal(cardStatusPresentation(runStatus, "recoverable").label, label); // Terminal state wins during cleanup.
    assert.equal(sessionStatus({ ...session, runStatus }), label);
  }
});

test("statusFromRun 区分 Failed、Stopped 与中性的 Finished", async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: { hash: "" } },
  });

  try {
    const { statusFromRun } = await import("../src/types");

    assert.equal(statusFromRun("failed"), "Failed");
    assert.equal(statusFromRun("cancelled"), "Stopped");
    assert.equal(statusFromRun("completed"), "Finished");
    assert.equal(statusFromRun("running"), "Running");
    assert.equal(statusFromRun("waiting"), "Needs input");
    assert.equal(statusFromRun("created"), "Ready");
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("goalDisplayTitle 优先展示摘要标题并在缺失或空白时回退原始意图", async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: { hash: "" } },
  });

  try {
    const { goalDisplayTitle } = await import("../src/types");
    assert.equal(goalDisplayTitle({ title: "审查 IPC 改动", intent: "请对长文本执行代码审查..." }), "审查 IPC 改动");
    assert.equal(goalDisplayTitle({ title: "   ", intent: "原始意图" }), "原始意图");
    assert.equal(goalDisplayTitle({ intent: "历史快照意图" }), "历史快照意图");
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
