import assert from "node:assert/strict";
import { test } from "node:test";

import {
    ModelContextSourceError,
    ModelInferenceProjector,
    TrajectoryModelContextAssembler,
} from "../src/index";
import {
    createModelContextBudgetPolicy,
    ModelContextHardOverflowError,
} from "../../context-budget/src/index";
import type {
    ModelInferenceView,
} from "../../model-view/src/index";
import type {
    AgentProfile,
    Goal,
    TrajectoryEvent,
    TrajectoryEventDraft,
    TrajectoryReadQuery,
    TrajectoryReadResult,
    TrajectoryStore,
} from "../../runtime/src/index";
import {
    allocateImmutableEvent,
    classifyTrajectoryTail,
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
} from "../../runtime/src/index";
import { createEmptyWorkingMemory } from "../../working-memory/src/index";
import { currentProtocols } from "./current-fixtures";
import { testAssistantMessage, testUserMessage } from "../../runtime/test/current-fixtures";

const profile: AgentProfile = {
    id: "assembler-profile",
    systemPrompt: "system",
    instructions: [],
    toolIds: [],
};

class MemoryTrajectoryStore implements TrajectoryStore {
    readonly reads: TrajectoryReadQuery[] = [];

    constructor(readonly events: readonly TrajectoryEvent[]) {}

    async append(): Promise<Readonly<TrajectoryEvent>> {
        throw new Error("append is not used by Context Assembler");
    }

    async read(query: TrajectoryReadQuery): Promise<readonly TrajectoryEvent[]> {
        this.reads.push(query);
        return this.events.filter((event) =>
            event.goalId === query.goalId
            && event.runId === query.runId
            && (query.fromSequence === undefined || event.sequence >= query.fromSequence)
            && (query.toSequence === undefined || event.sequence <= query.toSequence),
        );
    }

    async readWithBoundary(
        query: TrajectoryReadQuery,
        committedThroughSequence: number,
    ): Promise<Readonly<TrajectoryReadResult>> {
        return classifyTrajectoryTail(
            await this.read(query),
            committedThroughSequence,
        );
    }
}

const fixedSizeEstimator = {
    unit: "character" as const,
    estimate(value: unknown): number {
        if (
            typeof value === "object"
            && value !== null
            && "executionUnitId" in value
        ) {
            return 3;
        }
        if (
            typeof value === "object"
            && value !== null
            && "id" in value
            && "summary" in value
        ) {
            return 2;
        }
        return 10;
    },
};

const policy = createModelContextBudgetPolicy({
    modelInputBudget: 100,
    responseReserve: 10,
    warmShare: 0.5,
}, fixedSizeEstimator);

test("Assembler 从 committed Trajectory 选择完整 Hot，并按确定性规则生成 Warm 条目，排除未提交 tail", async () => {
    const events = [
        completeEvent(1, "unit-1", "first"),
        terminalEvent(2, "unit-1", "first"),
        completeEvent(3, "unit-2", "second"),
        terminalEvent(4, "unit-2", "second"),
        completeEvent(5, "tail", "uncommitted"),
    ];
    const trajectoryStore = new MemoryTrajectoryStore(events);
    // 构造限制 hot 预算的 estimator，让 unit-1 成为 omitted，unit-2 成为 hot
    const selectiveEstimator = {
        unit: "character" as const,
        estimate(value: unknown): number {
            if (
                typeof value === "object"
                && value !== null
                && "executionUnitId" in value
            ) {
                return 50;
            }
            return 2;
        },
    };
    const tightPolicy = createModelContextBudgetPolicy({
        modelInputBudget: 100,
        responseReserve: 10,
        warmShare: 0.5,
    }, selectiveEstimator);

    const assembler = new TrajectoryModelContextAssembler({
        trajectoryStore,
        policy: tightPolicy,
    });
    const goal = layeredExecutingGoal(4);
    const view = new ModelInferenceProjector().project(
        goal,
        [],
        createEmptyWorkingMemory(),
    );

    const assembled = await assembler.assemble({ goal, view });

    // unit-2 进入 Hot
    assert.deepEqual(
        assembled.trajectoryContext?.hot.map((unit) => unit.executionUnitId),
        ["unit-2"],
    );
    assert.deepEqual(
        assembled.trajectoryContext?.hot.flatMap((unit) =>
            unit.events.map((event) => event.sequence),
        ),
        [3, 4],
    );
    // unit-1 转化为确定性 Warm 条目，不包含 tail sequence 5
    assert.ok(assembled.trajectoryContext?.warm.length! > 0);
    for (const warmEntry of assembled.trajectoryContext!.warm) {
        assert.ok(warmEntry.lastSequence <= 4);
        assert.ok(!warmEntry.evidenceSequences.includes(5));
    }
    assert.equal(assembled.trajectoryContext?.budget.measuredAs, "character");
    assert.equal(trajectoryStore.reads.length, 1);
    assert.equal(Object.isFrozen(assembled.trajectoryContext), true);
    assert.equal(Object.isFrozen(assembled.trajectoryContext?.hot), true);
    assert.equal(Object.isFrozen(assembled.trajectoryContext?.warm), true);
});

