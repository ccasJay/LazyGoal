import { recordSuperGoalRecoveryCancellation } from "./supergoal-collaboration";
import { WorkerExecutionUnavailableError } from "./worker-execution-error";
import { createHash, randomUUID } from "node:crypto";
import { canonicalJson } from "../../../../packages/contracts/src/index";
import type { ProjectPermissionProfile } from "../../../../packages/permission/src/index";
import type { Goal, GoalModelSelection, GoalTriggerContext } from "../../../../packages/runtime/src/domain";
import { isRunEnded, resolveWaitingFor } from "../../../../packages/runtime/src/domain";
import { isArchitectureProposalActive } from "../../../../packages/runtime/src/tool";
import type { ContinuationQueueBinding } from "../../../../packages/runtime/src/goal-coordinator";
import { computeSessionInputDigest, findSessionInputRecord, goalMessageSourceKey, type SessionInputAdmission } from "../../../../packages/runtime/src/index";
import type { Trigger } from "../../../../packages/runtime/src/trigger";
import { projectInteractionView } from "../../../../packages/runtime/src/interaction-view";
import { JsonFileGoalStore } from "../../../../packages/storage/src/goal-store";
import { TriggerStore } from "../../../../packages/storage/src/trigger-store";
import { SupervisorOwnership } from "../../../../packages/storage/src/supervisor-ownership";
import { canAutoResumeSupervisor } from "./supervisor-recovery";
import { receiveAuthorizedTrigger, validateAuthorizedTrigger, type TriggerIngressPrincipal } from "../../../../packages/storage/src/trigger-ingress";
import {
    decodeTriggerActionPermissionReply,
    decodeTriggerActionPermissionRequest,
} from "../../../../packages/storage/src/trigger-permission-codec";
import type { TriggerActionPermissionFailureReason, TriggerCancellationRejection, TriggerGoalQueueRecord, TriggerWorkerRecoveryRecord } from "../../../../packages/storage/src/trigger-store";
import type { TriggerActionPermissionReply, TriggerActionPermissionRequest } from "../../../../packages/storage/src/trigger-permission";
import { decodeWorkerInteractionPayload } from "./worker-interaction";
import { decideWorkerActionPermission } from "./worker-permission";
import { SupervisorWorkerProcess, type WorkerGoalCreationRequest, type WorkerLiveActivity, type WorkerModelSelectionOutcome, type WorkerProcessExit, type WorkerProgress, type WorkerSteerResult } from "./worker-process";
import type { WorkerQueueInput, WorkerQueueInputOutcome } from "./worker-queue-input";
import {
    createWorkerProcessRegistration,
    listWorkerProcessRegistrations,
    removeWorkerProcessRegistration,
    removeWorkerRegistration,
    type WorkerOfflineProgress,
    type WorkerProcessRegistration,
} from "./worker-process-registry";

/**
 * 一条 Worker Action 权限请求及其持久处理状态。
 *
 * @remarks
 * `pending` 反映权限请求 Trigger 尚未与已应用回复一并标记路由；失败原因只对仍需人工处理的请求存在。此视图不
 * 暴露可执行授权，决定必须经 `handleActionPermissionReply` 核验并由原 Worker Runtime 应用。
 *
 * @example
 * ```ts
 * const status: WorkerActionPermissionStatus = { requestId: "request-1", request, pending: true };
 * ```
 */
export interface WorkerActionPermissionStatus {
    readonly requestId: string;
    readonly request: TriggerActionPermissionRequest;
    readonly pending: boolean;
    readonly failure?: TriggerActionPermissionFailureReason;
}

/**
 * Supervisor 接收一条 Trigger 权限回复后的结果。
 *
 * @remarks 已持久路由的回复返回 `settled`；新回复在 Worker 应用并保存后返回 `handled`。
 *
 * @example
 * ```ts
 * const result: WorkerPermissionReplyResult = { kind: "handled", progress: { kind: "waiting", waitingFor: "blocked" } };
 * ```
 */
export type WorkerPermissionReplyResult =
    | { readonly kind: "handled"; readonly progress: WorkerProgress }
    | { readonly kind: "settled"; readonly progress: WorkerProgress };

/**
 * Supervisor 接收一条 Goal 结构化交互 Trigger 后的结果。
 *
 * @remarks 新回应在 Worker Runtime 应用并保存后返回 `handled`；Trigger 路由状态与 Goal 队列状态分别持久化。
 * @example
 * ```ts
 * const result: WorkerInteractionResult = { kind: "handled", progress: { kind: "waiting", waitingFor: "blocked" } };
 * ```
 */
export type WorkerInteractionResult = { readonly kind: "handled"; readonly progress: WorkerProgress };

/**
 * 显式恢复已确认退出 Worker 所持 Goal 的处理结果。
 *
 * @example
 * ```ts
 * const result: WorkerRecoveryResult = { kind: "resumed", goalId: "goal-1" };
 * ```
 */
export type WorkerRecoveryResult = { readonly kind: "resumed"; readonly goalId: string };

/**
 * Supervisor 接收一条续接指令后的结果。
 *
 * @remarks `accepted` 表示本次提交了新 Run，`settled` 表示同一输入已应用或按已提交快照补做，
 * `rejected` 表示目标终态不再接受此输入且不会创建 Run。
 *
 * @example
 * ```ts
 * const result: WorkerContinuationResult = { kind: "accepted", goalId: "goal-1", runId: "run-2" };
 * ```
 */
export type WorkerContinuationResult =
    | { readonly kind: "accepted"; readonly goalId: string; readonly runId: string }
    | { readonly kind: "settled"; readonly goalId: string; readonly runId: string }
    | { readonly kind: "rejected"; readonly goalId: string; readonly code: string; readonly message: string };

/**
 * Supervisor 对取消意图的持久受理结果；是否停止由另一个 Run 快照给出。
 *
 * @example const admission: WorkerCancellationAdmission = { ok: true, existing: false };
 */
export type WorkerCancellationAdmission =
    | { readonly ok: true; readonly existing: boolean }
    | { readonly ok: false; readonly error: "GOAL_NOT_FOUND" | "INPUT_CONFLICT" | TriggerCancellationRejection };

interface WorkerSlot {
    readonly workerId: string;
    readonly generation: string;
    readonly process: SupervisorWorkerProcess;
    readonly projectRoot: string;
    readonly executionRoot: string;
}

type WorkerLifecycleEvent =
    | { readonly type: "worker_started" | "worker_reconnected"; readonly pid: number }
    | { readonly type: "worker_exited"; readonly pid: number; readonly code: number | null;
        readonly signal: NodeJS.Signals | null; readonly normal: boolean; readonly confirmed: boolean }
    | { readonly type: "worker_unreachable" };

/** 最终答复推送正文上限；与 Activity 消息投影共享同一上限。 */
const MAX_COMMITTED_ANSWER_LENGTH = 64_000;
const BLOCKED_RESUME_HANDOFF_TIMEOUT_MS = 2_000;

type WorkerResponseTrigger = Extract<Trigger, { readonly type: "response" }>;
type WorkerRunResponsePayload = Exclude<WorkerResponseTrigger["payload"], { readonly action: "goal_created" }>;

/**
 * Supervisor 成功保存后要推送的最终答复。
 *
 * @remarks
 * 这是 Supervisor 内部形状；web wire 投影由 Goal 范围订阅端口负责构造，
 * 运行时组件不依赖 web DTO。
 *
 * @example
 * ```ts
 * const push = committedAnswerPush(goal);
 * ```
 */
export interface CommittedAnswerPush {
    /** 推送判别值。 */
    readonly kind: "committed_answer";
    /** 答复所属 Run。 */
    readonly runId: string;
    /** 已保存消息的身份、位置、修订与有界正文。 */
    readonly message: {
        readonly messageId: string;
        readonly role: "assistant";
        readonly runId: string;
        readonly position: { readonly afterSequence: number; readonly order: number };
        readonly purpose: "answer";
        /** 同源正文事件的 Runtime 身份；只有流式正文消息才存在。 */
        readonly sourceKey?: string;
        readonly commitRevision: number;
        readonly content: string;
        readonly contentLength: number;
        readonly truncated: boolean;
    };
}

/**
 * 把一个已保存快照的最终答复投影为推送载荷。
 *
 * @remarks
 * 只读取当前 Run 最后一条已提交的完成答复；正文超出推送上限时截断，
 * 完整长度仍在 `contentLength` 中报告。没有此类消息时返回 `undefined`。
 *
 * @param goal - Supervisor 已保存的快照。
 * @returns 可直接推送的正式答复载荷，或在没有最终答复时返回 `undefined`。
 * @example
 * ```ts
 * const push = committedAnswerPush(goal);
 * ```
 */
export function committedAnswerPush(goal: Goal): CommittedAnswerPush | undefined {
    const answer = [...goal.state.messages].reverse().find((message) => message.role === "assistant"
        && message.runId === goal.state.run.id
        && message.purpose === "answer"
        && (message.source.kind === "completion_candidate" || message.source.kind === "model_text"
            || message.source.kind === "stage_output"));
    if (answer === undefined || answer.role !== "assistant") return undefined;
    const truncated = answer.content.length > MAX_COMMITTED_ANSWER_LENGTH;
    return {
        kind: "committed_answer",
        runId: answer.runId,
        message: {
            messageId: answer.messageId,
            role: "assistant",
            runId: answer.runId,
            position: answer.position,
            purpose: "answer",
            ...(answer.source.kind === "model_text" || answer.source.kind === "stage_output"
                ? { sourceKey: goalMessageSourceKey(answer.source) }
                : {}),
            commitRevision: goal.state.commitRevision ?? 0,
            content: truncated ? answer.content.slice(0, MAX_COMMITTED_ANSWER_LENGTH) : answer.content,
            contentLength: answer.content.length,
            truncated,
        },
    };
}

/**
 * 将持久待派发队列按序绑定到可复用的独立 Worker。
 *
 * @remarks
 * 派发严格按 SQLite 队列顺序认领；没有空闲且工作区匹配的 Worker 时启动新进程。
 * 不限制不同 Goal 的并发。等待态继续占用 Worker；只有持久记录终态后才释放。
 * Run 进入 `running` 时在其 Snapshot 经 Supervisor 保存后发布进度响应；`waiting` 与终态响应在核对已保存 Snapshot 后发布。
 * 所有 Run 响应以 `replyTo` 指向对应 Goal 的来源 work Trigger；完成答复取自持久化的最终助手答复，失败与取消只暴露 `runId`。
 * 已观察到的子进程退出会写入生命周期 Trigger 并留下待恢复记录，不自动重派。
 * Supervisor 重启时只重新接管能通过本机挑战握手的 Worker；显式恢复 Trigger 才能
 * 释放已确证退出进程的 Goal 绑定，运行中的不确定副作用需要单独确认。
 *
 * @example
 * ```ts
 * const scheduler = new WorkerScheduler({ owner, triggers, goals, cwd, dataDirectory, readPermissionProfile });
 * await scheduler.pump();
 * ```
 */
export class WorkerScheduler {
    private readonly workers = new Map<string, WorkerSlot>();
    private readonly superGoalTerminalParents = new Set<string>();
    private scanSuperGoals = true;
    private readonly liveActivityListeners = new Map<string, Set<(event: WorkerLiveActivity) => void>>();
    /** 每个 Goal 最近推送过的最终答复身份；只用于重复保存时的去重。 */
    private readonly notifiedAnswers = new Map<string, string>();
    private readonly progressTasks = new Set<Promise<void>>();
    private readonly advancingGoals = new Map<string, {
        readonly slot: WorkerSlot;
        readonly settled: Promise<WorkerProgress>;
    }>();
    private readonly cancellationTasks = new Map<string, Promise<WorkerProgress>>();
    /** 本次启动被隔离的 Goal；其快照不可读，不参与自动派发。 */
    private readonly isolatedGoals = new Set<string>();
    private activePump: Promise<void> | undefined;
    private pumpRequested = false;
    private detached = false;

