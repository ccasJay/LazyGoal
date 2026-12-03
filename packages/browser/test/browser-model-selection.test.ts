import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal,
    createRun,
    DefaultGoalModelSelectionCoordinator,
    type Goal,
    type GoalModelSelection,
    type GoalStore,
} from "../../runtime/src/index";
import {
    BrowserGoalCommandService,
    createBrowserGoalRoutes,
    type BrowserGoalApiPort,
} from "../src/index";

const protocols = {
    memoryProtocol: { kind: "structured", version: 1 } as const,
    modelContextProtocol: { kind: "trajectory-layered", version: 1 } as const,
    contextRetrievalProtocol: { kind: "bm25-lite", version: 1 } as const,
};

class Store implements GoalStore {
    goal: Goal | undefined;
    failSave = false;
    saves = 0;
    private readonly listeners = new Set<(goal: Goal) => void>();

    onSave(listener: (goal: Goal) => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    async restore(goalId: string): Promise<Goal | undefined> {
        return this.goal?.id === goalId ? structuredClone(this.goal) : undefined;
    }

    async save(goal: Goal): Promise<void> {
        if (this.failSave) throw new Error("PRIVATE_STORAGE_DETAIL");
        this.goal = structuredClone(goal);
        this.saves += 1;
        for (const listener of this.listeners) listener(this.goal);
    }
}

function goalFor(status: "waiting" | "completed" | "failed" | "cancelled" = "waiting", pendingAction?: Goal["state"]["run"]["pendingAction"]): Goal {
    const base = createGoal({
        ...protocols,
        id: "goal-1",
        intent: "Inspect code",
        promptBundleVersion: 1,
        profile: { id: "default", systemPrompt: "test", instructions: [], toolIds: [] },
        runId: "run-1",
        modelSelection: {
            provider: "openai",
            modelId: "gpt-old",
            inputEstimator: { kind: "character-v1" },
        },
    });
    return {
        ...base,
        state: {
            ...base.state,
            run: { ...base.state.run, status, ...(pendingAction === undefined ? {} : { pendingAction }) },
        },
    };
}

const chosen: GoalModelSelection = {
    provider: "openai",
    modelId: "gpt-new",
    contextWindowTokens: 128000,
    maxOutputTokens: 4096,
    inputEstimator: { kind: "character-v1" },
};

function serviceFor(store: Store, resolve = async (modelId: string | undefined, current: GoalModelSelection | undefined): Promise<GoalModelSelection | undefined> =>
    modelId === "gpt-new" && current?.provider === "openai" ? chosen : undefined,
    saveModelPreference?: (selection: GoalModelSelection) => Promise<void>,
    activeGoalIds?: () => readonly string[],
    allowWaitingModelSelection?: boolean,
): BrowserGoalCommandService {
    return new BrowserGoalCommandService({
        store,
        coordinator: {
        },
        modelSelectionCoordinator: new DefaultGoalModelSelectionCoordinator({ store }),
        resolveModelSelection: resolve,
        ...(saveModelPreference === undefined ? {} : { saveModelPreference }),
        ...(activeGoalIds === undefined ? {} : { activeGoalIds }),
        ...(allowWaitingModelSelection === undefined ? {} : { allowWaitingModelSelection }),
    });
}

test("安全等待点保存服务端目录验证后的模型，旧 Run 与不可选 ID 不改快照", async () => {
    const store = new Store();
    store.goal = goalFor();
    const service = serviceFor(store);
    const commitRevision = store.goal.state.commitRevision ?? 0;
    assert.deepEqual(await service.selectModel("goal-1", { runId: "old", modelId: "gpt-new", commitRevision }), {
        ok: false, error: "stale_run",
    });
    assert.deepEqual(await service.selectModel("goal-1", { runId: "run-1", modelId: "google/gemini", commitRevision }), {
        ok: false, error: "model_not_selectable",
    });
    assert.equal(store.saves, 0);
    assert.deepEqual(await service.selectModel("goal-1", { runId: "run-1", modelId: "gpt-new" }), {
        ok: true, goalId: "goal-1", runId: "run-1", selection: { modelId: "gpt-new" },
    });
    assert.deepEqual(store.goal?.state.modelSelection, chosen);
    assert.equal(store.saves, 1);
});

test("桌面模型选择只接受已结算终态 Goal", async () => {
    const store = new Store();
    let activeGoalIds: readonly string[] = [];
    const service = serviceFor(store, undefined, undefined, () => activeGoalIds, false);

    store.goal = goalFor("waiting");
    assert.deepEqual(await service.selectModel("goal-1", { runId: "run-1", modelId: "gpt-new" }), {
        ok: false,
        error: "model_switch_not_allowed",
    });

    store.goal = goalFor("completed");
    activeGoalIds = ["goal-1"];
    assert.deepEqual(await service.selectModel("goal-1", { runId: "run-1", modelId: "gpt-new" }), {
        ok: false,
        error: "model_switch_not_allowed",
    });

    activeGoalIds = [];
    assert.deepEqual(await service.selectModel("goal-1", { runId: "run-1", modelId: "gpt-new" }), {
        ok: true,
        goalId: "goal-1",
        runId: "run-1",
        selection: { modelId: "gpt-new" },
    });
});

test("Goal 切换成功后偏好写入失败报告部分成功，随后可单独重试", async () => {
    const store = new Store();
    store.goal = goalFor();
    let attempts = 0;
    let preferred: string | undefined;
    const save = async (selection: GoalModelSelection) => {
        attempts += 1;
        if (attempts === 1) throw new Error("disk unavailable");
        preferred = selection.modelId;
    };
    const service = serviceFor(store, undefined, save);
    assert.deepEqual(await service.selectModel("goal-1", {
        runId: "run-1", modelId: "gpt-new", commitRevision: 0, persistAsDefault: true,
    }), {
        ok: true,
        goalId: "goal-1",
        runId: "run-1",
        selection: { modelId: "gpt-new" },
        defaultPreference: { ok: false, error: "model_preference_save_failed" },
    });
    assert.equal(store.goal?.state.modelSelection?.modelId, "gpt-new");
    assert.deepEqual(await service.selectModel("goal-1", {
        runId: "run-1", modelId: "gpt-new", commitRevision: store.goal?.state.commitRevision ?? 0,
        persistAsDefault: true,
    }), {
        ok: true,
        goalId: "goal-1",
        runId: "run-1",
        selection: { modelId: "gpt-new" },
        defaultPreference: { ok: true },
    });
    assert.equal(preferred, "gpt-new");
});

test("blocked 换模提交到执行所有者，且忽略保存为 Home 默认模型的请求", async () => {
    const store = new Store();
    store.goal = goalFor();
    let attempts = 0;
    let ownerRequest: unknown;
    const service = new BrowserGoalCommandService({
        store,
        coordinator: {},
        modelSelectionCoordinator: new DefaultGoalModelSelectionCoordinator({ store }),
        resolveModelSelection: async () => chosen,
        saveModelPreference: async () => { attempts += 1; },
        allowWaitingModelSelection: true,
        selectWaitingModelSelection: async (request) => {
            ownerRequest = request;
            return { ok: true };
        },
    });

    assert.deepEqual(await service.selectModel("goal-1", { runId: "run-1", modelId: "gpt-new" }), {
        ok: false, error: "stale_revision",
    });
    const result = await service.selectModel("goal-1", {
        runId: "run-1", modelId: "gpt-new", commitRevision: 0, persistAsDefault: true,
    });
    assert.deepEqual(result, {
        ok: true,
        goalId: "goal-1",
        runId: "run-1",
        selection: { modelId: "gpt-new" },
    });
    assert.deepEqual(ownerRequest, {
        ref: { goalId: "goal-1", runId: "run-1" },
        expectedRevision: 0,
        selection: chosen,
    });
    assert.equal(attempts, 0);
    assert.equal(store.saves, 0);
});

test("没有执行所有者时拒绝 blocked 换模且不修改快照", async () => {
    const store = new Store();
    store.goal = goalFor();
    const service = new BrowserGoalCommandService({
        store,
        coordinator: {},
        modelSelectionCoordinator: new DefaultGoalModelSelectionCoordinator({ store }),
        resolveModelSelection: async () => chosen,
        allowWaitingModelSelection: true,
        selectWaitingModelSelection: async () => ({ ok: false, error: "RUN_NOT_RUNNING" }),
    });

    assert.deepEqual(await service.selectModel("goal-1", {
        runId: "run-1", modelId: "gpt-new", commitRevision: 0,
    }), { ok: false, error: "model_switch_not_allowed" });
    assert.equal(store.saves, 0);
    assert.equal(store.goal?.state.modelSelection?.modelId, "gpt-old");
});

test("Action 审批拒绝选模；其他 Goal 运行期间仍可为已取消 Run 选模；保存失败保留原选择", async () => {
    const store = new Store();
    store.goal = goalFor("waiting", {
        action: { actionId: "action-1", toolId: "bash", input: { command: "pwd" } },
        status: "awaiting_approval",
    } as Goal["state"]["run"]["pendingAction"]);
    const service = serviceFor(store, undefined, undefined, () => ["another-goal"]);
    assert.deepEqual(await service.selectModel("goal-1", { runId: "run-1", modelId: "gpt-new" }), {
        ok: false, error: "model_switch_not_allowed",
    });
    store.goal = goalFor("cancelled");
    assert.deepEqual(await service.selectModel("goal-1", { runId: "run-1", modelId: "gpt-new" }), {
        ok: true, goalId: "goal-1", runId: "run-1", selection: { modelId: "gpt-new" },
    });
    store.goal = goalFor();
    store.failSave = true;
    assert.deepEqual(await service.selectModel("goal-1", {
        runId: "run-1", modelId: "gpt-new", commitRevision: store.goal.state.commitRevision ?? 0,
    }), {
        ok: false, error: "model_selection_failed",
    });
    assert.equal(store.goal?.state.modelSelection?.modelId, "gpt-old");
});

test("模型提交剥离精确 wire 之外的字段，并隐藏服务端错误内容", async () => {
    const store = new Store();
    store.goal = goalFor();
    const service = serviceFor(store);
    const commands: unknown[] = [];
    const port: BrowserGoalApiPort = {
        list: async () => ({ goals: [], unreadableCount: 0 }),
        read: async () => undefined,
        models: async () => ({ ok: false, error: "model_catalog_unavailable" }),
        setModelPreference: async () => ({ ok: false as const, error: "model_catalog_unavailable" as const }),
        selectModel: (goalId, command) => {
            commands.push(command);
            return service.selectModel(goalId, command);
        },
    };
    const route = createBrowserGoalRoutes(port);
    const send = (body: unknown) => route.request("http://localhost/api/goals/goal-1/model-selection", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
    const invalid = await send({ runId: "run-1", modelId: "" });
    assert.equal(invalid.status, 400);
    assert.equal(store.saves, 0);
    for (const field of [
        { provider: "google" },
        { protocol: "chat-completions" },
        { baseURL: "https://attacker.invalid/v1" },
        { contextWindowTokens: 1_000_000 },
        { maxOutputTokens: 524_288 },
    ]) {
        const key = Object.keys(field)[0]!;
        const forged = await send({
            runId: "run-1", commitRevision: store.goal?.state.commitRevision ?? 0, modelId: "gpt-new", ...field,
        });
        assert.equal(forged.status, 200, `accepts and strips ${key}`);
        assert.equal(Object.keys(commands.at(-1) as object).includes(key), false);
    }
    assert.ok(store.saves > 0, "only the stripped command reaches Snapshot persistence");
    store.failSave = true;
    const failed = await send({ runId: "run-1", commitRevision: store.goal?.state.commitRevision ?? 0, modelId: "gpt-new" });
    assert.equal(failed.status, 503);
    assert.deepEqual(await failed.json(), { error: "model_selection_failed", refresh: false });
});

test("模型偏好路由剥离未知字段并区分不可选与持久化故障", async () => {
    let writes = 0;
    const route = createBrowserGoalRoutes({
        list: async () => ({ goals: [], unreadableCount: 0 }),
        read: async () => undefined,
        models: async () => ({ ok: false, error: "model_catalog_unavailable" }),
        selectModel: async () => ({ ok: false, error: "model_selection_failed" }),
        setModelPreference: async (modelId) => {
            writes += 1;
            return modelId === "valid" ? { ok: true, modelId }
                : modelId === "missing" ? { ok: false, error: "model_not_selectable" }
                    : { ok: false, error: "model_preference_unavailable" };
        },
    });
    const send = (body: unknown) => route.request("http://localhost/api/project/model-preference", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
    assert.equal((await send({ modelId: "valid", provider: "openai" })).status, 200);
    assert.equal((await send({ modelId: null })).status, 400);
    for (const field of [
        { protocol: "chat-completions" },
        { baseURL: "https://attacker.invalid/v1" },
        { contextWindowTokens: 1_000_000 },
        { maxOutputTokens: 524_288 },
    ]) {
        assert.equal((await send({ modelId: "valid", ...field })).status, 200);
    }
    assert.ok(writes > 0);
    assert.equal((await send({ modelId: "missing" })).status, 409);
    assert.equal((await send({ modelId: "write-failure" })).status, 503);
    assert.deepEqual(await (await send({ modelId: "valid" })).json(), { ok: true, modelId: "valid" });
});