test("Assembler 将 committed 只读 Tool/Observation 带入下一轮 Hot 上下文", async () => {
    const events = [
        event(1, "read-unit", {
            type: "decision_received",
            decision: {
                kind: "tool_call",
                action: {
                    actionId: "read-action",
                    toolId: "echo",
                    input: { query: "spec" },
                },
            },
        }),
        event(2, "read-unit", {
            type: "action_staged",
            action: {
                actionId: "read-action",
                toolId: "echo",
                input: { query: "spec" },
            },
            approvalStatus: "approved",
        }),
        event(3, "read-unit", {
            type: "tool_started",
            actionId: "read-action",
            toolId: "echo",
            input: { query: "spec" },
        }),
        event(4, "read-unit", {
            type: "tool_finished",
            actionId: "read-action",
            toolId: "echo",
            observation: {
                kind: "success",
                output: "found spec",
                summary: "read completed",
            },
        }),
        event(5, "read-unit", {
            type: "observation_recorded",
            actionId: "read-action",
            observation: {
                kind: "success",
                output: "found spec",
                summary: "read completed",
            },
        }),
    ];
    const trajectoryStore = new MemoryTrajectoryStore(events);
    const assembler = new TrajectoryModelContextAssembler({
        trajectoryStore,
        policy,
    });
    const goal = layeredExecutingGoal(5);
    const view = new ModelInferenceProjector().project(
        goal,
        [],
        createEmptyWorkingMemory(),
    );

    const assembled = await assembler.assemble({ goal, view });
    const hot = assembled.trajectoryContext?.hot ?? [];

    assert.deepEqual(hot.map((unit) => unit.executionUnitId), ["read-unit"]);
    assert.deepEqual(
        hot[0]?.events.map((item) => item.eventType),
        ["decision_received", "action_staged", "tool_started", "tool_finished", "observation_recorded"],
    );
    const observation = hot[0]?.events.find(
        (item) => item.eventType === "observation_recorded",
    )?.payload as { readonly observation?: { readonly output?: { readonly value?: unknown } } } | undefined;
    assert.equal(observation?.observation?.output?.value, "found spec");
});

test("Assembler 将失败 Observation 作为普通 Tool 单元带入下一轮上下文", async () => {
    const events = [
        event(1, "failed-read-unit", {
            type: "decision_received",
            decision: {
                kind: "tool_call",
                action: {
                    actionId: "failed-read-action",
                    toolId: "echo",
                    input: { query: "missing" },
                },
            },
        }),
        event(2, "failed-read-unit", {
            type: "action_staged",
            action: {
                actionId: "failed-read-action",
                toolId: "echo",
                input: { query: "missing" },
            },
            approvalStatus: "approved",
        }),
        event(3, "failed-read-unit", {
            type: "tool_started",
            actionId: "failed-read-action",
            toolId: "echo",
            input: { query: "missing" },
        }),
        event(4, "failed-read-unit", {
            type: "tool_finished",
            actionId: "failed-read-action",
            toolId: "echo",
            observation: {
                kind: "failure",
                code: "NOT_FOUND",
                message: "missing",
                retryable: false,
            },
        }),
        event(5, "failed-read-unit", {
            type: "observation_recorded",
            actionId: "failed-read-action",
            observation: {
                kind: "failure",
                code: "NOT_FOUND",
                message: "missing",
                retryable: false,
            },
        }),
    ];
    const assembler = new TrajectoryModelContextAssembler({
        trajectoryStore: new MemoryTrajectoryStore(events),
        policy,
    });
    const goal = layeredExecutingGoal(5);
    const view = new ModelInferenceProjector().project(
        goal,
        [],
        createEmptyWorkingMemory(),
    );

    const assembled = await assembler.assemble({ goal, view });
    const unit = assembled.trajectoryContext?.hot[0];
    assert.equal(unit?.executionUnitId, "failed-read-unit");
    const observation = unit?.events.find(
        (item) => item.eventType === "observation_recorded",
    )?.payload as Extract<
        TrajectoryEvent["payload"],
        { readonly type: "observation_recorded" }
    > | undefined;
    assert.equal(observation?.type, "observation_recorded");
    if (observation?.type === "observation_recorded") {
        assert.equal(observation.observation.kind, "failure");
        assert.equal(observation.observation.code, "NOT_FOUND");
    }
});