    /**
     * @param options - 同一 workspace 的 Supervisor 所有权、持久队列和文件存储。
     */
    constructor(private readonly options: {
        readonly owner: SupervisorOwnership;
        readonly triggers: TriggerStore;
        /** 处理已提交的父子委派与结果，不等待 Worker 完成。 */
        readonly processSuperGoalCollaborations?: (candidates?: readonly string[]) => Promise<void>;
        readonly goals: JsonFileGoalStore;
        readonly cwd: string;
        readonly dataDirectory: string;
        readonly env?: NodeJS.ProcessEnv;
        /**
         * 本项目已挂载的其他目录绝对路径。
         *
         * @remarks
         * 只随新 Worker 注册传给它的工具与沙箱，扩大合法路径集合；运行中 Worker 保留它启动时
         * 拿到的根集合，权限与审批裁决不变。
         */
        readonly additionalRoots?: readonly string[] | undefined;
        /** Worker 快照保存后通知宿主刷新只读指标。回调失败不影响快照提交。 */
        readonly notifyGoalSaved?: (goalId: string) => void;
        /** Worker 发起或结束模型调用时通知宿主跟踪活跃调用并唤醒只读指标刷新。 */
        readonly notifyModelCallMetric?: (event: {
            readonly phase: "started" | "finished";
            readonly goalId: string;
            readonly runId: string;
            readonly callId: string;
        }) => void;
        /** Worker 退出或 Goal 终态结算时清理残留的外部活跃调用标记。 */
        readonly clearModelCallMetrics?: (goalId: string) => void;
        /**
         * 读取当前工作区权限档位。
         *
         * @remarks
         * 每次 Action 权限等待都重新读取；读取失败时对应 Action 被拒绝，而不是退回默认档位。
         */
        readonly readPermissionProfile: () => Promise<ProjectPermissionProfile>;
        /** 按 Tool ID 读取当前注册的重放策略；省略时不自动恢复 supervisor Goal。 */
        readonly readToolReplayPolicy?: (toolId: string) => "safe" | "manual" | undefined;
        /** 项目所有者的桌面队列受理端口，只用于执行进程已释放的 Goal。 */
        readonly desktopQueueAdmission?: SessionInputAdmission;
        /**
         * 结算执行所有者已确认退出、处于无交互 blocked 等待的 Run。
         *
         * @remarks
         * 仅桌面项目提供。成功结算后调度器终止原队列绑定并移除恢复记录；省略时保持
         * 既有显式恢复流程。
         */
        readonly settleExitedBlockedRun?: (input: {
            readonly goalId: string;
            readonly runId: string;
        }) => Promise<"settled" | "skipped">;
        /** 仅结算已验证退出且身份匹配的已受理 Stop，不重新派发。 */
        readonly settleExitedInterruptedRun?: (input: {
            readonly goalId: string;
            readonly runId: string;
            readonly requestId: string;
        }) => Promise<boolean>;
        /**
         * 在同一 Goal 内只提交下一 Run 的续接命令；Scheduler 负责排查与重新派发。
         */
        readonly verifyArchitectureApproval?: (goalId: string, attachment: NonNullable<ContinuationTrigger["payload"]["textAttachments"]>[number]) => Promise<boolean>;
        readonly commitContinuation: (request: {
            readonly goalId: string;
            readonly runId: string;
            readonly inputId: string;
            readonly content: string;
            readonly textAttachments?: ContinuationTrigger["payload"]["textAttachments"];
            readonly reasoningEffort?: ContinuationTrigger["payload"]["reasoningEffort"];
            readonly skillSelection?: ContinuationTrigger["payload"]["skillSelection"];
            readonly purpose?: ContinuationTrigger["payload"]["purpose"];
            /** 将已受理的队首原子应用到后继 Run。 */
            readonly queueBinding?: ContinuationQueueBinding;
        }) => Promise<
            | { readonly ok: true; readonly goalId: string; readonly runId: string }
            | { readonly ok: false; readonly code: string; readonly message: string }
        >;
        /**
         * 只提交失败 Run 的模型阶段重试，不派发执行。
         *
         * @remarks 由 Scheduler 在确认该 Goal 已结算且没有活跃 Worker 后调用；提交成功后
         * 由 Scheduler 重新入队并派发新的 Worker。重复身份返回既有收据。
         */
        readonly retryFailedModelStage: (request: {
            readonly goalId: string;
            readonly runId: string;
            readonly inputId: string;
            readonly commitRevision: number;
        }) => Promise<
            | { readonly ok: true; readonly existing: boolean }
            | { readonly ok: false; readonly code: string; readonly message: string }
        >;
    }) {}

    /**
     * 在独立 Worker Runtime 中构造尚未持久化的 Goal 候选。
     *
     * @remarks Worker 从自身 Profile、协议与默认配置构造 Goal；Supervisor 仍负责补齐来源授权、保存 Snapshot、写入队列并发布创建响应。
     * @param request - Goal 身份、原始意图与首个 Run 配置。
     * @param workspace - 已由 Supervisor 决定并准备的项目与执行工作区。
     * @returns Worker 构造的 Goal 候选；本方法不保存 Goal 或改变 Trigger 队列。
     * @throws WorkerExecutionUnavailableError 注册、启动、握手或控制通道不可用时抛出。
     * @throws WorkerGoalCreationRejectedError Worker 明确拒绝构造时抛出。
     * @example
     * ```ts
     * const goal = await scheduler.createGoal({ goalId: "goal-1", intent: "检查测试" }, workspace);
     * ```
     */
    async createGoal(
        request: WorkerGoalCreationRequest,
        workspace: GoalTriggerContext["authorization"]["workspace"],
        additionalRoots = this.options.additionalRoots ?? [],
    ): Promise<Goal> {
        if (!workspace.projectRoot.trim() || !workspace.executionRoot.trim()) throw new Error("Worker Goal creation requires an authorized workspace");
        const workerId = `worker-creation-${randomUUID()}`;
        const generation = randomUUID();
        const registration = await createWorkerProcessRegistration(
            this.options.dataDirectory,
            workerId,
            generation,
            workspace,
            additionalRoots,
        );
        let process: SupervisorWorkerProcess | undefined;
        try {
            process = await SupervisorWorkerProcess.start(this.workerOptions(registration));
            return await process.createGoal(request);
        } finally {
            if (process !== undefined) await process.close().catch(() => undefined);
            await removeWorkerProcessRegistration(this.options.dataDirectory, workerId);
        }
    }

    /**
     * 隔离一个本次启动不参与自动派发的 Goal。
     *
     * @remarks
     * 只影响本项目进程内的自动派发，不修改队列记录、快照或恢复记录。调用方应在
     * 首次 `pump()` 前登记不可读的已结算 Goal。
     *
     * @param goalId - 快照不可读的 Goal。
     * @example
     * ```ts
     * scheduler.isolateGoal("goal-1");
     * ```
     */
    isolateGoal(goalId: string): void {
        this.isolatedGoals.add(goalId);
    }

    /**
     * 派发当前所有可处理的队列项，不等待 Worker 完成。
     *
     * @remarks 先恢复存活 Worker，再按持久化记录路由交互、权限决定和 checkpoint resume；
     * 取消独立派发而不等待 Worker。未能确认交接的取消可按原身份重新派发，不阻塞其他 Goal。
     * @returns 所有当前可派发 Goal 均已认领；执行继续在各 Worker 进程内进行。
     * @throws 队首快照损坏、缺少授权 workspace 或 Worker 启动失败时拒绝。
     * @example
     * ```ts
     * await scheduler.pump();
     * ```
     */
    pump(): Promise<void> {
        if (this.detached) return Promise.resolve();
        this.pumpRequested = true;
        if (this.activePump !== undefined) return this.activePump;
        const cycle = (async () => {
            do {
                this.pumpRequested = false;
                if (this.detached) return;
                await this.recoverWorkers();
                if (this.detached) return;
                await this.settleExitedRecoveries();
                if (this.detached) return;
                await this.resumeUnroutedControlTriggers();
                if (this.detached) return;
                const candidates = this.scanSuperGoals ? undefined : [...this.superGoalTerminalParents];
                this.scanSuperGoals = false;
                this.superGoalTerminalParents.clear();
                try {
                    await this.options.processSuperGoalCollaborations?.(candidates);
                } catch (error) {
                    // 连接故障后保留原协作 Trigger，不能让一个子 Worker 阻塞其他已受理 Goal。
                    if (!(error instanceof WorkerExecutionUnavailableError)) throw error;
                }
                if (this.detached) return;
                if (this.options.desktopQueueAdmission !== undefined) await this.promoteDesktopQueues();
                if (this.detached) return;
                await this.dispatchQueuedGoals();
                if (this.detached) return;
                await this.resumeUnroutedControlTriggers();
            } while (this.pumpRequested && !this.detached);
        })();
        this.activePump = cycle.finally(() => { this.activePump = undefined; });
        void cycle.catch(() => undefined);
        return this.activePump;
    }

    /**
     * 返回各 Worker 当前绑定的 Goal；只读读取进程池状态。
     *
     * @returns 按 Worker ID 排序的逻辑身份与绑定。
     * @example
     * ```ts
     * const assignments = scheduler.assignments();
     * ```
     */
    assignments(): readonly { readonly workerId: string; readonly goalId?: string }[] {
        return [...this.workers.values()].sort((left, right) => left.workerId.localeCompare(right.workerId)).map((slot) => ({
            workerId: slot.workerId,
            ...(slot.process.assignedGoalId === undefined ? {} : { goalId: slot.process.assignedGoalId }),
        }));
    }

    /**
     * 返回当前 Worker OS 进程 ID，用于核验进程存活与并行隔离。
     *
     * @returns 按 Worker ID 排序的子进程身份。
     * @throws Worker 无响应或身份与握手记录不符时抛出。
     * @example
     * ```ts
     * const processes = await scheduler.processIds();
     * ```
     */
    async processIds(): Promise<readonly { readonly workerId: string; readonly pid: number }[]> {
        return Promise.all([...this.workers.values()].sort((left, right) => left.workerId.localeCompare(right.workerId))
            .map(async (slot) => ({ workerId: slot.workerId, pid: await slot.process.probe() })));
    }

    /**
     * 要求当前持有 Goal 的 Worker 再推进一次。
     *
     * @remarks
     * Run 进入 `running` 时会在 Snapshot 持久化后发布进度响应；Worker 返回等待或终态进度后，
     * 本方法会核对 Snapshot 并发布对应响应，再返回进度。
     * @param goalId - 该 Worker 已持久认领的 Goal。
     * @returns Runtime 报告的等待、终态或拒绝原因。
     * @throws Goal 未绑定到存活 Worker、代次不符或 IPC 故障时抛出。
     * @example
     * ```ts
     * const progress = await scheduler.advanceGoal("goal-1");
     * ```
     */
    async advanceGoal(goalId: string): Promise<WorkerProgress> {
        const slot = [...this.workers.values()].find((candidate) => candidate.process.assignedGoalId === goalId);
        if (slot === undefined) throw new Error("Goal has no active Worker");
        return this.advanceAndSettle(slot, goalId);
    }

    /**
     * 按稳定身份受理当前 Run 的取消；不等待调度或 Worker。
     *
     * @remarks 相同的授权来源、Goal、Run 和输入身份返回既有收据。已结束或其他 Run
     * 不受理新输入。写入之后，按当前 Worker 代次独立派发；断连或未知结果保留未路由记录。
     * @param trigger - Goal 范围的取消 Trigger。
     * @param principal - 宿主认证的来源与 Goal 授权。
     * @returns 已持久受理、既有请求或明确拒绝。
     * @throws 授权无效、快照或存储不可读时抛出；不得把存储故障当作明确拒绝。
     * @example await scheduler.admitCancellation(trigger, authenticatedExternalActor);
     */
    async admitCancellation(trigger: Trigger, principal: TriggerIngressPrincipal): Promise<WorkerCancellationAdmission> {
        const result = await this.persistCancellation(trigger, principal, false);
        if (!result.ok || this.detached) return result;
        this.scheduleCancellation(trigger);
        if ("goalId" in trigger && this.cancellationWorker(this.options.triggers.queueRecord(trigger.goalId)) === undefined) {
            void this.pump().catch(() => undefined);
        }
        return result;
    }

    /**
     * 受理已认证取消并等待 Runtime 结算；浏览器控制端点使用不等待的 `admitCancellation`。
     *
     * @param trigger - Goal 范围的取消 Trigger。
     * @param principal - 宿主认证的来源与 Goal 授权。
     * @returns Worker 已验证进度或当前 Run 终态。
     * @throws 准入失败、Worker 断连或存储故障时抛出；未知结果不结束绑定。
     * @example await scheduler.handleCancelTrigger(trigger, authenticatedExternalActor);
     */
    async handleCancelTrigger(trigger: Trigger, principal: TriggerIngressPrincipal): Promise<WorkerProgress> {
        const admission = await this.persistCancellation(trigger, principal, true);
        if (!admission.ok) {
            if (admission.error === "GOAL_NOT_FOUND" || admission.error === "RUN_NOT_FOUND") {
                throw new Error("Cancellation Trigger targets a stale or missing Run");
            }
            throw new Error(admission.error);
        }
        if (!("goalId" in trigger)) throw new Error("Cancellation requires a Goal");
        const queue = this.options.triggers.queueRecord(trigger.goalId);
        if (queue?.status !== "terminal" && this.cancellationWorker(queue) === undefined) await this.pump();
        return this.dispatchCancellation(trigger);
    }

    private async persistCancellation(
        trigger: Trigger, principal: TriggerIngressPrincipal, allowEnded: boolean,
    ): Promise<WorkerCancellationAdmission> {
        if (trigger.type !== "instruction" || trigger.payload.action !== "cancel"
            || trigger.target !== "worker" || !("goalId" in trigger)) {
            throw new Error("Cancellation requires a Goal-bound cancel Trigger");
        }
        if (this.detached) throw new Error("Cancellation admission is shutting down");
        const { goalId, id } = trigger;
        const runId = trigger.payload.runId;
        const authorized = validateAuthorizedTrigger(trigger, principal);
        const existingResult = (previous: Trigger): WorkerCancellationAdmission =>
            canonicalJson(previous) === canonicalJson({ ...authorized, sentAt: previous.sentAt })
                ? { ok: true, existing: true }
                : { ok: false, error: "INPUT_CONFLICT" };

        const stored = this.options.triggers.read(id);
        if (stored !== undefined) return existingResult(stored);
        const goal = await this.options.goals.restore(goalId);
        if (this.detached) throw new Error("Cancellation admission is shutting down");
        // 从同进程最后一次查询到 SQLite 提交不跨 await；并发窗口不能占用同一个 Run 两次。
        const concurrent = this.options.triggers.read(id);
        if (concurrent !== undefined) return existingResult(concurrent);
        if (goal === undefined) return { ok: false, error: "GOAL_NOT_FOUND" };
        const run = goal.state.run;
        if (run.id !== runId) return { ok: false, error: "RUN_NOT_FOUND" };
        const ended = isRunEnded(run.status);
        if ((ended && !allowEnded) || (!ended && run.status !== "running" && run.status !== "waiting")
            || this.options.triggers.queueRecord(goalId) === undefined) {
            return { ok: false, error: "RUN_NOT_RUNNING" };
        }
        if (findSessionInputRecord(goal, id) !== undefined) return { ok: false, error: "INPUT_CONFLICT" };
        if (!ended && (run.interruption !== undefined || this.options.triggers.pendingCancellation(goalId, runId) !== undefined)) {
            return { ok: false, error: "INTERRUPT_CONFLICT" };
        }
        this.options.triggers.receive(authorized);
        return { ok: true, existing: false };
    }

