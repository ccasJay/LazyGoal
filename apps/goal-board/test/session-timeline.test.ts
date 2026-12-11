import assert from "node:assert/strict";
import { test } from "node:test";
import {
  allocateImmutableEvent,
  createGoal, DEFAULT_GOAL_MODEL_SELECTION,
  type Goal,
  type TrajectoryEvent,
  type TrajectoryEventDraft,
} from "../../../packages/runtime/src/index";
import { testAssistantMessage, testUserMessage } from "../../../packages/runtime/test/current-fixtures";
import { readBrowserGoalActivity, readBrowserGoalSessionState } from "../../../packages/browser/src/index";
import type { BrowserActivityPage, BrowserGoalSessionState } from "../../../packages/web-contracts/src/index";
import { attachLiveTextToMessages, livePreviewEntries, projectSessionTimeline, type SessionTimelineEntry } from "../src/session-timeline";
import { applySessionOutputEvent, EMPTY_SESSION_OUTPUT_DISPLAY } from "../src/session-output-consumer";
import { collectActivityProjections } from "../src/collect-activity-projections";

test("history lookups fold by lookupId while not found and failure remain distinct", async () => {
  const initial = createGoal({
    modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    id: "lookup-timeline-goal", intent: "Find prior evidence", promptBundleVersion: 1,
    memoryProtocol: { kind: "structured", version: 1 },
    modelContextProtocol: { kind: "trajectory-layered", version: 1 },
    contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    profile: { id: "profile", systemPrompt: "private", instructions: [], toolIds: [] },
    runId: "run-1",
  });
  const goal: Goal = { ...initial, state: { ...initial.state, run: { ...initial.state.run, committedThroughSequence: 4 } } };
  const event = (sequence: number, payload: TrajectoryEventDraft["payload"]) => allocateImmutableEvent({
    goalId: goal.id, runId: "run-1", phase: "executing", eventType: payload.type, payload,
  } as TrajectoryEventDraft, sequence);
  const committed: readonly TrajectoryEvent[] = [
    event(1, { type: "context_lookup_requested", lookupId: "missing", request: { kind: "context_lookup", need: "historical_execution", question: "PRIVATE_QUERY" } }),
    event(2, { type: "context_lookup_requested", lookupId: "broken", request: { kind: "context_lookup", operation: "directory_search", query: "PRIVATE_DIRECTORY" } }),
    event(3, { type: "context_lookup_not_found", lookupId: "missing", result: { status: "not_found", lookupId: "missing" } }),
    event(4, { type: "context_lookup_failed", lookupId: "broken", code: "CONTEXT_LOOKUP_FAILED", message: "PRIVATE_ERROR" }),
  ];
  const store = { restore: async () => goal };
  const [activity, state] = await Promise.all([
    readBrowserGoalActivity(goal.id, {}, store, async () => ({ committed, uncommittedTail: [] })),
    readBrowserGoalSessionState(goal.id, store),
  ]);
  assert.equal(activity.ok, true);
  assert.ok(state);
  if (!activity.ok || state === undefined) return;
  assert.equal(JSON.stringify(activity.page).includes("PRIVATE_"), false);
  const projection = projectSessionTimeline(activity.page, state, collectActivityProjections(activity.page, goal.id, []));
  const lookups = projection.items.filter((item) => item.kind === "lookup");
  assert.deepEqual(lookups.map((item) => [item.itemId, item.status, item.position.sequence]), [
    ["lookup:run-1:missing", "not_found", 1], ["lookup:run-1:broken", "failed", 2],
  ]);
  assert.equal(lookups[0]?.kind === "lookup" ? lookups[0].request : undefined, "History search, Historical execution");
  assert.equal(lookups[1]?.kind === "lookup" ? lookups[1].errorCode : undefined, "CONTEXT_LOOKUP_FAILED");
  assert.equal(projection.items.some((item) => item.kind === "fact" && item.eventType.startsWith("context_lookup_")), false);
  const reordered = projectSessionTimeline({ ...activity.page, items: [...activity.page.items].reverse() }, state, new Map());
  assert.deepEqual(reordered.items.filter((item) => item.kind === "lookup").map((item) => [item.itemId, item.status, item.position.sequence]),
    lookups.map((item) => [item.itemId, item.status, item.position.sequence]));
  const resultOnly = projectSessionTimeline({ ...activity.page, items: activity.page.items.filter((item) =>
    item.type === "fact" && item.eventType === "context_lookup_not_found") }, state, new Map());
  const partial = resultOnly.items.find((item) => item.kind === "lookup");
  assert.equal(partial?.itemId, "lookup:run-1:missing");
  assert.equal(partial?.kind === "lookup" ? partial.status : undefined, "not_found");
  assert.equal(partial?.kind === "lookup" ? partial.request : undefined, undefined);
});

