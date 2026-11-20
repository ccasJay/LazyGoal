import { ExecutionAbortedError } from "../../execution-control/src/index";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
    CompletionReviewInputBudgetError, createGoal, createStepExecutor,
    Runner,
    type AgentDecision, type Goal, type GoalStore,
} from "../src/index";
import { InMemoryToolRegistry } from "../../tool-core/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";
import { createTestBinding, objectInputSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";

function goal(id: string, mode: "normal" | "plan" = "normal"): Goal {
    const created = createGoal({ ...currentProtocols, id, runId: "run-1", intent: "Explain implementation behavior with source evidence",
        promptBundleVersion: 1, maxSteps: 8,
        profile: { id: "review-test", systemPrompt: "Inspect the source.", instructions: [], toolIds: ["read"] } });
    return { ...created, state: { ...created.state, run: { ...created.state.run, mode, exposedToolIds: ["read"],
        ...(mode === "plan" ? { approvedTask: { objective: created.definition.intent, completionCriteria: [{ text: "Explain implementation behavior" }] } } : {}) } } };
}

function complete(current: Goal, summary: string, sequences: number[] = []): AgentDecision & { kind: "complete" } {
    return current.state.run.mode === "plan"
        ? { kind: "complete", summary, completionEvidence: [{ criterionIndex: 0, evidenceSequences: sequences }] }
        : { kind: "complete", summary, evidenceSequences: sequences };
}

function readRegistration() {
    return createTestToolRegistration({
        definition: {
            id: "read", description: "Read resource",
            inputBinding: createTestBinding("test.fixture", objectInputSchema({ path: { type: "string" } })),
            isReadOnly: true,
        },
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute() { return { kind: "success", output: { text: "Verified source" }, summary: "Read source" }; },
    });
}

function withExecutingStage(initial: Goal, target = "Explain implementation behavior"): Goal {
    return {
        ...initial,
        state: {
            ...initial.state,
            run: {
                ...initial.state.run,
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing" as const,
                    target,
                    acceptanceCriteria: ["测试条件"],
                },
            },
        },
    };
}

test("stage review input overflow fails the run without accepting the stage", async () => {
    const initial = withExecutingStage(goal("review-input-budget"));
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);
    const executor = createStepExecutor(
        () => ({ kind: "run_stage_complete", stageId: "stage-1", summary: "Draft stage" }),
        async () => {
            throw new CompletionReviewInputBudgetError();
        },
    );
    const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "failed");
    assert.deepEqual(result.state.stopReason, { kind: "execution_error", code: "COMPLETION_REVIEW_INPUT_TOO_LARGE",
        message: "Required completion review input exceeds the model budget" });
    assert.equal(trajectory.events.some(event => event.eventType === "run_stage_accepted"), false);
    assert.equal((await store.restore(initial.id))!.state.run.currentStage?.status, "executing");
});

test("final completion commits without review in normal and staged shapes", async () => {
    const shapes: { readonly id: string; readonly initial: Goal }[] = [
        { id: "review-normal", initial: goal("review-normal") },
        { id: "review-staged", initial: withExecutingStage(goal("review-staged")) },
    ];
    for (const shape of shapes) {
        const store = new InMemoryGoalStore();
        const trajectory = new InMemoryTrajectoryStore();
        await store.save(shape.initial);
        let reviews = 0;
        const executor = createStepExecutor(
            input => complete(input.goal, "Verified final answer", []),
            async () => {
                reviews++;
                return { kind: "reject", feedback: "must not be reached" };
            },
        );
        const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: shape.initial.id, runId: "run-1" });
        assert.equal(result.ok, true, shape.id);
        if (!result.ok) continue;
        assert.equal(result.state.status, "completed", `${shape.id}: ${JSON.stringify(result.state.stopReason)}`);
        assert.equal(reviews, 0, shape.id);
        assert.equal(result.state.stepCount, 1, shape.id);
        const saved = (await store.restore(shape.initial.id))!;
        const assistant = saved.state.messages.filter(message => message.role === "assistant");
        assert.deepEqual(assistant.map(message => message.content), ["Verified final answer"], shape.id);
        assert.deepEqual(assistant[0]!.source.kind, "completion_candidate", shape.id);
        assert.equal(trajectory.events.filter(event => event.eventType === "run_completed").length, 1, shape.id);
        assert.equal(trajectory.events.some(event => event.eventType === "run_stage_rejected"), false, shape.id);
        if (shape.initial.state.run.currentStage !== undefined) {
            assert.equal(trajectory.events.some(event => event.eventType === "run_stage_accepted"), true, shape.id);
            assert.equal(saved.state.run.currentStage?.status, "accepted", shape.id);
        }
    }
});

