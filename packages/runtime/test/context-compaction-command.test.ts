import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    createStepExecutor,
    Runner,
    type ContextCompactionInput,
    type Goal,
} from "../src/index";
import { JsonFileGoalStore, JsonFileTrajectoryStore } from "../../storage/src/index";
import {
    currentProtocols,
    testAssistantMessage,
    testUserMessage,
} from "./current-fixtures";

const GOAL_ID = "goal-command-compaction";
const RUN_ID = "run-command-compaction";

function goalWithHistory(): Goal {
    const base = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: GOAL_ID,
        runId: RUN_ID,
        intent: "修复登录回归",
        promptBundleVersion: 1,
        profile: { id: "profile", systemPrompt: "system", instructions: [], toolIds: [] },
    });
    const messages = [
        testUserMessage("first request", { goal: base, position: { afterSequence: 0, order: 0 } }),
        testAssistantMessage("first answer", { goal: base, position: { afterSequence: 0, order: 1 } }),
        testUserMessage("second request", { goal: base, position: { afterSequence: 0, order: 2 } }),
        testAssistantMessage("second answer", { goal: base, position: { afterSequence: 0, order: 3 } }),
        testUserMessage("third request", { goal: base, position: { afterSequence: 0, order: 4 } }),
        testAssistantMessage("third answer", { goal: base, position: { afterSequence: 0, order: 5 } }),
        testUserMessage("fourth request", { goal: base, position: { afterSequence: 0, order: 6 } }),
        testAssistantMessage("fourth answer", { goal: base, position: { afterSequence: 0, order: 7 } }),
    ];
    return {
        ...base,
        state: {
            ...base.state,
            messages,
            run: { ...base.state.run, status: "running" as const, stepCount: 0 },
        },
    };
}

