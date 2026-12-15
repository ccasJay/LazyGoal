import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { BrowserGoalActivityEvent, BrowserGoalEvent } from "../../../packages/web-contracts/src/index";
import { recordExecutionProgress } from "../src/execution-progress";
import { projectActivityGroups } from "../src/activity-projector";
import { SessionTimeline } from "../src/components/SessionTimeline";
import { applyTextDelta, createLivePreviewState, latestSource } from "../src/streaming-render";

(globalThis as any).React = React;
const event = (activity: BrowserGoalActivityEvent, runId = "run-1"): BrowserGoalEvent => ({ type: "activity", goalId: "goal-1", runId, activity });
let progressOrder = 0;
const progress = (entries: Parameters<typeof recordExecutionProgress>[0], value: BrowserGoalEvent, observedAt: number) =>
  recordExecutionProgress(entries, value, observedAt, ++progressOrder);

test("model progress distinguishes deciding from explicit analysis", () => {
  const entries = (["decide", "think"] as const).reduce((current, stage) => progress(current,
    event({ kind: "model_started", stage, modelCallId: `call-${stage}`, occurredAt: "2026-10-22T00:00:00.000Z", executionUnitId: "unit-1" }), 99), [] as ReturnType<typeof recordExecutionProgress>);
  assert.deepEqual(entries.map(entry => entry.label), ["Choosing next action…", "Thinking…"]);
  assert.equal(entries[0]?.startedAt, Date.parse("2026-10-22T00:00:00.000Z"));
  assert.equal(entries[0]?.hasSourceTime, true);
  assert.equal(entries[0]?.executionUnitId, "unit-1");
});

test("text fragments do not flood recent progress or reset the observed start time", () => {
  const delta = event({ kind: "assistant_text_delta", text: "PRIVATE_RESPONSE_TEXT", truncated: false, sourceEventId: "e1", sourceCursor: 1 });
  const initial = progress([], delta, 100);
  const next = progress(initial, delta, 5000);
  assert.equal(next.length, 1);
  assert.equal(next[0]?.id, initial[0]?.id);
  assert.equal(next[0]?.lastObservedAt, 5000);
  assert.equal(next[0]?.startedAt, 100);
  assert.equal(next[0]?.hasSourceTime, false);
  assert.equal(JSON.stringify(next).includes("PRIVATE_RESPONSE_TEXT"), false);
});

test("progress stays bounded and never marks a returned tool result as saved", () => {
  let entries: ReturnType<typeof recordExecutionProgress> = [];
  for (let index = 0; index < 30; index += 1) entries = progress(entries, event({ kind: "model_started", stage: "decide" }), index);
  assert.equal(entries.length, 20);
  const next = progress(entries, event({ kind: "tool_finished", sourceEventId: "e1", sourceCursor: 1,
    actionId: "a1", toolId: "read_file", outcome: "success", summary: "PRIVATE_OUTPUT" }), 100);
  assert.equal(next.at(-1)?.label, "Processing tool result…");
  assert.equal(next.at(-1)?.detail, "The tool returned. Waiting for the next execution event.");
  assert.equal(JSON.stringify(next).includes("PRIVATE_OUTPUT"), false);
});

test("committed message cards surface an explicit note only when display content is truncated", () => {
  const basePosition = { runId: "run-1", runOrder: 0, sequence: 1, itemKind: "message" as const, order: 0 };
  const render = (truncated: boolean) => renderToStaticMarkup(
    <SessionTimeline
      projection={{
        runs: [{ runId: "run-1", status: "completed", current: true, runOrder: 0, committedThroughSequence: 1 }],
        items: [{
          kind: "message",
          itemId: "message:m1",
          presentationKey: "message:m1",
          runId: "run-1",
          role: "assistant",
          purpose: "answer",
          content: "Long answer body",
          position: basePosition,
          ...(truncated ? { truncated: true } : {}),
        }],
        stages: [],
        actionGroups: [],
      }}
      currentRunId="run-1"
      runStatus="completed"
      olderAvailable={false}
      showExecutionFacts={false}

      streamConnected
    />,
  );

  assert.match(render(true), /Message truncated for display\./);
  assert.doesNotMatch(render(false), /Message truncated for display\./);
});