test("plan final complete with an accepted last stage settles without review", async () => {
    const planGoal = goal("review-plan-final", "plan");
    const initial: Goal = {
        ...planGoal,
        state: {
            ...planGoal.state,
            run: {
                ...planGoal.state.run,
                planRoute: {
                    revision: 1,
                    nextStageIndex: 0,
                    nextStageOrdinal: 2,
                    stages: [{
                        stageId: "stage-1", revision: 1, status: "executing" as const, target: "Deliver answer",
                        acceptanceCriteria: ["测试条件"],
                    }],
                },
                currentStage: {
                    stageId: "stage-1", revision: 1, status: "executing" as const, target: "Deliver answer",
                    acceptanceCriteria: ["测试条件"],
                },
            },
        },
    };
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);
    const registry = new InMemoryToolRegistry([readRegistration()]);
    let calls = 0;
    let reviews = 0;
    const executor = createStepExecutor(input => {
        calls++;
        if (calls === 1) return { kind: "tool_call", action: { actionId: "read-1", toolId: "read", input: { path: "source.ts" } } };
        if (calls === 2) return { kind: "run_stage_complete", stageId: "stage-1", summary: "Stage evidence gathered" };
        assert.equal(input.goal.state.run.currentStage?.status, "accepted");
        const observed = trajectory.events.find(event => event.eventType === "observation_recorded")!;
        return complete(input.goal, "Plan deliverable", [observed.sequence]);
    }, async () => {
        reviews++;
        return { kind: "accept" };
    });
    const result = await new Runner({ store, trajectoryStore: trajectory, executor, toolRegistry: registry }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed", JSON.stringify(result.state.stopReason));
    // 只有中间阶段审核计入；最终 complete 不再审核。
    assert.equal(reviews, 1);
    assert.equal(result.state.currentStage?.status, "accepted");
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.messages.at(-1)?.content, "Plan deliverable");
    assert.equal(trajectory.events.filter(event => event.eventType === "run_completed").length, 1);
    assert.equal(trajectory.events.filter(event => event.eventType === "run_stage_accepted").length, 1);
    assert.equal(saved.state.run.planRoute?.nextStageIndex, 1);
});

test("three invalid candidates exhaust correction without a completed reply", async () => {
    const initial = goal("review-exhausted");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);
    let decisions = 0;
    let reviews = 0;
    const executor = createStepExecutor(() => {
        decisions++;
        return complete(initial, "Analysis completed.", [9999]);
    }, async () => {
        reviews++;
        return { kind: "accept" };
    });
    const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "failed");
    assert.equal(result.state.stepCount, 0);
    assert.equal(decisions, 3);
    assert.equal(reviews, 0);
    assert.equal(trajectory.events.some(event => event.eventType === "run_completed"), false);
    assert.equal((await store.restore(initial.id))!.state.messages.some(message => message.content === "Analysis completed."), false);
});

test("invalid evidence is rejected before any review and shares the three-attempt correction budget", async () => {
    const initial = goal("review-invalid-evidence");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);
    let decisions = 0;
    let reviews = 0;
    const executor = createStepExecutor(input => {
        decisions++;
        if (decisions < 3) {
            if (decisions > 1) assert.equal(input.runtimeFeedback?.origin, "completion_evidence");
            return complete(input.goal, "Unsupported result", [9999]);
        }
        assert.equal(input.runtimeFeedback?.origin, "completion_evidence");
        return complete(input.goal, "Analysis completed.");
    }, async () => {
        reviews++;
        return { kind: "accept" };
    });
    const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed", JSON.stringify(result.state));
    assert.equal(decisions, 3);
    assert.equal(reviews, 0);
    assert.equal(result.state.stepCount, 1);
    assert.equal(trajectory.events.filter(event => event.eventType === "model_repair_feedback_recorded"
        && event.payload.feedback.origin === "completion_evidence").length, 2);
});

test("failed completion saves never publish a terminal reply", async () => {
    const initial = goal("review-save-failure");
    const backing = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await backing.save(initial);
    let failSave = true;
    const store: GoalStore = { restore: id => backing.restore(id), async save(value) {
        if (failSave && value.state.run.status === "completed") throw new Error("completion save failed");
        await backing.save(value);
    } };
    const executor = createStepExecutor(input => complete(input.goal, "Hello."), async () => ({ kind: "accept" }));
    await assert.rejects(new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: initial.id, runId: "run-1" }), /completion save failed/);
    assert.equal((await backing.restore(initial.id))!.state.messages.some(message => message.content === "Hello."), false);
    failSave = false;
    const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed", JSON.stringify(result.state));
    assert.equal((await backing.restore(initial.id))!.state.messages.filter(message => message.content === "Hello.").length, 1);
});

