import assert from "node:assert/strict";
import { test } from "node:test";
import {
    GoalCoordinator,
    InlineScheduler,
    Runner,
    createGoal as createUnexposedGoal, DEFAULT_GOAL_MODEL_SELECTION,
    type AgentDecision,
    type AgentProfile,
    type StepExecutionInput,
    type StepExecutor,
} from "../src/index";
import {
    createToolRegistration,
    InMemoryToolRegistry,
    type Tool,
    type BoundToolDefinition,
} from "../../tool-core/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { BaseTestStepExecutor, trajectoryStoreFor, withDiscoveredProfileTools } from "./current-fixtures";
import type { AskUserQuestionInput } from "../../model-contracts/src/index";
import { createTestBinding, objectInputSchema, openObjectSchema, sandboxCommandSchema } from "../../tool-core/test/binding-fixtures";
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
    instructions: ["Clarify plan, propose task, then execute."],
    toolIds: ["read_file", "write_file"],
};

const READ_FILE_DEFINITION: BoundToolDefinition = {
    id: "read_file",
    description: "Read file content",
    inputBinding: createTestBinding("test.tool", objectInputSchema({ path: { type: "string" } })),
    isReadOnly: true,
};

const WRITE_FILE_DEFINITION: BoundToolDefinition = {
    id: "write_file",
    description: "Write file content",
    inputBinding: createTestBinding("test.tool", objectInputSchema({ path: { type: "string" }, content: { type: "string" } })),
    isReadOnly: false,
};

