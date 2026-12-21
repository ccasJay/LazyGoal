import assert from "node:assert/strict";
import { test } from "node:test";
import {
    computeSessionInputDigest,
    createGoal,
    GoalCoordinator,
    MAX_MODEL_REQUEST_ATTEMPTS,
    Runner,
    SessionManager,
    TrajectoryCheckpointCommitter,
    type AgentProfile,
    type Goal,
    type RunRef,
    type RunScheduler,
    type RunnerResult,
    type StepExecutor,
} from "../src/index";
import { ModelContextSourceError } from "../../model-context/src/index";
import { TransientModelRequestFailure } from "../../execution-control/src/index";
import type { Tool } from "../../tool-core/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { currentProtocols, trajectoryStoreFor } from "./current-fixtures";
import { createTestBinding, openObjectSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";

const profile: AgentProfile = {
    id: "retry-profile",
    systemPrompt: "Test",
    instructions: ["Test"],
    toolIds: ["probe"],
};

/** 记录调度请求并直接返回已保存 Run 状态的调度器；执行由测试自行推进。 */
class PassiveScheduler implements RunScheduler {
    readonly receivedRefs: RunRef[] = [];

    constructor(private readonly store: InMemoryGoalStore) {}

    async schedule(ref: RunRef): Promise<RunnerResult> {
        this.receivedRefs.push(ref);
        const goal = await this.store.restore(ref.goalId);
        assert.ok(goal);
        return { ok: true, state: goal.state.run };
    }
}

function retryableGoal(id: string): Goal {
    const goal = createGoal({
        ...currentProtocols,
        promptBundleVersion: 1,
        id,
        intent: "retry the failed model stage",
        profile,
        runId: `${id}-run`,
        maxSteps: 4,
    });
    return {
        ...goal,
        state: {
            ...goal.state,
            run: {
                ...goal.state.run,
                exposedToolIds: ["probe"],
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing" as const,
                    target: "retry the failed model stage",
                    acceptanceCriteria: ["complete"],
                },
            },
        },
    };
}