test("Assembler 相同输入下多次调用产生确定性 Warm 结果且不依赖持久化缓存", async () => {
    const events = [
        completeEvent(1, "unit-1", "first"),
        terminalEvent(2, "unit-1", "first"),
        completeEvent(3, "unit-2", "second"),
        terminalEvent(4, "unit-2", "second"),
    ];
    const trajectoryStore = new MemoryTrajectoryStore(events);
    const selectiveEstimator = {
        unit: "character" as const,
        estimate(value: unknown): number {
            if (
                typeof value === "object"
                && value !== null
                && "executionUnitId" in value
            ) {
                return 50;
            }
            return 2;
        },
    };
    const tightPolicy = createModelContextBudgetPolicy({
        modelInputBudget: 100,
        responseReserve: 10,
        warmShare: 0.5,
    }, selectiveEstimator);

    const assembler = new TrajectoryModelContextAssembler({
        trajectoryStore,
        policy: tightPolicy,
    });
    const goal = layeredExecutingGoal(4);
    const view = new ModelInferenceProjector().project(
        goal,
        [],
        createEmptyWorkingMemory(),
    );

    const firstRun = await assembler.assemble({ goal, view });
    const secondRun = await assembler.assemble({ goal, view });

    assert.deepEqual(firstRun.trajectoryContext?.warm, secondRun.trajectoryContext?.warm);
    assert.deepEqual(firstRun.trajectoryContext?.hot, secondRun.trajectoryContext?.hot);
});

test("未提交 Trajectory tail 绝不进入 Hot 或 Warm 模型上下文", async () => {
    const events = [
        completeEvent(1, "unit-1", "first"),
        terminalEvent(2, "unit-1", "first"),
        completeEvent(3, "tail-unit", "uncommitted tail"),
        terminalEvent(4, "tail-unit", "uncommitted tail"),
    ];
    // committedThroughSequence 只有 2
    const trajectoryStore = new MemoryTrajectoryStore(events);
    const assembler = new TrajectoryModelContextAssembler({
        trajectoryStore,
        policy,
    });
    const goal = layeredExecutingGoal(2);
    const view = new ModelInferenceProjector().project(
        goal,
        [],
        createEmptyWorkingMemory(),
    );

    const assembled = await assembler.assemble({ goal, view });

    // Hot 只包含 sequence 1, 2
    assert.deepEqual(
        assembled.trajectoryContext?.hot.map((unit) => unit.executionUnitId),
        ["unit-1"],
    );
    // Warm 绝不能引用未提交的 sequence 3 或 4
    for (const warm of assembled.trajectoryContext?.warm ?? []) {
        assert.ok(warm.lastSequence <= 2);
        assert.ok(!warm.evidenceSequences.some((seq) => seq > 2));
    }
});

test("Assembler 保持 Goal 及其原始消息历史不可变", async () => {
    const events = [
        completeEvent(1, "unit-1", "first"),
        terminalEvent(2, "unit-1", "first"),
    ];
    const trajectoryStore = new MemoryTrajectoryStore(events);
    const assembler = new TrajectoryModelContextAssembler({
        trajectoryStore,
        policy,
    });
    const goal = layeredExecutingGoal(2);
    const messagesBefore = structuredClone(goal.state.messages);
    const view = new ModelInferenceProjector().project(
        goal,
        [],
        createEmptyWorkingMemory(),
    );

    await assembler.assemble({ goal, view });

    assert.deepEqual(goal.state.messages, messagesBefore);
});