for (const mode of ["normal", "plan"] as const) {
    for (const kind of ["complete", "tool_call", "wait", "context_checkpoint"] as const) {
        test(`${mode}: invalid ${kind} Memory proposal is repaired before its effect`, async () => {
            const base = goal(`patch-${mode}-${kind}`, mode);
            const initial = withExecutingStage(base, "source investigation");
            const store = new InMemoryGoalStore();
            const trajectory = new InMemoryTrajectoryStore();
            await store.save(initial);
            let calls = 0, reads = 0, reviews = 0;
            const registry = new InMemoryToolRegistry([createTestToolRegistration({ definition: { id: "read", description: "Read resource", inputBinding: createTestBinding("test.fixture", objectInputSchema({ path: { type: "string" } })), isReadOnly: true }, replayPolicy: "safe", validate: () => ({ ok: true }),
                async execute() { reads++; return { kind: "success", output: { text: "Verified source" }, summary: "Read source" }; } })]);
            const executor = createStepExecutor(input => {
                calls++;
                if (calls === 1) return { kind: "tool_call", action: { actionId: "read-1", toolId: "read", input: { path: "source.ts" } } };
                const observed = trajectory.events.find(event => event.eventType === "observation_recorded")!;
                if (calls === 2) {
                    const forbidden = trajectory.events.find(event => event.eventType === "run_started")!;
                    const memoryPatch = { protocolVersion: 1 as const, operations: [{ type: "upsert_fact" as const, fact: {
                        subject: "source", predicate: "unverified", value: "PRIVATE_FACT", stability: "stable" as const, evidenceSequences: [forbidden.sequence],
                    } }] };
                    const decision: AgentDecision = kind === "complete" ? complete(input.goal, "Invalid candidate", [observed.sequence])
                        : kind === "tool_call" ? { kind, action: { actionId: "must-not-run", toolId: "read", input: { path: "invalid.ts" } } }
                        : kind === "wait" ? { kind, reason: "Invalid wait" }
                        : { kind };
                    return { ...decision, memoryPatch };
                }
                assert.equal(input.runtimeFeedback?.origin, "memory_patch");
                assert.deepEqual(input.runtimeFeedback!.issues[0]!.path, ["result", "memoryPatch", "operations", 0, "fact", "evidenceSequences", 0]);
                assert.match(input.runtimeFeedback!.issues[0]!.message, /run_started/);
                assert.ok(!JSON.stringify(input.runtimeFeedback).includes("PRIVATE_FACT"));
                assert.equal(reads, 1);
                assert.equal(reviews, 0);
                assert.equal(input.goal.state.run.contextEpoch.number, 0);
                assert.equal(input.goal.state.run.stepCount, 1);
                return complete(input.goal, "Supported final reply", [observed.sequence]);
            }, async () => { reviews++; return { kind: "accept" }; });
            const result = await new Runner({ store, trajectoryStore: trajectory, executor, toolRegistry: registry }).run({ goalId: initial.id, runId: "run-1" });
            assert.equal(result.ok, true);
            if (!result.ok) return;
            assert.equal(result.state.status, "completed", JSON.stringify(result.state));
            assert.equal(calls, 3);
            assert.equal(reads, 1);
            assert.equal(reviews, 0);
            assert.ok(!trajectory.events.some(event => event.eventType === "memory_patch_accepted" && JSON.stringify(event.payload).includes("PRIVATE_FACT")));
            assert.equal((await store.restore(initial.id))!.state.messages.at(-1)!.content, "Supported final reply");
        });
    }
}

test("Patch and completion evidence share three attempts", async () => {
    const initial = goal("mixed-patch-budget");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);
    let decisions = 0, reviews = 0;
    const executor = createStepExecutor(input => {
        decisions++;
        if (decisions === 1) return { kind: "wait", reason: "Not accepted", memoryPatch: { protocolVersion: 1, operations: [{ type: "update_hypothesis", hypothesis: { id: "missing", status: "resolved" } }] } };
        if (decisions === 2) {
            assert.equal(input.runtimeFeedback?.origin, "memory_patch");
            return complete(input.goal, "Invalid evidence", [9999]);
        }
        assert.equal(input.runtimeFeedback?.origin, "completion_evidence");
        return complete(input.goal, "Still incomplete", [9999]);
    }, async () => { reviews++; return { kind: "accept" }; });
    const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "failed");
    assert.equal(decisions, 3);
    assert.equal(reviews, 0);
    assert.equal(result.state.stepCount, 0);
    assert.deepEqual(trajectory.events.filter(e => e.eventType === "model_repair_feedback_recorded").map(e => e.payload.feedback.origin), ["memory_patch", "completion_evidence", "completion_evidence"]);
    assert.ok(!(await store.restore(initial.id))!.state.messages.some(m => m.role === "assistant"));
});

