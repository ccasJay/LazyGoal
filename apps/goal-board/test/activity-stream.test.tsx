import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { projectActivityGroups } from "../src/activity-projector";
import { SessionTimeline, ActivityGroupRow, isRunExpanded, runVisibleEntries } from "../src/components/SessionTimeline";
import type { SessionTimelineEntry, SessionTimelineProjection } from "../src/session-timeline";
import type { LiveTextBlock } from "../src/live-timeline";

(globalThis as any).React = React;

const position = (sequence: number) => ({ runId: "run-1", runOrder: 0, sequence, itemKind: "fact" as const, order: 0 });

function activity(status: "completed" | "failed" | "recorded" = "completed", stageId?: string): Extract<SessionTimelineEntry, { kind: "activity" }> {
  const group = projectActivityGroups({
    goalId: "goal-1", runId: "run-1", liveEvents: [], current: true, runStatus: "running",
    items: [{
      type: "fact", itemId: "fact:tool-1", eventId: "tool-1", runId: "run-1", actionId: "action-1",
      ...(stageId === undefined ? {} : { stageId }),
      position: position(2), eventType: "tool_started", title: "Tool started",
      tool: { toolId: "bash", status, inputSummary: "npm test", summary: "3 tests failed" },
    }],
  })[0]!;
  return { kind: "activity", itemId: `activity:${group.id}`, runId: "run-1", group, position: position(2) };
}

function stage(eventType: string, sequence: number): Extract<SessionTimelineEntry, { kind: "fact" }> {
  return { kind: "fact", itemId: `fact:${sequence}`, runId: "run-1", eventType, title: "Stage event",
    stageId: "stage-1", stageRevision: 1, position: position(sequence),
    ...(eventType === "run_stage_declared" ? { stageTarget: "Verify the implementation" } : {}) };
}

function render(items: readonly SessionTimelineEntry[], options: { currentRunId?: string; showExecutionFacts?: boolean; running?: boolean; waiting?: boolean; olderAvailable?: boolean; loadingEarlier?: boolean; earlierActivityFailed?: boolean; newerItemCount?: number; stages?: SessionTimelineProjection["stages"]; actionGroups?: SessionTimelineProjection["actionGroups"]; supervisor?: boolean; livePreviews?: readonly LiveTextBlock[]; currentRunPresent?: boolean; hasInteractionForm?: boolean } = {}) {
  return renderToStaticMarkup(<SessionTimeline projection={{ items, stages: options.stages ?? [], actionGroups: options.actionGroups ?? [] }}
    currentRunId={options.currentRunId ?? "run-1"} runStatus={options.waiting ? "waiting" : options.running ? "running" : "completed"} olderAvailable={options.olderAvailable ?? false}
    loadingEarlier={options.loadingEarlier ?? false} earlierActivityFailed={options.earlierActivityFailed}
    showExecutionFacts={options.showExecutionFacts ?? true} streamConnected brandMark="/logo.svg" supervisor={options.supervisor ?? false}
    livePreviews={options.livePreviews} currentRunPresent={options.currentRunPresent} hasInteractionForm={options.hasInteractionForm}
    onLoadEarlier={options.olderAvailable ? () => {} : undefined} newerItemCount={options.newerItemCount} />);
}