test("固定 View 超过硬预算时拒绝组装", async () => {
    const trajectoryStore = new MemoryTrajectoryStore([
        completeEvent(1, "unit-1", "first"),
        terminalEvent(2, "unit-1", "first"),
    ]);
    const overflowPolicy = createModelContextBudgetPolicy({
        modelInputBudget: 100,
        responseReserve: 10,
        warmShare: 0.5,
    }, {
        unit: "character",
        estimate: () => 95,
    });
    const assembler = new TrajectoryModelContextAssembler({
        trajectoryStore,
        policy: overflowPolicy,
    });
    const goal = layeredExecutingGoal(2);
    const view = new ModelInferenceProjector().project(goal, [], createEmptyWorkingMemory());

    await assert.rejects(
        assembler.assembleContext({ goal, view }),
        (error: unknown) => error instanceof ModelContextHardOverflowError,
    );
});

test("Assembler 默认 fixed input 按原始 Conversation 索引保留当前 Epoch", async () => {
    const fixedInputs: unknown[] = [];
    const estimator = {
        unit: "character" as const,
        estimate(value: unknown): number {
            fixedInputs.push(value);
            return 1;
        },
    };
    const assembler = new TrajectoryModelContextAssembler({
        trajectoryStore: new MemoryTrajectoryStore([]),
        policy: createModelContextBudgetPolicy({
            modelInputBudget: 100,
            responseReserve: 10,
            warmShare: 0.5,
        }, estimator),
    });
    const base = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "goal-epoch",
        runId: "run-epoch",
        promptBundleVersion: 1,
        intent: "旧阶段输入",
        profile,
        messages: [
            testAssistantMessage("旧阶段响应", { profileId: profile.id }),
            testUserMessage("当前阶段输入"),
        ],
    });
    const goal: Goal = {
        ...base,
        state: {
            ...base.state,
            workflow: {
                phase: "executing",
            },
            run: {
                ...base.state.run,
                status: "running",
                contextEpoch: {
                    ...base.state.run.contextEpoch,
                    number: 1,
                    conversationStartIndex: 2,
                    openedAtSequence: 0,
                },
            },
        },
    };
    const view = new ModelInferenceProjector().project(
        goal,
        [],
        createEmptyWorkingMemory(),
    );

    await assembler.assembleContext({ goal, view });

    const fixedInput = fixedInputs.find((value): value is {
        readonly conversation: ModelInferenceView["conversation"];
    } => typeof value === "object" && value !== null && "conversation" in value);
    assert.deepEqual(
        fixedInput?.conversation.map((message) => message.sourceMessageIndex),
        [2],
    );
});

test("当前 trajectory-layered@1 缺少 TrajectoryStore 时快速失败", async () => {
    const goal = layeredExecutingGoal(0);
    const view = new ModelInferenceProjector().project(
        goal,
        [],
        createEmptyWorkingMemory(),
    );
    const assembler = new TrajectoryModelContextAssembler({ policy });

    await assert.rejects(
        assembler.assemble({ goal, view }),
        (error: unknown) => error instanceof ModelContextSourceError
            && /requires a TrajectoryStore/.test(error.message),
    );
});

test("中止在 Trajectory 读取后传播，Assembler 不保存任何状态", async () => {
    let resolveRead: (() => void) | undefined;
    const trajectoryStore: TrajectoryStore = {
        async append() {
            throw new Error("append is not used");
        },
        async read() {
            await new Promise<void>((resolve) => {
                resolveRead = resolve;
            });
            return [];
        },
        async readWithBoundary(query, boundary) {
            return classifyTrajectoryTail(await this.read(query), boundary);
        },
    };
    const assembler = new TrajectoryModelContextAssembler({ trajectoryStore, policy });
    const goal = layeredExecutingGoal(0);
    const view = new ModelInferenceProjector().project(goal, [], createEmptyWorkingMemory());
    const controller = new AbortController();
    const pending = assembler.assemble({
        goal,
        view,
        control: { signal: controller.signal },
    });
    await new Promise<void>((resolve) => setImmediate(resolve));
    controller.abort();
    resolveRead?.();

    await assert.rejects(
        pending,
        (error: unknown) => error instanceof Error && error.name === "ExecutionAbortedError",
    );
});

