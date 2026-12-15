import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { fork } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, type GoalModelSelection } from "../../../packages/runtime/src/domain";
import { transition } from "../../../packages/runtime/src/transition";
import { computeSessionInputDigest, findSessionInputRecord, GoalCoordinator } from "../../../packages/runtime/src/index";
import { createBrowserGoalRoutes, type BrowserGoalApiPort } from "../../../packages/browser/src/browser-goal-routes";
import type { BrowserControlReceipt } from "../../../packages/web-contracts/src/index";
import { currentProtocols, trajectoryStoreFor } from "../../../packages/runtime/test/current-fixtures";
import { PERMISSION_PRESETS } from "../../../packages/permission/src/index";
import { cancelTrigger, resumeTrigger, workTrigger } from "../../../packages/runtime/test/trigger-fixtures";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { SupervisorOwnership } from "../../../packages/storage/src/supervisor-ownership";
import { TriggerStore } from "../../../packages/storage/src/trigger-store";
import { receiveAuthorizedTrigger } from "../../../packages/storage/src/trigger-ingress";
import { admitTrigger } from "../src/runtime/trigger-admission";
import { createWorkerProcessRegistration, listWorkerProcessRegistrations } from "../src/runtime/worker-process-registry";
import { WorkerScheduler } from "../src/runtime/worker-scheduler";
import { SupervisorWorkerProcess, type SupervisorWorkerProcessOptions, type WorkerProgress } from "../src/runtime/worker-process";
import { createTriggerBrowserSessionPort } from "../src/browser-session-port";
import type { ProjectInstance, ResumeBlockedGoalRequest } from "../src/project-instance";
import type { RuntimeComposition } from "../src/runtime";
import { unexpectedModelStageRetry } from "./support/unexpected-model-stage-retry";
import { TOOL_WORKFLOW_WINDOW_TOKENS } from "./support/tool-workflow-window";

const unusedContinuation = async () => ({ ok: false as const, code: "RUN_NOT_FOUND", message: "continuation is not wired in this test" });

const never = { async generate() { throw new Error("Waiting Goals must not call a model"); } };
const readPermissionProfile = async () => ({
    workspaceId: "test-workspace",
    profile: PERMISSION_PRESETS.ask,
    revision: 0,
});
const principal = { role: "user", externalId: "test-actor", mayCreateGoal: true, goalIds: [] } as const;

function cancelEvent(triggerId: string, goalId: string) {
    return cancelTrigger(triggerId, goalId, `run-${goalId}`);
}

function permissionTestToolFrames(toolId: string, args: Record<string, unknown>, callId: string): string {
    const chunk = (delta: Record<string, unknown>, finishReason: string | null = null) => ({
        id: "worker-offline-test",
        object: "chat.completion.chunk",
        created: 0,
        model: "offline-test-model",
        choices: [{ index: 0, delta, finish_reason: finishReason }],
    });
    return [
        { tool_calls: [{ index: 0, id: callId, type: "function", function: { name: toolId, arguments: JSON.stringify(args) } }] },
        {},
    ].map((delta, index) => `data: ${JSON.stringify(chunk(delta, index === 1 ? "tool_calls" : null))}\n\n`).join("")
        + "data: [DONE]\n\n";
}

function permissionTestTextFrames(text: string): string {
    const chunk = (delta: Record<string, unknown>, finishReason: string | null) => ({
        id: "worker-offline-test",
        object: "chat.completion.chunk",
        created: 0,
        model: "offline-test-model",
        choices: [{ index: 0, delta, finish_reason: finishReason }],
    });
    return [
        chunk({ content: text }, null),
        chunk({}, "stop"),
    ].map((value) => `data: ${JSON.stringify(value)}\n\n`).join("") + "data: [DONE]\n\n";
}

function createWaitingGoal(id: string, intent: string, workspaceRoot: string) {
    const goal = createGoal({ ...currentProtocols, id, intent, runId: `run-${id}`, promptBundleVersion: 1,
        modelSelection: { provider: "openai", modelId: "gpt-4o-mini", inputEstimator: { kind: "character-v1" } },
        profile: { id: "default", systemPrompt: "test", instructions: ["test"], toolIds: [] } });
    const started = transition(goal.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    const waiting = transition(started.state, { kind: "decision", decision: { kind: "wait", reason: "Supervisor input" } });
    assert.equal(waiting.ok, true);
    return {
        goal: { ...goal, state: { ...goal.state, run: waiting.state } },
        authorization: { workspace: { mode: "shared" as const, projectRoot: workspaceRoot, executionRoot: workspaceRoot }, toolIds: [] },
    };
}

function acceptedGoalId(admission: Awaited<ReturnType<typeof admitTrigger>>): string {
    if (admission.kind !== "accepted") throw new Error("Expected an accepted Goal admission");
    return admission.goalId;
}

async function waitFor(predicate: () => boolean, timeoutMs = 10000): Promise<void> {
    const end = Date.now() + timeoutMs;
    while (!predicate()) {
        if (Date.now() >= end) throw new Error("Timed out waiting for Worker scheduler state");
        await new Promise((resolve) => setTimeout(resolve, 10));
    }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([promise, new Promise<T>((_, reject) => {
            timer = setTimeout(() => reject(new Error(message)), timeoutMs);
        })]);
    } finally {
        if (timer !== undefined) clearTimeout(timer);
    }
}

async function createTerminationFixture() {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-termination-"));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    const dataDirectory = join(root, "data");
    await Promise.all([mkdir(workspace, { recursive: true }), mkdir(join(home, "agent-profiles"), { recursive: true }), mkdir(dataDirectory, { recursive: true })]);
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify({ schemaVersion: 1, id: "default", name: "Test", description: "Test", systemPrompt: "Test", instructions: ["Test"], toolIds: [] }));
    const env = { LAZYGOAL_HOME: home, LLM_PROVIDER: "openai", LLM_MODEL: "gpt-4o-mini", LLM_API_KEY: "test" } as NodeJS.ProcessEnv;
    const owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    const triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
    const scheduler = new WorkerScheduler({
        owner, triggers, goals, cwd: workspace, dataDirectory, env,
        readPermissionProfile,
        retryFailedModelStage: unexpectedModelStageRetry,
        commitContinuation: unusedContinuation,
    });
    const factory = async (intent: string, reserved: string | undefined) => createWaitingGoal(reserved ?? `goal-${intent}`, intent, workspace);
    return { root, workspace, dataDirectory, owner, triggers, goals, scheduler, factory };
}

function processIsGone(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return false;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "ESRCH";
    }
}

async function disposeSchedulerFixture(scheduler: WorkerScheduler): Promise<void> {
    for (const worker of await scheduler.processIds().catch(() => [])) {
        try { process.kill(worker.pid, "SIGKILL"); } catch { /* Worker already exited. */ }
    }
    await scheduler.detachAll().catch(() => undefined);
}

