import assert from "node:assert/strict";
import { test } from "node:test";
import { readModelMessageText, type LLMAdapter, type LLMRequest } from "../../llm-core/src/index";
import { toolResponseFixture } from "../../agent/test/tool-response-fixture";
import { createModelExecutionBinding, LLMStepExecutor, MutableModelBinding } from "../../model-execution/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { DropOldestContextCompactor } from "../../context-budget/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { goalSnapshotCodec } from "../../storage/src/goal-snapshot-codec";
import { createToolRegistration, InMemoryToolRegistry } from "../../tool-core/src/index";
import { DelegateGoalTool } from "../../tools/src/index";
import { createGoal, GoalCoordinator, Runner, type Goal } from "../src/index";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";

test("a committed delegation yields the parent Run and a worker result resumes without a user message", async () => {
    const modelSelection = {
        provider: "anthropic",
        modelId: "offline-supergoal",
        inputEstimator: { kind: "character-v1" },
    } as const;
    const draft = createGoal({
        ...currentProtocols, id: "parent", runId: "delegate-run", intent: "Read and report a release marker.",
        promptBundleVersion: 1, modelSelection,
        profile: { id: "supergoal", systemPrompt: "Delegate once, then report the worker result.", instructions: [], toolIds: ["delegate_goal"] },
    });
    const initial: Goal = {
        ...draft,
        definition: { ...draft.definition, supergoal: { workerModel: modelSelection } },
        state: { ...draft.state, run: { ...draft.state.run, exposedToolIds: ["delegate_goal"] } },
    };
    const store = new InMemoryGoalStore();
    const trajectoryStore = new InMemoryTrajectoryStore();
    await store.save(initial);
    const requests: LLMRequest[] = [];
    const task = "Read the marker from notes.txt.";
    const workerAnswer = "Release marker: test-741306.";
    const adapter: LLMAdapter = {
        async generate(request) {
            requests.push(request);
            if (requests.length === 1) {
                return toolResponseFixture(JSON.stringify({ result: {
                    kind: "tool_call", action: { toolId: "delegate_goal", input: { task } },
                } }), request);
            }
            assert.equal(requests.length, 2);
            const contexts = request.messages.map(readModelMessageText).filter(text => text?.includes('"supergoalResult"'));
            assert.equal(contexts.length, 1);
            assert.ok(contexts[0]?.includes(workerAnswer));
            assert.ok(contexts[0]?.includes('"childGoalId": "child-1"'));
            assert.ok(!request.tools?.some(tool => tool.id === "delegate_goal"));
            return toolResponseFixture(JSON.stringify({ result: {
                kind: "complete", summary: workerAnswer, evidenceSequences: [], memoryPatch: null, contextNotes: null,
            } }), request);
        },
    };
    const toolRegistry = new InMemoryToolRegistry([createToolRegistration(new DelegateGoalTool())]);
    const runner = new Runner({
        store, trajectoryStore, toolRegistry,
        executor: new LLMStepExecutor({
            bindingProvider: new MutableModelBinding(createModelExecutionBinding({
                generation: 1, selection: modelSelection, thinkAdapter: adapter, decideAdapter: adapter, trajectoryStore,
            })),
            renderer: await createDefaultPromptBundleRenderer(),
            contextCompactor: new DropOldestContextCompactor(),
        }),
    });
    const coordinator = new GoalCoordinator({
        store, trajectoryStore, toolRegistry, runIdGenerator: () => "summary-run",
        scheduler: { schedule: ref => runner.runUntilBlocked(ref) },
    });
    const ref = { goalId: initial.id, runId: initial.state.run.id };
    const handoff = await runner.runUntilBlocked(ref);
    assert.equal(handoff.ok && handoff.state.status, "completed");
    const saved = await store.restore(initial.id);
    assert.ok(saved);
    assert.equal(saved.state.supergoalDelegation?.task, task);
    assert.equal(saved.state.supergoalDelegation?.runId, ref.runId);
    assert.deepEqual(goalSnapshotCodec.decode(goalSnapshotCodec.encode(saved)).state.supergoalDelegation, saved.state.supergoalDelegation);
    assert.equal(requests.length, 1);

    assert.equal((await coordinator.commitContinuation(ref, "Continue manually", "manual-input")).ok, false);
    const continuation = await coordinator.commitContinuation(
        ref, "Worker result", "result-1", undefined, undefined, undefined, undefined, undefined, undefined,
        { id: "result-1", status: "completed", childGoalId: "child-1", answer: workerAnswer },
    );
    assert.deepEqual(continuation, { ok: true, goalId: initial.id, runId: "summary-run" });
    const beforeReport = await store.restore(initial.id);
    assert.ok(beforeReport);
    assert.deepEqual(beforeReport.state.messages, saved.state.messages);
    assert.deepEqual(goalSnapshotCodec.decode(goalSnapshotCodec.encode(beforeReport)).state.run.supergoalResult, beforeReport.state.run.supergoalResult);
    const report = await runner.runUntilBlocked({ goalId: initial.id, runId: "summary-run" });
    assert.equal(report.ok && report.state.status, "completed");
    const finished = await store.restore(initial.id);
    assert.equal(finished?.state.messages.at(-1)?.content, workerAnswer);
    assert.equal(finished?.state.messages.filter(message => message.role === "user").length, 1);
    assert.equal(requests.length, 2);
});