function layeredExecutingGoal(committedThroughSequence: number): Goal {
    const goal = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "goal-layered",
        runId: "run-layered",
        promptBundleVersion: 1,
        intent: "layered",
        profile,
    });
    return {
        ...goal,
        state: {
            ...goal.state,
            workflow: {
                phase: "executing",
            },
            run: {
                ...goal.state.run,
                status: "running",
                committedThroughSequence,
            },
        },
    };
}

function completeEvent(
    sequence: number,
    executionUnitId: string,
    summary: string,
): TrajectoryEvent {
    return event(sequence, executionUnitId, {
        type: "decision_received",
        decision: {
            kind: "complete",
            summary,
            evidenceSequences: [],
        },
    });
}

function terminalEvent(
    sequence: number,
    executionUnitId: string,
    summary: string,
): TrajectoryEvent {
    return event(sequence, executionUnitId, {
        type: "run_completed",
        summary,
    });
}

function event(
    sequence: number,
    executionUnitId: string,
    payload: TrajectoryEventDraft["payload"],
): TrajectoryEvent {
    return allocateImmutableEvent({
        goalId: "goal-layered",
        runId: "run-layered",
        phase: "executing",
        executionUnitId,
        eventType: payload.type,
        payload,
    } as TrajectoryEventDraft, sequence, `event-${sequence}`) as TrajectoryEvent;
}

function validWarmEntry() {
    return {
        id: "finding-1",
        kind: "finding" as const,
        summary: "finding",
        status: "active" as const,
        lossy: true as const,
        evidenceSequences: [1],
        firstSequence: 1,
        lastSequence: 1,
        lastAccessedSequence: 1,
        reinforcementCount: 1,
        sourceHash: "sha256:finding",
    };
}

test("已提交的阈值压缩正文按 Epoch 指针进入下一轮分层上下文", async () => {
    const compactionBody = "已验证：登录弹窗改用显式 closeOnOutsideClick；未解决：Safari 全量回归未跑。";
    const switchEvent = event(6, "unit-2", {
        type: "context_epoch_advanced",
        closedEpoch: {
            number: 0,
            conversationStartIndex: 0,
            conversationEndIndexExclusive: 2,
            closedThroughSequence: 5,
        },
        openedEpoch: {
            version: 1,
            number: 1,
            conversationStartIndex: 1,
            openedAtSequence: 6,
            compactionSourceRunId: "run-layered",
        },
        reason: "threshold_compaction",
        compaction: {
            body: compactionBody,
            sourceRunId: "run-layered",
            firstSequence: 1,
            lastSequence: 5,
            eventIds: ["event-1", "event-5"],
        },
    });
    const trajectoryStore = new MemoryTrajectoryStore([switchEvent]);
    const assembler = new TrajectoryModelContextAssembler({
        trajectoryStore,
        policy,
    });
    const base = layeredExecutingGoal(6);
    const goal: Goal = {
        ...base,
        state: {
            ...base.state,
            run: {
                ...base.state.run,
                contextEpoch: {
                    version: 1,
                    number: 1,
                    conversationStartIndex: 1,
                    openedAtSequence: 6,
                    compactionSourceRunId: "run-layered",
                },
            },
        },
    };
    const view = new ModelInferenceProjector().project(goal, [], createEmptyWorkingMemory());

    const assembled = await assembler.assemble({ goal, view });

    assert.equal(assembled.trajectoryContext?.compaction?.body, compactionBody);
    assert.equal(assembled.trajectoryContext?.compaction?.sourceRunId, "run-layered");
    assert.equal(assembled.trajectoryContext?.compaction?.firstSequence, 1);
    assert.equal(assembled.trajectoryContext?.compaction?.lastSequence, 5);
});

