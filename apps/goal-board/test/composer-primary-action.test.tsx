import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as any).React = React;

if (typeof globalThis.window === "undefined") {
  (globalThis as any).window = {
    location: { hash: "", host: "localhost", protocol: "http:" },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
  };
}

async function renderComposer(props: Record<string, unknown> = {}): Promise<string> {
  const { MessageComposer } = await import("../src/components/MessageComposer");
  return renderToStaticMarkup(React.createElement(MessageComposer, {
    busy: false,
    placeholder: "Describe a Goal",
    onSubmit: async () => true,
    draftValue: "",
    onDraftChange: () => undefined,
    ...props,
  } as never));
}

function isDisabled(button: string): boolean {
  return /\sdisabled(?![\w:-])/.test(button);
}

function startButton(html: string): string {
  const buttons = [...html.matchAll(/<button\b[^>]*>/g)].map(match => match[0]);
  const button = buttons.find(candidate => /class="[^"]*\bsend\b/.test(candidate));
  assert.ok(button, "Start Goal button is rendered");
  return button!;
}

test("the Goal composer disables Start Goal for an empty intent", async () => {
  const button = startButton(await renderComposer());
  assert.match(button, /aria-label="Start Goal"/);
  assert.equal(isDisabled(button), true);
});

test("the Goal composer enables Start Goal for a non-empty intent", async () => {
  const button = startButton(await renderComposer({ draftValue: "Prepare a release plan" }));
  assert.match(button, /aria-label="Start Goal"/);
  assert.equal(isDisabled(button), false);
});

test("an empty and populated follow-up use the same action name, not an input hint", async () => {
  for (const draftValue of ["", "send this"]) {
    const button = startButton(await renderComposer({ draftValue, submitLabels: { idle: "Send message", busy: "Sending message" } }));
    assert.match(button, /aria-label="Send message"/);
    assert.equal(isDisabled(button), !draftValue);
  }
});

test("the Goal composer disables submission and keeps the blocked draft editable", async () => {
  const html = await renderComposer({
    draftValue: "Prepare a release plan",
    submitBlocked: true,
    submitBlockedReason: "Choose a model before sending.",
  });
  const button = startButton(html);
  assert.equal(isDisabled(button), true);
  assert.match(button, /title="Choose a model before sending\."/);
  assert.match(html, /<textarea\b[^>]*>Prepare a release plan<\/textarea>/);
  assert.doesNotMatch(html, /<textarea\b[^>]*\sdisabled(?:=""|[\s>])/);
});

test("the Goal composer filters slash candidates by context and shows empty state for unknown commands", async () => {
  const { resolveSlashMenuState } = await import("../src/components/MessageComposer");

  const draftMenu = resolveSlashMenuState("/", false, "default", ["model"]);
  assert.equal(draftMenu.open, true);
  assert.deepEqual(draftMenu.candidates.map((item) => item.name), ["model"]);
  assert.equal(draftMenu.empty, false);

  const emptyMenu = resolveSlashMenuState("/xyz", false, "default", ["model", "spec", "compact"]);
  assert.equal(emptyMenu.open, true);
  assert.equal(emptyMenu.candidates.length, 0);
  assert.equal(emptyMenu.empty, true);

  const html = await renderComposer({ draftValue: "/xyz", allowedCommands: ["model"] });
  assert.match(html, /No matching commands/);

  const disabledContextMenu = resolveSlashMenuState("/", false, "default", []);
  assert.equal(disabledContextMenu.open, false);
  assert.equal(disabledContextMenu.empty, false);
  const runningHtml = await renderComposer({ draftValue: "/", allowedCommands: [] });
  assert.doesNotMatch(runningHtml, /No matching commands/);
  assert.doesNotMatch(runningHtml, /command-candidates/);
});

test("the Goal composer renders Spec mode chip and tailored labels without slash menu", async () => {
  const html = await renderComposer({
    draftValue: "/something",
    composerMode: "spec",
    onComposerModeChange: () => undefined,
  });
  assert.match(html, /aria-label="Spec Writing mode"/);
  assert.match(html, /aria-label="Exit Spec mode"/);
  assert.match(html, /Describe the requirement for this Spec/);
  assert.match(html, /aria-label="Start Spec Run"/);
  assert.doesNotMatch(html, /command-candidates/);
});

test("ContextWindowIndicator uses uncontrolled hover tooltip without click-locked aria-expanded", async () => {
  const { ContextWindowIndicator } = await import("../src/components/ContextWindowIndicator");
  const html = renderToStaticMarkup(React.createElement(ContextWindowIndicator, {
    state: {
      kind: "ready",
      value: {
        contextUsage: { usedPercent: 0.25, capacityTokens: 128000, estimated: false },
        contextCapacity: { capacityTokens: 128000, source: "model" },
      } as never,
    },
  }));
  assert.match(html, /aria-label="Context window: 25% full"/);
  assert.doesNotMatch(html, /aria-expanded=/);
});

test("the composer keeps the server's active skill separate from the next Run draft", async () => {
  const current = { id: "project:lint", version: "b".repeat(64) };
  const next = { id: "global:lint", version: "a".repeat(64) };
  const list = {
    status: "ready", catalog: {
      skills: [
        { ...current, name: "lint", scope: "project", description: "Project lint" },
        { ...next, name: "lint", scope: "global", description: "Global lint" },
      ],
      active: { ...current, source: "agent" },
    },
  };
  const controls = { list, selection: next, select: () => undefined, retry: () => undefined };
  const html = await renderComposer({ skills: controls, activeSkills: list });
  assert.match(html, /lint<\/strong><span>Project<\/span><span>Active<\/span><span>Loaded by agent/);
  assert.match(html, /lint<\/strong><span>Global<\/span><span>For next Run/);
  assert.match(html, /aria-label="Choose a skill"/);
  assert.match(html, /aria-label="Undo skill change"/);
  assert.doesNotMatch(await renderComposer({ skills: controls, composerMode: "spec" }), /Choose a skill|For next Run/);
});
