import assert from "node:assert/strict";
import { test } from "node:test";

import type { BrowserActivityPage, BrowserGoalEvent } from "../../../packages/web-contracts/src/index";
import {
  EMPTY_SESSION_OUTPUT_DISPLAY,
  applySessionOutputEvent,
  reconcileCommittedMessages,
} from "../src/session-output-consumer";

function committedEvent(messageId: string, content?: string): BrowserGoalEvent {
  return {
    type: "message_committed",
    goalId: "goal-1",
    runId: "run-1",
    message: {
      messageId,
      role: "assistant",
      runId: "run-1",
      purpose: "answer",
      position: { afterSequence: 3, order: 0 },
      commitRevision: 7,
      ...(content === undefined ? {} : { content, contentLength: content.length, truncated: false }),
    },
  };
}

test("committed answer push takes over temporary text only when saved content is available", () => {
  const current = { ...EMPTY_SESSION_OUTPUT_DISPLAY, liveText: "Generating", liveActivity: "Generating answer" };
  assert.equal(applySessionOutputEvent(current, committedEvent("msg-1")), undefined);

  const committed = applySessionOutputEvent(current, committedEvent("msg-1", "Saved answer"));
  assert.ok(committed !== undefined);
  assert.equal(committed.liveText, "");
  assert.equal(committed.committedMessages[0]?.content, "Saved answer");

  const duplicate = applySessionOutputEvent(committed, committedEvent("msg-1", "Saved answer"));
  assert.ok(duplicate !== undefined);
  assert.equal(duplicate.committedMessages.length, 1);
});

test("formal Activity page replaces only matching committed answer pushes", () => {
  const first = applySessionOutputEvent(EMPTY_SESSION_OUTPUT_DISPLAY, committedEvent("msg-1", "First"));
  const second = applySessionOutputEvent(first!, committedEvent("msg-2", "Second"));
  assert.ok(second !== undefined);

  const page = { items: [{ type: "message", messageId: "msg-1" }] } as unknown as BrowserActivityPage;
  const reconciled = reconcileCommittedMessages(second, page);
  assert.deepEqual(reconciled.committedMessages.map((message) => message.messageId), ["msg-2"]);
});