test("the running view keeps a model wait status without inline diagnostics", () => {
  const entries = progress([], event({ kind: "model_started", stage: "think",
    occurredAt: new Date(Date.now() - 42000).toISOString(), executionUnitId: "unit-1" }), Date.now());
  const html = renderToStaticMarkup(<SessionTimeline projection={{ items: [], stages: [], actionGroups: [] }}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    progressEntries={entries} streamConnected brandMark="/logo.svg" onOpenTrajectory={() => {}} />);
  assert.match(html, /Thinking…/);
  assert.match(html, /activity-spinner/);
  assert.doesNotMatch(html, /No response received yet|Time since the model request started/);
  assert.doesNotMatch(html, /data-execution-unit-id="unit-1"|timeline-step-progress/);
  assert.doesNotMatch(html, /timeline-progress|Recent live events from this connection/);
});

test("a later Run does not inherit the last operation of the previous Run", () => {
  const entries = progress([], event({ kind: "model_started", stage: "think" }, "previous-run"), Date.now());
  const html = renderToStaticMarkup(<SessionTimeline projection={{ items: [], stages: [], actionGroups: [] }}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    progressEntries={entries} streamConnected brandMark="/logo.svg" />);
  assert.doesNotMatch(html, /Analyzing the question/);
  assert.doesNotMatch(html, /timeline-step-progress|Waiting for execution events|data-execution-unit-id/);
});

test("non-running runs hide live progress even when connection events remain cached", () => {
  const entries = progress([], event({ kind: "model_started", stage: "decide", executionUnitId: "unit-1" }), Date.now());
  for (const runStatus of ["created", "waiting", "completed", "failed", "cancelled"] as const) {
    for (const streamConnected of [true, false]) {
      const html = renderToStaticMarkup(<SessionTimeline projection={{ items: [], stages: [], actionGroups: [] }}
        currentRunId="run-1" runStatus={runStatus} olderAvailable={false} showExecutionFacts
        progressEntries={entries} streamConnected={streamConnected} brandMark="/logo.svg" />);
      assert.doesNotMatch(html, /timeline-step-progress|timeline-progress|timeline-working|Recent execution events|Thinking…|Choosing next action…/,
        `${runStatus}, connected=${streamConnected}`);
    }
  }
});

test("model waiting omits connection diagnostics while response arrival updates its status", () => {
  const now = Date.now();
  const entries = progress([], event({ kind: "model_started", stage: "decide", executionUnitId: "unit-1", occurredAt: new Date(now - 70_000).toISOString() }), now - 61_000);
  const render = (progress: typeof entries, connected = true) => renderToStaticMarkup(<SessionTimeline projection={{ items: [], stages: [], actionGroups: [] }}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    progressEntries={progress} streamConnected={connected} brandMark="/logo.svg" />);
  assert.match(render(entries), /Choosing next action…/);
  assert.doesNotMatch(render(entries), /No response update for 60 seconds|No response received yet|Last event/);
  const disconnected = render(entries, false);
  assert.match(disconnected, /Reconnecting…/);
  assert.match(disconnected, /lucide-clock/);
  assert.doesNotMatch(disconnected, /Reconnecting. Showing the last observed operation|No response update for 60 seconds|activity-spinner/);
  const delta = event({ kind: "assistant_text_delta", text: "PRIVATE_TEXT", truncated: false, sourceEventId: "e2", sourceCursor: 2 });
  const resumed = progress(entries, delta, now);
  assert.match(render(resumed), /Writing response…/);
  assert.doesNotMatch(render(resumed), /No response update for 60 seconds|PRIVATE_TEXT/);
});

