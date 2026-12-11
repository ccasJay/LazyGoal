import assert from "node:assert/strict";
import { test } from "node:test";

import type { BrowserActivityPage, BrowserGoalEvent } from "../../../packages/web-contracts/src/index";
import { createTextRevealQueue } from "../src/live-text-reveal";
import {
  EMPTY_SESSION_OUTPUT_DISPLAY,
  applySessionOutputEvent,
  collectCommittedTextSourceKeys,
  processTextCheckpoints,
  reconcileCommittedMessages,
} from "../src/session-output-consumer";
import { applyTextDelta, createLivePreviewState, needsTextSourceCheckpoint, readSource, resumeTextFromCheckpoint } from "../src/streaming-render";

function committedEvent(
  messageId: string,
  content?: string,
  purpose: "process" | "answer" | "notice" = "answer",
  sourceKey?: string,
): BrowserGoalEvent {
  return {
    type: "message_committed",
    goalId: "goal-1",
    runId: "run-1",
    message: {
      messageId,
      role: "assistant",
      runId: "run-1",
      purpose,
      position: { afterSequence: 3, order: 0 },
      commitRevision: 7,
      ...(sourceKey === undefined ? {} : { sourceKey }),
      ...(content === undefined ? {} : { content, contentLength: content.length, truncated: false }),
    },
  };
}

test("committed answer push takes over temporary text only when saved content is available", () => {
  const current = { ...EMPTY_SESSION_OUTPUT_DISPLAY, liveText: "Generating" };
  assert.equal(applySessionOutputEvent(current, committedEvent("msg-1")), undefined);

  const committed = applySessionOutputEvent(current, committedEvent("msg-1", "Saved answer"));
  assert.ok(committed !== undefined);
  assert.equal(committed.liveText, "");
  assert.equal(committed.committedMessages[0]?.content, "Saved answer");

  const duplicate = applySessionOutputEvent(committed, committedEvent("msg-1", "Saved answer"));
  assert.ok(duplicate !== undefined);
  assert.equal(duplicate.committedMessages.length, 1);
});

test("process checkpoint pushes retain their source identity and purpose", () => {
  const committed = applySessionOutputEvent(
    EMPTY_SESSION_OUTPUT_DISPLAY,
    committedEvent("msg-process", "**", "process", "model_text:call-1:0"),
  );
  assert.equal(committed?.committedMessages[0]?.purpose, "process");
  assert.equal(committed?.committedMessages[0]?.sourceKey, "model_text:call-1:0");
});

test("formal Activity page replaces only matching committed answer pushes", () => {
  const first = applySessionOutputEvent(EMPTY_SESSION_OUTPUT_DISPLAY, committedEvent("msg-1", "First"));
  const second = applySessionOutputEvent(first!, committedEvent("msg-2", "Second"));
  assert.ok(second !== undefined);

  const page = { items: [{ type: "message", messageId: "msg-1", runId: "run-1", purpose: "answer", contentLength: 5 }] } as unknown as BrowserActivityPage;
  const reconciled = reconcileCommittedMessages(second, page);
  assert.deepEqual(reconciled.committedMessages.map((message) => message.messageId), ["msg-2"]);
});

test("a committed push can take over the matching source before the Activity page refreshes", () => {
  const sourceKey = "model_text:call-1:0";
  const pushed = applySessionOutputEvent(
    EMPTY_SESSION_OUTPUT_DISPLAY,
    committedEvent("msg-answer", "Saved answer", "answer", sourceKey),
  );
  assert.ok(pushed !== undefined);
  const stalePage = {
    goalId: "goal-1",
    runs: [{ runId: "run-1" }],
    items: [],
  } as unknown as BrowserActivityPage;

  const sources = collectCommittedTextSourceKeys(stalePage, pushed, new Set());

  assert.equal(sources.has(sourceKey), true);
});

