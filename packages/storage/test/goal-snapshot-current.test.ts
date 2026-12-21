import assert from "node:assert/strict";
import {
    mkdtemp,
    readFile,
    rm,
    writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    transition,
    type AgentProfile,
    type Goal,
} from "../../runtime/src/index";
import { currentProtocols } from "../../runtime/test/current-fixtures";
import {
    GoalSnapshotProtocolError,
    goalSnapshotCodec,
    goalSnapshotPath,
    JsonFileGoalStore,
} from "../src/index";

const profile: AgentProfile = {
    id: "profile-current",
    systemPrompt: "You are a focused coding agent.",
    instructions: ["检查输入"],
    toolIds: [],
};

function createCurrentGoal(): Goal {
    return createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "goal-current-version",
        intent: "验证当前快照协议",
        promptBundleVersion: 1,
        profile,
        runId: "run-current-version",
    });
}

function assertProtocolError(error: unknown): boolean {
    assert.ok(error instanceof GoalSnapshotProtocolError);
    return true;
}

function snapshotPath(directory: string, goalId: string): string {
    return goalSnapshotPath(directory, goalId);
}

test("snapshot roundtrips valid Skill identity without local paths and rejects invalid bindings", () => {
    const current = createCurrentGoal();
    const valid = { id: "global:review", version: "b".repeat(64), source: "agent" as const };
    const encoded = goalSnapshotCodec.encode({ ...current, state: { ...current.state, activeSkill: valid } });
    assert.deepEqual(goalSnapshotCodec.decode(encoded).state.activeSkill, valid);
    for (const invalid of [{ ...valid, id: "project:../review" }, { ...valid, version: "latest" },
        { ...valid, source: "host" }, { ...valid, body: "not stored" }]) {
        assert.throws(() => goalSnapshotCodec.decode({ ...encoded, state: { ...encoded.state, activeSkill: invalid } }));
    }
});

test("budget policy, persisted usage and budget stop reasons round-trip through the current snapshot", () => {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "goal-budget-snapshot",
        intent: "验证预算快照编解码",
        promptBundleVersion: 1,
        profile,
        runId: "run-budget-snapshot",
        maxSteps: 5,
        maxModelRequests: 24,
        timeoutMs: 900_000,
    });
    const started = transition(created.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    if (!started.ok) return;
    const failed = transition(started.state, { kind: "budget_exhausted", reason: "time_limit_exceeded" });
    assert.equal(failed.ok, true);
    if (!failed.ok) return;
    const goal: Goal = {
        ...created,
        state: {
            ...created.state,
            run: {
                ...failed.state,
                executionBudgetUsage: { modelRequests: 3, elapsedMs: 900_001 },
            },
        },
    };
    const decoded = goalSnapshotCodec.decode(goalSnapshotCodec.encode(goal));
    assert.deepEqual(decoded.definition.executionPolicy, {
        maxSteps: 5,
        maxModelRequests: 24,
        timeoutMs: 900_000,
    });
    assert.deepEqual(decoded.state.run.executionBudgetUsage, { modelRequests: 3, elapsedMs: 900_001 });
    assert.deepEqual(decoded.state.run.stopReason, { kind: "time_limit_exceeded" });

    const encoded = goalSnapshotCodec.encode(goal);
    const invalidPolicy = structuredClone(encoded) as unknown as {
        definition: { executionPolicy: Record<string, unknown> };
    };
    invalidPolicy.definition.executionPolicy.maxModelRequests = 0;
    assert.throws(() => goalSnapshotCodec.decode(invalidPolicy), assertProtocolError);
});

test("historical Goal Snapshot versions are rejected without mutation", () => {
    const encoded = goalSnapshotCodec.encode(createCurrentGoal());

    for (const schemaVersion of [5, 6, 7, 8, 9, 10, 11]) {
        const historical = structuredClone({
            ...encoded,
            metadata: { schemaVersion },
        });
        const beforeDecode = structuredClone(historical);

        assert.throws(
            () => goalSnapshotCodec.decode(historical),
            assertProtocolError,
        );
        assert.deepEqual(historical, beforeDecode);
    }
});