test("a retry resumes the same failed Run after its committed Tool result without replaying it", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const initial = retryableGoal("retry-goal");
    await store.save(initial);

    let toolExecutions = 0;
    const tool: Tool = {
        definition: {
            id: "probe",
            description: "Test tool",
            inputBinding: createTestBinding("test.tool", openObjectSchema()),
            isReadOnly: true,
        },
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute() {
            toolExecutions += 1;
            return { kind: "success", output: "effect confirmed", summary: "tool done" };
        },
    };

    let evidenceSequence: number | undefined;
    let decideCalls = 0;
    const executor: StepExecutor = {
        async decide() {
            decideCalls += 1;
            // 首次调用提交一次可观测工具操作，随后的模型阶段耗尽五次自动重试。
            if (decideCalls === 1) {
                return { kind: "decision", decision: { kind: "tool_call", action: { actionId: "action-1", toolId: "probe", input: {} } } };
            }
            if (decideCalls <= 1 + MAX_MODEL_REQUEST_ATTEMPTS) {
                throw new TransientModelRequestFailure("timeout", { detail: "connect ETIMEDOUT" });
            }
            return {
                kind: "decision",
                decision: { kind: "complete", summary: "done", evidenceSequences: [evidenceSequence ?? 0] },
            };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        toolRegistry: { get: () => createTestToolRegistration(tool) },
    });
    const failed = await runner.runUntilBlocked({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(failed.ok, true);
    const failedSnapshot = await store.restore(initial.id);
    const committedEvents = await trajectory.read({ goalId: initial.id, runId: initial.state.run.id });
    evidenceSequence = committedEvents.filter((event) => event.eventType === "observation_recorded").at(-1)?.sequence;
    assert.ok(evidenceSequence !== undefined, "the Tool Observation must be committed before the model stage fails");
    assert.equal(failedSnapshot?.state.run.status, "failed");
    assert.equal(failedSnapshot?.state.run.stepCount, 1);
    assert.equal(failedSnapshot?.state.run.finalization?.terminationReason, "execution_error");
    assert.equal(failedSnapshot?.state.run.finalization?.stopCode, "MODEL_REQUEST_FAILED");
    assert.equal(failedSnapshot?.state.run.finalization?.recovery.modelStageRetryable, true);
    assert.equal(failedSnapshot?.state.run.stopReason?.kind, "execution_error");
    assert.equal(
        failedSnapshot?.state.run.stopReason?.kind === "execution_error" ? failedSnapshot.state.run.stopReason.code : undefined,
        "MODEL_REQUEST_FAILED",
    );
    assert.equal(toolExecutions, 1);
    assert.equal(failedSnapshot?.state.completedRuns?.length ?? 0, 0);

    const scheduler = new PassiveScheduler(store);
    const coordinator = new GoalCoordinator({ store, scheduler, trajectoryStore: trajectory, runIdGenerator: () => "unused-run" });
    const manager = new SessionManager({
        store,
        committer: new TrajectoryCheckpointCommitter({ store, trajectoryStore: trajectory }),
        coordinator,
        agentDefinition: profile,
        runIdGenerator: () => "unused-run",
    });

    const stale = await manager.sendSessionInput(initial.id, {
        kind: "retry",
        inputId: "retry-stale",
        runId: initial.state.run.id,
        commitRevision: 0,
    });
    assert.equal(stale.ok, false);
    assert.equal(stale.ok ? undefined : stale.code, "STALE_REVISION");

    const accepted = await manager.sendSessionInput(initial.id, {
        kind: "retry",
        inputId: "retry-1",
        runId: initial.state.run.id,
        commitRevision: failedSnapshot?.state.commitRevision ?? 0,
    });
    assert.equal(accepted.ok, true, JSON.stringify(accepted));

    const retried = await store.restore(initial.id);
    assert.equal(retried?.state.run.id, initial.state.run.id);
    assert.equal(retried?.state.run.status, "running");
    assert.equal(retried?.state.run.stopReason, undefined);
    assert.equal(retried?.state.run.finalization, undefined);
    assert.equal(retried?.state.run.stepCount, 1);
    assert.equal(retried?.state.completedRuns?.length ?? 0, 0);
    assert.equal(retried?.state.inputLedger?.at(-1)?.kind, "retry");
    assert.equal(retried?.state.inputLedger?.at(-1)?.status, "applied");

    const events = await trajectory.read({ goalId: initial.id, runId: initial.state.run.id });
    assert.deepEqual(events.filter((event) => event.eventType === "run_retry_requested").map((event) => event.payload), [
        { type: "run_retry_requested", inputId: "retry-1" },
    ]);
    assert.equal(events.filter((event) => event.eventType === "run_created").length, 0);

    const duplicate = await manager.sendSessionInput(initial.id, {
        kind: "retry",
        inputId: "retry-1",
        runId: initial.state.run.id,
        commitRevision: failedSnapshot?.state.commitRevision ?? 0,
    });
    assert.equal(duplicate.ok, true);
    assert.equal(duplicate.ok ? duplicate.existing : false, true);

    const resumed = await runner.runUntilBlocked({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(resumed.ok, true);
    const finished = await store.restore(initial.id);
    assert.equal(finished?.state.run.status, "completed");
    assert.equal(finished?.state.run.finalization?.terminationReason, "completed");
    assert.equal(finished?.state.run.finalization?.recovery.modelStageRetryable, false);
    assert.equal(toolExecutions, 1);
    assert.equal(finished?.state.run.stepCount, 2);
});

test("a Run that failed without a model request failure is not retryable", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const initial = retryableGoal("retry-rejected-goal");
    const failed: Goal = {
        ...initial,
        state: {
            ...initial.state,
            run: {
                ...initial.state.run,
                status: "failed",
                stopReason: { kind: "execution_error", code: "INVALID_AGENT_DECISION", message: "The model response did not satisfy the required format." },
            },
        },
    };
    await store.save(failed);
    const scheduler = new PassiveScheduler(store);
    const coordinator = new GoalCoordinator({ store, scheduler, trajectoryStore: trajectory, runIdGenerator: () => "unused-run" });
    const manager = new SessionManager({
        store,
        committer: new TrajectoryCheckpointCommitter({ store, trajectoryStore: trajectory }),
        coordinator,
        agentDefinition: profile,
        runIdGenerator: () => "unused-run",
    });

    const rejected = await manager.sendSessionInput(initial.id, {
        kind: "retry",
        inputId: "retry-2",
        runId: initial.state.run.id,
        commitRevision: failed.state.commitRevision ?? 0,
    });
    assert.equal(rejected.ok, false);
    assert.equal(rejected.ok ? undefined : rejected.code, "RUN_NOT_RESUMABLE");
    const saved = await store.restore(initial.id);
    assert.equal(saved?.state.run.status, "failed");
    assert.equal(saved?.state.inputLedger?.length ?? 0, 0);
});

test("a decide-stage context assembly failure ends the Run as failed and is not retryable", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const initial = retryableGoal("context-assembly-goal");
    await store.save(initial);

    const executor: StepExecutor = {
        // 已提交 Decide 事实无法投影成原生上下文时，model-context 在请求模型之前同步抛出。
        async decide() { throw new ModelContextSourceError("Committed Decide response has no native tool call"); },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({ store, trajectoryStore: trajectory, executor });
    const result = await runner.runUntilBlocked({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(result.ok, true);

    const failed = await store.restore(initial.id);
    assert.equal(failed?.state.run.status, "failed");
    assert.equal(
        failed?.state.run.stopReason?.kind === "execution_error" ? failed.state.run.stopReason.code : undefined,
        "CONTEXT_ASSEMBLY_FAILED",
    );
    const events = await trajectory.read({ goalId: initial.id, runId: initial.state.run.id });
    assert.deepEqual(
        events.filter((event) => event.eventType === "execution_error").map((event) => event.payload.code),
        ["CONTEXT_ASSEMBLY_FAILED"],
    );

    const scheduler = new PassiveScheduler(store);
    const coordinator = new GoalCoordinator({ store, scheduler, trajectoryStore: trajectory, runIdGenerator: () => "unused-run" });
    const rejectedInput = {
        kind: "retry",
        inputId: "retry-context-assembly",
        runId: initial.state.run.id,
        commitRevision: failed?.state.commitRevision ?? 0,
    } as const;
    const rejected = await coordinator.retryModelStage(
        { goalId: initial.id, runId: initial.state.run.id },
        { inputId: rejectedInput.inputId, digest: computeSessionInputDigest(rejectedInput) },
    );
    assert.equal(rejected.ok, false);
    assert.equal(rejected.ok ? undefined : rejected.code, "RUN_NOT_RETRYABLE");
    assert.equal((await store.restore(initial.id))?.state.run.status, "failed");

    // 模型请求失败是唯一可由 retryModelStage 恢复的终态。
    const requestFailedGoal = retryableGoal("model-request-goal");
    await store.save({
        ...requestFailedGoal,
        state: {
            ...requestFailedGoal.state,
            run: {
                ...requestFailedGoal.state.run,
                status: "failed",
                stopReason: { kind: "execution_error", code: "MODEL_REQUEST_FAILED", message: "timeout" },
            },
        },
    });
    const retryInput = {
        kind: "retry",
        inputId: "retry-model-request",
        runId: requestFailedGoal.state.run.id,
        commitRevision: requestFailedGoal.state.commitRevision ?? 0,
    } as const;
    const retried = await coordinator.retryModelStage(
        { goalId: requestFailedGoal.id, runId: requestFailedGoal.state.run.id },
        { inputId: retryInput.inputId, digest: computeSessionInputDigest(retryInput) },
    );
    assert.equal(retried.ok, true);
    assert.equal((await store.restore(requestFailedGoal.id))?.state.run.status, "running");
});
