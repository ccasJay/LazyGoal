import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { createDefaultModelContextBudgetPolicy } from "../../context-budget/src/index";
import { textResponse } from "../../llm-core/test/response-fixtures";
import { TrajectoryModelContextAssembler } from "../../model-context/src/index";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, GoalCoordinator, InlineScheduler, Runner } from "../../runtime/src/index";
import { JsonFileGoalStore, JsonFileModelInputStore, JsonFileTrajectoryStore } from "../../storage/src/index";
import { createAgentExecutor } from "../src/index";
import { currentProtocols } from "./current-fixtures";
import { toolResponseFixture } from "./tool-response-fixture";

test("等待后从磁盘恢复同一 Run 的提交上下文与 Decide，显式继续才创建后继 Run", async t => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-committed-recovery-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const goal = createGoal({
        ...currentProtocols, id: "context-recovery", runId: "initial-run", intent: "Check a saved decision",
        profile: { id: "recovery", systemPrompt: "Use only provided evidence.", instructions: [], toolIds: [] },
        promptBundleVersion: 1, modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    });
    const ref = { goalId: goal.id, runId: goal.state.run.id };
    const goalsDirectory = join(directory, "goals");

    async function context(response: ReturnType<typeof textResponse>) {
        const store = new JsonFileGoalStore(goalsDirectory);
        const trajectoryStore = new JsonFileTrajectoryStore(goalsDirectory);
        const modelInputStore = new JsonFileModelInputStore(goalsDirectory);
        let modelCalls = 0;
        const executor = await createAgentExecutor({
            adapter: { async generate() { modelCalls += 1; return response; } },
            modelInputStore,
            trajectoryContextAssembler: new TrajectoryModelContextAssembler({
                trajectoryStore, policy: createDefaultModelContextBudgetPolicy(),
            }),
        });
        const runner = new Runner({ store, trajectoryStore, executor });
        const coordinator = new GoalCoordinator({
            store, trajectoryStore, scheduler: new InlineScheduler(runner), runIdGenerator: () => "next-run",
        });
        return {
            store, coordinator, modelInputStore, calls: () => modelCalls,
            async frameSequences(goalRef: typeof ref, through: number) {
                return (await trajectoryStore.readWithBoundary(goalRef, through)).committed
                    .filter(event => event.eventType === "model_context_frame").map(event => event.sequence);
            },
        };
    }

    const first = await context(toolResponseFixture(JSON.stringify({
        result: { kind: "wait", reason: "Confirm the saved decision", memoryPatch: null, contextNotes: null },
    })));
    await first.store.save(goal);
    const initial = await first.coordinator.advance(ref);
    assert.ok(initial.ok && initial.kind === "waiting");
    const oldFrames = await first.frameSequences(ref, initial.goal.state.run.committedThroughSequence);
    assert.ok(oldFrames.length > 0, "waiting must persist at least one committed context frame");

    const restarted = await context(textResponse("The saved decision is confirmed."));
    const resumed = await restarted.coordinator.resume({ ref, action: { kind: "message", content: "confirmed" } });
    assert.ok(resumed.ok && resumed.kind === "terminal");
    assert.equal(resumed.goal.state.run.id, ref.runId);
    assert.equal(resumed.goal.state.run.status, "completed");
    assert.equal(restarted.calls(), 1, "completion requires one Decide, not another reviewer call");
    const after = await restarted.frameSequences(ref, resumed.goal.state.run.committedThroughSequence);
    assert.deepEqual(after.slice(0, oldFrames.length), oldFrames);
    assert.ok(after.length > oldFrames.length);
    assert.deepEqual((await restarted.modelInputStore.read(ref.goalId, ref.runId)).map(record => record.stage), ["decide", "decide"]);
    assert.equal(resumed.goal.state.messages.filter(message => message.role === "assistant" &&
        message.purpose === "answer" && message.content === "The saved decision is confirmed.").length, 1);

    const next = await restarted.coordinator.continue(ref, "Open a separate follow-up.");
    assert.ok(next.ok && next.kind === "terminal");
    assert.equal(next.goal.id, goal.id);
    assert.equal(next.goal.state.run.id, "next-run");
    assert.deepEqual(next.goal.state.completedRuns?.map(run => run.runId), [ref.runId]);
    assert.deepEqual((await restarted.modelInputStore.read(ref.goalId, "next-run")).map(record => record.stage), ["decide"]);
});
