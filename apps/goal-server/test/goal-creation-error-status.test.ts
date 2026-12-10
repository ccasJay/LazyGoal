import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { BrowserGoalSessionPort } from "../../../packages/browser/src/browser-session-port";
import { createBrowserGoalRoutes, type BrowserGoalApiPort } from "../../../packages/browser/src/browser-goal-routes";
import type { LLMAdapter } from "../../../packages/llm-core/src/index";
import { createGoal, type GoalModelSelection } from "../../../packages/runtime/src/domain";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { SupervisorOwnership } from "../../../packages/storage/src/supervisor-ownership";
import { TriggerStore } from "../../../packages/storage/src/trigger-store";
import { InMemoryToolRegistry } from "../../../packages/tool-core/src/index";
import { createTriggerBrowserSessionPort } from "../src/browser-session-port";
import { ProjectInstance } from "../src/project-instance";
import type { RuntimeComposition } from "../src/runtime/index";
import {
    WorkerExecutionUnavailableError,
    WorkerGoalCreationRejectedError,
} from "../src/runtime/worker-execution-error";
import type { WorkerGoalCreationRequest } from "../src/runtime/worker-process";
import type { WorkerScheduler } from "../src/runtime/worker-scheduler";

const modelSelection: GoalModelSelection = {
    provider: "openai-compatible",
    modelId: "test-model",
    inputEstimator: { kind: "character-v1" },
};
const profile = {
    id: "default",
    name: "Creation errors",
    description: "Creation error classification profile",
    systemPrompt: "Follow the submitted instruction.",
    instructions: [],
    toolIds: [],
};

