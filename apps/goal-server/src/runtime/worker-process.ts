import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { fork, type ChildProcess } from "node:child_process";
import type { EventEmitter } from "node:events";
import { statSync } from "node:fs";
import { connect, Socket } from "node:net";
import { isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import type { GoalProgressResult } from "../../../../packages/runtime/src/goal-coordinator";
import type { SteerInputResult } from "../../../../packages/runtime/src/runner";
import { isRecord } from "../../../../packages/contracts/src/index";
import { goalSnapshotCodec, type GoalSnapshotV1 } from "../../../../packages/storage/src/index";
import { JsonFileGoalStore } from "../../../../packages/storage/src/goal-store";
import { TriggerStore } from "../../../../packages/storage/src/trigger-store";
import { SupervisorOwnership } from "../../../../packages/storage/src/supervisor-ownership";
import type { GoalTextAttachment } from "../../../../packages/runtime/src/index";
import type { Goal, GoalModelSelection } from "../../../../packages/runtime/src/domain";
import type { GoalModelSelectionErrorCode } from "../../../../packages/runtime/src/goal-model-selection-coordinator";
import { isWorkerQueueInputOutcome, type WorkerQueueInput, type WorkerQueueInputOutcome } from "./worker-queue-input";
import type { Trigger } from "../../../../packages/runtime/src/trigger";
import type { WorkerOfflineProgress, WorkerProcessRegistration } from "./worker-process-registry";
import { WorkerExecutionUnavailableError, WorkerGoalCreationRejectedError, type WorkerExecutionFailureKind } from "./worker-execution-error";

/** Worker 实时观察信封。负载由浏览器端口解码，不进入离线 outbox。 */
export type WorkerLiveActivity = { readonly goalId: string; readonly payload: unknown };

/** Worker 模型调用指标周期通知，用于 Supervisor 实时刷新展示用量并避免将进行中调用误判为缺失。 */
export type WorkerMetricsCallEvent = {
    readonly phase: "started" | "finished";
    readonly goalId: string;
    readonly runId: string;
    readonly callId: string;
};

type WorkerMessage =
    | { readonly kind: "ready"; readonly workerId: string; readonly generation: string; readonly pid: number; readonly proof?: string; readonly assignedGoalId?: string; readonly operationActive?: boolean }
    | { readonly kind: "probe-result"; readonly requestId: string; readonly pid: number; readonly workerId: string; readonly generation: string }
    | { readonly kind: "store-read"; readonly requestId: string; readonly workerId: string; readonly generation: string; readonly goalId: string }
    | { readonly kind: "store-save"; readonly requestId: string; readonly workerId: string; readonly generation: string; readonly goalId: string; readonly snapshot: unknown }
    | { readonly kind: "advance-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerProgress }
    | { readonly kind: "cancel-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerProgress }
    | { readonly kind: "permission-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerProgress }
    | { readonly kind: "interaction-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerProgress }
    | { readonly kind: "resume-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerProgress }
    | { readonly kind: "model-selection-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerModelSelectionOutcome }
    | { readonly kind: "queue-input-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerQueueInputOutcome }
    | { readonly kind: "resume-committed"; readonly requestId: string }
    | { readonly kind: "create-goal-result"; readonly requestId: string; readonly ok: true; readonly snapshot: unknown }
    | { readonly kind: "create-goal-result"; readonly requestId: string; readonly ok: false; readonly reason: "worker-busy" | "creation-failed" }
    | { readonly kind: "steer-result"; readonly requestId: string; readonly goalId: string; readonly result: WorkerSteerResult }
    | { readonly kind: "replay-complete"; readonly requestId: string }
    | { readonly kind: "live-activity"; readonly event: WorkerLiveActivity }
    | ({ readonly kind: "metrics-call" } & WorkerMetricsCallEvent)
    | { readonly kind: "closed" }
    | { readonly kind: "detached"; readonly requestId: string };

type WorkerCommand =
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
    | { readonly kind: "replay-offline"; readonly requestId: string }
    | { readonly kind: "worker-ack"; readonly requestId: string }
    | { readonly kind: "detach"; readonly requestId: string }
    | { readonly kind: "store-reply"; readonly requestId: string; readonly ok: true; readonly snapshot?: GoalSnapshotV1 }
    | { readonly kind: "store-reply"; readonly requestId: string; readonly ok: false }
    | { readonly kind: "close" };

type ParentOperationKind = "create-goal" | "advance" | "permission-response" | "interaction-response" | "resume-session";
type ActiveParentOperation = { readonly kind: ParentOperationKind; readonly requestSubmitted: Promise<void> };
type ParentOperationLease = {
    readonly requestSubmitted: Promise<void>;
    readonly markRequestSubmitted: () => void;
    readonly release: () => void;
};

/** Worker 推进 Goal 后向 Supervisor 报告的最小进度。 */
export type WorkerProgress =
    | { readonly kind: "waiting"; readonly waitingFor: Extract<GoalProgressResult, { ok: true; kind: "waiting" }>['waitingFor'] }
    | { readonly kind: "terminal"; readonly status: "completed" | "failed" | "cancelled" }
    | { readonly kind: "rejected"; readonly code: string; readonly message: string };

/**
 * Worker 受理运行中 Steer 指令后的结果。
 *
 * @remarks
 * 直接透传 Runtime `SteerInputResult` 契约：受理成功时已在同一提交中写入 `run.steerInputs` 与 `inputLedger`，
 * 拒绝时返回稳定业务错误码，不中断当前执行循环。
 *
 * @example
 * ```ts
 * const outcome: WorkerSteerResult = await worker.steer("goal-1", "run-1", "msg-1", "Focus on tests");
 * ```
 */
export type WorkerSteerResult = SteerInputResult;

/**
 * Worker 按当前快照接受等待点模型选择后的最小回执。
 *
 * @remarks
 * 成功仅表示 Worker Runtime 已提交选择；失败返回稳定 Runtime 错误或执行所有权状态。
 * 回执不复制 Goal 快照，调用方可重新读取当前会话确认权威状态。
 *
 * @example
 * ```ts
 * const result: WorkerModelSelectionOutcome = { ok: false, error: "STALE_REVISION" };
 * ```
 */
export type WorkerModelSelectionOutcome =
    | { readonly ok: true }
    | { readonly ok: false; readonly error: GoalModelSelectionErrorCode | "RUN_NOT_RUNNING" | "RUN_CONTROL_UNAVAILABLE" };

/**
 * Worker Runtime 构造新 Goal 所需的最小来源输入。
 *
 * @remarks
 * Profile、Prompt Bundle、Working Memory、模型上下文、检索协议与执行策略由 Worker 自身配置决定；调用方只能提供原始意图、身份及已解析的模型选择。返回的 Goal 尚未持久化，持久写入与队列受理由 Supervisor 完成。
 *
 * @example
 * ```ts
 * const request: WorkerGoalCreationRequest = { goalId: "goal-1", intent: "检查失败测试" };
 * ```
 */
export interface WorkerGoalCreationRequest {
    readonly goalId: string;
    readonly intent: string;
    /** 普通创建不提供；只有父角色创建可由宿主设置。 */
    readonly goalMode?: "supergoal";
    /** 首条用户消息已校验的内容快照，不能作为宿主文件访问凭据。 */
    readonly textAttachments?: readonly GoalTextAttachment[];
    readonly modelSelection?: GoalModelSelection;
}

/**
 * Supervisor 直接子进程收到的 Worker 退出观察。
 *
 * @remarks
 * `normal` 仅表示本 Supervisor 请求的优雅关闭获得零退出码；异常退出保留 OS
 * 提供的 code 与 signal，不从 PID 或经过时间推断原因。
 *
 * @example
 * ```ts
 * const exit: WorkerProcessExit = { pid: 42, code: null, signal: "SIGKILL", normal: false };
 * ```
 */
export interface WorkerProcessExit {
    readonly pid: number;
    readonly code: number | null;
    readonly signal: NodeJS.Signals | null;
    readonly normal: boolean;
}

/**
 * 独立 Worker 子进程的创建配置。
 *
 * @remarks
 * 子进程使用相同 workspace 和数据目录装配执行器；Goal 快照读写通过 Supervisor
 * 通道完成，并按已持久化的 Worker ID、generation 与 Goal 绑定授权。注册信息为
 * Worker 提供断开后的本地认证通道和耐久消息日志，PID 不作为重新接管凭证。
 *
 * @example
 * ```ts
 * const worker = await SupervisorWorkerProcess.start(options);
 * ```
 */
export interface SupervisorWorkerProcessOptions {
    readonly workerId: string;
    readonly generation: string;
    readonly cwd: string;
    /** 项目权限账本身份；与 Worker 的执行目录分离。 */
    readonly workspaceIdentityRoot: string;
    readonly dataDirectory: string;
    readonly registration: WorkerProcessRegistration;
    /** Worker 构造同一模型供应商与 Home 配置所需的宿主环境快照。 */
    readonly env?: NodeJS.ProcessEnv;
    readonly owner: SupervisorOwnership;
    readonly triggers: TriggerStore;
    readonly goals: JsonFileGoalStore;
    /** Worker Snapshot 写入 Supervisor Goal Store 后、响应 Worker 前同步调用；回调拒绝会使本次 store-save 失败，但不会回滚已保存的 Snapshot。 */
    readonly onSnapshotSaved?: (goal: Goal) => Promise<void>;
    /** 接收通过 Worker 握手与 Goal 绑定核对的公开实时活动。 */
    readonly onLiveActivity?: (event: WorkerLiveActivity) => void;
    /** 接收 Worker 在当前 Goal 上发起或结束模型调用时的实时指标通知。 */
    readonly onMetricsCall?: (event: WorkerMetricsCallEvent) => void;
}

/** Worker bundle 入口的进程级覆盖变量；由打包 sidecar 指向同级 `.mjs`。 */
export const WORKER_ENTRY_ENV = "LAZYGOAL_WORKER_ENTRY";

/** Worker 工具与沙箱可访问的附加根目录；以 JSON 数组传入，缺省表示没有附加根。 */
export const WORKER_ADDITIONAL_ROOTS_ENV = "LAZYGOAL_WORKER_ADDITIONAL_ROOTS";

/**
 * 解析后的 Worker 进程入口。
 *
 * @remarks
 * `packaged` 为 `true` 表示入口来自覆盖变量；此时 Worker 以独立 bundle 运行，
 * 不继承宿主的 `execArgv`，也不继承 stdout。
 *
 * @example
 * ```ts
 * const launch: ResolvedWorkerEntry = { entry: "/opt/lazygoal/worker-process-entry.mjs", packaged: true };
 * ```
 */
export interface ResolvedWorkerEntry {
    /** 传给 `fork` 的入口路径。 */
    readonly entry: string;
    /** 是否使用打包入口。 */
    readonly packaged: boolean;
}

/**
 * 解析 Worker 进程入口。
 *
 * @remarks
 * 未设置 {@link WORKER_ENTRY_ENV} 时使用源码同目录的 `worker-process-entry.ts`。
 * 设置后必须是绝对路径、存在且为普通文件；不满足条件时直接抛错，不静默回退。
 *
 * @param env - 宿主的项目环境快照；省略时视为开发模式。
 * @returns 入口路径与是否处于打包模式。
 * @throws 覆盖值为相对路径、不存在或不是文件时抛出。
 * @example
 * ```ts
 * const launch = resolveWorkerEntry(process.env);
 * ```
 */
export function resolveWorkerEntry(env: NodeJS.ProcessEnv | undefined): ResolvedWorkerEntry {
    const override = env?.[WORKER_ENTRY_ENV]?.trim();
    if (override === undefined || override.length === 0) {
        return { entry: fileURLToPath(new URL("../worker-process-entry.ts", import.meta.url)), packaged: false };
    }
    if (!isAbsolute(override)) throw new Error(`${WORKER_ENTRY_ENV} must be an absolute path`);
    let stats: ReturnType<typeof statSync>;
    try {
        stats = statSync(override);
    } catch {
        throw new Error(`${WORKER_ENTRY_ENV} does not exist: ${override}`);
    }
    if (!stats.isFile()) throw new Error(`${WORKER_ENTRY_ENV} is not a file: ${override}`);
    return { entry: override, packaged: true };
}

/**
 * 一个可复用的独立 Worker OS 进程。
 *
 * @remarks
 * 同一代 Worker 同时只接受一个 Goal。`waiting` 保留现有 Goal 绑定；Worker 返回
 * 终态后仍由 Supervisor 校验快照、持久化进度与队列状态，再显式释放进程绑定。
 * Worker 无权直接写 Goal 文件，所有快照经 Supervisor 校验、核对队列绑定并提交。
 * 异常退出不释放队列绑定或自动重派。
 *
 * @example
 * ```ts
 * const worker = await SupervisorWorkerProcess.start(options);
 * const result = await worker.advance(goalId);
 * ```
 */
export class SupervisorWorkerProcess {
    private readonly child: ChildProcess | undefined;
    private readonly socket: Socket | undefined;
    private workerPid: number | undefined;
    private readonly ready: Promise<void>;
    private readonly pending = new Map<string, {
        readonly resolve: (message: WorkerMessage) => void;
        readonly reject: (error: Error) => void;
        readonly onCommitted?: () => void;
    }>();
    private readonly offlineProgress: WorkerOfflineProgress[] = [];
    private readonly progressReceipts = new Map<string, string[]>();
    private offlineProgressHandler: ((event: WorkerOfflineProgress) => void) | undefined;
    private activeParentOperation: ActiveParentOperation | undefined;
    private remoteActive: boolean | undefined;
    private exitRecord: WorkerProcessExit | undefined;
    private exitHandler: ((exit: WorkerProcessExit) => void) | undefined;
    private readonly exitSettled: Promise<void>;
    private settleExit: () => void = () => undefined;
    private detached = false;
    private closeRequested = false;
    private goalId: string | undefined;
    private closed = false;
    private readonly cancelRequests = new Map<string, Promise<WorkerProgress>>();

    private constructor(private readonly options: SupervisorWorkerProcessOptions, transport: ChildProcess | Socket, private readonly reconnecting: boolean, private readonly attachNonce = "") {
        this.child = transport instanceof Socket ? undefined : transport;
        this.socket = transport instanceof Socket ? transport : undefined;
        this.workerPid = this.child?.pid ?? undefined;
        this.exitSettled = new Promise<void>((resolve) => { this.settleExit = resolve; });
        this.ready = new Promise<void>((resolve, reject) => {
            let socketBuffer = "";
            let authenticated = false;
            const onMessage = (value: unknown): void => {
                const message = parseWorkerMessage(value);
                if (message?.kind === "ready") {
                    const validIdentity = message.workerId === options.workerId && message.generation === options.generation
                        && (this.child === undefined || message.pid === this.child.pid);
                    const validProof = !reconnecting || (typeof message.proof === "string"
                        && hasValidProof(message.proof, attachProof(options.registration.secret, attachNonce, "worker")));
                    if (!validIdentity || !validProof) {
                        reject(new WorkerExecutionUnavailableError("handshake", "Worker identity handshake mismatch"));
                    } else {
                        authenticated = true;
                        this.workerPid = message.pid;
                        this.goalId = message.assignedGoalId;
                        this.remoteActive = message.operationActive;
                        resolve();
                    }
                    return;
                }
                if (message === undefined) return;
                if (message.kind === "live-activity") {
                    if (authenticated && message.event.goalId === this.goalId) options.onLiveActivity?.(message.event);
                    return;
                }
                if (message.kind === "metrics-call") {
                    this.dispatchMetricsCall(authenticated, message);
                    return;
                }
                if (message.kind === "store-read" || message.kind === "store-save") {
                    void this.handleStoreRequest(message);
                    return;
                }
                if (message.kind === "closed") return;
                if (message.kind === "resume-committed") {
                    this.pending.get(message.requestId)?.onCommitted?.();
                    return;
                }
                if (message.kind === "advance-result" || message.kind === "permission-result" || message.kind === "cancel-result" || message.kind === "interaction-result" || message.kind === "resume-result") {
                    const progress = { requestId: message.requestId, goalId: message.goalId, result: message.result, kind: message.kind } satisfies WorkerOfflineProgress;
                    if (this.pending.has(message.requestId)) {
                        const key = progressKey(progress.goalId, progress.result);
                        const receipts = this.progressReceipts.get(key) ?? [];
                        receipts.push(progress.requestId);
                        this.progressReceipts.set(key, receipts);
                    } else {
                        const key = progressKey(progress.goalId, progress.result);
                        const receipts = this.progressReceipts.get(key) ?? [];
                        receipts.push(progress.requestId);
                        this.progressReceipts.set(key, receipts);
                        if (this.offlineProgressHandler === undefined) this.offlineProgress.push(progress);
                        else this.offlineProgressHandler(progress);
                    }
                }
                if (!("requestId" in message)) return;
                this.pending.get(message.requestId)?.resolve(message);
                this.pending.delete(message.requestId);
            };
            const failPending = (error: Error): void => {
                for (const request of this.pending.values()) request.reject(error);
                this.pending.clear();
            };
            if (this.child !== undefined) {
                this.child.on("message", onMessage);
                this.child.on("error", (error) => { reject(error); failPending(error); });
                this.child.once("disconnect", () => {
                    const error = new Error("Worker process is disconnected");
                    reject(error);
                    failPending(error);
                });
                this.child.once("exit", (code, signal) => {
                    const error = new Error(`Worker process exited (${signal ?? code})`);
                    reject(error);
                    failPending(error);
                    this.markExited({ pid: this.child!.pid!, code, signal,
                        normal: this.closeRequested && code === 0 && signal === null });
                });
            } else if (this.socket !== undefined) {
                this.socket.setEncoding("utf8");
                this.socket.on("data", (chunk: string) => {
                    socketBuffer += chunk;
                    for (;;) {
                        const newline = socketBuffer.indexOf("\n");
                        if (newline < 0) break;
                        const line = socketBuffer.slice(0, newline);
                        socketBuffer = socketBuffer.slice(newline + 1);
                        try { onMessage(JSON.parse(line) as unknown); } catch { /* Invalid wire frames are ignored. */ }
                    }
                });
                this.socket.on("error", (error) => { reject(error); failPending(error); });
                this.socket.on("close", () => {
                    const error = new Error("Worker control channel closed");
                    reject(error);
                    failPending(error);
                    if (!this.detached && this.workerPid !== undefined) {
                        this.markExited({ pid: this.workerPid, code: null, signal: null,
                            normal: this.closeRequested });
                    }
                });
            }
        });
        void this.ready.catch(() => undefined);
    }

    /**
     * 启动并认证 Worker 子进程。
     *
     * @param options - 工作区路径与该 Worker 当前的持久化绑定。
     * @returns 已完成身份握手的 Worker。
     * @throws 启动失败、退出或身份不匹配时拒绝。
     * @remarks 打包模式下入口由 {@link WORKER_ENTRY_ENV} 指定；子进程不继承宿主的
     * `execArgv`，并丢弃 stdout，避免 Worker 输出混入 sidecar 协议管道。
     * @example
     * ```ts
     * const worker = await SupervisorWorkerProcess.start(options);
     * ```
     */
    static async start(options: SupervisorWorkerProcessOptions): Promise<SupervisorWorkerProcess> {
        if (!options.workerId.trim() || !options.generation.trim()) throw new Error("Worker identity is required");
        const launch = resolveWorkerEntry(options.env);
        const stdio: Array<"ignore" | "inherit" | "ipc"> = [
            "ignore",
            launch.packaged ? "ignore" : "inherit",
            "inherit",
            "ipc",
        ];
        const child = fork(launch.entry, [], {
            cwd: options.cwd,
            env: { ...(options.env ?? process.env), LAZYGOAL_WORKER_ID: options.workerId, LAZYGOAL_WORKER_GENERATION: options.generation,
                LAZYGOAL_WORKER_DATA_DIRECTORY: options.dataDirectory,
                LAZYGOAL_WORKSPACE_IDENTITY_ROOT: options.workspaceIdentityRoot,
                LAZYGOAL_WORKER_SOCKET_PATH: options.registration.socketPath,
                LAZYGOAL_WORKER_JOURNAL_PATH: options.registration.journalPath,
                LAZYGOAL_WORKER_SECRET: options.registration.secret,
                [WORKER_ADDITIONAL_ROOTS_ENV]: JSON.stringify(options.registration.additionalRoots) },
            execArgv: launch.packaged ? [DISABLE_EXPERIMENTAL_WARNING] : process.execArgv,
            stdio,
        });
        const worker = new SupervisorWorkerProcess(options, child, false);
        try {
            await worker.ready;
        } catch (error) {
            child.kill("SIGKILL");
            throw error instanceof WorkerExecutionUnavailableError && error.kind === "handshake"
                ? error
                : controlChannelError(error, "start");
        }
        return worker;
    }

    /**
     * 通过持久注册的本机认证通道重新接管仍存活的 Worker。
     *
     * @param options - 注册信息及当前 Supervisor 的 Goal 与 Trigger 存储。
     * @returns 已通过随机挑战认证的 Worker；其当前 Goal 绑定从进程握手恢复。
     * @throws 通道不可用、认证失败或 Worker 身份与注册记录不符时抛出。
     * @example
     * ```ts
     * const worker = await SupervisorWorkerProcess.attach(options);
     * ```
     */
    static async attach(options: SupervisorWorkerProcessOptions): Promise<SupervisorWorkerProcess> {
        const nonce = randomUUID();
        const socket = connect(options.registration.socketPath);
        const worker = new SupervisorWorkerProcess(options, socket, true, nonce);
        try {
            await new Promise<void>((resolve, reject) => {
                const onError = (error: Error): void => { socket.off("connect", onConnect); reject(error); };
                const onConnect = (): void => { socket.off("error", onError); resolve(); };
                socket.once("error", onError);
                socket.once("connect", onConnect);
            });
            await worker.writeSocket({ kind: "attach", workerId: options.workerId, generation: options.generation, nonce,
                proof: attachProof(options.registration.secret, nonce, "supervisor") });
            await worker.ready;
            return worker;
        } catch (error) {
            socket.destroy();
            throw error instanceof WorkerExecutionUnavailableError ? error : controlChannelError(error);
        }
    }

    /** @returns Worker 当前是否保留一个未结算 Goal。 */
    get assignedGoalId(): string | undefined { return this.goalId; }

    /** @returns 是否已观察到操作系统进程退出；仅控制通道断开不算。 */
    get confirmedExit(): boolean {
        const exit = this.exitRecord;
        if (exit === undefined) return false;
        if (exit.code !== null || exit.signal !== null) return true;
        try {
            process.kill(exit.pid, 0);
            return false;
        } catch (error) {
            return isMissingProcess(error);
        }
    }

    /**
     * 注册此 Supervisor 直接观察 Worker 退出的监听器。
     *
     * @remarks 若退出已在注册前发生，监听器会立即收到保存的 OS 退出记录。
     * @param handler - 接收退出码、信号及是否为已确认优雅关闭的回调。
     * @example
     * ```ts
     * worker.onExit((exit) => recordExit(exit));
     * ```
     */
    onExit(handler: (exit: WorkerProcessExit) => void): void {
        this.exitHandler = handler;
        if (this.exitRecord !== undefined) handler(this.exitRecord);
    }

    /** @returns Worker 握手报告其仍在执行操作；状态不明时返回 `undefined`。 */
    get remoteOperationActive(): boolean | undefined { return this.remoteActive; }

    /** @returns 重新接管后收到但尚未持久处理的离线进度消息。 */
    drainOfflineProgress(): readonly WorkerOfflineProgress[] { return this.offlineProgress.splice(0); }

    /** 接收此进程之后重放或完成的 Worker 进度通知。 */
    setOfflineProgressHandler(handler: (event: WorkerOfflineProgress) => void): void {
        this.offlineProgressHandler = handler;
        for (const event of this.offlineProgress.splice(0)) handler(event);
    }

    /** 在进度和 Goal 队列均已持久化后确认对应 Worker 离线消息。 */
    acknowledgeProgress(goalId: string, progress: WorkerProgress): void {
        const key = progressKey(goalId, progress);
        const requestId = this.progressReceipts.get(key)?.shift();
        if (requestId === undefined) return;
        if (this.progressReceipts.get(key)?.length === 0) this.progressReceipts.delete(key);
        void this.writeCommand({ kind: "worker-ack", requestId }).catch(() => undefined);
    }

    /** 请求 Worker 重放断连期间持久保存的请求与进度。 */
    async replayOfflineMessages(): Promise<void> {
        const response = await this.request({ kind: "replay-offline", requestId: randomUUID() });
        if (response.kind !== "replay-complete") throw new Error("Worker did not finish offline message replay");
    }

    /**
     * 关闭 Supervisor 通道并保持 Worker 进程与当前 Goal 绑定继续运行。
     *
     * @throws 已关闭的 Worker 或断开的进程通道无法完成确认时抛出。
     * @example
     * ```ts
     * await worker.detach();
     * ```
     */
    async detach(): Promise<void> {
        if (this.closed) return;
        if (!this.isConnected()) throw new Error("Worker process is disconnected");
        const response = await this.request({ kind: "detach", requestId: randomUUID() });
        if (response.kind !== "detached") throw new Error("Worker did not confirm detachment");
        this.detached = true;
        this.closed = true;
        if (this.child?.connected === true) this.child.disconnect();
        this.socket?.end();
    }

    /**
     * 终止 Worker 进程并等待其退出事件。
     *
     * @remarks
     * 与 {@link close} 不同，此方法不要求 Worker 已释放 Goal：持有 Goal 的进程也会被终止，
     * 并以非正常退出报告给 {@link onExit}，由 Supervisor 记录可恢复证据。先发送 `SIGTERM`，
     * 超时后升级为 `SIGKILL`；方法在收到退出事件后返回。重复调用在已退出后是幂等的。
     *
     * @throws Worker 进程身份未知，或两次信号后仍未确认退出时抛出。
     * @example
     * ```ts
     * await worker.terminate();
     * ```
     */
    async terminate(): Promise<void> {
        if (this.exitRecord !== undefined) return;
        const pid = this.workerPid;
        if (pid === undefined) throw new Error("Worker process identity is unknown");
        this.closeRequested = false;
        for (const [signal, timeoutMs] of [["SIGTERM", TERMINATE_TIMEOUT_MS], ["SIGKILL", KILL_TIMEOUT_MS]] as const) {
            if (this.exitRecord !== undefined) break;
            this.sendSignal(pid, signal);
            if (await this.waitForExit(timeoutMs)) break;
        }
        if (this.exitRecord === undefined) throw new Error("Worker process did not terminate");
        this.closed = true;
    }

    private sendSignal(pid: number, signal: NodeJS.Signals): void {
        try {
            if (this.child !== undefined) this.child.kill(signal);
            else process.kill(pid, signal);
        } catch (error) {
            if (!isMissingProcess(error)) throw error;
        }
    }

    private waitForExit(timeoutMs: number): Promise<boolean> {
        if (this.exitRecord !== undefined) return Promise.resolve(true);
        return new Promise<boolean>((resolve) => {
            const timer = setTimeout(() => resolve(false), timeoutMs);
            void this.exitSettled.then(() => {
                clearTimeout(timer);
                resolve(true);
            });
        });
    }

    private markExited(exit: WorkerProcessExit): void {
        if (this.exitRecord !== undefined) return;
        this.exitRecord = exit;
        this.exitHandler?.(exit);
        this.settleExit();
    }

    /**
     * 查询 OS 进程身份，核实 Worker 仍是当前登记的子进程。
     *
     * @returns 与握手身份一致的 OS 进程标识。
     * @throws Worker 已关闭或进程不再响应时抛出。
     * @example
     * ```ts
     * const pid = await worker.probe();
     * ```
     */
    async probe(): Promise<number> {
        const message = await this.request({ kind: "probe", requestId: randomUUID() });
        if (message.kind !== "probe-result" || message.workerId !== this.options.workerId
            || message.generation !== this.options.generation || message.pid !== this.workerPid) {
            throw new Error("Worker process identity changed");
        }
        return message.pid;
    }

    /**
     * 要求 Worker Runtime 从原始意图和本地配置构造 Goal 候选。
     *
     * @param input - Goal 身份、原始意图与首个 Run 配置；不包含 Profile、协议或执行策略。
     * @returns Worker 构造但尚未持久化的 Goal；调用方必须交由 Supervisor 的创建事务保存与入队。
     * @throws WorkerExecutionUnavailableError Worker 已关闭、已绑定 Goal 或通道中断时抛出。
     * @throws WorkerGoalCreationRejectedError Worker 明确拒绝构造时抛出。
     * @example
     * ```ts
     * const goal = await worker.createGoal({ goalId: "goal-1", intent: "检查失败测试" });
     * ```
     */
    async createGoal(input: WorkerGoalCreationRequest): Promise<Goal> {
        if (this.closed || this.activeParentOperation !== undefined || this.cancelRequests.size > 0 || this.goalId !== undefined) {
            throw new WorkerExecutionUnavailableError("control-channel", "Worker is unavailable for Goal creation");
        }
        const operation = this.beginParentOperation("create-goal");
        try {
            const responsePromise = this.request({ kind: "create-goal", requestId: randomUUID(), ...input });
            operation.markRequestSubmitted();
            let response: WorkerMessage;
            try {
                response = await responsePromise;
            } catch (error) {
                throw controlChannelError(error);
            }
            if (response.kind !== "create-goal-result") throw new WorkerExecutionUnavailableError("control-channel", "Unexpected Worker response");
            if (!response.ok) throw new WorkerGoalCreationRejectedError(`Worker Goal creation failed: ${response.reason}`);
            return goalSnapshotCodec.decode(response.snapshot);
        } finally {
            operation.release();
        }
    }

    /**
     * 要求 Worker 用其 Runtime 推进已由 Supervisor 绑定的 Goal 一次。
     *
     * @param goalId - 该 Worker 当前唯一获派的 Goal。
     * @returns 等待、终态或显式拒绝结果；终态仍须由 Supervisor 持久化后释放绑定。
     * @throws 进程身份、队列绑定或 IPC 错误时拒绝；失败时保留原绑定。
     * @example
     * ```ts
     * const progress = await worker.advance("goal-1");
     * ```
     */
    async advance(goalId: string): Promise<WorkerProgress> {
        if (this.closed || this.activeParentOperation !== undefined || this.cancelRequests.size > 0) throw new Error("Worker is unavailable");
        const claim = this.options.triggers.workerClaim(this.options.workerId, this.options.generation);
        if (claim !== goalId) throw new Error("Worker Goal does not match its durable assignment");
        if (this.goalId !== undefined && this.goalId !== goalId) throw new Error("Worker still owns another Goal");
        this.goalId = goalId;
        const operation = this.beginParentOperation("advance");
        try {
            const goal = await this.options.goals.restore(goalId);
            if (goal === undefined) throw new Error("Assigned Goal snapshot is unavailable");
            const responsePromise = this.request({ kind: "advance", requestId: randomUUID(), goalId, runId: goal.state.run.id });
            operation.markRequestSubmitted();
            const response = await responsePromise;
            if (response.kind !== "advance-result") throw new Error("Unexpected Worker response");
            return response.result;
        } finally {
            operation.release();
        }
    }

    /**
     * 要求 Worker 用显式文本解除当前 Goal 的 blocked 等待。
     *
     * @remarks
     * 涉及用户输入的恢复提交完成后先通知受理，原 Run 继续推进。操作槽保留到进度返回，
     * 供 Supervisor 结算本次等待或终态。同一 `inputId` 与载荷的重试复用原收据。
     *
     * @param goalId - 该 Worker 当前唯一获派的 Goal。
     * @param expectedRunId - 调用方预期仍是当前的 Run 身份。
     * @param inputId - 客户端提供的稳定输入身份。
     * @param commitRevision - 调用方读取到的当前提交修订。
     * @param content - 非空的显式用户文本。
     * @param onCommitted - 输入与等待解除已持久化时的通知。
     * @returns 恢复后的等待、终态或稳定拒绝。
     * @throws 参数为空、进程身份、队列绑定或 IPC 错误时拒绝；失败时保留原绑定。
     * @example
     * ```ts
     * const progress = await worker.resumeBlocked("goal-1", "run-1", "input-1", 4, "继续执行", notifyAccepted);
     * ```
     */
    async resumeBlocked(
        goalId: string,
        expectedRunId: string,
        inputId: string,
        commitRevision: number,
        content: string,
        onCommitted: () => void,
    ): Promise<WorkerProgress> {
        if (!expectedRunId.trim() || !inputId.trim() || content.trim().length === 0) {
            throw new Error("Resume target Run, input identity, and content are required");
        }
        if (!Number.isSafeInteger(commitRevision) || commitRevision < 0) {
            throw new Error("Resume commit revision must be a non-negative integer");
        }
        if (this.closed || this.activeParentOperation !== undefined || this.cancelRequests.size > 0) {
            throw new Error("Worker is unavailable");
        }
        const claim = this.options.triggers.workerClaim(this.options.workerId, this.options.generation);
        if (claim !== goalId) throw new Error("Worker Goal does not match its durable assignment");
        if (this.goalId !== undefined && this.goalId !== goalId) throw new Error("Worker still owns another Goal");
        const operation = this.beginParentOperation("resume-session");
        try {
            const responsePromise = this.request({
                kind: "resume-session",
                requestId: randomUUID(),
                goalId,
                runId: expectedRunId,
                inputId,
                commitRevision,
                content,
            }, onCommitted);
            operation.markRequestSubmitted();
            const response = await responsePromise;
            if (response.kind !== "resume-result") throw new Error("Unexpected Worker response");
            return response.result;
        } finally {
            operation.release();
        }
    }

    /**
     * 请求运行时中断当前 Goal，并等待 Worker 确认快照已经进入取消终态。
     *
     * @remarks
     * 中断受理本身不会释放进程绑定。Worker 先核对当前持久快照仍是请求指定的 Run，
     * 再等待当前推进完全结算并返回状态；Supervisor 仍须持久化报告和队列终态，再调用
     * `confirmTerminal`。过期 Run、断连或拒绝会保留绑定。
     *
     * @param goalId - 此 Worker 当前持有的 Goal。
     * @param expectedRunId - 取消 Trigger 所指向且必须仍为当前值的 Run 身份。
     * @param requestId - 稳定中断身份；同一请求重试共享进行中的 IPC 操作。
     * @returns Worker 观察到的最终等待、取消或拒绝结果。
     * @throws Run 已过期、Goal 快照读取、进程断连或 IPC 协议错误时抛出。
     * @example
     * ```ts
     * const progress = await worker.cancel("goal-1", "run-1", "cancel-trigger-1");
     * ```
     */
    cancel(goalId: string, expectedRunId: string, requestId: string): Promise<WorkerProgress> {
        if (!expectedRunId.trim()) return Promise.reject(new Error("Cancellation Run identity is required"));
        if (!requestId.trim()) return Promise.reject(new Error("Cancellation request identity is required"));
        const key = JSON.stringify([goalId, expectedRunId, requestId]);
        const existing = this.cancelRequests.get(key);
        if (existing !== undefined) return existing;
        if (this.closed || this.goalId !== goalId) return Promise.reject(new Error("Worker does not own the cancellation target"));
        if (this.cancelRequests.size > 0) return Promise.reject(new Error("Worker already has a cancellation request"));
        const activeOperation = this.activeParentOperation;
        const operation = (async (): Promise<WorkerProgress> => {
            await activeOperation?.requestSubmitted;
            const goal = await this.options.goals.restore(goalId);
            if (goal === undefined) throw new Error("Cancellation target snapshot is unavailable");
            if (goal.state.run.id !== expectedRunId) throw new Error("Cancellation target Run is stale");
            const response = await this.request({ kind: "cancel", requestId: randomUUID(), interruptId: requestId, goalId, runId: expectedRunId });
            if (response.kind !== "cancel-result") throw new Error("Unexpected Worker cancellation response");
            return response.result;
        })();
        this.cancelRequests.set(key, operation);
        void operation.finally(() => { if (this.cancelRequests.get(key) === operation) this.cancelRequests.delete(key); }).catch(() => undefined);
        return operation;
    }

    /**
     * 向当前绑定 Goal 的运行中 Worker 转发一条 Steer 指令。
     *
     * @remarks
     * 允许与正在进行的 `advance` 并发发送，不占用 `activeParentOperation` 槽位；
     * 若当前存在未派发的父操作会先等待其请求发出。相同 `messageId` 与正文重试由 Runtime 保证幂等。
     *
     * @param goalId - 目标 Goal 稳定标识。
     * @param expectedRunId - 调用方预期仍在运行的目标 Run 标识。
     * @param messageId - 客户端生成的稳定输入身份，用于幂等去重与账本记录。
     * @param content - 非空 Steer 文本内容。
     * @returns Runtime 受理或稳定拒绝结果；Worker 已关闭或不再持有目标 Goal 时直接返回 `RUN_NOT_RUNNING`。
     * @throws 参数为空、通道断开或收到异常响应时拒绝。
     * @example
     * ```ts
     * const result = await worker.steer("goal-1", "run-1", "steer-1", "Focus on failing tests first");
     * ```
     */
    async steer(goalId: string, expectedRunId: string, messageId: string, content: string): Promise<WorkerSteerResult> {
        if (!expectedRunId.trim() || !messageId.trim() || !content.trim()) {
            throw new Error("Steer target Run, message identity, and content are required");
        }
        if (this.closed || this.goalId !== goalId) {
            return { ok: false, error: "RUN_NOT_RUNNING" };
        }
        await this.activeParentOperation?.requestSubmitted;
        if (this.closed || this.goalId !== goalId) {
            return { ok: false, error: "RUN_NOT_RUNNING" };
        }
        const response = await this.request({
            kind: "steer",
            requestId: randomUUID(),
            goalId,
            runId: expectedRunId,
            messageId,
            content,
        });
        if (response.kind !== "steer-result") throw new Error("Unexpected Worker steer response");
        return response.result;
    }

    /**
     * 在当前 Goal 的执行进程提交队列变更，不占用模型推进槽。
     *
     * @param goalId - 已认领的 Goal。
     * @param input - 排队消息或管理命令。
     * @returns 已持久受理或明确拒绝；通道失败时抛出供宿主核验原输入。
     * @example
     * ```ts
     * await worker.submitQueueInput(goalId, { kind: "queue_control", inputId: "i1", action: "clear", queueRevision: 2 });
     * ```
     */
    async submitQueueInput(goalId: string, input: WorkerQueueInput): Promise<WorkerQueueInputOutcome> {
        await this.activeParentOperation?.requestSubmitted;
        if (this.closed || this.goalId !== goalId
            || this.options.triggers.workerClaim(this.options.workerId, this.options.generation) !== goalId) {
            return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
        }
        const response = await this.request({ kind: "queue-input", requestId: randomUUID(), goalId, input });
        if (response.kind !== "queue-input-result" || response.goalId !== goalId) {
            throw new Error("Unexpected Worker queue input response");
        }
        return response.result;
    }

    /**
     * 将 blocked 等待点模型选择交给当前 Goal 的 Worker Runtime 提交。
     *
     * @remarks
     * 不占用 Worker 的推进操作槽，但会等待已有命令完成派发；Runtime 在与恢复相同的
     * Goal mutation gate 内复核 Run 与快照修订，从而按实际提交顺序接受或拒绝。
     *
     * @param goalId - 该 Worker 当前唯一获派的 Goal。
     * @param expectedRunId - 用户当前看到的 Run 身份。
     * @param commitRevision - 用户当前看到的快照修订。
     * @param selection - 宿主解析并确认可用的模型选择。
     * @returns 已提交或稳定拒绝回执；Worker 不再持有目标时返回 `RUN_NOT_RUNNING`。
     * @throws IPC 通道不可用或回执格式异常时抛出。
     * @example
     * ```ts
     * const result = await worker.selectWaitingModel("goal-1", "run-1", 4, selection);
     * ```
     */
    async selectWaitingModel(
        goalId: string,
        expectedRunId: string,
        commitRevision: number,
        selection: GoalModelSelection,
    ): Promise<WorkerModelSelectionOutcome> {
        if (!expectedRunId.trim() || !Number.isSafeInteger(commitRevision) || commitRevision < 0) {
            throw new Error("Model selection requires a Run identity and non-negative revision");
        }
        if (this.closed || this.goalId !== goalId) return { ok: false, error: "RUN_NOT_RUNNING" };
        if (this.options.triggers.workerClaim(this.options.workerId, this.options.generation) !== goalId) {
            return { ok: false, error: "RUN_NOT_RUNNING" };
        }
        await this.activeParentOperation?.requestSubmitted;
        if (this.closed || this.goalId !== goalId) return { ok: false, error: "RUN_NOT_RUNNING" };

        const response = await this.request({
            kind: "model-selection",
            requestId: randomUUID(),
            goalId,
            runId: expectedRunId,
            commitRevision,
            selection,
        });
        if (response.kind !== "model-selection-result" || response.goalId !== goalId) {
            throw new Error("Unexpected Worker model selection response");
        }
        return response.result;
    }

    /**
     * 将已认证并持久化的权限回复 Trigger 交给当前 Worker Runtime。
     *
     * @remarks Supervisor 已按关联请求核对 Goal、Run、Action 与 Snapshot 修订；Worker
     * 再按当前 Goal、Run 和待审批 Action 核验决定。只有 Runtime 结算结果返回后，Supervisor 才能结算权限 Trigger。
     * @param trigger - 已通过 Supervisor 认证并持久化的权限回复 Trigger。
     * @returns Runtime 恢复后的等待、终态或稳定拒绝。
     * @throws Worker 已断开、目标不匹配或 IPC 失败时拒绝，Trigger 保持未路由。
     * @example
     * ```ts
     * const progress = await worker.respondActionPermission(replyTrigger);
     * ```
     */
    async respondActionPermission(trigger: Trigger): Promise<WorkerProgress> {
        const goalId = "goalId" in trigger ? trigger.goalId : undefined;
        if (trigger.type !== "permission" || trigger.payload.action !== "decided"
            || goalId === undefined || this.closed || this.activeParentOperation !== undefined || this.cancelRequests.size > 0 || this.goalId !== goalId) {
            throw new Error("Worker does not own the permission target");
        }
        const operation = this.beginParentOperation("permission-response");
        try {
            const responsePromise = this.request({ kind: "permission-response", requestId: randomUUID(), trigger });
            operation.markRequestSubmitted();
            const result = await responsePromise;
            if (result.kind !== "permission-result") throw new Error("Unexpected Worker permission response");
            return result.result;
        } finally {
            operation.release();
        }
    }

    /**
     * 将已认证并持久化的结构化交互 Trigger 交给当前 Worker Runtime。
     *
     * @remarks Worker 按当前 Goal、Run 和等待核验回应；若 `GoalUserAction` 携带请求或 Action 身份，
     * Worker 会与当前等待核对。只有恢复进度经 Supervisor 持久化后，Trigger 才标记为已路由。
     * @param trigger - 已通过 Supervisor 认证并持久化的 Goal 交互 Trigger。
     * @returns Runtime 恢复后的等待、终态或稳定拒绝。
     * @throws Worker 已断开、目标不匹配或 IPC 失败时拒绝，Trigger 保持未路由。
     * @example
     * ```ts
     * const progress = await worker.respondInteraction(interactionTrigger);
     * ```
     */
    async respondInteraction(trigger: Trigger): Promise<WorkerProgress> {
        const goalId = "goalId" in trigger ? trigger.goalId : undefined;
        if (trigger.type !== "interaction" || trigger.payload.action !== "answered"
            || goalId === undefined || this.closed || this.activeParentOperation !== undefined || this.cancelRequests.size > 0 || this.goalId !== goalId) {
            throw new Error("Worker does not own the interaction target");
        }
        const operation = this.beginParentOperation("interaction-response");
        try {
            const responsePromise = this.request({ kind: "interaction-response", requestId: randomUUID(), trigger });
            operation.markRequestSubmitted();
            const result = await responsePromise;
            if (result.kind !== "interaction-result") throw new Error("Unexpected Worker interaction response");
            return result.result;
        } finally {
            operation.release();
        }
    }

    /**
     * 在 Supervisor 已保存对应终态报告与队列状态后释放本地 Worker 绑定。
     *
     * @param goalId - 已由该 Worker 终止并由 Supervisor 持久结算的 Goal。
     * @throws Goal 仍在推进或身份不匹配时抛出；重复确认已释放的绑定是幂等的。
     * @example
     * ```ts
     * worker.confirmTerminal("goal-1");
     * ```
     */
    confirmTerminal(goalId: string): void {
        if (this.goalId === undefined) return;
        if (this.goalId !== goalId || this.activeParentOperation !== undefined) throw new Error("Worker terminal report is not settled");
        this.goalId = undefined;
    }

    /**
     * 请求 Worker 优雅关闭；仍有等待 Goal 时先拒绝关闭。
     *
     * @throws Worker 正在执行或持有等待中的 Goal、关闭超时或子进程失败时抛出。
     * @example
     * ```ts
     * await worker.close();
     * ```
     */
    async close(): Promise<void> {
        if (this.closed) return;
        if (this.activeParentOperation !== undefined || this.cancelRequests.size > 0 || this.goalId !== undefined) {
            throw new Error("Worker still owns an unsettled Goal");
        }
        this.closed = true;
        this.closeRequested = true;
        const transport: EventEmitter = this.child ?? this.socket!;
        const exitEvent = this.child === undefined ? "close" : "exit";
        let onClosed!: () => void;
        let rejectClose!: (error: Error) => void;
        const closed = new Promise<void>((resolve, reject) => {
            onClosed = resolve;
            rejectClose = reject;
        });
        const onError = (error: Error): void => rejectClose(controlChannelError(error));
        const timeout = setTimeout(() => rejectClose(new Error("Worker close was not confirmed")), 5000);
        transport.once(exitEvent, onClosed);
        transport.once("error", onError);
        try {
            // A broken pipe can fail both the write callback and the transport
            // concurrently. Observe both before either can reject.
            await Promise.all([this.writeCommand({ kind: "close" }), closed]);
        } finally {
            clearTimeout(timeout);
            transport.off(exitEvent, onClosed);
            transport.off("error", onError);
        }
    }

    /** 在异步等待前占用唯一操作槽；释放时解除取消请求等待的派发屏障。 */
    private beginParentOperation(kind: ParentOperationKind): ParentOperationLease {
        if (this.activeParentOperation !== undefined) {
            throw new Error(`Worker already has an active ${this.activeParentOperation.kind} operation`);
        }
        let markRequestSubmitted!: () => void;
        const activeOperation: ActiveParentOperation = {
            kind,
            requestSubmitted: new Promise<void>((resolve) => { markRequestSubmitted = resolve; }),
        };
        this.activeParentOperation = activeOperation;
        let released = false;
        return {
            requestSubmitted: activeOperation.requestSubmitted,
            markRequestSubmitted,
            release: () => {
                if (released) return;
                released = true;
                markRequestSubmitted();
                if (this.activeParentOperation === activeOperation) this.activeParentOperation = undefined;
            },
        };
    }

    private request(command: Extract<WorkerCommand, { readonly requestId: string }>, onCommitted?: () => void): Promise<WorkerMessage> {
        if (this.closed || !this.isConnected()) return Promise.reject(new WorkerExecutionUnavailableError("control-channel", "Worker process is disconnected"));
        return new Promise((resolve, reject) => {
            this.pending.set(command.requestId, { resolve, reject, ...(onCommitted === undefined ? {} : { onCommitted }) });
            void this.writeCommand(command).catch((error: Error) => {
                if (this.pending.delete(command.requestId)) reject(controlChannelError(error));
            });
        });
    }

    private async handleStoreRequest(message: Extract<WorkerMessage, { readonly kind: "store-read" | "store-save" }>): Promise<void> {
        const sendReply = (reply: WorkerCommand): void => { void this.writeCommand(reply).catch(() => undefined); };
        if (message.workerId !== this.options.workerId || message.generation !== this.options.generation
            || message.goalId !== this.goalId
            || this.options.triggers.workerClaim(this.options.workerId, this.options.generation) !== message.goalId) {
            sendReply({ kind: "store-reply", requestId: message.requestId, ok: false });
            return;
        }
        try {
            const snapshot = message.kind === "store-read"
                ? await this.options.goals.restore(message.goalId).then((goal) => goal === undefined ? undefined : goalSnapshotCodec.encode(goal))
                : await this.saveWorkerSnapshot(message.goalId, message.snapshot);
            sendReply({ kind: "store-reply", requestId: message.requestId, ok: true, ...(snapshot === undefined ? {} : { snapshot }) });
        } catch {
            sendReply({ kind: "store-reply", requestId: message.requestId, ok: false });
        }
    }

    private dispatchMetricsCall(
        authenticated: boolean,
        message: Extract<WorkerMessage, { readonly kind: "metrics-call" }>,
    ): void {
        if (!authenticated || message.goalId !== this.goalId) return;
        this.options.onMetricsCall?.({
            phase: message.phase,
            goalId: message.goalId,
            runId: message.runId,
            callId: message.callId,
        });
    }

    private isConnected(): boolean {
        return this.child?.connected ?? (this.socket !== undefined && !this.socket.destroyed);
    }

    private writeCommand(command: WorkerCommand): Promise<void> {
        if (this.child !== undefined) {
            if (!this.child.connected) return Promise.reject(new WorkerExecutionUnavailableError("control-channel", "Worker process is disconnected"));
            return new Promise((resolve, reject) => this.child!.send(command, (error) => error === null ? resolve() : reject(controlChannelError(error))));
        }
        return this.writeSocket(command);
    }

    private writeSocket(message: unknown): Promise<void> {
        if (this.socket === undefined || this.socket.destroyed) return Promise.reject(new WorkerExecutionUnavailableError("control-channel", "Worker control channel is disconnected"));
        return new Promise((resolve, reject) => this.socket!.write(`${JSON.stringify(message)}\n`, (error) => error == null ? resolve() : reject(controlChannelError(error))));
    }

    private async saveWorkerSnapshot(goalId: string, input: unknown): Promise<GoalSnapshotV1> {
        return this.options.owner.runExclusive(JSON.stringify(["worker-save", this.options.workerId, goalId]), async () => {
            if (this.options.triggers.workerClaim(this.options.workerId, this.options.generation) !== goalId) {
                throw new Error("Worker assignment changed");
            }
            const goal = goalSnapshotCodec.decode(input);
            if (goal.id !== goalId) throw new Error("Worker snapshot Goal identity mismatch");
            await this.options.goals.save(goal);
            await this.options.onSnapshotSaved?.(goal);
            return goalSnapshotCodec.encode(goal);
        });
    }
}

function parseWorkerMessage(value: unknown): WorkerMessage | undefined {
    if (!isRecord(value) || typeof value.kind !== "string") return undefined;
    if (value.kind === "ready" && typeof value.workerId === "string" && typeof value.generation === "string" && typeof value.pid === "number"
        && (value.proof === undefined || typeof value.proof === "string")
        && (value.assignedGoalId === undefined || typeof value.assignedGoalId === "string")
        && (value.operationActive === undefined || typeof value.operationActive === "boolean")) return value as unknown as WorkerMessage;
    if (value.kind === "probe-result" && typeof value.requestId === "string" && typeof value.pid === "number" && typeof value.workerId === "string" && typeof value.generation === "string") return value as unknown as WorkerMessage;
    if (value.kind === "create-goal-result" && typeof value.requestId === "string") {
        if (value.ok === true && "snapshot" in value) return value as unknown as WorkerMessage;
        if (value.ok === false && (value.reason === "worker-busy" || value.reason === "creation-failed")) return value as unknown as WorkerMessage;
    }
    if ((value.kind === "store-read" || value.kind === "store-save") && typeof value.requestId === "string" && typeof value.workerId === "string" && typeof value.generation === "string" && typeof value.goalId === "string"
        && (value.kind !== "store-save" || "snapshot" in value)) return value as unknown as WorkerMessage;
    if ((value.kind === "advance-result" || value.kind === "cancel-result" || value.kind === "permission-result" || value.kind === "interaction-result" || value.kind === "resume-result")
        && typeof value.requestId === "string" && typeof value.goalId === "string" && isWorkerProgress(value.result)) return value as unknown as WorkerMessage;
    if (value.kind === "model-selection-result" && typeof value.requestId === "string" && typeof value.goalId === "string"
        && isWorkerModelSelectionOutcome(value.result)) return value as unknown as WorkerMessage;
    if (value.kind === "queue-input-result" && typeof value.requestId === "string" && typeof value.goalId === "string"
        && isWorkerQueueInputOutcome(value.result)) return value as unknown as WorkerMessage;
    if (value.kind === "resume-committed" && typeof value.requestId === "string") {
        return { kind: "resume-committed", requestId: value.requestId };
    }
    if (value.kind === "steer-result" && typeof value.requestId === "string" && typeof value.goalId === "string"
        && isWorkerSteerResult(value.result)) return value as unknown as WorkerMessage;
    if (value.kind === "replay-complete" && typeof value.requestId === "string") return value as unknown as WorkerMessage;
    if (value.kind === "detached" && typeof value.requestId === "string") return value as unknown as WorkerMessage;
    if (value.kind === "live-activity" && isRecord(value.event)
        && typeof value.event.goalId === "string" && "payload" in value.event) {
        return { kind: "live-activity", event: { goalId: value.event.goalId, payload: value.event.payload } };
    }
    if (value.kind === "metrics-call") return parseMetricsCallMessage(value);
    if (value.kind === "closed") return value as unknown as WorkerMessage;
    if (value.kind === "detached") return value as unknown as WorkerMessage;
    return undefined;
}

const DISABLE_EXPERIMENTAL_WARNING = "--disable-warning=ExperimentalWarning";
const TERMINATE_TIMEOUT_MS = 1_000;
const KILL_TIMEOUT_MS = 500;

function isNonEmptyString(value: unknown): value is string {
    return typeof value === "string" && value.trim().length > 0;
}

const STEER_ERROR_CODES = new Set([
    "RUN_NOT_FOUND",
    "RUN_NOT_RUNNING",
    "STEER_CONFLICT",
    "QUEUE_REVISION_MISMATCH",
    "QUEUED_MESSAGE_NOT_FOUND",
    "RUN_CONTROL_UNAVAILABLE",
]);

function isWorkerSteerResult(value: unknown): value is WorkerSteerResult {
    if (!isRecord(value) || typeof value.ok !== "boolean") return false;
    if (!value.ok) return typeof value.error === "string" && STEER_ERROR_CODES.has(value.error);
    return [value.goalId, value.runId, value.messageId].every((field) => typeof field === "string")
        && typeof value.existing === "boolean";
}

const MODEL_SELECTION_ERROR_CODES = new Set<GoalModelSelectionErrorCode>([
    "GOAL_NOT_FOUND",
    "RUN_MISMATCH",
    "STALE_REVISION",
    "GOAL_NOT_WAITING",
    "SAVE_FAILED",
]);

function isWorkerModelSelectionOutcome(value: unknown): value is WorkerModelSelectionOutcome {
    if (!isRecord(value) || typeof value.ok !== "boolean") return false;
    if (value.ok) return true;
    return typeof value.error === "string"
        && (MODEL_SELECTION_ERROR_CODES.has(value.error as GoalModelSelectionErrorCode)
            || value.error === "RUN_NOT_RUNNING"
            || value.error === "RUN_CONTROL_UNAVAILABLE");
}

function parseMetricsCallMessage(
    value: Record<string, unknown>,
): Extract<WorkerMessage, { readonly kind: "metrics-call" }> | undefined {
    if (value.phase !== "started" && value.phase !== "finished") return undefined;
    if (!isNonEmptyString(value.goalId) || !isNonEmptyString(value.runId) || !isNonEmptyString(value.callId)) {
        return undefined;
    }
    return {
        kind: "metrics-call",
        phase: value.phase,
        goalId: value.goalId,
        runId: value.runId,
        callId: value.callId,
    };
}

function controlChannelError(error: unknown, kind: WorkerExecutionFailureKind = "control-channel"): WorkerExecutionUnavailableError {
    if (error instanceof WorkerExecutionUnavailableError) return error;
    const message = error instanceof Error && error.message.trim().length > 0 ? error.message : "Worker control channel failed";
    return new WorkerExecutionUnavailableError(kind, message);
}

function isMissingProcess(error: unknown): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === "ESRCH";
}

function attachProof(secret: string, nonce: string, role: "supervisor" | "worker"): string {
    return createHmac("sha256", secret).update(`${role}:${nonce}`).digest("hex");
}

function hasValidProof(actual: string, expected: string): boolean {
    if (!/^[a-f0-9]{64}$/.test(actual)) return false;
    return timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

function progressKey(goalId: string, result: WorkerProgress): string {
    return JSON.stringify([goalId, result]);
}

function isWorkerProgress(value: unknown): value is WorkerProgress {
    if (!isRecord(value) || typeof value.kind !== "string") return false;
    if (value.kind === "waiting") return ["ask_user", "action_approval", "action_recovery", "blocked"].includes(String(value.waitingFor));
    if (value.kind === "terminal") return ["completed", "failed", "cancelled"].includes(String(value.status));
    return value.kind === "rejected" && typeof value.code === "string" && typeof value.message === "string";
}