test("无模型和已隔离的队首不挡健康 Goal，调度器仅派发可运行项", async t => {
    const f = await createTerminationFixture();
    const advanced: string[] = [];
    // 替换进程边界而非队列或调度器：此用例验证实际 SQLite 认领，不依赖本机 Unix socket。
    t.mock.method(SupervisorWorkerProcess, "start", async () => ({
        get assignedGoalId() { return advanced.at(-1); },
        onExit() {}, probe: async () => 1, terminate: async () => {}, close: async () => {},
        advance: (id: string) => { advanced.push(id); return new Promise<WorkerProgress>(() => {}); },
    }));
    try {
        for (const intent of ["model-less", "held", "healthy"]) {
            await admitTrigger(f.owner, f.triggers, f.goals, never, workTrigger("trigger-" + intent, intent), principal, async () => {
                const candidate = createGoal({ ...currentProtocols, id: "goal-" + intent, intent, runId: "run-" + intent,
                    promptBundleVersion: 1, ...(intent === "model-less" ? {} : { modelSelection: DEFAULT_GOAL_MODEL_SELECTION }),
                    profile: { id: "default", systemPrompt: "test", instructions: ["test"], toolIds: [] } });
                return { goal: candidate, authorization: {
                    workspace: { mode: "shared", projectRoot: f.workspace, executionRoot: f.workspace }, toolIds: [],
                } };
            }, intent);
        }
        assert.equal(f.triggers.holdUnclaimedStart("goal-held", "run-held"), true);
        await f.scheduler.pump();
        assert.deepEqual(advanced, ["goal-healthy"]);
        assert.equal(f.triggers.queueRecord("goal-healthy")?.status, "claimed");
        assert.equal(f.triggers.queueRecord("goal-model-less")?.status, "queued");
        assert.equal(f.triggers.queueRecord("goal-held")?.workerId, undefined);
        assert.ok(f.triggers.queueRecord("goal-healthy")?.workerId);
    } finally {
        await f.scheduler.terminateAll();
        f.triggers.close();
        await f.owner.close();
        await rm(f.root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
});

for (const scenario of ["applied", "stale", "disconnected", "timed out"] as const) {
    test(`blocked resume HTTP respects the current advance handoff: ${scenario}`, { timeout: 10_000 }, async (context) => {
        const f = await createTerminationFixture();
        const goalId = "goal-blocked-handoff";
        const runId = `run-${goalId}`;
        const beganAdvance = Promise.withResolvers<string>();
        const beganResume = Promise.withResolvers<void>();
        const beganSettling = Promise.withResolvers<void>();
        const releaseSettlement = Promise.withResolvers<void>();
        const progressAck = Promise.withResolvers<void>();
        let resumeCommands = 0;
        let resumeCommit: Promise<void> | undefined;
        const coordinator = new GoalCoordinator({
            store: f.goals,
            trajectoryStore: trajectoryStoreFor(f.goals),
            scheduler: { async schedule() { throw new Error("The fixture only commits the resume input"); } },
        });

        const child = Object.assign(new EventEmitter(), {
            pid: 42,
            connected: true,
            send(command: ResumeBlockedGoalRequest & { kind: string; requestId: string }, done: (error: null) => void): boolean {
                switch (command.kind) {
                    case "probe":
                        child.emit("message", { kind: "probe-result", requestId: command.requestId, pid: child.pid, ...identity });
                        break;
                    case "advance":
                        beganAdvance.resolve(command.requestId);
                        break;
                    case "resume-session": {
                        resumeCommands += 1;
                        const { inputId, commitRevision, content } = command;
                        resumeCommit = coordinator.resumeForSession({
                            ref: { goalId: command.goalId, runId: command.runId },
                            action: { kind: "message", inputId, content },
                        }, {
                            kind: "resume", inputId, expectedRevision: commitRevision,
                            digest: computeSessionInputDigest({ kind: "resume", inputId, runId: command.runId, commitRevision, content }),
                        }).then((result) => {
                            assert.ok(result.ok, JSON.stringify(result));
                            child.emit("message", { kind: "resume-committed", requestId: command.requestId });
                        });
                        void resumeCommit.catch(() => child.disconnect());
                        break;
                    }
                    case "worker-ack":
                        progressAck.resolve();
                        break;
                    case "detach":
                        child.emit("message", { kind: "detached", requestId: command.requestId });
                        break;
                }
                done(null);
                return true;
            },
            disconnect() {
                child.connected = false;
                child.emit("disconnect");
            },
        });
        let identity: { workerId: string; generation: string };
        context.mock.method(SupervisorWorkerProcess, "start", async (options: SupervisorWorkerProcessOptions) => {
            identity = { workerId: options.workerId, generation: options.generation };
            const worker = Reflect.construct(SupervisorWorkerProcess, [options, child, false]) as SupervisorWorkerProcess;
            child.emit("message", { kind: "ready", pid: child.pid, ...identity });
            return worker;
        });
        const markWorkerGoalStatus = f.triggers.markWorkerGoalStatus.bind(f.triggers);
        context.mock.method(f.triggers, "markWorkerGoalStatus", async (...args: Parameters<typeof markWorkerGoalStatus>) => {
            beganSettling.resolve();
            await releaseSettlement.promise;
            await markWorkerGoalStatus(...args);
        });
        const project = {
            isClosing: false,
            resumeBlocked(request: ResumeBlockedGoalRequest) {
                const result = f.scheduler.resumeBlockedGoal(request.goalId, request.runId, request.inputId, request.commitRevision, request.content);
                beganResume.resolve();
                return result.then((outcome) => outcome.ok ? { ok: true, ...request } : outcome);
            },
        } as unknown as ProjectInstance;
        const session = createTriggerBrowserSessionPort({
            project, externalId: principal.externalId, goals: f.goals, triggers: f.triggers, scheduler: f.scheduler,
            root: { abortController: new AbortController() } as RuntimeComposition,
            async resolveModelSelection() { throw new Error("The fixture does not select a model"); },
        });
        const routes = createBrowserGoalRoutes({ session } as unknown as BrowserGoalApiPort);
        const input = { kind: "resume", inputId: "resume-handoff", runId, commitRevision: 7, content: "Continue the fixture." };
        const resume = () => routes.request("/api/control", {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ kind: "session_input", intentId: input.inputId, goalId, input }),
        });

        try {
            const candidate = createWaitingGoal(goalId, "Wait for the operator.", f.workspace);
            const admission = await admitTrigger(f.owner, f.triggers, f.goals, never,
                workTrigger("blocked-handoff", "Wait for the operator."), principal, async () => candidate);
            assert.equal(acceptedGoalId(admission), goalId);
            await f.scheduler.pump();
            const requestId = await beganAdvance.promise;
            const goal = await f.goals.restore(goalId);
            assert.ok(goal);
            const blocked = { ...goal, state: { ...goal.state, commitRevision: input.commitRevision } };
            await f.goals.save(blocked);
            assert.equal(f.triggers.queueRecord(goalId)?.status, "claimed");

            if (scenario === "timed out") context.mock.timers.enable({ apis: ["setTimeout"] });
            const response = resume();
            await beganResume.promise;
            if (scenario === "disconnected") {
                child.disconnect();
            } else {
                if (scenario === "stale") {
                    await f.goals.save({ ...blocked, state: { ...blocked.state, commitRevision: input.commitRevision + 1 } });
                }
                child.emit("message", { kind: "advance-result", requestId, goalId, result: { kind: "waiting", waitingFor: "blocked" } });
                await beganSettling.promise;
                assert.equal(resumeCommands, 0, "Resume must not overtake settlement of the previous progress");
                if (scenario === "timed out") {
                    context.mock.timers.tick(5_000);
                    const timedOut = await response;
                    assert.equal(timedOut.status, 409);
                    const receipt = await timedOut.json() as BrowserControlReceipt;
                    assert.equal(receipt.status, "rejected");
                    assert.equal(receipt.error, "RUN_CONTROL_UNAVAILABLE");
                }
                releaseSettlement.resolve();
                await progressAck.promise;
                assert.equal(f.triggers.queueRecord(goalId)?.status, "waiting");
            }

            if (scenario === "applied") {
                const accepted = await response;
                const body = await accepted.json() as BrowserControlReceipt;
                assert.equal(accepted.status, 202, JSON.stringify(body));
                assert.equal(body.status, "accepted");
                await resumeCommit;
                const saved = await f.goals.restore(goalId);
                assert.ok(saved);
                const receipt = findSessionInputRecord(saved, input.inputId);
                assert.equal(receipt?.status, "applied");
                assert.equal(receipt?.appliedRunId, runId);
                assert.equal(saved.state.run.status, "running");
                const replay = await resume();
                assert.equal(replay.status, 200, "Same input must recover its receipt");
                assert.equal((await replay.json() as BrowserControlReceipt).status, "existing");
                assert.equal(resumeCommands, 1);
            } else {
                if (scenario !== "timed out") {
                    const rejected = await response;
                    assert.equal(rejected.status, 409);
                    const receipt = await rejected.json() as BrowserControlReceipt;
                    assert.equal(receipt.status, "rejected");
                    assert.equal(receipt.error, scenario === "stale" ? "STALE_REVISION" : "RUN_CONTROL_UNAVAILABLE");
                }
                const current = await f.goals.restore(goalId);
                assert.ok(current);
                assert.equal(findSessionInputRecord(current, input.inputId), undefined);
                assert.equal(current.state.run.status, "waiting");
                assert.equal(resumeCommands, 0);
            }
        } finally {
            releaseSettlement.resolve();
            await f.scheduler.detachAll().catch(() => undefined);
            f.triggers.close();
            await f.owner.close();
            await rm(f.root, { recursive: true, force: true });
        }
    });
}

test("没有活跃 Worker 时拒绝 blocked 换模且不启动新进程", async () => {
    const fixture = await createTerminationFixture();
    const created = createWaitingGoal("goal-without-worker", "wait for the operator", fixture.workspace);
    await fixture.goals.save(created.goal);
    const before = await fixture.goals.restore(created.goal.id);
    assert.ok(before !== undefined);
    const selection: GoalModelSelection = {
        provider: "openai",
        modelId: "gpt-next",
        inputEstimator: { kind: "character-v1" },
    };

    try {
        assert.deepEqual(await fixture.scheduler.selectWaitingGoalModelSelection(
            created.goal.id,
            created.goal.state.run.id,
            created.goal.state.commitRevision ?? 0,
            selection,
        ), { ok: false, error: "RUN_NOT_RUNNING" });
        const after = await fixture.goals.restore(created.goal.id);
        assert.deepEqual(after, before);
        assert.deepEqual(await fixture.scheduler.processIds(), []);
    } finally {
        await disposeSchedulerFixture(fixture.scheduler);
        fixture.triggers.close();
        await fixture.owner.close();
        await rm(fixture.root, { recursive: true, force: true });
    }
});

test("work Trigger 的原始文本由 Worker Runtime 构造 Goal，Supervisor 持久化后发布创建响应", async () => {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-goal-creation-"));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    const dataDirectory = join(root, "data");
    await Promise.all([mkdir(workspace, { recursive: true }), mkdir(join(home, "agent-profiles"), { recursive: true }), mkdir(dataDirectory, { recursive: true })]);
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify({
        schemaVersion: 1,
        id: "default",
        name: "Worker-owned profile",
        description: "Profile loaded by Worker Runtime",
        systemPrompt: "Constructed inside Worker",
        instructions: ["Use worker configuration"],
        toolIds: [],
    }));
    const env = { LAZYGOAL_HOME: home, LLM_PROVIDER: "openai", LLM_MODEL: "gpt-4o-mini", LLM_API_KEY: "test" } as NodeJS.ProcessEnv;
    const owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    const triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
    const scheduler = new WorkerScheduler({
        owner, triggers, goals, cwd: workspace, dataDirectory, env,
        readPermissionProfile,
        retryFailedModelStage: unexpectedModelStageRetry,
        commitContinuation: unusedContinuation,
    });
    const intent = "Run this exact text:\n- preserve the original material";
    const work = workTrigger("worker-created-work", intent);
    const goalId = "goal-constructed-by-worker";
    try {
        const admission = await admitTrigger(owner, triggers, goals, never, work, principal, async (intent, reserved, workspaceMode) => {
            const authorizedWorkspace = { mode: workspaceMode, projectRoot: workspace, executionRoot: workspace } as const;
            const goal = await scheduler.createGoal({
                goalId: reserved ?? goalId,
                intent,
                modelSelection: { provider: "openai", modelId: "gpt-4o-mini", inputEstimator: { kind: "character-v1" } },
            }, authorizedWorkspace);
            return {
                goal,
                authorization: { workspace: authorizedWorkspace, toolIds: [] },
            };
        });
        assert.deepEqual(admission, { kind: "accepted", goalId });
        const savedGoal = await goals.restore(goalId);
        assert.ok(savedGoal !== undefined);
        assert.equal(savedGoal.definition.intent, intent);
        assert.equal(savedGoal.definition.profile.name, "Worker-owned profile");
        assert.equal(savedGoal.definition.profile.systemPrompt, "Constructed inside Worker");
        assert.equal(savedGoal.definition.promptBundleVersion, 1);
        assert.deepEqual(savedGoal.definition.memoryProtocol, { kind: "structured", version: 1 });
        assert.deepEqual(savedGoal.definition.modelContextProtocol, { kind: "trajectory-layered", version: 1 });
        assert.deepEqual(savedGoal.definition.contextRetrievalProtocol, { kind: "bm25-lite", version: 1 });
        assert.deepEqual(savedGoal.definition.executionPolicy, { maxSteps: 0 });
        assert.equal(triggers.queueRecord(goalId)?.triggerId, work.id);
        const created = triggers.listGoalTriggers(goalId).find((trigger) => trigger.type === "response"
            && trigger.payload.action === "goal_created");
        assert.ok(created !== undefined && created.type === "response");
        assert.deepEqual(created.payload, { action: "goal_created" });
        assert.equal(created.goalId, goalId);
        assert.equal(created.replyTo, work.id);
        assert.equal(triggers.routeStatus(created.id), "routed");
        assert.equal(scheduler.assignments().length, 0);
    } finally {
        await scheduler.closeIdle().catch(() => undefined);
        triggers.close();
        await owner.close();
        await rm(root, { recursive: true, force: true });
    }
});

