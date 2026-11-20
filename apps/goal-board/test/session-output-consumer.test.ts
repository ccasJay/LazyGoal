import assert from "node:assert/strict";
import { test } from "node:test";

import type { BrowserGoalEvent } from "../../../packages/web-contracts/src/index";
import {
  EMPTY_SESSION_OUTPUT_DISPLAY,
  applySessionOutputEvent,
  type SessionOutputDisplay,
} from "../src/session-output-consumer";

function previewEvent(text: string, startOffset = 0): BrowserGoalEvent {
  return {
    type: "activity",
    goalId: "goal-1",
    runId: "run-1",
    activity: {
      kind: "candidate_preview",
      sourceEventId: "event-1",
      sourceCursor: 1,
      candidateId: "candidate-1",
      text,
      startOffset,
      truncated: false,
      complete: true,
    },
  };
}

function committedEvent(messageId: string): BrowserGoalEvent {
  return {
    type: "message_committed",
    goalId: "goal-1",
    runId: "run-1",
    message: {
      messageId,
      role: "assistant",
      runId: "run-1",
      purpose: "answer",
      commitRevision: 7,
      previewId: "candidate-1",
    },
  };
}

test("未确认候选只进入临时显示，不被当作正式消息", () => {
  const display = applySessionOutputEvent(EMPTY_SESSION_OUTPUT_DISPLAY, previewEvent("候选正文"));
  assert.ok(display !== undefined);
  assert.equal(display.candidates[0]?.content, "候选正文");
  assert.equal(display.liveText, "");
  assert.equal(display.unconfirmed, true);
  assert.match(display.liveActivity, /not saved/);
});

test("后继 Run 的低游标仍能开启新候选，同候选的迟到片段被忽略", () => {
  const event = previewEvent("First");
  assert.ok(event.type === "activity" && event.activity.kind === "candidate_preview");
  const previous = applySessionOutputEvent(EMPTY_SESSION_OUTPUT_DISPLAY, {
    ...event, activity: { ...event.activity, sourceCursor: 40 },
  });
  assert.ok(previous !== undefined);

  const next = { ...event, runId: "run-2", activity: { ...event.activity, text: "Next", complete: false } };
  const second = applySessionOutputEvent(previous, next);
  assert.ok(second !== undefined);
  assert.equal(second.candidates.find((candidate) => candidate.runId === "run-2")?.content, "Next");
  assert.equal(applySessionOutputEvent(second, {
    ...next, activity: { ...next.activity, text: "Late" },
  }), undefined);
});

test("正式消息通知只标记候选等待 Snapshot 核验", () => {
  const preview = applySessionOutputEvent(EMPTY_SESSION_OUTPUT_DISPLAY, previewEvent("候选正文"));
  assert.ok(preview !== undefined);
  const committed = applySessionOutputEvent(preview, committedEvent("msg-1"));
  assert.ok(committed !== undefined);
  assert.equal(committed.liveText, "");
  assert.equal(committed.unconfirmed, true);
  assert.equal(committed.candidates[0]?.status, "pending-verification");
  assert.equal(committed.liveText.includes("候选正文"), false);
});

test("重复的正式消息通知不产生第二份正文", () => {
  const first = applySessionOutputEvent(EMPTY_SESSION_OUTPUT_DISPLAY, committedEvent("msg-1"));
  assert.ok(first !== undefined);
  const second = applySessionOutputEvent(first, committedEvent("msg-1"));
  assert.ok(second !== undefined);
  assert.equal(second.liveText, first.liveText);
  assert.equal(second.unconfirmed, false);
});

test("候选确定作废后丢弃正文并保留迟到事件屏障", () => {
  const preview = applySessionOutputEvent(EMPTY_SESSION_OUTPUT_DISPLAY, previewEvent("候选正文"));
  assert.ok(preview !== undefined);
  const invalidated = applySessionOutputEvent(preview, {
    type: "activity",
    goalId: "goal-1",
    runId: "run-1",
    activity: {
      kind: "candidate_invalidated",
      sourceEventId: "event-2",
      sourceCursor: 2,
      candidateId: "candidate-1",
      reason: "rejected",
    },
  });
  assert.ok(invalidated !== undefined);
  assert.equal(invalidated.liveText, "");
  assert.equal(invalidated.unconfirmed, false);
  assert.equal(invalidated.candidates.length, 0);
  assert.equal(invalidated.retiredCandidateKeys.length, 1);
});

test("与候选无关的事件不改变显示状态", () => {
  const display: SessionOutputDisplay = { ...EMPTY_SESSION_OUTPUT_DISPLAY, liveText: "临时正文", liveActivity: "生成中", unconfirmed: true };
  assert.equal(applySessionOutputEvent(display, {
    type: "run_status_changed",
    goalId: "goal-1",
    runId: "run-1",
    status: "waiting",
  }), undefined);
});
