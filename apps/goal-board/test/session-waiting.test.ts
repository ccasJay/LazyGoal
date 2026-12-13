import assert from "node:assert/strict";
import { test } from "node:test";

import type { BrowserGoalSessionState, BrowserPendingAction } from "../../../packages/web-contracts/src/index";
import { selectWaitingArea } from "../src/session-waiting";

function session(overrides: Partial<BrowserGoalSessionState> = {}): BrowserGoalSessionState {
  return {
    goalId: "goal-1",
    intent: "Review the change",
    currentRunId: "run-1",
    runStatus: "waiting",
    currentRunStepCount: 0,
    earlierRunCount: 0,
    history: {
      messages: { included: false, source: "activity" },
      steps: { included: false, source: "activity" },
      stages: { included: false, source: "activity" },
    },
    ...overrides,
  };
}

function pendingAction(status: BrowserPendingAction["status"]): BrowserPendingAction {
  return {
    actionId: "action-1",
    toolId: "write_file",
    status,
    inputPreview: "workspace/config.json",
    inputPreviewTruncated: false,
  };
}

test("非等待状态或没有会话时关闭整个等待区", () => {
  const idle = { interaction: false, guide: undefined, recording: false, processing: false };
  assert.deepEqual(selectWaitingArea(null), idle);
  assert.deepEqual(selectWaitingArea(session({ runStatus: "running" })), idle);
  assert.deepEqual(selectWaitingArea(session({ runStatus: "completed" })), idle);
});

test("结构化问答同时保留交互区与决定提示", () => {
  const waiting = selectWaitingArea(session({
    interaction: {
      goalId: "goal-1",
      runId: "run-1",
      kind: "question",
      interactionId: "interaction-1",
      decisions: ["answer_questions"],
      truncated: false,
    },
    pendingAction: pendingAction("awaiting_approval"),
  }));
  assert.deepEqual(waiting, {
    interaction: true,
    guide: "Awaiting your response",
    recording: false,
    processing: false,
  });
});

test("Action 审批等待使用审批提示", () => {
  const waiting = selectWaitingArea(session({
    interaction: {
      goalId: "goal-1",
      runId: "run-1",
      kind: "action_recovery",
      interactionId: "interaction-1",
      decisions: ["retry_unknown_action"],
      truncated: false,
    },
  }));
  assert.equal(waiting.guide, "Awaiting action approval");
});

test("只有已批准的 Action 时保留底部控件并提示正在记录", () => {
  assert.deepEqual(selectWaitingArea(session({ pendingAction: pendingAction("approved") })), {
    interaction: true,
    guide: undefined,
    recording: true,
    processing: false,
  });
});

test("只有待决定或结果不明的 Action 时保留底部控件与决定提示", () => {
  for (const status of ["awaiting_approval", "outcome_unknown"] as const) {
    assert.deepEqual(selectWaitingArea(session({ pendingAction: pendingAction(status) })), {
      interaction: true,
      guide: "Awaiting your response",
      recording: false,
      processing: false,
    });
  }
});

test("既没有交互也没有待处理 Action 时只显示处理中提示", () => {
  assert.deepEqual(selectWaitingArea(session()), {
    interaction: false,
    guide: undefined,
    recording: false,
    processing: true,
  });
});