test("saved multi-Run activity keeps stable source order across duplicate sync and refresh", async () => {
  const initial = createGoal({
    modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    id: "timeline-goal",
    intent: "Review the issue",
    promptBundleVersion: 1,
    memoryProtocol: { kind: "structured", version: 1 },
    modelContextProtocol: { kind: "trajectory-layered", version: 1 },
    contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    profile: { id: "profile", systemPrompt: "private", instructions: [], toolIds: [] },
    runId: "run-plan",
  });
  const messages = [
    testUserMessage("Review the issue", { runId: "run-normal", messageId: "user-start", position: { afterSequence: 0, order: 0 } }),
    testAssistantMessage("same text", { runId: "run-normal", messageId: "process-first", purpose: "process", position: { afterSequence: 1, order: 0 } }),
    testUserMessage("Keep the review focused", { runId: "run-normal", messageId: "steer-applied", position: { afterSequence: 4, order: 0 } }),
    testAssistantMessage("Updated analysis", { runId: "run-normal", messageId: "process-second", purpose: "process", position: { afterSequence: 5, order: 0 } }),
    testAssistantMessage("same text", { runId: "run-normal", messageId: "final-answer", purpose: "answer", position: { afterSequence: 8, order: 0 } }),
    testAssistantMessage("Stage accepted; continuing", { runId: "run-plan", messageId: "stage-process", purpose: "process", position: { afterSequence: 2, order: 0 } }),
  ];
  const goal: Goal = {
    ...initial,
    state: {
      ...initial.state,
      messages,
      completedRuns: [{ runId: "run-normal", status: "completed", stepCount: 1, committedThroughSequence: 8, messageRange: { start: 0, end: 5 } }],
      run: { ...initial.state.run, status: "running", committedThroughSequence: 3 },
    },
  };
  const event = (runId: string, sequence: number, payload: TrajectoryEventDraft["payload"]): TrajectoryEvent =>
    allocateImmutableEvent({
      goalId: goal.id,
      runId,
      phase: "executing",
      eventType: payload.type,
      payload,
    } as TrajectoryEventDraft, sequence, `event-${runId}-${sequence}`);
  const events = new Map<string, readonly TrajectoryEvent[]>([
    ["run-normal", [
      event("run-normal", 1, { type: "run_started" }),
      event("run-normal", 2, { type: "tool_started", actionId: "action-1", toolId: "read_file", input: { path: "src/app.ts" } }),
      event("run-normal", 4, { type: "steer_input_applied", messageId: "steer-applied", messageIndex: 2 }),
      event("run-normal", 8, { type: "run_completed", summary: "Review completed" }),
    ]],
    ["run-plan", [
      event("run-plan", 1, { type: "run_stage_declared", stageId: "stage-1", revision: 1, target: "Summarize verified findings", acceptanceCriteria: ["Use committed evidence"] }),
      event("run-plan", 2, { type: "run_stage_accepted", stageId: "stage-1", revision: 1 }),
    ]],
  ]);
  const store = { restore: async (goalId: string) => goalId === goal.id ? goal : undefined };
  const readTrajectory = async ({ runId }: { readonly runId: string }) => ({
    committed: events.get(runId) ?? [],
    uncommittedTail: [],
  });
  const [activity, state] = await Promise.all([
    readBrowserGoalActivity(goal.id, {}, store, readTrajectory),
    readBrowserGoalSessionState(goal.id, store),
  ]);
  assert.equal(activity.ok, true);
  assert.ok(state);
  if (!activity.ok || state === undefined) return;

  const resultPage = await readBrowserGoalActivity(goal.id, { limit: 2 }, store, readTrajectory);
  assert.ok(resultPage.ok);
  if (!resultPage.ok) return;
  assert.equal(resultPage.page.items.some(item => item.type === "fact" && item.eventType === "run_stage_declared"), false);
  assert.deepEqual(resultPage.page.stages, [{ runId: "run-plan", stageId: "stage-1", revision: 1,
    target: "Summarize verified findings", status: "accepted", firstSequence: 1, lastSequence: 2, completeWithinPage: false }]);
  const partialProjection = projectSessionTimeline(resultPage.page, state, new Map());
  assert.deepEqual(partialProjection.stages, resultPage.page.stages);
  assert.deepEqual(partialProjection.actionGroups, resultPage.page.actionGroups);

  const activityGroups = collectActivityProjections(activity.page, goal.id, []);
  const projection = projectSessionTimeline(activity.page, state, activityGroups);
  const saved = projection.items;
  assert.deepEqual(
    livePreviewEntries(
      [{ sourceKey: "run-normal:segment:1", runId: state.currentRunId, content: "temporary answer", truncated: false, order: 1, active: true }],
      state.currentRunId,
      state.runStatus,
    ).map((item) => [item.itemId, item.liveOrder]),
    [["live:run-normal:segment:1", 1]],
  );
  // 临时正文不进入历史投影：同一页面的投影结果不含任何 live-preview 条目。
  assert.equal(projection.items.some((item) => item.kind === "live-preview"), false);
  assert.deepEqual(saved.map((item) => item.itemId), [
    "run:run-normal",
    "message:user-start",
    "event:event-run-normal-1",
    "message:process-first",
    "activity:action:run-normal:action-1",
    "event:event-run-normal-4",
    "message:steer-applied",
    "message:process-second",
    "event:event-run-normal-8",
    'message:final-answer',
    'run:run-plan',
    "event:event-run-plan-1",
    "event:event-run-plan-2",
    "message:stage-process",
  ]);
  const sameTextMessages = saved.filter((item) => item.kind === "message" && item.content === "same text");
  assert.deepEqual(sameTextMessages.map((item) => [item.itemId, item.purpose]), [
    ["message:process-first", "process"],
    ["message:final-answer", "answer"],
  ]);
  assert.equal(saved.some((item) => item.kind === "fact" && item.runId === "run-normal" && item.eventType.startsWith("run_stage_")), false);
  assert.equal(saved.some((item) => item.kind === "terminal" && item.runId === "run-plan"), false);
  assert.equal(saved.some((item) => item.kind === "terminal" && item.runId === "run-normal"), false);
  const stage = saved.find((item) => item.kind === "fact" && item.eventType === "run_stage_declared");
  assert.equal(stage?.kind === "fact" ? stage.stageTarget : undefined, "Summarize verified findings");
  const multiBlock = livePreviewEntries([
    { sourceKey: "run-normal:segment:1", runId: state.currentRunId, content: "first block", truncated: false, order: 2, active: false },
    { sourceKey: "run-normal:segment:2", runId: state.currentRunId, content: "second block", truncated: false, order: 6, active: true },
  ], state.currentRunId, state.runStatus);
  assert.deepEqual(
    multiBlock.map((item) => [item.itemId, item.liveOrder]),
    [["live:run-normal:segment:1", 2], ["live:run-normal:segment:2", 6]],
  );
  assert.deepEqual(
    livePreviewEntries([
      { sourceKey: "other:segment:1", runId: "another-run", content: "other", truncated: false, order: 1, active: false },
      { sourceKey: "run-normal:segment:3", runId: state.currentRunId, content: "", truncated: false, order: 3, active: false },
    ], state.currentRunId, state.runStatus),
    [],
  );

  const duplicateAndReorderedPage: BrowserActivityPage = {
    ...activity.page,
    items: [...activity.page.items].reverse().concat(activity.page.items[0]!),
  };
  const refreshed = projectSessionTimeline(duplicateAndReorderedPage, state, activityGroups);
  assert.deepEqual(refreshed.items.map((item) => item.itemId), projection.items.map((item) => item.itemId));
});