test("命令整理忽略阈值，并在同一 Epoch 上重复触发时给出反馈", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-command-compaction-"));
    try {
        const store = new JsonFileGoalStore(join(directory, "goals"));
        const trajectoryStore = new JsonFileTrajectoryStore(join(directory, "goals"));
        await store.save(goalWithHistory());
        const calls: ContextCompactionInput[] = [];
        let occupancyReads = 0;
        const runner = new Runner({
            store,
            trajectoryStore,
            executor: createStepExecutor(
                async () => ({ kind: "wait", reason: "等待外部输入" }),
            ),
            contextCompaction: {
                readOccupancy: async () => {
                    occupancyReads += 1;
                    return { occupiedTokens: 1, capacityTokens: 100_000, thresholdPercent: 80 };
                },
                compact: async (input) => {
                    calls.push(input);
                    return "已验证：登录回归来自过期的 dialog 关闭逻辑。";
                },
            },
        });

        // 先让 Run 到达可切换边界并写入已提交轨迹，再执行用户命令。
        const ran = await runner.run({ goalId: GOAL_ID, runId: RUN_ID });
        assert.equal(ran.ok, true);
        const messageCountBefore = (await store.restore(GOAL_ID))!.state.messages.length;
        const first = await runner.compactContextNow({ goalId: GOAL_ID, runId: RUN_ID });
        assert.equal(first.kind, "compacted");
        assert.equal(occupancyReads, 1, "只有阈值调度读取占用，命令整理不读取");

        const afterFirst = await store.restore(GOAL_ID);
        const messageCount = afterFirst!.state.messages.length;
        assert.equal(afterFirst!.state.run.contextEpoch.number, 1);
        assert.equal(messageCount, messageCountBefore, "命令不得写入对话");

        const second = await runner.compactContextNow({ goalId: GOAL_ID, runId: RUN_ID });
        assert.equal(second.kind, "unavailable");
        assert.equal(second.kind === "unavailable" ? second.reason : undefined, "empty_window");
        assert.equal(calls.length, 1, "同一 Epoch 第二次触发不得重复提炼");

        const afterSecond = await store.restore(GOAL_ID);
        assert.equal(afterSecond!.state.run.contextEpoch.number, 1);
        assert.equal(afterSecond!.state.messages.length, messageCount);

        const events = await trajectoryStore.read({ goalId: GOAL_ID, runId: RUN_ID });
        assert.equal(events.filter((event) => event.eventType === "context_epoch_advanced").length, 1);
        const advanced = events.find((event) => event.eventType === "context_epoch_advanced");
        assert.equal(
            advanced?.eventType === "context_epoch_advanced" ? advanced.payload.reason : undefined,
            "command_compaction",
        );
        assert.equal(
            afterFirst!.state.run.contextEpoch.openedAtSequence,
            advanced!.sequence,
            "openedAtSequence 应严格对齐 context_epoch_advanced 的真实落盘序号",
        );
        assert.equal(
            afterFirst!.state.run.contextEpoch.originOpenedAtSequence,
            advanced!.sequence,
            "originOpenedAtSequence 应严格对齐 context_epoch_advanced 的真实落盘序号",
        );
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("命令整理的 Run 身份必须与当前 Run 一致", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-command-compaction-"));
    try {
        const store = new JsonFileGoalStore(join(directory, "goals"));
        const trajectoryStore = new JsonFileTrajectoryStore(join(directory, "goals"));
        await store.save(goalWithHistory());
        const runner = new Runner({
            store,
            trajectoryStore,
            executor: createStepExecutor(
                async () => ({ kind: "wait", reason: "等待外部输入" }),
            ),
            contextCompaction: {
                readOccupancy: async () => null,
                compact: async () => "unused",
            },
        });

        const outcome = await runner.compactContextNow({ goalId: GOAL_ID, runId: "run-other" });
        assert.equal(outcome.kind, "unavailable");
        assert.equal(outcome.kind === "unavailable" ? outcome.reason : undefined, "run_mismatch");
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("常规多轮对话下跨 Run 存在大工具观测时，命令压缩按总移出体积判定缩减", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-command-compaction-tools-"));
    try {
        const store = new JsonFileGoalStore(join(directory, "goals"));
        const trajectoryStore = new JsonFileTrajectoryStore(join(directory, "goals"));
        const base = goalWithHistory();
        const priorRunId = "run-prior-tools";
        await trajectoryStore.append({
            goalId: GOAL_ID,
            runId: priorRunId,
            phase: "executing",
            executionUnitId: "unit-prior-1",
            eventType: "observation_recorded",
            payload: {
                type: "observation_recorded",
                actionId: "act-read-prior",
                observation: {
                    kind: "success",
                    output: "Z".repeat(5000),
                    summary: "Read lines 1-128 of context-epoch.ts (EOF).",
                },
            },
        });
        const seeded: Goal = {
            ...base,
            state: {
                ...base.state,
                completedRuns: [{
                    runId: priorRunId,
                    status: "completed",
                    stepCount: 1,
                    committedThroughSequence: 1,
                    messageRange: { start: 0, end: 2 },
                }],
            },
        };
        await store.save(seeded);
        const runner = new Runner({
            store,
            trajectoryStore,
            executor: createStepExecutor(
                async () => ({ kind: "wait", reason: "等待外部输入" }),
            ),
            contextCompaction: {
                readOccupancy: async () => null,
                compact: async () => "Summary longer than the short dialogue transcript: ".repeat(10),
            },
        });
        await runner.run({ goalId: GOAL_ID, runId: RUN_ID });
        const outcome = await runner.compactContextNow({ goalId: GOAL_ID, runId: RUN_ID });
        assert.equal(outcome.kind, "compacted");
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("连续两次整理跨磁盘重建传递累计摘要，下一次真实推理不重放已归档原文", async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-rolling-epoch-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const seed = goalWithHistory();
    const messages = [...seed.state.messages];
    messages[0] = testUserMessage("Use blue for selection; the store is read-only. RAW-FIRST-ONLY.", { goal: seed, position: { afterSequence: 0, order: 0 } });
    messages[4] = testUserMessage("Keep the narrow layout. RAW-THIRD-ONLY.", { goal: seed, position: { afterSequence: 0, order: 4 } });
    const inputs: ContextCompactionInput[] = [];
    const restoreRuntime = () => {
        const store = new JsonFileGoalStore(directory), trajectoryStore = new JsonFileTrajectoryStore(directory);
        const runner = new Runner({ store, trajectoryStore, executor: createStepExecutor(async () => ({ kind: "wait", reason: "idle" })),
            contextCompaction: { readOccupancy: async () => null, compact: async input => {
                inputs.push(input);
                const remembered = input.previousSummary ?? "";
                const blue = /blue for selection; the store is read-only/.test(input.evictedTranscript) ? "blue / read-only." : remembered;
                return /narrow layout/.test(input.evictedTranscript) ? blue + " narrow." : blue;
            } },
        });
        return { store, trajectoryStore, runner };
    };
    const first = restoreRuntime();
    await first.store.save({ ...seed, state: { ...seed.state, messages } });
    await first.runner.run({ goalId: GOAL_ID, runId: RUN_ID });
    assert.equal((await first.runner.compactContextNow({ goalId: GOAL_ID, runId: RUN_ID })).kind, "compacted");
    assert.equal(inputs[0]?.previousSummary, undefined);
    const recent = (await first.store.restore(GOAL_ID))!;
    const extra = ["fifth follow-up", "sixth follow-up"].map((body, order) =>
        testUserMessage(body, { goal: recent, position: { afterSequence: recent.state.run.committedThroughSequence, order } }));
    await first.store.save({ ...recent, state: { ...recent.state, messages: [...recent.state.messages, ...extra] } });
    const second = restoreRuntime();
    assert.equal((await second.runner.compactContextNow({ goalId: GOAL_ID, runId: RUN_ID })).kind, "compacted");
    assert.equal(inputs[1]?.previousSummary, "blue / read-only.");
    assert.doesNotMatch(inputs[1]!.evictedTranscript, /RAW-FIRST-ONLY|blue \/ read-only/u);
    assert.match(inputs[1]!.evictedTranscript, /RAW-THIRD-ONLY/u);
    const third = restoreRuntime();
    const restored = (await third.store.restore(GOAL_ID))!;
    assert.equal(restored.state.run.contextEpoch.number, 2);
    assert.match(JSON.stringify(restored.state.messages), /RAW-FIRST-ONLY/);
    const { createDefaultPromptBundleRenderer } = await import("../../prompt-bundle/src/index");
    const { createModelContextBudgetPolicy, DropOldestContextCompactor } = await import("../../context-budget/src/index");
    const { TrajectoryModelContextAssembler } = await import("../../model-context/src/index");
    const { buildStepRequest } = await import("../../model-request/src/index");
    const goal: Goal = { ...restored, state: { ...restored.state, run: { ...restored.state.run, status: "running" }, workflow: { phase: "executing" } } };
    const { createEmptyWorkingMemory } = await import("../../working-memory/src/index");
    const plan = await buildStepRequest(goal, [], await createDefaultPromptBundleRenderer(), new DropOldestContextCompactor(), undefined, createEmptyWorkingMemory(),
        new TrajectoryModelContextAssembler({ trajectoryStore: third.trajectoryStore, policy: createModelContextBudgetPolicy({ modelInputBudget: 200_000 }) }));
    const wire = JSON.stringify(plan.request);
    assert.equal(wire.match(/blue \/ read-only\. narrow\./g)?.length, 1);
    assert.doesNotMatch(wire, /RAW-FIRST-ONLY|RAW-THIRD-ONLY/u);
});
