import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal,
    createRun,
    isContextRetrievalProtocol,
    isRunEnded,
    RUN_END_STATUSES,
} from "../src/index";
import type { AgentProfile, GoalMessage, RunState } from "../src/index";
import { resolveWaitingFor } from "../src/domain";
import { testAssistantMessage, testUserMessage } from "./current-fixtures";


const profile: AgentProfile = {
    id: "profile-1",
    systemPrompt: "You are a focused coding agent.",
    instructions: ["完成目标"],
    toolIds: ["read"],
};

const messages: GoalMessage[] = [
    testUserMessage("补充上下文"),
    testAssistantMessage("我会继续确认", { profileId: "profile-1" }),
];

const currentProtocols = {
    memoryProtocol: { kind: "structured" as const, version: 1 as const },
    modelContextProtocol: { kind: "trajectory-layered" as const, version: 1 as const },
    contextRetrievalProtocol: { kind: "bm25-lite" as const, version: 1 as const },
};

test("Run end states identify only lifecycle-complete statuses", () => {
    assert.deepEqual(RUN_END_STATUSES, ["completed", "failed", "cancelled"]);
    assert.equal(isRunEnded("completed"), true);
    assert.equal(isRunEnded("failed"), true);
    assert.equal(isRunEnded("cancelled"), true);
    assert.equal(isRunEnded("created"), false);
    assert.equal(isRunEnded("running"), false);
    assert.equal(isRunEnded("waiting"), false);
});

test("createGoal creates an initial executing snapshot with independent IDs", () => {
    const goal = createGoal({
        ...currentProtocols,
        id: "goal-1",
        intent: "完成最小 Runtime",
        promptBundleVersion: 1,
        profile,
        messages,
        runId: "run-1",
    });

    assert.deepEqual(goal, {
        id: "goal-1",
        definition: {
            intent: "完成最小 Runtime",
            promptBundleVersion: 1,
            ...currentProtocols,
            profile,
            executionPolicy: { maxSteps: 0 },
        },
        state: {
            workflow: {
                phase: "executing",
            },
            messages: [
                {
                    role: "user",
                    content: "完成最小 Runtime",
                    messageId: "msg-intent-goal-1",
                    runId: "run-1",
                    position: { afterSequence: 0, order: 0 },
                    source: { kind: "goal_intent", goalId: "goal-1" },
                },
                {
                    role: "user",
                    content: "补充上下文",
                    messageId: messages[0]!.messageId,
                    runId: "run-1",
                    position: { afterSequence: 0, order: 1 },
                    source: messages[0]!.source,
                },
                {
                    role: "assistant",
                    assistant: { profileId: "profile-1" },
                    content: "我会继续确认",
                    messageId: messages[1]!.messageId,
                    runId: "run-1",
                    position: { afterSequence: 0, order: 2 },
                    purpose: "process",
                    source: messages[1]!.source,
                },
            ],
            run: {
                id: "run-1",
                status: "created",
                stepCount: 0,
                exposedToolIds: [],
                committedThroughSequence: 0,
                contextEpoch: {
                    version: 1,
                    number: 0,
                    conversationStartIndex: 0,
                    openedAtSequence: 0,
                },
            },
            completedRuns: [],
        },
    });
    assert.equal(goal.state.modelSelection, undefined, "a Goal created without a model keeps no selection");
    assert.notEqual(goal.id, goal.state.run.id);
    assert.equal(goal.state.workflow.phase, "executing");
    assert.equal(goal.state.run.stepCount, 0);
    assert.equal(goal.state.run.lastStep, undefined);
});