test("Worker 在 Thinking 后分批保存普通正文，finish stop 后结算 Run", { timeout: 30000 }, async () => {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-streamed-answer-"));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    const dataDirectory = join(root, "data");
    await Promise.all([
        mkdir(workspace, { recursive: true }),
        mkdir(join(home, "agent-profiles"), { recursive: true }),
        mkdir(dataDirectory, { recursive: true }),
    ]);
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify({
        schemaVersion: 1,
        id: "default",
        name: "Test",
        description: "Test",
        systemPrompt: "Test",
        instructions: ["Reply directly without calling tools."],
        toolIds: [],
    }));

    let requestCount = 0;
    const responseText = "A streamed answer after the first checkpoint.";
    const server = createServer((request, response) => {
        requestCount += 1;
        response.writeHead(200, { "content-type": "text/event-stream" });
        const send = (delta: Record<string, unknown>, finishReason: string | null = null) => {
            response.write(`data: ${JSON.stringify({
                id: "worker-streamed-answer",
                object: "chat.completion.chunk",
                created: 0,
                model: "offline-test-model",
                choices: [{ index: 0, delta, finish_reason: finishReason }],
            })}\n\n`);
        };
        void (async () => {
            send({ reasoning_content: "Thinking through the requested answer." });
            await delay(1_100);
            send({ content: "**" });
            await delay(250);
            send({ content: responseText });
            send({}, "stop");
            response.end("data: [DONE]\n\n");
        })().catch((error: unknown) => {
            if (!response.headersSent) response.writeHead(500);
            response.end(String(error));
        });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert.ok(address !== null && typeof address !== "string");
    const env = {
        LAZYGOAL_HOME: home,
        LLM_PROVIDER: "openai-compatible",
        LLM_MODEL: "offline-test-model",
        LLM_API_KEY: "test",
        LLM_BASE_URL: `http://127.0.0.1:${address.port}/v1`,
        LLM_CONTEXT_WINDOW_TOKENS: "16000",
        LLM_MAX_OUTPUT_TOKENS: "4096",
        LLM_TOKENIZER_ENCODING: "cl100k_base",
    } as NodeJS.ProcessEnv;
    const owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    const triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
    const scheduler = new WorkerScheduler({
        owner, triggers, goals, cwd: workspace, dataDirectory, env,
        readPermissionProfile,
        retryFailedModelStage: unexpectedModelStageRetry,
        commitContinuation: unusedContinuation,
    });

    try {
        const admission = await admitTrigger(owner, triggers, goals, never,
            workTrigger("worker-streamed-answer-trigger", "Return a short streamed answer."), principal,
            async (intent, reservedGoalId, workspaceMode) => {
                const authorizedWorkspace = { mode: workspaceMode, projectRoot: workspace, executionRoot: workspace } as const;
                return {
                    goal: await scheduler.createGoal({
                        goalId: reservedGoalId ?? "goal-worker-streamed-answer",
                        intent,
                        modelSelection: { provider: "openai-compatible", modelId: "offline-test-model",
                            contextWindowTokens: 16000, maxOutputTokens: 4096, inputEstimator: { kind: "character-v1" } },
                    }, authorizedWorkspace),
                    authorization: { workspace: authorizedWorkspace, toolIds: [] },
                };
            });
        const goalId = acceptedGoalId(admission);
        await scheduler.pump();

        try {
            await waitFor(() => triggers.queueRecord(goalId)?.status === "terminal", 15_000);
        } catch (error) {
            const snapshot = await goals.restore(goalId);
            throw new Error(`${error instanceof Error ? error.message : String(error)}; requests=${requestCount}; `
                + `run=${JSON.stringify(snapshot?.state.run)}; messages=${JSON.stringify(snapshot?.state.messages)}`);
        }
        const snapshot = await goals.restore(goalId);
        assert.equal(snapshot?.state.run.status, "completed");
        const assistant = snapshot?.state.messages.filter((message) => message.role === "assistant"
            && message.runId === snapshot.state.run.id) ?? [];
        assert.equal(assistant.length, 1);
        const answer = assistant[0];
        assert.ok(answer !== undefined && answer.role === "assistant");
        assert.equal(answer.purpose, "answer");
        assert.equal(answer.content, `**${responseText}`);
        assert.equal(requestCount, 1);
    } finally {
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
        await scheduler.terminateAll().catch(() => undefined);
        triggers.close();
        await owner.close();
        await rm(root, { recursive: true, force: true });
    }
});

test("FIFO 派发让不同 Goal 并行，等待绑定保留，终态后复用匹配 Worker", async () => {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-scheduler-"));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    const dataDirectory = join(root, "data");
    await Promise.all([mkdir(workspace, { recursive: true }), mkdir(join(home, "agent-profiles"), { recursive: true }), mkdir(dataDirectory, { recursive: true })]);
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify({ schemaVersion: 1, id: "default", name: "Test", description: "Test", systemPrompt: "Test", instructions: ["Test"], toolIds: [] }));
    const env = { LAZYGOAL_HOME: home, LLM_PROVIDER: "openai", LLM_MODEL: "gpt-4o-mini", LLM_API_KEY: "test" } as NodeJS.ProcessEnv;
    const owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    const triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
    const factory = async (intent: string, reserved: string | undefined) => createWaitingGoal(reserved ?? `goal-${intent}`, intent, workspace);
    const event = (suffix: string) => workTrigger(`trigger-${suffix}`, `goal-${suffix}`);
    const acceptedIds: string[] = [];
    const clearedMetricsGoals: string[] = [];
    let cleanupGoalId: string | undefined;
    const scheduler = new WorkerScheduler({
        owner,
        triggers,
        goals,
        cwd: workspace,
        dataDirectory,
        env,
        readPermissionProfile,
        retryFailedModelStage: unexpectedModelStageRetry,
        commitContinuation: unusedContinuation,
        clearModelCallMetrics: (goalId) => {
            clearedMetricsGoals.push(goalId);
            if (goalId === cleanupGoalId) {
                throw new Error("metrics cleanup fault should not block worker exit recovery");
            }
        },
    });
    try {
        for (const suffix of ["a", "b"]) {
            const result = await admitTrigger(owner, triggers, goals, never, event(suffix), principal, factory);
            acceptedIds.push(acceptedGoalId(result));
        }
        await scheduler.pump();
        await waitFor(() => acceptedIds.every((goalId) => triggers.queueRecord(goalId)?.status === "waiting"));
        const records = acceptedIds.map((goalId) => triggers.queueRecord(goalId)!);
        assert.ok(records[0]!.sequence < records[1]!.sequence);
        assert.deepEqual(records.map((item) => item.triggerId), ["trigger-a", "trigger-b"]);
        assert.deepEqual(records.map((item) => item.status), ["waiting", "waiting"]);
        assert.notEqual(records[0]!.workerId, records[1]!.workerId);
        const pids = await scheduler.processIds();
        assert.equal(new Set(pids.map((item) => item.pid)).size, 2);
        assert.deepEqual(scheduler.assignments().map((item) => item.goalId).sort(), [...acceptedIds].sort());

        const staleCancel = cancelTrigger("cancel-trigger-stale-run", acceptedIds[0]!, "retired-run");
        await assert.rejects(scheduler.handleCancelTrigger(staleCancel, { ...principal, goalIds: [acceptedIds[0]!] }), /stale or missing Run/);
        assert.equal(triggers.routeStatus(staleCancel.id), undefined);
        assert.equal(triggers.queueRecord(acceptedIds[0]!)?.status, "waiting");
        assert.equal((await goals.restore(acceptedIds[0]!))?.state.run.status, "waiting");

        const firstCancel = cancelEvent("cancel-trigger-a", acceptedIds[0]!);
        const firstTerminal = await scheduler.handleCancelTrigger(firstCancel, { ...principal, goalIds: [acceptedIds[0]!] });
        assert.deepEqual(firstTerminal, { kind: "terminal", status: "cancelled" });
        assert.equal(triggers.queueRecord(acceptedIds[0]!)?.status, "terminal");
        assert.equal(triggers.routeStatus(firstCancel.id), "routed");
        assert.equal((await goals.restore(acceptedIds[0]!))?.state.run.interruption?.status, "finished");
        const firstReports = triggers.listGoalTriggers(acceptedIds[0]!).filter((trigger) => trigger.type === "response"
            && trigger.payload.action === "progress");
        const firstWaitingReport = firstReports.find((trigger) => trigger.type === "response" && trigger.payload.action === "progress"
            && trigger.payload.status === "waiting");
        assert.ok(firstWaitingReport !== undefined && firstWaitingReport.type === "response");
        assert.deepEqual(firstWaitingReport.payload, {
            action: "progress",
            runId: (await goals.restore(acceptedIds[0]!))!.state.run.id,
            status: "waiting",
            waitingFor: "blocked",
        });
        assert.equal(firstWaitingReport.replyTo, records[0]!.triggerId);
        assert.equal(triggers.routeStatus(firstWaitingReport.id), "routed");
        assert.equal(scheduler.assignments().some((item) => item.goalId === acceptedIds[0]), false);

        const third = await admitTrigger(owner, triggers, goals, never, event("c"), principal, factory);
        const thirdGoalId = acceptedGoalId(third);
        await scheduler.pump();
        await waitFor(() => triggers.queueRecord(thirdGoalId)?.status === "waiting");
        assert.equal(triggers.queueRecord(thirdGoalId)?.workerId, records[0]!.workerId);

        for (const [index, goalId] of [acceptedIds[1]!, thirdGoalId].entries()) {
            const suffix = `waiting-${index}`;
            const terminal = await scheduler.handleCancelTrigger(cancelEvent(`cancel-trigger-${suffix}`, goalId),
                { ...principal, goalIds: [goalId] });
            assert.deepEqual(terminal, { kind: "terminal", status: "cancelled" });
        }

        const fourth = await admitTrigger(owner, triggers, goals, never, event("d"), principal, factory);
        const fourthGoalId = acceptedGoalId(fourth);
        cleanupGoalId = fourthGoalId;
        await scheduler.pump();
        await waitFor(() => triggers.queueRecord(fourthGoalId)?.status === "waiting");
        const lostAssignment = triggers.queueRecord(fourthGoalId)!;
        const lostWorkerPid = (await scheduler.processIds()).find((item) => item.workerId === lostAssignment.workerId)?.pid;
        assert.ok(lostWorkerPid !== undefined);
        const unconfirmedTrigger = cancelEvent("cancel-trigger-d", fourthGoalId);
                const unconfirmedCancel = scheduler.handleCancelTrigger(unconfirmedTrigger,
            { ...principal, goalIds: [fourthGoalId] });
        process.kill(lostWorkerPid, "SIGKILL");
        await assert.rejects(unconfirmedCancel);
        assert.equal(triggers.queueRecord(fourthGoalId)?.status, "waiting");
        assert.equal(triggers.routeStatus(unconfirmedTrigger.id), "unrouted");
        assert.equal(scheduler.assignments().find((item) => item.workerId === lostAssignment.workerId)?.goalId, fourthGoalId);
        await waitFor(() => triggers.workerRecovery(fourthGoalId)?.status === "pending");
        assert.ok(clearedMetricsGoals.includes(acceptedIds[0]!));
        assert.ok(clearedMetricsGoals.includes(fourthGoalId));
        const recovery = triggers.workerRecovery(fourthGoalId);
        assert.ok(recovery !== undefined);
        const exitEvidence = triggers.read(recovery.lifecycleTriggerId);
        assert.ok(exitEvidence !== undefined && triggers.routeStatus(exitEvidence.id) === "routed");
        assert.equal(exitEvidence.type, "lifecycle");
        assert.equal(exitEvidence.target, "supervisor");
        assert.deepEqual(exitEvidence.payload, {
            action: "exited", outcome: "unexpected",
            processExit: { workerId: lostAssignment.workerId, generation: lostAssignment.generation },
        });
        assert.deepEqual(exitEvidence.source, { role: "supervisor" });
        const exitTriggerId = exitEvidence.id;
        const waitingCheckpoint = (await goals.restore(fourthGoalId))!;
        const runningBaseline = createGoal({
            modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: fourthGoalId, intent: waitingCheckpoint.definition.intent,
            runId: waitingCheckpoint.state.run.id, promptBundleVersion: 1, profile: waitingCheckpoint.definition.profile });
        const runningTransition = transition(runningBaseline.state.run, { kind: "start" });
        assert.equal(runningTransition.ok, true);
        await goals.save({ ...waitingCheckpoint, state: { ...waitingCheckpoint.state, run: runningTransition.state } });
        await assert.rejects(scheduler.handleWorkerRecoveryTrigger(
            resumeTrigger("resume-uncertain-fourth-trigger", fourthGoalId, waitingCheckpoint.state.run.id, exitTriggerId, false),
            { role: "user", externalId: "test-actor", mayCreateGoal: false, goalIds: [fourthGoalId] }));
        await goals.save(waitingCheckpoint);
        const resume = resumeTrigger("resume-fourth-trigger", fourthGoalId, waitingCheckpoint.state.run.id, exitTriggerId, false);
        if (!("replyTo" in resume)) assert.fail("Expected a recovery Trigger reply reference");
        assert.equal(resume.replyTo, exitTriggerId);
        const resumed = await scheduler.handleWorkerRecoveryTrigger(
            resume,
            { role: "user", externalId: "test-actor", mayCreateGoal: false, goalIds: [fourthGoalId] });
        assert.deepEqual(resumed, { kind: "resumed", goalId: fourthGoalId });
        assert.equal(triggers.routeStatus(resume.id), "routed");
        assert.equal(triggers.workerRecovery(fourthGoalId)?.status, "resumed");
        await scheduler.pump();
        await waitFor(() => triggers.queueRecord(fourthGoalId)?.status === "terminal");
        assert.equal(triggers.routeStatus(unconfirmedTrigger.id), "routed");
        assert.notEqual(triggers.queueRecord(fourthGoalId)?.workerId, lostAssignment.workerId);
        assert.equal((await goals.restore(fourthGoalId))?.state.run.status, "cancelled");
        const recoveredCancellation = await scheduler.handleCancelTrigger(
            cancelEvent("cancel-recovered-fourth-trigger", fourthGoalId),
            { role: "user", externalId: "test-actor", mayCreateGoal: false, goalIds: [fourthGoalId] });
        assert.deepEqual(recoveredCancellation, { kind: "terminal", status: "cancelled" });

        const fifth = await admitTrigger(owner, triggers, goals, never, event("e"), principal, factory);
        const fifthGoalId = acceptedGoalId(fifth);
        await scheduler.pump();
        await waitFor(() => triggers.queueRecord(fifthGoalId)?.status === "waiting");
        assert.notEqual(triggers.queueRecord(fifthGoalId)?.workerId, lostAssignment.workerId);
        const fifthCancellation = await scheduler.handleCancelTrigger(cancelEvent("cancel-fifth-trigger", fifthGoalId),
            { ...principal, goalIds: [fifthGoalId] });
        assert.deepEqual(fifthCancellation, { kind: "terminal", status: "cancelled" });
        await scheduler.closeIdle();
    } finally {
        if (cleanupGoalId !== undefined && triggers.queueRecord(cleanupGoalId)?.status !== "terminal") {
            await scheduler.handleCancelTrigger(cancelEvent("cleanup-recovery-cancel-trigger", cleanupGoalId),
                { role: "user", externalId: "test-actor", mayCreateGoal: false, goalIds: [cleanupGoalId] }).catch(() => undefined);
        }
        await scheduler.closeIdle().catch(() => undefined);
        triggers.close();
        await owner.close();
        await rm(root, { recursive: true, force: true });
    }
});