test("terminal reveal waits for its queue, then hands off across push-before-Activity ordering", () => {
  const sourceKey = "model_text:call-1:0";
  const queue = createTextRevealQueue();
  queue.push({ sourceKey, runId: "run-1", text: "Saved answer", truncated: false });
  const stalePage = {
    goalId: "goal-1",
    runs: [{ runId: "run-1" }],
    items: [],
  } as unknown as BrowserActivityPage;
  const completedRuns = new Set(["run-1"]);

  let display = EMPTY_SESSION_OUTPUT_DISPLAY;
  assert.equal(collectCommittedTextSourceKeys(stalePage, display, completedRuns).has(sourceKey), false);
  display = applySessionOutputEvent(display, committedEvent("msg-answer", "Saved answer", "answer", sourceKey))!;
  const pushedSources = collectCommittedTextSourceKeys(stalePage, display, completedRuns);
  assert.equal(pushedSources.has(sourceKey), true);
  assert.equal(queue.hasPending(sourceKey), true, "the committed push cannot skip queued display text");

  queue.take(Number.MAX_SAFE_INTEGER);
  assert.equal(queue.hasPending(sourceKey), false);
  assert.equal(collectCommittedTextSourceKeys(stalePage, display, completedRuns).has(sourceKey), true);

  const refreshedPage = {
    ...stalePage,
    items: [{
      type: "message",
      messageId: "msg-answer",
      role: "assistant",
      purpose: "answer",
      runId: "run-1",
      contentLength: 12,
      sourceKey,
    }],
  } as unknown as BrowserActivityPage;
  display = reconcileCommittedMessages(display, refreshedPage);
  assert.equal(display.committedMessages.length, 0);
  assert.equal(collectCommittedTextSourceKeys(refreshedPage, display, completedRuns).has(sourceKey), true);
});

test("without a persisted answer, terminal handoff keeps the only live source", () => {
  const stalePage = {
    goalId: "goal-1",
    runs: [{ runId: "run-1" }],
    items: [],
  } as unknown as BrowserActivityPage;
  const sources = collectCommittedTextSourceKeys(stalePage, EMPTY_SESSION_OUTPUT_DISPLAY, new Set(["run-1"]));
  const liveSourceKey = "model_text:call-1:0";

  assert.equal(sources.has(liveSourceKey), false, "absence of a saved message cannot authorize release");
  const queue = createTextRevealQueue();
  queue.push({ sourceKey: liveSourceKey, runId: "run-1", text: "Only visible answer", truncated: false });
  assert.equal(queue.hasPending(liveSourceKey), true, "absence of commit evidence leaves the live source intact");
});

test("process checkpoint is eligible only after its Run reaches terminal state", () => {
  const sourceKey = "model_text:call-1:0";
  const pushed = applySessionOutputEvent(
    EMPTY_SESSION_OUTPUT_DISPLAY,
    committedEvent("msg-process", "Partial", "process", sourceKey),
  );
  assert.ok(pushed !== undefined);
  const stalePage = {
    goalId: "goal-1",
    runs: [{ runId: "run-1" }],
    items: [],
  } as unknown as BrowserActivityPage;

  assert.equal(collectCommittedTextSourceKeys(stalePage, pushed, new Set()).has(sourceKey), false);
  assert.equal(collectCommittedTextSourceKeys(stalePage, pushed, new Set(["run-1"])).has(sourceKey), true);
  assert.equal(collectCommittedTextSourceKeys(stalePage, pushed, new Set(["run-1"]),
    (_, content) => content.startsWith("Partial and more")).has(sourceKey), false);
});

test("a stale process checkpoint cannot reconcile away a pushed answer of the same message ID", () => {
  const pushed = applySessionOutputEvent(EMPTY_SESSION_OUTPUT_DISPLAY, committedEvent("same", "Final", "answer"))!;
  const page = { items: [{ type: "message", messageId: "same", runId: "run-1", purpose: "process", contentLength: 4 }] } as unknown as BrowserActivityPage;
  assert.equal(reconcileCommittedMessages(pushed, page), pushed);
  const next = { ...page, items: [{ ...page.items[0], purpose: "answer", contentLength: 5 }] } as BrowserActivityPage;
  assert.equal(reconcileCommittedMessages(pushed, next).committedMessages.length, 0);
});

