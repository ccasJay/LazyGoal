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
    ["run_failed", "Queue paused because the run failed."],
    ["user_interrupt", "Queue paused because the run was stopped."],
    [undefined, "Queue paused."],
  ] as const) {
    const html = renderToStaticMarkup(React.createElement(GoalMessageQueue, {
      session: { ...fixture, runStatus: "failed", pendingMessages: [{ inputId: "next", content: "Next task" }],
        queue: { paused: true, revision: 1, ...(reason === undefined ? {} : { pauseReason: reason }) } },
      archived: false, disabled: false, queue,
    }));
    assert.ok(html.includes(copy));
    assert.match(html, />Paused</);
    if (reason === undefined) assert.doesNotMatch(html, /run failed|run was stopped/);
  }
});