test("createGoal isolates frozen definition and real messages from input mutation", () => {
    const mutableProfile = {
        ...profile,
        instructions: ["原始指令"],
        toolIds: ["read"],
    };
    const mutableMessages: GoalMessage[] = [
        testUserMessage("原始消息"),
    ];
    const originalMessage = mutableMessages[0]!;
    const goal = createGoal({
        ...currentProtocols,
        id: "goal-2",
        intent: "原始意图",
        promptBundleVersion: 1,
        profile: mutableProfile,
        messages: mutableMessages,
        runId: "run-2",
        maxSteps: 5,
    });

    mutableProfile.instructions[0] = "修改后的指令";
    mutableProfile.toolIds.push("write");
    mutableMessages[0] = testUserMessage("修改后的消息");

    assert.deepEqual(goal.definition.profile.instructions, ["原始指令"]);
    assert.deepEqual(goal.definition.profile.toolIds, ["read"]);
    assert.deepEqual(goal.definition.executionPolicy, { maxSteps: 5 });
    assert.deepEqual(goal.state.messages, [
        {
            role: "user",
            content: "原始意图",
            messageId: "msg-intent-goal-2",
            runId: "run-2",
            position: { afterSequence: 0, order: 0 },
            source: { kind: "goal_intent", goalId: "goal-2" },
        },
        {
            ...originalMessage,
            runId: "run-2",
            position: { afterSequence: 0, order: 1 },
        },
    ]);
});

test("createGoal initializes an executing workflow without initial task", () => {
    const goal = createGoal({
        ...currentProtocols,
        id: "goal-3",
        intent: "先准备再执行",
        promptBundleVersion: 1,
        profile,
        runId: "run-3",
    });

    assert.equal(goal.state.workflow.phase, "executing");
    assert.deepEqual(goal.state.run, createRun("run-3"));
});

test("createGoal accepts zero or a positive maxSteps and rejects invalid values", () => {
    assert.equal(createGoal({
        ...currentProtocols,
        id: "goal-unlimited",
        intent: "无限执行",
        promptBundleVersion: 1,
        profile,
        runId: "run-unlimited",
    }).definition.executionPolicy.maxSteps, 0);

    for (const maxSteps of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
        assert.throws(
            () => createGoal({
                ...currentProtocols,
                id: "goal-invalid",
                intent: "非法预算",
                promptBundleVersion: 1,
                profile,
                runId: "run-invalid",
                maxSteps,
            }),
            /maxSteps/i,
        );
    }
});

test("createGoal freezes request and time budgets and rejects invalid optional limits", () => {
    const goal = createGoal({
        ...currentProtocols,
        id: "goal-budget-policy",
        intent: "多维预算",
        promptBundleVersion: 1,
        profile,
        runId: "run-budget-policy",
        maxSteps: 7,
        maxModelRequests: 24,
        timeoutMs: 900_000,
    });
    assert.deepEqual(goal.definition.executionPolicy, {
        maxSteps: 7,
        maxModelRequests: 24,
        timeoutMs: 900_000,
    });

    for (const [input, pattern] of [
        [{ maxModelRequests: 0 }, /maxModelRequests/i],
        [{ maxModelRequests: -1 }, /maxModelRequests/i],
        [{ maxModelRequests: 1.5 }, /maxModelRequests/i],
        [{ timeoutMs: 0 }, /timeoutMs/i],
        [{ timeoutMs: -5 }, /timeoutMs/i],
        [{ timeoutMs: Number.POSITIVE_INFINITY }, /timeoutMs/i],
    ] as const) {
        assert.throws(
            () => createGoal({
                ...currentProtocols,
                id: "goal-invalid-budget",
                intent: "非法预算",
                promptBundleVersion: 1,
                profile,
                runId: "run-invalid-budget",
                ...input,
            }),
            pattern,
        );
    }
});

test("a complete Goal with a frozen Prompt Bundle version supports a JSON round-trip", () => {
    const goal = createGoal({
        ...currentProtocols,
        id: "goal-4",
        intent: "验证序列化",
        promptBundleVersion: 1,
        profile,
        messages,
        runId: "run-4",
    });

    assert.deepEqual(JSON.parse(JSON.stringify(goal)), goal);
});