test("only same-Run real source identities attach a live row to the saved position", () => {
  const committed: SessionTimelineEntry = {
    kind: "message", itemId: "message:checkpoint", presentationKey: "text:run-1:shared", runId: "run-1",
    role: "assistant", purpose: "process", sourceKey: "shared", content: "Same text",
    position: { runId: "run-1", runOrder: 0, sequence: 2, itemKind: "message", order: 0 },
  };
  const make = (runId: string, sourceKey: string) => ({
    sourceKey, runId, content: "Same text", truncated: false, order: 4, active: true,
  });
  const live = [
    ...livePreviewEntries([make("run-1", "shared"), make("run-1", "different")], "run-1", "running"),
    ...livePreviewEntries([make("run-2", "shared")], "run-2", "running"),
  ];
  const result = attachLiveTextToMessages([committed], live);
  assert.equal(result.byMessageId.get(committed.itemId)?.runId, "run-1");
  assert.deepEqual(result.tail.map((entry) => [entry.runId, entry.itemId]),
    [["run-1", "live:different"], ["run-2", "live:shared"]]);
});

test("a committed answer push upgrades a stale same-ID Activity checkpoint at its original position", () => {
  const position = { runId: "run-1", runOrder: 0, sequence: 3, itemKind: "message" as const, order: 0 };
  const saved = {
    type: "message" as const, itemId: "message:reply", messageId: "reply", role: "assistant" as const,
    purpose: "process" as const, sourceKey: "source", runId: "run-1", position,
    content: "Prefix", contentLength: 6, truncated: false, stageId: "verified-stage",
  };
  const page: BrowserActivityPage = {
    goalId: "goal-1", limit: 10, items: [saved], window: [], actionGroups: [], stages: [], gaps: [],
    runs: [{ runId: "run-1", runOrder: 0, current: true, committedThroughSequence: 3, status: "running" }],
    range: { olderAvailable: false, newerAvailable: false },
  };
  const pushed = applySessionOutputEvent(EMPTY_SESSION_OUTPUT_DISPLAY, {
    type: "message_committed", goalId: "goal-1", runId: "run-1",
    message: { messageId: "reply", runId: "run-1", role: "assistant", sourceKey: "source", purpose: "answer",
      content: "Prefix plus final", contentLength: 17, truncated: false, position: { afterSequence: 3, order: 0 }, commitRevision: 8 },
  })!;
  const state = { currentRunId: "run-1", runStatus: "running" } as BrowserGoalSessionState;
  const messages = projectSessionTimeline(page, state, new Map(), pushed).items.filter((entry) => entry.kind === "message");
  assert.equal(messages.length, 1);
  assert.equal(messages[0]?.purpose, "answer");
  assert.equal(messages[0]?.content, "Prefix plus final");
  assert.equal(messages[0]?.presentationKey, "text:run-1:source");
  assert.deepEqual(messages[0]?.position, position);
  assert.equal(messages[0]?.stageId, undefined, "the saved answer is not hidden inside the prior process stage");
});