    private scheduleCancellation(trigger: Trigger): void {
        if (this.detached || !("goalId" in trigger) || this.options.triggers.routeStatus(trigger.id) !== "unrouted") return;
        const queue = this.options.triggers.queueRecord(trigger.goalId);
        if (queue === undefined || queue.status === "terminal" || this.cancellationWorker(queue) !== undefined) {
            void this.dispatchCancellation(trigger).catch(() => undefined);
        }
    }

    private dispatchCancellation(trigger: Trigger): Promise<WorkerProgress> {
        const active = this.cancellationTasks.get(trigger.id);
        if (active !== undefined) return active;
        const task = this.routeCancelTrigger(trigger).finally(() => this.cancellationTasks.delete(trigger.id));
        this.cancellationTasks.set(trigger.id, task);
        return task;
    }

    private cancellationWorker(queue: TriggerGoalQueueRecord | undefined): WorkerSlot | undefined {
        if (queue?.workerId === undefined || queue.generation === undefined) return undefined;
        const slot = this.workers.get(queue.workerId);
        return slot?.generation === queue.generation && slot.process.assignedGoalId === queue.goalId ? slot : undefined;
    }

    /**
     * 向当前正在执行指定 Goal Run 的 Worker 转发一条 Steer 指令。
     *
     * @remarks
     * 仅在 Goal 队列存在已确认且仍在活跃绑定中的同代 Worker 时派发；不阻塞正在进行的 `advance`，
     * 也不会在缺少活跃 Worker 时自动启动或重派进程。
     *
     * @param goalId - 目标 Goal 稳定标识。
     * @param runId - 调用方预期仍在运行的 Run 标识。
     * @param messageId - 客户端稳定输入身份，用于幂等去重与账本记录。
     * @param content - 非空 Steer 文本正文。
     * @returns Runtime 的受理结果或稳定拒绝错误码。
     * @example
     * ```ts
     * const outcome = await scheduler.steerGoalRun("goal-1", "run-1", "steer-1", "Prioritize unit tests");
     * ```
     */
    async steerGoalRun(goalId: string, runId: string, messageId: string, content: string): Promise<WorkerSteerResult> {
        const queue = this.options.triggers.queueRecord(goalId);
        const slot = this.cancellationWorker(queue);
        if (slot === undefined) return { ok: false, error: "RUN_NOT_RUNNING" };
        try {
            return await slot.process.steer(goalId, runId, messageId, content);
        } catch {
            return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
        }
    }

    /**
     * 按 Goal 的执行归属提交队列变更。
     *
     * @remarks 活跃进程写入受理账本，释放后的终态由宿主写入。相同身份可查询或重试；
     * 显式继续解除终态暂停后，请求后台调度下一条消息。
     * @param goalId - 项目内的目标 Goal。
     * @param input - 含原输入身份的排队消息或管理命令。
     * @returns 最小持久受理结果。
     * @example
     * ```ts
     * await scheduler.submitDesktopQueueInput(goalId, { kind: "queue_control", action: "continue", inputId: "i1", queueRevision: 2 });
     * ```
     */
    async submitDesktopQueueInput(goalId: string, input: WorkerQueueInput): Promise<WorkerQueueInputOutcome> {
        const admission = this.options.desktopQueueAdmission;
        if (admission === undefined || this.detached) return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
        const outcome = await this.options.owner.runExclusive(["desktop-queue", goalId].join(":"), async (): Promise<WorkerQueueInputOutcome> => {
            const goal = await this.options.goals.restore(goalId);
            if (goal === undefined) return { ok: false, error: "GOAL_NOT_FOUND" };
            const existing = findSessionInputRecord(goal, input.inputId);
            if (existing !== undefined) {
                return existing.kind === input.kind && existing.digest === computeSessionInputDigest(input)
                    ? { ok: true, existing: true } : { ok: false, error: "INPUT_CONFLICT" };
            }
            if (isArchitectureProposalActive(goal.state.run)) {
                return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
            }
            const record = this.options.triggers.queueRecord(goalId);
            const slot = this.cancellationWorker(record);
            if (slot !== undefined) return slot.process.submitQueueInput(goalId, input);
            if (record?.status !== "terminal" || !isRunEnded(goal.state.run.status)
                || this.options.triggers.workerRecovery(goalId)?.status === "pending") {
                return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
            }
            const result = await admission.admit(goalId, input);
            return result.ok ? { ok: true, existing: result.existing } : { ok: false, error: result.code };
        });
        if (outcome.ok && input.kind === "queue_control" && input.action === "continue") {
            void this.pump().catch(() => undefined);
        }
        return outcome;
    }

    /**
     * 将 blocked 等待点模型选择交给当前活跃 Worker，在其 Runtime 提交边界复核身份与修订。
     *
     * @param goalId - 模型选择所属 Goal。
     * @param runId - 客户端读取到的当前 Run。
     * @param commitRevision - 客户端读取到的当前快照修订。
     * @param selection - 项目端已从保存连接目录解析的模型选择。
     * @returns Worker 已提交或稳定拒绝的最小结果；没有当前执行所有者时拒绝。
     * @example
     * ```ts
     * const result = await scheduler.selectWaitingGoalModelSelection("goal-1", "run-1", 4, selection);
     * ```
     */
    async selectWaitingGoalModelSelection(
        goalId: string,
        runId: string,
        commitRevision: number,
        selection: GoalModelSelection,
    ): Promise<WorkerModelSelectionOutcome> {
        const queue = this.options.triggers.queueRecord(goalId);
        if (queue?.status === "terminal") return { ok: false, error: "RUN_NOT_RUNNING" };
        const slot = this.cancellationWorker(queue);
        if (slot === undefined) return { ok: false, error: "RUN_NOT_RUNNING" };
        try {
            return await slot.process.selectWaitingModel(goalId, runId, commitRevision, selection);
        } catch {
            return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
        }
    }

    /**
     * 用显式用户文本解除当前 Worker 所持 Goal 的 blocked 等待。
     *
     * @remarks
     * 只向仍持有 Goal 的同代 Worker 派发，不自动启动或重派进程。若 blocked 快照
     * 已可读但这次推进尚未结算，先有界等待同一 Worker 的进度落定，再复核绑定、Run
     * 与修订。输入收据与等待转换一次提交后返回受理；原 Run 在 Worker 内继续推进。
     * 受理结果不明时可按原输入身份查询收据。
     *
     * @param goalId - 目标 Goal 稳定标识。
     * @param runId - 调用方预期仍是当前的 Run 标识。
     * @param inputId - 客户端稳定输入身份，用于幂等去重与账本记录。
     * @param commitRevision - 调用方读取到的当前提交修订。
     * @param content - 非空的显式用户文本。
     * @returns 受理结果，或缺失 Worker、目标不匹配、过期修订与 Runtime 拒绝的稳定错误码。
     * @example
     * ```ts
     * const outcome = await scheduler.resumeBlockedGoal("goal-1", "run-1", "input-1", 4, "继续执行");
     * ```
     */
    async resumeBlockedGoal(
        goalId: string,
        runId: string,
        inputId: string,
        commitRevision: number,
        content: string,
    ): Promise<{ readonly ok: true } | { readonly ok: false; readonly error: string }> {
        const queue = this.options.triggers.queueRecord(goalId);
        const slot = this.cancellationWorker(queue);
        if (slot === undefined) return { ok: false, error: "RUN_NOT_RUNNING" };
        const advance = this.advancingGoals.get(goalId);
        if (advance?.slot === slot) {
            let timer: ReturnType<typeof setTimeout> | undefined;
            try {
                const progress = await Promise.race([
                    advance.settled,
                    new Promise<undefined>((resolve) => {
                        timer = setTimeout(() => resolve(undefined), BLOCKED_RESUME_HANDOFF_TIMEOUT_MS);
                    }),
                ]);
                if (progress === undefined || progress.kind === "rejected") {
                    return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
                }
            } catch {
                return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
            } finally {
                clearTimeout(timer);
            }

            const goal = await this.options.goals.restore(goalId);
            if (this.cancellationWorker(this.options.triggers.queueRecord(goalId)) !== slot) {
                return { ok: false, error: "RUN_NOT_RUNNING" };
            }
            if (goal?.state.run.id !== runId) return { ok: false, error: "RUN_NOT_FOUND" };
            if ((goal.state.commitRevision ?? 0) !== commitRevision) return { ok: false, error: "STALE_REVISION" };
            const run = goal.state.run;
            if (run.status !== "waiting") return { ok: false, error: "RUN_NOT_RESUMABLE" };
            if (run.pendingInteraction !== undefined || run.pendingAction !== undefined) {
                return { ok: false, error: "INTERACTION_REQUIRED" };
            }
        }
        if (this.detached) return { ok: false, error: "RUN_CONTROL_UNAVAILABLE" };
        return new Promise((resolve) => {
            void slot.process.resumeBlocked(goalId, runId, inputId, commitRevision, content, () => resolve({ ok: true }))
                .then((progress) => {
                    resolve(progress.kind === "rejected" ? { ok: false, error: progress.code } : { ok: true });
                    return this.reportProgress(slot, goalId, progress);
                })
                .catch(() => resolve({ ok: false, error: "RUN_CONTROL_UNAVAILABLE" }));
        });
    }

    /**
     * 手动重试已结算失败 Run 中未完成的模型阶段。
     *
     * @remarks
     * 只在目标 Goal 的执行已结算、没有活跃 Worker 绑定且没有待处理 Worker 恢复时受理。
     * 先在 Goal 提交边界内恢复原 Run，再重新入队并派发新的 Worker；两步都在同一 Goal 的
     * 排他区间内完成，派发不会看到只恢复了一半的状态。提交失败时 Queue 保持终态。
     *
     * @param goalId - 目标 Goal 稳定标识。
     * @param runId - 失败 Run 的稳定标识。
     * @param commitRevision - 调用方读取到的提交修订，用于拒绝重试过期失败。
     * @param inputId - 客户端稳定输入身份，用于幂等去重与账本记录。
     * @returns 已受理或稳定的不可用拒绝。
     * @example
     * ```ts
     * const retried = await scheduler.retryFailedRun("goal-1", "run-1", 4, "retry-1");
     * ```
     */
    async retryFailedRun(
        goalId: string,
        runId: string,
        commitRevision: number,
        inputId: string,
    ): Promise<{ readonly ok: true } | { readonly ok: false; readonly error: string }> {
        return this.options.owner.runExclusive(["run-retry", goalId].join(":"), async () => {
            const queue = this.options.triggers.queueRecord(goalId);
            if (queue?.status !== "terminal" || this.cancellationWorker(queue) !== undefined
                || this.options.triggers.workerRecovery(goalId)?.status === "pending") {
                return { ok: false as const, error: "RUN_CONTROL_UNAVAILABLE" };
            }
            const goal = await this.options.goals.restore(goalId);
            if (goal === undefined || goal.state.run.id !== runId) {
                return { ok: false as const, error: "RUN_NOT_FOUND" };
            }
            const retried = await this.options.retryFailedModelStage({ goalId, runId, inputId, commitRevision });
            if (!retried.ok) return { ok: false as const, error: retried.code };
            this.options.triggers.requeueGoalForContinuation(goalId);
            void this.pump();
            return { ok: true as const };
        });
    }

    private async routeCancelTrigger(trigger: Trigger): Promise<WorkerProgress> {
        if (trigger.type !== "instruction" || trigger.payload.action !== "cancel"
            || trigger.target !== "worker" || !("goalId" in trigger)) {
            throw new Error("Cancellation requires a Goal-bound cancel Trigger");
        }
        const { goalId, id } = trigger;
        const runId = trigger.payload.runId;
        const goal = await this.options.goals.restore(goalId);
        if (this.detached) throw new Error("Cancellation routing is shutting down");
        const routeStatus = this.options.triggers.routeStatus(id);
        if (routeStatus === undefined) throw new Error("Cancellation Trigger is not stored");
        if (goal === undefined || goal.state.run.id !== runId) {
            if (goal !== undefined && hasAppliedCancellation(goal, runId, id)) this.options.triggers.markRouted(id);
            else this.options.triggers.rejectCancellation(id, "RUN_NOT_FOUND");
            return { kind: "rejected", code: "RUN_NOT_FOUND", message: "Cancellation target Run changed" };
        }
        if (routeStatus === "routed") return this.currentProgress(goalId);

        const queue = this.options.triggers.queueRecord(goalId);
        if (queue === undefined) throw new Error("Cancellation target is not in the Goal queue");
        if (queue.status === "terminal") {
            const progress = await this.currentTerminalProgress(goalId);
            if (!this.detached) this.settleCancellationReceipt(goal, id);
            return progress;
        }
        const slot = this.cancellationWorker(queue);
        if (slot === undefined) {
            throw new Error("Cancellation target has no confirmed active Worker");
        }
        const progress = await slot.process.cancel(goalId, runId, id);
        if (this.detached) return progress;
        const current = await this.options.goals.restore(goalId);
        if (this.detached) return progress;
        if (current === undefined || current.state.run.id !== runId) {
            if (current !== undefined && hasAppliedCancellation(current, runId, id)) this.options.triggers.markRouted(id);
            else this.options.triggers.rejectCancellation(id, "RUN_NOT_FOUND");
            return progress;
        }
        const binding = this.options.triggers.queueRecord(goalId);
        if (binding?.workerId !== slot.workerId || binding.generation !== slot.generation) return progress;
        if (progress.kind === "rejected") {
            const code = progress.code;
            // 通道失败、Worker 归属不明和未结算均不能证明请求未应用。
            if (binding.status === "terminal" && isRunEnded(current.state.run.status)) {
                this.settleCancellationReceipt(current, id);
            } else if (!hasAppliedCancellation(current, runId, id)
                && (code === "RUN_NOT_FOUND" || code === "RUN_NOT_RUNNING" || code === "INTERRUPT_CONFLICT")) {
                this.options.triggers.rejectCancellation(id, code);
            }
            slot.process.acknowledgeProgress(goalId, progress);
            return progress;
        }
        if (progress.kind === "terminal" && current.state.run.status === progress.status) {
            this.settleCancellationReceipt(current, id);
        }
        await this.reportProgress(slot, goalId, progress, runId);
        return progress;
    }