test("stored cancellation is rechecked against the Run current at routing time", { timeout: 15000 }, async () => {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-stale-cancel-recovery-"));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    const dataDirectory = join(root, "data");
    await Promise.all([mkdir(workspace, { recursive: true }), mkdir(join(home, "agent-profiles"), { recursive: true }), mkdir(dataDirectory, { recursive: true })]);
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify({ schemaVersion: 1, id: "default", name: "Test",
        description: "Test", systemPrompt: "Test", instructions: ["Test"], toolIds: [] }));
    const owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    const triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
    const scheduler = new WorkerScheduler({ owner, triggers, goals, cwd: workspace, dataDirectory,
        env: { LAZYGOAL_HOME: home, LLM_PROVIDER: "openai", LLM_MODEL: "gpt-4o-mini", LLM_API_KEY: "test" },
        readPermissionProfile,
        retryFailedModelStage: unexpectedModelStageRetry,
        commitContinuation: unusedContinuation,
    });
    const work = workTrigger("stale-cancel-routing-work", "Wait for a stale cancellation check");
    let goalId: string | undefined;
    let originalGoal: Awaited<ReturnType<typeof goals.restore>> = undefined;
    try {
        const accepted = await admitTrigger(owner, triggers, goals, never, work, principal, async (intent, reservedGoalId) =>
            createWaitingGoal(reservedGoalId ?? "goal-stale-cancel-routing", intent, workspace));
        goalId = acceptedGoalId(accepted);
        await scheduler.pump();
        await waitFor(() => triggers.queueRecord(goalId!)?.status === "waiting");
        originalGoal = await goals.restore(goalId);
        assert.ok(originalGoal !== undefined);

        const delayedCancel = cancelTrigger("stale-cancel-routing-event", goalId, originalGoal.state.run.id);
        receiveAuthorizedTrigger(triggers, delayedCancel, { ...principal, mayCreateGoal: false, goalIds: [goalId] });
        const replacementGoal = createWaitingGoal(`${goalId}-replacement`, "A later Run", workspace).goal;
        await goals.save({ ...originalGoal, state: replacementGoal.state });

        await scheduler.pump();
        assert.equal(triggers.routeStatus(delayedCancel.id), "unrouted");
        assert.equal(triggers.queueRecord(goalId)?.status, "waiting");
        assert.equal((await goals.restore(goalId))?.state.run.id, replacementGoal.state.run.id);
    } finally {
        if (goalId !== undefined && originalGoal !== undefined && triggers.queueRecord(goalId)?.status !== "terminal") {
            await goals.save(originalGoal).catch(() => undefined);
            await scheduler.pump().catch(() => undefined);
        }
        for (const worker of await scheduler.processIds().catch(() => [])) process.kill(worker.pid, "SIGKILL");
        await scheduler.closeIdle().catch(() => undefined);
        triggers.close();
        await owner.close();
        await rm(root, { recursive: true, force: true });
    }
});