test("a late first worker delta resumes from its committed process checkpoint without fabricating the missing prefix", () => {
  const sourceKey = "model_text:call-1:0";
  const savedPrefix = "worker checkpoint prefix";
  const page = {
    goalId: "goal-1",
    runs: [{ runId: "run-1" }],
    items: [],
  } as unknown as BrowserActivityPage;
  const display = applySessionOutputEvent(
    EMPTY_SESSION_OUTPUT_DISPLAY,
    committedEvent("msg-process", savedPrefix, "process", sourceKey),
  )!;

  const firstObservedDelta = applyTextDelta(createLivePreviewState(), {
    sourceKey,
    runId: "run-1",
    text: " missing prefix",
    startOffset: savedPrefix.length,
    cursor: 7,
    truncated: false,
  });
  assert.equal(firstObservedDelta.outcome, "ignored", "the core accumulator does not invent an unknown prefix");
  assert.equal(needsTextSourceCheckpoint(firstObservedDelta.state, {
    sourceKey,
    runId: "run-1",
    text: " missing prefix",
    startOffset: savedPrefix.length,
    cursor: 7,
    truncated: false,
  }, new Set()), true, "the UI requests a committed source prefix");
  assert.equal(readSource(firstObservedDelta.state, sourceKey), undefined, "the missing prefix is not fabricated");

  const checkpoint = processTextCheckpoints(page, display, "goal-1", "run-1")[0];
  assert.equal(checkpoint?.content, savedPrefix);
  assert.ok(checkpoint);
  const received = {
    sourceKey, runId: "run-1", text: " resumed tail", startOffset: savedPrefix.length, cursor: 8, truncated: false,
  };
  const recovery = resumeTextFromCheckpoint(checkpoint, received);
  assert.ok(recovery?.suffix);
  const seeded = applyTextDelta(firstObservedDelta.state, recovery.prefix);
  assert.equal(seeded.outcome, "applied");
  const resumed = applyTextDelta(seeded.state, recovery.suffix);
  assert.equal(resumed.outcome, "applied");
  assert.equal(readSource(resumed.state, sourceKey)?.content, savedPrefix + " resumed tail");
  const overlapped = resumeTextFromCheckpoint({ ...checkpoint, content: savedPrefix + " resumed" }, received);
  assert.equal(overlapped?.suffix?.text, " tail");
  assert.equal(resumeTextFromCheckpoint({ ...checkpoint, content: savedPrefix + " conflicting" }, received), undefined);
  assert.equal(resumeTextFromCheckpoint({ ...checkpoint, content: savedPrefix.slice(0, -1) }, received), undefined);
  assert.equal(resumeTextFromCheckpoint({ ...checkpoint, runId: "run-2" }, received), undefined);
  assert.equal(resumeTextFromCheckpoint({ ...checkpoint, sourceKey: "other" }, received), undefined);
  assert.equal(resumeTextFromCheckpoint(checkpoint, { ...received, startOffset: 0 }), undefined);
});

test("checkpoint recovery stays scoped to the selected Goal and Run", () => {
  const sourceKey = "model_text:call-1:0";
  const pushed = applySessionOutputEvent(
    EMPTY_SESSION_OUTPUT_DISPLAY,
    committedEvent("msg-process", "Saved prefix", "process", sourceKey),
  )!;
  const page = {
    goalId: "goal-1",
    runs: [{ runId: "run-1" }],
    items: [],
  } as unknown as BrowserActivityPage;

  assert.deepEqual(processTextCheckpoints(page, pushed, "goal-2", "run-1"), []);
  assert.deepEqual(processTextCheckpoints(page, pushed, "goal-1", "run-2"), []);
});

test("a committed push from another Goal cannot release the selected Goal's text", () => {
  const pushed = applySessionOutputEvent(
    EMPTY_SESSION_OUTPUT_DISPLAY,
    committedEvent("msg-answer", "Saved answer", "answer", "model_text:call-1:0"),
  );
  assert.ok(pushed !== undefined);
  const anotherGoalPage = {
    goalId: "goal-2",
    runs: [{ runId: "run-1" }],
    items: [],
  } as unknown as BrowserActivityPage;

  assert.equal(collectCommittedTextSourceKeys(anotherGoalPage, pushed, new Set()).size, 0);
});