    private settleCancellationReceipt(goal: Goal, inputId: string): void {
        if (hasAppliedCancellation(goal, goal.state.run.id, inputId)) this.options.triggers.markRouted(inputId);
        else this.options.triggers.rejectCancellation(inputId, "RUN_NOT_RUNNING");
    }

    /**
     * 接收并路由一条已认证的续接指令。
     *
     * @remarks
     * 只接受指向当前已结算终态 Run 的 `instruction.continue`。启动前核对来源授权、目标 Run、
     * 队列终态与 `replyTo` 对应的终态响应。提交与推进分开：本方法调用宿主提供的只提交命令，
     * 再按现有队列重新派发；同一终态只接受一个输入身份。
     *
     * @param trigger - `instruction.continue` Trigger。
     * @param principal - 已认证且可访问目标 Goal 的来源。
     * @returns 已提交的新 Run、已结算的原结果或稳定拒绝。
     * @throws 载荷、授权、身份冲突或存储失败时抛出；已存储但未路由的输入由 `pump()` 重试。
     * @example
     * ```ts
     * const result = await scheduler.handleContinueTrigger(trigger, authenticatedExternalActor);
     * ```
     */
    async handleContinueTrigger(trigger: Trigger, principal: TriggerIngressPrincipal): Promise<WorkerContinuationResult> {
        const continuation = assertContinuationTrigger(trigger);
        validateAuthorizedTrigger(continuation, principal);
        if (this.options.triggers.routeStatus(continuation.id) !== undefined) throw new Error("Trigger identity conflict");
        receiveAuthorizedTrigger(this.options.triggers, continuation, principal);
        const result = await this.routeContinueTrigger(continuation, true);
        if (result.kind === "accepted") await this.pump();
        return result;
    }

    private async routeContinueTrigger(input: Trigger, alreadyReceived: boolean): Promise<WorkerContinuationResult> {
        const trigger = assertContinuationTrigger(input);
        const goalId = trigger.goalId;
        return this.options.owner.runExclusive(JSON.stringify(["continuation", goalId, trigger.id]), async () => {
            if (alreadyReceived) assertStoredUnroutedTrigger(this.options.triggers, trigger);
            else receiveAuthorizedTrigger(this.options.triggers, trigger, principalForStoredTrigger(trigger));

            if (this.options.triggers.routeStatus(trigger.id) === "routed") {
                const record = this.options.triggers.continuationForTrigger(trigger.id);
                return { kind: "settled", goalId, runId: record?.appliedRunId ?? trigger.payload.runId };
            }

            const goal = await this.options.goals.restore(goalId);
            if (goal === undefined) return this.rejectContinuation(trigger, "GOAL_NOT_FOUND", "Goal does not exist");
            if (trigger.payload.content.trim().length === 0
                || (trigger.payload.textAttachmentsDigest !== undefined && trigger.payload.textAttachments === undefined)) {
                return this.rejectContinuation(trigger, "INVALID_GOAL_INPUT", "Continuation input is missing its text or attachment snapshot");
            }

            const archived = (goal.state.completedRuns ?? []).find((record) => record.runId === trigger.payload.runId
                && record.continuation?.messageId === trigger.id);
            if (archived !== undefined && archived.continuation !== undefined) {
                return this.settleContinuation(trigger, archived.continuation.nextRunId);
            }

            if (goal.state.run.id !== trigger.payload.runId) {
                return this.rejectContinuation(trigger, "RUN_NOT_FOUND", "Continuation targets a stale Run");
            }
            if (!isTerminalRunStatus(goal.state.run.status)) {
                return this.rejectContinuation(trigger, "GOAL_NOT_COMPLETED", "Continuation requires an ended Run");
            }
            const queue = this.options.triggers.queueRecord(goalId);
            if (queue?.status !== "terminal" || this.options.triggers.workerRecovery(goalId)?.status === "pending") {
                // 终态仍在结算：保留未路由，下一次 pump 重试。
                throw new Error("Continuation target is not settled yet");
            }
            if (goal.state.supergoalDelegation?.runId === goal.state.run.id) {
                return this.rejectContinuation(trigger, "QUEUE_PAUSED", "This SuperGoal is waiting for its worker result.");
            }
            this.assertTerminalReply(trigger);
            const approval = trigger.payload.textAttachments?.[0];
            if (approval?.architectureImplementation !== undefined
                && (!isArchitectureProposalActive(goal.state.run) || !await this.options.verifyArchitectureApproval?.(goalId, approval))) {
                return this.rejectContinuation(trigger, "ATTACHMENT_STALE", "Refresh and review the architecture proposal before implementation.");
            }
            if (isArchitectureProposalActive(goal.state.run) && trigger.payload.purpose === "spec") {
                return this.rejectContinuation(trigger, "INVALID_GOAL_INPUT", "A proposal Run must be left explicitly");
            }

            const reservation = this.options.triggers.reserveContinuation(goalId, trigger.payload.runId, trigger.id);
            if (reservation === "existing") {
                const record = this.options.triggers.continuationRecord(goalId, trigger.payload.runId);
                if (record?.appliedRunId !== undefined) return this.settleContinuation(trigger, record.appliedRunId);
            }

            const committed = await this.options.commitContinuation({
                goalId,
                runId: trigger.payload.runId,
                inputId: trigger.id,
                content: trigger.payload.content,
                textAttachments: trigger.payload.textAttachments,
                reasoningEffort: trigger.payload.reasoningEffort,
                skillSelection: trigger.payload.skillSelection,
                purpose: trigger.payload.purpose,
            });
            if (!committed.ok) {
                if (committed.code === "INVALID_GOAL_INPUT" || committed.code === "GOAL_NOT_COMPLETED"
                    || committed.code === "RUN_NOT_FOUND" || committed.code === "QUEUE_PAUSED" || committed.code === "ATTACHMENT_STALE") {
                    return this.rejectContinuation(trigger, committed.code, committed.message);
                }
                throw new Error(committed.message);
            }
            return this.settleContinuation(trigger, committed.runId);
        });
    }

    private settleContinuation(trigger: ContinuationTrigger, runId: string): WorkerContinuationResult {
        this.options.triggers.bindContinuationRun(trigger.goalId, trigger.payload.runId, trigger.id, runId);
        this.options.triggers.markRouted(trigger.id);
        if (this.options.triggers.queueRecord(trigger.goalId)?.status === "terminal") {
            this.options.triggers.requeueGoalForContinuation(trigger.goalId);
        }
        return { kind: "accepted", goalId: trigger.goalId, runId };
    }

    private rejectContinuation(trigger: ContinuationTrigger, code: string, message: string): WorkerContinuationResult {
        if (this.options.triggers.routeStatus(trigger.id) === "unrouted") {
            this.options.triggers.markRouted(trigger.id, { goalId: trigger.goalId, runId: trigger.payload.runId });
        }
        return { kind: "rejected", goalId: trigger.goalId, code, message };
    }

    private assertTerminalReply(trigger: ContinuationTrigger): void {
        const reply = this.options.triggers.read(trigger.replyTo);
        if (reply === undefined || reply.type !== "response" || !("goalId" in reply) || reply.goalId !== trigger.goalId
            || !("runId" in reply.payload) || reply.payload.runId !== trigger.payload.runId
            || (reply.payload.action !== "completed" && reply.payload.action !== "failed" && reply.payload.action !== "cancelled")
            || this.options.triggers.routeStatus(reply.id) !== "routed") {
            throw new Error("Continuation does not reference this Run terminal response");
        }
    }

    /**
     * 列出指定 Goal 的 Action 权限请求及需要人工处理的失败原因。
     *
     * @param goalId - 当前 Goal。
     * @returns 按 Trigger 接收顺序排列的权限请求，包括仍待处理的请求。
     * @throws 持久记录损坏或载荷不符合权限协议时抛出。
     * @example
     * ```ts
     * const pending = scheduler.actionPermissionStatuses("goal-1");
     * ```
     */
    actionPermissionStatuses(goalId: string): readonly WorkerActionPermissionStatus[] {
        return this.options.triggers.listGoalTriggers(goalId).flatMap((trigger) => {
            if (trigger.type !== "permission" || trigger.payload.action !== "requested"
                || trigger.source.role !== "worker") return [];
            const request = decodeTriggerActionPermissionRequest(trigger);
            const routeStatus = this.options.triggers.routeStatus(trigger.id);
            if (routeStatus === undefined) throw new Error("Permission request Trigger route state is unavailable");
            const failure = this.options.triggers.actionPermissionFailure(trigger.id);
            return [{
                requestId: trigger.id,
                request,
                pending: routeStatus === "unrouted",
                ...(failure === undefined ? {} : { failure }),
            }];
        });
    }

    /**
     * 接收并路由已认证的 Action 权限回复。
     *
     * @remarks 回复通过 `replyTo` 查找权限请求，并按其 Goal 与当前 Worker 等待路由；
     * Worker Runtime 再次核验当前 Action 等待。只有保存恢复进度后才会原子标记请求与回复已路由。
     * @param trigger - `permission.decided` Trigger。
     * @param principal - 已认证且可访问目标 Goal 的用户或 Supervisor 身份。
     * @returns 已应用回复后的 Worker 进度，或已路由的回复结果。
     * @throws 来源、请求、Goal、Action、Run 或 generation 不匹配及 Worker/存储失败时抛出；已存储但未路由的回复由 `pump()` 使用原事件继续处理，不应由来源重复提交。
     * @example
     * ```ts
     * const result = await scheduler.handleActionPermissionReply(trigger, authenticatedExternalActor);
     * ```
     */
    async handleActionPermissionReply(trigger: Trigger, principal: TriggerIngressPrincipal): Promise<WorkerPermissionReplyResult> {
        return this.routeActionPermissionReply(trigger, principal, false);
    }

    private async routeActionPermissionReply(
        trigger: Trigger,
        principal: TriggerIngressPrincipal,
        alreadyReceived: boolean,
    ): Promise<WorkerPermissionReplyResult> {
        if (trigger.type !== "permission" || trigger.payload.action !== "decided"
            || trigger.target !== "worker" || !("goalId" in trigger) || !("replyTo" in trigger)
            || (principal.role !== "user" && principal.role !== "external" && principal.role !== "supervisor")
            || !triggerActorMatchesPrincipal(trigger.source, principal.role)) {
            throw new Error("Action permission reply requires an authorized Goal-bound external or Supervisor Trigger");
        }
        const requestTrigger = this.options.triggers.read(trigger.replyTo);
        if (requestTrigger === undefined || !("goalId" in requestTrigger) || requestTrigger.goalId !== trigger.goalId) {
            throw new Error("Permission reply does not reference a stored request Trigger");
        }
        const reply = decodeTriggerActionPermissionReply(trigger, requestTrigger);
        return this.options.owner.runExclusive(JSON.stringify(["permission-reply", reply.requestId]), async () => {
            const route = await this.dispatchPermissionReply(trigger, principal, reply, alreadyReceived);
            if (route.kind === "settled") return route;
            await this.recordProgress(route.slot, route.goalId, route.progress, {
                requestTriggerId: reply.requestId,
                replyTriggerId: trigger.id,
            });
            return { kind: "handled", progress: route.progress };
        });
    }

    /**
     * 接收并路由已认证的 Goal 结构化交互回应。
     *
     * @remarks 回复以 Goal 身份和 `replyTo` 匹配当前等待，并由当前持有该 Goal 的 Worker
     * Runtime 再次验证领域决定。只有恢复进度保存后才标记 Trigger 已路由；Action 权限请求与其回复由存储原子标记。
     * @param trigger - `interaction.answered` Trigger。
     * @param principal - 已认证且可访问目标 Goal 的用户或 Supervisor 身份。
     * @returns Worker 已应用回应后的等待、终态或拒绝进度。
     * @throws 来源、Goal、等待、Run、修订或 Worker 代次不匹配及 IPC/存储故障时抛出；未路由事件由 `pump()` 从存储恢复，不应由来源重复提交。
     * @example
     * ```ts
     * const result = await scheduler.handleInteractionTrigger(trigger, authenticatedExternalActor);
     * ```
     */
    async handleInteractionTrigger(trigger: Trigger, principal: TriggerIngressPrincipal): Promise<WorkerInteractionResult> {
        return this.routeInteractionTrigger(trigger, principal, false);
    }

