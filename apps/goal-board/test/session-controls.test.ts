import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";

(globalThis as any).React = React;

if (typeof globalThis.window === "undefined") {
  (globalThis as any).window = {
    location: { hash: "", host: "localhost", protocol: "http:" },
    setTimeout,
    clearTimeout,
  };
}

test("Enter submits the first Goal intent, Shift+Enter adds a line, and IME composition does not submit", async () => {
  const { resolveComposerKey } = await import("../src/session-controls");

  assert.deepEqual(resolveComposerKey({ key: "Enter", shiftKey: false, isComposing: false }), { kind: "submit" });
  assert.deepEqual(resolveComposerKey({ key: "Enter", shiftKey: true, isComposing: false }), { kind: "newline" });
  assert.deepEqual(resolveComposerKey({ key: "Enter", shiftKey: false, isComposing: true }), { kind: "ignore" });
  assert.deepEqual(resolveComposerKey({ key: "Enter", shiftKey: true, isComposing: true }), { kind: "ignore" });
  assert.deepEqual(resolveComposerKey({ key: "a", shiftKey: false, isComposing: false }), { kind: "ignore" });
});

test("The composer only submits a new Goal and exposes no Run control", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { MessageComposer } = await import("../src/components/MessageComposer");

  const html = renderToStaticMarkup(React.createElement(MessageComposer, {
    busy: false,
    draftValue: "",
    onDraftChange: () => {},
    placeholder: "Describe a Goal…",
    onSubmit: async () => true,
    footerControls: null,
  }));

  assert.match(html, /aria-label="Goal intent"/);
  assert.match(html, /aria-label="Start Goal"/);
  assert.match(html, /disabled=""/);
  assert.doesNotMatch(html, /Pause Run|Resume Run|Queue next task|Steer/);
});

test("the queue identifies a recorded pause and does not infer a cause from run status", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { GoalMessageQueue } = await import("../src/components/GoalMessageQueue");
  const { controlSnapshot } = await import("./control-fixtures");
  const noCommand = async () => false;
  const queue = { busy: false, enqueue: noCommand, clearQueue: noCommand, continueQueue: noCommand, removeQueuedInput: noCommand };
  const fixture = controlSnapshot().goal;
  for (const [reason, copy] of [
    ["run_failed", "Next-run queue paused after a Run failed."],
    ["user_interrupt", "Next-run queue paused by a stop request."],
    [undefined, "Next-run queue paused; no reason was reported."],
  ] as const) {
    const html = renderToStaticMarkup(React.createElement(GoalMessageQueue, {
      session: { ...fixture, runStatus: "failed", pendingMessages: [{ inputId: "next", content: "Next task" }],
        queue: { paused: true, revision: 1, ...(reason === undefined ? {} : { pauseReason: reason }) } },
      archived: false, disabled: false, queue,
    }));
    assert.ok(html.includes(copy));
    assert.match(html, /1 queued, next-run queue paused/);
    if (reason === undefined) assert.doesNotMatch(html, /a Run failed|by a stop request/);
  }
});

test("队列入口合计当前 Run 的 Steer 和后续消息，应用后不保留计数", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { GoalMessageQueue } = await import("../src/components/GoalMessageQueue");
  const { controlSnapshot } = await import("./control-fixtures");
  const noCommand = async () => false;
  const queue = { busy: false, enqueue: noCommand, clearQueue: noCommand, continueQueue: noCommand, removeQueuedInput: noCommand };
  const steer = { messageId: "steer-1", content: "Change direction" }, message = { inputId: "next", content: "Next task" };
  for (const [steers, messages] of [[[steer], []], [[steer], [message]], [[], [message]], [[], []]] as const) {
    const html = renderToStaticMarkup(React.createElement(GoalMessageQueue, {
      session: { ...controlSnapshot().goal, pendingSteers: steers, pendingMessages: messages },
      archived: false, disabled: false, queue,
    }));
    assert.ok(html.includes(`Message queue, ${steers.length + messages.length} queued`));
    assert.ok(html.includes(`${steers.length} for this Run, ${messages.length} for later Runs`));
  }
});