test("completed Runs keep only their own public text as inactive until saved messages take over", () => {
  const previews = [
    { sourceKey: "model_text:call-1:0", runId: "run-1", content: "received text", truncated: false, order: 1, active: true },
    { sourceKey: "model_reasoning:call-1:0", runId: "run-1", content: "reasoning", truncated: false, order: 2, active: false, channel: "reasoning" as const },
    { sourceKey: "model_text:call-2:0", runId: "run-2", content: "another Run", truncated: false, order: 3, active: false },
  ];
  const completed = livePreviewEntries(previews, "run-1", "completed").filter((entry) => entry.kind === "live-preview");
  assert.deepEqual(completed.map((entry) => [entry.content, entry.active]), [["received text", false]]);
  assert.deepEqual(livePreviewEntries(previews, "run-1", "completed", false), []);
  assert.deepEqual(livePreviewEntries(previews, "run-1", "failed"), [], "failed Runs do not defer final-state alignment");
});

test("显式 Think 在时间线中保留获准摘要与详情定位入口", async () => {
  const initial = createGoal({
    modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    id: "timeline-think-goal",
    intent: "Review the issue",
    promptBundleVersion: 1,
    memoryProtocol: { kind: "structured", version: 1 },
    modelContextProtocol: { kind: "trajectory-layered", version: 1 },
    contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    profile: { id: "profile", systemPrompt: "private", instructions: [], toolIds: [] },
    runId: "run-1",
  });
  const goal: Goal = {
    ...initial,
    state: { ...initial.state, run: { ...initial.state.run, committedThroughSequence: 3 } },
  };
  const thinkMetadata = { goalId: goal.id, runId: "run-1", phase: "executing" as const, executionUnitId: "unit-think", stepIndex: 1 };
  const thinkPayload = { requestId: "think-1", stepOrdinal: 1, goal: "Compare the committed evidence" };
  const committed: readonly TrajectoryEvent[] = [
    allocateImmutableEvent({ ...thinkMetadata, eventType: "think_requested", payload: { type: "think_requested", ...thinkPayload } }, 1),
    allocateImmutableEvent({ ...thinkMetadata, eventType: "think_completed", payload: { type: "think_completed", ...thinkPayload, output: "The committed analysis" } }, 2),
    allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", eventType: "run_completed", payload: { type: "run_completed", summary: "Done" } }, 3),
  ];
  const store = { restore: async (goalId: string) => (goalId === goal.id ? goal : undefined) };
  const readTrajectory = async () => ({ committed, uncommittedTail: [] });

  const [activity, state] = await Promise.all([
    readBrowserGoalActivity(goal.id, {}, store, readTrajectory),
    readBrowserGoalSessionState(goal.id, store),
  ]);
  assert.equal(activity.ok, true);
  assert.ok(state);
  if (!activity.ok || state === undefined) return;

  const thinkItem = activity.page.items.find((item) => item.type === "think");
  assert.equal(thinkItem?.type, "think");
  if (thinkItem?.type !== "think") return;
  assert.equal(thinkItem.executionUnitId, "unit-think");
  assert.equal(thinkItem.think.goal, "Compare the committed evidence");
  assert.equal(thinkItem.think.output, "The committed analysis");

  const activityGroups = collectActivityProjections(activity.page, goal.id, []);
  const projection = projectSessionTimeline(activity.page, state, activityGroups);
  const thinkEntry = projection.items.find((item) => item.kind === "activity" && item.group.category === "think");
  assert.ok(thinkEntry);
  if (thinkEntry?.kind !== "activity") return;
  assert.equal(thinkEntry.group.members[0]?.executionUnitId, "unit-think");
  assert.equal(thinkEntry.group.members[0]?.think?.output, "The committed analysis");
  assert.equal(JSON.stringify(projection).includes("PRIVATE_"), false);
});