    private async routeInteractionTrigger(
        trigger: Trigger,
        principal: TriggerIngressPrincipal,
        alreadyReceived: boolean,
    ): Promise<WorkerInteractionResult> {
        if (trigger.type !== "interaction" || trigger.payload.action !== "answered"
            || trigger.target !== "worker" || !("goalId" in trigger) || (principal.role !== "user" && principal.role !== "external" && principal.role !== "supervisor")
            || !triggerActorMatchesPrincipal(trigger.source, principal.role)) {
            throw new Error("Goal interaction requires an authorized external or Supervisor Trigger");
        }
        const goalId = trigger.goalId;
        return this.options.owner.runExclusive(JSON.stringify(["interaction-trigger", goalId, trigger.id]), async () => {
            if (alreadyReceived) {
                assertStoredUnroutedTrigger(this.options.triggers, trigger);
            } else {
                receiveAuthorizedTrigger(this.options.triggers, trigger, principal);
            }
            const payload = decodeWorkerInteractionPayload(trigger);
            const queue = this.options.triggers.queueRecord(goalId);
            const slot = queue?.workerId === undefined || queue.generation === undefined
                ? undefined
                : this.workers.get(queue.workerId);
            if (queue?.status !== "waiting" || slot === undefined || slot.generation !== queue.generation
                || slot.process.assignedGoalId !== goalId) {
                throw new Error("Interaction target has no matching waiting Worker");
            }
            const goal = await this.options.goals.restore(goalId);
            const interaction = goal === undefined ? undefined : projectInteractionView(goal);
            if (goal === undefined || interaction === undefined || goal.state.run.status !== "waiting") {
                throw new Error("Interaction Trigger does not match the current Goal wait");
            }
            const actionId = goal.state.run.pendingAction?.action.actionId;
            const permissionRequest = actionId === undefined ? undefined
                : this.actionPermissionStatuses(goalId).find((item) => item.pending && item.request.actionId === actionId);
            const expectedReplyTo = permissionRequest?.request.requestId ?? goal.definition.triggerContext?.triggerId;
            if (expectedReplyTo === undefined || payload.replyTo !== expectedReplyTo
                || (payload.interactionRequestId !== undefined && interactionLocalId(goal) !== payload.interactionRequestId)) {
                throw new Error("Interaction Trigger does not match the current Goal wait");
            }
            const progress = await slot.process.respondInteraction(trigger);
            await this.recordProgress(slot, goalId, progress);
            if (progress.kind !== "rejected") {
                if (permissionRequest === undefined) this.options.triggers.markRouted(trigger.id);
                else this.options.triggers.markActionPermissionReplyRouted(permissionRequest.request.requestId, trigger.id);
            }
            return { kind: "handled", progress };
        });
    }

    /**
     * 处理用户明确要求从已确认退出 Worker 的最新 Goal 快照继续。
     *
     * @remarks
     * 必须存在本 Supervisor 观察并持久化的同代 Worker 退出记录。运行中的 Goal 可能
     * 已产生外部副作用，只有 Trigger 明确携带 `acknowledgeUnknownEffects: true` 时
     * 才会重新排队；进程断连、PID 不可达或超时本身不能满足此操作。
     *
     * @param trigger - `instruction.resume` Trigger；`replyTo` 必须指向当前 Goal 的退出事件。
     * @param principal - 已认证且有权访问目标 Goal 的用户或 Supervisor。
     * @returns 首次恢复为 `resumed`。
     * @throws Worker 退出证据、Goal 授权、回复关联或明确确认不匹配时抛出；跨提交边界的恢复中断由后续 `pump()` 从原 Trigger 继续。
     * @example
     * ```ts
     * await scheduler.handleWorkerRecoveryTrigger(trigger, userPrincipal);
     * ```
     */
    async handleWorkerRecoveryTrigger(trigger: Trigger, principal: TriggerIngressPrincipal): Promise<WorkerRecoveryResult> {
        return this.routeWorkerRecoveryTrigger(trigger, principal, false);
    }

    private async routeWorkerRecoveryTrigger(
        trigger: Trigger,
        principal: TriggerIngressPrincipal,
        alreadyReceived: boolean,
    ): Promise<WorkerRecoveryResult> {
        if (trigger.type !== "instruction" || trigger.payload.action !== "resume"
            || trigger.target !== "supervisor" || !("goalId" in trigger) || !("replyTo" in trigger)
            || (principal.role !== "user" && principal.role !== "external" && principal.role !== "supervisor")
            || !triggerActorMatchesPrincipal(trigger.source, principal.role)) {
            throw new Error("Worker recovery requires an authorized Goal-bound resume Trigger");
        }
        const payload = trigger.payload;
        const goalId = trigger.goalId;
        const replyTo = trigger.replyTo;
        return this.options.owner.runExclusive(JSON.stringify(["worker-recovery-trigger", goalId, trigger.id]), async () => {
            if (alreadyReceived) {
                assertStoredUnroutedTrigger(this.options.triggers, trigger);
            } else {
                receiveAuthorizedTrigger(this.options.triggers, trigger, principal);
            }
            const recovery = this.options.triggers.workerRecovery(goalId);
            const exit = recovery === undefined ? undefined : this.options.triggers.read(recovery.lifecycleTriggerId);
            if (recovery === undefined || (recovery.status !== "pending" && recovery.status !== "resumed")
                || exit === undefined || exit.id !== replyTo) {
                throw new Error("Goal has no matching confirmed Worker exit to recover");
            }
            const queue = this.options.triggers.queueRecord(goalId);
            if (recovery.status === "resumed" && queue?.status !== "queued") {
                throw new Error("Recovered Goal is not in its queued state");
            }
            const slot = recovery.status === "pending" ? this.workers.get(recovery.workerId) : undefined;
            if (slot !== undefined && slot.generation === recovery.generation) {
                let responsive = true;
                try { await slot.process.probe(); } catch { responsive = false; }
                if (responsive) throw new Error("Worker is still responding and cannot be recovered as exited");
            }
            const goal = await this.options.goals.restore(goalId);
            if (goal === undefined || goal.state.run.id !== payload.runId
                || ["completed", "failed", "cancelled"].includes(goal.state.run.status)) {
                throw new Error("Terminal, missing, or stale Goal cannot be resumed");
            }
            if (goal.state.run.interruption?.status === "requested") {
                throw new Error("A Run with a confirmed stop cannot be resumed");
            }
            if (goal.state.run.status === "running" && payload.acknowledgeUnknownEffects !== true) {
                throw new Error("Resuming a running Goal requires explicit acknowledgement of possible external effects");
            }
            await this.options.triggers.requeueRecoveredGoal(this.options.owner, goalId, recovery.workerId, recovery.generation);
            this.workers.delete(recovery.workerId);
            await removeWorkerRegistration(this.options.dataDirectory, recovery.workerId);
            this.options.triggers.markRouted(trigger.id);
            void this.pump();
            return { kind: "resumed", goalId };
        });
    }

    /**
     * 优雅关闭当前空闲 Worker。
     *
     * @remarks 活动或等待中的 Goal 保留原进程与持久绑定，调用方须先结算其运行状态。
     * @throws 任一空闲进程关闭失败时抛出。
     * @example
     * ```ts
     * await scheduler.closeIdle();
     * ```
     */
    async closeIdle(): Promise<void> {
        while (this.progressTasks.size > 0) await Promise.allSettled([...this.progressTasks]);
        for (const [workerId, slot] of this.workers) {
            if (slot.process.assignedGoalId !== undefined) continue;
            await slot.process.close();
            this.workers.delete(workerId);
            await removeWorkerProcessRegistration(this.options.dataDirectory, workerId);
        }
        while (this.progressTasks.size > 0) await Promise.allSettled([...this.progressTasks]);
    }

    /**
     * 关闭空闲 Worker 通道，并从仍持有 Goal 的 Worker 通道安全断开；分离后本调度器不再访问持久存储。
     *
     * @remarks 活动 Worker 的进程登记、Goal 绑定及本地 outbox 保留，供下一位
     * Supervisor 通过挑战握手重新接管；当前 Supervisor 不再持有这些进程句柄。
     * 等待中的 pump 循环先排空退出，分离后新的 pump 请求仍是空操作，
     * 调用方因此可以在本方法返回后立即关闭 Trigger 与 Owner 存储。
     * @throws 关闭或断开任一 Worker 失败时，继续处理其他 Worker 后聚合抛出。
     * @example
     * ```ts
     * await scheduler.detachAll();
     * ```
     */
    async detachAll(): Promise<void> {
        this.detached = true;
        this.pumpRequested = false;
        await this.activePump?.catch(() => undefined);
        const failures: unknown[] = [];
        try { await this.closeIdle(); } catch (error) { failures.push(error); }
        for (const [workerId, slot] of this.workers) {
            try {
                await slot.process.detach();
            } catch (error) {
                failures.push(error);
            } finally {
                this.workers.delete(workerId);
            }
        }
        if (failures.length > 0) throw new AggregateError(failures, "Worker processes did not detach cleanly");
    }

    /**
     * 关闭空闲 Worker，并终止仍持有 Goal 的进程。
     *
     * @remarks
     * 终止前停止派发，不按 Goal 状态分流：持有 Goal 的进程一律终止，由退出观察
     * 持久化 lifecycle 与恢复记录。方法在退出证据落盘后才返回，调用方随后可以安全
     * 关闭 Trigger 与 Owner 存储。已确认退出的注册会被删除，journal 保留供审计。
     *
     * @throws 任一 Worker 未能确认终止时，结算其余进程后聚合抛出；未确认退出的注册保留。
     * @example
     * ```ts
     * await scheduler.terminateAll();
     * ```
     */
    async terminateAll(): Promise<void> {
        this.detached = true;
        this.pumpRequested = false;
        await this.activePump?.catch(() => undefined);
        const failures: unknown[] = [];
        try { await this.closeIdle(); } catch (error) { failures.push(error); }
        for (const [workerId, slot] of [...this.workers]) {
            try {
                await slot.process.terminate();
                await removeWorkerRegistration(this.options.dataDirectory, workerId);
            } catch (error) {
                failures.push(error);
            } finally {
                this.workers.delete(workerId);
            }
        }
        while (this.progressTasks.size > 0) await Promise.allSettled([...this.progressTasks]);
        if (failures.length > 0) throw new AggregateError(failures, "Worker processes did not terminate cleanly");
    }

    private async dispatchQueuedGoals(): Promise<void> {
        // 对可运行项保持 FIFO；无模型或明确首启失败的单项不能阻塞之后的健康 Goal。
        for (const nextGoalId of this.options.triggers.dispatchCandidates()) {
            if (this.isolatedGoals.has(nextGoalId)) continue;
            const goal = await this.options.goals.restore(nextGoalId);
            if (goal === undefined) throw new Error("Queued Goal snapshot is missing");
            if (goal.state.modelSelection === undefined) continue;
            const workspace = goal.definition.triggerContext?.authorization.workspace;
            if (workspace === undefined || !workspace.projectRoot.trim() || !workspace.executionRoot.trim()) throw new Error("Queued Goal has no authorized workspace");

            let slot = [...this.workers.values()].find((candidate) => candidate.projectRoot === workspace.projectRoot
                && candidate.executionRoot === workspace.executionRoot
                && candidate.process.assignedGoalId === undefined);
            if (slot === undefined) {
                const workerId = `worker-${randomUUID()}`;
                const generation = randomUUID();
                try {
                    const registration = await createWorkerProcessRegistration(this.options.dataDirectory, workerId, generation,
                        workspace, goal.definition.parentGoalId === undefined ? this.options.additionalRoots ?? [] : []);
                    let process: SupervisorWorkerProcess;
                    try {
                        process = await SupervisorWorkerProcess.start(this.workerOptions(registration));
                    } catch (error) {
                        await removeWorkerProcessRegistration(this.options.dataDirectory, workerId);
                        throw error;
                    }
                    slot = { workerId, generation, process, projectRoot: workspace.projectRoot, executionRoot: workspace.executionRoot };
                    this.workers.set(workerId, slot);
                    this.observeWorkerExit(slot);
                    await this.recordWorkerLifecycle(registration.workerId, registration.generation,
                        { type: "worker_started", pid: await process.probe() });
                } catch (error) {
                    if (error instanceof WorkerExecutionUnavailableError && goal.state.run.status === "created"
                        && this.options.triggers.holdUnclaimedStart(nextGoalId, goal.state.run.id)) continue;
                    throw error;
                }
            }

            const claimed = await this.options.triggers.claimNextGoal(this.options.owner, slot.workerId, slot.generation, nextGoalId);
            if (claimed === undefined) continue;
            if (claimed !== nextGoalId) throw new Error("Goal queue identity changed before dispatch");
            void this.advanceAndSettle(slot, nextGoalId).catch(() => undefined);
        }
    }

    private async promoteDesktopQueues(): Promise<void> {
        for (const { goalId, status } of this.options.triggers.goalQueueRecords()) {
            if (this.detached) return;
            if (status !== "terminal") continue;
            if (this.isolatedGoals.has(goalId)) continue;
            await this.options.owner.runExclusive(["desktop-queue", goalId].join(":"), async () => {
                const record = this.options.triggers.queueRecord(goalId);
                if (this.detached || record?.status !== "terminal" || this.cancellationWorker(record) !== undefined
                    || this.options.triggers.workerRecovery(goalId)?.status === "pending") return;
                const goal = await this.options.goals.restore(goalId);
                if (goal === undefined) return;
                const run = goal.state.run;
                const previous = goal.state.completedRuns?.at(-1)?.continuation;
                if (run.status === "created" && previous?.nextRunId === run.id) {
                    const applied = findSessionInputRecord(goal, previous.messageId);
                    if (applied?.kind === "message" && applied.status === "applied" && applied.appliedRunId === run.id) {
                        this.options.triggers.requeueGoalForContinuation(goalId);
                    }
                    return;
                }
                if (!isRunEnded(run.status) || isArchitectureProposalActive(run)
                    || goal.state.supergoalDelegation?.runId === run.id) return;
                const queue = goal.state.messageQueue;
                const head = queue?.items[0];
                if (queue === undefined || head === undefined || queue.pause !== undefined) return;
                const committed = await this.options.commitContinuation({
                    goalId,
                    runId: run.id,
                    inputId: head.inputId,
                    content: head.content,
                    queueBinding: { inputId: head.inputId, queueRevision: queue.revision },
                });
                if (committed.ok) this.options.triggers.requeueGoalForContinuation(goalId);
                else if (committed.code !== "QUEUE_REVISION_MISMATCH" && committed.code !== "RUN_NOT_FOUND") {
                    throw new Error(committed.message);
                }
            });
        }
    }