test("JsonFileGoalStore rejects a historical Snapshot without migration or write-back", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-current-snapshot-"));

    try {
        const goal = createCurrentGoal();
        const store = new JsonFileGoalStore(directory);
        await store.save(goal);

        const path = snapshotPath(directory, goal.id);
        const current = JSON.parse(await readFile(path, "utf8")) as Record<string, unknown>;
        const historical = {
            ...current,
            metadata: { schemaVersion: 8 },
        };
        await writeFile(path, `${JSON.stringify(historical)}\n`, "utf8");
        const beforeRestore = await readFile(path, "utf8");

        await assert.rejects(store.restore(goal.id), assertProtocolError);
        assert.equal(await readFile(path, "utf8"), beforeRestore);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("GoalSnapshotCodec: 编码与解码严格保持 GoalModelSelection 描述，且序列化不含凭据", () => {
    const customSelection = {
        provider: "openai",
        name: "mistral",
        modelId: "mistral-large-latest" as const,
        protocol: "chat-completions" as const,
        contextWindowTokens: 128_000,
        maxOutputTokens: 8192,
        reasoningEffort: "max" as const,
        reasoningEfforts: ["high", "max"] as const,
        inputEstimator: { kind: "token-encoding" as const, encoding: "cl100k_base" as const },
    };

    const goal = createGoal({
        ...currentProtocols,
        id: "goal-model-selection-test",
        intent: "验证模型选择编解码",
        promptBundleVersion: 1,
        profile,
        runId: "run-model-selection-test",
        modelSelection: customSelection,
    });

    const encoded = goalSnapshotCodec.encode(goal);
    assert.equal(encoded.metadata.schemaVersion, 1);
    assert.deepEqual(encoded.state.modelSelection, customSelection);
    assert.deepEqual(
        [
            encoded.state.modelSelection.provider,
            encoded.state.modelSelection.name,
            encoded.state.modelSelection.modelId,
            encoded.state.modelSelection.protocol,
        ],
        ["openai", "mistral", "mistral-large-latest", "chat-completions"],
    );

    // 验证仅含必选字段的模型选择编解码一致性
    const minimalSelection = {
        provider: "google",
        modelId: "gemini-3.6-flash-high" as const,
        inputEstimator: { kind: "character-v1" as const },
    };
    const minimalGoal = createGoal({
        ...currentProtocols,
        id: "goal-minimal-selection-test",
        intent: "验证必选字段模型选择编解码",
        promptBundleVersion: 1,
        profile,
        runId: "run-minimal-selection-test",
        modelSelection: minimalSelection,
    });
    const encodedMinimal = goalSnapshotCodec.encode(minimalGoal);
    assert.deepEqual(encodedMinimal.state.modelSelection, minimalSelection);
    const decodedMinimal = goalSnapshotCodec.decode(encodedMinimal);
    assert.deepEqual(decodedMinimal.state.modelSelection, minimalSelection);

    // 检查序列化 JSON 中绝对不包含任何敏感字段
    const jsonString = JSON.stringify(encoded);
    assert.doesNotMatch(jsonString, /apiKey/i);
    assert.doesNotMatch(jsonString, /baseURL/i);
    assert.doesNotMatch(jsonString, /authorization/i);

    const decoded = goalSnapshotCodec.decode(encoded);
    assert.deepEqual(decoded.state.modelSelection, customSelection);
    assert.notEqual(decoded.state.modelSelection, encoded.state.modelSelection);

    // 仅含必选字段的模型选择能够平滑编解码
    const selectionWithoutCapacity = {
        provider: "openai",
        modelId: "gpt-4o",
        inputEstimator: { kind: "character-v1" as const },
    };
    const goalWithoutCapacity = createGoal({
        ...currentProtocols,
        id: "goal-no-capacity-test",
        intent: "验证仅含必选字段的模型选择快照",
        promptBundleVersion: 1,
        profile,
        runId: "run-no-capacity-test",
        modelSelection: selectionWithoutCapacity,
    });
    const encodedNoCapacity = goalSnapshotCodec.encode(goalWithoutCapacity);
    const decodedNoCapacity = goalSnapshotCodec.decode(encodedNoCapacity);
    assert.equal(decodedNoCapacity.state.modelSelection?.modelId, goalWithoutCapacity.state.modelSelection?.modelId);
});

test("GoalSnapshotCodec: 已移除的推理策略字段不再被接受", () => {
    const encoded = goalSnapshotCodec.encode(createCurrentGoal()) as unknown as Record<string, unknown>;
    const state = encoded["state"] as Record<string, unknown>;
    state["modelSelection"] = {
        ...(state["modelSelection"] as object),
        reasoningPolicy: "fixed",
    };

    assert.throws(
        () => goalSnapshotCodec.decode(encoded),
        assertProtocolError,
    );
});

test("GoalSnapshotCodec: 缺省 modelSelection 的快照解码为尚未绑定模型", () => {
    const encoded = goalSnapshotCodec.encode(createCurrentGoal());
    const unboundSnapshot = structuredClone(encoded) as unknown as Record<string, unknown>;
    const state = unboundSnapshot["state"] as Record<string, unknown>;
    delete state["modelSelection"];

    const decoded = goalSnapshotCodec.decode(unboundSnapshot);
    assert.equal(decoded.state.modelSelection, undefined);
});

test("GoalSnapshotCodec: 旧 profileId 模型选择被明确拒绝并要求重新选择", () => {
    const encoded = goalSnapshotCodec.encode(createCurrentGoal()) as unknown as Record<string, unknown>;
    const state = encoded["state"] as Record<string, unknown>;
    const selection = { ...(state["modelSelection"] as Record<string, unknown>) };
    selection["profileId"] = "profile-legacy";
    delete selection["name"];
    state["modelSelection"] = selection;

    assert.throws(
        () => goalSnapshotCodec.decode(encoded),
        (error: unknown) => {
            assert.ok(error instanceof GoalSnapshotProtocolError);
            assert.match(error.message, /no longer carry a provider profile identifier/);
            return true;
        },
    );
});

test("GoalSnapshotCodec: 包含额外敏感字段或非法容量的模型选择快照被严格拒绝", () => {
    const encoded = goalSnapshotCodec.encode(createCurrentGoal());

    // 1. 含有 extra 字段（如 apiKey）
    const snapshotWithApiKey = structuredClone(encoded) as unknown as Record<string, unknown>;
    const state1 = snapshotWithApiKey["state"] as Record<string, unknown>;
    state1["modelSelection"] = {
        ...(state1["modelSelection"] as object),
        apiKey: "canary-secret-key",
    };
    assert.throws(
        () => goalSnapshotCodec.decode(snapshotWithApiKey),
        assertProtocolError,
    );

    // 2. maxOutputTokens >= contextWindowTokens
    const snapshotInvalidCapacity = structuredClone(encoded) as unknown as Record<string, unknown>;
    const state2 = snapshotInvalidCapacity["state"] as Record<string, unknown>;
    state2["modelSelection"] = {
        ...(state2["modelSelection"] as object),
        contextWindowTokens: 1000,
        maxOutputTokens: 2000,
    };
    assert.throws(
        () => goalSnapshotCodec.decode(snapshotInvalidCapacity),
        assertProtocolError,
    );

    // 3. 协议标识不得为空白；声明协议时必须同时携带容量。
    const snapshotBlankProtocol = structuredClone(encoded) as unknown as Record<string, unknown>;
    const state3 = snapshotBlankProtocol["state"] as Record<string, unknown>;
    state3["modelSelection"] = {
        ...(state3["modelSelection"] as object),
        protocol: "  ",
    };
    assert.throws(() => goalSnapshotCodec.decode(snapshotBlankProtocol), assertProtocolError);

    const snapshotMissingCapacity = structuredClone(encoded) as unknown as Record<string, unknown>;
    const state4 = snapshotMissingCapacity["state"] as Record<string, unknown>;
    const missingCapacitySelection: Record<string, unknown> = {
        ...(state4["modelSelection"] as Record<string, unknown>),
        provider: "opencode-go",
        protocol: "chat-completions",
    };
    delete missingCapacitySelection["contextWindowTokens"];
    delete missingCapacitySelection["maxOutputTokens"];
    state4["modelSelection"] = missingCapacitySelection;
    assert.throws(() => goalSnapshotCodec.decode(snapshotMissingCapacity), assertProtocolError);

    // 5. 连接名存在时不得为空串，与 provider 与 modelId 的字段规则一致。
    const snapshotBlankName = structuredClone(encoded) as unknown as Record<string, unknown>;
    const state5 = snapshotBlankName["state"] as Record<string, unknown>;
    state5["modelSelection"] = {
        ...(state5["modelSelection"] as object),
        name: "",
    };
    assert.throws(() => goalSnapshotCodec.decode(snapshotBlankName), assertProtocolError);
});

test("无最终任务的普通只读 Step 可以通过当前 Snapshot 编解码", () => {
    const goal = createCurrentGoal();
    const running = transition(goal.state.run, { kind: "start" });
    assert.equal(running.ok, true);
    if (!running.ok) return;

    const staged = transition(running.state, {
        kind: "stage_action",
        action: {
            actionId: "read-action-1",
            toolId: "read_file",
            input: { path: "README.md" },
        },
        status: "approved",
    });
    assert.equal(staged.ok, true);
    if (!staged.ok) return;

    const observed = transition(staged.state, {
        kind: "observe_action",
        actionId: "read-action-1",
        observation: {
            kind: "success",
            output: "当前文件内容",
            summary: "读取成功",
        },
    });
    assert.equal(observed.ok, true);
    if (!observed.ok) return;

    const progressed: Goal = {
        ...goal,
        state: {
            ...goal.state,
            run: observed.state,
        },
    };
    const encoded = goalSnapshotCodec.encode(progressed);
    const decoded = goalSnapshotCodec.decode(encoded);

    assert.equal(decoded.state.run.stepCount, 1);
    assert.deepEqual(decoded.state.run.lastStep, observed.state.lastStep);
});

test("带有 details 的 Tool 失败 Observation 可以通过当前 Snapshot 编解码", () => {
    const goal = createCurrentGoal();
    const running = transition(goal.state.run, { kind: "start" });
    assert.equal(running.ok, true);
    if (!running.ok) return;

    const staged = transition(running.state, {
        kind: "stage_action",
        action: {
            actionId: "apply-patch-action-1",
            toolId: "apply_patch",
            input: { patch: "diff ..." },
        },
        status: "approved",
    });
    assert.equal(staged.ok, true);
    if (!staged.ok) return;

    const failureDetails = {
        applied: ["src/a.ts"],
        failed: { path: "src/b.ts", reason: "hunk 1 failed" },
        pending: ["src/c.ts"],
    };

    const observed = transition(staged.state, {
        kind: "observe_action",
        actionId: "apply-patch-action-1",
        observation: {
            kind: "failure",
            code: "PATCH_APPLICATION_FAILED",
            message: "Failed to apply patch to src/b.ts",
            retryable: false,
            details: failureDetails,
        },
    });
    assert.equal(observed.ok, true);
    if (!observed.ok) return;

    const progressed: Goal = {
        ...goal,
        state: {
            ...goal.state,
            run: observed.state,
        },
    };
    const encoded = goalSnapshotCodec.encode(progressed);
    const decoded = goalSnapshotCodec.decode(encoded);

    assert.equal(decoded.state.run.stepCount, 1);
    assert.deepEqual(decoded.state.run.lastStep, observed.state.lastStep);
    if (decoded.state.run.lastStep?.kind === "action") {
        assert.equal(decoded.state.run.lastStep.observation.kind, "failure");
        if (decoded.state.run.lastStep.observation.kind === "failure") {
            assert.deepEqual(decoded.state.run.lastStep.observation.details, failureDetails);
        }
    }
});

test("无最终任务的普通只读 Action 可以保存为可恢复 pendingAction", () => {
    const goal = createCurrentGoal();
    const running = transition(goal.state.run, { kind: "start" });
    assert.equal(running.ok, true);
    if (!running.ok) return;

    const waiting = transition(running.state, {
        kind: "stage_action",
        action: {
            actionId: "read-action-approval",
            toolId: "read_file",
            input: { path: "README.md" },
        },
        executionUnitId: "execution-unit-approval",
        status: "awaiting_approval",
    });
    assert.equal(waiting.ok, true);
    if (!waiting.ok) return;

    const encoded = goalSnapshotCodec.encode({
        ...goal,
        state: {
            ...goal.state,
            run: waiting.state,
        },
    });
    const decoded = goalSnapshotCodec.decode(encoded);

    assert.deepEqual(decoded.state.run.pendingAction, waiting.state.pendingAction);
    assert.equal(decoded.state.run.stepCount, 0);
});

test("当前 Snapshot 往返保存 safe Tool 的已开始尝试次数并拒绝越界", () => {
    const goal = createCurrentGoal();
    const started = transition(goal.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    if (!started.ok) return;
    const staged = transition(started.state, {
        kind: "stage_action",
        action: { actionId: "retry-action", toolId: "read_file", input: { path: "README.md" } },
    });
    assert.equal(staged.ok, true);
    if (!staged.ok) return;
    const withAttempt = {
        ...goal,
        state: {
            ...goal.state,
            run: {
                ...staged.state,
                pendingAction: { ...staged.state.pendingAction!, attemptsStarted: 2 },
            },
        },
    };
    const encoded = goalSnapshotCodec.encode(withAttempt);
    assert.equal(goalSnapshotCodec.decode(encoded).state.run.pendingAction?.attemptsStarted, 2);

    const invalid = structuredClone(encoded) as unknown as Record<string, any>;
    invalid.state.run.pendingAction.attemptsStarted = 4;
    assert.throws(() => goalSnapshotCodec.decode(invalid), assertProtocolError);
});

test("当前 Snapshot 往返保存 pendingThink，且拒绝越界的 Step 指针", () => {
    const goal = createCurrentGoal();
    const started = transition(goal.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    if (!started.ok) return;

    const pendingThink = {
        goalId: goal.id,
        runId: goal.state.run.id,
        stepOrdinal: 1,
        executionUnitId: "execution-unit-think-1",
        inputBoundary: `sha256:${"a".repeat(64)}` as const,
        latestThinkEventId: "event-think-1",
    };
    const snapshot = goalSnapshotCodec.encode({
        ...goal,
        state: {
            ...goal.state,
            run: { ...started.state, pendingThink },
        },
    });
    const restored = goalSnapshotCodec.decode(snapshot);

    assert.deepEqual(restored.state.run.pendingThink, pendingThink);
    const invalid = JSON.parse(JSON.stringify(snapshot)) as any;
    invalid.state.run.pendingThink!.stepOrdinal = 2;
    assert.throws(
        () => goalSnapshotCodec.decode(invalid),
        assertProtocolError,
    );
    const foreignGoal = JSON.parse(JSON.stringify(snapshot)) as any;
    foreignGoal.state.run.pendingThink.goalId = "goal-foreign";
    assert.throws(
        () => goalSnapshotCodec.decode(foreignGoal),
        assertProtocolError,
    );
});

test("当前 Snapshot 往返保存 pendingModelRepair，并验证其 Step 与身份", () => {
    const goal = createCurrentGoal();
    const started = transition(goal.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    if (!started.ok) return;

    const pendingModelRepair = {
        goalId: goal.id,
        runId: goal.state.run.id,
        stepOrdinal: 1,
        executionUnitId: "execution-unit-repair-1",
        stage: "decide" as const,
        inputBoundary: ("sha256:" + "b".repeat(64)) as any,
        attemptsStarted: 2,
        continuationsStarted: 1,
        latestFailureClass: "non_advancing" as const,
        latestAttemptEventId: "event-repair-attempt-2",
        latestFeedbackEventId: "event-repair-feedback-1",
    };
    const snapshot = goalSnapshotCodec.encode({
        ...goal,
        state: {
            ...goal.state,
            run: { ...started.state, pendingModelRepair },
        },
    });
    assert.deepEqual(goalSnapshotCodec.decode(snapshot).state.run.pendingModelRepair, pendingModelRepair);

    const wrongStep = JSON.parse(JSON.stringify(snapshot)) as any;
    wrongStep.state.run.pendingModelRepair.stepOrdinal = 2;
    assert.throws(() => goalSnapshotCodec.decode(wrongStep), assertProtocolError);

    const foreignRun = JSON.parse(JSON.stringify(snapshot)) as any;
    foreignRun.state.run.pendingModelRepair.runId = "foreign-run";
    assert.throws(() => goalSnapshotCodec.decode(foreignRun), assertProtocolError);

    const excessiveAttempts = JSON.parse(JSON.stringify(snapshot)) as any;
    excessiveAttempts.state.run.pendingModelRepair.attemptsStarted = 4;
    assert.throws(() => goalSnapshotCodec.decode(excessiveAttempts), assertProtocolError);
});

test("GoalPlan 独立往返", () => {
    const snapshot = JSON.parse(JSON.stringify(goalSnapshotCodec.encode(createCurrentGoal()))) as any;
    snapshot.state.run.status = "running";
    snapshot.state.goalPlan = {
        revision: 1,
        items: [{ id: "todo-1", content: "后续计划项", position: 0, status: "pending" }],
    };

    const restored = goalSnapshotCodec.decode(snapshot);
    const encoded = goalSnapshotCodec.encode(restored);
    assert.deepEqual(restored.state.goalPlan, snapshot.state.goalPlan);
    assert.deepEqual(encoded, snapshot);
    assert.equal("mode" in encoded.state, false);
    assert.equal("task" in encoded.state.workflow, false);
    assert.equal("todoId" in encoded.state.run, false);
    assert.ok(encoded.state.goalPlan);
    assert.equal("activeRunId" in encoded.state.goalPlan.items[0]!, false);
});

test("Snapshot 明确拒绝旧 Goal mode 与 Todo/Run 绑定字段", () => {
    const current = goalSnapshotCodec.encode(createCurrentGoal());
    const mutations: readonly ((snapshot: any) => void)[] = [
        (snapshot) => { snapshot.state.mode = "plan"; },
        (snapshot) => { snapshot.state.workflow.task = { objective: "旧任务", completionCriteria: [] }; },
        (snapshot) => { snapshot.state.run.todoId = "todo-1"; },
        (snapshot) => {
            snapshot.state.goalPlan = {
                revision: 1,
                items: [{ id: "todo-1", content: "旧计划", position: 0, status: "in_progress", activeRunId: "run-1" }],
            };
        },
        (snapshot) => { snapshot.state.completedRuns = [{ todoId: "todo-1" }]; },
    ];
    for (const mutate of mutations) {
        const legacy = JSON.parse(JSON.stringify(current));
        mutate(legacy);
        assert.throws(() => goalSnapshotCodec.decode(legacy), assertProtocolError);
    }
});

test("Snapshot rejects a legacy approved task", () => {
    const invalid = JSON.parse(JSON.stringify(goalSnapshotCodec.encode(createCurrentGoal()))) as any;
    invalid.state.run.approvedTask = { objective: "不一致任务", completionCriteria: [] };
    assert.throws(() => goalSnapshotCodec.decode(invalid), assertProtocolError);
});

test("GoalPlan 更新 Step 可以通过当前 Snapshot 编解码", () => {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "goal-plan-step-roundtrip",
        intent: "验证计划更新 Step",
        promptBundleVersion: 1,
        profile,
        runId: "run-plan-step-roundtrip",
    });
    const running = transition(created.state.run, { kind: "start" });
    assert.equal(running.ok, true);
    if (!running.ok) return;
    const progressed = transition(running.state, {
        kind: "plan_update",
        decision: {
            kind: "goal_plan_update",
            baseRevision: 0,
            operations: [{
                type: "update",
                id: "todo-1",
                status: "completed",
                evidenceSequences: [9],
            }],
        },
    });
    assert.equal(progressed.ok, true);
    if (!progressed.ok) return;

    const encoded = goalSnapshotCodec.encode({
        ...created,
        state: { ...created.state, run: progressed.state },
    });
    const decoded = goalSnapshotCodec.decode(encoded);
    assert.deepEqual(decoded.state.run.lastStep, progressed.state.lastStep);

    const invalid = structuredClone(encoded) as any;
    delete invalid.state.run.lastStep.result.operations[0].evidenceSequences;
    assert.throws(() => goalSnapshotCodec.decode(invalid), assertProtocolError);
});

test("current Snapshot preserves exposed tool IDs and requires the Run field", () => {
    const goal = createCurrentGoal();
    const started = transition(goal.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    if (!started.ok) return;
    const discovered = transition(started.state, {
        kind: "tool_discovery",
        decision: { kind: "tool_discovery", query: "read" },
        matchedToolIds: ["read_file", "bash"],
    });
    assert.equal(discovered.ok, true);
    if (!discovered.ok) return;

    const encoded = goalSnapshotCodec.encode({
        ...goal,
        state: { ...goal.state, run: discovered.state },
    });
    assert.deepEqual(encoded.state.run.exposedToolIds, ["read_file", "bash"]);
    assert.deepEqual(goalSnapshotCodec.decode(encoded).state.run.exposedToolIds, ["read_file", "bash"]);

    const missing = structuredClone(encoded) as any;
    delete missing.state.run.exposedToolIds;
    assert.throws(() => goalSnapshotCodec.decode(missing), assertProtocolError);
    const duplicate = structuredClone(encoded) as any;
    duplicate.state.run.exposedToolIds.push("read_file");
    assert.throws(() => goalSnapshotCodec.decode(duplicate), assertProtocolError);
});

test("当前 Snapshot 往返保存多调用批次的顺序、身份与进度", () => {
    const goal = createCurrentGoal();
    const started = transition(goal.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    if (!started.ok) return;

    const pendingAction = {
        action: { actionId: "call-a", toolId: "read_a", input: { path: "a.md" } },
        status: "approved" as const,
    };
    const pendingActionBatch = {
        batchId: "batch-1",
        remaining: [
            { actionId: "call-b", toolId: "read_b", input: { path: "b.md" } },
            { actionId: "call-c", toolId: "read_c", input: { path: "c.md" } },
        ],
    };
    const snapshot = goalSnapshotCodec.encode({
        ...goal,
        state: {
            ...goal.state,
            run: { ...started.state, pendingAction, pendingActionBatch },
        },
    });

    const decoded = goalSnapshotCodec.decode(snapshot).state.run;
    assert.deepEqual(decoded.pendingActionBatch, pendingActionBatch, "必须保留批次身份、顺序与剩余项");
    assert.deepEqual(decoded.pendingActionBatch?.remaining.map(call => call.actionId), ["call-b", "call-c"],
        "恢复顺序必须与模型返回顺序一致");
    assert.deepEqual(decoded.pendingAction?.action, pendingAction.action);
});

test("supervisor 绑定随快照往返并保留 baseProfile", () => {
    const current = createCurrentGoal();
    const promoted: Goal = {
        ...current,
        definition: {
            ...current.definition,
            supervisor: {
                promotedAt: "2026-11-17T00:00:00.000Z",
                promotedBy: "input-1",
                baseProfile: current.definition.profile,
            },
        },
    };

    const decoded = goalSnapshotCodec.decode(goalSnapshotCodec.encode(promoted));

    assert.deepEqual(decoded.definition.supervisor, promoted.definition.supervisor);
    assert.deepEqual(decoded.definition.profile, promoted.definition.profile);
});

test("缺少 promotedBy 的 supervisor 绑定被拒绝", () => {
    const current = createCurrentGoal();
    const invalid = {
        ...current,
        definition: {
            ...current.definition,
            supervisor: { promotedAt: "2026-11-17T00:00:00.000Z", baseProfile: current.definition.profile },
        },
    } as unknown as Goal;

    assert.throws(() => goalSnapshotCodec.encode(invalid), assertProtocolError);
});