test("model completion and tool retries retain their real execution identity without crossing runs", () => {
  let entries = progress([], event({ kind: "model_started", stage: "decide", executionUnitId: "model-unit" }), 1);
  entries = progress(entries, event({ kind: "model_completed" }), 2);
  assert.equal(entries.at(-1)?.executionUnitId, "model-unit");
  entries = progress(entries, event({ kind: "tool_started", actionId: "action-1", executionUnitId: "tool-unit",
    toolId: "read_file", sourceEventId: "e1", sourceCursor: 1 }), 3);
  entries = progress(entries, event({ kind: "tool_attempt_failed", actionId: "action-1", attempt: 1,
    reason: "temporary failure", sourceEventId: "e2", sourceCursor: 2 }), 4);
  assert.equal(entries.at(-1)?.executionUnitId, "tool-unit");
  assert.equal(entries.at(-1)?.actionId, "action-1");
  entries = progress(entries, event({ kind: "model_completed" }, "other-run"), 5);
  assert.equal(entries.at(-1)?.executionUnitId, undefined);
});

test("progress belongs to the matching correction node and never an adjacent event or another run", () => {
  const entries = progress([], event({ kind: "model_started", executionUnitId: "unit-1" }), 1);
  const html = renderToStaticMarkup(<SessionTimeline projection={{ stages: [], actionGroups: [], items: [
    { kind: "fact", itemId: "repair", runId: "run-1", eventType: "model_repair_feedback_recorded", title: "Correcting model output",
      detail: "Correction detail", executionUnitId: "unit-1", position: { runId: "run-1", runOrder: 0, sequence: 1, itemKind: "fact", order: 0 } },
  ] }} currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    progressEntries={entries} streamConnected brandMark="/logo.svg" />);
  assert.match(html, /Retrying model response/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /Correction detail|Choosing next action…|data-execution-unit-id|timeline-progress/);
});

test("live tool progress stays behind the activity disclosure", () => {
  const source = { kind: "tool_started" as const, actionId: "action-1", executionUnitId: "tool-unit", toolId: "read_file",
    sourceEventId: "e1", sourceCursor: 1, inputSummary: "README.md" };
  const live = event(source);
  const entries = progress([], live, Date.now());
  const groups = projectActivityGroups({ goalId: "goal-1", runId: "run-1", current: true, runStatus: "running", items: [], liveEvents: [{ event: live, order: 1 }] });
  const html = renderToStaticMarkup(<SessionTimeline projection={{ stages: [], actionGroups: [], items: groups.map(group => ({
    kind: "activity" as const, itemId: `activity:${group.id}`, runId: "run-1", group,
  })) }} currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    progressEntries={entries} streamConnected brandMark="/logo.svg" onOpenTrajectory={() => {}} />);
  assert.match(html, /timeline-activity running/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /Read README.md/);
  assert.doesNotMatch(html, /timeline-step-progress|data-execution-unit-id|timeline-progress|Recent live events/);
});

test("parallel live Actions suppress a newer model status while their real Actions remain active", () => {
  let entries: ReturnType<typeof recordExecutionProgress> = [];
  const read = event({ kind: "tool_started", actionId: "action-read", executionUnitId: "unit-read", toolId: "read_file",
    inputSummary: "service.js", sourceEventId: "event-read", sourceCursor: 1 });
  const tests = event({ kind: "tool_started", actionId: "action-tests", executionUnitId: "unit-tests", toolId: "bash",
    inputSummary: "npm test", sourceEventId: "event-tests", sourceCursor: 2 });
  entries = progress(entries, read, 2);
  entries = progress(entries, tests, 3);
  entries = progress(entries, event({ kind: "model_started", stage: "decide", executionUnitId: "model-unit" }), 4);
  const groups = projectActivityGroups({ goalId: "goal-1", runId: "run-1", current: true, runStatus: "running", items: [],
    liveEvents: [{ event: read, order: 2 }, { event: tests, order: 3 }] });
  const html = renderToStaticMarkup(<SessionTimeline projection={{ stages: [], actionGroups: [], items: groups.map(group => ({
    kind: "activity" as const, itemId: `activity:${group.id}`, runId: "run-1", group,
  })) }} currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    progressEntries={entries} streamConnected brandMark="/logo.svg" />);

  assert.equal((html.match(/timeline-activity running/g) ?? []).length, 2);
  assert.match(html, /Read service\.js/);
  assert.match(html, /Run tests/);
  assert.doesNotMatch(html, /Choosing next action…/);
});