    private safeNotifyModelCallMetric(event: {
        readonly phase: "started" | "finished";
        readonly goalId: string;
        readonly runId: string;
        readonly callId: string;
    }): void {
        if (this.options.notifyModelCallMetric === undefined) return;
        try {
            this.options.notifyModelCallMetric(event);
        } catch {
            // 指标通知失败不影响 Worker 正常执行。
        }
    }

    private safeClearModelCallMetrics(goalId: string | undefined): void {
        if (goalId === undefined || this.options.clearModelCallMetrics === undefined) return;
        try {
            this.options.clearModelCallMetrics(goalId);
        } catch {
            // 指标清理失败不影响退出恢复或终态结算。
        }
    }

    private observeWorkerExit(slot: WorkerSlot): void {
        slot.process.onExit((exit) => {
            const goalId = slot.process.assignedGoalId;
            this.safeClearModelCallMetrics(goalId);
            let task!: Promise<void>;
            task = this.recordWorkerLifecycle(slot.workerId, slot.generation, {
                type: "worker_exited", pid: exit.pid, code: exit.code, signal: exit.signal, normal: exit.normal,
                confirmed: slot.process.confirmedExit === true || exit.code !== null || exit.signal !== null,
            }).then(async (lifecycleTriggerId) => {
                if (exit.normal || goalId === undefined) return;
                const queue = this.options.triggers.queueRecord(goalId);
                if (queue?.workerId !== slot.workerId || queue.generation !== slot.generation
                    || (queue.status !== "claimed" && queue.status !== "waiting")) return;
                await this.options.triggers.recordWorkerRecovery(this.options.owner, {
                    goalId, workerId: slot.workerId, generation: slot.generation, lifecycleTriggerId,
                }).then((recovery) => this.settleExitedRecovery(recovery)).catch(() => undefined);
                await this.autoResumeSupervisor(goalId, lifecycleTriggerId).catch(() => undefined);
            }).catch(() => undefined).finally(() => this.progressTasks.delete(task));
            this.progressTasks.add(task);
        });
    }

    private async autoResumeSupervisor(goalId: string, lifecycleTriggerId: string): Promise<void> {
        const readPolicy = this.options.readToolReplayPolicy;
        if (readPolicy === undefined) return;
        const goal = await this.options.goals.restore(goalId);
        if (goal === undefined || goal.definition.supervisor === undefined) return;
        if (!canAutoResumeSupervisor(goal, readPolicy)
            || this.options.triggers.pendingCancellation(goalId, goal.state.run.id) !== undefined
            || goal.state.run.interruption?.status === "requested") return;
        const triggerId = `worker-auto-recovery-${createHash("sha256").update(`${goalId}\n${lifecycleTriggerId}`).digest("hex")}`;
        if (this.options.triggers.read(triggerId) !== undefined) return;
        const trigger: Trigger = {
            id: triggerId,
            name: "Auto resume supervisor",
            type: "instruction",
            source: { role: "supervisor" },
            target: "supervisor",
            goalId,
            replyTo: lifecycleTriggerId,
            payload: { action: "resume", runId: goal.state.run.id, acknowledgeUnknownEffects: true },
            sentAt: triggerSentAt(this.options.triggers, triggerId),
        };
        await this.routeWorkerRecoveryTrigger(
            trigger,
            { role: "supervisor", mayCreateGoal: false, goalIds: [goalId] },
            false,
        );
    }

    private async recordWorkerLifecycle(
        workerId: string,
        generation: string,
        event: WorkerLifecycleEvent,
    ): Promise<string> {
        return this.options.owner.runExclusive(JSON.stringify(["worker-lifecycle", workerId, generation, event]), async () => {
            const digest = createHash("sha256").update(canonicalJson({ workerId, generation, event })).digest("hex");
            const triggerId = `worker-lifecycle-${digest}`;
            const sentAt = triggerSentAt(this.options.triggers, triggerId);
            const trigger: Trigger = event.type === "worker_started" || event.type === "worker_reconnected"
                ? {
                    id: triggerId,
                    name: "Worker started",
                    type: "lifecycle",
                    source: { role: "supervisor" },
                    target: "supervisor",
                    payload: { action: "started" },
                    sentAt,
                }
                : {
                    id: triggerId,
                    name: event.type === "worker_exited" && event.confirmed ? "Worker exited" : "Worker unreachable",
                    type: "lifecycle",
                    source: { role: "supervisor" },
                    target: "supervisor",
                    payload: { action: "exited", outcome: "unexpected",
                        ...(event.type === "worker_exited" && event.confirmed ? { processExit: { workerId, generation } } : {}),
                    },
                    sentAt,
                };
            const existing = this.options.triggers.read(triggerId);
            if (existing === undefined) {
                receiveAuthorizedTrigger(this.options.triggers, trigger, { role: "supervisor", mayCreateGoal: false, goalIds: [] });
            } else if (canonicalJson(existing) !== canonicalJson(trigger)) {
                throw new Error("Worker lifecycle Trigger identity conflict");
            }
            this.options.triggers.markRouted(triggerId);
            return triggerId;
        });
    }

    /**
     * 订阅指定 Goal 已授权的实时 Worker 活动。事件只在连接期间投递。
     * @param goalId - 浏览器已授权的 Goal。
     * @param listener - 活动观察者。
     * @returns 幂等取消订阅函数。
     */
    subscribeLiveActivity(goalId: string, listener: (event: WorkerLiveActivity) => void): () => void {
        const listeners = this.liveActivityListeners.get(goalId) ?? new Set();
        this.liveActivityListeners.set(goalId, listeners);
        listeners.add(listener);
        return () => {
            if (listeners.delete(listener) && listeners.size === 0) this.liveActivityListeners.delete(goalId);
        };
    }

    private workerOptions(registration: WorkerProcessRegistration) {
        return {
            workerId: registration.workerId,
            generation: registration.generation,
            cwd: registration.cwd,
            workspaceIdentityRoot: registration.workspaceIdentityRoot,
            dataDirectory: this.options.dataDirectory,
            registration,
            ...(this.options.env === undefined ? {} : { env: this.options.env }),
            owner: this.options.owner,
            triggers: this.options.triggers,
            goals: this.options.goals,
            onLiveActivity: (event: WorkerLiveActivity) => {
                for (const listener of this.liveActivityListeners.get(event.goalId) ?? []) listener(event);
            },
            onMetricsCall: (event: { readonly phase: "started" | "finished"; readonly goalId: string; readonly runId: string; readonly callId: string }) => {
                this.safeNotifyModelCallMetric(event);
            },
            onSnapshotSaved: (goal: Goal) => {
                try {
                    this.publishCommittedAnswer(goal);
                } catch {
                    // 推送失败不改变 Supervisor 已保存的提交结果。
                }
                try {
                    this.options.notifyGoalSaved?.(goal.id);
                } catch {
                    // 指标通知失败不改变已保存快照的提交结果。
                }
                return this.reportPersistedRunningProgress(registration.workerId, registration.generation, goal);
            },
        };
    }

    /**
     * 把 Supervisor 刚保存的最终答复推送给当前 Goal 订阅。
     *
     * @remarks
     * 只在成功保存边界调用：正文、位置与提交修订都取自已保存快照，因此页面
     * 无需额外快照回读即可原位接管临时候选。同一 Goal 的同一答复只推送一次；
     * 订阅者故障不改变已保存的提交。
     *
     * @param goal - Supervisor 已写入 Goal Store 的快照。
     */
    private publishCommittedAnswer(goal: Goal): void {
        const event = committedAnswerPush(goal);
        if (event === undefined) return;
        if (this.notifiedAnswers.get(goal.id) === event.message.messageId) return;
        this.notifiedAnswers.set(goal.id, event.message.messageId);
        for (const listener of this.liveActivityListeners.get(goal.id) ?? []) {
            try {
                listener({ goalId: goal.id, payload: event });
            } catch {
                // 观察者故障隔离在回调边界。
            }
        }
    }

    private async settleExitedRecoveries(): Promise<void> {
        if (this.options.settleExitedBlockedRun === undefined && this.options.settleExitedInterruptedRun === undefined) return;
        for (const recovery of this.options.triggers.workerRecoveries()) {
            if (this.detached) return;
            await this.settleExitedRecovery(recovery).catch(() => undefined);
        }
    }

    private async settleExitedRecovery(recovery: TriggerWorkerRecoveryRecord): Promise<void> {
        const { settleExitedBlockedRun, settleExitedInterruptedRun, goals, triggers, owner } = this.options;
        if (settleExitedBlockedRun === undefined && settleExitedInterruptedRun === undefined) return;
        const settled = await triggers.settleCancelledRecovery(owner, recovery, async (queue) => {
            const goal = await goals.restore(recovery.goalId);
            if (goal === undefined || goal.definition.triggerContext?.triggerId !== queue.triggerId) return false;
            const run = goal.state.run;
            if (run.status !== "cancelled") {
                if (queue.status === "terminal") return false;
                if (run.interruption?.status === "requested") {
                    if (settleExitedInterruptedRun === undefined || !this.canSettleExitedInterrupt(recovery)
                        || !await settleExitedInterruptedRun({ goalId: goal.id, runId: run.id, requestId: run.interruption.requestId })) return false;
                } else if (run.status !== "waiting" || resolveWaitingFor(run) !== "blocked" || settleExitedBlockedRun === undefined
                    || await settleExitedBlockedRun({ goalId: goal.id, runId: run.id }) !== "settled") return false;
            }
            if (goal.definition.parentGoalId !== undefined) {
                const cancelled = await goals.restore(goal.id);
                if (cancelled?.state.run.status !== "cancelled" || cancelled.state.run.id !== run.id) return false;
                await recordSuperGoalRecoveryCancellation(cancelled, goals, triggers);
            }
            return true;
        });
        if (!settled) return;
        const slot = this.workers.get(recovery.workerId);
        if (slot?.generation === recovery.generation && slot.process.confirmedExit) this.workers.delete(recovery.workerId);
        const goal = await goals.restore(recovery.goalId);
        if (goal?.state.run.status === "cancelled") {
            const stopId = triggers.pendingCancellation(goal.id, goal.state.run.id);
            if (stopId !== undefined) this.settleCancellationReceipt(goal, stopId);
        }
        this.options.notifyGoalSaved?.(recovery.goalId);
    }

    private canSettleExitedInterrupt(recovery: TriggerWorkerRecoveryRecord): boolean {
        const evidence = this.options.triggers.read(recovery.lifecycleTriggerId);
        const worker = this.workers.get(recovery.workerId);
        const processExit = evidence?.type === "lifecycle" && evidence.payload.action === "exited" ? evidence.payload.processExit : undefined;
        const exited = (processExit?.workerId === recovery.workerId && processExit.generation === recovery.generation)
            || (worker?.generation === recovery.generation && worker.process.confirmedExit);
        return exited && ![...this.workers.values()].some(slot =>
            (slot.workerId === recovery.workerId && slot.generation === recovery.generation
                || slot.process.assignedGoalId === recovery.goalId) && !slot.process.confirmedExit);
    }

    /**
     * 为不可达且仍持有队列绑定的登记补录退出证据与恢复检查点。
     *
     * @remarks
     * 上一位 Supervisor 未能观察到的 Worker 退出（例如宿主被强制结束）会让
     * claimed/waiting 绑定与未完结 Run 悬挂：调度器不会重新派发该绑定，也没有
     * 恢复检查点，恢复入口随之消失，Resume 与 Stop 都会拒绝。挂接失败证明该
     * 登记的 Worker 进程已不可达，这里以此为准补录 unexpected-exit 生命周期
     * 与 pending 恢复记录，让恢复入口重新出现并可通过 Resume 重新入队。
     * 已有恢复记录、绑定不属于该登记或绑定已不活跃时不写账本；重复调用幂等。
     */
    private async recordUnreachableWorkerCheckpoint(registration: WorkerProcessRegistration): Promise<void> {
        const goalId = this.options.triggers.workerClaim(registration.workerId, registration.generation);
        if (goalId === undefined) return;
        const queue = this.options.triggers.queueRecord(goalId);
        if (queue?.workerId !== registration.workerId || queue.generation !== registration.generation
            || (queue.status !== "claimed" && queue.status !== "waiting")) return;
        if (this.options.triggers.workerRecovery(goalId) !== undefined) return;
        const lifecycleTriggerId = await this.recordWorkerLifecycle(registration.workerId, registration.generation,
            { type: "worker_unreachable" });
        await this.options.triggers.recordWorkerRecovery(this.options.owner, {
            goalId,
            workerId: registration.workerId,
            generation: registration.generation,
            lifecycleTriggerId,
        });
    }