test("one tool action folds permission, retry and result facts into a single timeline activity", async () => {
  const initial = createGoal({
    modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    id: "timeline-action-goal",
    intent: "Inspect the workspace",
    promptBundleVersion: 1,
    memoryProtocol: { kind: "structured", version: 1 },
    modelContextProtocol: { kind: "trajectory-layered", version: 1 },
    contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    profile: { id: "profile", systemPrompt: "private", instructions: [], toolIds: [] },
    runId: "run-1",
  });
  const goal: Goal = {
    ...initial,
    state: { ...initial.state, run: { ...initial.state.run, committedThroughSequence: 8 } },
  };
  const action = { actionId: "action-1", toolId: "bash", input: { command: "git status" } };
  const committed: readonly TrajectoryEvent[] = [
    allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", executionUnitId: "unit-1", actionId: action.actionId,
      eventType: "decision_received", payload: { type: "decision_received", decision: { kind: "tool_call", action } } }, 1),
    allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", executionUnitId: "unit-1", actionId: action.actionId,
      eventType: "action_staged", payload: { type: "action_staged", action, approvalStatus: "awaiting_approval" } }, 2),
    allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", actionId: action.actionId,
      eventType: "action_approved", payload: { type: "action_approved", actionId: action.actionId, approvalScope: "action" } }, 3),
    allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", executionUnitId: "unit-2", actionId: action.actionId,
      eventType: "tool_started", payload: { type: "tool_started", actionId: action.actionId, toolId: "bash", input: action.input } }, 4),
    allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", executionUnitId: "unit-2", actionId: action.actionId,
      eventType: "tool_attempt_started", payload: { type: "tool_attempt_started", actionId: action.actionId, attempt: 1 } }, 5),
    allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", executionUnitId: "unit-2", actionId: action.actionId,
      eventType: "tool_attempt_failed", payload: { type: "tool_attempt_failed", actionId: action.actionId, attempt: 1, reason: "temporary failure" } }, 6),
    allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", executionUnitId: "unit-2", actionId: action.actionId,
      eventType: "tool_attempt_started", payload: { type: "tool_attempt_started", actionId: action.actionId, attempt: 2 } }, 7),
    allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", executionUnitId: "unit-2", actionId: action.actionId,
      eventType: "observation_recorded", payload: { type: "observation_recorded", actionId: action.actionId,
        observation: { kind: "success", output: { exitCode: 0, stdout: "clean", stderr: "" }, summary: "Workspace clean" } } }, 8),
  ];
  const store = { restore: async (goalId: string) => (goalId === goal.id ? goal : undefined) };
  const readTrajectory = async () => ({ committed, uncommittedTail: [] });
  const [activity, state] = await Promise.all([
    readBrowserGoalActivity(goal.id, {}, store, readTrajectory),
    readBrowserGoalSessionState(goal.id, store),
  ]);
  assert.equal(activity.ok, true);
  assert.ok(state);
  if (!activity.ok || state === undefined) return;

  const activityGroups = collectActivityProjections(activity.page, goal.id, []);
  const projection = projectSessionTimeline(activity.page, state, activityGroups);
  const activities = projection.items.filter((item) => item.kind === "activity");
  assert.equal(activities.length, 1);
  if (activities[0]?.kind !== "activity") return;
  assert.equal(activities[0].group.status, "completed");
  assert.equal(activities[0].group.members.length, 1);
  assert.equal(activities[0].group.members[0]?.actionId, "action-1");
  assert.equal(activities[0].position?.sequence, 1);
  assert.deepEqual(activities[0].group.members[0]?.lifecycle?.map((entry) => entry.title), [
    "Permission requested",
    "Permission granted",
    "Tool started",
    "Tool attempt 1 started",
    "Tool attempt 1 failed",
    "Tool attempt 2 started",
    "Result saved",
  ]);
  assert.equal(projection.items.some((item) => item.kind === "fact"), false);
});