test("similar tool attempts from different actions never coalesce into one step", () => {
  const attempt = (actionId: string) => event({ kind: "tool_attempt_failed", actionId, attempt: 1, reason: "temporary failure",
    sourceEventId: actionId, sourceCursor: 1 });
  const first = progress([], attempt("a1"), 1);
  const second = progress(first, attempt("a2"), 2);
  assert.equal(second.length, 2);
  assert.deepEqual(second.map(entry => entry.actionId), ["a1", "a2"]);
});

test("model start detail names the exact stage and falls back when absent", () => {
  const detailFor = (stage?: "think" | "decide") =>
    progress([], event({ kind: "model_started", stage }), 99)[0]?.detail;
  assert.equal(detailFor("decide"), "Choosing the next action. No response received yet.");
  assert.equal(detailFor("think"), "Analyzing the question. No response received yet.");
  assert.equal(detailFor(), "Waiting for model output. No response received yet.");
});

test("an empty tool summary never gains a synthetic detail", () => {
  const entries = progress([], event({ kind: "tool_started", sourceEventId: "e1", sourceCursor: 1,
    actionId: "a1", executionUnitId: "unit-1", toolId: "bash", inputSummary: "" }), 1);
  assert.equal(entries[0]?.detail, "");
});

test("only the last observed entry merges and stable identities start at one", () => {
  let entries = progress([], event({ kind: "model_started", stage: "decide" }), 1);
  entries = progress(entries, event({ kind: "assistant_text_delta", text: "x", truncated: false,
    sourceEventId: "e1", sourceCursor: 1, sourceKey: "model_text:call-1:0", startOffset: 0 }), 2);
  assert.deepEqual(entries.map(entry => entry.id), [1, 2]);
  const updated = progress(entries, event({ kind: "assistant_text_delta", text: "x", truncated: false,
    sourceEventId: "e1", sourceCursor: 1, sourceKey: "model_text:call-1:0", startOffset: 0 }), 3);
  assert.deepEqual(updated.map(entry => entry.label), ["Choosing next action…", "Writing response…"]);
  assert.deepEqual(updated.map(entry => entry.id), [1, 2]);
  assert.equal(updated[1]?.lastObservedAt, 3);
});

test("another Run never supplies execution identity", () => {
  const base = progress([], event({ kind: "model_started", stage: "decide", executionUnitId: "unit-a" }, "run-1"), 1);
  const text = progress(base, event({ kind: "assistant_text_delta", text: "x", truncated: false,
    sourceEventId: "e1", sourceCursor: 1, sourceKey: "model_text:call-1:0", startOffset: 0 }, "run-2"), 2);
  assert.equal(text.at(-1)?.executionUnitId, undefined, "cross-Run text does not inherit the previous unit");
  const started = progress([], event({ kind: "tool_started", sourceEventId: "e3", sourceCursor: 3,
    actionId: "a1", executionUnitId: "unit-b", toolId: "read_file" }, "run-2"), 3);
  const finished = progress(started, event({ kind: "tool_finished", sourceEventId: "e4", sourceCursor: 4,
    actionId: "a2", toolId: "read_file", outcome: "success" }, "run-2"), 4);
  assert.equal(finished.at(-1)?.executionUnitId, undefined, "another action never supplies the unit");
  const toolFirst = progress([], event({ kind: "tool_started", sourceEventId: "e5", sourceCursor: 5,
    actionId: "a1", executionUnitId: "unit-b", toolId: "read_file" }, "run-1"), 5);
  const afterTool = progress(toolFirst, event({ kind: "assistant_text_delta", text: "x", truncated: false,
    sourceEventId: "e6", sourceCursor: 6, sourceKey: "model_text:call-1:0", startOffset: 0 }, "run-1"), 6);
  assert.equal(afterTool.at(-1)?.executionUnitId, undefined, "tool progress does not supply a text unit");
});