    private async recoverWorkers(): Promise<void> {
        for (const registration of await listWorkerProcessRegistrations(this.options.dataDirectory)) {
            if (this.workers.has(registration.workerId)) continue;
            let process: SupervisorWorkerProcess;
            try {
                process = await SupervisorWorkerProcess.attach(this.workerOptions(registration));
            } catch {
                // An absent or unauthenticated Worker provides no evidence that its work is safe to replay.
                await this.recordUnreachableWorkerCheckpoint(registration).catch(() => undefined);
                continue;
            }
            const assignedGoalId = process.assignedGoalId;
            let claimedGoalId: string | undefined;
            try { claimedGoalId = this.options.triggers.workerClaim(registration.workerId, registration.generation); } catch { /* Keep the assignment unresolved. */ }
            if (assignedGoalId !== claimedGoalId || (assignedGoalId !== undefined && this.options.triggers.queueRecord(assignedGoalId)?.status === "terminal")) {
                await process.detach().catch(() => undefined);
                continue;
            }
            const slot: WorkerSlot = {
                workerId: registration.workerId,
                generation: registration.generation,
                process,
                projectRoot: registration.projectRoot,
                executionRoot: registration.executionRoot,
            };
            this.workers.set(slot.workerId, slot);
            this.observeWorkerExit(slot);
            process.setOfflineProgressHandler((event) => {
                let task!: Promise<void>;
                task = this.recoverProgress(slot, event).catch(() => undefined).finally(() => this.progressTasks.delete(task));
                this.progressTasks.add(task);
            });
            try {
                await process.replayOfflineMessages();
            } catch {
                continue;
            }
            await Promise.allSettled([...this.progressTasks]);
            await this.recordWorkerLifecycle(registration.workerId, registration.generation,
                { type: "worker_reconnected", pid: await process.probe() }).catch(() => undefined);
            if (assignedGoalId !== undefined && process.assignedGoalId === assignedGoalId) {
                await this.reconcileAttachedWorker(slot, assignedGoalId).catch(() => undefined);
            }
        }
    }

    private async resumeUnroutedControlTriggers(): Promise<void> {
        for (const trigger of this.options.triggers.unroutedTriggers()) {
            const principal = principalForStoredTrigger(trigger);
            try {
                if (trigger.type === "instruction" && trigger.payload.action === "cancel") {
                    this.scheduleCancellation(trigger);
                    continue;
                }
                if (trigger.type === "instruction" && trigger.payload.action === "resume") {
                    const recovery = "goalId" in trigger ? this.options.triggers.workerRecovery(trigger.goalId) : undefined;
                    if (recovery !== undefined && (recovery.status === "pending" || recovery.status === "resumed")) {
                        await this.routeWorkerRecoveryTrigger(trigger, principal, true);
                    }
                    continue;
                }
                if (trigger.type === "instruction" && trigger.payload.action === "continue") {
                    await this.routeContinueTrigger(trigger, true);
                    continue;
                }
                if (trigger.type === "interaction" && trigger.payload.action === "answered") {
                    const queue = "goalId" in trigger ? this.options.triggers.queueRecord(trigger.goalId) : undefined;
                    if (queue?.status === "waiting" && queue.workerId !== undefined && queue.generation !== undefined
                        && this.workers.get(queue.workerId)?.generation === queue.generation) {
                        await this.routeInteractionTrigger(trigger, principal, true);
                    }
                    continue;
                }
                if (trigger.type === "permission" && trigger.payload.action === "decided" && "replyTo" in trigger) {
                    const request = this.options.triggers.read(trigger.replyTo);
                    const queue = "goalId" in trigger ? this.options.triggers.queueRecord(trigger.goalId) : undefined;
                    if (request?.type === "permission" && request.payload.action === "requested"
                        && this.options.triggers.routeStatus(request.id) === "unrouted"
                        && queue?.status === "waiting" && queue.workerId !== undefined && queue.generation !== undefined
                        && this.workers.get(queue.workerId)?.generation === queue.generation) {
                        await this.routeActionPermissionReply(trigger, principal, true);
                    }
                }
            } catch {
                // A control event remains unrouted until its current Goal and Worker state permit application.
            }
        }
    }

    private async recoverProgress(slot: WorkerSlot, event: WorkerOfflineProgress): Promise<void> {
        if (this.options.triggers.workerClaim(slot.workerId, slot.generation) !== event.goalId) return;
        await this.recordProgress(slot, event.goalId, event.result);
    }

    private async reconcileAttachedWorker(slot: WorkerSlot, goalId: string): Promise<void> {
        if (slot.process.remoteOperationActive === true) return;
        const goal = await this.options.goals.restore(goalId);
        if (goal === undefined) return;
        if (goal.state.run.status === "created") {
            await this.advanceAndSettle(slot, goalId);
            return;
        }
        if (goal.state.run.status === "waiting") {
            const waitingFor = goal.state.run.pendingInteraction?.kind === "ask_user" ? "ask_user"
                : goal.state.run.pendingAction?.status === "awaiting_approval" ? "action_approval"
                    : goal.state.run.pendingAction?.status === "outcome_unknown" ? "action_recovery" : "blocked";
            await this.recordProgress(slot, goalId, { kind: "waiting", waitingFor });
            return;
        }
        if (goal.state.run.status === "completed" || goal.state.run.status === "failed" || goal.state.run.status === "cancelled") {
            await this.recordProgress(slot, goalId, { kind: "terminal", status: goal.state.run.status });
        }
    }

    private async advanceAndSettle(slot: WorkerSlot, goalId: string): Promise<WorkerProgress> {
        if (this.advancingGoals.get(goalId)?.slot === slot) throw new Error("Worker advance is already settling");
        const settled = slot.process.advance(goalId).then(async (progress) => {
            await this.reportProgress(slot, goalId, progress);
            return progress;
        }).finally(() => {
            if (this.advancingGoals.get(goalId)?.settled === settled) this.advancingGoals.delete(goalId);
        });
        this.advancingGoals.set(goalId, { slot, settled });
        return settled;
    }

    private reportProgress(slot: WorkerSlot, goalId: string, progress: WorkerProgress, runId?: string): Promise<void> {
        let task!: Promise<void>;
        task = this.recordProgress(slot, goalId, progress, undefined, runId).finally(() => this.progressTasks.delete(task));
        this.progressTasks.add(task);
        return task;
    }

    private async recordProgress(
        slot: WorkerSlot,
        goalId: string,
        initialProgress: WorkerProgress,
        consumedExchange?: { readonly requestTriggerId: string; readonly replyTriggerId: string },
        runId?: string,
    ): Promise<void> {
        let progress = initialProgress;
        let exchange = consumedExchange;
        for (;;) {
            await this.persistProgress(slot, goalId, progress, runId);
            if (exchange !== undefined) {
                this.options.triggers.markActionPermissionReplyRouted(exchange.requestTriggerId, exchange.replyTriggerId);
                exchange = undefined;
            }
            slot.process.acknowledgeProgress(goalId, progress);
            if (progress.kind !== "waiting" || progress.waitingFor !== "action_approval") return;
            const next = await this.autoHandleActionPermission(slot, goalId);
            if (next === undefined) return;
            progress = next.progress;
            exchange = next.exchange;
        }
    }

    private async persistProgress(slot: WorkerSlot, goalId: string, progress: WorkerProgress, runId?: string): Promise<void> {
        const queue = this.options.triggers.queueRecord(goalId);
        if (queue === undefined || queue.workerId !== slot.workerId || queue.generation !== slot.generation) {
            throw new Error("Worker progress does not match its durable Goal binding");
        }
        const goal = await this.options.goals.restore(goalId);
        if (goal === undefined) throw new Error("Worker reported progress for a missing Goal");
        if (runId !== undefined && runId !== goal.state.run.id) throw new Error("Worker cancellation progress belongs to an earlier Run");
        if (progress.kind === "waiting" && goal.state.run.status !== "waiting") throw new Error("Worker waiting report does not match the Goal snapshot");
        if (progress.kind === "terminal" && goal.state.run.status !== progress.status) throw new Error("Worker terminal report does not match the Goal snapshot");

        if (progress.kind === "waiting") {
            const triggerId = this.persistRunResponse(slot.workerId, slot.generation, goal, {
                action: "progress", runId: goal.state.run.id, status: "waiting", waitingFor: progress.waitingFor,
            });
            await this.options.triggers.markWorkerGoalStatus(this.options.owner, slot.workerId, slot.generation, goalId, "waiting");
            this.options.triggers.markRouted(triggerId);
            return;
        }
        if (progress.kind === "terminal") {
            let payload: WorkerRunResponsePayload;
            if (progress.status === "completed") {
                const answer = goal.state.messages.filter((message) => message.role === "assistant"
                    && message.runId === goal.state.run.id && message.purpose === "answer").at(-1)?.content;
                if (answer === undefined) throw new Error("Completed Goal has no persisted answer message");
                payload = { action: "completed", runId: goal.state.run.id, answer };
            } else {
                payload = { action: progress.status, runId: goal.state.run.id };
            }
            const triggerId = this.persistRunResponse(slot.workerId, slot.generation, goal, payload);
            const stopId = this.options.triggers.pendingCancellation(goalId, goal.state.run.id);
            if (stopId !== undefined) this.settleCancellationReceipt(goal, stopId);
            await this.options.triggers.markWorkerGoalStatus(this.options.owner, slot.workerId, slot.generation, goalId, "terminal");
            this.options.triggers.markRouted(triggerId);
            this.safeClearModelCallMetrics(goalId);
            slot.process.confirmTerminal(goalId);
            if (goal.definition.parentGoalId !== undefined) this.superGoalTerminalParents.add(goal.definition.parentGoalId);
            else if (goal.state.supergoalDelegation !== undefined) this.superGoalTerminalParents.add(goalId);
            void this.pump();
        }
    }

    private async reportPersistedRunningProgress(workerId: string, generation: string, goal: Goal): Promise<void> {
        if (goal.state.run.status !== "running") return;
        this.sourceWorkTriggerId(workerId, generation, goal);
        const latest = this.latestRunResponse(goal.id, goal.state.run.id);
        if (latest?.payload.action === "progress" && latest.payload.status === "running") {
            if (this.options.triggers.routeStatus(latest.id) !== "routed") this.options.triggers.markRouted(latest.id);
            return;
        }
        if (latest !== undefined && !(latest.payload.action === "progress" && latest.payload.status === "waiting")) {
            throw new Error("Running Goal snapshot follows a terminal Run response");
        }
        const triggerId = this.persistRunResponse(workerId, generation, goal, {
            action: "progress", runId: goal.state.run.id, status: "running",
        });
        this.options.triggers.markRouted(triggerId);
    }

    private latestRunResponse(goalId: string, runId: string): WorkerResponseTrigger | undefined {
        let latest: WorkerResponseTrigger | undefined;
        for (const trigger of this.options.triggers.listGoalTriggers(goalId)) {
            if (trigger.type !== "response" || trigger.payload.action === "goal_created") continue;
            if (trigger.payload.runId === runId) latest = trigger;
        }
        return latest;
    }

    private persistRunResponse(
        workerId: string,
        generation: string,
        goal: Goal,
        payload: WorkerRunResponsePayload,
    ): string {
        const replyTo = this.sourceWorkTriggerId(workerId, generation, goal);
        if (payload.runId !== goal.state.run.id) throw new Error("Run response does not match the persisted Goal Run");
        const status = payload.action === "progress" ? payload.status : payload.action;
        const identity = {
            goalId: goal.id,
            runId: goal.state.run.id,
            commitRevision: goal.state.commitRevision ?? 0,
            status,
            // 恢复后真正验证的子终态使用当前代次收据；不得复用已断开连接的身份。
            ...(goal.definition.parentGoalId === undefined || payload.action === "progress" ? {} : { workerId, generation }),
        };
        const digest = createHash("sha256").update(canonicalJson(identity)).digest("hex");
        const triggerId = `worker-run-response-${digest}`;
        const name = payload.action === "progress"
            ? payload.status === "running" ? "Goal is running" : "Goal is waiting"
            : `Goal ${payload.action}`;
        const base = {
            id: triggerId,
            name,
            type: "response" as const,
            source: { role: "worker" as const, workerId, generation },
            target: "supervisor" as const,
            goalId: goal.id,
            replyTo,
            sentAt: triggerSentAt(this.options.triggers, triggerId),
        };
        let trigger: Trigger;
        if (payload.action === "progress") {
            trigger = { ...base, payload };
        } else if (payload.action === "completed") {
            trigger = { ...base, payload };
        } else {
            trigger = { ...base, payload: { action: payload.action, runId: payload.runId } };
        }
        const existing = this.options.triggers.read(triggerId);
        if (existing === undefined) {
            receiveAuthorizedTrigger(this.options.triggers, trigger, {
                role: "worker", workerId, generation, goalId: goal.id, mayCreateGoal: false,
            });
        } else if (existing.source.role !== "worker"
            || canonicalJson({ ...existing, source: trigger.source }) !== canonicalJson(trigger)) {
            throw new Error("Worker Run response Trigger identity conflict");
        }
        return triggerId;
    }

    private sourceWorkTriggerId(workerId: string, generation: string, goal: Goal): string {
        const queue = this.options.triggers.queueRecord(goal.id);
        const replyTo = goal.definition.triggerContext?.triggerId;
        if (queue === undefined || queue.workerId !== workerId || queue.generation !== generation || queue.triggerId !== replyTo
            || replyTo === undefined) {
            throw new Error("Worker Run response has no matching queued work Trigger");
        }
        const source = this.options.triggers.read(replyTo);
        if (source?.type !== "work" || source.payload.action !== "submitted" || source.target !== "supervisor"
            || "goalId" in source || this.options.triggers.routeStatus(replyTo) !== "routed") {
            throw new Error("Worker Run response does not reference its routed source work Trigger");
        }
        return replyTo;
    }