test("a waiting permission action stays a visible activity with an explicit approval state", async () => {
  const initial = createGoal({
    modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    id: "timeline-waiting-goal",
    intent: "Inspect the workspace",
    promptBundleVersion: 1,
    memoryProtocol: { kind: "structured", version: 1 },
    modelContextProtocol: { kind: "trajectory-layered", version: 1 },
    contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    profile: { id: "profile", systemPrompt: "private", instructions: [], toolIds: [] },
    runId: "run-1",
  });
  const goal: Goal = {
    ...initial,
    state: { ...initial.state, run: { ...initial.state.run, status: "waiting", committedThroughSequence: 2 } },
  };
  const action = { actionId: "action-1", toolId: "bash", input: { command: "git status" } };
  const committed: readonly TrajectoryEvent[] = [
    allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", executionUnitId: "unit-1", actionId: action.actionId,
      eventType: "decision_received", payload: { type: "decision_received", decision: { kind: "tool_call", action } } }, 1),
    allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", executionUnitId: "unit-1", actionId: action.actionId,
      eventType: "action_staged", payload: { type: "action_staged", action, approvalStatus: "awaiting_approval" } }, 2),
  ];
  const store = { restore: async (goalId: string) => (goalId === goal.id ? goal : undefined) };
  const readTrajectory = async () => ({ committed, uncommittedTail: [] });
  const [activity, state] = await Promise.all([
    readBrowserGoalActivity(goal.id, {}, store, readTrajectory),
    readBrowserGoalSessionState(goal.id, store),
  ]);
  assert.equal(activity.ok, true);
  assert.ok(state);
  if (!activity.ok || state === undefined) return;

  const activityGroups = collectActivityProjections(activity.page, goal.id, []);
  const projection = projectSessionTimeline(activity.page, state, activityGroups);
  const activities = projection.items.filter((item) => item.kind === "activity");
  assert.equal(activities.length, 1);
  if (activities[0]?.kind !== "activity") return;
  assert.equal(activities[0].group.status, "waiting");
  assert.equal(activities[0].group.members[0]?.status, "waiting");
  assert.deepEqual(activities[0].group.members[0]?.lifecycle?.map((entry) => entry.title), ["Permission requested"]);
  assert.equal(projection.items.some((item) => item.kind === "fact"), false);

  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { SessionTimeline } = await import("../src/components/SessionTimeline");
  const html = renderToStaticMarkup(createElement(SessionTimeline, {
    projection, currentRunId: state.currentRunId, runStatus: state.runStatus,
    olderAvailable: false, showExecutionFacts: false, streamConnected: false,
    brandMark: "/mark.svg",
  }));
  assert.match(html, /Awaiting approval/);
  assert.match(html, /Permission requested/);
  assert.match(html, /Execution is paused until permission is granted\./);
});