function createMockTool(definition: BoundToolDefinition): Tool {
    return {
        definition,
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute(input) {
            return {
                kind: "success",
                output: { executed: true, actionId: input.actionId, input: input.input },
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

function createCoordinatorTestRig() {
    const store = new InMemoryGoalStore();
    const trajectoryStore = trajectoryStoreFor(store);
    const stepExecutor = new QueueStepExecutor();
    const toolRegistry = new InMemoryToolRegistry([
        createTestToolRegistration(createMockTool(READ_FILE_DEFINITION)),
        createTestToolRegistration(createMockTool(WRITE_FILE_DEFINITION)),
    ]);

    const runner = new Runner({
        store,
        executor: stepExecutor,
        trajectoryStore,
        toolRegistry,
    });
    const scheduler = new InlineScheduler(runner);
    const coordinator = new GoalCoordinator({
        store,
        scheduler,
        trajectoryStore,
        toolRegistry,
    });

    const goal = createGoal({
        id: "goal-test-unified-1",
        intent: "完成用户需求",
        promptBundleVersion: 1,
        profile,
        runId: "run-test-unified-1",
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    });

    return {
        store,
        trajectoryStore,
        stepExecutor,
        toolRegistry,
        coordinator,
        goal,
        ref: { goalId: goal.id, runId: goal.state.run.id },
    };
}

test("统一执行生命周期: 新 Goal 直接推进，ask_user 请求进入等待且不计 Step", async () => {
    const { store, stepExecutor, coordinator, goal, ref } = createCoordinatorTestRig();
    await store.save(goal);

    const questions: AskUserQuestionInput[] = [
        {
            header: "架构风格",
            question: "请选择架构风格？",
            options: [
                { label: "Monolith" },
                { label: "Microservices" },
            ],
            multiSelect: false,
        },
    ];

    stepExecutor.enqueue({
        kind: "ask_user",
        questions,
    });

    const result = await coordinator.advance(ref);
    assert.equal(result.ok, true);
    if (!result.ok || result.kind !== "waiting") {
        assert.fail("Expected waiting result");
    }

    assert.equal(result.phase, "executing");
    assert.equal(result.waitingFor, "ask_user");
    assert.equal(result.goal.state.run.stepCount, 0);

    const pending = result.goal.state.run.pendingInteraction;
    assert.ok(pending);
    assert.equal(pending.kind, "ask_user");
    if (pending.kind === "ask_user") {
        assert.equal(pending.questions.length, 1);
        assert.equal(pending.questions[0]?.header, "架构风格");
    }

    // 验证快照也是最新的 waiting 状态
    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "waiting");
    assert.equal(saved?.state.run.pendingInteraction?.kind, "ask_user");
});

test("跳过 AskUser 询问后保留当前 Run 并继续执行", async () => {
    const { store, trajectoryStore, stepExecutor, coordinator, goal, ref } = createCoordinatorTestRig();
    await store.save(goal);
    stepExecutor.enqueue({
        kind: "ask_user",
        questions: [{
            header: "继续吗？",
            question: "是否继续执行？",
            options: [{ label: "是" }, { label: "否" }],
            multiSelect: false,
        }],
    }, {
        kind: "complete",
        summary: "跳过询问后完成当前任务",
        evidenceSequences: [],
    });

    const waiting = await coordinator.advance(ref);
    assert.equal(waiting.ok, true);
    if (!waiting.ok || waiting.kind !== "waiting") assert.fail("Expected AskUser waiting point");
    const pending = waiting.goal.state.run.pendingInteraction;
    assert.ok(pending?.kind === "ask_user");
    if (pending?.kind !== "ask_user") assert.fail("Expected AskUser request");
    const waitingNotice = waiting.goal.state.messages.find((message) =>
        message.role === "assistant"
        && message.source.kind === "runtime_notice"
        && message.source.noticeId === `ask_user:${pending.requestId}`);
    const waitingFact = trajectoryStore.events.find((event) =>
        event.runId === ref.runId && event.payload.type === "run_waiting" && event.payload.requestId === pending.requestId);
    assert.ok(waitingNotice);
    assert.ok(waitingFact);
    assert.equal(waitingNotice.runId, ref.runId);
    assert.deepEqual(waitingNotice.position, { afterSequence: waitingFact.sequence, order: 0 });
    const resumed = await coordinator.resume({
        ref,
        action: { kind: "skip_question", requestId: pending.requestId },
    });
    assert.equal(resumed.ok, true);
    if (!resumed.ok || resumed.kind !== "terminal") assert.fail("Expected the same Run to continue to completion");
    assert.equal(resumed.goal.state.run.status, "completed");
    assert.equal(resumed.goal.state.run.id, ref.runId);
    assert.equal(resumed.goal.state.messages.some((message) => message.content.includes("did not answer this question")), true);

    const saved = await store.restore(goal.id);
    assert.equal(saved?.state.run.status, "completed");
    assert.equal(saved?.state.run.id, ref.runId);
    const events = await trajectoryStore.read(ref);
    assert.ok(events.some((event) => event.eventType === "ask_user_skipped"
        && event.payload.type === "ask_user_skipped"
        && event.payload.requestId === pending.requestId));
    assert.equal(events.some((event) => event.eventType === "run_cancelled"), false);
});

test("ask_user 恢复: 校验 requestId 与 answers，合法提交后追加用户消息并推进下一轮", async () => {
    const { store, trajectoryStore, stepExecutor, coordinator, goal, ref } = createCoordinatorTestRig();
    await store.save(goal);

    stepExecutor.enqueue({
        kind: "ask_user",
        questions: [
            {
                header: "数据库选择",
                question: "使用哪种数据库？",
                options: [
                    { label: "PostgreSQL" },
                    { label: "SQLite" },
                ],
                multiSelect: false,
            },
        ],
    });

    const firstAdvance = await coordinator.advance(ref);
    assert.equal(firstAdvance.ok, true);
    if (!firstAdvance.ok || firstAdvance.kind !== "waiting") assert.fail();
    const pending = firstAdvance.goal.state.run.pendingInteraction;
    assert.equal(pending?.kind, "ask_user");
    if (pending?.kind !== "ask_user") return;

    const reqId = pending.requestId;
    const q1 = pending.questions[0];
    assert.ok(q1);
    const optPg = q1.options[0];
    assert.ok(optPg);
    const optSqlite = q1.options[1];
    assert.ok(optSqlite);

    // 1. 失配 requestId 测试 (Req 6.3)
    const mismatchResult = await coordinator.resume({
        ref,
        action: {
            kind: "answer_ask_user",
            requestId: "wrong-req-id",
            answers: [{ questionId: q1.id, optionIds: [optPg.id] }],
        },
    });
    assert.equal(mismatchResult.ok, false);
    if (!mismatchResult.ok) {
        assert.equal(mismatchResult.error.code, "INVALID_GOAL_INPUT");
    }
    // 验证状态未改变
    const afterMismatch = await store.restore(goal.id);
    assert.equal(afterMismatch?.state.run.status, "waiting");

    // 2. 非法答案结构测试 (单选传入多项)
    const invalidAnswerResult = await coordinator.resume({
        ref,
        action: {
            kind: "answer_ask_user",
            requestId: reqId,
            answers: [{ questionId: q1.id, optionIds: [optPg.id, optSqlite.id] }],
        },
    });
    assert.equal(invalidAnswerResult.ok, false);
    if (!invalidAnswerResult.ok) {
        assert.equal(invalidAnswerResult.error.code, "INVALID_GOAL_INPUT");
    }

    // 3. 准备下一轮模型的决策：基于回答完成当前 Run
    stepExecutor.enqueue({
        kind: "complete",
        summary: "使用 PostgreSQL 构建系统",
        evidenceSequences: [],
    });

    // 4. 合法提交问答
    const resumedResult = await coordinator.resume({
        ref,
        action: {
            kind: "answer_ask_user",
            requestId: reqId,
            answers: [{ questionId: q1.id, optionIds: [optPg.id] }],
        },
    });

    assert.equal(resumedResult.ok, true);
    if (!resumedResult.ok || resumedResult.kind !== "terminal") assert.fail();

    // 此时 Goal 基于问答继续推进并完成
    assert.equal(resumedResult.goal.state.run.status, "completed");

    // 验证消息列表包含了回答格式化文本
    const userMsg = resumedResult.goal.state.messages.find(
        (m) => m.role === "user" && m.content.includes("PostgreSQL"),
    );
    assert.ok(userMsg);
    const answeredFact = trajectoryStore.events.find((event) =>
        event.runId === ref.runId && event.payload.type === "ask_user_answered" && event.payload.requestId === reqId);
    assert.ok(answeredFact);
    assert.deepEqual(userMsg.position, { afterSequence: answeredFact.sequence, order: 0 });
});

test("失配操作安全边界: 状态不匹配时拒绝且不改变快照或状态", async () => {
    const { store, stepExecutor, coordinator, goal, ref } = createCoordinatorTestRig();
    await store.save(goal);

    stepExecutor.enqueue({
        kind: "ask_user",
        questions: [
            {
                header: "模式",
                question: "选择模式？",
                options: [{ label: "A" }, { label: "B" }],
                multiSelect: false,
            },
        ],
    });

    const first = await coordinator.advance(ref);
    assert.equal(first.ok, true);
    if (!first.ok || first.kind !== "waiting") assert.fail();

    // 在 ask_user 等待下尝试提交 approve_action
    const rejectApprove = await coordinator.resume({
        ref,
        action: { kind: "approve_action", actionId: "stale-action-id" },
    });
    assert.equal(rejectApprove.ok, false);
    if (!rejectApprove.ok) {
        assert.equal(rejectApprove.error.code, "INVALID_GOAL_INPUT");
    }

    // 检查快照未被污染
    const restored = await store.restore(goal.id);
    assert.equal(restored?.state.run.status, "waiting");
    assert.equal(restored?.state.run.pendingInteraction?.kind, "ask_user");
});

test("保存失败原子性: 快照保存故障时异常原样传播且不改变最后状态", async () => {
    const { store, stepExecutor, coordinator, goal, ref } = createCoordinatorTestRig();
    await store.save(goal);

    stepExecutor.enqueue({
        kind: "ask_user",
        questions: [
            {
                header: "模式",
                question: "选择模式？",
                options: [{ label: "A" }, { label: "B" }],
                multiSelect: false,
            },
        ],
    });

    const first = await coordinator.advance(ref);
    assert.equal(first.ok, true);
    if (!first.ok || first.kind !== "waiting") assert.fail();
    const reqId = first.goal.state.run.pendingInteraction?.kind === "ask_user"
        ? first.goal.state.run.pendingInteraction.requestId
        : undefined;
    assert.ok(reqId);

    // 模拟 store.save 抛出磁盘/网络异常
    const originalSave = store.save.bind(store);
    store.save = async () => {
        throw new Error("DISK_FULL_SIMULATION");
    };

    await assert.rejects(
        async () => {
            await coordinator.resume({
                ref,
                action: {
                    kind: "answer_ask_user",
                    requestId: reqId,
                    answers: [{ questionId: "q-1", optionIds: ["o-1"] }],
                },
            });
        },
        /DISK_FULL_SIMULATION/,
    );

    // 恢复正常 save 并验证当前存储仍是上次成功的 waiting 快照
    store.save = originalSave;
    const restored = await store.restore(goal.id);
    assert.equal(restored?.state.run.status, "waiting");
    assert.equal(restored?.state.run.pendingInteraction?.kind, "ask_user");
});
