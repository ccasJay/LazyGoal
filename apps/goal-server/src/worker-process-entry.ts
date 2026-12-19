import { resolveSuperGoalDefinition } from "./runtime/index";
import { projectGenerationActivity } from "../../../packages/browser/src/index";
import { classifySessionStreamEvent } from "../../../packages/runtime/src/session-output";
import type { ExecutionStreamSubscription } from "../../../packages/execution-stream/src/index";
import type { BrowserGoalEvent } from "../../../packages/web-contracts/src/index";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { chmodSync, closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createServer, type Server, type Socket } from "node:net";
import { createRuntimeComposition, decodeWorkerInteractionPayload, DESKTOP_PROJECT_RUNTIME_ENV, readWorkerQueueInput, WORKER_ADDITIONAL_ROOTS_ENV, type WorkerLiveActivity, type WorkerModelSelectionOutcome, type WorkerProgress, type WorkerQueueInput, type WorkerQueueInputOutcome } from "./runtime/index";
import { isRecord } from "../../../packages/contracts/src/index";
import { projectInteractionView } from "../../../packages/runtime/src/interaction-view";
import type { GoalStore } from "../../../packages/runtime/src/goal-store";
import { isGoalTextAttachments, type GoalTextAttachment } from "../../../packages/runtime/src/index";
import { createGoal, type Goal, type GoalModelSelection } from "../../../packages/runtime/src/domain";
import { computeSessionInputDigest, isAskUserDecisionAction, SessionInputAdmission } from "../../../packages/runtime/src/index";
import type { SteerInputResult } from "../../../packages/runtime/src/runner";
import { goalSnapshotCodec, type GoalSnapshotV1 } from "../../../packages/storage/src/index";
import { readTrigger } from "../../../packages/storage/src/trigger-wire";
import type { Trigger } from "../../../packages/runtime/src/trigger";

type ParentMessage =
    | { readonly kind: "probe"; readonly requestId: string }
    | { readonly kind: "create-goal"; readonly requestId: string; readonly goalId: string; readonly intent: string; readonly goalMode?: "supergoal"; readonly modelSelection?: GoalModelSelection; readonly textAttachments?: readonly GoalTextAttachment[] }
    | { readonly kind: "advance"; readonly requestId: string; readonly goalId: string; readonly runId: string }
    | { readonly kind: "cancel"; readonly requestId: string; readonly interruptId: string; readonly goalId: string; readonly runId: string }
    | { readonly kind: "steer"; readonly requestId: string; readonly goalId: string; readonly runId: string; readonly messageId: string; readonly content: string }
    | { readonly kind: "permission-response"; readonly requestId: string; readonly trigger: Trigger }
    | { readonly kind: "interaction-response"; readonly requestId: string; readonly trigger: Trigger }
    | { readonly kind: "resume-session"; readonly requestId: string; readonly goalId: string; readonly runId: string; readonly inputId: string; readonly commitRevision: number; readonly content: string }
    | { readonly kind: "model-selection"; readonly requestId: string; readonly goalId: string; readonly runId: string; readonly commitRevision: number; readonly selection: GoalModelSelection }
    | { readonly kind: "queue-input"; readonly requestId: string; readonly goalId: string; readonly input: WorkerQueueInput }
    | { readonly kind: "store-reply"; readonly requestId: string; readonly ok: true; readonly snapshot?: GoalSnapshotV1 }
    | { readonly kind: "store-reply"; readonly requestId: string; readonly ok: false }
    | { readonly kind: "replay-offline"; readonly requestId: string }
    | { readonly kind: "worker-ack"; readonly requestId: string }
    | { readonly kind: "detach"; readonly requestId: string }
    | { readonly kind: "close" };

