import { after as afterAllTests } from "node:test";
import { mkdtemp as createBoundaryWorkspace, rm as removeBoundaryWorkspace } from "node:fs/promises";
import { tmpdir as boundaryTmpdir } from "node:os";
import { join as joinBoundaryPath } from "node:path";

const boundaryWorkspaceRoot = await createBoundaryWorkspace(joinBoundaryPath(boundaryTmpdir(), "lazygoal-permission-boundary-"));
afterAllTests(async () => { await removeBoundaryWorkspace(boundaryWorkspaceRoot, { recursive: true, force: true }); });
import assert from "node:assert/strict";
import { test } from "node:test";
import {
    GoalCoordinator,
    InlineScheduler,
    Runner,
    createGoal as createUnexposedGoal, DEFAULT_GOAL_MODEL_SELECTION,
    createStepExecutor,
    type AgentDecision,
    type AgentProfile,
    type StepExecutionInput,
    type StepExecutor,
} from "../src/index";
import {
    InMemoryToolRegistry,
    type Tool,
    type BoundToolDefinition,
} from "../../tool-core/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { BaseTestStepExecutor, trajectoryStoreFor, withDiscoveredProfileTools } from "./current-fixtures";
import { createTestBinding, objectInputSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";

function createGoal(input: Parameters<typeof createUnexposedGoal>[0]) {
    return withDiscoveredProfileTools(createUnexposedGoal({
        ...input,
        modelSelection: input.modelSelection ?? DEFAULT_GOAL_MODEL_SELECTION,
    }));
}

const profile: AgentProfile = {
    id: "profile-1",
    systemPrompt: "You are a helpful assistant.",
    instructions: ["Read only the necessary facts, then execute the request."],
    toolIds: ["read_file", "write_file"],
};

const WRITE_FILE_DEFINITION: BoundToolDefinition = {
    id: "write_file",
    description: "Write file content",
    inputBinding: createTestBinding("test.tool", objectInputSchema({ path: { type: "string" }, content: { type: "string" } })),
    isReadOnly: false,
};

function createMockTool(
    definition: BoundToolDefinition,
    impl?: {
        execute?: (input: unknown) => Promise<any>;
    },
): Tool {
    return {
        definition,
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute(input) {
            if (impl?.execute) {
                return impl.execute(input);
            }
            return {
                kind: "success",
                output: { executed: true, input },
                summary: `Executed ${definition.id}`,
            };
        },
    };
}

class QueueStepExecutor extends BaseTestStepExecutor {
    private queue: AgentDecision[] = [];
    calls = 0;

    constructor() {
        super();
    }

    enqueue(...decisions: AgentDecision[]): void {
        this.queue.push(...decisions);
    }

    async execute({ goal: _goal }: StepExecutionInput): Promise<AgentDecision> {
        this.calls += 1;
        const next = this.queue.shift();
        if (next === undefined) {
            throw new Error("QueueStepExecutor: no queued decision available");
        }
        return next;
    }
}

test("普通 Run 直接调用已授权写工具并用当前 Run Observation 完成", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = trajectoryStoreFor(store);
    let writeExecuted = false;
    let policyEvaluated = false;
    let step = 0;
    const executor: StepExecutor = createStepExecutor(async ({ goal: currentGoal }) => {
        step += 1;
        if (step === 1) {
            return {
                kind: "tool_call",
                action: {
                    actionId: "action-normal-write",
                    toolId: "write_file",
                    input: { path: "direct.txt", content: "normal run" },
                },
            };
        }
        const committed = await trajectoryStore.readWithBoundary(
            { goalId: currentGoal.id, runId: currentGoal.state.run.id },
            currentGoal.state.run.committedThroughSequence ?? 0,
        );
        const evidenceSequence = [...committed.committed]
            .reverse()
            .find((event) => event.eventType === "tool_finished")?.sequence;
        assert.ok(evidenceSequence !== undefined && evidenceSequence > 0);
        return {
            kind: "complete",
            summary: "当前请求已完成",
            evidenceSequences: [evidenceSequence],
        };
    }, async () => ({ kind: "accept" }));
    const runner = new Runner({
        workspaceRoot: boundaryWorkspaceRoot,
        store,
        executor,
        toolRegistry: new InMemoryToolRegistry([
            createTestToolRegistration(createMockTool(WRITE_FILE_DEFINITION, {
                async execute(input) {
                    writeExecuted = true;
                    return { kind: "success", output: input, summary: "wrote file" };
                },
            })),
        ]),
        toolPolicy: {
            evaluate: () => {
                policyEvaluated = true;
                return "allow";
            },
        },
        trajectoryStore,
    });
    const coordinator = new GoalCoordinator({ store, scheduler: new InlineScheduler(runner), trajectoryStore });
    const goal = createGoal({
        id: "goal-normal-direct-execution",
        intent: "直接写入并验证请求",
        promptBundleVersion: 1,
        profile,
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
        runId: "run-normal-direct-execution",
    });
    await store.save(goal);

    const result = await coordinator.advance({ goalId: goal.id, runId: goal.state.run.id });

    assert.equal(result.ok, true);
    assert.equal(result.kind, "terminal");
    if (result.kind === "terminal") assert.equal(result.goal.state.run.status, "completed");
    assert.equal(writeExecuted, true);
    assert.equal(policyEvaluated, true);
    const persisted = await store.restore(goal.id);
    assert.ok(persisted !== undefined);
    assert.equal(persisted.state.run.pendingInteraction, undefined);
});