function nativeToolEventsForRun(
    runId: string,
    startSequence: number,
    unitId: string,
    callId: string,
    modelCallId: string,
    conversationPosition: number,
    identity: {
        readonly provider: "openai-compatible";
        readonly endpoint: string;
        readonly model: string;
        readonly protocol: "openai-chat";
    },
    settled = true,
): TrajectoryEvent[] {
    const actionId = `act-${callId}`;
    const observation = { kind: "success" as const, output: `from-${runId}`, summary: `Read ${runId}` };
    const mk = (sequence: number, payload: TrajectoryEventDraft["payload"]) => allocateImmutableEvent(
        {
            goalId: "goal-layered",
            runId,
            phase: "executing",
            executionUnitId: unitId,
            eventType: payload.type,
            payload,
        } as TrajectoryEventDraft,
        sequence,
        `${runId}-ev-${sequence}`,
    );
    const list: TrajectoryEvent[] = [
        mk(startSequence, {
            type: "model_response_received",
            stage: "decide",
            form: "tool_calls",
            epochNumber: 0,
            conversationPosition,
            modelCallId,
            message: {
                role: "assistant",
                blocks: [{
                    index: 0,
                    type: "tool_call",
                    callId,
                    toolId: "read_file",
                    argumentsJson: JSON.stringify({ path: `${runId}.ts` }),
                }],
                continuation: { identity },
            },
        }),
        mk(startSequence + 1, {
            type: "decision_received",
            decision: {
                kind: "tool_call",
                action: { actionId, toolId: "read_file", input: { path: `${runId}.ts` } },
            },
        }),
        mk(startSequence + 2, {
            type: "action_staged",
            action: { actionId, toolId: "read_file", input: { path: `${runId}.ts` } },
            approvalStatus: "approved",
        }),
        mk(startSequence + 3, {
            type: "tool_started",
            actionId,
            toolId: "read_file",
            input: { path: `${runId}.ts` },
        }),
    ];
    if (settled) {
        list.push(
            mk(startSequence + 4, {
                type: "tool_finished",
                actionId,
                toolId: "read_file",
                observation,
            }),
            mk(startSequence + 5, {
                type: "observation_recorded",
                actionId,
                observation,
            }),
        );
    }
    return list;
}

test("压缩后保留最近一次完整原生交换并跳过未结算尾部", async () => {
    const identity = {
        provider: "openai-compatible" as const,
        endpoint: "https://api.example.com/v1",
        model: "deepseek-v4",
        protocol: "openai-chat" as const,
    };
    const prior = nativeToolEventsForRun("run-layered", 1, "unit-before", "call-before", "mc-before", 1, identity);
    const switched = event(7, "unit-switch", {
        type: "context_epoch_advanced",
        closedEpoch: { number: 0, conversationStartIndex: 0, conversationEndIndexExclusive: 1, closedThroughSequence: 6 },
        openedEpoch: {
            version: 1, number: 1, conversationStartIndex: 0, openedAtSequence: 7,
            compactionSourceRunId: "run-layered",
        },
        reason: "threshold_compaction",
        compaction: {
            body: "Read source.", sourceRunId: "run-layered", firstSequence: 1, lastSequence: 6,
            eventIds: ["run-layered-ev-1", "run-layered-ev-6"],
        },
    });
    const base = layeredExecutingGoal(7);
    const goal: Goal = {
        ...base,
        state: {
            ...base.state,
            run: {
                ...base.state.run,
                contextEpoch: {
                    version: 1, number: 1, conversationStartIndex: 0, openedAtSequence: 7,
                    compactionSourceRunId: "run-layered",
                },
            },
        },
    };
    const assembler = new TrajectoryModelContextAssembler({
        trajectoryStore: new MemoryTrajectoryStore([...prior, switched]),
        policy,
    });
    const view = new ModelInferenceProjector().project(goal, [], createEmptyWorkingMemory());
    const assembled = await assembler.assemble({ goal, view, nativeConversationIdentity: identity });
    assert.deepEqual(assembled.trajectoryContext?.retainedEpochExchanges?.map(exchange => exchange.modelCallId), ["mc-before"]);
    assert.equal(assembled.trajectoryContext?.hot.some(unit => unit.executionUnitId === "unit-before"), false);
});