test("current failure details reach Activity without leaking into another Run", async () => {
  const initial = createGoal({
    modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    id: "failed-activity", intent: "hi", runId: "failed-run", promptBundleVersion: 1,
    memoryProtocol: { kind: "structured", version: 1 },
    modelContextProtocol: { kind: "trajectory-layered", version: 1 },
    contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    profile: { id: "profile", systemPrompt: "private", instructions: [], toolIds: [] },
  });
  const goal: Goal = { ...initial, state: { ...initial.state, run: {
    ...initial.state.run, status: "failed",
    stopReason: { kind: "execution_error", code: "MODEL_REQUEST_FAILED", message: "Provider rejected this request" },
  } } };
  const store = { restore: async () => goal };
  const state = await readBrowserGoalSessionState(goal.id, store);
  const activity = await readBrowserGoalActivity(goal.id, {}, store, async () => ({ committed: [], uncommittedTail: [] }));
  assert.ok(state);
  assert.equal(activity.ok, true);
  if (!activity.ok) return;
  const projection = projectSessionTimeline(activity.page, state, new Map());
  const terminal = projection.items.find(item => item.kind === "terminal");
  assert.ok(terminal?.kind === "terminal");
  assert.deepEqual(terminal.detail, { code: "MODEL_REQUEST_FAILED", message: "Provider rejected this request" });
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { SessionTimeline } = await import("../src/components/SessionTimeline");
  const html = renderToStaticMarkup(createElement(SessionTimeline, {
    projection, currentRunId: state.currentRunId, runStatus: state.runStatus,
    olderAvailable: false, showExecutionFacts: false, streamConnected: false,
    brandMark: "/mark.svg",
  }));
  assert.match(html, /Run failed/);
  assert.match(html, /MODEL_REQUEST_FAILED/);
  assert.match(html, /Provider rejected this request/);
  const stale = projectSessionTimeline(activity.page, { ...state, currentRunId: "another-run" }, new Map());
  assert.equal(stale.items.find(item => item.kind === "terminal")?.detail, undefined);
});

test("被中断的当前 Run 显示 Interrupted，与恢复入口共用同一状态来源", async () => {
  const initial = createGoal({
    id: "interrupted-run", intent: "Keep working", runId: "run-interrupted", promptBundleVersion: 1,
    memoryProtocol: { kind: "structured", version: 1 },
    modelContextProtocol: { kind: "trajectory-layered", version: 1 },
    contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    profile: { id: "profile", systemPrompt: "private", instructions: [], toolIds: [] },
  });
  const goal: Goal = { ...initial, state: { ...initial.state, run: { ...initial.state.run, status: "running" } } };
  const store = { restore: async () => goal };
  const state = await readBrowserGoalSessionState(goal.id, store);
  const activity = await readBrowserGoalActivity(goal.id, {}, store, async () => ({ committed: [], uncommittedTail: [] }));
  assert.ok(state);
  assert.equal(activity.ok, true);
  if (!activity.ok) return;
  const projection = projectSessionTimeline(activity.page, state, new Map());
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { SessionTimeline } = await import("../src/components/SessionTimeline");

  const interrupted = renderToStaticMarkup(createElement(SessionTimeline, {
    projection, currentRunId: state.currentRunId, runStatus: state.runStatus,
    olderAvailable: false, showExecutionFacts: false, streamConnected: false,
    brandMark: "/mark.svg", currentRunInterrupted: true,
  }));
  assert.match(interrupted, /Interrupted/);
  assert.doesNotMatch(interrupted, /Running/);

  const active = renderToStaticMarkup(createElement(SessionTimeline, {
    projection, currentRunId: state.currentRunId, runStatus: state.runStatus,
    olderAvailable: false, showExecutionFacts: false, streamConnected: false,
    brandMark: "/mark.svg",
  }));
  assert.match(active, /Running/);
  assert.doesNotMatch(active, /Interrupted/);
});