test("普通 Run 允许无 Tool 的空证据回答，但有业务 Observation 时要求引用证据", async () => {
    const pureStore = new InMemoryGoalStore();
    const pureTrajectory = trajectoryStoreFor(pureStore);
    const pureExecutor = new QueueStepExecutor();
    pureExecutor.enqueue({ kind: "complete", summary: "无需外部工具即可回答", evidenceSequences: [] });
    const pureRunner = new Runner({ workspaceRoot: boundaryWorkspaceRoot, store: pureStore, executor: pureExecutor, trajectoryStore: pureTrajectory });
    const pureCoordinator = new GoalCoordinator({
        store: pureStore,
        scheduler: new InlineScheduler(pureRunner),
        trajectoryStore: pureTrajectory,
    });
    const pureGoal = createGoal({
        id: "goal-normal-pure-answer",
        intent: "回答简单问题",
        promptBundleVersion: 1,
        profile,
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
        runId: "run-normal-pure-answer",
    });
    await pureStore.save(pureGoal);
    const pureResult = await pureCoordinator.advance({ goalId: pureGoal.id, runId: pureGoal.state.run.id });
    assert.equal(pureResult.ok, true);
    assert.equal(pureResult.kind, "terminal");
    if (pureResult.kind === "terminal") assert.equal(pureResult.goal.state.run.status, "completed");

    const observedStore = new InMemoryGoalStore();
    const observedTrajectory = trajectoryStoreFor(observedStore);
    const observedExecutor = new QueueStepExecutor();
    observedExecutor.enqueue(
        {
            kind: "tool_call",
            action: {
                actionId: "action-normal-unreferenced",
                toolId: "write_file",
                input: { path: "observed.txt", content: "written" },
            },
        },
        { kind: "complete", summary: "未引用工具结果", evidenceSequences: [] },
        { kind: "complete", summary: "未引用工具结果", evidenceSequences: [] },
        { kind: "complete", summary: "未引用工具结果", evidenceSequences: [] },
        { kind: "complete", summary: "未引用工具结果", evidenceSequences: [] },
    );
    const observedRunner = new Runner({
        workspaceRoot: boundaryWorkspaceRoot,
        store: observedStore,
        executor: observedExecutor,
        toolRegistry: new InMemoryToolRegistry([
            createTestToolRegistration(createMockTool(WRITE_FILE_DEFINITION)),
        ]),
        toolPolicy: { evaluate: () => "allow" },
        trajectoryStore: observedTrajectory,
    });
    const observedCoordinator = new GoalCoordinator({
        store: observedStore,
        scheduler: new InlineScheduler(observedRunner),
        trajectoryStore: observedTrajectory,
    });
    const observedGoal = createGoal({
        id: "goal-normal-missing-evidence",
        intent: "调用工具后完成",
        promptBundleVersion: 1,
        profile,
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
        runId: "run-normal-missing-evidence",
    });
    await observedStore.save(observedGoal);
    const observedResult = await observedCoordinator.advance({ goalId: observedGoal.id, runId: observedGoal.state.run.id });
    assert.equal(observedResult.ok, true);
    assert.equal(observedResult.kind, "terminal");
    if (observedResult.kind === "terminal") {
        assert.equal(observedResult.goal.state.run.status, "failed");
        assert.equal(observedResult.goal.state.run.stopReason?.kind, "execution_error");
        if (observedResult.goal.state.run.stopReason?.kind === "execution_error") {
            assert.equal(observedResult.goal.state.run.stopReason.code, "INVALID_AGENT_DECISION");
            assert.match(observedResult.goal.state.run.stopReason.message, /correction exhausted after three decide attempts/);
        }
    }
});

test("普通 Run 继续允许 ask_user 形成可恢复等待点", async () => {
    const store = new InMemoryGoalStore();
    const trajectoryStore = trajectoryStoreFor(store);
    const executor = new QueueStepExecutor();
    executor.enqueue({
        kind: "ask_user",
        questions: [{
            header: "部署环境",
            question: "目标环境是什么？",
            multiSelect: false,
            options: [{ label: "测试" }, { label: "生产" }],
        }],
    });
    const runner = new Runner({ workspaceRoot: boundaryWorkspaceRoot, store, executor, trajectoryStore });
    const coordinator = new GoalCoordinator({ store, scheduler: new InlineScheduler(runner), trajectoryStore });
    const goal = createGoal({
        id: "goal-normal-ask-user",
        intent: "部署应用",
        promptBundleVersion: 1,
        profile,
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
        runId: "run-normal-ask-user",
    });
    await store.save(goal);

    const result = await coordinator.advance({ goalId: goal.id, runId: goal.state.run.id });

    assert.equal(result.ok, true);
    assert.equal(result.kind, "waiting");
    if (result.kind === "waiting") assert.equal(result.waitingFor, "ask_user");
    const persisted = await store.restore(goal.id);
    assert.ok(persisted !== undefined);
    assert.equal(persisted.state.run.pendingInteraction?.kind, "ask_user");
});