test("同 Epoch 跨 Run 组装保留 completed 与 cancelled/failed 的已结算原生交换，忽略未结算尾部", async () => {
    const identity = {
        provider: "openai-compatible" as const,
        endpoint: "https://api.example.com/v1",
        model: "deepseek-v4",
        protocol: "openai-chat" as const,
    };
    const run1Events = nativeToolEventsForRun("run-1", 1, "unit-r1", "call-r1", "mc-r1", 1, identity, true);
    const run2Settled = nativeToolEventsForRun("run-2", 1, "unit-r2-ok", "call-r2-ok", "mc-r2-ok", 3, identity, true);
    const run2Unsettled = nativeToolEventsForRun("run-2", 7, "unit-r2-tail", "call-r2-tail", "mc-r2-tail", 3, identity, false);
    const run3Events = nativeToolEventsForRun("run-layered", 1, "unit-r3", "call-r3", "mc-r3", 5, identity, true);

    const trajectoryStore = new MemoryTrajectoryStore([
        ...run1Events,
        ...run2Settled,
        ...run2Unsettled,
        ...run3Events,
    ]);
    const assembler = new TrajectoryModelContextAssembler({ trajectoryStore, policy });
    const base = layeredExecutingGoal(6);
    const goal: Goal = {
        ...base,
        state: {
            ...base.state,
            completedRuns: [
                { runId: "run-1", status: "completed", stepCount: 1, committedThroughSequence: 6, messageRange: { start: 0, end: 2 } },
                { runId: "run-2", status: "cancelled", stepCount: 1, committedThroughSequence: 10, messageRange: { start: 2, end: 4 } },
            ],
        },
    };
    const view = new ModelInferenceProjector().project(goal, [], createEmptyWorkingMemory());
    const assembled = await assembler.assemble({
        goal,
        view,
        nativeConversationIdentity: identity,
    });

    assert.deepEqual(
        assembled.trajectoryContext?.priorRunExchanges?.map((ex) => ex.modelCallId),
        ["mc-r1", "mc-r2-ok"],
    );
    assert.deepEqual(
        assembled.trajectoryContext?.hot.map((unit) => unit.executionUnitId),
        ["unit-r3"],
    );
});