test("step progress lists earlier events before the active status in chronological order", () => {
  const earlierAt = Date.parse("2026-10-22T08:58:40.000Z");
  const latestAt = Date.parse("2026-10-22T08:58:43.000Z");
  let entries = progress([], event({ kind: "model_started", stage: "decide", executionUnitId: "unit-1" }), earlierAt);
  entries = progress(entries, event({ kind: "assistant_text_delta", text: "hi", truncated: false,
    sourceEventId: "e1", sourceCursor: 1 }), latestAt);
  const html = renderToStaticMarkup(<SessionTimeline projection={{ items: [], stages: [], actionGroups: [] }}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    progressEntries={entries} streamConnected brandMark="/logo.svg" />);
  const earlierIndex = html.indexOf("Choosing next action…");
  const activeDetailIndex = html.indexOf("Response text is arriving.");
  assert.ok(earlierIndex >= 0 && activeDetailIndex >= 0, "both earlier entry and active detail must render");
  assert.ok(earlierIndex < activeDetailIndex, "earlier progress entry must render before the active current detail");
});

test("active ordinary text streaming suppresses duplicate model waiting and generating progress rows while connected", () => {
  let entries = progress([], event({ kind: "model_started", stage: "decide", executionUnitId: "unit-1" }), 1000);
  const projection = {
    stages: [],
    actionGroups: [],
    items: [
      { kind: "run" as const, itemId: "run:run-1", runId: "run-1", status: "running" as const,
        position: { runId: "run-1", runOrder: 0, sequence: 0, itemKind: "fact" as const, order: 0 } },
    ],
  };
  const livePreviews = [{ sourceKey: "model_text:call-1:0", runId: "run-1", content: "Streaming answer",
    truncated: false, active: true, order: 4 }];
  const connectedWaitHtml = renderToStaticMarkup(<SessionTimeline projection={projection}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    livePreviews={livePreviews} progressEntries={entries} streamConnected brandMark="/logo.svg" />);
  assert.doesNotMatch(connectedWaitHtml, /Choosing next action…/);

  const disconnectedHtml = renderToStaticMarkup(<SessionTimeline projection={projection}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    livePreviews={livePreviews} progressEntries={entries} streamConnected={false} brandMark="/logo.svg" />);
  assert.match(disconnectedHtml, /Reconnecting/);

  entries = progress(entries, event({ kind: "assistant_text_delta", text: "Streaming answer", truncated: false,
    sourceEventId: "e2", sourceCursor: 2 }), Date.now());
  const connectedDeltaHtml = renderToStaticMarkup(<SessionTimeline projection={projection}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    livePreviews={livePreviews} progressEntries={entries} streamConnected brandMark="/logo.svg" />);
  assert.doesNotMatch(connectedDeltaHtml, /Writing response…/);
});

test("a fresh text delta hides the whole output status block while a saved checkpoint is visible", () => {
  const observedAt = Date.now();
  const entries = progress([], event({ kind: "assistant_text_delta", text: "chunk", truncated: false,
    sourceEventId: "e1", sourceCursor: 1 }), observedAt);
  const html = renderToStaticMarkup(<SessionTimeline
    projection={{
      stages: [], actionGroups: [],
      items: [{ kind: "message", itemId: "message:m1", presentationKey: "m1", runId: "run-1",
        role: "assistant", purpose: "process", content: "Saved checkpoint", position: {
          runId: "run-1", runOrder: 0, sequence: 1, itemKind: "message", order: 0,
        } }],
    }}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    progressEntries={entries} streamConnected brandMark="/logo.svg" />);
  assert.match(html, /Saved checkpoint/);
  assert.doesNotMatch(html, /Writing response…|Response text is arriving\.|Connected, Last event/);
});