async function createHarness(failure?: Error | { construction?: Error; dispatch?: Error },
    workspaceRoot = "", keep = false) {
    if (!workspaceRoot) workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-creation-error-"));
    const dataDirectory = join(workspaceRoot, "data");
    await mkdir(dataDirectory, { recursive: true });
    const owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    const triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
    const root = {
        abortController: new AbortController(),
        adapter: {
            async generate() { throw new Error("Supervisor admission is not exercised by explicit browser work"); },
        } satisfies LLMAdapter,
        createSummaryAdapterForSelection: (): LLMAdapter => ({
            async generate() { return { blocks: [{ index: 0, type: "text", format: "plain", text: "Local creation" }] }; },
        }),
        workspaceRoot,
        dataDirectory,
        toolRegistry: new InMemoryToolRegistry(),
        manageGoal: {
            delete: async (id: string, run?: string) => await goals.deleteTerminal(id, run) ? "ok" : "goal_not_found",
        },
    } as unknown as RuntimeComposition;
    const scheduler = {
        async createGoal(request: WorkerGoalCreationRequest) {
            if (failure instanceof Error || failure?.construction) throw failure instanceof Error ? failure : failure.construction;
            return createGoal({ id: request.goalId, runId: "run-" + request.goalId, intent: request.intent, profile,
                ...(request.modelSelection === undefined ? {} : { modelSelection: request.modelSelection }), promptBundleVersion: 1,
                memoryProtocol: { kind: "structured", version: 1 }, modelContextProtocol: { kind: "trajectory-layered", version: 1 },
                contextRetrievalProtocol: { kind: "bm25-lite", version: 1 } });

        },
        async pump() { if (!(failure instanceof Error) && failure?.dispatch) throw failure.dispatch; },
        assignments: () => [],
    } as unknown as WorkerScheduler;
    const project = new ProjectInstance({ projectId: "test-project", runtime: root, owner, triggers, goals, scheduler, externalId: "browser-owner" });
    return {
        project, root, owner, goals, scheduler,
        port: createTriggerBrowserSessionPort({
            externalId: "browser-owner", root, project,
            triggers,
            scheduler,
            goals,
            resolveModelSelection: async () => ({ ok: true, selection: modelSelection }),
        }),
        triggers,
        close: async () => {
            triggers.close();
            await owner.close();
            if (!keep) await rm(workspaceRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
        },
    };
}

async function captureStderr<T>(run: () => Promise<T>): Promise<{ readonly value: T; readonly diagnostics: readonly string[] }> {
    const original = process.stderr.write;
    const diagnostics: string[] = [];
    process.stderr.write = ((chunk: string | Uint8Array) => {
        diagnostics.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
        return true;
    }) as typeof process.stderr.write;
    try {
        return { value: await run(), diagnostics };
    } finally {
        process.stderr.write = original;
    }
}

test("Worker 启动失败归类为 execution_unavailable 并记录分类诊断", async () => {
    const failure = new WorkerExecutionUnavailableError("start", "Worker process exited before the identity handshake");
    const harness = await createHarness(failure);
    try {
        const { value: result, diagnostics } = await captureStderr(() =>
            harness.port.create({ goalId: "goal-unavailable", inputId: "input-unavailable", intent: "Wait for review.", modelId: "test-model" }));
        assert.deepEqual(result, { ok: false, error: "execution_unavailable" });
        assert.equal(harness.triggers.read("input-unavailable"), undefined);
        assert.deepEqual(harness.triggers.unroutedTriggers(), []);
        assert.deepEqual(harness.triggers.goalQueueRecords(), []);
        assert.deepEqual((await harness.goals.listHistory()).entries, []);
        const report = diagnostics.join("");
        assert.match(report, /Goal creation could not reach local execution \(start\)/u);
        assert.match(report, /identity handshake/u);
        assert.doesNotMatch(report, /Workspace|data\/goals/u);
    } finally {
        await harness.close();
    }
});

test("Worker 拒绝构造 Goal 归类为 create_failed", async () => {
    const harness = await createHarness(new WorkerGoalCreationRejectedError("Worker Goal creation failed: creation-failed"));
    try {
        const { value: result } = await captureStderr(() =>
            harness.port.create({ goalId: "goal-rejected", inputId: "input-rejected", intent: "Wait for review.", modelId: "test-model" }));
        assert.deepEqual(result, { ok: false, error: "create_failed" });
    } finally {
        await harness.close();
    }
});

function createStubRoutes(error: "execution_unavailable" | "create_failed") {
    const session = {
        async create() { return { ok: false as const, error }; },
        async submit() { return { ok: false as const, error: "session_unavailable" as const }; },
        async readInput() { return { ok: true as const, found: false as const }; },
        async readState() { return undefined; },
        async openEvents() { return { ok: false as const, error: "goal_not_found" as const }; },
    } as unknown as BrowserGoalSessionPort;
    return createBrowserGoalRoutes({
        list: async () => ({ goals: [], unreadableCount: 0 }),
        read: async () => undefined,
        models: async () => ({ ok: false as const, error: "model_catalog_unavailable" as const }),
        setModelPreference: async () => ({ ok: false as const, error: "model_catalog_unavailable" as const }),
        selectModel: async () => ({ ok: false as const, error: "model_selection_failed" as const }),
        session,
    } as unknown as BrowserGoalApiPort);
}

const createCommand = {
    goalId: "goal-status",
    inputId: "input-status",
    intent: "Wait for review.",
    modelId: "test-model",
};

test("执行不可用与内部创建失败在两个创建入口使用 503 与 500", async () => {
    const unavailable = createStubRoutes("execution_unavailable");
    const unavailableBody = JSON.stringify({ ...createCommand, kind: "create_session", intentId: "input-status" });
    const unavailableGoals = await unavailable.request("/api/goals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(createCommand),
    });
    assert.equal(unavailableGoals.status, 503);
    assert.deepEqual(await unavailableGoals.json(), { error: "execution_unavailable" });
    const unavailableControl = await unavailable.request("/api/control", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: unavailableBody,
    });
    assert.equal(unavailableControl.status, 503);
    assert.deepEqual(await unavailableControl.json(), { intentId: "input-status", status: "rejected", error: "execution_unavailable" });

    const failed = createStubRoutes("create_failed");
    const failedGoals = await failed.request("/api/goals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(createCommand),
    });
    assert.equal(failedGoals.status, 500);
    assert.deepEqual(await failedGoals.json(), { error: "create_failed" });
    const failedControl = await failed.request("/api/control", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: unavailableBody,
    });
    assert.equal(failedControl.status, 500);
    assert.deepEqual(await failedControl.json(), { intentId: "input-status", status: "rejected", error: "create_failed" });
});

test("同一手动创建在 503 后原样重试；已受理的重发返回初始收据，变更请求冲突", async () => {
    const failure: { construction?: Error; dispatch?: Error } = { construction: new WorkerExecutionUnavailableError("start", "unavailable") };
    const h = await createHarness(failure);
    try {
        const routes = createBrowserGoalRoutes({ session: h.port } as unknown as BrowserGoalApiPort);
        const submit = async (intent = "my task") => routes.request("/api/control", { method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ kind: "create_session", intentId: "manual-A", inputId: "manual-A", goalId: "goal-A", intent, modelId: "test-model" }) });
        assert.equal((await captureStderr(submit)).value.status, 503);
        assert.equal(h.triggers.read("manual-A"), undefined);
        delete failure.construction;
        failure.dispatch = new WorkerExecutionUnavailableError("start", "before claim");
        const accepted = await submit();
        assert.equal(accepted.status, 202);
        const replay = await submit();
        assert.equal(replay.status, 200);
        const original = await accepted.json() as { result: { result: { receipt: unknown } } };
        const duplicated = await replay.json() as typeof original;
        assert.deepEqual(duplicated.result.result.receipt, original.result.result.receipt);
        assert.equal((await submit("different draft")).status, 409);
        assert.equal(h.triggers.startBlocked("goal-A"), true);
        assert.equal((await h.goals.restore("goal-A"))?.state.modelSelection?.modelId, "test-model");
        assert.equal(h.triggers.goalQueueRecords().length, 1);
    } finally { await h.close(); }
});