test("压缩仅保留最近完整交换，后继 Run 继承该交换并切断更早历史", async () => {
    const identity = {
        provider: "openai-compatible" as const,
        endpoint: "https://api.example.com/v1",
        model: "deepseek-v4",
        protocol: "openai-chat" as const,
    };
    const run1Events = nativeToolEventsForRun("run-1", 1, "unit-r1", "call-r1", "mc-r1", 1, identity, true);
    const run2BeforeCompact = nativeToolEventsForRun("run-2", 1, "unit-r2-old", "call-r2-old", "mc-r2-old", 3, identity, true);
    const switchEvent = allocateImmutableEvent({
        goalId: "goal-layered", runId: "run-2", phase: "executing",
        eventType: "context_epoch_advanced",
        payload: {
            type: "context_epoch_advanced",
            closedEpoch: { number: 0, conversationStartIndex: 0, conversationEndIndexExclusive: 1, closedThroughSequence: 6 },
            openedEpoch: { version: 1, number: 1, conversationStartIndex: 0, openedAtSequence: 7,
                compactionSourceRunId: "run-2" },
            reason: "threshold_compaction",
            compaction: { body: "Read source.", sourceRunId: "run-2", firstSequence: 1, lastSequence: 6,
                eventIds: [run2BeforeCompact[0]!.eventId] },
        },
    }, 7) as TrajectoryEvent;
    const run2AfterCompact = nativeToolEventsForRun("run-2", 8, "unit-r2-new", "call-r2-new", "mc-r2-new", 3, identity, true);
    const run3Events = nativeToolEventsForRun("run-layered", 1, "unit-r3", "call-r3", "mc-r3", 5, identity, true);

    const trajectoryStore = new MemoryTrajectoryStore([
        ...run1Events,
        ...run2BeforeCompact,
        switchEvent,
        ...run2AfterCompact,
        ...run3Events,
    ]);
    const assembler = new TrajectoryModelContextAssembler({ trajectoryStore, policy });

    // 场景 A：同 Run 内刚发生 Compact（openedAtSequence = 7）
    const baseSameRun = layeredExecutingGoal(13);
    const sameRunGoal: Goal = {
        ...baseSameRun,
        state: {
            ...baseSameRun.state,
            completedRuns: [
                { runId: "run-1", status: "completed", stepCount: 1, committedThroughSequence: 6, messageRange: { start: 0, end: 2 } },
            ],
            run: {
                ...baseSameRun.state.run,
                id: "run-2",
                committedThroughSequence: 13,
                contextEpoch: {
                    version: 1,
                    number: 1,
                    conversationStartIndex: 0,
                    openedAtSequence: 7,
                    originRunId: "run-2",
                    originOpenedAtSequence: 7,
                    compactionSourceRunId: "run-2",
                },
            },
        },
    };
    const sameRunView = new ModelInferenceProjector().project(sameRunGoal, [], createEmptyWorkingMemory());
    const sameRunAssembled = await assembler.assemble({
        goal: sameRunGoal,
        view: sameRunView,
        nativeConversationIdentity: identity,
    });
    assert.equal(sameRunAssembled.trajectoryContext?.priorRunExchanges, undefined);
    assert.deepEqual(sameRunAssembled.trajectoryContext?.retainedEpochExchanges?.map(ex => ex.modelCallId), ["mc-r2-old"]);
    assert.deepEqual(
        sameRunAssembled.trajectoryContext?.hot.map((u) => u.executionUnitId),
        ["unit-r2-new"],
    );

    // 场景 B：后继 Run 继承 originRunId = "run-2", originOpenedAtSequence = 7
    const baseNextRun = layeredExecutingGoal(6);
    const nextRunGoal: Goal = {
        ...baseNextRun,
        state: {
            ...baseNextRun.state,
            completedRuns: [
                { runId: "run-1", status: "completed", stepCount: 1, committedThroughSequence: 6, messageRange: { start: 0, end: 2 } },
                { runId: "run-2", status: "completed", stepCount: 2, committedThroughSequence: 13, messageRange: { start: 2, end: 4 } },
            ],
            run: {
                ...baseNextRun.state.run,
                contextEpoch: {
                    version: 1,
                    number: 1,
                    conversationStartIndex: 0,
                    openedAtSequence: 0,
                    originRunId: "run-2",
                    originOpenedAtSequence: 7,
                    compactionSourceRunId: "run-2",
                },
            },
        },
    };
    const nextRunView = new ModelInferenceProjector().project(nextRunGoal, [], createEmptyWorkingMemory());
    const nextRunAssembled = await assembler.assemble({
        goal: nextRunGoal,
        view: nextRunView,
        nativeConversationIdentity: identity,
    });
    assert.deepEqual(
        nextRunAssembled.trajectoryContext?.priorRunExchanges?.map((ex) => ex.modelCallId),
        ["mc-r2-old", "mc-r2-new"],
    );
    assert.deepEqual(
        nextRunAssembled.trajectoryContext?.hot.map((u) => u.executionUnitId),
        ["unit-r3"],
    );
});

test("跨 Run 切换模型身份时截断旧 Run 原生交换且不倒灌进当前 Run hot", async () => {
    const modelA = {
        provider: "openai-compatible" as const,
        endpoint: "https://api.example.com/v1",
        model: "model-a",
        protocol: "openai-chat" as const,
    };
    const modelB = {
        provider: "openai-compatible" as const,
        endpoint: "https://api.example.com/v1",
        model: "model-b",
        protocol: "openai-chat" as const,
    };
    const run1Events = nativeToolEventsForRun("run-1", 1, "unit-r1", "call-r1", "mc-r1", 1, modelA, true);
    const run2Events = nativeToolEventsForRun("run-layered", 1, "unit-r2", "call-r2", "mc-r2", 3, modelB, true);

    const trajectoryStore = new MemoryTrajectoryStore([...run1Events, ...run2Events]);
    const assembler = new TrajectoryModelContextAssembler({ trajectoryStore, policy });
    const base = layeredExecutingGoal(6);
    const goal: Goal = {
        ...base,
        state: {
            ...base.state,
            completedRuns: [
                { runId: "run-1", status: "completed", stepCount: 1, committedThroughSequence: 6, messageRange: { start: 0, end: 2 } },
            ],
        },
    };
    const view = new ModelInferenceProjector().project(goal, [], createEmptyWorkingMemory());
    const assembled = await assembler.assemble({
        goal,
        view,
        nativeConversationIdentity: modelB,
    });

    assert.equal(assembled.trajectoryContext?.priorRunExchanges, undefined);
    assert.deepEqual(
        assembled.trajectoryContext?.hot.map((u) => u.executionUnitId),
        ["unit-r2"],
    );
});