test("a stale text delta restores the waiting block and no-response warning", () => {
  const observedAt = Date.now() - 61_000;
  let entries = progress([], event({ kind: "model_started", stage: "decide", executionUnitId: "unit-1" }), observedAt - 1_000);
  entries = progress(entries, event({ kind: "assistant_text_delta", text: "chunk", truncated: false,
    sourceEventId: "e1", sourceCursor: 1 }), observedAt);
  const html = renderToStaticMarkup(<SessionTimeline projection={{
    items: [{ kind: "run", itemId: "run:run-1", runId: "run-1", status: "running", position: {
      runId: "run-1", runOrder: 0, sequence: 0, itemKind: "fact", order: 0,
    } }], stages: [], actionGroups: [],
  }}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    progressEntries={entries} streamConnected brandMark="/logo.svg" />);
  assert.match(html, /Writing response…/);
  assert.match(html, /No response update for 60 seconds/);
});

test("transient model completion and step transitions render as compact status lines", () => {
  let entries = progress([], event({ kind: "model_started", stage: "decide", executionUnitId: "unit-1" }), 1000);
  entries = progress(entries, event({ kind: "model_completed" }), 2000);
  const completedHtml = renderToStaticMarkup(<SessionTimeline projection={{ items: [], stages: [], actionGroups: [] }}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    progressEntries={entries} streamConnected brandMark="/logo.svg" />);
  assert.match(completedHtml, /Processing response…/);
  assert.match(completedHtml, /timeline-step-summary/);
  assert.doesNotMatch(completedHtml, /timeline-step-progress/);

  const stepEntries = progress([], event({ kind: "step_started", executionUnitId: "unit-2" }), 3000);
  const stepHtml = renderToStaticMarkup(<SessionTimeline projection={{ items: [], stages: [], actionGroups: [] }}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts
    progressEntries={stepEntries} streamConnected brandMark="/logo.svg" />);
  assert.match(stepHtml, /Starting next step…/);
  assert.match(stepHtml, /timeline-step-summary/);
  assert.doesNotMatch(stepHtml, /timeline-step-progress/);
});

test("reasoning updates model progress and the silence clock, without copying its text or hiding the warning", async () => {
  const { RunFeedback } = await import("../src/components/RunFeedback");
  const { selectConnectionPresentation } = await import("../src/connection-presentation");
  const connected = selectConnectionPresentation({ connected: true, synced: true, stale: false });
  const now = Date.now();
  const sourceKey = "model_reasoning:call-1:0";
  const delta = (index: number) => event({ kind: "assistant_reasoning_delta", sourceKey,
    text: "public analysis", startOffset: index * 15, truncated: false, sourceEventId: "r" + index, sourceCursor: index + 1 });
  const start = progress([], event({ kind: "model_started", stage: "decide", executionUnitId: "unit-1" }), now - 130_000);
  const first = progress(start, delta(0), now - 125_000);
  const stale = progress(first, delta(1), now - 61_000);
  assert.equal(stale.length, 2);
  assert.equal(stale.at(-1)?.startedAt, now - 125_000);
  assert.equal(stale.at(-1)?.lastObservedAt, now - 61_000);
  assert.equal(stale.at(-1)?.executionUnitId, "unit-1");
  assert.doesNotMatch(JSON.stringify(stale), /public analysis/);
  const render = (entries: typeof stale, streamConnected = true) => renderToStaticMarkup(<SessionTimeline
    projection={{ items: [], stages: [], actionGroups: [] }}
    currentRunId="run-1" runStatus="running" olderAvailable={false} showExecutionFacts={false}
    livePreviews={[{ sourceKey, runId: "run-1", active: true, truncated: false, order: 1, channel: "reasoning",
      content: "public analysis", executionUnitId: "unit-1" }]}
    progressEntries={entries} streamConnected={streamConnected} brandMark="/logo.svg" />);
  assert.match(render(stale), /No response update for 60 seconds/);
  assert.doesNotMatch(render(stale, false), /No response update for 60 seconds/);
  const resumed = progress(stale, delta(2), now);
  assert.match(render(resumed), /Thinking/);
  assert.doesNotMatch(render(resumed), /No response update|Choosing next action|Thinking…|public analysis/);
  const feedback = renderToStaticMarkup(<RunFeedback connection={connected} progress={resumed.at(-1)} />);
  assert.match(feedback, /Thinking/);
  assert.doesNotMatch(feedback, /Waiting for model output/);
  const writing = progress(resumed, event({ kind: "assistant_text_delta", sourceKey: "model_text:call-1:1",
    startOffset: 0, text: "Answer", truncated: false, sourceEventId: "answer", sourceCursor: 4 }), now + 1);
  assert.equal(writing.at(-1)?.executionUnitId, "unit-1");
  assert.equal(writing.at(-1)?.label, "Writing response…");
  assert.equal(progress(resumed, event({ kind: "model_completed" }), now + 1).at(-1)?.executionUnitId, "unit-1");
});