test("活动模型调用收到取消后等待 Runtime 结算，再持久化终态报告", { timeout: 15000 }, async () => {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-cancel-active-"));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    const dataDirectory = join(root, "data");
    await Promise.all([mkdir(workspace, { recursive: true }), mkdir(join(home, "agent-profiles"), { recursive: true }), mkdir(dataDirectory, { recursive: true })]);
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify({ schemaVersion: 1, id: "default", name: "Test", description: "Test", systemPrompt: "Test", instructions: ["Test"], toolIds: [] }));
    let resolveRequest!: () => void;
    let resolveResponseClosed!: () => void;
    const modelRequest = new Promise<void>((resolve) => { resolveRequest = resolve; });
    const responseClosed = new Promise<void>((resolve) => { resolveResponseClosed = resolve; });
    const server = createServer((request, response) => {
        request.on("data", () => undefined);
        request.on("end", () => {
            response.writeHead(200, { "content-type": "application/json" });
            resolveRequest();
        });
        response.on("close", resolveResponseClosed);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert.ok(address !== null && typeof address !== "string");
    const env = {
        LAZYGOAL_HOME: home,
        LLM_PROVIDER: "openai-compatible",
        LLM_MODEL: "test",
        LLM_API_KEY: "test",
        LLM_BASE_URL: `http://127.0.0.1:${address.port}/v1`,
        LLM_CONTEXT_WINDOW_TOKENS: "16000",
        LLM_MAX_OUTPUT_TOKENS: "4096",
        LLM_TOKENIZER_ENCODING: "cl100k_base",
    } as NodeJS.ProcessEnv;
    const owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    const triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
    const scheduler = new WorkerScheduler({
        owner, triggers, goals, cwd: workspace, dataDirectory, env,
        readPermissionProfile,
        retryFailedModelStage: unexpectedModelStageRetry,
        commitContinuation: unusedContinuation,
    });
    const factory = async (intent: string, reserved: string | undefined) => {
        const goal = createGoal({ ...currentProtocols, id: reserved ?? "goal-active-cancel", runId: "run-active-cancel", intent,
            promptBundleVersion: 1, modelSelection: { provider: "openai-compatible", modelId: "test", contextWindowTokens: 16000,
                maxOutputTokens: 4096, inputEstimator: { kind: "character-v1" } },
            profile: { id: "default", systemPrompt: "Test", instructions: ["Test"], toolIds: [] } });
        return { goal, authorization: { workspace: { mode: "shared" as const, projectRoot: workspace, executionRoot: workspace }, toolIds: [] } };
    };
    const input = workTrigger("active-cancel-work-trigger", "wait for cancellation");
    try {
        const accepted = await admitTrigger(owner, triggers, goals, never, input, principal, factory);
        const goalId = acceptedGoalId(accepted);
        await scheduler.pump();
        await withTimeout(modelRequest, 5000, `Model request was not received; queue=${JSON.stringify(triggers.queueRecord(goalId))}`);
        const runningGoal = await goals.restore(goalId);
        assert.equal(runningGoal?.state.run.status, "running");
        const runningReport = triggers.listGoalTriggers(goalId).find((trigger) => trigger.type === "response"
            && trigger.payload.action === "progress" && trigger.payload.status === "running");
        assert.ok(runningReport !== undefined && runningReport.type === "response");
        assert.deepEqual(runningReport.payload, { action: "progress", runId: runningGoal!.state.run.id, status: "running" });
        assert.equal(runningReport.replyTo, input.id);
        assert.equal(triggers.routeStatus(runningReport.id), "routed");

        const cancel = scheduler.handleCancelTrigger(cancelTrigger("active-cancel-trigger", goalId, runningGoal!.state.run.id),
            { ...principal, goalIds: [goalId] });
        const cancelResult = await withTimeout(cancel, 5000, "Cancellation did not settle");
        assert.deepEqual(cancelResult, { kind: "terminal", status: "cancelled" });
        await withTimeout(responseClosed, 5000, "Worker did not abort the active model request");
        assert.equal(triggers.routeStatus("active-cancel-trigger"), "routed");
        assert.equal((await goals.restore(goalId))?.state.run.interruption?.status, "finished");
        assert.equal(triggers.queueRecord(goalId)?.status, "terminal");
        const cancelledReport = triggers.listGoalTriggers(goalId).find((trigger) => trigger.type === "response"
            && trigger.payload.action === "cancelled");
        assert.ok(cancelledReport !== undefined && cancelledReport.type === "response");
        assert.deepEqual(cancelledReport.payload, { action: "cancelled", runId: runningGoal!.state.run.id });
        assert.equal(cancelledReport.replyTo, input.id);
        assert.equal(triggers.routeStatus(cancelledReport.id), "routed");
        await scheduler.closeIdle();
    } finally {
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
        const pids = await scheduler.processIds().catch(() => []);
        for (const worker of pids) process.kill(worker.pid, "SIGKILL");
        await scheduler.closeIdle().catch(() => undefined);
        triggers.close();
        await owner.close();
        await rm(root, { recursive: true, force: true });
    }
});

test("Stop preserves the saved failure when the Worker operation is still settling", { timeout: 30000 }, async (context) => {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-failed-response-"));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    const dataDirectory = join(root, "data");
    await Promise.all([mkdir(workspace, { recursive: true }), mkdir(join(home, "agent-profiles"), { recursive: true }), mkdir(dataDirectory, { recursive: true })]);
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify({ schemaVersion: 1, id: "default", name: "Test", description: "Test", systemPrompt: "Test", instructions: ["Test"], toolIds: [] }));
    let modelRequests = 0;
    const server = createServer((request, response) => {
        request.on("data", () => undefined);
        request.on("end", () => {
            modelRequests += 1;
            response.writeHead(503, { "content-type": "application/json" });
            response.end(JSON.stringify({ error: { message: "offline test failure", type: "server_error", code: "service_unavailable" } }));
        });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert.ok(address !== null && typeof address !== "string");
    const env = {
        LAZYGOAL_HOME: home,
        LLM_PROVIDER: "openai-compatible",
        LLM_MODEL: "test",
        LLM_API_KEY: "test",
        LLM_BASE_URL: `http://127.0.0.1:${address.port}/v1`,
        LLM_CONTEXT_WINDOW_TOKENS: "16000",
        LLM_MAX_OUTPUT_TOKENS: "4096",
        LLM_TOKENIZER_ENCODING: "cl100k_base",
    } as NodeJS.ProcessEnv;
    const owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    const triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
    const failedSnapshotSaved = Promise.withResolvers<void>();
    const acknowledgeFailedSnapshot = Promise.withResolvers<void>();
    const saveGoal = goals.save.bind(goals);
    context.mock.method(goals, "save", async (goal: Parameters<typeof saveGoal>[0]) => {
        await saveGoal(goal);
        if (goal.state.run.status === "failed") {
            failedSnapshotSaved.resolve();
            await acknowledgeFailedSnapshot.promise;
        }
    });
    const scheduler = new WorkerScheduler({
        owner, triggers, goals, cwd: workspace, dataDirectory, env,
        readPermissionProfile,
        retryFailedModelStage: unexpectedModelStageRetry,
        commitContinuation: unusedContinuation,
    });
    const work = workTrigger("failed-run-work-trigger", "Fail after transient model errors");
    try {
        const accepted = await admitTrigger(owner, triggers, goals, never, work, principal, async (intent, reservedGoalId) => ({
            goal: createGoal({ ...currentProtocols, id: reservedGoalId ?? "goal-failed-response", runId: "run-failed-response", intent,
                promptBundleVersion: 1,
                modelSelection: { provider: "openai-compatible", modelId: "test", contextWindowTokens: 16000,
                    maxOutputTokens: 4096, inputEstimator: { kind: "character-v1" } },
                profile: { id: "default", systemPrompt: "Test", instructions: ["Test"], toolIds: [] } }),
            authorization: { workspace: { mode: "shared" as const, projectRoot: workspace, executionRoot: workspace },
                toolIds: [] },
        }));
        const goalId = acceptedGoalId(accepted);
        await scheduler.pump();
        await withTimeout(failedSnapshotSaved.promise, 20000, "The failed snapshot was not saved");
        const stop = cancelTrigger("stop-after-failed-snapshot", goalId, "run-failed-response");
        const stopping = scheduler.handleCancelTrigger(stop, { ...principal, goalIds: [goalId] });
        const earlyOutcome = stopping.then(() => "returned", () => "rejected");
        await waitFor(() => triggers.routeStatus(stop.id) !== undefined);
        assert.equal(await Promise.race([earlyOutcome, delay(250, "pending")]), "pending");
        assert.notEqual(triggers.queueRecord(goalId)?.status, "terminal");
        assert.equal(scheduler.assignments()[0]?.goalId, goalId);
        acknowledgeFailedSnapshot.resolve();
        assert.deepEqual(await stopping, { kind: "terminal", status: "failed" });
        assert.equal(triggers.routeStatus(stop.id), "routed");
        await waitFor(() => triggers.queueRecord(goalId)?.status === "terminal", 20000);
        const failedGoal = await goals.restore(goalId);
        assert.ok(failedGoal !== undefined);
        assert.equal(failedGoal.state.run.status, "failed");
        assert.ok(modelRequests >= 1);
        const failedReports = triggers.listGoalTriggers(goalId).filter((trigger) => trigger.type === "response"
            && trigger.payload.action === "failed");
        assert.equal(failedReports.length, 1);
        const [failedReport] = failedReports;
        assert.ok(failedReport !== undefined && failedReport.type === "response");
        assert.deepEqual(failedReport.payload, { action: "failed", runId: failedGoal.state.run.id });
        assert.equal(failedReport.replyTo, work.id);
        assert.equal(triggers.routeStatus(failedReport.id), "routed");
        await scheduler.closeIdle();
    } finally {
        acknowledgeFailedSnapshot.resolve();
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
        const pids = await scheduler.processIds().catch(() => []);
        for (const worker of pids) process.kill(worker.pid, "SIGKILL");
        await scheduler.closeIdle().catch(() => undefined);
        triggers.close();
        await owner.close();
        await rm(root, { recursive: true, force: true });
    }
});

test("新 Supervisor 恢复未路由 work 与 cancel Trigger，并接管 Worker", { timeout: 20000 }, async (t) => {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-supervisor-reconnect-"));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    const dataDirectory = join(root, "data");
    await Promise.all([mkdir(workspace, { recursive: true }), mkdir(join(home, "agent-profiles"), { recursive: true }), mkdir(dataDirectory, { recursive: true })]);
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify({ schemaVersion: 1, id: "default", name: "Test", description: "Test", systemPrompt: "Test", instructions: ["Test"], toolIds: [] }));
    const originalOwner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    const originalTriggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
    const reconnectTrigger = workTrigger("reconnect-trigger", "reconnect");
    originalTriggers.receive(reconnectTrigger);
    const goalId = "goal-reconnect";
    assert.equal(originalTriggers.routeStatus(reconnectTrigger.id), "unrouted");
    originalTriggers.close();
    await originalOwner.close();

    const supervisor = fork(fileURLToPath(new URL("./worker-scheduler-supervisor-fixture.ts", import.meta.url)), [], {
        cwd: workspace,
        env: { ...process.env, LG_TEST_DATA_DIRECTORY: dataDirectory, LG_TEST_WORKSPACE: workspace, LG_TEST_HOME: home },
        execArgv: process.execArgv,
        stdio: ["ignore", "inherit", "inherit", "ipc"],
    });
    let originalWorkerPid: number | undefined;
    let originalWorkerId: string | undefined;
    try {
        const ready = await withTimeout(new Promise<{ readonly workers: readonly { readonly workerId: string; readonly pid: number }[] }>((resolve, reject) => {
            supervisor.on("message", (message: unknown) => {
                if (typeof message === "object" && message !== null && "kind" in message && message.kind === "ready"
                    && "workers" in message && Array.isArray(message.workers)) resolve(message as { readonly workers: readonly { readonly workerId: string; readonly pid: number }[] });
            });
            supervisor.once("error", reject);
            supervisor.once("exit", (code) => reject(new Error(`Supervisor fixture exited before ready (${code})`)));
        }), 10000, "Supervisor fixture did not start");
        assert.equal(ready.workers.length, 1);
        originalWorkerId = ready.workers[0]?.workerId;
        originalWorkerPid = ready.workers[0]?.pid;
        assert.ok(originalWorkerId !== undefined && originalWorkerPid !== undefined);
        const beforeExitStore = new TriggerStore(join(dataDirectory, "triggers.db"));
        let cancelAfterRestart: ReturnType<typeof cancelTrigger> | undefined;
        try {
            assert.equal(beforeExitStore.routeStatus(reconnectTrigger.id), "routed");
            assert.equal(beforeExitStore.queueRecord(goalId)?.triggerId, reconnectTrigger.id);
            await waitFor(() => beforeExitStore.queueRecord(goalId)?.status === "waiting");
            const reconnectGoal = await goals.restore(goalId);
            assert.ok(reconnectGoal !== undefined);
            cancelAfterRestart = cancelTrigger("cancel-after-restart", goalId, reconnectGoal.state.run.id);
            receiveAuthorizedTrigger(beforeExitStore, cancelAfterRestart, { ...principal, mayCreateGoal: false, goalIds: [goalId] });
            assert.equal(beforeExitStore.routeStatus(cancelAfterRestart.id), "unrouted");
        } finally { beforeExitStore.close(); }

        supervisor.kill("SIGKILL");
        await new Promise<void>((resolve) => supervisor.once("exit", () => resolve()));
        const owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
        const triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
        const scheduler = new WorkerScheduler({ owner, triggers, goals, cwd: workspace, dataDirectory,
            env: { LAZYGOAL_HOME: home, LLM_PROVIDER: "openai", LLM_MODEL: "gpt-4o-mini", LLM_API_KEY: "test" },
            readPermissionProfile,
            retryFailedModelStage: unexpectedModelStageRetry,
            commitContinuation: unusedContinuation,
        });
        const delivery = Promise.withResolvers<Parameters<SupervisorWorkerProcess["cancel"]>>();
        const allowDelivery = Promise.withResolvers<void>();
        const released = Promise.withResolvers<void>();
        const cancel = SupervisorWorkerProcess.prototype.cancel;
        const confirmTerminal = SupervisorWorkerProcess.prototype.confirmTerminal;
        try {
            assert.ok(cancelAfterRestart?.type === "instruction" && cancelAfterRestart.payload.action === "cancel");
            const deliveries = t.mock.method(SupervisorWorkerProcess.prototype, "cancel",
                async function (this: SupervisorWorkerProcess, ...args: Parameters<SupervisorWorkerProcess["cancel"]>) {
                    delivery.resolve(args);
                    await allowDelivery.promise;
                    return cancel.apply(this, args);
                });
            t.mock.method(SupervisorWorkerProcess.prototype, "confirmTerminal", function (this: SupervisorWorkerProcess, id: string) {
                confirmTerminal.call(this, id);
                if (id === goalId && this.assignedGoalId === undefined) released.resolve();
            });

            // 接管后可以完成 pump，Stop 的真正投递和终态结算仍由原 Worker 异步完成。
            await withTimeout(scheduler.pump(), 5000, "Supervisor pump did not return before cancellation delivery");
            const [targetGoalId, targetRunId, inputId] = await withTimeout(delivery.promise, 5000, "Stored cancellation was not replayed");
            assert.deepEqual({ targetGoalId, targetRunId, inputId }, {
                targetGoalId: goalId,
                targetRunId: cancelAfterRestart.payload.runId,
                inputId: cancelAfterRestart.id,
            });
            assert.equal(triggers.routeStatus(inputId), "unrouted");
            assert.equal(triggers.queueRecord(goalId)?.status, "waiting");
            assert.deepEqual(scheduler.assignments(), [{ workerId: originalWorkerId, goalId }]);

            allowDelivery.resolve();
            await withTimeout(released.promise, 5000, "Supervisor did not settle and release the reconnected Worker");
            assert.equal(deliveries.mock.callCount(), 1);
            assert.deepEqual(scheduler.assignments(), [{ workerId: originalWorkerId }]);
            assert.deepEqual(await scheduler.processIds(), [{ workerId: originalWorkerId, pid: originalWorkerPid }]);
            assert.equal(triggers.routeStatus(inputId), "routed");
            assert.equal(triggers.queueRecord(goalId)?.status, "terminal");
            const stoppedGoal = await goals.restore(goalId);
            assert.equal(stoppedGoal?.state.run.status, "cancelled");
            const stopReceipt = stoppedGoal?.state.inputLedger?.find(record => record.inputId === inputId);
            assert.equal(stopReceipt?.kind, "interrupt");
            assert.equal(stopReceipt?.status, "applied");
        } finally {
            allowDelivery.resolve();
            await scheduler.terminateAll().catch(() => undefined);
            triggers.close();
            await owner.close();
        }
    } finally {
        if (supervisor.exitCode === null) supervisor.kill("SIGKILL");
        if (originalWorkerPid !== undefined) {
            try { process.kill(originalWorkerPid, "SIGKILL"); } catch { /* Worker already exited. */ }
        }
        await rm(root, { recursive: true, force: true });
    }
});

test("Supervisor 断开后 Worker 用本地检查点完成已授权工具并在重连时回放", { timeout: 30000 }, async () => {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-offline-action-"));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    const dataDirectory = join(root, "data");
    await Promise.all([
        mkdir(workspace, { recursive: true }),
        mkdir(join(home, "agent-profiles"), { recursive: true }),
        mkdir(dataDirectory, { recursive: true }),
    ]);
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify({
        schemaVersion: 1,
        id: "default",
        name: "Test",
        description: "Test",
        systemPrompt: "Test",
        instructions: ["Run the requested shell command once."],
        toolIds: ["bash"],
    }));

    let workStage = 0;
    let bashCallCount = 0;
    const modelRequests: { readonly tools: readonly string[]; readonly evidenceSequences: readonly number[] }[] = [];
    const server = createServer((request, response) => {
        void (async () => {
            let bodyText = "";
            request.setEncoding("utf8");
            for await (const chunk of request) bodyText += chunk;
            const body = JSON.parse(bodyText) as Record<string, unknown>;
            const toolNames = Array.isArray(body.tools)
                ? body.tools.flatMap((tool) => typeof tool === "object" && tool !== null && "function" in tool
                    && typeof tool.function === "object" && tool.function !== null && "name" in tool.function
                    && typeof tool.function.name === "string" ? [tool.function.name] : [])
                : [];
            const messages = Array.isArray(body.messages) ? body.messages : [];
            const requestText = JSON.stringify(messages);
            const evidenceMatches = [...requestText.matchAll(/Valid committed evidence sequences: ([0-9, ]+)/g)];
            const evidenceSequences = evidenceMatches.at(-1)?.[1]?.split(",").map((value) => Number(value.trim()))
                .filter(Number.isSafeInteger) ?? [];
            modelRequests.push({ tools: toolNames, evidenceSequences });
            workStage += 1;
            const scripted = workStage === 1
                ? ["system_start_run_stage", { target: "完成离线工具执行", acceptanceCriteria: ["命令完成且只执行一次"] }]
                : workStage === 2
                    ? ["system_find_tools", { query: "bash" }]
                    : workStage === 3
                        ? ["bash", { command: "printf started > offline-started.txt; sleep 2; printf finished > offline-finished.txt" }]
                        : workStage === 4
                        ? ["system_complete_run_stage", { summary: "命令已完成", evidenceSequences }]
                        : undefined;
            if (workStage >= 5) {
                response.writeHead(200, { "content-type": "text/event-stream" });
                response.end(permissionTestTextFrames("命令已完成"));
                return;
            }
            if (scripted === undefined) {
                response.writeHead(500);
                response.end("No further test model calls are expected");
                return;
            }
            if (scripted[0] === "bash") bashCallCount += 1;
            response.writeHead(200, { "content-type": "text/event-stream" });
            response.end(permissionTestToolFrames(scripted[0] as string, scripted[1] as Record<string, unknown>, `offline-call-${workStage}`));
        })().catch((error: unknown) => {
            response.writeHead(500);
            response.end(String(error));
        });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert.ok(address !== null && typeof address !== "string");
    const env = {
        LAZYGOAL_HOME: home,
        LLM_PROVIDER: "openai-compatible",
        LLM_MODEL: "offline-test-model",
        LLM_API_KEY: "test",
        LLM_BASE_URL: `http://127.0.0.1:${address.port}/v1`,
        LLM_CONTEXT_WINDOW_TOKENS: String(TOOL_WORKFLOW_WINDOW_TOKENS),
        LLM_MAX_OUTPUT_TOKENS: "4096",
        LLM_TOKENIZER_ENCODING: "cl100k_base",
    } as NodeJS.ProcessEnv;
    let owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    let triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
    const metricPhases: string[] = [];
    let metricNotifyThrew = false;
    let scheduler = new WorkerScheduler({
        owner,
        triggers,
        goals,
        cwd: workspace,
        dataDirectory,
        env,
        readPermissionProfile,
        retryFailedModelStage: unexpectedModelStageRetry,
        commitContinuation: unusedContinuation,
        notifyModelCallMetric: (event) => {
            metricPhases.push(event.phase);
            if (!metricNotifyThrew) {
                metricNotifyThrew = true;
                throw new Error("metrics observer fault should be isolated");
            }
        },
    });
    let workerPid: number | undefined;
    let oldStoresClosed = false;
    let restartedStores: { readonly owner: SupervisorOwnership; readonly triggers: TriggerStore; readonly scheduler: WorkerScheduler } | undefined;
    try {
        const admitted = await admitTrigger(owner, triggers, goals, never,
            workTrigger("offline-action-trigger", "Execute the delayed offline command"), principal, async (intent, reservedGoalId) => ({
            goal: createGoal({ ...currentProtocols, id: reservedGoalId ?? "goal-offline-action", runId: "run-offline-action", intent,
                promptBundleVersion: 1,
                modelSelection: { provider: "openai-compatible", modelId: "offline-test-model", contextWindowTokens: TOOL_WORKFLOW_WINDOW_TOKENS,
                    maxOutputTokens: 4096, inputEstimator: { kind: "character-v1" } },
                profile: { id: "default", systemPrompt: "Test", instructions: ["Run the requested shell command once."], toolIds: ["bash"] } }),
            authorization: { workspace: { mode: "shared" as const, projectRoot: workspace, executionRoot: workspace },
                toolIds: ["bash"] },
        }));
        const goalId = acceptedGoalId(admitted);
        await scheduler.pump();
        await waitFor(() => existsSync(join(workspace, "offline-started.txt")));
        const worker = (await scheduler.processIds())[0];
        assert.ok(worker !== undefined);
        workerPid = worker.pid;

        await scheduler.detachAll();
        triggers.close();
        await owner.close();
        oldStoresClosed = true;

        const workerDigest = createHash("sha256").update(worker.workerId).digest("hex");
        const journalPath = join(dataDirectory, "worker-processes", `${workerDigest}.journal.json`);
        await waitFor(() => existsSync(join(workspace, "offline-finished.txt")));
        try {
            await waitFor(() => {
            try {
                const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
                    readonly snapshot?: { readonly id?: string; readonly state?: { readonly run?: { readonly status?: string } } };
                    readonly outbox?: readonly { readonly kind?: string; readonly goalId?: string; readonly result?: { readonly kind?: string; readonly status?: string } }[];
                };
                return journal.snapshot?.id === goalId && journal.snapshot.state?.run?.status === "completed"
                    && journal.outbox?.some((item) => item.kind === "advance-result" && item.goalId === goalId
                        && item.result?.kind === "terminal" && item.result.status === "completed") === true;
            } catch {
                return false;
            }
            });
        } catch (error) {
            const journal = existsSync(journalPath) ? JSON.parse(readFileSync(journalPath, "utf8")) as {
                readonly snapshot?: { readonly id?: string; readonly state?: { readonly run?: Record<string, unknown> } };
                readonly outbox?: readonly { readonly kind?: string; readonly goalId?: string; readonly result?: unknown }[];
            } : undefined;
            const outbox = journal?.outbox?.map(({ kind, goalId: itemGoalId, result }) => ({ kind, goalId: itemGoalId, result }));
            throw new Error(`${error instanceof Error ? error.message : String(error)}; workStage=${workStage}; modelRequests=${JSON.stringify(modelRequests)}; `
                + `snapshot=${JSON.stringify(journal?.snapshot?.state?.run).slice(0, 3500)}; outbox=${JSON.stringify(outbox)}`);
        }
        assert.equal(await readFile(join(workspace, "offline-finished.txt"), "utf8"), "finished");
        assert.equal(bashCallCount, 1);
        assert.ok(metricPhases.includes("started"));
        assert.ok(metricPhases.includes("finished"));

        owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
        triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
        scheduler = new WorkerScheduler({ owner, triggers, goals, cwd: workspace, dataDirectory, env,
            readPermissionProfile,
            retryFailedModelStage: unexpectedModelStageRetry,
            commitContinuation: unusedContinuation,
        });
        restartedStores = { owner, triggers, scheduler };
        await scheduler.pump();
        await waitFor(() => triggers.queueRecord(goalId)?.status === "terminal");
        const completedGoal = await goals.restore(goalId);
        assert.equal(completedGoal?.state.run.status, "completed");
        assert.ok(completedGoal !== undefined);
        const finalAnswer = completedGoal.state.messages.filter((message) => message.role === "assistant"
            && message.runId === completedGoal.state.run.id && message.purpose === "answer").at(-1);
        assert.ok(finalAnswer !== undefined);
        const completedReport = triggers.listGoalTriggers(goalId).find((trigger) => trigger.type === "response"
            && trigger.payload.action === "completed");
        assert.ok(completedReport !== undefined && completedReport.type === "response");
        assert.deepEqual(completedReport.payload, {
            action: "completed", runId: completedGoal.state.run.id, answer: finalAnswer.content,
        });
        assert.equal(completedReport.replyTo, "offline-action-trigger");
        assert.equal(triggers.routeStatus(completedReport.id), "routed");
        await scheduler.closeIdle();
    } finally {
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
        if (workerPid !== undefined) {
            try { process.kill(workerPid, "SIGKILL"); } catch { /* Worker already exited. */ }
        }
        if (restartedStores !== undefined) {
            await restartedStores.scheduler.detachAll().catch(() => undefined);
            restartedStores.triggers.close();
            await restartedStores.owner.close().catch(() => undefined);
        } else if (!oldStoresClosed) {
            await scheduler.detachAll().catch(() => undefined);
            triggers.close();
            await owner.close().catch(() => undefined);
        }
        await rm(root, { recursive: true, force: true });
    }
});

test("terminateAll 终止持有 waiting Goal 的 Worker 并持久化可恢复退出证据", { timeout: 20000 }, async () => {
    const fixture = await createTerminationFixture();
    const { scheduler, triggers, goals, owner, dataDirectory } = fixture;
    try {
        const admission = await admitTrigger(owner, triggers, goals, never,
            workTrigger("terminate-waiting-trigger", "terminate waiting"), principal, fixture.factory);
        const goalId = acceptedGoalId(admission);
        await scheduler.pump();
        await waitFor(() => triggers.queueRecord(goalId)?.status === "waiting");
        const binding = triggers.queueRecord(goalId);
        assert.ok(binding?.workerId !== undefined && binding.generation !== undefined);
        const pid = (await scheduler.processIds()).find((item) => item.workerId === binding.workerId)?.pid;
        assert.ok(pid !== undefined);
        assert.equal(triggers.workerRecovery(goalId), undefined);

        await scheduler.terminateAll();

        const queue = triggers.queueRecord(goalId);
        assert.equal(queue?.status, "waiting");
        assert.equal(queue?.workerId, binding.workerId);
        assert.equal(queue?.generation, binding.generation);
        const recovery = triggers.workerRecovery(goalId);
        assert.equal(recovery?.status, "pending");
        assert.ok(recovery !== undefined);
        const evidence = triggers.read(recovery.lifecycleTriggerId);
        assert.ok(evidence !== undefined);
        assert.equal(triggers.routeStatus(evidence.id), "routed");
        assert.equal(evidence.type, "lifecycle");
        assert.equal(evidence.target, "supervisor");
        assert.deepEqual(evidence.source, { role: "supervisor" });
        assert.deepEqual(evidence.payload, {
            action: "exited", outcome: "unexpected",
            processExit: { workerId: binding.workerId, generation: binding.generation },
        });
        assert.deepEqual(await listWorkerProcessRegistrations(dataDirectory), []);
        assert.deepEqual(scheduler.assignments(), []);
        await waitFor(() => processIsGone(pid), 5000);
        assert.equal((await goals.restore(goalId))?.state.run.status, "waiting");
    } finally {
        await disposeSchedulerFixture(scheduler);
        triggers.close();
        await owner.close();
        await rm(fixture.root, { recursive: true, force: true });
    }
});

test("detachAll 不为仍存活的 waiting Worker 伪造退出证据", { timeout: 20000 }, async () => {
    const fixture = await createTerminationFixture();
    const { scheduler, triggers, goals, owner, dataDirectory } = fixture;
    let pid: number | undefined;
    try {
        const admission = await admitTrigger(owner, triggers, goals, never,
            workTrigger("detach-waiting-trigger", "detach waiting"), principal, fixture.factory);
        const goalId = acceptedGoalId(admission);
        await scheduler.pump();
        await waitFor(() => triggers.queueRecord(goalId)?.status === "waiting");
        const binding = triggers.queueRecord(goalId);
        assert.ok(binding?.workerId !== undefined);
        pid = (await scheduler.processIds()).find((item) => item.workerId === binding.workerId)?.pid;
        assert.ok(pid !== undefined);

        await scheduler.detachAll();

        assert.equal(triggers.workerRecovery(goalId), undefined);
        assert.equal(triggers.queueRecord(goalId)?.status, "waiting");
        assert.equal((await listWorkerProcessRegistrations(dataDirectory)).length, 1);
        assert.doesNotThrow(() => process.kill(pid!, 0));
    } finally {
        if (pid !== undefined) {
            try { process.kill(pid, "SIGKILL"); } catch { /* Worker already exited. */ }
        }
        triggers.close();
        await owner.close();
        await rm(fixture.root, { recursive: true, force: true });
    }
});

test("被新 Supervisor 接管的 Worker 在终止时同样留下恢复证据", { timeout: 30000 }, async () => {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-adopted-terminate-"));
    const workspace = join(root, "workspace");
    const home = join(root, "home");
    const dataDirectory = join(root, "data");
    await Promise.all([mkdir(workspace, { recursive: true }), mkdir(join(home, "agent-profiles"), { recursive: true }), mkdir(dataDirectory, { recursive: true })]);
    await writeFile(join(home, "agent-profiles", "default.json"), JSON.stringify({ schemaVersion: 1, id: "default", name: "Test", description: "Test", systemPrompt: "Test", instructions: ["Test"], toolIds: [] }));
    const env = { LAZYGOAL_HOME: home, LLM_PROVIDER: "openai", LLM_MODEL: "gpt-4o-mini", LLM_API_KEY: "test" } as NodeJS.ProcessEnv;

    const setupOwner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
    const setupTriggers = new TriggerStore(join(dataDirectory, "triggers.db"));
    setupTriggers.receive(workTrigger("adopted-terminate-trigger", "adopted-terminate"));
    setupTriggers.close();
    await setupOwner.close();

    const supervisor = fork(fileURLToPath(new URL("./worker-scheduler-supervisor-fixture.ts", import.meta.url)), [], {
        cwd: workspace,
        env: { ...process.env, LG_TEST_DATA_DIRECTORY: dataDirectory, LG_TEST_WORKSPACE: workspace, LG_TEST_HOME: home },
        execArgv: process.execArgv,
        stdio: ["ignore", "inherit", "inherit", "ipc"],
    });
    let pid: number | undefined;
    try {
        const ready = await withTimeout(new Promise<{ readonly workers: readonly { readonly workerId: string; readonly pid: number }[] }>((resolve, reject) => {
            supervisor.on("message", (message: unknown) => {
                if (typeof message === "object" && message !== null && "kind" in message && message.kind === "ready"
                    && "workers" in message && Array.isArray(message.workers)) resolve(message as { readonly workers: readonly { readonly workerId: string; readonly pid: number }[] });
            });
            supervisor.once("error", reject);
            supervisor.once("exit", (code) => reject(new Error(`Supervisor fixture exited before ready (${code})`)));
        }), 10000, "Supervisor fixture did not start");
        pid = ready.workers[0]?.pid;
        assert.ok(pid !== undefined);
        const observed = new TriggerStore(join(dataDirectory, "triggers.db"));
        try {
            await waitFor(() => observed.goalQueueRecords().some((record) => record.status === "waiting"));
        } finally {
            observed.close();
        }
        supervisor.kill("SIGKILL");
        await new Promise<void>((resolve) => supervisor.once("exit", () => resolve()));

        const owner = new SupervisorOwnership(join(dataDirectory, "owner.db"));
        const triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
        const goals = new JsonFileGoalStore(join(dataDirectory, "goals"));
        const scheduler = new WorkerScheduler({
            owner, triggers, goals, cwd: workspace, dataDirectory, env,
            readPermissionProfile,
            retryFailedModelStage: unexpectedModelStageRetry,
            commitContinuation: unusedContinuation,
        });
        try {
            await scheduler.pump();
            await waitFor(() => triggers.goalQueueRecords().some((record) => record.status === "waiting"));
            const waitingRecord = triggers.goalQueueRecords().find((record) => record.status === "waiting");
            assert.ok(waitingRecord !== undefined);
            const goalId = waitingRecord.goalId;
            assert.deepEqual(await scheduler.processIds(), [{ workerId: triggers.queueRecord(goalId)!.workerId, pid }]);

            await scheduler.terminateAll();

            const recovery = triggers.workerRecovery(goalId);
            assert.equal(recovery?.status, "pending");
            assert.ok(recovery !== undefined);
            const evidence = triggers.read(recovery.lifecycleTriggerId);
            assert.ok(evidence !== undefined);
            assert.equal(triggers.routeStatus(evidence.id), "routed");
            assert.equal(evidence.type, "lifecycle");
            assert.equal(evidence.payload.action, "exited");
            const processExit = evidence.payload.processExit;
            // 已接管 Worker 的控制连接可能先关闭；只有 OS 确认退出时才记录身份。
            assert.deepEqual(evidence.payload, {
                action: "exited", outcome: "unexpected",
                ...(processExit === undefined ? {} : {
                    processExit: { workerId: waitingRecord.workerId, generation: waitingRecord.generation },
                }),
            });
            if (processExit === undefined) assert.equal(evidence.name, "Worker unreachable");
            await waitFor(() => processIsGone(pid!), 5000);
            assert.deepEqual(await listWorkerProcessRegistrations(dataDirectory), []);
        } finally {
            triggers.close();
            await owner.close();
        }
    } finally {
        if (supervisor.exitCode === null) supervisor.kill("SIGKILL");
        if (pid !== undefined) {
            try { process.kill(pid, "SIGKILL"); } catch { /* Worker already exited. */ }
        }
        await rm(root, { recursive: true, force: true });
    }
});

test("启动发现不可达登记且队列绑定仍在时，补录退出证据与恢复检查点", async () => {
    const fixture = await createTerminationFixture();
    const admission = await admitTrigger(fixture.owner, fixture.triggers, fixture.goals, never,
        workTrigger("trigger-lost-registration", "stalled in-flight run"), principal, fixture.factory);
    const goalId = acceptedGoalId(admission);
    try {
        const claimed = await fixture.triggers.claimNextGoal(fixture.owner, "worker-lost", "generation-lost");
        assert.equal(claimed, goalId);
        await createWorkerProcessRegistration(fixture.dataDirectory, "worker-lost", "generation-lost",
            { projectRoot: fixture.workspace, executionRoot: fixture.workspace }, []);

        await fixture.scheduler.pump();

        const recovery = fixture.triggers.workerRecovery(goalId);
        assert.ok(recovery !== undefined, "unreachable registration must leave a recovery checkpoint");
        assert.equal(recovery.status, "pending");
        assert.equal(recovery.workerId, "worker-lost");
        assert.equal(recovery.generation, "generation-lost");
        const evidence = fixture.triggers.read(recovery.lifecycleTriggerId);
        assert.ok(evidence !== undefined);
        assert.equal(fixture.triggers.routeStatus(evidence.id), "routed");
        assert.equal(evidence.type, "lifecycle");
        assert.deepEqual(evidence.payload, { action: "exited", outcome: "unexpected" });
        assert.equal(fixture.triggers.queueRecord(goalId)?.status, "claimed");

        await fixture.scheduler.pump();
        assert.equal(fixture.triggers.workerRecovery(goalId)?.lifecycleTriggerId, recovery.lifecycleTriggerId);
        assert.equal(fixture.triggers.queueRecord(goalId)?.status, "claimed");

        const goal = await fixture.goals.restore(goalId);
        assert.ok(goal !== undefined);
        const resume = resumeTrigger("resume-lost-registration", goalId, goal.state.run.id, recovery.lifecycleTriggerId, false);
        await fixture.scheduler.handleWorkerRecoveryTrigger(resume, { ...principal, goalIds: [goalId] });
        await waitFor(() => fixture.triggers.queueRecord(goalId)?.status === "waiting", 20000);
        assert.notEqual(fixture.triggers.queueRecord(goalId)?.workerId, "worker-lost");
    } finally {
        await disposeSchedulerFixture(fixture.scheduler);
        fixture.triggers.close();
        await fixture.owner.close();
        await rm(fixture.root, { recursive: true, force: true });
    }
});