test("Memory feedback survives interruption without refunding an already started attempt", async () => {
    const initial = goal("patch-feedback-resume");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);
    let calls = 0;
    const first = createStepExecutor(input => {
        calls++;
        if (calls === 2) { assert.equal(input.runtimeFeedback?.origin, "memory_patch"); throw new ExecutionAbortedError(); }
        return { kind: "wait", reason: "Invalid proposal", memoryPatch: { protocolVersion: 1, operations: [{ type: "update_hypothesis", hypothesis: { id: "missing", status: "resolved" } }] } };
    }, async () => { throw new Error("Invalid Patch must not reach review"); });
    await assert.rejects(new Runner({ store, trajectoryStore: trajectory, executor: first }).run({ goalId: initial.id, runId: "run-1" }), ExecutionAbortedError);
    assert.equal((await store.restore(initial.id))!.state.run.pendingModelRepair!.attemptsStarted, 2);
    let resumedCalls = 0;
    const resumed = createStepExecutor(input => {
        resumedCalls++;
        assert.equal(input.runtimeFeedback?.origin, "memory_patch");
        assert.equal(input.runtimeFeedback?.attempt, 1);
        return { kind: "wait", reason: "Repaired proposal", memoryPatch: { protocolVersion: 1, operations: [{ type: "create_hypothesis", hypothesis: { statement: "Source still needs reading" } }] } };
    }, async () => { throw new Error("Wait must not reach review"); });
    const result = await new Runner({ store, trajectoryStore: trajectory, executor: resumed }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "waiting");
    assert.equal(resumedCalls, 1);
    assert.equal(trajectory.events.filter(e => e.eventType === "model_repair_attempt_started").length, 3);
    const accepted = trajectory.events.find(e => e.eventType === "memory_patch_accepted" && e.payload.producers.includes("model"))!;
    assert.equal(accepted.eventType, "memory_patch_accepted");
    if (accepted.eventType !== "memory_patch_accepted") return;
    const op = accepted.payload.operations[0]!;
    assert.equal(op.type, "upsert_hypothesis");
    if (op.type === "upsert_hypothesis") assert.equal(op.hypothesis.originSequence, accepted.sequence);
});

test("deterministic gate rejects invalid candidates without calling review", async () => {
    const initial = goal("invalid-candidate-gate");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);
    let reviewCalls = 0;
    const executor = createStepExecutor(
        () => ({ kind: "complete", summary: "Done", evidenceSequences: [999999] }),
        async () => {
            reviewCalls++;
            return { kind: "accept" };
        },
    );
    const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    // 应该因为证据序列号非法进入纠错（未接受完成），并且 review 从未被调用
    assert.equal(reviewCalls, 0);
    assert.equal(trajectory.events.some(e => e.eventType === "model_repair_feedback_recorded" && e.payload.feedback.origin === "completion_evidence"), true);
});

test("invalid stage revision candidate is rejected before review", async () => {
    const initial = goal("invalid-stage-rev-gate");
    const withStage: Goal = {
        ...initial,
        state: {
            ...initial.state,
            run: {
                ...initial.state.run,
                currentStage: {
                    stageId: "stage-1",
                    revision: 2,
                    status: "executing",
                    target: "Target",
                    acceptanceCriteria: ["Crit 1"],
                },
            },
        },
    };
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(withStage);
    let reviewCalls = 0;
    const executor = createStepExecutor(
        () => ({ kind: "run_stage_complete", stageId: "wrong-stage", summary: "Done" }),
        async () => {
            reviewCalls++;
            return { kind: "accept" };
        },
    );
    const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: withStage.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(reviewCalls, 0);
    const feedback = trajectory.events.find(e => e.eventType === "model_repair_feedback_recorded" && e.payload.feedback.origin === "decision_semantics");
    assert.ok(feedback !== undefined);
    assert.match((feedback.payload as any).feedback.issues[0].message, /stageId mismatch/);
});
