import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { ChildProcess } from "node:child_process";
import { statSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { Socket } from "node:net";
import { dirname, join } from "node:path";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { TriggerStore } from "../../../packages/storage/src/trigger-store";
import { SupervisorOwnership } from "../../../packages/storage/src/supervisor-ownership";
import { SupervisorWorkerProcess, resolveWorkerEntry, type SupervisorWorkerProcessOptions, type WorkerProcessExit } from "../src/runtime/worker-process";
import { createWorkerProcessRegistration } from "../src/runtime/worker-process-registry";
import type { Goal } from "../../../packages/runtime/src/domain";
import { interactionAnswerTrigger, permissionDecisionTrigger } from "../../../packages/runtime/test/trigger-fixtures";

interface FakeParentCommand {
    readonly kind: string;
    readonly requestId?: string;
}

class FakeWorkerChild extends EventEmitter {
    readonly pid = 42;
    connected = true;
    writeError: Error | null = null;
    readonly commands: FakeParentCommand[] = [];

    send(message: unknown, callback?: (error: Error | null) => void): boolean {
        const command = message as FakeParentCommand;
        this.commands.push(command);
        this.emit("command", command);
        callback?.(this.writeError);
        if (command.kind === "close") {
            queueMicrotask(() => {
                this.connected = false;
                this.emit("exit", 0, null);
            });
        }
        return true;
    }

    disconnect(): void {
        this.connected = false;
        this.emit("disconnect");
    }

    ignoreSignal: NodeJS.Signals | undefined;

    kill(signal: NodeJS.Signals): boolean {
        if (this.ignoreSignal === signal) return true;
        queueMicrotask(() => {
            this.connected = false;
            this.emit("exit", null, signal);
        });
        return true;
    }

    waitForCommand(kind: string, occurrence = 1): Promise<FakeParentCommand> {
        const existing = this.commands.filter((command) => command.kind === kind)[occurrence - 1];
        if (existing !== undefined) return Promise.resolve(existing);
        return new Promise((resolve) => {
            const onCommand = (command: FakeParentCommand): void => {
                if (command.kind !== kind) return;
                const matching = this.commands.filter((sent) => sent.kind === kind);
                if (matching.length < occurrence) return;
                this.off("command", onCommand);
                resolve(matching[occurrence - 1]!);
            };
            this.on("command", onCommand);
        });
    }
}

test("Supervisor 启动独立 Worker 并在同一进程中重复确认身份", async () => {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-process-"));
    const owner = new SupervisorOwnership(join(root, "owner.db"));
    const triggers = new TriggerStore(join(root, "triggers.db"));
    const goals = new JsonFileGoalStore(join(root, "goals"));
    const dataDirectory = join(root, "worker-data");
    const registration = await createWorkerProcessRegistration(dataDirectory, "worker-1", "generation-1", { projectRoot: root, executionRoot: root }, []);
    const worker = await SupervisorWorkerProcess.start({
        workerId: "worker-1",
        generation: "generation-1",
        cwd: root,
        workspaceIdentityRoot: root,
        dataDirectory,
        registration,
        owner,
        triggers,
        goals,
    });
    try {
        const socket = statSync(registration.socketPath);
        assert.equal(socket.mode & 0o777, 0o600);
        assert.equal(statSync(dirname(registration.socketPath)).mode & 0o777, 0o700);
        const first = await worker.probe();
        const second = await worker.probe();
        assert.notEqual(first, process.pid);
        assert.equal(second, first);
        assert.equal(worker.assignedGoalId, undefined);
    } finally {
        await worker.close();
        triggers.close();
        await owner.close();
        await rm(root, { recursive: true, force: true });
    }
});

const goalId = "goal-operation-slot";
const runId = "run-operation-slot";

function createFakeWorker(assignedGoalId?: string) {
    const goal = { id: goalId, state: { run: { id: runId } } } as unknown as Goal;
    const child = new FakeWorkerChild();
    const options = {
        workerId: "worker-operation-slot",
        generation: "generation-operation-slot",
        cwd: "/tmp",
        workspaceIdentityRoot: "/tmp",
        dataDirectory: "/tmp",
        registration: {},
        owner: {},
        triggers: { workerClaim: () => goalId },
        goals: { restore: async () => goal },
    } as unknown as SupervisorWorkerProcessOptions;
    const worker = Reflect.construct(SupervisorWorkerProcess, [options, child as unknown as ChildProcess, false]) as SupervisorWorkerProcess;
    child.emit("message", {
        kind: "ready",
        workerId: options.workerId,
        generation: options.generation,
        pid: child.pid,
        assignedGoalId,
    });
    return { worker, child };
}

test("Socket close reports one Worker failure when a broken pipe rejects both the write and close", async (context) => {
    const socket = new Socket();
    const options = { workerId: "worker-operation-slot", generation: "generation-operation-slot" };
    const worker = Reflect.construct(SupervisorWorkerProcess, [options, socket, false]) as SupervisorWorkerProcess;
    const brokenPipe = Object.assign(new Error("write EPIPE"), { code: "EPIPE" });
    context.mock.method(socket, "write", (frame: string, callback: (error: Error) => void): boolean => {
        assert.deepEqual(JSON.parse(frame), { kind: "close" });
        queueMicrotask(() => {
            callback(brokenPipe);
            socket.emit("error", brokenPipe);
        });
        return false;
    });

    const errorListeners = socket.listenerCount("error");
    const closeListeners = socket.listenerCount("close");
    await assert.rejects(worker.close(), { code: "WORKER_EXECUTION_UNAVAILABLE", message: "write EPIPE" });
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(socket.listenerCount("error"), errorListeners);
    assert.equal(socket.listenerCount("close"), closeListeners);
});

test("Socket close waits for both command delivery and socket closure", async (context) => {
    const socket = new Socket();
    const worker = Reflect.construct(SupervisorWorkerProcess, [{}, socket, false]) as SupervisorWorkerProcess;
    let finishWrite!: () => void;
    context.mock.method(socket, "write", (frame: string, callback: () => void): boolean => {
        assert.deepEqual(JSON.parse(frame), { kind: "close" });
        finishWrite = callback;
        return true;
    });

    let finished = false;
    const closing = worker.close().then(() => { finished = true; });
    finishWrite();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(finished, false, "writing the command without socket closure is not success");
    socket.emit("close", false);
    await closing;
    assert.equal(finished, true);
});

test("terminate stops a Worker that still owns a Goal and reports an abnormal exit", { timeout: 5000 }, async () => {
    const { worker } = createFakeWorker(goalId);
    const exits: WorkerProcessExit[] = [];
    worker.onExit((exit) => exits.push(exit));

    await worker.terminate();

    assert.equal(exits.length, 1);
    assert.equal(exits[0]?.pid, 42);
    assert.equal(exits[0]?.normal, false);
    assert.equal(exits[0]?.signal, "SIGTERM");
    await worker.terminate();
    assert.equal(exits.length, 1, "repeated termination must stay idempotent");
});

test("terminate escalates to SIGKILL when the Worker ignores SIGTERM", { timeout: 5000 }, async () => {
    const { worker, child } = createFakeWorker(goalId);
    child.ignoreSignal = "SIGTERM";
    const exits: WorkerProcessExit[] = [];
    worker.onExit((exit) => exits.push(exit));

    await worker.terminate();

    assert.equal(exits.length, 1);
    assert.equal(exits[0]?.normal, false);
    assert.equal(exits[0]?.signal, "SIGKILL");
});

test("resolveWorkerEntry uses the packaged override only when it is an absolute file", async () => {
    const root = await mkdtemp(join(tmpdir(), "lg-worker-entry-"));
    const entry = join(root, "worker-process-entry.mjs");
    await writeFile(entry, "// worker entry\n");
    try {
        const development = resolveWorkerEntry({});
        assert.equal(development.packaged, false);
        assert.match(development.entry, /worker-process-entry\.ts$/);
        assert.deepEqual(resolveWorkerEntry({ LAZYGOAL_WORKER_ENTRY: entry }), { entry, packaged: true });
        assert.throws(() => resolveWorkerEntry({ LAZYGOAL_WORKER_ENTRY: "relative.mjs" }), /absolute path/);
        assert.throws(() => resolveWorkerEntry({ LAZYGOAL_WORKER_ENTRY: join(root, "missing.mjs") }), /does not exist/);
        assert.throws(() => resolveWorkerEntry({ LAZYGOAL_WORKER_ENTRY: root }), /not a file/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("Worker parent operation slot orders cancellation and deduplicates active requests", { timeout: 5000 }, async () => {
    const { worker, child } = createFakeWorker();

    const advance = worker.advance(goalId);
    const advanceCommand = await child.waitForCommand("advance");
    const cancellation = worker.cancel(goalId, runId, "cancel-operation-slot");
    const duplicateCancellation = worker.cancel(goalId, runId, "cancel-operation-slot");
    assert.strictEqual(duplicateCancellation, cancellation);
    await assert.rejects(worker.cancel(goalId, runId, "other-cancel-operation-slot"), /already has a cancellation request/);

    const firstCancelCommand = await child.waitForCommand("cancel");
    assert.ok(advanceCommand.requestId !== undefined);
    assert.ok(firstCancelCommand.requestId !== undefined);
    assert.deepEqual(child.commands.map((command) => command.kind), ["advance", "cancel"]);

    child.emit("message", {
        kind: "advance-result",
        requestId: advanceCommand.requestId,
        goalId,
        result: { kind: "waiting", waitingFor: "blocked" },
    });
    assert.deepEqual(await advance, { kind: "waiting", waitingFor: "blocked" });
    await assert.rejects(worker.advance(goalId), /Worker is unavailable/);
    await assert.rejects(worker.close(), /Worker still owns an unsettled Goal/);

    const rejected = { kind: "rejected", code: "CANCEL_NOT_SETTLED", message: "Cancellation was not settled" } as const;
    child.emit("message", { kind: "cancel-result", requestId: firstCancelCommand.requestId, goalId, result: rejected });
    assert.deepEqual(await cancellation, rejected);
    await new Promise<void>((resolve) => setImmediate(resolve));

    const retry = worker.cancel(goalId, runId, "cancel-operation-slot");
    assert.notStrictEqual(retry, cancellation);
    const retryCommand = await child.waitForCommand("cancel", 2);
    assert.ok(retryCommand.requestId !== undefined);
    child.emit("message", {
        kind: "cancel-result",
        requestId: retryCommand.requestId,
        goalId,
        result: { kind: "terminal", status: "cancelled" },
    });
    assert.deepEqual(await retry, { kind: "terminal", status: "cancelled" });
    await new Promise<void>((resolve) => setImmediate(resolve));

    worker.confirmTerminal(goalId);
    await worker.close();
});

const interaction = interactionAnswerTrigger("answer", goalId, "work", {
    kind: "answer_ask_user", requestId: "question", answers: [],
});
const permission = permissionDecisionTrigger("decision", goalId, "permission-request", "approve");

for (const kind of ["interaction", "permission"] as const) {
    test(`Worker submits cancel while a ${kind} response is pending`, { timeout: 5000 }, async () => {
        const { worker, child } = createFakeWorker(goalId);
        const reply = kind === "interaction" ? worker.respondInteraction(interaction) : worker.respondActionPermission(permission);
        const cancellation = worker.cancel(goalId, runId, "stop");
        const replyCommand = await child.waitForCommand(`${kind}-response`);
        const cancelCommand = await child.waitForCommand("cancel");
        assert.deepEqual(child.commands.map((command) => command.kind), [`${kind}-response`, "cancel"]);
        await assert.rejects(worker.advance(goalId), /unavailable/);
        await assert.rejects(worker.respondInteraction(interaction), /does not own/);
        await assert.rejects(worker.respondActionPermission(permission), /does not own/);
        await assert.rejects(worker.close(), /unsettled Goal/);
        assert.throws(() => worker.confirmTerminal(goalId), /not settled/);

        const result = { kind: "terminal", status: "cancelled" } as const;
        child.emit("message", { kind: `${kind}-result`, requestId: replyCommand.requestId, goalId, result });
        assert.deepEqual(await reply, result);
        child.emit("message", { kind: "cancel-result", requestId: cancelCommand.requestId, goalId, result });
        assert.deepEqual(await cancellation, result);
        worker.confirmTerminal(goalId);
        await worker.close();
    });
}

test("Worker releases the operation slot after an interaction IPC write fails", { timeout: 5000 }, async () => {
    const { worker, child } = createFakeWorker(goalId);
    child.writeError = new Error("IPC write failed");
    await assert.rejects(worker.respondInteraction(interaction), /IPC write failed/);
    assert.equal(worker.assignedGoalId, goalId);

    child.writeError = null;
    const cancellation = worker.cancel(goalId, runId, "stop");
    const command = await child.waitForCommand("cancel");
    const result = { kind: "terminal", status: "cancelled" } as const;
    child.emit("message", { kind: "cancel-result", requestId: command.requestId, goalId, result });
    assert.deepEqual(await cancellation, result);
    worker.confirmTerminal(goalId);
    await worker.close();
});

test("Worker rejects both in-flight requests when child IPC disconnects without exit", { timeout: 5000 }, async () => {
    const { worker, child } = createFakeWorker(goalId);
    const reply = worker.respondInteraction(interaction);
    const cancellation = worker.cancel(goalId, runId, "stop");
    const repliesRejected = Promise.all([
        assert.rejects(reply, /disconnected/),
        assert.rejects(cancellation, /disconnected/),
    ]);
    await child.waitForCommand("cancel");
    child.disconnect();
    await repliesRejected;
    assert.equal(worker.assignedGoalId, goalId);
});

test("A late interaction result cannot settle a newer Worker request", { timeout: 5000 }, async () => {
    const { worker, child } = createFakeWorker(goalId);
    const reply = worker.respondInteraction(interaction);
    const replyCommand = await child.waitForCommand("interaction-response");
    const cancellation = worker.cancel(goalId, runId, "stop");
    const cancelCommand = await child.waitForCommand("cancel");
    const result = { kind: "terminal", status: "cancelled" } as const;
    child.emit("message", { kind: "interaction-result", requestId: replyCommand.requestId, goalId, result });
    child.emit("message", { kind: "cancel-result", requestId: cancelCommand.requestId, goalId, result });
    await Promise.all([reply, cancellation]);
    worker.confirmTerminal(goalId);

    const probe = worker.probe();
    const probeCommand = await child.waitForCommand("probe");
    child.emit("message", { kind: "interaction-result", requestId: replyCommand.requestId, goalId, result });
    assert.equal(worker.assignedGoalId, undefined);
    assert.deepEqual(worker.drainOfflineProgress(), [{ kind: "interaction-result", requestId: replyCommand.requestId, goalId, result }]);
    child.emit("message", { kind: "probe-result", requestId: probeCommand.requestId, pid: child.pid,
        workerId: "worker-operation-slot", generation: "generation-operation-slot" });
    assert.equal(await probe, child.pid);
    await worker.close();
});

test("SupervisorWorkerProcess forwards authenticated metrics-call events only for the assigned Goal", { timeout: 5000 }, async () => {
    const child = new FakeWorkerChild();
    const events: { readonly phase: string; readonly goalId: string; readonly runId: string; readonly callId: string }[] = [];
    const goal = { id: goalId, state: { run: { id: runId } } } as unknown as Goal;
    const options = {
        workerId: "worker-metrics",
        generation: "generation-metrics",
        cwd: "/tmp",
        workspaceIdentityRoot: "/tmp",
        dataDirectory: "/tmp",
        registration: {},
        owner: {},
        triggers: { workerClaim: () => goalId },
        goals: { restore: async () => goal },
        onMetricsCall: (event: { readonly phase: string; readonly goalId: string; readonly runId: string; readonly callId: string }) => {
            events.push(event);
        },
    } as unknown as SupervisorWorkerProcessOptions;
    const worker = Reflect.construct(SupervisorWorkerProcess, [options, child as unknown as ChildProcess, false]) as SupervisorWorkerProcess;

    // 握手完成前的事件不得触发回调
    child.emit("message", { kind: "metrics-call", phase: "started", goalId, runId, callId: "pre-ready" });
    child.emit("message", {
        kind: "ready",
        workerId: "worker-metrics",
        generation: "generation-metrics",
        pid: child.pid,
        assignedGoalId: goalId,
    });
    child.emit("message", { kind: "metrics-call", phase: "started", goalId: "other-goal", runId, callId: "wrong-goal" });
    child.emit("message", { kind: "metrics-call", phase: "unknown", goalId, runId, callId: "bad-phase" });
    child.emit("message", { kind: "metrics-call", phase: "started", goalId, runId, callId: "   " });
    child.emit("message", { kind: "metrics-call", phase: "started", goalId, runId, callId: "call-1" });
    child.emit("message", { kind: "metrics-call", phase: "finished", goalId, runId, callId: "call-1" });
    assert.deepEqual(events, [
        { phase: "started", goalId, runId, callId: "call-1" },
        { phase: "finished", goalId, runId, callId: "call-1" },
    ]);

    const cancellation = worker.cancel(goalId, runId, "cancel-metrics");
    const command = await child.waitForCommand("cancel");
    child.emit("message", { kind: "cancel-result", requestId: command.requestId, goalId, result: { kind: "terminal", status: "cancelled" } });
    await cancellation;
    worker.confirmTerminal(goalId);
    await worker.close();
});

test("SupervisorWorkerProcess forwards steer concurrently with an active advance", { timeout: 5000 }, async () => {
    const { worker, child } = createFakeWorker();
    const advance = worker.advance(goalId);
    const advanceCommand = await child.waitForCommand("advance");

    const steer = worker.steer(goalId, runId, "steer-msg-1", "Focus on tests first");
    const steerCommand = await child.waitForCommand("steer");
    assert.ok(steerCommand.requestId !== undefined);
    assert.deepEqual(child.commands.map((command) => command.kind), ["advance", "steer"]);

    child.emit("message", {
        kind: "steer-result",
        requestId: steerCommand.requestId,
        goalId,
        result: { ok: true, goalId, runId, messageId: "steer-msg-1", existing: false },
    });
    assert.deepEqual(await steer, { ok: true, goalId, runId, messageId: "steer-msg-1", existing: false });

    const rejectedSteer = worker.steer(goalId, runId, "steer-msg-rejected", "Second steer");
    const rejectedSteerCommand = await child.waitForCommand("steer", 2);
    child.emit("message", {
        kind: "steer-result",
        requestId: rejectedSteerCommand.requestId,
        goalId,
        result: { ok: false, error: "RUN_NOT_RUNNING" },
    });
    assert.deepEqual(await rejectedSteer, { ok: false, error: "RUN_NOT_RUNNING" });

    await assert.rejects(worker.steer(goalId, runId, "steer-msg-empty", "   "), /required/);
    assert.deepEqual(await worker.steer("other-goal", runId, "steer-msg-2", "nope"), { ok: false, error: "RUN_NOT_RUNNING" });

    // 幂等重放透传 existing: true
    const duplicateSteer = worker.steer(goalId, runId, "steer-msg-1", "Focus on tests first");
    const duplicateCommand = await child.waitForCommand("steer", 3);
    child.emit("message", {
        kind: "steer-result",
        requestId: duplicateCommand.requestId,
        goalId,
        result: { ok: true, goalId, runId, messageId: "steer-msg-1", existing: true },
    });
    assert.deepEqual(await duplicateSteer, { ok: true, goalId, runId, messageId: "steer-msg-1", existing: true });

    child.emit("message", {
        kind: "advance-result",
        requestId: advanceCommand.requestId,
        goalId,
        result: { kind: "terminal", status: "completed" },
    });
    assert.deepEqual(await advance, { kind: "terminal", status: "completed" });
    worker.confirmTerminal(goalId);
    assert.deepEqual(await worker.steer(goalId, runId, "steer-after-release", "Too late"), { ok: false, error: "RUN_NOT_RUNNING" });
    await worker.close();
});

test("WorkerScheduler.steerGoalRun returns RUN_NOT_RUNNING when no active Worker owns the Goal", async () => {
    const { WorkerScheduler } = await import("../src/runtime/worker-scheduler");
    const scheduler = Object.create(WorkerScheduler.prototype) as InstanceType<typeof WorkerScheduler>;
    (scheduler as unknown as { options: unknown; workers: Map<string, unknown> }).options = {
        triggers: { queueRecord: () => undefined },
    };
    (scheduler as unknown as { workers: Map<string, unknown> }).workers = new Map();
    assert.deepEqual(await scheduler.steerGoalRun("missing-goal", "run-1", "msg-1", "Steer"), {
        ok: false,
        error: "RUN_NOT_RUNNING",
    });
});