test("跨重启仅在已证实未派发时允许原 Run 恢复或放弃；重放恢复请求不能再次派发", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "lazygoal-start-reopen-"));
    const failure: { dispatch?: Error } = { dispatch: new WorkerExecutionUnavailableError("start", "before claim") };
    const command = { goalId: "held", inputId: "receipt", intent: "same intent", modelId: "test-model" };
    const first = await createHarness(failure, workspace, true);
    try { assert.equal((await first.port.create(command)).ok, true); } finally { await first.close(); }
    const h = await createHarness(failure, workspace);
    try {
        assert.equal(h.triggers.startBlocked("held"), true);
        const snapshot = await h.port.readControlSnapshot!("held");
        assert.equal(snapshot?.session.startBlocked, true);
        assert.equal(snapshot?.goal.execution?.state, "recoverable");
        assert.equal((await h.port.create(command)).ok, true);
        const retry = { kind: "resume" as const, runId: "run-held", inputId: "retry", commitRevision: 0 };
        const retried = await h.port.submit("held", retry);
        assert.equal(retried.ok, true);
        assert.equal(h.triggers.startBlocked("held"), true);
        delete failure.dispatch;
        const replay = await h.port.submit("held", retry);
        assert.ok(replay.ok && replay.existing);
        assert.equal(h.triggers.startBlocked("held"), true);
        const simultaneous = await Promise.all([0, 1].map(() => h.port.submit("held", { ...retry, inputId: "retry-2" })));
        assert.deepEqual(simultaneous.map(result => result.ok ? result.existing : result.error).sort(), [false, true]);
        const changed = await h.port.submit("held", { ...retry, inputId: "retry-2", commitRevision: 1 });
        assert.deepEqual(changed, { ok: false, error: "INPUT_CONFLICT" });
        assert.equal(h.triggers.startBlocked("held"), false);
        assert.equal(await h.project.discardUnclaimedStart("held"), "goal_not_terminal");
        h.triggers.holdUnclaimedStart("held", "run-held");
        assert.equal(await h.project.discardUnclaimedStart("held"), "ok");
        assert.equal(await h.goals.restore("held"), undefined);
        assert.equal(h.triggers.queueRecord("held"), undefined);
        assert.deepEqual(await h.port.create(command), { ok: false, error: "goal_id_conflict" });
    } finally { await h.close(); }
});

test("持久化初始快照后发布中断：冻结期间不伪造已发布；原提交并发补发只构造一个 Goal", async t => {
    const h = await createHarness();
    try {
        const construct = t.mock.method(h.scheduler, "createGoal");
        const publish = t.mock.method(h.goals, "createForTrigger", async () => { throw new Error("Injected publication failure"); });
        const cmd = { goalId: "staging", inputId: "initial-staging", intent: "saved original", modelId: "test-model" };
        assert.deepEqual(await h.port.create(cmd), { ok: false, error: "create_failed" });
        const known = await h.port.readInput(cmd.goalId, cmd.inputId);
        assert.ok(known.ok && known.found && known.receipt.status === "pending");
        assert.equal(await h.goals.restore(cmd.goalId), undefined);
        publish.mock.restore();
        const replayed = await Promise.all([h.port.create(cmd), h.port.create(cmd)]);
        assert.ok(replayed.every(receipt => receipt.ok && receipt.existing && receipt.receipt.status === "applied"));
        assert.equal(construct.mock.callCount(), 1);
        assert.equal(h.triggers.goalQueueRecords().length, 1);
    } finally { await h.close(); }
});

test("已认领后恢复为 queued 和非首个 Run 都不能升级成可删的启动失败", async () => {
    const h = await createHarness();
    try {
        await h.port.create({ goalId: "used", inputId: "used-input", intent: "original", modelId: "test-model" });
        assert.equal(h.triggers.holdUnclaimedStart("used", "later-run"), false);
        assert.equal(await h.triggers.claimNextGoal(h.owner, "worker-1", "gen-1"), "used");
        assert.equal(h.triggers.isUnclaimedFirstRun("used", "used-input", "run-used"), false);
        assert.equal(h.triggers.holdUnclaimedStart("used", "run-used"), false);
        assert.equal(await h.project.discardUnclaimedStart("used"), "goal_not_terminal");
        assert.ok(await h.goals.restore("used"));
    } finally { await h.close(); }
});
