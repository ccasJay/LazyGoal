import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

import { createGoal, DEFAULT_GOAL_MODEL_SELECTION } from "../../runtime/src/domain";
import type { Goal, StepRecord } from "../../runtime/src/domain";
import { createTestToolDefinition, objectInputSchema } from "../../tool-core/test/binding-fixtures";
import { goalSnapshotCodec } from "../../storage/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { buildStepRequest } from "../src/prompt";
import { currentProtocols, currentWorkingMemory, createInMemoryTrajectoryStore } from "../../agent/test/current-fixtures";
import {
    TrajectoryModelContextAssembler,
} from "../../model-context/src/index";
import {
    createModelContextBudgetPolicy,
    DropOldestContextCompactor,
} from "../../context-budget/src/index";
import { testAssistantMessage, testUserMessage } from "../../runtime/test/current-fixtures";
import { readModelMessageText, type LLMRequest } from "../../llm-core/src/index";

const policy = createModelContextBudgetPolicy({ modelInputBudget: 100_000 });
const contextCompactor = new DropOldestContextCompactor();
function sha256(content: string): string {
    return createHash("sha256").update(content).digest("hex");
}

function dynamicSectionText(request: LLMRequest): string {
    return request.messages
        .filter(message => readModelMessageText(message).startsWith("[Dynamic section:"))
        .map(readModelMessageText)
        .join("\n");
}

const profile = {
    id: "profile-test",
    name: "Cache Alignment Agent",
    systemPrompt: "你是一个支持前缀缓存对齐的执行代理。",
    instructions: ["读取环境最新状态", "执行动作并推进任务"],
    toolIds: ["navigate_to"],
};

const tools = [
    createTestToolDefinition("navigate_to", objectInputSchema({ location: { type: "string" } }), {
        description: "移动到指定目标位置",
        isReadOnly: false,
    }),
];

function createExecutingGoal(options: {
    readonly stepCount?: number;
    readonly lastStep?: StepRecord;
    readonly workflow?: Goal["state"]["workflow"];
} = {}): Goal {
    const goal = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        promptBundleVersion: 1,
        id: "goal-cache-test",
        intent: "完成前缀对齐验证",
        profile,
        runId: "run-cache-1",
        messages: [
            testUserMessage("请帮我验证前缀缓存对齐"),
            testAssistantMessage("好的，我已经规划完毕，正在开始执行任务。", { profileId: profile.id }),
        ],
        maxSteps: 50,
    });

    return {
        ...goal,
        state: {
            ...goal.state,
            workflow: options.workflow ?? {
                phase: "executing",
            },
            run: {
                ...goal.state.run,
                status: "running",
                stepCount: options.stepCount ?? 0,
                ...(options.lastStep === undefined ? {} : { lastStep: options.lastStep }),            },
        },
    };
}

test("同一 Goal 在 Executing 阶段连续执行 10 步，Goal-stable 根前缀 SHA-256 100% 完全相同", async () => {
    const renderer = await createDefaultPromptBundleRenderer();
    const hashes: string[] = [];

    for (let step = 1; step <= 10; step++) {
        const previousStep: StepRecord = {
            kind: "action",
            action: {
                actionId: `action-${step - 1}`,
                toolId: "navigate_to",
                input: { location: `loc_${step}` },
            },
            observation: {
                kind: "success",
                output: { text: `成功到达 loc_${step}` },
                summary: `到达 loc_${step}`,
            },
        };
        const goal = createExecutingGoal({ stepCount: step, lastStep: previousStep });

        const trajectoryStore = createInMemoryTrajectoryStore();
        const assembler = new TrajectoryModelContextAssembler({ trajectoryStore, policy });

        const { request } = await buildStepRequest(
            goal,
            tools,
            renderer,
            contextCompactor,
            undefined,
            currentWorkingMemory,
            assembler,
        );

        const systemMessage = request.messages[0]!;
        assert.equal(systemMessage.role, "system");
        assert.deepEqual(request.promptCacheBreakpoints, [{ after: "system" }]);
        const dynamicText = dynamicSectionText(request);

        hashes.push(sha256(readModelMessageText(systemMessage)));
    }

    assert.equal(hashes.length, 10);
    const expectedHash = hashes[0]!;
    for (const hash of hashes) {
        assert.equal(hash, expectedHash, "每一步的 Goal-stable 根前缀 SHA-256 必须完全相同");
    }
});

test("同一 Epoch 内连续执行多步，Epoch-stable 会话前缀 SHA-256 100% 完全相同", async () => {
    const renderer = await createDefaultPromptBundleRenderer();
    const hashes: string[] = [];

    for (let step = 1; step <= 5; step++) {
        const goal = createExecutingGoal({ stepCount: step });
        const trajectoryStore = createInMemoryTrajectoryStore();
        const assembler = new TrajectoryModelContextAssembler({ trajectoryStore, policy });

        const { request } = await buildStepRequest(
            goal,
            tools,
            renderer,
            contextCompactor,
            undefined,
            currentWorkingMemory,
            assembler,
        );

        // Conversation 保留原始消息顺序，动态 section 位于其后。
        const conversationMessages = request.messages.slice(1, 1 + goal.state.messages.length);
        assert.equal(conversationMessages.length, goal.state.messages.length);
        hashes.push(sha256(JSON.stringify(conversationMessages)));
    }

    assert.equal(hashes.length, 5);
    const expectedHash = hashes[0]!;
    for (const hash of hashes) {
        assert.equal(hash, expectedHash, "同一 Epoch 内的 Conversation 前缀必须完全一致");
    }
});