type DurableChildMessage =
    | { readonly kind: "store-read"; readonly requestId: string; readonly workerId: string; readonly generation: string; readonly goalId: string }
    | { readonly kind: "store-save"; readonly requestId: string; readonly workerId: string; readonly generation: string; readonly goalId: string; readonly snapshot: unknown }
    | { readonly kind: "advance-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerProgress }
    | { readonly kind: "cancel-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerProgress }
    | { readonly kind: "permission-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerProgress }
    | { readonly kind: "interaction-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerProgress }
    | { readonly kind: "resume-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerProgress };

type ChildMessage =
    | { readonly kind: "ready"; readonly workerId: string; readonly generation: string; readonly pid: number; readonly proof?: string; readonly assignedGoalId?: string; readonly operationActive?: boolean }
    | { readonly kind: "probe-result"; readonly requestId: string; readonly pid: number; readonly workerId: string; readonly generation: string }
    | { readonly kind: "create-goal-result"; readonly requestId: string; readonly ok: true; readonly snapshot: GoalSnapshotV1 }
    | { readonly kind: "create-goal-result"; readonly requestId: string; readonly ok: false; readonly reason: "worker-busy" | "creation-failed" }
    | { readonly kind: "steer-result"; readonly requestId: string; readonly goalId: string; readonly result: SteerInputResult }
    | { readonly kind: "model-selection-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerModelSelectionOutcome }
    | { readonly kind: "queue-input-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerQueueInputOutcome }
    | { readonly kind: "resume-committed"; readonly requestId: string }
    | { readonly kind: "live-activity"; readonly event: WorkerLiveActivity }
    | { readonly kind: "metrics-call"; readonly phase: "started" | "finished"; readonly goalId: string; readonly runId: string; readonly callId: string }
    | DurableChildMessage
    | { readonly kind: "replay-complete"; readonly requestId: string }
    | { readonly kind: "closed" }
    | { readonly kind: "detached"; readonly requestId: string };

interface WorkerJournal {
    readonly schemaVersion: 1;
    readonly outbox: DurableChildMessage[];
    snapshot?: GoalSnapshotV1;
}

function requiredEnvironment(name: string): string {
    const value = process.env[name];
    if (value === undefined || value.trim() === "") throw new Error("Worker process configuration is incomplete");
    return value;
}

/**
 * 解析 Supervisor 传入的附加根目录。
 *
 * @remarks 缺省表示本项目没有附加目录；值必须是 JSON 字符串数组，非法内容直接抛错，避免用
 * 一个静默的空集合假装工具仍能访问用户挂载的目录。
 */
function readAdditionalRoots(value: string | undefined): readonly string[] {
    if (value === undefined || value.trim() === "") return [];
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.some((root: unknown) => typeof root !== "string" || root.trim() === "")) {
        throw new Error("Worker additional roots configuration is invalid");
    }
    return parsed;
}

const workerId = requiredEnvironment("LAZYGOAL_WORKER_ID");
const generation = requiredEnvironment("LAZYGOAL_WORKER_GENERATION");
const dataDirectory = requiredEnvironment("LAZYGOAL_WORKER_DATA_DIRECTORY");
const workspaceIdentityRoot = requiredEnvironment("LAZYGOAL_WORKSPACE_IDENTITY_ROOT");
const socketPath = requiredEnvironment("LAZYGOAL_WORKER_SOCKET_PATH");
const journalPath = requiredEnvironment("LAZYGOAL_WORKER_JOURNAL_PATH");
const secret = requiredEnvironment("LAZYGOAL_WORKER_SECRET");
const additionalRoots = readAdditionalRoots(process.env[WORKER_ADDITIONAL_ROOTS_ENV]);
const desktopRuntime = process.env[DESKTOP_PROJECT_RUNTIME_ENV] === "1";
if (process.send === undefined) throw new Error("Worker process IPC is unavailable");

const pending = new Map<string, { readonly receive: (message: ParentMessage) => void; readonly disconnected: () => void }>();
const replayWaiters = new Map<string, () => void>();
let runtime: Awaited<ReturnType<typeof createRuntimeComposition>> | undefined;
let runtimePromise: Promise<Awaited<ReturnType<typeof createRuntimeComposition>>> | undefined;
let assignedGoalId: string | undefined;
let assignedRunId: string | undefined;
let operationActive = false;
let liveActivity: { readonly runId: string; readonly subscription: ExecutionStreamSubscription } | undefined;
let activeAdvance: Promise<void> | undefined;
let latestProgress: { readonly goalId: string; readonly result: WorkerProgress } | undefined;
let supervisorSocket: Socket | undefined;
let server: Server | undefined;
let journal = loadJournal();

function ensureRuntime(): Promise<Awaited<ReturnType<typeof createRuntimeComposition>>> {
    if (runtime !== undefined) return Promise.resolve(runtime);
    if (runtimePromise === undefined) {
        const pendingRuntime = createRuntimeComposition({
            cwd: process.cwd(),
            workspaceIdentityRoot,
            dataDirectory,
            additionalRoots,
            goalStore,
            // Worker 执行的是各自快照里的选型，进程级默认选型可以缺省。
            allowUnconfiguredModels: true,
            onModelCallMetric: (event) => {
                send({ kind: "metrics-call", ...event });
            },
        });
        runtimePromise = pendingRuntime;
        void pendingRuntime.then((created) => { runtime = created; }, () => {
            if (runtimePromise === pendingRuntime) runtimePromise = undefined;
        });
    }
    return runtimePromise;
}

const goalStore: GoalStore = {
    async restore(goalId) {
        const local = journal.snapshot;
        if (local?.id === goalId) return goalSnapshotCodec.decode(local);
        const response = await requestStore({ kind: "store-read", requestId: randomUUID(), goalId });
        return response === undefined ? undefined : goalSnapshotCodec.decode(response);
    },
    async save(goal: Goal) {
        const snapshot = goalSnapshotCodec.encode(goal);
        journal.snapshot = snapshot;
        saveJournal();
        await requestStore({ kind: "store-save", requestId: randomUUID(), goalId: goal.id, snapshot });
    },
};

function send(message: ChildMessage): void {
    if (process.connected) {
        process.send?.(message);
        return;
    }
    if (supervisorSocket !== undefined && !supervisorSocket.destroyed) {
        supervisorSocket.write(`${JSON.stringify(message)}\n`);
    }
}

function requestStore(message: { readonly kind: "store-read"; readonly requestId: string; readonly goalId: string }
    | { readonly kind: "store-save"; readonly requestId: string; readonly goalId: string; readonly snapshot: GoalSnapshotV1 }): Promise<GoalSnapshotV1 | undefined> {
    return new Promise((resolve, reject) => {
        const settle = (response: ParentMessage): void => {
            if (response.kind !== "store-reply" || !response.ok) {
                reject(new Error("Supervisor rejected Worker Goal state access"));
                return;
            }
            if (message.kind === "store-read" && response.snapshot !== undefined) {
                journal.snapshot = response.snapshot;
                saveJournal();
            }
            resolve(response.snapshot);
        };
        const settleDisconnected = (): void => {
            pending.delete(message.requestId);
            if (message.kind === "store-save") {
                resolve(message.snapshot);
                return;
            }
            const local = journal.snapshot;
            if (local?.id === message.goalId) {
                resolve(local);
                return;
            }
            resolve(undefined);
        };
        pending.set(message.requestId, { receive: settle, disconnected: settleDisconnected });
        void persistAndSend({ ...message, workerId, generation }).then(() => {
            if (!isSupervisorConnected()) pending.get(message.requestId)?.disconnected();
        }, (error: Error) => {
            pending.delete(message.requestId);
            reject(error);
        });
    });
}

function isSupervisorConnected(): boolean {
    return process.connected || (supervisorSocket !== undefined && !supervisorSocket.destroyed);
}

function settlePendingStoreRequestsAfterDisconnect(): void {
    for (const request of pending.values()) request.disconnected();
}

async function persistAndSend(message: DurableChildMessage): Promise<void> {
    if (!journal.outbox.some((item) => item.requestId === message.requestId)) journal.outbox.push(message);
    saveJournal();
    send(message);
}

function removeOutbox(requestId: string): void {
    const index = journal.outbox.findIndex((item) => item.requestId === requestId);
    if (index < 0) return;
    const [removed] = journal.outbox.splice(index, 1);
    saveJournal();
    if (removed !== undefined && isTerminalProgressMessage(removed)
        && assignedGoalId === removed.goalId) {
        assignedGoalId = undefined;
        assignedRunId = undefined;
        liveActivity?.subscription.close();
        liveActivity = undefined;
    }
}

async function handle(message: ParentMessage): Promise<void> {
    if (message.kind === "store-reply") {
        if (message.ok) removeOutbox(message.requestId);
        pending.get(message.requestId)?.receive(message);
        pending.delete(message.requestId);
        replayWaiters.get(message.requestId)?.();
        replayWaiters.delete(message.requestId);
        return;
    }
    if (message.kind === "worker-ack") {
        removeOutbox(message.requestId);
        replayWaiters.get(message.requestId)?.();
        replayWaiters.delete(message.requestId);
        return;
    }
    if (message.kind === "replay-offline") {
        const outbox = [...journal.outbox];
        for (const item of outbox) {
            if (!journal.outbox.some((queued) => queued.requestId === item.requestId)) continue;
            await new Promise<void>((resolve) => {
                const timer = setTimeout(() => {
                    replayWaiters.delete(item.requestId);
                    resolve();
                }, 5000);
                replayWaiters.set(item.requestId, () => {
                    clearTimeout(timer);
                    resolve();
                });
                send(item);
            });
        }
        send({ kind: "replay-complete", requestId: message.requestId });
        return;
    }
    if (message.kind === "detach") {
        const current = supervisorSocket;
        if (process.connected) {
            if (process.send !== undefined) {
                process.send({ kind: "detached", requestId: message.requestId }, () => process.disconnect?.());
            }
        } else if (current !== undefined) {
            current.write(`${JSON.stringify({ kind: "detached", requestId: message.requestId })}\n`, () => {
                if (supervisorSocket === current) supervisorSocket = undefined;
                current.end();
            });
        }
        return;
    }
    if (message.kind === "probe") {
        send({ kind: "probe-result", requestId: message.requestId, pid: process.pid, workerId, generation });
        return;
    }
    if (message.kind === "create-goal") {
        if (operationActive || assignedGoalId !== undefined) {
            send({ kind: "create-goal-result", requestId: message.requestId, ok: false, reason: "worker-busy" });
            return;
        }
        operationActive = true;
        const operation = executeGoalCreation(message);
        activeAdvance = operation;
        await operation;
        if (activeAdvance === operation) activeAdvance = undefined;
        return;
    }
    if (message.kind === "advance") {
        if (operationActive || (assignedGoalId !== undefined && assignedGoalId !== message.goalId)) {
            await persistAndSend({ kind: "advance-result", requestId: message.requestId, goalId: message.goalId,
                result: { kind: "rejected", code: "WORKER_BUSY", message: "Worker has an unsettled Goal" } });
            return;
        }
        assignedGoalId = message.goalId;
        assignedRunId = message.runId;
        operationActive = true;
        const operation = executeAdvance(message);
        activeAdvance = operation;
        await operation;
        if (activeAdvance === operation) activeAdvance = undefined;
        return;
    }
    if (message.kind === "cancel") {
        const progress = await cancelAssignedGoal(message);
        await persistAndSend({ kind: "cancel-result", requestId: message.requestId, goalId: message.goalId, result: progress });
        return;
    }
    if (message.kind === "steer") {
        const result = await steerAssignedGoal(message);
        send({ kind: "steer-result", requestId: message.requestId, goalId: message.goalId, result });
        return;
    }
    if (message.kind === "model-selection") {
        const result = await executeModelSelection(message);
        send({ kind: "model-selection-result", requestId: message.requestId, goalId: message.goalId, result });
        return;
    }
    if (message.kind === "queue-input") {
        const result = await commitQueueInput(message.goalId, message.input);
        send({ kind: "queue-input-result", requestId: message.requestId, goalId: message.goalId, result });
        return;
    }
    if (message.kind === "permission-response") {
        const goalId = "goalId" in message.trigger ? message.trigger.goalId : undefined;
        if (operationActive || assignedGoalId === undefined || assignedRunId === undefined || goalId === undefined || assignedGoalId !== goalId) {
            await persistAndSend({ kind: "permission-result", requestId: message.requestId, goalId: goalId ?? "",
                result: { kind: "rejected", code: "WORKER_GOAL_MISMATCH", message: "Worker does not own the permission target" } });
            return;
        }
        operationActive = true;
        const operation = executePermissionResponse(message);
        activeAdvance = operation;
        await operation;
        if (activeAdvance === operation) activeAdvance = undefined;
        operationActive = false;
        return;
    }
    if (message.kind === "interaction-response") {
        const goalId = "goalId" in message.trigger ? message.trigger.goalId : undefined;
        if (operationActive || assignedGoalId === undefined || assignedRunId === undefined
            || goalId === undefined || assignedGoalId !== goalId) {
            await persistAndSend({ kind: "interaction-result", requestId: message.requestId, goalId: goalId ?? "",
                result: { kind: "rejected", code: "WORKER_GOAL_MISMATCH", message: "Worker does not own the interaction target" } });
            return;
        }
        operationActive = true;
        const operation = executeInteractionResponse(message);
        activeAdvance = operation;
        await operation;
        if (activeAdvance === operation) activeAdvance = undefined;
        operationActive = false;
        return;
    }
    if (message.kind === "resume-session") {
        if (operationActive || assignedGoalId === undefined || assignedRunId === undefined
            || assignedGoalId !== message.goalId) {
            await persistAndSend({ kind: "resume-result", requestId: message.requestId, goalId: message.goalId,
                result: { kind: "rejected", code: "WORKER_GOAL_MISMATCH", message: "Worker does not own the resume target" } });
            return;
        }
        operationActive = true;
        const operation = executeResumeSession(message);
        activeAdvance = operation;
        await operation;
        if (activeAdvance === operation) activeAdvance = undefined;
        operationActive = false;
        return;
    }
    if (message.kind === "close") {
        if (operationActive || assignedGoalId !== undefined) return;
        await shutdownWorker();
    }
}

async function executeGoalCreation(message: Extract<ParentMessage, { readonly kind: "create-goal" }>): Promise<void> {
    try {
        const currentRuntime = await ensureRuntime();
        const selection = message.modelSelection ?? currentRuntime.defaultModelSelection;
        if (message.goalMode === "supergoal" && selection === undefined) throw new Error("SuperGoal requires a worker model");
        const goal = createGoal({
            id: message.goalId,
            intent: message.intent,
            ...(message.textAttachments === undefined ? {} : { textAttachments: message.textAttachments }),
            promptBundleVersion: 1,
            memoryProtocol: { kind: "structured", version: 1 },
            modelContextProtocol: { kind: "trajectory-layered", version: 1 },
            contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
            profile: message.goalMode === "supergoal" ? resolveSuperGoalDefinition() : currentRuntime.agentDefinition,
            runId: currentRuntime.runIdGenerator(),
            ...(selection === undefined ? {} : { modelSelection: selection }),
        });
        const created = message.goalMode === "supergoal" && selection !== undefined
            ? { ...goal, definition: { ...goal.definition, supergoal: { workerModel: selection } } }
            : goal;
        send({ kind: "create-goal-result", requestId: message.requestId, ok: true, snapshot: goalSnapshotCodec.encode(created) });
    } catch {
        send({ kind: "create-goal-result", requestId: message.requestId, ok: false, reason: "creation-failed" });
    } finally {
        operationActive = false;
    }
}

async function readAssignedSnapshot(goalId: string): Promise<Goal | undefined> {
    // Web 可以在等待期间提交模型选择。联机执行命令以 Supervisor 的快照为准，离线时沿用本地日志。
    const snapshot = await requestStore({ kind: "store-read", requestId: randomUUID(), goalId });
    return snapshot === undefined ? undefined : goalSnapshotCodec.decode(snapshot);
}

function bindGoalModel(currentRuntime: Awaited<ReturnType<typeof ensureRuntime>>, goal: Goal): void {
    const selection = goal.state.modelSelection;
    if (selection === undefined) {
        throw new Error(`Goal "${goal.id}" has no model selection; choose a model before running it`);
    }
    currentRuntime.alignModelBinding(selection);
    const runId = goal.state.run.id;
    if (liveActivity?.runId === runId && !liveActivity.subscription.closed) return;
    liveActivity?.subscription.close();
    const subscription = currentRuntime.executionStream.subscribe({ goalId: goal.id, runId });
    liveActivity = { runId, subscription };
    void forwardLiveActivity(goal.id, subscription);
}

async function forwardLiveActivity(goalId: string, subscription: ExecutionStreamSubscription): Promise<void> {
    try {
        for await (const event of subscription) {
            if (event.durability !== "live") continue;
            const output = classifySessionStreamEvent(event);
            if (output?.type === "generation_event") {
                await sendLiveActivity(projectGenerationActivity(goalId, output.event));
            }
        }
        if (subscription.closeReason === "backpressure") {
            await sendLiveActivity({ type: "stream_fault", goalId, code: "backpressure", resync: ["session"] });
        }
    } catch {
        // Transport failure does not change Worker execution or committed results.
    } finally {
        subscription.close();
    }
}

// Wait for transport writes so the bounded subscription also bounds outgoing IPC.
async function sendLiveActivity(event: Extract<BrowserGoalEvent, { type: "activity" | "stream_fault" }>): Promise<void> {
    const message: ChildMessage = { kind: "live-activity", event: { goalId: event.goalId, payload: event } };
    if (process.connected && process.send !== undefined) {
        const sendToParent = process.send.bind(process);
        await new Promise<void>((resolve) => { sendToParent(message, () => resolve()); });
    } else {
        const socket = supervisorSocket;
        if (socket !== undefined && !socket.destroyed) {
            await new Promise<void>((resolve) => { socket.write(`${JSON.stringify(message)}\n`, () => resolve()); });
        }
    }
}

async function executeAdvance(message: Extract<ParentMessage, { readonly kind: "advance" }>): Promise<void> {
    let progress: WorkerProgress;
    try {
        const currentRuntime = await ensureRuntime();
        const goal = await readAssignedSnapshot(message.goalId);
        if (goal === undefined || goal.state.run.id !== message.runId) {
            progress = { kind: "rejected", code: "RUN_ID_MISMATCH", message: "Assigned Run identity changed" };
        } else {
            bindGoalModel(currentRuntime, goal);
            const result = await currentRuntime.commands.advance({ goalId: message.goalId, runId: message.runId });
            if (!result.ok) {
                progress = { kind: "rejected", code: result.error.code, message: "Goal could not advance" };
            } else if (result.kind === "waiting") {
                progress = { kind: "waiting", waitingFor: result.waitingFor };
            } else {
                const status = result.goal.state.run.status;
                progress = status === "completed" || status === "failed" || status === "cancelled"
                    ? { kind: "terminal", status }
                    : { kind: "rejected", code: "NONTERMINAL_RESULT", message: "Runtime returned an unsettled Goal" };
            }
        }
    } catch {
        progress = { kind: "rejected", code: "WORKER_EXECUTION_FAILED", message: "Worker execution failed" };
    }
    latestProgress = { goalId: message.goalId, result: progress };
    try {
        await persistAndSend({ kind: "advance-result", requestId: message.requestId, goalId: message.goalId, result: progress });
    } finally {
        operationActive = false;
    }
}

async function executePermissionResponse(message: Extract<ParentMessage, { readonly kind: "permission-response" }>): Promise<void> {
    const trigger = message.trigger;
    const goalId = "goalId" in trigger ? trigger.goalId : "";
    let progress: WorkerProgress;
    try {
        if (trigger.type !== "permission" || trigger.payload.action !== "decided" || trigger.target !== "worker"
            || goalId !== assignedGoalId || (trigger.source.role !== "external" && trigger.source.role !== "supervisor")) {
            throw new Error("Permission Trigger target is invalid");
        }
        const currentRuntime = await ensureRuntime();
        const goal = await readAssignedSnapshot(goalId);
        const actionId = goal?.state.run.pendingAction?.action.actionId;
        if (goal === undefined || goal.state.run.id !== assignedRunId || goal.state.run.status !== "waiting"
            || goal.state.run.pendingAction?.status !== "awaiting_approval" || actionId === undefined) {
            throw new Error("Permission Trigger no longer matches the current Action wait");
        }
        bindGoalModel(currentRuntime, goal);
        const result = await currentRuntime.commands.resume({
            ref: { goalId: goal.id, runId: goal.state.run.id },
            action: trigger.payload.decision === "approve"
                ? { kind: "approve_action", actionId, scope: "action", approvalInputId: trigger.id }
                : { kind: "reject_action", actionId, reason: trigger.payload.reason },
        });
        progress = !result.ok
            ? { kind: "rejected", code: result.error.code, message: "Action permission reply was not accepted" }
            : result.kind === "waiting"
                ? { kind: "waiting", waitingFor: result.waitingFor }
                : result.goal.state.run.status === "completed" || result.goal.state.run.status === "failed" || result.goal.state.run.status === "cancelled"
                    ? { kind: "terminal", status: result.goal.state.run.status }
                    : { kind: "rejected", code: "NONTERMINAL_RESULT", message: "Runtime returned an unsettled Goal" };
    } catch {
        progress = { kind: "rejected", code: "PERMISSION_REPLY_REJECTED", message: "Permission reply was rejected" };
    }
    latestProgress = { goalId, result: progress };
    await persistAndSend({ kind: "permission-result", requestId: message.requestId, goalId, result: progress });
}

async function executeInteractionResponse(message: Extract<ParentMessage, { readonly kind: "interaction-response" }>): Promise<void> {
    const trigger = message.trigger;
    const goalId = "goalId" in trigger ? trigger.goalId : "";
    let progress: WorkerProgress;
    try {
        const payload = decodeWorkerInteractionPayload(trigger);
        if (trigger.type !== "interaction" || trigger.payload.action !== "answered" || trigger.target !== "worker" || assignedGoalId !== goalId) {
            throw new Error("Interaction Trigger belongs to another Goal");
        }
        const currentRuntime = await ensureRuntime();
        const goal = await readAssignedSnapshot(goalId);
        const localId = goal?.state.run.pendingAction?.action.actionId
            ?? goal?.state.run.pendingInteraction?.requestId;
        if (goal === undefined || goal.state.run.id !== assignedRunId || goal.state.run.status !== "waiting"
            || (payload.interactionRequestId !== undefined && localId !== payload.interactionRequestId)) {
            throw new Error("Interaction Trigger is stale for the current Goal wait");
        }
        const ref = { goalId, runId: goal.state.run.id };
        const action = payload.answer;
        let result;
        if (desktopRuntime && isAskUserDecisionAction(action)) {
            const { requestId, ...response } = action;
            const digest = computeSessionInputDigest({
                kind: "respond",
                inputId: trigger.id,
                runId: ref.runId,
                requestId,
                response,
            });
            const committed = await currentRuntime.commands.resumeForSession({ ref, action }, {
                kind: "respond",
                inputId: trigger.id,
                digest,
            });
            if (committed.ok) {
                const current = await currentRuntime.store.restore(goalId);
                if (current === undefined || current.state.run.id !== ref.runId) {
                    throw new Error("Goal changed before continuing after the answer");
                }
                bindGoalModel(currentRuntime, current);
                result = await currentRuntime.commands.advance(ref);
            } else {
                result = committed;
            }
        } else {
            bindGoalModel(currentRuntime, goal);
            result = await currentRuntime.commands.resume({ ref, action });
        }
        progress = !result.ok
            ? { kind: "rejected", code: result.error.code, message: "Goal interaction was not accepted" }
            : result.kind === "waiting"
                ? { kind: "waiting", waitingFor: result.waitingFor }
                : result.goal.state.run.status === "completed" || result.goal.state.run.status === "failed" || result.goal.state.run.status === "cancelled"
                    ? { kind: "terminal", status: result.goal.state.run.status }
                    : { kind: "rejected", code: "NONTERMINAL_RESULT", message: "Runtime returned an unsettled Goal" };
    } catch {
        progress = { kind: "rejected", code: "INTERACTION_REJECTED", message: "Goal interaction was rejected" };
    }
    latestProgress = { goalId, result: progress };
    await persistAndSend({ kind: "interaction-result", requestId: message.requestId, goalId, result: progress });
}

async function executeResumeSession(message: Extract<ParentMessage, { readonly kind: "resume-session" }>): Promise<void> {
    const goalId = message.goalId;
    let progress: WorkerProgress;
    try {
        const currentRuntime = await ensureRuntime();
        const goal = await readAssignedSnapshot(goalId);
        if (goal === undefined || goal.state.run.id !== message.runId) {
            progress = { kind: "rejected", code: "RUN_NOT_FOUND", message: "Assigned Run identity changed" };
        } else if (goal.state.run.status !== "waiting") {
            progress = { kind: "rejected", code: "RUN_NOT_RESUMABLE", message: "Run is not waiting for an explicit resume" };
        } else if ((goal.state.commitRevision ?? 0) !== message.commitRevision) {
            progress = { kind: "rejected", code: "STALE_REVISION", message: "Goal commit revision changed" };
        } else if (goal.state.run.pendingInteraction !== undefined || goal.state.run.pendingAction !== undefined) {
            progress = { kind: "rejected", code: "INTERACTION_REQUIRED", message: "Run is waiting for a matching interaction response" };
        } else {
            bindGoalModel(currentRuntime, goal);
            const digest = computeSessionInputDigest({
                kind: "resume",
                inputId: message.inputId,
                runId: message.runId,
                commitRevision: message.commitRevision,
                content: message.content,
            });
            const resumed = await currentRuntime.commands.resumeForSession(
                {
                    ref: { goalId, runId: message.runId },
                    action: { kind: "message", content: message.content, inputId: message.inputId },
                },
                {
                    inputId: message.inputId,
                    kind: "resume",
                    digest,
                    expectedRevision: message.commitRevision,
                },
            );
            if (!resumed.ok) {
                progress = { kind: "rejected", code: resumed.error.code, message: "Goal could not resume" };
            } else {
                send({ kind: "resume-committed", requestId: message.requestId });
                const advanced = await currentRuntime.commands.advance({ goalId, runId: message.runId });
                progress = !advanced.ok
                    ? { kind: "rejected", code: advanced.error.code, message: "Goal could not advance after resume" }
                    : advanced.kind === "waiting"
                        ? { kind: "waiting", waitingFor: advanced.waitingFor }
                        : advanced.goal.state.run.status === "completed" || advanced.goal.state.run.status === "failed" || advanced.goal.state.run.status === "cancelled"
                            ? { kind: "terminal", status: advanced.goal.state.run.status }
                            : { kind: "rejected", code: "NONTERMINAL_RESULT", message: "Runtime returned an unsettled Goal" };
            }
        }
    } catch {
        progress = { kind: "rejected", code: "WORKER_EXECUTION_FAILED", message: "Worker execution failed" };
    }
    latestProgress = { goalId, result: progress };
    await persistAndSend({ kind: "resume-result", requestId: message.requestId, goalId, result: progress });
}

async function executeModelSelection(
    message: Extract<ParentMessage, { readonly kind: "model-selection" }>,
): Promise<WorkerModelSelectionOutcome> {
    if (assignedGoalId !== message.goalId) return { ok: false, error: "RUN_NOT_RUNNING" };
    if (assignedRunId !== message.runId) return { ok: false, error: "RUN_MISMATCH" };
    try {
        const currentRuntime = await ensureRuntime();
        const result = await currentRuntime.goalModelSelectionCoordinator.updateModelSelection({
            ref: { goalId: message.goalId, runId: message.runId },
            expectedRevision: message.commitRevision,
            allowQuestionWaiting: desktopRuntime,
            selection: message.selection,
        });
        return result.ok ? { ok: true } : { ok: false, error: result.error.code };
    } catch {
        return { ok: false, error: "SAVE_FAILED" };
    }
}

async function commitQueueInput(goalId: string, input: WorkerQueueInput): Promise<WorkerQueueInputOutcome> {
    if (!desktopRuntime || assignedGoalId !== goalId || (input.kind === "queue_control" && input.action === "continue")) {
        return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
    }
    try {
        const runtime = await ensureRuntime();
        if (assignedGoalId !== goalId) return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
        const result = await new SessionInputAdmission({ store: runtime.checkpointStore, committer: runtime.checkpointCommitter })
            .admit(goalId, input);
        return result.ok ? { ok: true, existing: result.existing } : { ok: false, error: result.code };
    } catch {
        return { ok: false, error: "input_admission_failed" };
    }
}

async function cancelAssignedGoal(message: Extract<ParentMessage, { readonly kind: "cancel" }>): Promise<WorkerProgress> {
    if (assignedGoalId !== message.goalId || assignedRunId !== message.runId) {
        return { kind: "rejected", code: "WORKER_GOAL_MISMATCH", message: "Worker does not own the cancellation target" };
    }
    const advance = activeAdvance;
    try {
        const currentRuntime = await ensureRuntime();
        let goal = await currentRuntime.store.restore(message.goalId);
        if (goal === undefined || goal.state.run.id !== message.runId) {
            return { kind: "rejected", code: "RUN_ID_MISMATCH", message: "Cancellation target Run changed" };
        }
        while (goal.state.run.status === "created" && activeAdvance !== undefined) {
            await new Promise((resolve) => setTimeout(resolve, 5));
            goal = await currentRuntime.store.restore(message.goalId);
            if (goal === undefined || goal.state.run.id !== message.runId) {
                return { kind: "rejected", code: "RUN_ID_MISMATCH", message: "Cancellation target Run changed" };
            }
        }
        if (goal.state.run.status === "completed" || goal.state.run.status === "failed" || goal.state.run.status === "cancelled") {
            await advance;
            return { kind: "terminal", status: goal.state.run.status };
        }
        const interrupted = await currentRuntime.commands.interrupt(
            { goalId: message.goalId, runId: message.runId },
            message.interruptId,
            { digest: computeSessionInputDigest({ kind: "interrupt", inputId: message.interruptId, runId: message.runId }) },
        );
        if (!interrupted.ok) {
            goal = await currentRuntime.store.restore(message.goalId);
            if (goal?.state.run.id === message.runId && (goal.state.run.status === "completed" || goal.state.run.status === "failed" || goal.state.run.status === "cancelled")) {
                await advance;
                return { kind: "terminal", status: goal.state.run.status };
            }
            return { kind: "rejected", code: interrupted.error, message: "Goal interruption was not accepted" };
        }
        await advance;
        if (latestProgress?.goalId === message.goalId && latestProgress.result.kind === "terminal") return latestProgress.result;
        goal = await currentRuntime.store.restore(message.goalId);
        if (goal?.state.run.id === message.runId && goal.state.run.status === "cancelled"
            && goal.state.run.interruption?.status === "finished") return { kind: "terminal", status: "cancelled" };
        if (goal?.state.run.id === message.runId && (goal.state.run.status === "completed" || goal.state.run.status === "failed")) {
            return { kind: "terminal", status: goal.state.run.status };
        }
        return { kind: "rejected", code: "CANCEL_NOT_SETTLED", message: "Worker has not confirmed a safe stop" };
    } catch {
        return { kind: "rejected", code: "CANCEL_FAILED", message: "Worker could not confirm a safe stop" };
    }
}

async function steerAssignedGoal(message: Extract<ParentMessage, { readonly kind: "steer" }>): Promise<SteerInputResult> {
    if (assignedGoalId !== message.goalId || assignedRunId !== message.runId) {
        return { ok: false, error: "RUN_NOT_RUNNING" };
    }
    try {
        const currentRuntime = await ensureRuntime();
        const digest = computeSessionInputDigest({
            kind: "steer",
            inputId: message.messageId,
            runId: message.runId,
            content: message.content,
        });
        return await currentRuntime.commands.steer(
            { goalId: message.goalId, runId: message.runId },
            message.messageId,
            message.content,
            { digest },
        );
    } catch {
        return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
    }
}

function startControlServer(): Promise<void> {
    mkdirSync(dirname(socketPath), { recursive: true, mode: 0o700 });
    try { rmSync(socketPath, { force: true }); } catch { /* A stale socket path may not be removable. */ }
    server = createServer((client) => acceptSupervisor(client));
    return new Promise((resolve, reject) => {
        server!.once("error", reject);
        server!.listen(socketPath, () => {
            server!.off("error", reject);
            chmodSync(socketPath, 0o600);
            resolve();
        });
    });
}

function acceptSupervisor(client: Socket): void {
    if (process.connected || supervisorSocket !== undefined) { client.destroy(); return; }
    let buffer = "";
    let authenticated = false;
    client.setEncoding("utf8");
    client.on("data", (chunk: string) => {
        buffer += chunk;
        for (;;) {
            const newline = buffer.indexOf("\n");
            if (newline < 0) return;
            const line = buffer.slice(0, newline);
            buffer = buffer.slice(newline + 1);
            let value: unknown;
            try { value = JSON.parse(line) as unknown; } catch { client.destroy(); return; }
            if (!authenticated) {
                const attach = parseAttachRequest(value);
                if (attach === undefined || attach.workerId !== workerId || attach.generation !== generation
                    || !isProof(attach.proof, hmac(secret, `supervisor:${attach.nonce}`))) {
                    client.destroy();
                    return;
                }
                authenticated = true;
                supervisorSocket = client;
                client.on("close", () => {
                    if (supervisorSocket === client) supervisorSocket = undefined;
                    settlePendingStoreRequestsAfterDisconnect();
                });
                client.write(`${JSON.stringify({ kind: "ready", workerId, generation, pid: process.pid,
                    proof: hmac(secret, `worker:${attach.nonce}`), ...(assignedGoalId === undefined ? {} : { assignedGoalId }), operationActive })}\n`);
                continue;
            }
            const message = parseParentMessage(value);
            if (message !== undefined) void handle(message);
        }
    });
}

function parseAttachRequest(value: unknown): { readonly workerId: string; readonly generation: string; readonly nonce: string; readonly proof: string } | undefined {
    if (typeof value !== "object" || value === null) return undefined;
    const item = value as Record<string, unknown>;
    if (item.kind !== "attach" || typeof item.workerId !== "string" || typeof item.generation !== "string"
        || typeof item.nonce !== "string" || typeof item.proof !== "string") return undefined;
    return { workerId: item.workerId, generation: item.generation, nonce: item.nonce, proof: item.proof };
}

function parseParentMessage(value: unknown): ParentMessage | undefined {
    if (typeof value !== "object" || value === null || !("kind" in value) || typeof value.kind !== "string") return undefined;
    if (value.kind === "probe" && "requestId" in value && typeof value.requestId === "string") return value as ParentMessage;
    if (value.kind === "create-goal" && hasExactKeys(value, ["kind", "requestId", "goalId", "intent"], ["modelSelection", "textAttachments", "goalMode"])) {
        const fields = value as Record<string, unknown>;
        const requestId = fields.requestId;
        const goalId = fields.goalId;
        const intent = fields.intent;
        const modelSelection = fields.modelSelection;
        const textAttachments = fields.textAttachments;
        const goalMode = fields.goalMode;
        if (typeof requestId !== "string" || typeof goalId !== "string" || typeof intent !== "string"
            || (modelSelection !== undefined && !isGoalModelSelection(modelSelection))
            || (textAttachments !== undefined && !isGoalTextAttachments(textAttachments))
            || (goalMode !== undefined && goalMode !== "supergoal")) return undefined;
        return {
            kind: "create-goal", requestId, goalId, intent,
            ...(goalMode === undefined ? {} : { goalMode }),
            ...(textAttachments === undefined ? {} : { textAttachments }),
            ...(modelSelection === undefined ? {} : { modelSelection: modelSelection as GoalModelSelection }),
        };
    }
    if (value.kind === "advance" && "requestId" in value && typeof value.requestId === "string"
        && "goalId" in value && typeof value.goalId === "string" && "runId" in value && typeof value.runId === "string") return value as ParentMessage;
    if (value.kind === "queue-input" && "requestId" in value && typeof value.requestId === "string"
        && "goalId" in value && typeof value.goalId === "string" && "input" in value) {
        const input = readWorkerQueueInput(value.input);
        return input === undefined ? undefined : { kind: value.kind, requestId: value.requestId, goalId: value.goalId, input };
    }
    if (value.kind === "cancel" && "requestId" in value && typeof value.requestId === "string"
        && "interruptId" in value && typeof value.interruptId === "string" && "goalId" in value && typeof value.goalId === "string"
        && "runId" in value && typeof value.runId === "string") return value as ParentMessage;
    if (value.kind === "steer" && hasExactKeys(value as Record<string, unknown>, ["kind", "requestId", "goalId", "runId", "messageId", "content"])) {
        const fields = value as Record<string, unknown>;
        if (typeof fields.requestId === "string" && typeof fields.goalId === "string" && typeof fields.runId === "string"
            && typeof fields.messageId === "string" && typeof fields.content === "string") {
            return {
                kind: "steer",
                requestId: fields.requestId,
                goalId: fields.goalId,
                runId: fields.runId,
                messageId: fields.messageId,
                content: fields.content,
            };
        }
        return undefined;
    }
    if (value.kind === "resume-session" && hasExactKeys(value as Record<string, unknown>, ["kind", "requestId", "goalId", "runId", "inputId", "commitRevision", "content"])) {
        const fields = value as Record<string, unknown>;
        if (typeof fields.requestId === "string" && typeof fields.goalId === "string" && typeof fields.runId === "string"
            && typeof fields.inputId === "string" && typeof fields.commitRevision === "number"
            && Number.isSafeInteger(fields.commitRevision) && typeof fields.content === "string") {
            return {
                kind: "resume-session",
                requestId: fields.requestId,
                goalId: fields.goalId,
                runId: fields.runId,
                inputId: fields.inputId,
                commitRevision: fields.commitRevision,
                content: fields.content,
            };
        }
        return undefined;
    }
    if (value.kind === "model-selection" && hasExactKeys(value as Record<string, unknown>, ["kind", "requestId", "goalId", "runId", "commitRevision", "selection"])) {
        const fields = value as Record<string, unknown>;
        if (typeof fields.requestId === "string" && typeof fields.goalId === "string" && typeof fields.runId === "string"
            && typeof fields.commitRevision === "number" && Number.isSafeInteger(fields.commitRevision)
            && fields.commitRevision >= 0 && isGoalModelSelection(fields.selection)) {
            return {
                kind: "model-selection",
                requestId: fields.requestId,
                goalId: fields.goalId,
                runId: fields.runId,
                commitRevision: fields.commitRevision,
                selection: fields.selection,
            };
        }
        return undefined;
    }
    if (value.kind === "permission-response" && "requestId" in value && typeof value.requestId === "string"
        && "trigger" in value) {
        const trigger = readTrigger(value.trigger);
        return trigger === undefined ? undefined : { kind: "permission-response", requestId: value.requestId, trigger };
    }
    if (value.kind === "interaction-response" && "requestId" in value && typeof value.requestId === "string"
        && "trigger" in value) {
        const trigger = readTrigger(value.trigger);
        return trigger === undefined ? undefined : { kind: "interaction-response", requestId: value.requestId, trigger };
    }
    if (value.kind === "store-reply" && "requestId" in value && typeof value.requestId === "string"
        && "ok" in value && typeof value.ok === "boolean"
        && (value.ok === false || "snapshot" in value)) return value as ParentMessage;
    if (value.kind === "replay-offline" && "requestId" in value && typeof value.requestId === "string") return value as ParentMessage;
    if (value.kind === "worker-ack" && "requestId" in value && typeof value.requestId === "string") return value as ParentMessage;
    if (value.kind === "detach" && "requestId" in value && typeof value.requestId === "string") return value as ParentMessage;
    if (value.kind === "close") return value as ParentMessage;
    return undefined;
}

function hasExactKeys(
    value: Record<string, unknown>,
    required: readonly string[],
    optional: readonly string[] = [],
): boolean {
    const keys = Object.keys(value);
    return required.every((key) => key in value) && keys.every((key) => required.includes(key) || optional.includes(key));
}

function isGoalModelSelection(value: unknown): value is GoalModelSelection {
    if (!isRecord(value) || !hasExactKeys(value, ["provider", "modelId", "inputEstimator"], [
        "name", "protocol", "contextWindowTokens", "maxOutputTokens",
        "reasoning", "reasoningEffort", "reasoningEfforts", "vision", "supportsRequiredToolChoice",
    ])) return false;
    if (typeof value.provider !== "string" || !value.provider.trim()
        || typeof value.modelId !== "string" || !value.modelId.trim()) return false;
    if ("name" in value && (typeof value.name !== "string" || !value.name.trim())) return false;
    if ("protocol" in value && (typeof value.protocol !== "string" || !value.protocol.trim())) return false;
    if (["contextWindowTokens", "maxOutputTokens"].some((key) => key in value
        && (!Number.isSafeInteger(value[key]) || Number(value[key]) <= 0))) return false;
    if (["reasoning", "vision", "supportsRequiredToolChoice"].some((key) => key in value && typeof value[key] !== "boolean")) return false;
    const isEffort = (entry: unknown) => ["none", "low", "medium", "high", "xhigh", "max"].some(effort => effort === entry);
    if ("reasoningEffort" in value && !isEffort(value.reasoningEffort)) return false;
    if ("reasoningEfforts" in value && (!Array.isArray(value.reasoningEfforts) || !value.reasoningEfforts.every(isEffort))) return false;
    if (!isRecord(value.inputEstimator)) return false;
    if (value.inputEstimator.kind === "character-v1") return hasExactKeys(value.inputEstimator, ["kind"]);
    return value.inputEstimator.kind === "token-encoding"
        && hasExactKeys(value.inputEstimator, ["kind", "encoding"])
        && (value.inputEstimator.encoding === "cl100k_base" || value.inputEstimator.encoding === "o200k_base");
}

function loadJournal(): WorkerJournal {
    try {
        const parsed: unknown = JSON.parse(readFileSync(journalPath, "utf8"));
        if (!isJournal(parsed)) throw new Error("Invalid Worker offline journal");
        return parsed;
    } catch (error) {
        if (isMissing(error)) return { schemaVersion: 1, outbox: [] };
        throw new Error("Worker offline journal could not be restored", { cause: error });
    }
}

function saveJournal(): void {
    mkdirSync(dirname(journalPath), { recursive: true, mode: 0o700 });
    const temporary = `${journalPath}.${randomUUID()}.tmp`;
    const descriptor = openSync(temporary, "wx", 0o600);
    try {
        writeFileSync(descriptor, JSON.stringify(journal));
        fsyncSync(descriptor);
    } finally {
        closeSync(descriptor);
    }
    renameSync(temporary, journalPath);
}

function isJournal(value: unknown): value is WorkerJournal {
    if (typeof value !== "object" || value === null) return false;
    const item = value as Record<string, unknown>;
    if (item.schemaVersion !== 1 || !Array.isArray(item.outbox) || !item.outbox.every(isDurableChildMessage)) return false;
    if (item.snapshot !== undefined) {
        try {
            const goal = goalSnapshotCodec.decode(item.snapshot);
            if (goal.id !== (item.snapshot as Record<string, unknown>).id) return false;
        } catch {
            return false;
        }
    }
    return true;
}

function isDurableChildMessage(value: unknown): value is DurableChildMessage {
    if (typeof value !== "object" || value === null) return false;
    const item = value as Record<string, unknown>;
    if (typeof item.requestId !== "string" || typeof item.kind !== "string") return false;
    if (item.kind === "store-read") return typeof item.workerId === "string" && typeof item.generation === "string" && typeof item.goalId === "string";
    if (item.kind === "store-save") return typeof item.workerId === "string" && typeof item.generation === "string" && typeof item.goalId === "string" && "snapshot" in item;
    if (item.kind === "advance-result" || item.kind === "cancel-result" || item.kind === "permission-result" || item.kind === "interaction-result") {
        return typeof item.goalId === "string" && isWorkerProgress(item.result);
    }
    return false;
}

function isWorkerProgress(value: unknown): value is WorkerProgress {
    if (typeof value !== "object" || value === null || !("kind" in value) || typeof value.kind !== "string") return false;
    if (value.kind === "waiting") return "waitingFor" in value && ["ask_user", "action_approval", "action_recovery", "blocked"].includes(String(value.waitingFor));
    if (value.kind === "terminal") return "status" in value && ["completed", "failed", "cancelled"].includes(String(value.status));
    return value.kind === "rejected" && "code" in value && typeof value.code === "string" && "message" in value && typeof value.message === "string";
}

function isTerminalProgressMessage(message: DurableChildMessage): message is Extract<DurableChildMessage, { readonly result: WorkerProgress }> {
    return message.kind !== "store-read" && message.kind !== "store-save" && message.result.kind === "terminal";
}

async function shutdownWorker(): Promise<void> {
    await runtime?.lifecycle.close();
    send({ kind: "closed" });
    const currentServer = server;
    const currentSocket = supervisorSocket;
    supervisorSocket = undefined;
    currentSocket?.end();
    if (currentServer !== undefined) await new Promise<void>((resolve) => currentServer.close(() => resolve()));
    try { rmSync(socketPath, { force: true }); } catch { /* The socket is already gone. */ }
    process.exit(0);
}

function hmac(key: string, value: string): string {
    return createHmac("sha256", key).update(value).digest("hex");
}

function isProof(actual: string, expected: string): boolean {
    if (!/^[a-f0-9]{64}$/.test(actual)) return false;
    return timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

function isMissing(error: unknown): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

process.on("disconnect", settlePendingStoreRequestsAfterDisconnect);
process.on("message", (value: unknown) => {
    const message = parseParentMessage(value);
    if (message !== undefined) void handle(message);
});

void startControlServer().then(() => {
    send({ kind: "ready", workerId, generation, pid: process.pid });
}).catch(() => process.exit(1));