    private async autoHandleActionPermission(
        slot: WorkerSlot,
        goalId: string,
    ): Promise<{ readonly progress: WorkerProgress; readonly exchange: { readonly requestTriggerId: string; readonly replyTriggerId: string } } | undefined> {
        const goal = await this.options.goals.restore(goalId);
        if (goal === undefined) throw new Error("Action permission target Goal snapshot is missing");
        const requestTrigger = this.ensureActionPermissionRequest(slot, goal);
        if (this.options.triggers.routeStatus(requestTrigger.id) !== "unrouted") return undefined;
        const request = decodeTriggerActionPermissionRequest(requestTrigger);

        const existingReply = this.findPendingPermissionReply(goalId, requestTrigger.id);
        if (existingReply !== undefined) {
            const reply = decodeTriggerActionPermissionReply(existingReply, requestTrigger);
            const replyPrincipal: TriggerIngressPrincipal = existingReply.source.role === "external"
                ? { role: "external", externalId: existingReply.source.externalId, mayCreateGoal: false, goalIds: [goalId] }
                : { role: "supervisor", mayCreateGoal: false, goalIds: [goalId] };
            const route = await this.dispatchPermissionReply(existingReply, replyPrincipal, reply, true);
            return route.kind === "settled" ? undefined : {
                progress: route.progress,
                exchange: { requestTriggerId: request.requestId, replyTriggerId: existingReply.id },
            };
        }

        const workTriggerId = this.sourceWorkTriggerId(slot.workerId, slot.generation, goal);
        const advice = await decideWorkerActionPermission({
            goal,
            manualGoal: this.options.triggers.goalOrigin(workTriggerId) === "web-manual",
            workspaceRoot: goal.definition.triggerContext?.authorization.workspace.executionRoot ?? this.options.cwd,
            readProfile: this.options.readPermissionProfile,
        });
        if (advice.kind === "pending") return undefined;
        const decision = advice.decision;
        const replyIdentity = { requestId: request.requestId, decision };
        const digest = createHash("sha256").update(canonicalJson(replyIdentity)).digest("hex");
        const replyTriggerId = `worker-permission-reply-${digest}`;
        const base = {
            id: replyTriggerId,
            name: decision.kind === "approve" ? "Approve Action" : "Reject Action",
            type: "permission" as const,
            source: { role: "supervisor" as const },
            target: "worker" as const,
            goalId,
            replyTo: requestTrigger.id,
            sentAt: triggerSentAt(this.options.triggers, replyTriggerId),
        };
        const replyTrigger: Trigger = decision.kind === "approve"
            ? { ...base, payload: { action: "decided", decision: "approve", scope: "action" } }
            : { ...base, payload: { action: "decided", decision: "reject", scope: "action", reason: decision.reason } };
        const reply = decodeTriggerActionPermissionReply(replyTrigger, requestTrigger);
        const principal: TriggerIngressPrincipal = { role: "supervisor", mayCreateGoal: false, goalIds: [goalId] };
        const route = await this.dispatchPermissionReply(replyTrigger, principal, reply);
        return route.kind === "settled" ? undefined : {
            progress: route.progress,
            exchange: { requestTriggerId: request.requestId, replyTriggerId: replyTrigger.id },
        };
    }

    private ensureActionPermissionRequest(slot: WorkerSlot, goal: Goal): Trigger {
        const view = projectInteractionView(goal);
        if (view?.kind !== "action_approval" || goal.state.run.pendingAction?.status !== "awaiting_approval") {
            throw new Error("Worker reported Action approval without a matching persisted wait");
        }
        const commitRevision = goal.state.commitRevision ?? 0;
        const identity = {
            workerId: slot.workerId,
            generation: slot.generation,
            goalId: goal.id,
            runId: view.runId,
            actionId: view.actionId,
            interactionId: view.interactionId,
            commitRevision,
        };
        const digest = createHash("sha256").update(canonicalJson(identity)).digest("hex");
        const requestId = `worker-permission-request-${digest}`;
        const trigger: Trigger = {
            id: requestId,
            name: "Action approval requested",
            type: "permission",
            source: { role: "worker", workerId: slot.workerId, generation: slot.generation },
            target: "supervisor",
            goalId: goal.id,
            payload: {
                action: "requested",
                runId: view.runId,
                actionId: view.actionId,
                interactionId: view.interactionId,
                commitRevision,
            },
            sentAt: triggerSentAt(this.options.triggers, requestId),
        };
        const existing = this.options.triggers.read(requestId);
        if (existing !== undefined) {
            if (canonicalJson(existing) !== canonicalJson(trigger)) throw new Error("Action permission request Trigger identity conflict");
            return existing;
        }
        return receiveAuthorizedTrigger(this.options.triggers, trigger, {
            role: "worker",
            workerId: slot.workerId,
            generation: slot.generation,
            goalId: goal.id,
            mayCreateGoal: false,
        });
    }

    private findPendingPermissionReply(goalId: string, requestTriggerId: string): Trigger | undefined {
        const request = this.options.triggers.read(requestTriggerId);
        if (request === undefined) return undefined;
        return this.options.triggers.listGoalTriggers(goalId).find((trigger) => {
            return this.options.triggers.routeStatus(trigger.id) === "unrouted"
                && trigger.type === "permission" && trigger.payload.action === "decided"
                && "replyTo" in trigger && trigger.replyTo === request.id;
        });
    }

    private async dispatchPermissionReply(
        trigger: Trigger,
        principal: TriggerIngressPrincipal,
        reply: TriggerActionPermissionReply,
        alreadyReceived = false,
    ): Promise<
        | { readonly kind: "settled"; readonly progress: WorkerProgress }
        | { readonly kind: "routed"; readonly slot: WorkerSlot; readonly goalId: string; readonly progress: WorkerProgress }
    > {
        const goalId = "goalId" in trigger ? trigger.goalId : undefined;
        if (goalId === undefined || (principal.role !== "user" && principal.role !== "external" && principal.role !== "supervisor")
            || !principal.goalIds.includes(goalId) || !triggerActorMatchesPrincipal(trigger.source, principal.role)) {
            throw new Error("Permission reply source or Goal authorization is invalid");
        }
        const requestTrigger = this.options.triggers.read(reply.requestId);
        if (requestTrigger === undefined || !("goalId" in requestTrigger) || requestTrigger.goalId !== goalId
            || requestTrigger.type !== "permission" || requestTrigger.payload.action !== "requested"
            || requestTrigger.source.role !== "worker") {
            throw new Error("Permission reply does not reference a stored Worker request");
        }
        const request = decodeTriggerActionPermissionRequest(requestTrigger);
        const verifiedReply = decodeTriggerActionPermissionReply(trigger, requestTrigger);
        if (canonicalJson(verifiedReply) !== canonicalJson(reply)
            || reply.requestId !== request.requestId || reply.runId !== request.runId || reply.actionId !== request.actionId
            || reply.interactionId !== request.interactionId || reply.commitRevision !== request.commitRevision) {
            throw new Error("Permission reply identity does not match its Worker request");
        }

        const requestRouteStatus = this.options.triggers.routeStatus(requestTrigger.id);
        if (requestRouteStatus !== "unrouted") throw new Error("Permission request has already been routed");
        if (alreadyReceived) {
            const existing = this.options.triggers.read(trigger.id);
            if (existing === undefined || canonicalJson(existing) !== canonicalJson(trigger)) {
                throw new Error("Stored permission reply Trigger identity changed");
            }
        } else {
            receiveAuthorizedTrigger(this.options.triggers, trigger, principal);
        }
        const routeStatus = this.options.triggers.routeStatus(trigger.id);
        if (routeStatus === "routed") return { kind: "settled", progress: await this.currentProgress(goalId) };
        if (routeStatus !== "unrouted") throw new Error("Permission reply Trigger was not persisted");

        const queue = this.options.triggers.queueRecord(goalId);
        if (queue?.workerId !== reply.workerId || queue.generation !== reply.generation || queue.status !== "waiting") {
            throw new Error("Permission reply targets an old or inactive Worker generation");
        }
        const slot = this.workers.get(reply.workerId);
        if (slot === undefined || slot.generation !== reply.generation || slot.process.assignedGoalId !== goalId) {
            this.options.triggers.recordActionPermissionFailure(reply.requestId, "worker-unavailable");
            throw new Error("Permission target Worker is unavailable");
        }
        const goal = await this.options.goals.restore(goalId);
        if (goal === undefined || goal.state.run.id !== reply.runId || goal.state.run.status !== "waiting"
            || (goal.state.commitRevision ?? 0) !== reply.commitRevision
            || goal.state.run.pendingAction?.status !== "awaiting_approval"
            || goal.state.run.pendingAction.action.actionId !== reply.actionId
            || projectInteractionView(goal)?.interactionId !== reply.interactionId) {
            throw new Error("Permission reply is stale for the current Goal wait");
        }
        const competingReply = this.options.triggers.listGoalTriggers(goalId).find((candidate) => {
            return candidate.id !== trigger.id && this.options.triggers.routeStatus(candidate.id) === "unrouted"
                && candidate.type === "permission" && candidate.payload.action === "decided"
                && "replyTo" in candidate && candidate.replyTo === requestTrigger.id;
        });
        if (competingReply !== undefined) throw new Error("Another permission reply already owns this request");

        let progress: WorkerProgress;
        try {
            progress = await slot.process.respondActionPermission(trigger);
        } catch (error) {
            this.options.triggers.recordActionPermissionFailure(reply.requestId, "worker-unavailable");
            throw error;
        }
        const updated = await this.options.goals.restore(goalId);
        if (updated === undefined || updated.state.run.id !== reply.runId) {
            this.options.triggers.recordActionPermissionFailure(reply.requestId, "reply-rejected");
            throw new Error("Worker reply did not produce a current Goal snapshot");
        }
        const stillWaitingForAction = updated.state.run.status === "waiting"
            && updated.state.run.pendingAction?.status === "awaiting_approval"
            && updated.state.run.pendingAction.action.actionId === reply.actionId;
        if (stillWaitingForAction) {
            this.options.triggers.recordActionPermissionFailure(reply.requestId, "reply-rejected");
            throw new Error("Worker Runtime did not accept the permission reply");
        }
        if (progress.kind === "rejected" && (updated.state.run.status === "completed"
            || updated.state.run.status === "failed" || updated.state.run.status === "cancelled")) {
            progress = { kind: "terminal", status: updated.state.run.status };
        }
        return { kind: "routed", slot, goalId, progress };
    }

    private async currentProgress(goalId: string): Promise<WorkerProgress> {
        const goal = await this.options.goals.restore(goalId);
        if (goal === undefined) throw new Error("Permission target Goal is missing");
        if (goal.state.run.status === "completed" || goal.state.run.status === "failed" || goal.state.run.status === "cancelled") {
            return { kind: "terminal", status: goal.state.run.status };
        }
        if (goal.state.run.status === "waiting") {
            const view = projectInteractionView(goal);
            const waitingFor = view?.kind === "action_approval" ? "action_approval"
                : view?.kind === "action_recovery" ? "action_recovery"
                    : view?.kind === "question" ? "ask_user" : "blocked";
            return { kind: "waiting", waitingFor };
        }
        return { kind: "rejected", code: "GOAL_NOT_SETTLED", message: "Goal has not reached a stable wait or terminal state" };
    }

    private async currentTerminalProgress(goalId: string): Promise<WorkerProgress> {
        const goal = await this.options.goals.restore(goalId);
        if (goal === undefined) throw new Error("Cancellation target snapshot is missing");
        const status = goal.state.run.status;
        if (status === "completed" || status === "failed" || status === "cancelled") return { kind: "terminal", status };
        return { kind: "rejected", code: "GOAL_NOT_TERMINAL", message: "Goal has not reached a terminal state" };
    }
}

function interactionLocalId(goal: Goal): string | undefined {
    const action = goal.state.run.pendingAction;
    if (action !== undefined) return action.action.actionId;
    return goal.state.run.pendingInteraction?.requestId;
}

function triggerSentAt(triggers: TriggerStore, triggerId: string): string {
    return triggers.read(triggerId)?.sentAt ?? new Date().toISOString();
}

function hasAppliedCancellation(goal: Goal, runId: string, inputId: string): boolean {
    const record = findSessionInputRecord(goal, inputId);
    return (record?.kind === "interrupt" && record.appliedRunId === runId)
        || (goal.state.run.id === runId && goal.state.run.interruption?.requestId === inputId);
}

function principalForStoredTrigger(trigger: Trigger): TriggerIngressPrincipal {
    const goalIds = "goalId" in trigger ? [trigger.goalId] : [];
    switch (trigger.source.role) {
        case "external":
            return { role: "external", externalId: trigger.source.externalId, mayCreateGoal: false, goalIds };
        case "worker":
            return {
                role: "worker",
                workerId: trigger.source.workerId,
                generation: trigger.source.generation,
                ...("goalId" in trigger ? { goalId: trigger.goalId } : {}),
                mayCreateGoal: false,
            };
        case "supervisor":
            return { role: "supervisor", mayCreateGoal: false, goalIds };
    }
}

function assertStoredUnroutedTrigger(triggers: TriggerStore, trigger: Trigger): void {
    const stored = triggers.read(trigger.id);
    if (stored === undefined || triggers.routeStatus(trigger.id) !== "unrouted"
        || canonicalJson(stored) !== canonicalJson(trigger)) {
        throw new Error("Stored Trigger is missing, routed, or has changed");
    }
}

function triggerActorMatchesPrincipal(source: Trigger["source"], role: TriggerIngressPrincipal["role"]): boolean {
    return source.role === (role === "user" ? "external" : role);
}

function assertContinuationTrigger(trigger: Trigger): ContinuationTrigger {
    if (trigger.type !== "instruction" || !("goalId" in trigger) || !("replyTo" in trigger)) {
        throw new Error("Continuation requires a Goal-bound instruction Trigger");
    }
    const payload = trigger.payload;
    if (payload.action !== "continue" || trigger.target !== "supervisor") {
        throw new Error("Continuation requires a Supervisor-targeted instruction.continue Trigger");
    }
    return { ...trigger, payload };
}

type ContinuationTrigger = Extract<Trigger, { readonly payload: { readonly action: "continue" } }>;

function isTerminalRunStatus(status: string): boolean {
    return status === "completed" || status === "failed" || status === "cancelled";
}