test("尾部 Step-dynamic 控制消息精简为纯增量，彻底剥离 intent、task、budget 与静态 contextEpoch", async () => {
    const renderer = await createDefaultPromptBundleRenderer();
    const goal = createExecutingGoal({ stepCount: 3 });
    const trajectoryStore = createInMemoryTrajectoryStore();
    const assembler = new TrajectoryModelContextAssembler({ trajectoryStore, policy });

    const { request } = await buildStepRequest(
        goal,
        tools,
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        assembler,
    );

    const lastMessage = request.messages.at(-1)!;
    assert.equal(lastMessage.role, "user");
    const payload = JSON.parse(lastMessage.content);

    assert.equal(payload.phase, "executing");
    assert.equal(payload.execution.stepCount, 3);
    assert.equal("intent" in payload, false, "不能在尾部重复序列化 intent");
    assert.equal("task" in payload, false, "不能在尾部重复序列化 task");
    assert.equal("contextEpoch" in payload, false, "不能在尾部序列化静态 contextEpoch");
    assert.match(payload.responseShapeGuide, /Call exactly one declared tool/);
    if (payload.trajectoryContext) {
        assert.equal("budget" in payload.trajectoryContext, false, "不能在尾部泄露内部 budget 报告");
    }
});

test("工具调用指令仅进入尾部动态消息，Goal-stable 与 Epoch-stable 前缀完全保持固定", async () => {
    const renderer = await createDefaultPromptBundleRenderer();
    const goalHashes: string[] = [];
    const epochHashes: string[] = [];

    for (let step = 1; step <= 5; step++) {
        const goal = createExecutingGoal({ stepCount: step });
        const trajectoryStore = createInMemoryTrajectoryStore();
        const assembler = new TrajectoryModelContextAssembler({ trajectoryStore, policy });

        const { request } = await buildStepRequest(
            goal,
            tools,
            renderer,
            contextCompactor,
            undefined,
            currentWorkingMemory,
            assembler,
            undefined,
            undefined,
        );

        // 1. Goal-stable 根前缀 (system 消息)
        goalHashes.push(sha256(readModelMessageText(request.messages[0]!)));

        // 2. Epoch-stable 会话前缀
        const conversationMessages = request.messages.slice(1, 1 + goal.state.messages.length);
        epochHashes.push(sha256(JSON.stringify(conversationMessages)));

        // 3. 尾部动态控制消息
        const lastMessage = request.messages.at(-1)!;
        assert.equal(lastMessage.role, "user");
        const payload = JSON.parse(readModelMessageText(lastMessage));
        assert.equal(typeof payload.responseShapeGuide, "string");
        assert.match(payload.responseShapeGuide, /Call exactly one declared tool/);
        assert.doesNotMatch(payload.responseShapeGuide, /Respond with a JSON object|"result"/);
    }

    // 验证前缀稳定完全一致
    assert.equal(goalHashes.length, 5);
    const expectedGoalHash = goalHashes[0]!;
    for (const h of goalHashes) {
        assert.equal(h, expectedGoalHash, "prompt_only 模式下 Goal-stable 根前缀 SHA-256 必须 100% 完全相同");
    }

    assert.equal(epochHashes.length, 5);
    const expectedEpochHash = epochHashes[0]!;
    for (const h of epochHashes) {
        assert.equal(h, expectedEpochHash, "prompt_only 模式下 Epoch-stable 会话前缀 SHA-256 必须 100% 完全相同");
    }
});

test("从已持久化的 Goal Snapshot 恢复后生成的 LLM 请求完全幂等", async () => {
    const renderer = await createDefaultPromptBundleRenderer();
    const lastStep: StepRecord = {
        kind: "action",
        action: {
            actionId: "act_prev",
            toolId: "navigate_to",
            input: { location: "checkpoint_room" },
        },
        observation: {
            kind: "success",
            output: { text: "已进入检查点房间" },
            summary: "到达检查点房间",
        },
    };
    const originalGoal = createExecutingGoal({ stepCount: 5, lastStep });

    const trajectoryStore = createInMemoryTrajectoryStore();
    const assembler = new TrajectoryModelContextAssembler({ trajectoryStore, policy });

    // 恢复前构建请求
    const planBefore = await buildStepRequest(
        originalGoal,
        tools,
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        assembler,
    );

    // 模拟持久化到 Snapshot 并从 Snapshot 恢复
    const snapshot = goalSnapshotCodec.encode(originalGoal);
    const restoredGoal = goalSnapshotCodec.decode(snapshot);

    // 恢复后构建请求
    const planAfter = await buildStepRequest(
        restoredGoal,
        tools,
        renderer,
        contextCompactor,
        undefined,
        currentWorkingMemory,
        assembler,
    );

    // 断言请求消息完全相同且逐字节幂等
    assert.deepStrictEqual(planBefore.request.messages, planAfter.request.messages);
    assert.equal(planBefore.bundle.name, planAfter.bundle.name);
});