test("resolveWaitingFor derives all supported waiting reasons from Run state", () => {
    const askUserRun: RunState = {
        ...createRun("run-waiting-ask-user"),
        status: "waiting",
        pendingInteraction: {
            kind: "ask_user",
            requestId: "question-1",
            questions: [],
        },
    };
    const actionApprovalRun: RunState = {
        ...createRun("run-waiting-action-approval"),
        status: "waiting",
        pendingAction: {
            action: { actionId: "action-1", toolId: "read", input: {} },
            status: "awaiting_approval",
        },
    };
    const actionRecoveryRun: RunState = {
        ...createRun("run-waiting-action-recovery"),
        status: "waiting",
        pendingAction: {
            action: { actionId: "action-2", toolId: "read", input: {} },
            status: "outcome_unknown",
            recoveryRef: "recovery-1",
        },
    };
    const blockedRun: RunState = {
        ...createRun("run-waiting-blocked"),
        status: "waiting",
        lastStep: {
            kind: "decision",
            result: { kind: "wait", reason: "需要外部确认" },
        },
    };

    assert.equal(resolveWaitingFor(askUserRun), "ask_user");
    assert.equal(resolveWaitingFor(actionApprovalRun), "action_approval");
    assert.equal(resolveWaitingFor(actionRecoveryRun), "action_recovery");
    assert.equal(resolveWaitingFor(blockedRun), "blocked");
});

test("createRun creates a deterministic core RunState", () => {
    assert.deepEqual(createRun("run-5"), {
        id: "run-5",
        status: "created",
        stepCount: 0,
        exposedToolIds: [],
        committedThroughSequence: 0,
        contextEpoch: {
            version: 1,
            number: 0,
            conversationStartIndex: 0,
            openedAtSequence: 0,
        },
    });
});

test("Goal 只接受唯一当前协议组合", () => {
    const goal = createGoal({
        ...currentProtocols,
        id: "goal-retrieval-bm25",
        intent: "显式检索协议",
        promptBundleVersion: 1,
        profile,
        runId: "run-retrieval-bm25",
    });
    assert.deepEqual(goal.definition.contextRetrievalProtocol, {
        kind: "bm25-lite",
        version: 1,
    });
    assert.equal(isContextRetrievalProtocol({ kind: "bm25-lite", version: 1 }), true);
    assert.equal(
        isContextRetrievalProtocol({ kind: "bm25-lite", version: 1, extra: true }),
        false,
    );
    assert.throws(() => createGoal({
        ...currentProtocols,
        id: "goal-old-bundle",
        intent: "旧 Bundle",
        promptBundleVersion: 5 as never,
        profile,
        runId: "run-old-bundle",
    }), /promptBundleVersion/);
    assert.throws(() => createGoal({
        ...currentProtocols,
        id: "goal-old-memory",
        intent: "旧 Memory",
        promptBundleVersion: 1,
        memoryProtocol: { kind: "checkpoint", version: 1 } as never,
        profile,
        runId: "run-old-memory",
    }), /protocols/);
});

test("createGoal incorporates and isolates explicit modelSelection", () => {
    const customSelection = {
        provider: "opencode-go",
        modelId: "minimax-m3.1-flash-free" as const,
        protocol: "chat-completions" as const,
        contextWindowTokens: 1_000_000,
        maxOutputTokens: 524_288,
        inputEstimator: { kind: "token-encoding" as const, encoding: "cl100k_base" as const },
    };

    const goal = createGoal({
        ...currentProtocols,
        id: "goal-custom-model",
        intent: "自定义模型选择测试",
        promptBundleVersion: 1,
        profile,
        runId: "run-custom-model",
        modelSelection: customSelection,
    });

    assert.deepEqual(goal.state.modelSelection, customSelection);
    assert.notEqual(goal.state.modelSelection, customSelection);
});