test("临时正文按来源进入时间线，增长只替换自身正文", () => {
  const items: SessionTimelineEntry[] = [
    { kind: "message", role: "user", itemId: "user", presentationKey: "user", runId: "run-1", content: "Question", position: position(1) },
    { kind: "message", role: "assistant", purpose: "process", itemId: "progress", presentationKey: "progress", runId: "run-1", content: "Saved progress", position: position(2) },
  ];
  const block = (content: string, overrides: Partial<LiveTextBlock> = {}): LiveTextBlock => ({
    sourceKey: "model_text:call-1:0", runId: "run-1", content, truncated: false, order: 3, active: true, ...overrides,
  });
  const empty = render(items, { running: true });
  assert.doesNotMatch(empty, /data-item-id="live:model_text:call-1:0"/);

  const first = render(items, { running: true, livePreviews: [block("First segment")] });
  const live = /<article[^>]*data-item-id="live:model_text:call-1:0"[^>]*>([\s\S]*?)<\/article>/.exec(first);
  assert.ok(live);
  assert.match(live[1]!, /First segment/);
  assert.match(first, /Saved progress/);
  assert.equal((first.match(/data-item-id="live:model_text:call-1:0"/g) ?? []).length, 1);

  const grown = render(items, { running: true, livePreviews: [block("First segment and more")] });
  const grownLive = /<article[^>]*data-item-id="live:model_text:call-1:0"[^>]*>([\s\S]*?)<\/article>/.exec(grown);
  assert.ok(grownLive);
  assert.match(grownLive[1]!, /First segment and more/);
  assert.match(grown, /Saved progress/);
  assert.equal((grown.match(/data-item-id="live:model_text:call-1:0"/g) ?? []).length, 1);

  const unrelated = render(items, {
    running: true,
    livePreviews: [block("Other run", { runId: "run-2" }), block("", { sourceKey: "model_text:call-2:0" })],
  });
  assert.doesNotMatch(unrelated, /data-item-id="live:/);
  const settled = render(items, { livePreviews: [block("After completion")] });
  assert.match(settled, /Earlier output/);
  assert.doesNotMatch(settled, /aria-label="Assistant reply"|data-output-state="generating"/);
});

test("a source keeps its saved position and never blanks or rewinds to a shorter reveal frame", () => {
  const sourceKey = "model_text:call-1:0";
  const checkpoint: SessionTimelineEntry = {
    kind: "message", itemId: "message:checkpoint", presentationKey: "text:run-1:" + sourceKey, runId: "run-1",
    role: "assistant", purpose: "process", sourceKey, content: "Saved checkpoint text",
    position: position(1),
  };
  const failedTool = activity("failed");
  const live = (content: string, active = true): LiveTextBlock => ({
    sourceKey, runId: "run-1", content, truncated: false, order: 3, active,
  });

  const beforeFirstFrame = render([checkpoint, failedTool], { running: true });
  assert.match(beforeFirstFrame, /Progress.*Saved checkpoint text/);
  assert.doesNotMatch(beforeFirstFrame, /data-output-state="generating"/);
  const firstFrame = render([checkpoint, failedTool], { running: true, livePreviews: [live("Saved check")] });
  assert.match(firstFrame, /data-output-state="generating"/);
  assert.match(firstFrame, /Saved checkpoint text/);
  assert.ok(firstFrame.indexOf('data-item-id="message:checkpoint"') < firstFrame.indexOf('data-item-id="' + failedTool.itemId + '"'));
  assert.doesNotMatch(firstFrame, /data-item-id="live:/);
  assert.match(firstFrame, /Failed/);

  const full = render([checkpoint, failedTool], { running: true, livePreviews: [live("Saved checkpoint text and new words")] });
  assert.match(full, /Saved checkpoint text and new words/);
  const stopped = render([checkpoint, failedTool], { running: true, livePreviews: [live("Saved checkpoint text and new words", false)] });
  assert.match(stopped, /Earlier output.*Saved checkpoint text and new words/);
  assert.doesNotMatch(stopped, /data-output-state="generating"|aria-label="Assistant reply"/);

  const afterReload = render([checkpoint, failedTool], { running: true });
  assert.match(afterReload, /Progress.*Saved checkpoint text/);
  assert.doesNotMatch(afterReload, /data-item-id="live:/);
});

test("a fifth current source does not turn four saved sources back into previews", () => {
  const saved: SessionTimelineEntry[] = Array.from({ length: 4 }, (_, index) => ({
    kind: "message", itemId: "message:" + index, presentationKey: "text:run-1:source-" + index, runId: "run-1",
    role: "assistant", purpose: "process", sourceKey: "source-" + index, content: "Earlier paragraph " + index,
    position: position(index),
  }));
  const fifth: LiveTextBlock = {
    sourceKey: "source-4", runId: "run-1", content: "Latest paragraph", active: true, truncated: false, order: 5,
  };
  const old = { ...fifth, sourceKey: "source-1", content: "Earlier", active: false, order: 2 };
  const html = render(saved, { running: true, livePreviews: [old, fifth] });
  assert.equal((html.match(/data-output-state="earlier"/g) ?? []).length, 4);
  assert.equal((html.match(/data-output-state="generating"/g) ?? []).length, 1);
  assert.equal((html.match(/data-item-id="live:/g) ?? []).length, 1);
  assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 4);
  for (let i = 0; i < 4; i++) assert.match(html, new RegExp("Earlier paragraph " + i));
  assert.doesNotMatch(html, /aria-label="Assistant reply"/);
});

test("only user messages and confirmed supervisor answers show avatars", () => {
  const messages: SessionTimelineEntry[] = [
    { kind: "message", role: "user", itemId: "user", presentationKey: "user", runId: "run-1", content: "Question", position: position(1) },
    { kind: "message", role: "assistant", purpose: "process", itemId: "progress", presentationKey: "progress", runId: "run-1", content: "Progress", position: position(2) },
    { kind: "message", role: "assistant", purpose: "answer", itemId: "answer", presentationKey: "answer", runId: "run-1", content: "Answer", position: position(3) },
    { kind: "live-preview", itemId: "live", sourceKey: "live", runId: "run-1", content: "Live progress", liveOrder: 4, active: true },
  ];
  const withAvatar = (html: string) => [...html.matchAll(/<article class="message [^"]*with-avatar[^"]*"[^>]*data-item-id="([^"]+)"/g)]
    .map(match => match[1]);
  const normal = render(messages, { running: true });
  const supervised = render(messages, { running: true, supervisor: true });
  assert.deepEqual(withAvatar(normal), ["user"]);
  assert.deepEqual(withAvatar(supervised), ["user", "answer"]);
  assert.doesNotMatch(normal, /<img[^>]*src="\/logo\.svg"/);
  assert.equal((supervised.match(/<img[^>]*src="\/logo\.svg"/g) ?? []).length, 1);
});

function timelineText(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function elementMarkupWithClass(html: string, className: string): string {
  const opening = new RegExp(`<div\\b(?=[^>]*\\bclass="[^"]*\\b${className}\\b[^"]*")[^>]*>`).exec(html);
  assert.ok(opening);
  const start = opening.index;
  const tags = /<div\b[^>]*>|<\/div>/g;
  tags.lastIndex = start + opening[0].length;
  let depth = 1;
  for (let match = tags.exec(html); match !== null; match = tags.exec(html)) {
    depth += match[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return html.slice(start, tags.lastIndex);
  }
  assert.fail(`Unclosed <div> with class ${className}`);
}

test("an accepted real stage collapses its tools and leaves the final answer outside", () => {
  const html = render([
    stage("run_stage_declared", 1), activity("completed", "stage-1"), stage("run_stage_accepted", 3),
    { kind: "message", itemId: "answer", presentationKey: "answer", runId: "run-1", role: "assistant", purpose: "answer", content: "Verified result", position: position(4) },
  ]);
  assert.match(html, /timeline-stage completed/);
  assert.match(html, /<button(?=[^>]*timeline-stage-heading)(?=[^>]*aria-expanded="false")[^>]*>/);
  assert.match(html, /Verify the implementation/);
  assert.doesNotMatch(html, /timeline-activity-heading/);
  assert.match(html, /<\/div><\/div><article class="message assistant"/);
  assert.match(html, /Verified result/);
});

test("中间阶段通过时当前 Run 仍显示运行中", () => {
  const html = render([
    { kind: "run", itemId: "run:run-1", runId: "run-1", status: "running", position: position(0) },
    stage("run_stage_declared", 1), activity("completed", "stage-1"), stage("run_stage_accepted", 3),
  ], { running: true });
  const text = timelineText(html);
  assert.match(text, /Run 1 Current Running/);
  assert.match(text, /Verify the implementation 1 activity Accepted/);
});

test("an acceptance-only continuation does not repeat a stage already shown", () => {
  const message = { kind: "message" as const, itemId: "progress", presentationKey: "progress", runId: "run-1",
    role: "assistant" as const, purpose: "process" as const, content: "Progress", position: position(3) };
  const entries = [stage("run_stage_declared", 1), activity("completed", "stage-1"), message, stage("run_stage_accepted", 4)];
  assert.equal((render(entries).match(/data-stage-id="stage-1"/g) ?? []).length, 1);
  const partial = render(entries, { stages: [{
    runId: "run-1", stageId: "stage-1", revision: 1, target: "Verify the implementation",
    status: "accepted", firstSequence: 1, completeWithinPage: false,
  }] });
  assert.equal((partial.match(/data-stage-id="stage-1"/g) ?? []).length, 2);
});

test("a stage identity without a real title stays a flat activity", () => {
  const html = render([activity("completed", "stage-not-in-window")]);
  assert.doesNotMatch(html, /class="timeline-stage /);
  assert.match(html, /timeline-activity-heading/);
  assert.match(html, /Run tests/);
});

test("filtered execution details hide model corrections while retaining lookup diagnostics", () => {
  const html = render([
    { kind: "fact", itemId: "correction", runId: "run-1", eventType: "model_repair_feedback_recorded",
      title: "Correcting model output", detail: "Tool input did not satisfy the current contract. Correction 2 of 3.", position: position(3) },
    { kind: "lookup", itemId: "lookup:run-1:missing", runId: "run-1", lookupId: "missing",
      status: "not_found", request: "History search", resultDetail: "No matching history was found.", position: position(4) },
  ], { showExecutionFacts: false });
  assert.doesNotMatch(html, /Model output correction|Retrying model response/);
  assert.match(html, /Look up history/);
  assert.match(html, /Not found/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /Correction 2 of 3|No matching history was found/);
});

test("consecutive corrections group only when their execution unit is known and shared", () => {
  const correction = (n: number, unit?: string): SessionTimelineEntry => ({ kind: "fact", itemId: `correction:${n}`, runId: "run-1",
    eventType: "model_repair_feedback_recorded", title: "Rejected", position: position(n),
    ...(unit === undefined ? {} : { executionUnitId: unit }) });
  assert.match(render([correction(1, "unit"), correction(2, "unit")]), /2 attempts recorded/);
  assert.doesNotMatch(render([correction(1), correction(2)]), /2 attempts recorded/);
  assert.doesNotMatch(render([correction(1, "one"), correction(2, "two")]), /2 attempts recorded/);
});

test("failed current run shows its recorded error without offering ordinary continuation", () => {
  const items: SessionTimelineEntry[] = [
    { kind: "run", itemId: "run:run-1", runId: "run-1", status: "failed", position: position(0) },
    { kind: "terminal", itemId: "terminal", runId: "run-1", status: "failed", detail: { code: "INVALID_AGENT_DECISION", message: "Invalid response" }, position: position(1) },
  ];
  const html = renderToStaticMarkup(<SessionTimeline projection={{ items, stages: [], actionGroups: [] }}
    currentRunId="run-1" runStatus="failed" olderAvailable={false} showExecutionFacts={false}
    streamConnected brandMark="/logo.svg" />);
  assert.doesNotMatch(html, /Continue Goal/);
  assert.match(html, /INVALID_AGENT_DECISION/);
});

test("current stage cards show the runtime state without duplicating it as a summary", () => {
  const stages: SessionTimelineProjection["stages"] = [
    { runId: "run-1", stageId: "a", revision: 1, status: "executing", target: "Inspect recovery", firstSequence: 1, completeWithinPage: true },
    { runId: "run-1", stageId: "b", revision: 1, status: "accepted", target: "Read source", firstSequence: 1, completeWithinPage: true },
  ];
  const items: SessionTimelineEntry[] = [
    { ...stage("run_stage_declared", 1), stageId: "a", stageTarget: "Inspect recovery" },
    { ...stage("run_stage_declared", 2), stageId: "b", stageTarget: "Read source" },
  ];
  const html = render(items, { running: true, stages });
  assert.match(html, /timeline-stage running.*>Inspect recovery</);
  assert.match(html, /timeline-stage completed.*>Read source</);
  assert.equal((html.match(/>Inspect recovery</g) ?? []).length, 1);
  assert.equal((html.match(/>Read source</g) ?? []).length, 1);
  assert.doesNotMatch(html, /Stages in loaded activity|In progress:|Accepted:/);
  const older = render(items, { running: true, stages, newerItemCount: 10 });
  assert.match(older, /Last recorded in progress: Inspect recovery/);
  assert.doesNotMatch(older, /timeline-stage running/);
});

test("a visible question owns the prompt without steering the user to the next-Run composer", () => {
  const items: SessionTimelineEntry[] = [
    { kind: "fact", itemId: "waiting", runId: "run-1", eventType: "run_waiting", title: "Waiting for input", position: position(1) },
    { kind: "interaction", itemId: "question", runId: "run-1", interactionId: "form", interactionKind: "question", position: position(2) },
  ];
  assert.doesNotMatch(render(items, { waiting: true, hasInteractionForm: true }), /Waiting for input|Question pending|Reply below/);
  const noForm = render(items.slice(1), { waiting: true });
  assert.match(noForm, /Question pending/);
  assert.doesNotMatch(noForm, /Reply below/);
});

test("one lookup row shows a distinct not-found state and expands failure diagnostics", () => {
  const html = render([
    { kind: "lookup", itemId: "lookup:run-1:missing", runId: "run-1", lookupId: "missing",
      status: "not_found", request: "History search, Historical execution",
      resultDetail: "No matching history was found.", position: position(1) },
    { kind: "lookup", itemId: "lookup:run-1:broken", runId: "run-1", lookupId: "broken",
      status: "failed", request: "Search history directory", errorCode: "CONTEXT_LOOKUP_FAILED",
      resultDetail: "The history lookup could not be completed.", position: position(2) },
  ], { showExecutionFacts: false });
  assert.equal((html.match(/Look up history/g) ?? []).length, 2);
  assert.match(html, /No matching records/);
  assert.match(html, /Not found/);
  assert.match(html, /The lookup could not be completed/);
  assert.match(html, /CONTEXT_LOOKUP_FAILED/);
  assert.doesNotMatch(html, /Looking up history|History lookup failed/);
});

test("同一阶段返工时，拒绝标记只属于被拒绝的修订", () => {
  const html = render([
    stage("run_stage_declared", 1), stage("run_stage_rejected", 2),
    { ...stage("run_stage_declared", 3), stageRevision: 2, stageTarget: "Check error handling" },
  ], {
    running: true, showExecutionFacts: false,
    stages: [{ runId: "run-1", stageId: "stage-1", revision: 2, target: "Check error handling",
      status: "executing", firstSequence: 1, completeWithinPage: true }],
  });
  const text = timelineText(html);
  assert.match(text, /Verify the implementation Stage revised/);
  assert.match(text, /Check error handling In progress/);
});

test("a later acceptance resolves a prior stage rejection of the same revision", () => {
  const html = render([stage("run_stage_declared", 1), stage("run_stage_rejected", 2), stage("run_stage_accepted", 3)]);
  assert.match(html, /timeline-stage completed/);
  assert.doesNotMatch(html, /Needs attention/);
});

test("accepting one revision cannot accept a later stage revision", () => {
  const html = render([
    stage("run_stage_declared", 1), stage("run_stage_accepted", 2),
    { ...stage("run_stage_declared", 3), stageRevision: 2, stageTarget: "Verify revised implementation" } as SessionTimelineEntry,
  ]);
  assert.match(html, /timeline-stage completed/);
  assert.match(html, /timeline-stage recorded/);
  assert.match(html, /Verify revised implementation/);
});

test("execution filtering preserves failed calls inside a real stage", () => {
  const html = render([stage("run_stage_declared", 1), activity("failed", "stage-1")], { showExecutionFacts: false });
  assert.match(html, /timeline-stage recorded/);
  assert.doesNotMatch(html, /Needs attention/);
  assert.match(html, /timeline-activity-member failed/);
  assert.match(html, /3 tests failed/);
});

test("a running stage retains failed diagnostics without requesting intervention", () => {
  const context = { runId: "run-1", stageId: "stage-1", revision: 1, status: "executing" as const,
    target: "Verify the implementation", firstSequence: 1, completeWithinPage: true };
  const html = render([stage("run_stage_declared", 1), activity("failed", "stage-1")], { running: true, stages: [context] });
  assert.match(html, /timeline-stage running/);
  assert.doesNotMatch(html, /Needs attention/);
  assert.match(html, /timeline-activity-member failed/);
  assert.match(html, /3 tests failed/);
  const older = render([stage("run_stage_declared", 1), activity("failed", "stage-1")], { running: true, stages: [context], newerItemCount: 3 });
  assert.match(older, /timeline-stage recorded/);
  assert.doesNotMatch(older, /timeline-stage running/);
});

test("continued stage sections only animate while their own activity is active", () => {
  const context = { runId: "run-1", stageId: "stage-1", revision: 1, status: "executing" as const,
    target: "Verify the implementation", firstSequence: 1, completeWithinPage: true };
  const completed = activity("completed", "stage-1");
  const active = { ...completed, itemId: "activity:active", group: { ...completed.group, status: "running" as const } };
  const boundary = (id: string): SessionTimelineEntry => ({ kind: "message", itemId: id, presentationKey: id,
    runId: "run-1", role: "assistant", purpose: "process", content: id, position: position(3) });
  const html = render([stage("run_stage_declared", 1), boundary("first boundary"), completed,
    boundary("second boundary"), active], { running: true, stages: [context] });
  const states = [...html.matchAll(/timeline-stage (running|recorded|completed|attention|rejected)/g)].map(match => match[1]);
  assert.deepEqual(states, ["running", "recorded", "running"]);
});

test("a stage requests attention only for a currently waiting activity", () => {
  const entry = activity("recorded", "stage-1");
  const waiting = { ...entry, group: { ...entry.group, status: "waiting" as const,
    members: entry.group.members.map(member => ({ ...member, status: "waiting" as const })) } };
  const html = render([stage("run_stage_declared", 1), waiting], { waiting: true });
  assert.match(html, /timeline-stage attention/);
  assert.match(html, /Needs attention/);
  assert.doesNotMatch(render([stage("run_stage_declared", 1), waiting], { running: true }), /Needs attention/);
  assert.doesNotMatch(render([stage("run_stage_declared", 1), waiting], { waiting: true, newerItemCount: 3 }), /Needs attention/);
});

test("corrections use an unambiguous execution unit without crossing stage or message boundaries", () => {
  const entry = activity("recorded", "stage-1");
  const owned = { ...entry, group: { ...entry.group, members: entry.group.members.map(member => ({ ...member, executionUnitId: "unit-1" })) } };
  const correction = { kind: "fact" as const, itemId: "repair", runId: "run-1", executionUnitId: "unit-1",
    eventType: "model_repair_feedback_recorded", title: "Correction", position: position(3) };
  const merged = render([stage("run_stage_declared", 1), owned, correction], { running: true });
  assert.equal((merged.match(/data-stage-id="stage-1"/g) ?? []).length, 1);
  assert.match(merged, /Model output correction recorded/);
  const message = { kind: "message" as const, itemId: "message", presentationKey: "message", runId: "run-1",
    role: "assistant" as const, purpose: "process" as const, content: "A progress message", position: position(4) };
  const split = render([stage("run_stage_declared", 1), owned, message, correction, { ...owned, itemId: "activity:second" }], { running: true });
  assert.equal((split.match(/data-stage-id="stage-1"/g) ?? []).length, 2);
  assert.ok(split.indexOf("A progress message") < split.indexOf('data-item-id="repair"'));
  assert.match(split, />Continued</);
  assert.doesNotMatch(split, /Stage activity continued/);
  const secondSection = split.indexOf('data-stage-id="stage-1"', split.indexOf('data-stage-id="stage-1"') + 1);
  const continuedAt = split.indexOf(">Continued<", secondSection);
  assert.ok(secondSection >= 0 && continuedAt > secondSection);
  assert.ok(split.slice(secondSection, continuedAt).includes("Verify the implementation"),
    "continued stage sections must repeat the stage title");
  const ambiguous = { ...owned, itemId: "other-stage", group: { ...owned.group, stageId: "stage-2" } };
  const separate = render([stage("run_stage_declared", 1), owned, correction, { ...owned, itemId: "activity:again" }, ambiguous], { running: true });
  assert.ok(separate.indexOf('data-item-id="repair"') > separate.indexOf('data-item-id="activity:action:run-1:action-1"'));
  assert.ok(separate.indexOf('data-item-id="repair"') < separate.indexOf('data-item-id="activity:again"'));
  assert.equal((separate.match(/data-stage-id="stage-1"/g) ?? []).length, 2);
  const revised = render([stage("run_stage_declared", 1), owned, correction, { ...owned, itemId: "activity:again" },
    { ...stage("run_stage_declared", 5), stageRevision: 2, stageTarget: "Verify a revision" } as SessionTimelineEntry], { running: true });
  assert.equal((revised.match(/data-stage-id="stage-1"/g) ?? []).length, 3);
});

test("an incomplete stage avoids inline load buttons and shows a single concise heading note only on the first segment", () => {
  const entry = activity("recorded", "stage-1");
  const context = { runId: "run-1", stageId: "stage-1", revision: 1, status: "executing" as const,
    target: "Verify the implementation", firstSequence: 1, completeWithinPage: false };
  const action = { runId: "run-1", actionId: "action-1", firstSequence: 1, lastSequence: 3, completeWithinPage: false };
  const message: SessionTimelineEntry = {
    kind: "message", itemId: "message", presentationKey: "message", runId: "run-1",
    role: "assistant", purpose: "process", content: "Checking next file", position: position(4),
  };
  const secondEntry = { ...entry, itemId: "activity:second", position: position(5) };
  const html = render([stage("run_stage_declared", 1), entry, message, secondEntry], {
    running: true,
    olderAvailable: true,
    stages: [context],
    actionGroups: [action],
  });
  const stageMarkup = elementMarkupWithClass(html, "timeline-stage-activities");
  assert.doesNotMatch(stageMarkup, /Load earlier activity/);
  assert.doesNotMatch(stageMarkup, /Details not fully loaded|Earlier steps not loaded/);
  assert.equal((html.match(/Earlier steps not loaded/g) ?? []).length, 1);
  assert.match(html, />Continued</);
});

test("saved answers offer navigation to a later loaded answer without claiming it is a correction", () => {
  const answer = (runId: string, runOrder: number): SessionTimelineEntry => ({
    kind: "message", itemId: `answer:${runId}`, presentationKey: `answer:${runId}`, runId,
    role: "assistant", purpose: "answer", content: `Answer ${runOrder}`,
    position: { ...position(1), runId, runOrder },
  });
  const html = render([answer("run-1", 0), { ...answer("run-2", 1), content: "Long case ".repeat(200).trimEnd() } as SessionTimelineEntry, answer("run-3", 2)]);
  const labels = [...html.matchAll(/aria-label="(View later answer[^"]*)"/g)].map(match => match[1]);
  assert.deepEqual(labels, ["View later answer after Run 1", "View later answer after Run 2"]);
  assert.ok(html.includes("Long case ".repeat(200).trimEnd()), "the original message remains readable");
  assert.doesNotMatch(html, /corrected answer/i);
  assert.doesNotMatch(render([answer("run-1", 0)]), /View later answer/);
});

test("a plain-text reply remains readable while the Run end is neutral", () => {
  const html = render([
    { kind: "run", itemId: "run:run-1", runId: "run-1", status: "completed", position: position(0) },
    { kind: "message", itemId: "answer", presentationKey: "answer", runId: "run-1", role: "assistant",
      purpose: "answer", content: "Paris is the capital of France.", position: position(1) },
    { kind: "terminal", itemId: "terminal:run-1", runId: "run-1", status: "completed", position: position(2) },
  ]);
  assert.match(html, /Run 1/);
  assert.match(html, /timeline-run-status ui-chip ui-chip-plain[^>]*>.*?Finished/);
  assert.match(html, /Run finished/);
  assert.match(html, /Paris is the capital of France/);
  assert.doesNotMatch(html, /ui-chip-ok|lucide-check|Verified/);
  assert.doesNotMatch(html, /answer accuracy is not indicated/);
  assert.doesNotMatch(html, /Execution history/);

  const failedWithoutMessage = render([{ kind: "run", itemId: "run:run-2", runId: "run-2", status: "failed", position: position(0) }]);
  assert.match(failedWithoutMessage, /Failure reason unavailable/);
});

test("无阶段的历史 Run 保留活动摘要，空记录仍显示独立标题", () => {
  const previous: SessionTimelineEntry = {
    kind: "run", itemId: "run:run-1", runId: "run-1", status: "completed", position: position(0),
  };
  const current: SessionTimelineEntry = {
    kind: "run", itemId: "run:run-2", runId: "run-2", status: "running",
    position: { ...position(0), runId: "run-2", runOrder: 1 },
  };
  const options = { currentRunId: "run-2", running: true };
  assert.match(timelineText(render([previous, activity(), current], options)), /Run 1 Finished .*Run tests.*Run 2 Current Running/);
  assert.match(timelineText(render([previous, current], options)), /Run 1 Finished Run 2 Current Running/);
});

test("multi-run continuation renders symmetric collapsible run headers and hides duplicate input applied fact", () => {
  const pos = (runId: string, runOrder: number, sequence: number, itemKind: "fact" | "message" = "fact") => ({
    runId, runOrder, sequence, itemKind, order: 0,
  });
  const html = render([
    { kind: "run", itemId: "run:run-1", runId: "run-1", status: "completed", position: pos("run-1", 0, 0) },
    { kind: "message", itemId: "msg:u1", presentationKey: "msg:u1", runId: "run-1", role: "user", content: "First question", position: pos("run-1", 0, 1, "message") },
    { kind: "message", itemId: "msg:a1", presentationKey: "msg:a1", runId: "run-1", role: "assistant", purpose: "answer", content: "First answer", position: pos("run-1", 0, 2, "message") },
    { kind: "run", itemId: "run:run-2", runId: "run-2", status: "completed", position: pos("run-2", 1, 0) },
    { kind: "fact", itemId: "fact:input-2", runId: "run-2", eventType: "session_input_applied", title: "Queued input applied", position: pos("run-2", 1, 1) },
    { kind: "message", itemId: "msg:u2", presentationKey: "msg:u2", runId: "run-2", role: "user", content: "Follow-up question", position: pos("run-2", 1, 2, "message") },
    { kind: "message", itemId: "msg:a2", presentationKey: "msg:a2", runId: "run-2", role: "assistant", purpose: "answer", content: "Follow-up answer", position: pos("run-2", 1, 3, "message") },
  ], { currentRunId: "run-2" });

  assert.equal((html.match(/aria-current="true"/g) ?? []).length, 1);
  const text = timelineText(html);
  assert.match(text, /Run 1 Finished/);
  assert.match(text, /Run 2 Current Finished/);
  assert.doesNotMatch(html, /Queued input applied/);
  assert.match(html, /Follow-up question/);
  assert.match(html, /Follow-up answer/);
});

test("a manually collapsed failure keeps its diagnostic summary visible", () => {
  const entry = activity("failed");
  const html = renderToStaticMarkup(<ActivityGroupRow itemId={entry.itemId} runId={entry.runId}
    group={entry.group} expanded={false} onToggle={() => {}} onOpenTrajectory={undefined} />);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /timeline-activity-counts[^>]*>1 failed</);
  assert.match(html, /timeline-activity-alert[^>]*>3 tests failed/);
  assert.doesNotMatch(html, /timeline-activity-members/);
});

test("a settled mixed result exposes its failure without a working animation", () => {
  const entry = activity("failed");
  const success = activity("completed").group.members[0]!;
  const group = { ...entry.group, status: "partial-failure" as const,
    members: [...entry.group.members, { ...success, id: "successful-call" }],
    counts: { ...entry.group.counts, completed: 1 } };
  const html = renderToStaticMarkup(<ActivityGroupRow itemId={entry.itemId} runId={entry.runId}
    group={group} expanded={false} onToggle={() => {}} onOpenTrajectory={undefined} />);
  assert.match(html, /Partially failed/);
  assert.match(html, /1 succeeded/);
  assert.match(html, /1 failed/);
  assert.match(html, /3 tests failed/);
  assert.doesNotMatch(html, /activity-spinner/);
});

test("distinct shell groups report their own successes, failures and rejections", () => {
  const entry = activity("failed");
  const runId = "run-1";
  const member = entry.group.members[0]!;
  const toolGroup = (id: string, results: readonly ("completed" | "failed" | "rejected")[]) => {
    const items = results.map((status, index) => ({
      type: "fact" as const, itemId: `fact:${id}-${index}`, eventId: `${id}-${index}`, runId, actionId: `${id}-${index}`,
      position: position(index + 1), eventType: "tool_started" as const, title: "Tool started",
      tool: { toolId: "bash", status, inputSummary: "npm test", summary: member.summary ?? "Test command" },
    }));
    return projectActivityGroups({ goalId: "goal-1", runId, liveEvents: [], current: true, runStatus: "completed", items })[0]!;
  };
  const mixed = toolGroup("mixed", ["completed", "failed", "failed"]);
  const failed = toolGroup("failed", ["failed", "failed", "failed"]);
  const rejected = toolGroup("rejected", ["completed", "rejected"]);
  const row = (group: typeof mixed) => renderToStaticMarkup(<ActivityGroupRow itemId={group.id} runId={runId}
    group={group} expanded={false} onToggle={() => {}} onOpenTrajectory={undefined} />);
  assert.match(row(mixed), /1 succeeded \/ 2 failed/);
  assert.match(row(failed), /timeline-activity-counts[^>]*>3 failed</);
  assert.match(row(rejected), /1 succeeded \/ 1 rejected/);
  assert.match(row(rejected), /Partially rejected/);
  assert.notEqual(mixed.id, failed.id);
  assert.doesNotMatch(row(failed), /Partially failed|succeeded/);
});

test("historical runs expand by default while their execution stays readable", () => {
  const old = (entry: SessionTimelineEntry): SessionTimelineEntry => ({ ...entry, runId: "old-run" });
  const items: SessionTimelineEntry[] = [
    old({ kind: "run", itemId: "run:old-run", runId: "old-run", status: "failed", detail: { code: "INVALID_AGENT_DECISION", message: "The model response was invalid." }, position: position(0) }),
    old({ kind: "message", itemId: "user", presentationKey: "user", runId: "old-run", role: "user", content: "Original question", position: position(1) }),
    old({ kind: "message", itemId: "process", presentationKey: "process", runId: "old-run", role: "assistant", purpose: "process", content: "Hidden investigation", position: position(2) }),
    old(activity("failed")),
    old({ kind: "message", itemId: "answer", presentationKey: "answer", runId: "old-run", role: "assistant", purpose: "answer", content: "Saved final answer", position: position(4) }),
  ];
  const html = render(items);
  assert.match(html, /Original question/);
  assert.match(html, /Saved final answer/);
  assert.match(html, /Hidden investigation/);
  assert.match(html, /timeline-activity-heading/);
  assert.match(html, /The model response was invalid/);
  assert.match(html, /aria-expanded="true"/);
  assert.deepEqual(runVisibleEntries(items, false), []);
});

test("an active stage expands without waiting for assistant text", () => {
  const html = render([stage("run_stage_declared", 1), activity("recorded", "stage-1")], { running: true });
  assert.match(html, /timeline-stage running/);
  assert.match(html, /<button(?=[^>]*timeline-stage-heading)(?=[^>]*aria-expanded="true")[^>]*>/);
  assert.match(html, /<button(?=[^>]*timeline-activity-member-heading)(?=[^>]*aria-expanded="false")[^>]*>/);
  assert.match(html, /Run tests/);
  assert.doesNotMatch(html, /class="timeline-working"/);
});

test("no standalone progress panel is invented before a model or tool event arrives", () => {
  const html = render([], { running: true });
  assert.doesNotMatch(html, /timeline-working|timeline-progress|Waiting for execution events|activity-spinner/);
});

test("message boundaries remain in source order between stage segments", () => {
  const html = render([
    stage("run_stage_declared", 1),
    { kind: "message", itemId: "progress", presentationKey: "progress", runId: "run-1", role: "assistant", purpose: "process", content: "Checking evidence", position: position(2) },
    activity("recorded", "stage-1"),
  ], { running: true });
  assert.equal((html.match(/data-stage-id="stage-1"/g) ?? []).length, 2);
  assert.ok(html.indexOf("Checking evidence") > html.indexOf('data-item-id="fact:1"'));
  assert.ok(html.indexOf("Checking evidence") < html.indexOf('data-item-id="activity:action:run-1:action-1"'));
});

test("Bash titles stay short while expanded details retain the supplied command and result", () => {
  const command = 'git status --short; echo "branch"; git diff --stat; git status --porcelain';
  const group = projectActivityGroups({ goalId: "goal-1", runId: "run-1", liveEvents: [], current: true, runStatus: "completed",
    items: [{ type: "fact", itemId: "tool", eventId: "tool", runId: "run-1", actionId: "action-1", position: position(1),
      eventType: "tool_started", title: "Tool started", tool: { toolId: "bash", status: "completed", inputSummary: command, summary: "Workspace checked" } }],
  })[0]!;
  const row = (expanded: boolean) => renderToStaticMarkup(<ActivityGroupRow itemId="activity:tool" runId="run-1"
    group={group} expanded={expanded} onToggle={() => {}} onOpenTrajectory={undefined} />);
  const collapsed = row(false);
  assert.match(collapsed, /Run shell commands/);
  assert.match(collapsed, /1 succeeded/);
  assert.doesNotMatch(collapsed, /git status|timeline-activity-member-command|Workspace checked/);
  const expanded = row(true);
  assert.match(expanded, /timeline-activity-member-command[^>]*>git status --short; echo &quot;branch&quot;; git diff --stat; git status --porcelain/);
  assert.match(expanded, /Workspace checked/);
});

test("saved tool activity shows its filtered lifecycle only in the expanded details", () => {
  const group = projectActivityGroups({
    goalId: "goal-1", runId: "run-1", liveEvents: [], current: true, runStatus: "running",
    items: [{
      type: "fact", itemId: "fact:tool-1", eventId: "tool-1", runId: "run-1", actionId: "action-1",
      position: position(2), eventType: "tool_started", title: "Tool started",
      tool: {
        toolId: "bash", status: "completed", actionStatus: "approved", inputSummary: "git status", summary: "Workspace clean",
        lifecycle: [
          { kind: "approval", title: "Permission requested", detail: "Execution is paused until permission is granted." },
          { kind: "approval", title: "Permission granted" },
          { kind: "execution", title: "Tool started" },
          { kind: "result", title: "Result saved" },
        ],
      },
    }],
  })[0]!;
  const entry: SessionTimelineEntry = { kind: "activity", itemId: `activity:${group.id}`, runId: "run-1", group, position: position(2) };
  const row = (expanded: boolean) => renderToStaticMarkup(<ActivityGroupRow itemId={entry.itemId} runId={entry.runId}
    group={group} expanded={expanded} onToggle={() => {}} onOpenTrajectory={undefined} />);
  const collapsed = row(false);
  assert.doesNotMatch(collapsed, /Permission requested|Permission granted|Result saved/);
  const expanded = row(true);
  assert.match(expanded, /timeline-activity-details-heading[^>]*>Execution details/);
  assert.match(expanded, /aria-label="Execution details"/);
  assert.match(expanded, /Permission requested/);
  assert.match(expanded, /Permission granted/);
  assert.match(expanded, /Result saved/);
  assert.ok(expanded.indexOf("Permission requested") < expanded.indexOf("Result saved"));
});

test("a waiting permission activity remains visible when execution facts are filtered", () => {
  const group = projectActivityGroups({
    goalId: "goal-1", runId: "run-1", liveEvents: [], current: true, runStatus: "waiting",
    items: [{
      type: "fact", itemId: "fact:waiting-1", eventId: "waiting-1", runId: "run-1", actionId: "action-1",
      position: position(2), eventType: "action_staged", title: "Waiting for permission",
      tool: {
        toolId: "bash", status: "recorded", actionStatus: "awaiting_approval", inputSummary: "git status",
        lifecycle: [{ kind: "approval", title: "Permission requested", detail: "Execution is paused until permission is granted." }],
      },
    }],
  })[0]!;
  const html = render([{ kind: "activity", itemId: `activity:${group.id}`, runId: "run-1", group, position: position(2) }],
    { showExecutionFacts: false, running: true });
  assert.match(html, /timeline-activity waiting/);
  assert.match(html, /Awaiting approval/);
  assert.match(html, /Permission requested/);
  assert.match(html, /Execution is paused until permission is granted\./);
});

test("messages split consecutive execution traces without changing source order", () => {
  const first = activity("completed");
  const second = { ...activity("failed"), itemId: "second-activity" };
  const html = render([first,
    { kind: "message", itemId: "update", presentationKey: "update", runId: "run-1", role: "assistant", purpose: "process", content: "Checking the remaining files", position: position(3) },
    second]);
  assert.equal((html.match(/data-slot="trace"/g) ?? []).length, 2);
  assert.match(html, /<\/div><article class="message assistant"/);
  assert.ok(html.indexOf("Checking the remaining files") > html.indexOf(`data-item-id="${first.itemId}"`));
  assert.ok(html.indexOf("Checking the remaining files") < html.indexOf('data-item-id="second-activity"'));
});

test("server contexts recover a historical stage without its declaration and expose incomplete details", () => {
  const accepted = { ...stage("run_stage_accepted", 3), title: "Stage accepted", runId: "old-run" } as SessionTimelineEntry;
  const context = { runId: "old-run", stageId: "stage-1", revision: 1, target: "Verify historical evidence",
    status: "accepted" as const, firstSequence: 1, lastSequence: 3, completeWithinPage: false };
  const html = render([accepted], { stages: [context] });
  assert.match(html, /Verify historical evidence/);
  assert.match(html, /timeline-stage completed/);
  assert.match(html, /Earlier steps not loaded/);
  assert.doesNotMatch(html, /Stage accepted/);
  const complete = render([accepted], { stages: [{ ...context, completeWithinPage: true }] });
  assert.doesNotMatch(complete, /Earlier steps not loaded/);
  const otherRun = render([accepted], { stages: [{ ...context, runId: "different-run" }] });
  assert.doesNotMatch(otherRun, /Verify historical evidence/);
  assert.match(otherRun, /Stage accepted/);
});

test("an incomplete Action keeps the loading note visible while collapsed without inline load buttons", () => {
  const entry = activity("completed");
  const context = { runId: "run-1", actionId: "action-1", firstSequence: 1, lastSequence: 3, completeWithinPage: false };
  const html = render([entry], { actionGroups: [context], olderAvailable: true });
  assert.match(html, /Earlier steps not loaded/);
  const groupMarkup = elementMarkupWithClass(html, "timeline-activity");
  assert.doesNotMatch(groupMarkup, /Load earlier activity/);
  assert.doesNotMatch(render([entry], { actionGroups: [{ ...context, runId: "other-run" }] }), /Earlier steps not loaded/);
  assert.doesNotMatch(render([entry], { actionGroups: [{ ...context, completeWithinPage: true }] }), /Earlier steps not loaded/);
});

test("ordinary tool details stay collapsed while running, pending save and completed", () => {
  const entry = activity("completed");
  for (const [status, icon] of [["running", "loader-circle"], ["retrying", "rotate-cw"], ["pending-result", "save"], ["completed", "terminal"]] as const) {
    const group = { ...entry.group, status, members: entry.group.members.map(member => ({ ...member, status })) };
    const html = render([{ ...entry, group }], { showExecutionFacts: false, running: status !== "completed" });
    assert.match(html, /Run tests/);
    assert.match(html, new RegExp(`lucide-${icon}`));
    assert.match(html, /aria-expanded="false"/);
    assert.doesNotMatch(html, /timeline-activity-members/);
  }
});

test("technical records with detail obey the filter while failures and rejection stay visible", () => {
  const fact = (eventType: string, sequence: number): SessionTimelineEntry => ({ kind: "fact", itemId: `fact:${eventType}`,
    runId: "run-1", eventType, title: eventType, detail: `Detail for ${eventType}`, position: position(sequence) });
  const technical = ["action_staged", "action_approved", "action_revised", "tool_started", "tool_attempt_started", "tool_finished", "observation_recorded", "model_request_retry_recorded"];
  const failures = ["action_rejected", "tool_attempt_failed", "context_lookup_failed"];
  const items = [...technical, ...failures].map(fact);
  const hidden = render(items, { showExecutionFacts: false });
  for (const event of technical) assert.doesNotMatch(hidden, new RegExp(`data-item-id="fact:${event}"`));
  for (const event of failures) {
    assert.match(hidden, new RegExp(`data-item-id="fact:${event}"`));
    assert.match(hidden, new RegExp(`Detail for ${event}`));
  }
  const visible = render(items, { showExecutionFacts: true });
  for (const event of technical) assert.match(visible, new RegExp(`data-item-id="fact:${event}"`));
});

test("successful permission lifecycle stays inside its collapsed tool summary when details are filtered", () => {
  const entry = activity("completed");
  const group = { ...entry.group, members: entry.group.members.map(member => ({ ...member,
    lifecycle: [{ kind: "approval" as const, title: "Permission granted" }, { kind: "result" as const, title: "Result saved" }] })) };
  const html = render([{ ...entry, group }], { showExecutionFacts: false });
  assert.match(html, /Run tests/);
  assert.doesNotMatch(html, /Permission granted|Result saved/);
});

test("Run 展开状态未记录时默认展开", () => {
  assert.equal(isRunExpanded(new Map(), "run-2"), true);
  assert.equal(isRunExpanded(new Map([["run-2", false]]), "run-2"), false);
  assert.equal(isRunExpanded(new Map([["run-2", true]]), "run-3"), true);
});

test("loading earlier history is announced and the action is disabled", () => {
  const html = render([
    { kind: "message", itemId: "message:run-1", presentationKey: "message:run-1", runId: "run-1", role: "assistant", content: "Current answer", position: position(1) },
  ], { olderAvailable: true, loadingEarlier: true });
  assert.match(html, /Loading earlier activity…/);
  assert.match(html, /aria-disabled="true"[^>]*>Load earlier activity/);
});

test("非当前 Run 默认展示其执行细节", () => {
  const html = render([
    { kind: "run", itemId: "run:run-2", runId: "run-2", status: "completed",
      position: { runId: "run-2", runOrder: 1, sequence: 0, itemKind: "fact", order: 0 } },
    { kind: "fact", itemId: "fact:run-2:tool", runId: "run-2", eventType: "tool_started",
      title: "Historical tool started", position: { runId: "run-2", runOrder: 1, sequence: 1, itemKind: "fact", order: 0 } },
  ]);
  assert.match(html, /Historical tool started/);
  assert.match(html, /aria-expanded="true"/);
});

test("Stage revised 在隐藏执行事实且无可见子项时不渲染空折叠按钮", () => {
  const context = {
    runId: "run-1",
    stageId: "stage-1",
    revision: 1,
    status: "rejected" as const,
    target: "Verify the implementation",
    firstSequence: 1,
    completeWithinPage: true,
  };
  const hiddenRetry: SessionTimelineEntry = {
    kind: "fact",
    itemId: "fact:retry",
    runId: "run-1",
    eventType: "model_request_retry_recorded",
    title: "Model request failed",
    stageId: "stage-1",
    position: position(2),
  };

  const hiddenOnlyHtml = render([stage("run_stage_declared", 1), hiddenRetry], {
    showExecutionFacts: false,
    stages: [context],
  });
  assert.match(hiddenOnlyHtml, /Verify the implementation/);
  assert.match(hiddenOnlyHtml, /Stage revised/);
  assert.doesNotMatch(hiddenOnlyHtml, /timeline-stage-heading/);
  assert.doesNotMatch(hiddenOnlyHtml, /aria-expanded/);
  assert.doesNotMatch(hiddenOnlyHtml, /timeline-stage-activities/);

  const rejectedFactOnlyHtml = render([stage("run_stage_declared", 1), stage("run_stage_rejected", 2)], {
    showExecutionFacts: false,
    stages: [context],
  });
  assert.match(rejectedFactOnlyHtml, /Stage revised/);
  assert.doesNotMatch(rejectedFactOnlyHtml, /timeline-stage-heading/);
  assert.doesNotMatch(rejectedFactOnlyHtml, /aria-expanded/);
  assert.doesNotMatch(rejectedFactOnlyHtml, /timeline-stage-activities/);

  const collapsibleWithFactsHtml = render([stage("run_stage_declared", 1), hiddenRetry], {
    showExecutionFacts: true,
    stages: [context],
  });
  assert.match(collapsibleWithFactsHtml, /<button(?=[^>]*timeline-stage-heading)(?=[^>]*aria-expanded="false")/);

  const expandedWithFactsHtml = render([stage("run_stage_declared", 1), hiddenRetry, stage("run_stage_rejected", 3)], {
    showExecutionFacts: true,
    stages: [context],
  });
  assert.match(expandedWithFactsHtml, /<button(?=[^>]*timeline-stage-heading)(?=[^>]*aria-expanded="true")/);
  assert.match(expandedWithFactsHtml, /Model request failed/);
});

test("unconfirmed stopped text is disclosed, and only genuinely active text is open", () => {
  const html = render([], {
    running: true,
    livePreviews: [
      { sourceKey: "m1", runId: "run-1", content: "First note\nSecond line only when opened", truncated: false, active: false, order: 1, channel: "text" },
      { sourceKey: "m2", runId: "run-1", content: "Current text", truncated: false, active: true, order: 2, channel: "text" },
    ],
  });
  assert.match(html, /aria-expanded="false".*Earlier output.*First note/);
  assert.doesNotMatch(html, /Second line only when opened/);
  assert.match(html, /data-output-state="generating" aria-label="Generating"/);
  assert.match(html, /class="cursor" aria-hidden="true"/);
  assert.doesNotMatch(html, />Draft<|>Streaming<|>Generating<|aria-label="Assistant reply"/);
});

test("terminal text never gains a final answer label until its same-source committed answer is visible", () => {
  const source = { sourceKey: "m1", runId: "run-1", content: "Some final words", truncated: false, order: 1, active: true } as const;
  const saved: SessionTimelineEntry = {
    kind: "message", itemId: "message:saved", presentationKey: "text:run-1:m1", runId: "run-1",
    role: "assistant", purpose: "answer", sourceKey: source.sourceKey,
    content: "Some final words are here.", position: position(1),
  };
  const pending = render([], { livePreviews: [source] });
  assert.match(pending, /Earlier output/);
  assert.doesNotMatch(pending, /Assistant reply|class="cursor"|data-purpose="answer"/);
  const confirmed = render([saved], { livePreviews: [source] });
  assert.match(confirmed, /aria-label="Assistant reply"/);
  assert.match(confirmed, /Some final words are here\./);
  assert.equal(confirmed.split("Some final words").length - 1, 1);
  assert.doesNotMatch(confirmed, /Earlier output|class="cursor"|data-item-id="live:/);
});

test("an expanded failed run shows its terminal cause once", () => {
  const detail = { code: "MODEL_REQUEST_FAILED", message: "The model provider rejected the request (HTTP 400)." };
  const items: SessionTimelineEntry[] = [
    { kind: "run", itemId: "run:run-1", runId: "run-1", status: "failed", position: position(0), detail },
    { kind: "terminal", itemId: "terminal:run-1:failed", runId: "run-1", status: "failed", position: position(3), detail },
  ];
  const html = renderToStaticMarkup(<SessionTimeline projection={{ items, stages: [], actionGroups: [] }}
    currentRunId="run-1" runStatus="failed" olderAvailable={false} showExecutionFacts={false}
    streamConnected brandMark="/logo.svg" />);
  assert.equal(html.split(detail.message).length - 1, 1);
  assert.equal(html.split(detail.code).length - 1, 1);
  assert.match(html, /Run failed/);
});

test("stage tool execution rows stay expandable and show input summary for non-bash tools when expanded", () => {
  const group = projectActivityGroups({
    goalId: "goal-1",
    runId: "run-1",
    liveEvents: [],
    current: true,
    runStatus: "completed",
    items: [
      {
        type: "fact",
        itemId: "fact:read-1",
        eventId: "read-1",
        runId: "run-1",
        stageId: "stage-1",
        actionId: "action-read-1",
        position: position(2),
        eventType: "tool_started",
        title: "Tool started",
        tool: {
          toolId: "read_file",
          status: "completed",
          inputSummary: "apps/goal-board/src/components/SessionTimeline.tsx:1-80",
          summary: "Read 80 lines",
          lifecycle: [{ kind: "execution", title: "Tool started" }, { kind: "result", title: "Result saved" }],
        },
      },
    ],
  })[0]!;
  const collapsedRow = renderToStaticMarkup(
    <ActivityGroupRow
      itemId="activity:read-1"
      runId="run-1"
      group={group}
      expanded={false}
      onToggle={() => {}}
      stageMembers="all"
      expandedMembers={new Map()}
      onToggleMember={() => {}}
      onOpenTrajectory={undefined}
    />,
  );
  assert.match(collapsedRow, /<button(?=[^>]*timeline-activity-member-heading)(?=[^>]*aria-expanded="false")/);
  const memberKey = `member:${group.members[0]!.id}`;
  const expandedRow = renderToStaticMarkup(
    <ActivityGroupRow
      itemId="activity:read-1"
      runId="run-1"
      group={group}
      expanded={false}
      onToggle={() => {}}
      stageMembers="all"
      expandedMembers={new Map([[memberKey, true]])}
      onToggleMember={() => {}}
      onOpenTrajectory={undefined}
    />,
  );
  assert.match(expandedRow, /<button(?=[^>]*timeline-activity-member-heading)(?=[^>]*aria-expanded="true")/);
  assert.match(expandedRow, /timeline-activity-member-command[^>]*>apps\/goal-board\/src\/components\/SessionTimeline\.tsx:1-80/);
  assert.match(expandedRow, /Read 80 lines/);
  assert.match(expandedRow, /Result saved/);
});

test("an exhausted model request offers manual retry only for the retryable failed current run", () => {
  const failedModelRun: SessionTimelineEntry[] = [
    { kind: "run", itemId: "run:run-1", runId: "run-1", status: "failed", position: position(0),
      detail: { code: "MODEL_REQUEST_FAILED", message: "Model request failed after 6 attempts: the connection to the provider timed out" } },
  ];
  const timeline = (items: readonly SessionTimelineEntry[], retryingRunId?: string) => renderToStaticMarkup(
    <SessionTimeline projection={{ items, stages: [], actionGroups: [] }}
      currentRunId="run-1" runStatus="failed" olderAvailable={false} showExecutionFacts={false}
      streamConnected brandMark="/logo.svg" onRetryRun={() => {}} retryingRunId={retryingRunId ?? null} />);

  const retryable = timeline(failedModelRun);
  assert.match(retryable, /Model request failed after 6 attempts: the connection to the provider timed out/);
  assert.match(retryable, /Retry run/);
  const pending = timeline(failedModelRun, "run-1").match(/<button[^>]+timeline-run-retry[^>]*>Retrying<\/button>/)?.[0] ?? "";
  assert.match(pending, /aria-disabled="true"/);
  assert.doesNotMatch(pending, /\sdisabled=""/);

  const withTerminal = timeline([...failedModelRun, { kind: "terminal", itemId: "terminal:run-1:failed",
    runId: "run-1", status: "failed", position: position(5),
    detail: { code: "MODEL_REQUEST_FAILED", message: "The request failed." } }]);
  assert.equal(withTerminal.split(">Retry run<").length - 1, 1);
  assert.match(withTerminal, /class="timeline-terminal-detail"[^>]*>[\s\S]*?The request failed\.<\/p>\s*<button[^>]+timeline-run-retry/);

  const otherFailure: SessionTimelineEntry[] = [
    { kind: "run", itemId: "run:run-1", runId: "run-1", status: "failed", position: position(0),
      detail: { code: "INVALID_AGENT_DECISION", message: "Invalid response" } },
  ];
  assert.doesNotMatch(timeline(otherFailure), /Retry run/);

  const runningModelRun: SessionTimelineEntry[] = [
    { kind: "run", itemId: "run:run-1", runId: "run-1", status: "running", position: position(0) },
  ];
  assert.doesNotMatch(timeline(runningModelRun), /Retry run/);
});

test("failed history pages leave the loaded records and announce a retry only while more history exists", () => {
  const items: SessionTimelineEntry[] = [
    { kind: "message", itemId: "message:run-1", presentationKey: "answer", runId: "run-1",
      role: "assistant", purpose: "answer", content: "Current answer", position: position(1) },
  ];
  const failure = render(items, { olderAvailable: true, earlierActivityFailed: true });
  assert.match(failure, /role="status">Could not load earlier activity/);
  assert.match(failure, />Retry earlier activity</);
  assert.match(failure, /Current answer/);
  assert.doesNotMatch(render(items, { earlierActivityFailed: true }), /Retry earlier activity|Could not load earlier activity/);
});