test("live native reasoning renders collapsed by default as Thinking and does not pollute latest text", () => {
  const { state } = applyTextDelta(createLivePreviewState(), {
    sourceKey: "model_reasoning:call-1:0",
    runId: "run-1",
    text: "Checking file structure first",
    startOffset: 0,
    cursor: 1,
    truncated: false,
    channel: "reasoning",
  });
  assert.equal(latestSource(state, "run-1"), undefined, "reasoning source must not appear as latest assistant text");

  const entries = progress([], event({ kind: "model_started", stage: "decide", executionUnitId: "unit-1" }), 1000);
  const html = renderToStaticMarkup(<SessionTimeline
    projection={{ items: [], stages: [], actionGroups: [] }}
    currentRunId="run-1"
    runStatus="running"
    olderAvailable={false}
    showExecutionFacts={false}

    livePreviews={[{
      sourceKey: "model_reasoning:call-1:0",
      runId: "run-1",
      content: "Checking file structure first",
      truncated: false,
      active: true,
      order: 1,
      channel: "reasoning",
    }]}
    progressEntries={entries}
    streamConnected
    brandMark="/logo.svg"
  />);
  assert.match(html, /timeline-thinking/);
  assert.match(html, /Thinking/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /timeline-step-summary/, "the reasoning summary replaces the duplicate model-wait status line");
  assert.doesNotMatch(html, /Live response/);
  assert.doesNotMatch(html, /Waiting for model response/);
});

test("live reasoning interleaves before matching execution-unit tools in event stream order", () => {
  const html = renderToStaticMarkup(<SessionTimeline
    projection={{
      stages: [{ runId: "run-1", stageId: "stage-1", target: "Inspect files", status: "executing", firstSequence: 1, lastSequence: 4, completeWithinPage: true }],
      actionGroups: [],
      items: [
        { kind: "run", itemId: "run:run-1", runId: "run-1", status: "running",
          position: { runId: "run-1", runOrder: 0, sequence: 0, itemKind: "fact", order: 0 } },
        { kind: "activity", itemId: "activity:g1", runId: "run-1",
          position: { runId: "run-1", runOrder: 0, sequence: 2, itemKind: "fact", order: 0 },
          group: {
            id: "g1", runId: "run-1", stageId: "stage-1", category: "explore", summary: "Read 2 files",
            status: "completed", counts: { completed: 2, failed: 0, rejected: 0, waiting: 0 },
            members: [
              { id: "m1", runId: "run-1", actionId: "a1", executionUnitId: "unit-1", toolId: "read_file", category: "explore",
                label: "Read a.ts", status: "completed", attempts: [] },
              { id: "m2", runId: "run-1", actionId: "a2", executionUnitId: "unit-2", toolId: "read_file", category: "explore",
                label: "Read b.ts", status: "completed", attempts: [] },
            ],
          } },
      ],
    }}
    currentRunId="run-1"
    runStatus="running"
    olderAvailable={false}
    showExecutionFacts={false}

    livePreviews={[
      { sourceKey: "model_reasoning:c1:0", runId: "run-1", channel: "reasoning", executionUnitId: "unit-1",
        content: "Plan reading a.ts", truncated: false, active: false, order: 1 },
      { sourceKey: "model_reasoning:c2:0", runId: "run-1", channel: "reasoning", executionUnitId: "unit-2",
        content: "Plan reading b.ts", truncated: false, active: false, order: 2 },
      { sourceKey: "model_reasoning:c3:0", runId: "run-1", channel: "reasoning", executionUnitId: "unit-3",
        content: "Drafting final summary", truncated: false, active: true, order: 3 },
    ]}
    streamConnected
    brandMark="/logo.svg"
  />);
  const think1 = html.indexOf("live:model_reasoning:c1:0");
  const readA = html.indexOf("Read a.ts");
  const think2 = html.indexOf("live:model_reasoning:c2:0");
  const readB = html.indexOf("Read b.ts");
  const think3 = html.indexOf("live:model_reasoning:c3:0");
  assert.ok(think1 > 0 && readA > think1, "Thinking 1 must precede Read a.ts");
  assert.ok(think2 > readA && readB > think2, "Thinking 2 must fall between Read a.ts and Read b.ts");
  assert.ok(think3 > readB, "Active uncommitted Thinking 3 must remain at the live tail after Read b.ts");
  const stageActivitiesStart = html.indexOf("timeline-stage-activities");
  const stageActivitiesEnd = html.indexOf("</div></div></div>", stageActivitiesStart);
  assert.ok(
    stageActivitiesStart > 0 && think3 > stageActivitiesStart && (stageActivitiesEnd < 0 || think3 < stageActivitiesEnd),
    "Active Thinking 3 renders inside the executing stage activities container without jumping horizontally on settle",
  );
});

