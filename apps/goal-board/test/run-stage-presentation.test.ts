import assert from "node:assert/strict";
import { test } from "node:test";
import { readBrowserGoalActivity, readBrowserGoalSessionState } from "../../../packages/browser/src/index";
import { allocateImmutableEvent, createGoal, DEFAULT_GOAL_MODEL_SELECTION } from "../../../packages/runtime/src/index";
import { collectActivityProjections } from "../src/collect-activity-projections";
import { projectSessionTimeline } from "../src/session-timeline";

async function stageTimeline() {
  const initial = createGoal({
    id: "stage-goal", runId: "run-1", intent: "Verify the change", promptBundleVersion: 1,
    modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    memoryProtocol: { kind: "structured", version: 1 },
    modelContextProtocol: { kind: "trajectory-layered", version: 1 },
    contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    profile: { id: "profile", systemPrompt: "private", instructions: [], toolIds: [] },
  });
  const meta = { goalId: initial.id, runId: initial.state.run.id, phase: "executing" as const };
  const declare = (sequence: number, stageId: string, revision: number, target: string) =>
    allocateImmutableEvent({
      ...meta, eventType: "run_stage_declared",
      payload: { type: "run_stage_declared", stageId, revision, target, acceptanceCriteria: ["Record evidence"] },
    }, sequence);
  const read = (sequence: number, path: string) => allocateImmutableEvent({
    ...meta, eventType: "tool_started", executionUnitId: `unit-${sequence}`,
    payload: { type: "tool_started", actionId: `read-${sequence}`, toolId: "read_file", input: { path } },
  }, sequence);
  const committed = [
    read(1, "README.md"),
    declare(2, "implementation", 1, "Inspect the change"),
    read(3, "app.ts"),
    read(4, "api.ts"),
    allocateImmutableEvent({
      ...meta, eventType: "run_stage_accepted",
      payload: { type: "run_stage_accepted", stageId: "implementation", revision: 1 },
    }, 5),
    declare(6, "tests", 1, "Check tests"),
    read(7, "app.test.ts"),
    allocateImmutableEvent({
      ...meta, eventType: "run_stage_rejected",
      payload: { type: "run_stage_rejected", stageId: "tests", revision: 1, feedback: "Check the error path" },
    }, 8),
    declare(9, "tests", 2, "Check error handling"),
  ];
  const run = { ...initial.state.run, status: "running" as const, committedThroughSequence: committed.length };
  const store = { restore: async () => ({ ...initial, state: { ...initial.state, run } }) };
  const activity = await readBrowserGoalActivity(initial.id, {}, store, async () => ({ committed, uncommittedTail: [] }));
  const state = await readBrowserGoalSessionState(initial.id, store);
  assert.ok(activity.ok);
  assert.ok(state);
  return projectSessionTimeline(activity.page, state, collectActivityProjections(activity.page, initial.id, []));
}

test("时间线按提交顺序区分 Run 直属活动和各阶段的工具调用", async () => {
  const { items } = await stageTimeline();
  const runs = items.filter(item => item.kind === "run");
  assert.deepEqual(runs.map(run => [run.runId, run.status]), [["run-1", "running"]]);
  const activities = items.filter(item => item.kind === "activity");
  const units = activities.flatMap(({ group }) =>
    group.members.map(member => [group.stageId, member.executionUnitId]));
  assert.deepEqual(units, [
    [undefined, "unit-1"],
    ["implementation", "unit-3"],
    ["implementation", "unit-4"],
    ["tests", "unit-7"],
  ]);
});

test("阶段修订更新同一阶段的目标，保留原修订的拒绝记录", async () => {
  const { stages, items } = await stageTimeline();
  assert.deepEqual(stages.map(stage => [stage.stageId, stage.revision, stage.target, stage.status]), [
    ["implementation", 1, "Inspect the change", "accepted"],
    ["tests", 2, "Check error handling", "executing"],
  ]);
  const rejection = items.find(item => item.kind === "fact" && item.eventType === "run_stage_rejected");
  assert.ok(rejection?.kind === "fact");
  assert.equal(rejection.stageId, "tests");
  assert.equal(rejection.stageRevision, 1);
});