test("ordinary text streaming suppresses Processing response and deduplicates trailing compact transition rows", () => {
  let entries = progress([], event({ kind: "model_started", stage: "decide", executionUnitId: "unit-1" }), 1000);
  entries = progress(entries, event({ kind: "model_completed" }), 1500);
  entries = progress(entries, event({ kind: "model_started", stage: "decide", executionUnitId: "unit-2" }), 2000);
  entries = progress(entries, event({ kind: "model_completed" }), 2500);

  const duplicateHtml = renderToStaticMarkup(<SessionTimeline
    projection={{ items: [], stages: [], actionGroups: [] }}
    currentRunId="run-1"
    runStatus="running"
    olderAvailable={false}
    showExecutionFacts={false}

    progressEntries={entries}
    streamConnected
    brandMark="/logo.svg"
  />);
  const matches = duplicateHtml.match(/Processing response…/g) ?? [];
  assert.equal(matches.length, 1, "multiple pending compact transitions collapse to the latest single status row");

  const streamingHtml = renderToStaticMarkup(<SessionTimeline
    projection={{
      stages: [],
      actionGroups: [],
      items: [
        { kind: "run", itemId: "run:run-1", runId: "run-1", status: "running",
          position: { runId: "run-1", runOrder: 0, sequence: 0, itemKind: "fact", order: 0 } },
      ],
    }}
    currentRunId="run-1"
    runStatus="running"
    olderAvailable={false}
    showExecutionFacts={false}

    livePreviews={[{ sourceKey: "model_text:call-1:0", runId: "run-1", content: "Streaming table",
      truncated: false, active: true, order: 4 }]}
    progressEntries={entries}
    streamConnected
    brandMark="/logo.svg"
  />);
  assert.doesNotMatch(streamingHtml, /Processing response…/);
});

test("运行已确认但无模型事件时只显示 Run 活动；失联不继续声称模型正在回复", async () => {
  const { RunFeedback } = await import("../src/components/RunFeedback");
  const { selectConnectionPresentation } = await import("../src/connection-presentation");
  const connected = selectConnectionPresentation({ connected: true, synced: true, stale: false });
  const disconnected = selectConnectionPresentation({ connected: false, synced: false, stale: true });
  const entry = progress([], event({ kind: "model_started", stage: "think" }), 100).at(-1);
  const html = (connection: typeof connected, item = undefined as typeof entry) =>
    renderToStaticMarkup(<RunFeedback connection={connection} progress={item} />);
  assert.match(html(connected), /Run active/);
  assert.doesNotMatch(html(connected), /model output/);
  assert.match(html(connected, entry), /Waiting for model output/);
  assert.match(html(disconnected, entry), /Reconnecting. Run status is not live/);
  assert.doesNotMatch(html(disconnected, entry), /Observed for|Waiting for model output|activity-spinner/);
});
