import { randomUUID } from "node:crypto";

import type { AgentProfile } from "./agent-profile";
import { isRunEnded } from "./domain";
import type { SpecDraftChecker } from "./spec-writing";
import type { GoalModelSelection, Goal, JsonValue, RunEndStatus, RunRef } from "./domain";
import type { GoalStore } from "./goal-store";
import type { ExecutionControl } from "../../execution-control/src/index";
import type { ContextCompactionCommandOutcome } from "./runner";
import type { GoalCoordinator } from "./goal-coordinator";
import type { GoalProtocolValidator } from "./domain";
import {
    createGoalCheckpoint,
    type CreateGoalResult,
    type RunIdGenerator,
} from "./launcher";
import {
    Session,
    projectGoalSessionState,
    type SessionInputConsumptionResult,
    type GoalSessionState,
    type SessionHandlePort,
    type SessionManagerErrorCode,
} from "./session";
import { SessionInputAdmission, type SessionInputAdmissionDependencies } from "./session-admission";
import {
    queryGoalMessages,
    readGoalMessageBody,
    type SessionMessageBodyResult,
    type SessionMessageListResult,
    type SessionMessageQuery,
} from "./session-message-query";
import {
    projectInteractionView,
    readInteractionDetail,
    type GoalInteractionView,
    type InteractionDetailResult,
    type InteractionViewRef,
} from "./interaction-view";
import {
    handlerNameFor,
    type InteractionHandlerAttachOptions,
    type InteractionHandlerAttachResult,
    type InteractionHandlerFailure,
    type InteractionHandlerHandle,
    type SessionInteractionHandlers,
} from "./interaction-handlers";
import type { GoalUserAction } from "./goal-coordinator";
import type {
    ActionApprovalReviewResult,
    ActionApprovalScope,
} from "./action-approval";
import {
    computeSessionInputDigest,
    findSessionInputRecord,
    nextSessionInputSequence,
    pauseQueuedMessagesForTerminalRun,
    SessionInputAdmissionError,
    toSessionInputReceipt,
    validateSessionInputShape,
    type SessionInputDigest,
    type SessionInputReceipt,
    type SessionInputRecord,
    type SessionInput,
    type SessionInputAdmissionResult,
    type SessionInteractionResponse,
    type SessionInputQueryResult,
} from "./session-input";
import { withGoalMutationGate } from "./goal-mutation-gate";
import {
    GoalRevisionMonitor,
    GoalSessionStream,
    SESSION_INPUT_RESULT_KIND,
    type SessionOutputStream,
} from "./session-stream";
import {
    InMemoryExecutionStreamPublisher,
    type ExecutionStreamPublisher,
    type StreamJsonValue,
} from "../../execution-stream/src/index";
import type {
    DiagnosticTraceSink,
    TrajectoryStore,
} from "./trajectory";
import type { TrajectoryCheckpointCommitterPort } from "./trajectory-checkpoint-committer";

/**
 * 创建长期 Session 的请求。
 *
 * @remarks
 * `goalId` 与 `inputId` 由调用方提供并长期保存：相同身份与载荷的重试必须
 * 关联同一 Goal，不得生成新的 Goal 或重复首条消息。`content` 同时作为 Goal
 * 的冻结 intent 和首条真实用户消息。
 *
 * @example
 * ```ts
 * const request: SessionCreateRequest = {
 *   goalId: "goal-1",
 *   inputId: "input-1",
 *   content: "实现恢复能力",
 * };
 * ```
 */
export interface SessionCreateRequest {
    /** 稳定 Goal 标识。 */
    readonly goalId: string;
    /** 首条输入的稳定身份。 */
    readonly inputId: string;
    /** 非空首条文本。 */
    readonly content: string;
    /** 非负 Step 上限；`0` 或省略表示无限。 */
    readonly maxSteps?: number | undefined;
    /** 正整数累计模型请求上限；省略表示不限制。 */
    readonly maxModelRequests?: number | undefined;
    /** 正整数 Runtime 活跃执行时间上限（毫秒）；省略表示不限制。 */
    readonly timeoutMs?: number | undefined;
    /**
     * 首个 Run 使用的模型选择。
     *
     * @remarks 省略时使用装配提供的默认选择；装配未提供默认选择时使用
     * Domain 的基准选择，由执行前的绑定核验决定是否可服务。
     */
    readonly modelSelection?: GoalModelSelection | undefined;
}

/**
 * 把会话交互回答映射为既有 Coordinator 用户操作；不改变安全与授权规则。
 *
 * @remarks 批准类决定携带会话输入身份，作为持续授权的稳定批准身份；同一输入重试
 * 复用同一条暂存授权，不同输入对应不同决定。
 */
function toGoalUserAction(
    response: SessionInteractionResponse,
    requestId: string,
    approvalInputId?: string,
): GoalUserAction {
    switch (response.kind) {
        case "answer_ask_user":
            return { kind: "answer_ask_user", requestId, answers: response.answers };
        case "reply_to_question":
            return { kind: "reply_to_question", requestId, content: response.content };
        case "skip_question":
            return { kind: "skip_question", requestId };
        case "approve_action":
            return {
                kind: "approve_action",
                actionId: response.actionId,
                ...(response.scope === undefined ? {} : { scope: response.scope }),
                ...(approvalInputId === undefined ? {} : { approvalInputId }),
            };
        case "approve_action_revision":
            return {
                kind: "approve_action_revision",
                actionId: response.actionId,
                input: response.input,
                reviewRef: response.reviewRef,
                ...(response.scope === undefined ? {} : { scope: response.scope }),
                ...(approvalInputId === undefined ? {} : { approvalInputId }),
            };
        case "retry_unknown_action":
            return {
                kind: "retry_unknown_action",
                actionId: response.actionId,
                recoveryRef: response.recoveryRef,
            };
        case "decline_unknown_action_retry":
            return {
                kind: "decline_unknown_action_retry",
                actionId: response.actionId,
                recoveryRef: response.recoveryRef,
                reason: response.reason,
            };
        case "reject_action":
            return { kind: "reject_action", actionId: response.actionId, reason: response.reason };
    }
}

/** 交互视图的等待身份：问答用 requestId，Action 用 actionId。 */
function interactionLocalId(view: GoalInteractionView): string {
    return view.kind === "question"
        ? view.requestId
        : view.actionId;
}

/** 把收据投影为可发布的 JSON 对象；不包含队列正文或隐藏推理。 */
function serializeReceipt(receipt: SessionInputReceipt): Record<string, StreamJsonValue> {
    return {
        goalId: receipt.goalId,
        inputId: receipt.inputId,
        kind: receipt.kind,
        digest: receipt.digest,
        sequence: receipt.sequence,
        status: receipt.status,
        admittedAtRevision: receipt.admittedAtRevision,
        ...(receipt.targetRunId === undefined ? {} : { targetRunId: receipt.targetRunId }),
        ...(receipt.appliedRunId === undefined ? {} : { appliedRunId: receipt.appliedRunId }),
        ...(receipt.messageIndex === undefined ? {} : { messageIndex: receipt.messageIndex }),
    };
}

/**
 * 有界关闭未能在期限内结算自有工作时抛出的类型化错误。
 *
 * @remarks 错误保留仍未结算的 Goal 身份；调用方不能把该错误报告为安全关闭，
 * 也不能立即重用同一存储。
 *
 * @example
 * ```ts
 * try { await sessions.close({ timeoutMs: 1000 }); } catch (error) {
 *   if (error instanceof SessionManagerCloseError) console.error(error.unsettledGoalIds);
 * }
 * ```
 */
export class SessionManagerCloseError extends Error {
    readonly code = "SESSION_MANAGER_CLOSE_TIMEOUT" as const;

    constructor(readonly unsettledGoalIds: readonly string[]) {
        super(`Session manager close timed out with unsettled work: ${unsettledGoalIds.join(", ") || "none"}`);
        this.name = "SessionManagerCloseError";
    }
}

/** 一次推进受理取得的名额所有权。 */
type PromotionClaim =
    | { readonly kind: "acquired"; readonly token: object }
    | { readonly kind: "shared" }
    | { readonly kind: "busy" }
    | { readonly kind: "closed" };

/** 停止消费用的可等待信号。 */
const STOPPED = Symbol("stopped");

/** 一个 Goal 的自动处理器连接状态；同一 Goal 同时只允许一个自动所有者。 */
interface SessionInteractionAttachment {
    readonly goalId: string;
    readonly handlers: SessionInteractionHandlers;
    readonly onFailure: ((failure: InteractionHandlerFailure) => void) | undefined;
    /** 连接之前已经存在的等待身份；不会被自动回答。 */
    readonly baselineInteractionId: string | undefined;
    /**
     * 是否已经建立一致基线。
     *
     * @remarks 建立前不启动宿主函数：否则初始读取在途时到达的通知会把连接之前的
     * 历史等待当成新请求自动回答。读取失败时保持未就绪，基线与空历史严格区分。
     */
    baselineReady: boolean;
    /** 已经启动过处理的交互身份；同一请求至多启动一次调用。 */
    readonly invoked: Set<string>;
    /** 本地在途调用与其交互身份。 */
    readonly pending: Map<AbortController, string>;
    /** 宿主显式恢复后允许投递的历史等待身份。 */
    readonly unlocked: Set<string>;
    detached: boolean;
    unsubscribe: () => void;
    /** 幂等释放该连接并中止在途调用。 */
    detach: () => void;
}

function deferredSignal(): { readonly promise: typeof STOPPED extends never ? never : Promise<typeof STOPPED>; resolve: () => void } {
    let resolve!: () => void;
    const promise = new Promise<typeof STOPPED>((done) => {
        resolve = () => done(STOPPED);
    });
    return { promise, resolve };
}

/** 创建或连接 Session 的结果。 */
export type SessionCreateResult =
    | {
        readonly ok: true;
        readonly existing: boolean;
        readonly session: Session;
        readonly receipt: SessionInputReceipt;
    }
    | {
        readonly ok: false;
        readonly error: { readonly code: SessionManagerErrorCode; readonly message: string };
    };

/**
 * 单消息封装的调用结果。
 *
 * @remarks `ok: true` 在指定 Run 到达等待或终态后返回真实结果与可恢复身份；
 * 等待交互时立即返回可恢复身份，不永久挂起等待尚未实现的回答。封装只创建并
 * 释放自己的订阅，不关闭借用的实例。
 *
 * @example
 * ```ts
 * const result = await sessions.query(request);
 * if (result.ok) console.log(result.outcome);
 * ```
 */
export type SessionQueryResult =
    | {
        readonly ok: true;
        readonly session: Session;
        readonly receipt: SessionInputReceipt;
        readonly runId: string;
        readonly outcome: RunEndStatus | "waiting";
        readonly state: GoalSessionState;
    }
    | {
        readonly ok: false;
        readonly error: { readonly code: SessionManagerErrorCode | "QUERY_FAILED"; readonly message: string };
    };

/** 只读连接已有 Goal 的结果。 */
export type SessionOpenResult =
    | {
        readonly ok: true;
        readonly session: Session;
        readonly state: GoalSessionState;
    }
    | {
        readonly ok: false;
        readonly error: { readonly code: SessionManagerErrorCode; readonly message: string };
    };

/**
 * 创建 {@link SessionManager} 所需依赖。
 *
 * @remarks
 * `store`、`committer` 与 `coordinator` 必须与执行链共享同一实例，会话受理才能
 * 与 Runner、Coordinator 的提交按 Goal 线性化。构造不产生 I/O，也不拥有这些
 * Port 的生命周期。
 *
 * @example
 * ```ts
 * const sessions = new SessionManager({ store, committer, coordinator, agentDefinition, runIdGenerator });
 * ```
 */
export interface SessionManagerDependencies {
    /** 最新 Goal 快照存储。 */
    readonly store: GoalStore;
    /** 与执行链共享的 Trajectory/Snapshot 提交器。 */
    readonly committer: TrajectoryCheckpointCommitterPort;
    /** 运行 created/running Run 的调度入口与后继 Run 创建入口。 */
    readonly coordinator: Pick<
        GoalCoordinator,
        | "advance"
        | "continue"
        | "steer"
        | "interrupt"
        | "resume"
        | "resumeForSession"
        | "retryModelStage"
        | "scheduleAuthorizedAction"
        | "reviewActionApproval"
    >;
    /**
     * 用户命令触发的上下文整理入口。
     *
     * @remarks 省略时 `/compact` 以 `CONTEXT_COMPACTION_UNAVAILABLE` 拒绝。
     */
    readonly compactContext?: ((ref: RunRef, control?: ExecutionControl) => Promise<ContextCompactionCommandOutcome>) | undefined;
    /** 宿主唯一的新 Goal 定义；连接和恢复只读旧快照。 */
    readonly agentDefinition: AgentProfile;
    /** 新 Run 身份生成器。 */
    readonly runIdGenerator: RunIdGenerator;
    /** 可选的 Prompt/Memory 协议校验器。 */
    readonly protocolValidator?: GoalProtocolValidator | undefined;
    /** 可选 Domain Event 追加与 Snapshot 边界读取端口。 */
    readonly trajectoryStore?: TrajectoryStore | undefined;
    /** 可选诊断记录边界。 */
    readonly traceSink?: DiagnosticTraceSink | undefined;
    /**
     * 后台执行任务的追踪边界。
     *
     * @remarks 生命周期实现应在关闭时等待已受理任务；省略时由本实例在
     * `waitForIdle()` 中自行等待并观察异常。
     */
    readonly trackBackgroundTask?: ((label: string, task: Promise<void>) => void) | undefined;
    /** 可选日志端口；只用于观察后台执行异常。 */
    readonly onBackgroundFailure?: ((goalId: string, error: unknown) => void) | undefined;
    /**
     * 可选的固定上游草案校验器。
     *
     * @remarks 省略时 `spec` 输入以 `SPEC_CHECKER_UNAVAILABLE` 拒绝。
     */
    readonly specDraftChecker?: SpecDraftChecker | undefined;
    /** 与执行链共享的实时事件发布端口；省略时输出流只依赖快照同步。 */
    readonly executionStream?: ExecutionStreamPublisher | undefined;
    /**
     * 提交核对任务的定时器边界；省略时使用进程定时器。
     *
     * @remarks 用于测试注入 fake clock；生产保持不超过一秒的核对间隔。
     */
    readonly resyncIntervalMs?: number | undefined;
    /** 定时器实现；省略时使用进程 `setInterval`/`clearInterval`。 */
    readonly setInterval?: ((handler: () => void, timeout: number) => unknown) | undefined;
    readonly clearInterval?: ((handle: unknown) => void) | undefined;
    /**
     * 新 Run 启动前按最新 Goal 对齐模型 Binding。
     *
     * @remarks
     * 每次推进或创建后继 Run 前以最新快照的 `modelSelection` 调用一次，避免继承
     * 另一个 Goal 的进程绑定；省略时不改变 Binding。Goal 尚未绑定工作模型时以
     * `undefined` 调用，由装配决定是否拒绝推进。
     */
    readonly alignModelBinding?: ((selection: GoalModelSelection | undefined) => void) | undefined;
    /**
     * 创建 Session 时未显式指定模型选择所用的默认选择。
     *
     * @remarks 由装配提供本进程真正可服务的默认选择；省略时沿用 Domain 基准。
     */
    readonly defaultModelSelection?: GoalModelSelection | undefined;
}

/**
 * 拥有单活动 Goal 名额、后台执行与 Goal 句柄的 Runtime 会话所有者。
 *
 * @remarks
 * `create` 在按 Goal 的 mutation Gate 内校对存在性、首条输入身份并提交首 Run、首条用户消息
 * 与受理收据，再返回句柄并以被追踪的后台任务推进首个 Run：返回不等待 Run 完成，
 * 首次保存失败不会调用模型或工具。同一 Goal 的并发首次创建只有一方提交首 Run。
 * `open` 只做只读连接，不推进、不消费队列。一个实例同时只运行一个 Goal：其他 Goal 的
 * 执行与输入受理返回 `BUSY`，不会进入全局调度队列；关闭开始后不再接受新推进。
 *
 * 交互回答与 blocked 恢复的等待解除、用户正文和收据在同一次 Snapshot 提交中生效，
 * 因而调用方可在下一轮模型或工具仍挂起时查询收据；后续推进作为独立的后台任务登记，
 * 可被关闭结算定位。
 *
 * 后台任务异常被观察并保留真实恢复状态（Run 保持 `created`／`running`，
 * `read()` 报告 `needsRecovery`），不会形成未处理的 Promise rejection。模型与
 * 工具等待期间不持有 Goal 短提交边界，因此活动 Goal 的输入、读取与控制不被
 * 长调用阻塞。
 *
 * @example
 * ```ts
 * const sessions = new SessionManager({ store, committer, coordinator, agentDefinition, runIdGenerator });
 * const created = await sessions.create({ goalId: "goal-1", inputId: "input-1", content: "开始" });
 * ```
 */
export class SessionManager implements SessionHandlePort {
    private readonly store: GoalStore;
    private readonly committer: TrajectoryCheckpointCommitterPort;
    private readonly coordinator: Pick<
        GoalCoordinator,
        | "advance"
        | "continue"
        | "steer"
        | "interrupt"
        | "resume"
        | "resumeForSession"
        | "retryModelStage"
        | "scheduleAuthorizedAction"
        | "reviewActionApproval"
    >;
    private readonly agentDefinition: AgentProfile;
    private readonly runIdGenerator: RunIdGenerator;
    private readonly protocolValidator: GoalProtocolValidator | undefined;
    private readonly trajectoryStore: TrajectoryStore | undefined;
    private readonly traceSink: DiagnosticTraceSink | undefined;
    private readonly trackBackgroundTask: ((label: string, task: Promise<void>) => void) | undefined;
    private readonly onBackgroundFailure: ((goalId: string, error: unknown) => void) | undefined;
    private readonly specDraftChecker: SpecDraftChecker | undefined;
    private readonly alignModelBinding: ((selection: GoalModelSelection | undefined) => void) | undefined;
    private readonly defaultModelSelection: GoalModelSelection | undefined;
    private readonly executionStream: ExecutionStreamPublisher | undefined;
    private readonly revisionMonitor: GoalRevisionMonitor;
    private readonly sessionStreams = new Map<string, Set<GoalSessionStream>>();
    private readonly sessionConsumers = new Map<string, Set<{ readonly stopped: boolean; stop: () => void }>>();
    private readonly interactionAttachments = new Map<string, SessionInteractionAttachment>();
    private readonly pendingWakes = new Set<string>();
    private readonly admission: SessionInputAdmission;
    private readonly compactContext: SessionManagerDependencies["compactContext"];
    private readonly executions = new Map<string, Promise<void>>();
    private readonly backgroundTasks = new Set<Promise<void>>();
    private readonly explicitContinuations = new Set<string>();
    private readonly pendingPromotions = new Map<Promise<void>, string>();
    /** 已提交但尚未被后台执行消费的一次性执行授权。 */
    private readonly pendingAuthorizations = new Map<string, { readonly runId: string; readonly authorizedActionId: string }>();
    private activeGoalId: string | undefined;
    private promotionToken: object | undefined;
    private closing = false;

    /** @param dependencies - Store、提交器、Coordinator、Profile 与身份生成器。 */
    constructor(dependencies: SessionManagerDependencies) {
        this.store = dependencies.store;
        this.committer = dependencies.committer;
        this.coordinator = dependencies.coordinator;
        this.agentDefinition = dependencies.agentDefinition;
        this.runIdGenerator = dependencies.runIdGenerator;
        this.protocolValidator = dependencies.protocolValidator;
        this.trajectoryStore = dependencies.trajectoryStore;
        this.traceSink = dependencies.traceSink;
        this.trackBackgroundTask = dependencies.trackBackgroundTask;
        this.onBackgroundFailure = dependencies.onBackgroundFailure;
        this.specDraftChecker = dependencies.specDraftChecker;
        this.alignModelBinding = dependencies.alignModelBinding;
        this.defaultModelSelection = dependencies.defaultModelSelection;
        this.executionStream = dependencies.executionStream;
        const readRevision = this.store.readRevision?.bind(this.store);
        this.revisionMonitor = new GoalRevisionMonitor({
            readGoal: (goalId) => this.store.restore(goalId),
            ...(readRevision === undefined ? {} : { readRevision }),
            ...(dependencies.resyncIntervalMs === undefined ? {} : { intervalMs: dependencies.resyncIntervalMs }),
            ...(dependencies.setInterval === undefined ? {} : { setInterval: dependencies.setInterval }),
            ...(dependencies.clearInterval === undefined ? {} : { clearInterval: dependencies.clearInterval }),
            onError: (goalId, error) => this.onBackgroundFailure?.(goalId, error),
        });
        const admissionDependencies: SessionInputAdmissionDependencies = {
            store: this.store,
            committer: this.committer,
            onAdmitted: (goalId, input) => this.wakeAfterAdmission(goalId, input),
        };
        this.admission = new SessionInputAdmission(admissionDependencies);
        this.compactContext = dependencies.compactContext;
    }

    /** 当前实例活动执行名额的持有 Goal；空闲时为 `undefined`。 */
    get activeGoal(): string | undefined {
        return this.activeGoalId;
    }

    /**
     * 创建或连接一个长期 Session。
     *
     * @remarks
     * 首次创建在按 Goal 的短提交边界内判定存在性并冻结首条输入身份；并发请求只有
     * 一方提交首 Run。已存在 Goal 的连接以 Goal ID、首个 `inputId` 与规范化正文摘要
     * 核对创建身份：同身份同载荷返回原收据，其余返回 `INPUT_CONFLICT`。连接与重试
     * 都不推进 Run，重建实例后仍需显式恢复才能继续推进。
     *
     * @param request - 稳定 Goal／输入身份、首条文本与执行配置。
     * @param control - 当前创建调用共享的中止控制。
     * @returns 已持久化受理的句柄与首条收据，或稳定业务失败。
     * @throws 首次保存或 Trajectory 依赖失败时传播原始异常；调用方必须使用原
     *   身份查询或重试。
     * @example
     * ```ts
     * const created = await sessions.create(request);
     * ```
     */
    async create(
        request: SessionCreateRequest,
        control?: Parameters<typeof createGoalCheckpoint>[2],
    ): Promise<SessionCreateResult> {
        if ("profileId" in request) {
            return this.failure("INVALID_INPUT", "Agent profile selection is no longer supported");
        }

        const shape = validateSessionInputShape({
            kind: "message",
            inputId: request.inputId,
            content: request.content,
        });
        if (shape !== undefined) {
            return this.failure("INVALID_INPUT", shape.message);
        }

        const effectiveSelection = request.modelSelection ?? this.defaultModelSelection;
        const outcome = await withGoalMutationGate(this.store, request.goalId, async () => {
            const latest = await this.store.restore(request.goalId);
            if (latest !== undefined) return { kind: "existing" as const, goal: latest };
            if (this.closing) return { kind: "closed" as const };
            if (this.activeGoalId !== undefined && this.activeGoalId !== request.goalId) {
                return { kind: "busy" as const, owner: this.activeGoalId };
            }

            // 首次创建在本边界内占用名额并提交首 Run：并发的同 Goal 创建只有一方成功。
            const reserved = this.activeGoalId === undefined;
            if (reserved) this.activeGoalId = request.goalId;
            let created: CreateGoalResult;
            try {
                created = await createGoalCheckpoint(
                    {
                        goalId: request.goalId,
                        intent: request.content,
                        ...(request.maxSteps === undefined ? {} : { maxSteps: request.maxSteps }),
                        ...(request.maxModelRequests === undefined ? {} : { maxModelRequests: request.maxModelRequests }),
                        ...(request.timeoutMs === undefined ? {} : { timeoutMs: request.timeoutMs }),
                        ...(effectiveSelection === undefined
                            ? {}
                            : { modelSelection: effectiveSelection }),
                        firstInput: {
                            inputId: request.inputId,
                            digest: computeSessionInputDigest({
                                kind: "message",
                                inputId: request.inputId,
                                content: request.content,
                            }),
                        },
                    },
                    {
                        agentDefinition: this.agentDefinition,
                        runIdGenerator: this.runIdGenerator,
                        store: this.store,
                        coordinator: this.coordinator,
                        ...(this.protocolValidator === undefined
                            ? {}
                            : { protocolValidator: this.protocolValidator }),
                        ...(this.trajectoryStore === undefined
                            ? {}
                            : { trajectoryStore: this.trajectoryStore }),
                        ...(this.traceSink === undefined ? {} : { traceSink: this.traceSink }),
                    },
                    control,
                );
            } catch (error) {
                if (reserved) this.activeGoalId = undefined;
                throw error;
            }

            if (!created.ok) {
                if (reserved) this.activeGoalId = undefined;
                return { kind: "rejected" as const, created };
            }
            return { kind: "created" as const, created };
        });

        switch (outcome.kind) {
            case "closed":
                return this.failure(
                    "BUSY",
                    "The session manager is closing and no longer admits new execution",
                );
            case "busy":
                return this.failure(
                    "BUSY",
                    `Goal "${outcome.owner}" currently owns the instance execution slot`,
                );
            case "rejected":
                return this.failure("INVALID_INPUT", outcome.created.error.message);
            case "existing":
                return this.connectExistingCreate(request, outcome.goal);
            case "created": {
                const record = findSessionInputRecord(outcome.created.goal, request.inputId);
                const session = this.createHandle(request.goalId);
                this.startExecution(request.goalId);
                return {
                    ok: true,
                    existing: false,
                    session,
                    receipt: toSessionInputReceipt(request.goalId, record ?? {
                        inputId: request.inputId,
                        kind: "message",
                        digest: computeSessionInputDigest({
                            kind: "message",
                            inputId: request.inputId,
                            content: request.content,
                        }),
                        sequence: 1,
                        status: "applied",
                        admittedAtRevision: outcome.created.goal.state.commitRevision ?? 1,
                        appliedRunId: outcome.created.ref.runId,
                        messageIndex: 0,
                    }),
                };
            }
        }
    }

    /**
     * 只读连接已有 Goal。
     *
     * @param goalId - 已存在的 Goal。
     * @returns 新的轻量句柄与最新安全状态，或稳定失败。
     * @throws 快照损坏或读取失败时返回 `GOAL_UNREADABLE` 而不静默回退；底层
     *   异常不会伪装为 Goal 不存在。
     * @example
     * ```ts
     * const opened = await sessions.open("goal-1");
     * ```
     */
    async open(goalId: string): Promise<SessionOpenResult> {
        let goal: Goal | undefined;
        try {
            goal = await this.store.restore(goalId);
        } catch (error) {
            return this.failure(
                "GOAL_UNREADABLE",
                error instanceof Error ? error.message : String(error),
            );
        }
        if (goal === undefined) {
            return this.failure("GOAL_NOT_FOUND", `Goal "${goalId}" was not found`);
        }
        return {
            ok: true,
            session: this.createHandle(goalId),
            state: projectGoalSessionState({ goal, executionOwner: this.activeGoalId === goalId }),
        };
    }

    /**
     * 读取指定 Goal 的最新安全状态。
     *
     * @param goalId - 目标 Goal。
     * @returns 最新投影；Goal 不存在时返回 `undefined`。
     * @throws 快照损坏或读取失败时抛出异常。
     * @example
     * ```ts
     * const state = await sessions.readSessionState("goal-1");
     * ```
     */
    async readSessionState(goalId: string): Promise<GoalSessionState | undefined> {
        const goal = await this.store.restore(goalId);
        if (goal === undefined) return undefined;
        return projectGoalSessionState({ goal, executionOwner: this.activeGoalId === goalId });
    }

    /**
     * 按稳定身份执行有界消息列表读取。
     *
     * @remarks
     * 只读当前快照的正式消息：区间由首批确定的 `throughMessageId` 固定，翻页
     * 期间新追加的消息不混入既定范围。读取不调用模型或工具、不写任何状态。
     *
     * @param goalId - 目标 Goal。
     * @param query - 追加起点、区间末尾与页大小。
     * @returns 列表结果，或明确的范围错误。
     * @throws 快照损坏或读取失败时抛出异常。
     * @example
     * ```ts
     * const page = await sessions.readSessionMessages("goal-1", { limit: 50 });
     * ```
     */
    async readSessionMessages(goalId: string, query: SessionMessageQuery): Promise<SessionMessageListResult> {
        const goal = await this.store.restore(goalId);
        if (goal === undefined) {
            return { ok: false, code: "MESSAGE_RANGE_INVALID", message: `Goal "${goalId}" was not found` };
        }
        return queryGoalMessages(goal.state.messages, query);
    }

    /**
     * 按稳定身份读取单条消息正文。
     *
     * @param goalId - 目标 Goal。
     * @param messageId - 消息稳定身份。
     * @param offset - 起始位置（UTF-16 code unit）；省略时从头读取。
     * @returns 正文结果，或明确的不存在。
     * @throws 快照损坏或读取失败时抛出异常。
     * @example
     * ```ts
     * const body = await sessions.readSessionMessageBody("goal-1", "msg-1");
     * ```
     */
    async readSessionMessageBody(
        goalId: string,
        messageId: string,
        offset?: number,
    ): Promise<SessionMessageBodyResult> {
        const goal = await this.store.restore(goalId);
        if (goal === undefined) {
            return { ok: false, code: "MESSAGE_NOT_FOUND", message: `Goal "${goalId}" was not found` };
        }
        return readGoalMessageBody(goal.state.messages, messageId, offset);
    }

    /**
     * 读取指定 Goal 当前已提交等待的类型化交互视图。
     *
     * @remarks 只读取最新快照；重复同步、重连与多客户端读取都得到同一
     * `interactionId`，不会因读取创建交互或推进执行。
     *
     * @param goalId - 目标 Goal。
     * @returns 类型化交互视图；没有可决定等待或 Goal 不存在时返回 `undefined`。
     * @throws 快照损坏或读取失败时抛出异常。
     * @example
     * ```ts
     * const view = await sessions.readSessionInteraction("goal-1");
     * ```
     */
    async readSessionInteraction(goalId: string): Promise<GoalInteractionView | undefined> {
        const goal = await this.store.restore(goalId);
        return goal === undefined ? undefined : projectInteractionView(goal);
    }

    /**
     * 按稳定引用读取当前交互的完整审阅内容。
     *
     * @remarks 引用必须同时匹配当前 Run 与当前等待身份；过期引用返回稳定拒绝，
     * 读取不推进等待、不调用模型或工具、也不返回其他 Action 的输入。
     *
     * @param goalId - 目标 Goal。
     * @param ref - 调用方保存的 Run 与交互引用。
     * @returns 完整审阅内容，或引用不匹配的稳定拒绝。
     * @throws 快照损坏或读取失败时抛出异常。
     * @example
     * ```ts
     * const detail = await sessions.readSessionInteractionDetail("goal-1", ref);
     * ```
     */
    async readSessionInteractionDetail(
        goalId: string,
        ref: InteractionViewRef,
    ): Promise<InteractionDetailResult> {
        const goal = await this.store.restore(goalId);
        if (goal === undefined) {
            return {
                ok: false,
                code: "INTERACTION_NOT_WAITING",
                message: `Goal "${goalId}" was not found`,
            };
        }
        return readInteractionDetail(goal, ref);
    }

    /**
     * 只读预检同一工具的最终参数与实际权限范围。
     *
     * @remarks
     * 预检只重新准备参数、规划执行准入、权限与沙箱范围，并返回可审阅结果；它
     * 不保存批准、不暂存或激活 Grant、不解除等待、不调用业务工具，也不隐式触发
     * 宿主审批回调。多个客户端各自预检时互不覆盖草稿或持久化候选。
     *
     * @param goalId - 目标 Goal。
     * @param request - 当前 Run、Action、拟修订参数与拟授权期限。
     * @returns 可审阅结果，或可定位的稳定拒绝。
     * @throws 快照损坏或读取失败时抛出异常。
     * @example
     * ```ts
     * const review = await sessions.reviewActionApproval("goal-1", {
     *     runId: "run-1", actionId: "action-1",
     *     input: { path: "b.txt" }, scope: "action",
     * });
     * ```
     */
    async reviewActionApproval(
        goalId: string,
        request: {
            readonly runId: string;
            readonly actionId: string;
            readonly input?: JsonValue | undefined;
            readonly scope?: ActionApprovalScope | undefined;
        },
    ): Promise<ActionApprovalReviewResult> {
        return this.coordinator.reviewActionApproval({
            ref: { goalId, runId: request.runId },
            actionId: request.actionId,
            ...(request.input === undefined ? {} : { input: request.input }),
            ...(request.scope === undefined ? {} : { scope: request.scope }),
        });
    }

    /**
     * 受理一条会话输入。
     *
     * @remarks
     * 非活动 Goal 的输入受理明确返回 `BUSY`，不会进入全局调度队列；已提交的收据按
     * 原身份优先返回，不受名额影响。活动 Goal 的受理只等待持久化，不等待模型或工具。
     * 普通消息在被受理后唤醒执行所有者继续消费队列（后继 Run 创建由队列消费实现）；
     * 交互回答与 blocked 恢复在收据提交后交给后台执行所有者推进。
     *
     * @param goalId - 目标 Goal。
     * @param input - 带稳定身份的会话输入。
     * @returns 已受理收据、既有收据或稳定业务拒绝。
     * @throws 保存失败或结果不明时抛出 `SessionInputAdmissionError`。
     * @example
     * ```ts
     * await sessions.sendSessionInput("goal-1", input);
     * ```
     */
    async sendSessionInput(goalId: string, input: SessionInput): Promise<SessionInputAdmissionResult> {
        // 已存收据优先于名额：丢失响应后的同身份重试不因其他 Goal 占用而失败。
        const committed = await this.findCommittedInput(goalId, input);
        if (committed !== undefined) {
            await this.publishInputResult(goalId, input, committed);
            return committed;
        }
        const busy = this.activeGoalId !== undefined && this.activeGoalId !== goalId
            ? {
                ok: false as const,
                code: "BUSY" as const,
                message: `Goal "${this.activeGoalId}" currently owns the instance execution slot`,
            }
            : undefined;
        if (busy !== undefined) {
            await this.publishInputResult(goalId, input, busy);
            return busy;
        }
        const result = input.kind === "steer"
            ? await this.admitSteer(goalId, input)
            : input.kind === "interrupt"
                ? await this.admitInterrupt(goalId, input)
                : input.kind === "respond"
                    ? await this.admitRespond(goalId, input)
                    : input.kind === "resume"
                        ? await this.admitResume(goalId, input)
                        : input.kind === "retry"
                            ? await this.admitRetry(goalId, input)
                        : input.kind === "compact"
                            ? await this.admitCompact(goalId, input)
                            : input.kind === "spec"
                                ? await this.admitSpec(goalId, input)
                                : await this.admission.admit(goalId, input);
        await this.publishInputResult(goalId, input, result);
        return result;
    }

    /** 按稳定身份读取已提交收据；未匹配时返回 `undefined` 交给正常受理。 */
    private async findCommittedInput(
        goalId: string,
        input: SessionInput,
    ): Promise<SessionInputAdmissionResult | undefined> {
        const shape = validateSessionInputShape(input);
        if (shape !== undefined) return undefined;
        const goal = await this.store.restore(goalId);
        if (goal === undefined) return undefined;
        const record = findSessionInputRecord(goal, input.inputId);
        if (record === undefined) return undefined;
        const digest = computeSessionInputDigest(input);
        return record.kind === input.kind && record.digest === digest
            ? { ok: true, existing: true, receipt: toSessionInputReceipt(goalId, record) }
            : {
                ok: false,
                code: "INPUT_CONFLICT",
                message: `Input "${input.inputId}" already exists with a different kind or payload`,
            };
    }

    /** 以控制事件发布输入受理结果；事件携带真实 Goal／Run，发布失败不改变已提交结果。 */
    private async publishInputResult(
        goalId: string,
        input: SessionInput,
        result: SessionInputAdmissionResult,
    ): Promise<void> {
        if (this.executionStream === undefined) return;
        try {
            const goal = await this.store.restore(goalId);
            if (goal === undefined) return;
            this.executionStream.publish({
                goalId,
                runId: result.ok
                    ? (result.receipt.targetRunId ?? result.receipt.appliedRunId ?? goal.state.run.id)
                    : goal.state.run.id,
                kind: SESSION_INPUT_RESULT_KIND,
                visibility: "public",
                durability: "checkpoint",
                delivery: "control",
                payload: {
                    goalId,
                    inputId: input.inputId,
                    kind: input.kind,
                    ok: result.ok,
                    ...(result.ok ? { existing: result.existing } : {}),
                    ...(result.ok ? { receipt: serializeReceipt(result.receipt) } : {}),
                    ...(result.ok ? {} : { code: result.code }),
                },
            });
        } catch {
            // 实时发布是旁路：失败不改变已提交的受理结果。
        }
    }

    /**
     * 受理交互回答并委派既有 Coordinator 等待恢复规则。
     *
     * @remarks
     * 先核验 Goal、Run、请求及必要 Action 身份，再由现有规则应用；匹配回答只推进
     * 对应的等待，旧请求、错身份或载荷冲突不会解除等待。决定、真实用户消息与账本
     * 收据在同一次 Snapshot 提交中生效，返回值产生时收据已可查询；后续推进作为
     * 独立后台任务交接。提交可观察地失败时抛出底层异常，调用方必须按原身份查询
     * 或重试——交互解析结果以 Snapshot 为准；已提交的重复身份返回原收据且不重新推进。
     */
    /**
     * 受理一次针对失败模型阶段的手动重试。
     *
     * @remarks
     * 只接受当前 Run 的 `failed` 状态与调用方读取到的提交修订；沿用原 Run 身份，
     * 恢复失败原因并在同一次 Snapshot 提交中写入重试收据。重试不解除任何等待、不创建
     * 新 Run，也不调度执行：派发边界由宿主按该项目自己的队列状态决定。
     */
    private async admitRetry(
        goalId: string,
        input: Extract<SessionInput, { readonly kind: "retry" }>,
    ): Promise<SessionInputAdmissionResult> {
        const shape = validateSessionInputShape(input);
        if (shape !== undefined) return { ok: false, code: shape.code, message: shape.message };
        const digest = computeSessionInputDigest(input);

        const current = await this.store.restore(goalId);
        if (current === undefined) {
            return { ok: false, code: "GOAL_NOT_FOUND", message: `Goal "${goalId}" was not found` };
        }
        const existing = findSessionInputRecord(current, input.inputId);
        if (existing !== undefined) {
            return existing.digest === digest && existing.kind === "retry"
                ? { ok: true, existing: true, receipt: toSessionInputReceipt(goalId, existing) }
                : {
                    ok: false,
                    code: "INPUT_CONFLICT",
                    message: `Input "${input.inputId}" already exists with a different kind or payload`,
                };
        }
        if (current.state.run.id !== input.runId) {
            return { ok: false, code: "RUN_NOT_FOUND", message: `Run "${input.runId}" is not the latest Run` };
        }
        if ((current.state.commitRevision ?? 0) !== input.commitRevision) {
            return {
                ok: false,
                code: "STALE_REVISION",
                message: `commitRevision ${input.commitRevision} does not match current ${current.state.commitRevision ?? 0}`,
            };
        }

        const retried = await this.coordinator.retryModelStage(
            { goalId, runId: input.runId },
            { inputId: input.inputId, digest },
        );
        if (!retried.ok) {
            return {
                ok: false,
                code: retried.code === "RUN_NOT_RETRYABLE" ? "RUN_NOT_RESUMABLE" : retried.code,
                message: retried.message,
            };
        }
        const record = findSessionInputRecord(retried.goal, input.inputId);
        if (record === undefined) {
            throw new SessionInputAdmissionError(goalId, input.inputId, "Retry receipt was not committed");
        }
        return { ok: true, existing: retried.existing, receipt: toSessionInputReceipt(goalId, record) };
    }

    /**
     * 受理一次用户触发的上下文整理。
     *
     * @remarks
     * 命令不写入对话、不创建业务 Run。整理在执行名额内完成；无法推进窗口时返回带原因的
     * 稳定拒绝，不写入受理账本。
     */
    private async admitCompact(
        goalId: string,
        input: Extract<SessionInput, { readonly kind: "compact" }>,
    ): Promise<SessionInputAdmissionResult> {
        const shape = validateSessionInputShape(input);
        if (shape !== undefined) return { ok: false, code: shape.code, message: shape.message };
        const digest = computeSessionInputDigest(input);
        const current = await this.store.restore(goalId);
        if (current === undefined) {
            return { ok: false, code: "GOAL_NOT_FOUND", message: `Goal "${goalId}" was not found` };
        }
        const existing = findSessionInputRecord(current, input.inputId);
        if (existing !== undefined) {
            return existing.digest === digest && existing.kind === "compact"
                ? { ok: true, existing: true, receipt: toSessionInputReceipt(goalId, existing) }
                : {
                    ok: false,
                    code: "INPUT_CONFLICT",
                    message: `Input "${input.inputId}" already exists with a different kind or payload`,
                };
        }
        if (current.state.run.id !== input.runId) {
            return {
                ok: false,
                code: "RUN_NOT_FOUND",
                message: `Run "${input.runId}" is not the current Run of Goal "${goalId}"`,
            };
        }
        const compact = this.compactContext;
        if (compact === undefined) {
            return {
                ok: false,
                code: "CONTEXT_COMPACTION_UNAVAILABLE",
                message: "Context compaction is not available in this runtime",
            };
        }
        const claim = this.claimPromotion(goalId);
        if (claim.kind === "busy" || claim.kind === "closed") {
            return this.promotionRejection(claim.kind, goalId);
        }
        try {
            const outcome = await compact({ goalId, runId: input.runId });
            if (outcome.kind !== "compacted") {
                this.releasePromotion(goalId, claim);
                return {
                    ok: false,
                    code: "CONTEXT_COMPACTION_UNAVAILABLE",
                    message: compactionUnavailableMessage(outcome.reason),
                };
            }
            const receipt = await this.recordAppliedCompact(goalId, input, digest);
            this.releasePromotion(goalId, claim);
            return { ok: true, existing: false, receipt };
        } catch (error) {
            this.releasePromotion(goalId, claim);
            throw error;
        }
    }

    /**
     * 在受理 Spec Run 前检查固定上游校验器，再进入共享输入受理边界。
     *
     * @remarks 已提交的收据在调用本方法前返回，因此同身份重试不会重复检查依赖；
     * 检查不持有 Goal 提交边界，也不写入任何状态。
     */
    private async admitSpec(
        goalId: string,
        input: Extract<SessionInput, { readonly kind: "spec" }>,
    ): Promise<SessionInputAdmissionResult> {
        const shape = validateSessionInputShape(input);
        if (shape !== undefined) return { ok: false, code: shape.code, message: shape.message };
        const checker = this.specDraftChecker;
        if (checker === undefined) {
            return {
                ok: false,
                code: "SPEC_CHECKER_UNAVAILABLE",
                message: "Spec writing is not available in this runtime",
            };
        }
        try {
            await checker.assertAvailable();
        } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            return {
                ok: false,
                code: "SPEC_CHECKER_UNAVAILABLE",
                message: detail.slice(0, 300),
            };
        }
        return this.admission.admit(goalId, input);
    }

    /** 把已生效的整理请求写入受理账本，保留可查询的收据。 */
    private async recordAppliedCompact(
        goalId: string,
        input: Extract<SessionInput, { readonly kind: "compact" }>,
        digest: ReturnType<typeof computeSessionInputDigest>,
    ): Promise<SessionInputReceipt> {
        const record = await withGoalMutationGate(this.store, goalId, async () => {
            const goal = await this.store.restore(goalId);
            if (goal === undefined) {
                throw new SessionInputAdmissionError(goalId, input.inputId, `Goal "${goalId}" was not found`);
            }
            const sequence = nextSessionInputSequence(goal);
            const admitted: SessionInputRecord = {
                inputId: input.inputId,
                kind: "compact",
                digest,
                sequence,
                status: "applied",
                admittedAtRevision: (goal.state.commitRevision ?? 0) + 1,
                appliedRunId: goal.state.run.id,
            };
            const nextGoal: Goal = {
                ...goal,
                state: {
                    ...goal.state,
                    inputLedger: [...(goal.state.inputLedger ?? []), admitted],
                },
            };
            await this.committer.commit(nextGoal, {
                facts: [{
                    goalId,
                    runId: goal.state.run.id,
                    phase: goal.state.workflow.phase,
                    eventType: "session_input_admitted",
                    payload: {
                        type: "session_input_admitted",
                        inputId: input.inputId,
                        kind: "compact",
                        sequence,
                    },
                }],
                sessionState: "caller",
            });
            return admitted;
        });
        return toSessionInputReceipt(goalId, record);
    }

    private async admitRespond(
        goalId: string,
        input: Extract<SessionInput, { readonly kind: "respond" }>,
    ): Promise<SessionInputAdmissionResult> {
        const shape = validateSessionInputShape(input);
        if (shape !== undefined) return { ok: false, code: shape.code, message: shape.message };
        const digest = computeSessionInputDigest(input);

        const current = await this.store.restore(goalId);
        if (current === undefined) {
            return { ok: false, code: "GOAL_NOT_FOUND", message: `Goal "${goalId}" was not found` };
        }
        const existing = findSessionInputRecord(current, input.inputId);
        if (existing !== undefined) {
            return existing.digest === digest && existing.kind === "respond"
                ? { ok: true, existing: true, receipt: toSessionInputReceipt(goalId, existing) }
                : {
                    ok: false,
                    code: "INPUT_CONFLICT",
                    message: `Input "${input.inputId}" already exists with a different kind or payload`,
                };
        }
        const identity = this.verifyInteractionIdentity(current, input);
        if (identity !== undefined) return identity;

        const action = toGoalUserAction(input.response, input.requestId, input.inputId);
        const claim = this.claimPromotion(goalId);
        if (claim.kind === "busy" || claim.kind === "closed") {
            return this.promotionRejection(claim.kind, goalId);
        }

        try {
            const committed = await this.trackPromotion(goalId, this.coordinator.resumeForSession(
                { ref: { goalId, runId: input.runId }, action },
                { inputId: input.inputId, kind: "respond", digest },
            ));
            if (!committed.ok) {
                this.releasePromotion(goalId, claim);
                return this.resumeRejection(
                    goalId,
                    input.inputId,
                    digest,
                    "respond",
                    "INTERACTION_MISMATCH",
                    committed.error,
                );
            }
            // 收据已随等待解除提交：新受理交接后台推进；重复身份只释放本次名额。
            if (committed.existing) {
                this.releasePromotion(goalId, claim);
            } else {
                this.handoffPromotion(
                    goalId,
                    claim,
                    committed.authorizedActionId === undefined
                        ? undefined
                        : { runId: input.runId, authorizedActionId: committed.authorizedActionId },
                );
            }
            return {
                ok: true,
                existing: committed.existing,
                receipt: toSessionInputReceipt(goalId, committed.record),
            };
        } catch (error) {
            this.releasePromotion(goalId, claim);
            throw error;
        }
    }

    /** 把名额拒绝映射为稳定的受理失败。 */
    private promotionRejection(
        claim: "busy" | "closed",
        goalId: string,
    ): SessionInputAdmissionResult {
        return claim === "closed"
            ? {
                ok: false,
                code: "BUSY",
                message: "The session manager is closing and no longer admits new execution",
            }
            : {
                ok: false,
                code: "BUSY",
                message: `Goal "${this.activeGoalId ?? goalId}" currently owns the instance execution slot`,
            };
    }

    /**
     * 把等待转换的业务拒绝映射为受理结果。
     *
     * @remarks
     * 并发请求可能在本调用提交前抢先落地同一 `inputId`，因此拒绝时以权威快照的
     * 账本为准：同身份同载荷返回既有收据，异载荷返回 `INPUT_CONFLICT`。
     */
    private async resumeRejection(
        goalId: string,
        inputId: string,
        digest: SessionInputDigest,
        kind: "respond" | "resume",
        code: "INTERACTION_MISMATCH" | "RUN_NOT_RESUMABLE",
        error: { readonly code: string; readonly message: string },
    ): Promise<SessionInputAdmissionResult> {
        const latest = await this.store.restore(goalId);
        if (latest === undefined) {
            return { ok: false, code: "GOAL_NOT_FOUND", message: `Goal "${goalId}" was not found` };
        }
        const record = findSessionInputRecord(latest, inputId);
        if (record !== undefined) {
            return record.kind === kind && record.digest === digest
                ? { ok: true, existing: true, receipt: toSessionInputReceipt(goalId, record) }
                : {
                    ok: false,
                    code: "INPUT_CONFLICT",
                    message: `Input "${inputId}" already exists with a different kind or payload`,
                };
        }
        return {
            ok: false,
            code: error.code === "RUN_NOT_FOUND" ? "RUN_NOT_FOUND" : code,
            message: `Input "${inputId}" was rejected: ${error.code} ${error.message}`,
        };
    }

    /**
     * 受理显式恢复命令。
     *
     * @remarks
     * 必须匹配最新 Run 与当前 Goal 提交修订；等待交互、失败暂停队列或没有可恢复
     * 工作时返回稳定拒绝。恢复不会代答等待，也不会解除队列暂停；若 Interrupt
     * 已受理但取消结算中断，则只重新唤醒该 Run 完成取消结算。
     */
    private async admitResume(
        goalId: string,
        input: Extract<SessionInput, { readonly kind: "resume" }>,
    ): Promise<SessionInputAdmissionResult> {
        const shape = validateSessionInputShape(input);
        if (shape !== undefined) return { ok: false, code: shape.code, message: shape.message };
        const digest = computeSessionInputDigest(input);

        const current = await this.store.restore(goalId);
        if (current === undefined) {
            return { ok: false, code: "GOAL_NOT_FOUND", message: `Goal "${goalId}" was not found` };
        }
        const existing = findSessionInputRecord(current, input.inputId);
        if (existing !== undefined) {
            return existing.digest === digest && existing.kind === "resume"
                ? { ok: true, existing: true, receipt: toSessionInputReceipt(goalId, existing) }
                : {
                    ok: false,
                    code: "INPUT_CONFLICT",
                    message: `Input "${input.inputId}" already exists with a different kind or payload`,
                };
        }
        if (current.state.run.id !== input.runId) {
            return { ok: false, code: "RUN_NOT_FOUND", message: `Run "${input.runId}" is not the latest Run` };
        }
        if ((current.state.commitRevision ?? 0) !== input.commitRevision) {
            return {
                ok: false,
                code: "STALE_REVISION",
                message: `commitRevision ${input.commitRevision} does not match current ${current.state.commitRevision ?? 0}`,
            };
        }
        if (this.activeGoalId !== undefined && this.activeGoalId !== goalId) {
            return {
                ok: false,
                code: "BUSY",
                message: `Goal "${this.activeGoalId}" currently owns the instance execution slot`,
            };
        }

        const status = current.state.run.status;
        if (status === "waiting") {
            const waiting = current.state.run.pendingInteraction !== undefined
                || current.state.run.pendingAction !== undefined;
            if (waiting) {
                // 显式恢复发现仍需交互时不代答，但允许已注册处理器处理该历史请求。
                const unlocked = projectInteractionView(current);
                if (unlocked !== undefined) {
                    this.interactionAttachments.get(goalId)?.unlocked.add(unlocked.interactionId);
                    void this.dispatchInteractionHandlers(
                        goalId,
                        this.interactionAttachments.get(goalId)!,
                    );
                }
                return {
                    ok: false,
                    code: "INTERACTION_REQUIRED",
                    message: `Run "${input.runId}" is waiting for a matching interaction response`,
                };
            }
            // blocked 等待需要显式文本才能继续；恢复不得代答。
            const content = input.content;
            if (content === undefined || content.trim().length === 0) {
                return {
                    ok: false,
                    code: "RUN_NOT_RESUMABLE",
                    message: `Run "${input.runId}" is blocked and requires explicit resume content`,
                };
            }
            const claim = this.claimPromotion(goalId);
            if (claim.kind === "busy" || claim.kind === "closed") {
                return this.promotionRejection(claim.kind, goalId);
            }
            try {
                const resumed = await this.trackPromotion(goalId, this.coordinator.resumeForSession(
                    {
                        ref: { goalId, runId: input.runId },
                        action: { kind: "message", content, inputId: input.inputId },
                    },
                    { inputId: input.inputId, kind: "resume", digest },
                ));
                if (!resumed.ok) {
                    this.releasePromotion(goalId, claim);
                    return await this.resumeRejection(
                        goalId,
                        input.inputId,
                        digest,
                        "resume",
                        "RUN_NOT_RESUMABLE",
                        resumed.error,
                    );
                }
                if (resumed.existing) {
                    this.releasePromotion(goalId, claim);
                } else {
                    this.handoffPromotion(
                        goalId,
                        claim,
                        resumed.authorizedActionId === undefined
                            ? undefined
                            : { runId: input.runId, authorizedActionId: resumed.authorizedActionId },
                    );
                }
                return {
                    ok: true,
                    existing: resumed.existing,
                    receipt: toSessionInputReceipt(goalId, resumed.record),
                };
            } catch (error) {
                this.releasePromotion(goalId, claim);
                throw error;
            }
        }
        const interruptionNeedsSettlement = status === "running"
            && current.state.run.interruption !== undefined
            && current.state.run.interruption.status !== "finished";
        if (current.state.messageQueue?.pause !== undefined && !interruptionNeedsSettlement) {
            return {
                ok: false,
                code: "QUEUE_PAUSED",
                message: "The Goal message queue is paused; continue it explicitly with queue_control",
            };
        }
        if (status !== "created" && status !== "running" && !isRunEnded(status)) {
            return {
                ok: false,
                code: "RUN_NOT_RESUMABLE",
                message: `Run "${input.runId}" cannot be resumed from ${status}`,
            };
        }

        const claim = this.claimPromotion(goalId);
        if (claim.kind === "busy" || claim.kind === "closed") {
            return this.promotionRejection(claim.kind, goalId);
        }
        let record: SessionInputRecord | undefined;
        try {
            record = await this.trackPromotion(goalId, this.recordResumeReceipt(goalId, input, digest));
        } catch (error) {
            this.releasePromotion(goalId, claim);
            throw error;
        }
        if (record === undefined) {
            this.releasePromotion(goalId, claim);
            return { ok: false, code: "GOAL_NOT_FOUND", message: `Goal "${goalId}" was not found` };
        }

        if (status === "created" || status === "running") {
            this.handoffPromotion(goalId, claim);
        } else {
            this.releasePromotion(goalId, claim);
            this.continueQueueIfEligible(goalId);
        }
        return { ok: true, existing: false, receipt: toSessionInputReceipt(goalId, record) };
    }

    /** 核验交互回答与当前等待身份是否匹配；不匹配时返回稳定拒绝。 */
    private verifyInteractionIdentity(
        goal: Goal,
        input: Extract<SessionInput, { readonly kind: "respond" }>,
    ): SessionInputAdmissionResult | undefined {
        if (goal.state.run.id !== input.runId) {
            return { ok: false, code: "RUN_NOT_FOUND", message: `Run "${input.runId}" is not the latest Run` };
        }
        const pendingInteraction = goal.state.run.pendingInteraction;
        const pendingAction = goal.state.run.pendingAction;
        const response = input.response;
        if (
            response.kind === "approve_action"
            || response.kind === "approve_action_revision"
            || response.kind === "reject_action"
            || response.kind === "retry_unknown_action"
            || response.kind === "decline_unknown_action_retry"
        ) {
            const expectedActionId = pendingAction?.action.actionId;
            if (expectedActionId === undefined || expectedActionId !== response.actionId) {
                return {
                    ok: false,
                    code: "INTERACTION_MISMATCH",
                    message: `Action "${response.actionId}" is not the current pending Action`,
                };
            }
            return undefined;
        }
        if (pendingInteraction === undefined || pendingInteraction.requestId !== input.requestId) {
            return {
                ok: false,
                code: "INTERACTION_MISMATCH",
                message: `requestId "${input.requestId}" is not the current pending interaction`,
            };
        }
        return undefined;
    }

    /**
     * 受理关联当前 Run 的用户 Interrupt。
     *
     * @remarks
     * 中断意图、统一账本收据与队列暂停在同一 Snapshot 提交中生效，然后才委派
     * 现有中止与有限修复路径：受理不等待停止完成。重复身份返回原收据，其他
     * 中断请求或非 running／waiting 目标明确拒绝。
     */
    private async admitInterrupt(
        goalId: string,
        input: Extract<SessionInput, { readonly kind: "interrupt" }>,
    ): Promise<SessionInputAdmissionResult> {
        const shape = validateSessionInputShape(input);
        if (shape !== undefined) return { ok: false, code: shape.code, message: shape.message };
        const digest = computeSessionInputDigest(input);

        const current = await this.store.restore(goalId);
        if (current === undefined) {
            return { ok: false, code: "GOAL_NOT_FOUND", message: `Goal "${goalId}" was not found` };
        }
        const existing = findSessionInputRecord(current, input.inputId);
        if (existing !== undefined) {
            return existing.digest === digest && existing.kind === "interrupt"
                ? { ok: true, existing: true, receipt: toSessionInputReceipt(goalId, existing) }
                : {
                    ok: false,
                    code: "INPUT_CONFLICT",
                    message: `Input "${input.inputId}" already exists with a different kind or payload`,
                };
        }

        const result = await this.coordinator.interrupt(
            { goalId, runId: input.runId },
            input.inputId,
            { digest },
        );
        if (!result.ok) {
            return {
                ok: false,
                code: result.error,
                message: `Interrupt input "${input.inputId}" was rejected: ${result.error}`,
            };
        }
        const committed = await this.store.restore(goalId);
        const record = committed === undefined ? undefined : findSessionInputRecord(committed, input.inputId);
        if (record === undefined) {
            return {
                ok: false,
                code: "GOAL_NOT_FOUND",
                message: `Goal "${goalId}" disappeared while admitting Interrupt input`,
            };
        }
        return {
            ok: true,
            existing: result.existing,
            receipt: toSessionInputReceipt(goalId, record),
        };
    }

    /**
     * 受理关联当前 running Run 的 Steer。
     *
     * @remarks
     * 先按统一账本判定重复与身份冲突，再委派执行所有者；受理不取消在途模型或
     * 工具调用，执行器在下一模型边界按受理顺序应用。目标 Run 非 running、已
     * 进入 Interrupt 或身份冲突时明确拒绝，不降级为普通队列消息。
     */
    private async admitSteer(
        goalId: string,
        input: Extract<SessionInput, { readonly kind: "steer" }>,
    ): Promise<SessionInputAdmissionResult> {
        const shape = validateSessionInputShape(input);
        if (shape !== undefined) return { ok: false, code: shape.code, message: shape.message };
        const digest = computeSessionInputDigest(input);

        const current = await this.store.restore(goalId);
        if (current === undefined) {
            return { ok: false, code: "GOAL_NOT_FOUND", message: `Goal "${goalId}" was not found` };
        }
        const existing = findSessionInputRecord(current, input.inputId);
        if (existing !== undefined) {
            return existing.digest === digest && existing.kind === "steer"
                ? { ok: true, existing: true, receipt: toSessionInputReceipt(goalId, existing) }
                : {
                    ok: false,
                    code: "INPUT_CONFLICT",
                    message: `Input "${input.inputId}" already exists with a different kind or payload`,
                };
        }

        const result = await this.coordinator.steer(
            { goalId, runId: input.runId },
            input.inputId,
            input.content,
            {
                digest,
                ...(input.queueBinding === undefined ? {} : { queueBinding: input.queueBinding }),
            },
        );
        if (!result.ok) {
            return {
                ok: false,
                code: result.error === "STEER_CONFLICT" ? "STEER_CONFLICT" : result.error,
                message: `Steer input "${input.inputId}" was rejected: ${result.error}`,
            };
        }
        const committed = await this.store.restore(goalId);
        const record = committed === undefined ? undefined : findSessionInputRecord(committed, input.inputId);
        if (record === undefined) {
            return {
                ok: false,
                code: "GOAL_NOT_FOUND",
                message: `Goal "${goalId}" disappeared while admitting Steer input`,
            };
        }
        return {
            ok: true,
            existing: result.existing,
            receipt: toSessionInputReceipt(goalId, record),
        };
    }

    /** @param goalId - 目标 Goal。 @param inputId - 输入身份。 @returns 持久化收据或稳定失败。 */
    querySessionInput(goalId: string, inputId: string): Promise<SessionInputQueryResult> {
        return this.admission.query(goalId, inputId);
    }

    /**
     * 连接按交互种类分派的自动处理器。
     *
     * @remarks
     * 同一 Goal 只允许一个自动所有者，重复连接返回稳定冲突且不替换原处理器。
     * 连接先按最新快照做一致同步：连接之前已经存在的等待被记为历史请求，不会自动
     * 回答；只有本实例随后产生的新等待，或宿主显式恢复发现的历史等待才允许投递。
     * 处理函数在短提交 Gate 外运行，结果只通过统一 `send` 受理。
     * @param goalId - 目标 Goal。
     * @param sessionId - 建立连接的句柄身份。
     * @param handlers - 按种类注册的处理函数。
     * @returns 可解除的句柄，或已有自动所有者的稳定冲突。
     */
    attachSessionInteractionHandlers(
        goalId: string,
        sessionId: string,
        handlers: SessionInteractionHandlers,
        options?: InteractionHandlerAttachOptions,
    ): InteractionHandlerAttachResult {
        const existing = this.interactionAttachments.get(goalId);
        if (existing !== undefined && !existing.detached) {
            return {
                ok: false,
                code: "HANDLER_CONFLICT",
                message: `Goal "${goalId}" already has an attached interaction handler owner`,
            };
        }
        const attachment: SessionInteractionAttachment = {
            goalId,
            handlers,
            onFailure: options?.onFailure,
            baselineInteractionId: undefined,
            baselineReady: false,
            invoked: new Set(),
            pending: new Map(),
            unlocked: new Set(),
            detached: false,
            unsubscribe: () => undefined,
            detach: () => undefined,
        };
        attachment.detach = () => {
            if (attachment.detached) return;
            attachment.detached = true;
            for (const controller of [...attachment.pending.keys()]) controller.abort();
            attachment.pending.clear();
            attachment.unsubscribe();
            if (this.interactionAttachments.get(goalId) === attachment) {
                this.interactionAttachments.delete(goalId);
            }
        };
        this.interactionAttachments.set(goalId, attachment);
        void sessionId;
        const attachmentHandle: InteractionHandlerHandle = {
            goalId,
            get detached() { return attachment.detached; },
            detach: () => attachment.detach(),
        };
        attachment.unsubscribe = this.revisionMonitor.observe(goalId, () => {
            void this.dispatchInteractionHandlers(goalId, attachment);
        });
        void this.dispatchInteractionHandlers(goalId, attachment, { attachSync: true });
        return { ok: true, handle: attachmentHandle };
    }

    /** 释放指定句柄建立的自动处理器连接；其他句柄与 Goal 保持原状。 */
    detachSessionInteractionHandlers(goalId: string, _sessionId: string): void {
        this.interactionAttachments.get(goalId)?.detach();
    }

    /** 处理结果提交结果不明：按冻结身份核验收据；收据不存在时才报告未提交。 */
    private async reportUnknownAdmission(
        attachment: SessionInteractionAttachment,
        view: GoalInteractionView,
        inputId: string,
        error: unknown,
    ): Promise<void> {
        let settled = false;
        try {
            const queried = await this.querySessionInput(attachment.goalId, inputId);
            settled = queried.ok && queried.found;
        } catch {
            settled = false;
        }
        if (settled) return;
        this.reportHandlerFailure(attachment, {
            goalId: attachment.goalId,
            interactionId: view.interactionId,
            kind: view.kind,
            phase: "admission",
            code: "ADMISSION_UNKNOWN",
            message: error instanceof Error ? error.message : String(error),
            inputId,
        });
    }

    /** 向宿主与后台观察者报告可定位的处理故障；等待保持不变。 */
    private reportHandlerFailure(
        attachment: SessionInteractionAttachment,
        failure: InteractionHandlerFailure,
    ): void {
        try {
            attachment.onFailure?.(failure);
        } catch (error) {
            this.onBackgroundFailure?.(attachment.goalId, error);
        }
        this.onBackgroundFailure?.(
            attachment.goalId,
            new Error(`${failure.phase}:${failure.code}:${failure.message}`),
        );
    }

    /**
     * 按最新快照投递当前等待到匹配的处理函数。
     *
     * @remarks
     * 每次投递前重新读取快照：等待已变化、Run 已终态或处理器缺少对应函数时不投递。
     * 读取在途期间连接解除或被替换时，读取完成后不再启动宿主函数。
     * 建立一致基线前不投递：连接之前已有的等待是历史请求，只有宿主显式恢复才解锁；
     * 基线建立后重新核对一次，初始化期间到达的通知与解锁不会丢失。
     * 同一交互身份至多启动一次调用；在途调用不再匹配当前等待时被中止。
     * @param goalId - 目标 Goal。
     * @param attachment - 自动所有者连接状态。
     * @param options - `attachSync` 时记录连接基线，不投递历史等待。
     */
    private async dispatchInteractionHandlers(
        goalId: string,
        attachment: SessionInteractionAttachment,
        options?: { readonly attachSync?: boolean },
    ): Promise<void> {
        if (attachment.detached) return;
        let goal: Goal | undefined;
        try {
            goal = await this.store.restore(goalId);
        } catch (error) {
            this.onBackgroundFailure?.(goalId, error);
            return;
        }
        if (attachment.detached || this.interactionAttachments.get(goalId) !== attachment) return;
        const view = goal === undefined ? undefined : projectInteractionView(goal);
        if (options?.attachSync === true) {
            // 连接时的一致同步：当前等待是历史请求，只有显式恢复才解锁。
            Object.assign(attachment, { baselineInteractionId: view?.interactionId, baselineReady: true });
            // 基线建立后补一次核对：初始化期间的解锁与新等待都按稳定身份处理一次。
            void this.dispatchInteractionHandlers(goalId, attachment);
            return;
        }
        if (!attachment.baselineReady) {
            // 基线尚未建立（初始读取在途或失败）：把本次通知当成重试一致同步的机会。
            void this.dispatchInteractionHandlers(goalId, attachment, { attachSync: true });
            return;
        }
        for (const [controller, interactionId] of [...attachment.pending]) {
            if (view === undefined || view.interactionId !== interactionId) controller.abort();
        }
        if (view === undefined || attachment.invoked.has(view.interactionId)) return;
        if (view.interactionId === attachment.baselineInteractionId
            && !attachment.unlocked.has(view.interactionId)) {
            return;
        }
        const handlerName = handlerNameFor(view);
        const handler = attachment.handlers[handlerName];
        attachment.invoked.add(view.interactionId);
        if (handler === undefined) return;
        await this.invokeInteractionHandler(attachment, view, handler);
    }

    /** 在短提交 Gate 外调用宿主函数，并把合法结果作为统一 `send` 受理。 */
    private async invokeInteractionHandler(
        attachment: SessionInteractionAttachment,
        view: GoalInteractionView,
        handler: NonNullable<SessionInteractionHandlers[keyof SessionInteractionHandlers]>,
    ): Promise<void> {
        const controller = new AbortController();
        attachment.pending.set(controller, view.interactionId);
        const inputId = `handler-${randomUUID()}`;
        try {
            const result = await handler({
                request: view,
                signal: controller.signal,
                readDetail: (ref) => this.readSessionInteractionDetail(
                    attachment.goalId,
                    ref ?? { runId: view.runId, interactionId: view.interactionId },
                ),
                ...(view.kind === "action_approval" ? {
                    review: (input) => this.reviewActionApproval(attachment.goalId, {
                        runId: view.runId,
                        actionId: view.actionId,
                        ...(input.input === undefined ? {} : { input: input.input }),
                        ...(input.scope === undefined ? {} : { scope: input.scope }),
                    }),
                } : {}),
            });
            if (attachment.detached || result.kind === "unhandled") return;
            // 结果冻结后再核验连接与请求仍然有效；其他响应或 Interrupt 先提交时本结果失效。
            const latest = await this.store.restore(attachment.goalId);
            if (attachment.detached || this.interactionAttachments.get(attachment.goalId) !== attachment) return;
            const current = latest === undefined ? undefined : projectInteractionView(latest);
            if (current?.interactionId !== view.interactionId) return;
            let admitted: SessionInputAdmissionResult;
            try {
                admitted = await this.sendSessionInput(attachment.goalId, {
                    kind: "respond",
                    inputId,
                    runId: view.runId,
                    requestId: interactionLocalId(view),
                    response: result.response,
                });
            } catch (error) {
                // 提交结果不明：查询原输入收据确定是否提交，不伪造收据也不重调函数。
                await this.reportUnknownAdmission(attachment, view, inputId, error);
                return;
            }
            if (!admitted.ok) {
                this.reportHandlerFailure(attachment, {
                    goalId: attachment.goalId,
                    interactionId: view.interactionId,
                    kind: view.kind,
                    phase: "admission",
                    code: "ADMISSION_REJECTED",
                    message: `Handler decision for "${view.interactionId}" was rejected: ${admitted.code} ${admitted.message}`,
                    inputId,
                });
            }
        } catch (error) {
            if (!attachment.detached) {
                this.reportHandlerFailure(attachment, {
                    goalId: attachment.goalId,
                    interactionId: view.interactionId,
                    kind: view.kind,
                    phase: "handler",
                    code: "HANDLER_FAILED",
                    message: error instanceof Error ? error.message : String(error),
                });
            }
        } finally {
            attachment.pending.delete(controller);
        }
    }

    /** @param sessionId - 需要释放的句柄身份。 @remarks 解除连接只释放该句柄的订阅与来源。 */
    detachSession(sessionId: string): void {
        const streams = this.sessionStreams.get(sessionId);
        if (streams !== undefined) {
            for (const stream of [...streams]) stream.close();
            this.sessionStreams.delete(sessionId);
        }
        const consumers = this.sessionConsumers.get(sessionId);
        if (consumers !== undefined) {
            for (const consumer of consumers) consumer.stop();
            this.sessionConsumers.delete(sessionId);
        }
    }

    /**
     * 创建或连接 Session 并等待首个 Run 到达等待或终态。
     *
     * @remarks
     * 复用同一创建与执行链，不另建执行循环；等待以最新持久化状态复核，末次
     * 提交通知丢失时由不超过一秒的核对周期补齐。等待交互时立即返回可恢复身份。
     *
     * @param request - 与 `create` 相同的稳定创建请求。
     * @param control - 当前调用共享的中止控制。
     * @returns 首个 Run 的真实结果与可恢复身份，或稳定失败。
     * @throws 创建阶段的存储或 Trajectory 失败时传播原始异常。
     * @example
     * ```ts
     * const result = await sessions.query({ goalId: "goal-1", inputId: "input-1", content: "一次性任务" });
     * ```
     */
    async query(
        request: SessionCreateRequest,
        control?: Parameters<typeof createGoalCheckpoint>[2],
    ): Promise<SessionQueryResult> {
        const created = await this.create(request, control);
        if (!created.ok) return created;
        const runId = created.receipt.appliedRunId;
        if (runId === undefined) {
            return {
                ok: false,
                error: { code: "QUERY_FAILED", message: "Creation receipt does not reference its first Run" },
            };
        }
        // 先等待本实例的执行任务结算：它保持事件循环活跃，不依赖实时通知。
        const execution = this.executions.get(request.goalId);
        if (execution !== undefined) {
            await execution.catch(() => undefined);
        }
        const state = await this.waitForRunOutcome(request.goalId, runId);
        if (state === undefined) {
            return {
                ok: false,
                error: { code: "GOAL_NOT_FOUND", message: `Goal "${request.goalId}" was not found` },
            };
        }
        if (state.runId !== runId) {
            return {
                ok: false,
                error: {
                    code: "QUERY_FAILED",
                    message: `Run "${runId}" was replaced before reaching a reportable state`,
                },
            };
        }
        return {
            ok: true,
            session: created.session,
            receipt: created.receipt,
            runId,
            outcome: isRunEnded(state.runStatus) || state.runStatus === "waiting"
                ? state.runStatus
                : "waiting",
            state,
        };
    }


    /** 在短提交边界内为已生效的恢复命令写入账本收据。 */
    private async recordResumeReceipt(
        goalId: string,
        input: Extract<SessionInput, { readonly kind: "resume" }>,
        digest: SessionInputDigest,
    ): Promise<SessionInputRecord | undefined> {
        return withGoalMutationGate(this.store, goalId, async () => {
            const latest = await this.store.restore(goalId);
            if (latest === undefined) return undefined;
            const existing = findSessionInputRecord(latest, input.inputId);
            if (existing !== undefined) return existing;
            const entry: SessionInputRecord = {
                inputId: input.inputId,
                kind: "resume",
                digest,
                sequence: nextSessionInputSequence(latest),
                status: "applied",
                admittedAtRevision: (latest.state.commitRevision ?? 0) + 1,
                targetRunId: input.runId,
                appliedRunId: latest.state.run.id,
            };
            const nextGoal: Goal = {
                ...latest,
                state: {
                    ...latest.state,
                    inputLedger: [...(latest.state.inputLedger ?? []), entry],
                },
            };
            await this.committer.commit(nextGoal, { sessionState: "caller" });
            return entry;
        });
    }

    /** 以只读核对等待目标 Run 到达等待或终态；通知丢失由核对周期补齐。 */
    private waitForRunOutcome(goalId: string, runId: string): Promise<GoalSessionState | undefined> {
        return new Promise((resolve) => {
            let finished = false;
            const finish = (state: GoalSessionState | undefined): void => {
                if (finished) return;
                finished = true;
                unsubscribe();
                resolve(state);
            };
            const check = async (): Promise<void> => {
                if (finished) return;
                let state: GoalSessionState | undefined;
                try {
                    state = await this.readSessionState(goalId);
                } catch (error) {
                    this.onBackgroundFailure?.(goalId, error);
                    return;
                }
                if (state === undefined) {
                    finish(undefined);
                    return;
                }
                if (state.runId === runId) {
                    if (state.runStatus === "waiting" || isRunEnded(state.runStatus)) {
                        finish(state);
                    }
                    return;
                }
                // Run 已被后继 Run 替换：目标 Run 的终态在归档历史中。
                const archivedStatus = await this.archivedRunStatus(goalId, runId);
                if (archivedStatus !== undefined) {
                    finish({ ...state, runId, runStatus: archivedStatus });
                }
            };
            const unsubscribe = this.revisionMonitor.observe(goalId, (signal) => {
                if (signal.kind === "revision_changed") void check();
            });
            void check();
        });
    }

    private async archivedRunStatus(goalId: string, runId: string): Promise<GoalSessionState["runStatus"] | undefined> {
        const goal = await this.store.restore(goalId);
        return goal?.state.completedRuns?.find((record) => record.runId === runId)?.status;
    }

    /**
     * 顺序消费宿主提供的异步输入来源。
     *
     * @remarks 每条输入先等待持久化受理再读取下一项；业务拒绝继续消费，基础设施
     * 失败停止该来源且不预取。解除句柄或停止消费后，迟到的输入不会被受理。
     */
    async consumeSessionInputs(
        goalId: string,
        sessionId: string,
        inputs: AsyncIterable<SessionInput>,
    ): Promise<SessionInputConsumptionResult> {
        const stopped = deferredSignal();
        const consumer = {
            stopped: false,
            stop: () => {
                consumer.stopped = true;
                stopped.resolve();
            },
        };
        let consumers = this.sessionConsumers.get(sessionId);
        if (consumers === undefined) {
            consumers = new Set();
            this.sessionConsumers.set(sessionId, consumers);
        }
        consumers.add(consumer);
        try {
            const iterator = inputs[Symbol.asyncIterator]();
            while (true) {
                let next: IteratorResult<SessionInput> | typeof STOPPED;
                try {
                    next = await Promise.race([iterator.next(), stopped.promise]);
                } catch (error) {
                    return { reason: "failed", error };
                }
                // 停止消费后不再等待挂起的 next()，也不受理迟到项；来源资源归宿主。
                if (next === STOPPED || consumer.stopped) {
                    this.requestInputSourceCleanup(goalId, iterator, "stopped");
                    return { reason: "stopped" };
                }
                if (next.done === true) return { reason: "completed" };
                try {
                    await this.sendSessionInput(goalId, next.value);
                } catch (error) {
                    // 受理失败是主错误；来源清理故障单独诊断，不改变该结果。
                    this.requestInputSourceCleanup(goalId, iterator, "admission_failed");
                    return { reason: "failed", error };
                }
            }
        } finally {
            consumers.delete(consumer);
            if (consumers.size === 0) this.sessionConsumers.delete(sessionId);
        }
    }

    /**
     * 请求宿主输入来源结束一次，并观察清理结果。
     *
     * @remarks
     * 至多调用一次 `iterator.return()`。同步抛错与异步拒绝都通过后台诊断通道报告
     * Goal、清理阶段与原因；消费结算与关闭不等待来源真正结束，受理失败仍是主错误。
     * @param goalId - 正在消费输入的 Goal。
     * @param iterator - 宿主提供的输入来源迭代器。
     * @param phase - 触发清理的原因。
     */
    private requestInputSourceCleanup(
        goalId: string,
        iterator: AsyncIterator<SessionInput>,
        phase: "stopped" | "admission_failed",
    ): void {
        let returned: unknown;
        try {
            returned = iterator.return?.();
        } catch (error) {
            this.reportInputSourceCleanupFailure(goalId, phase, error);
            return;
        }
        if (returned === undefined) return;
        void Promise.resolve(returned).catch((error: unknown) => {
            this.reportInputSourceCleanupFailure(goalId, phase, error);
        });
    }

    private reportInputSourceCleanupFailure(
        goalId: string,
        phase: "stopped" | "admission_failed",
        error: unknown,
    ): void {
        const message = error instanceof Error ? error.message : String(error);
        this.onBackgroundFailure?.(goalId, new Error(`input_source_cleanup:${phase}: ${message}`));
    }

    /**
     * 建立整个 Goal 的会话输出流。
     *
     * @remarks
     * 调用即注册缓冲再读取一致快照；首项为 `state_sync`。存在订阅时启动不超过
     * 一秒的提交核对任务，没有观察者时停止。订阅退出只释放自己的队列。
     *
     * @param goalId - 目标 Goal。
     * @param sessionId - 建立订阅的句柄身份。
     * @returns 独立、单消费者的输出流。
     */
    openSessionEvents(goalId: string, sessionId: string): SessionOutputStream {
        const publisher = this.executionStream ?? new InMemoryExecutionStreamPublisher();
        const stream = new GoalSessionStream({
            publisher,
            goalId,
            readState: (target) => this.readSessionState(target),
            onClosed: (closed) => {
                closed.setMonitorUnsubscribe(() => undefined);
                this.sessionStreams.get(sessionId)?.delete(closed);
            },
        });
        const unsubscribeMonitor = this.revisionMonitor.observe(goalId, () => {
            void stream.resync();
        });
        stream.setMonitorUnsubscribe(unsubscribeMonitor);
        let streams = this.sessionStreams.get(sessionId);
        if (streams === undefined) {
            streams = new Set();
            this.sessionStreams.set(sessionId, streams);
        }
        streams.add(stream);
        return stream;
    }

    /**
     * 停止全部订阅、输入消费与核对任务，并有界等待后台执行结算。
     *
     * @param options - 可选的结算期限；省略时无限等待。
     * @returns 无未结算工作时完成。
     * @throws SessionManagerCloseError 期限届满仍有未结算的输入消费或后台执行。
     * @example
     * ```ts
     * await sessions.close({ timeoutMs: 5000 });
     * ```
     */
    async close(options?: { readonly timeoutMs?: number }): Promise<void> {
        // 关闭开始后不再接纳新的推进；已提交的推进仍由下面的结算等待完成。
        this.closing = true;
        for (const streams of this.sessionStreams.values()) {
            for (const stream of [...streams]) stream.close();
        }
        this.sessionStreams.clear();
        for (const consumers of this.sessionConsumers.values()) {
            for (const consumer of consumers) consumer.stop();
        }
        this.sessionConsumers.clear();
        // 不合作的宿主 Promise 不得拖住有界关闭：中止本地调用但不等待其完成。
        for (const attachment of this.interactionAttachments.values()) {
            attachment.detached = true;
            for (const controller of [...attachment.pending.keys()]) controller.abort();
            attachment.pending.clear();
            attachment.unsubscribe();
        }
        this.interactionAttachments.clear();
        this.revisionMonitor.dispose();

        const timeoutMs = options?.timeoutMs;
        if (timeoutMs === undefined) {
            await this.waitForIdle();
            return;
        }
        let timer: unknown;
        const deadline = new Promise<"timeout">((resolve) => {
            // 期限由调用方主动等待，不适用 unref：到期前必须保持事件循环活跃。
            timer = setTimeout(() => resolve("timeout"), timeoutMs);
        });
        const settled = await Promise.race([
            this.waitForIdle().then(() => "settled" as const),
            deadline,
        ]);
        clearTimeout(timer as ReturnType<typeof setTimeout>);
        if (settled === "timeout") {
            throw new SessionManagerCloseError([
                ...new Set([
                    ...this.executions.keys(),
                    ...this.pendingPromotions.values(),
                ]),
            ]);
        }
    }

    /**
     * 等待所有已受理的后台执行任务结束。
     *
     * @remarks 该方法只用于测试与关闭结算；它不取消执行，也不释放活动名额。
     * @returns 当没有后台执行任务时完成。
     * @example
     * ```ts
     * await sessions.waitForIdle();
     * ```
     */
    async waitForIdle(): Promise<void> {
        while (this.backgroundTasks.size > 0 || this.pendingPromotions.size > 0) {
            await Promise.allSettled([...this.backgroundTasks, ...this.pendingPromotions.keys()]);
        }
    }

    private connectExistingCreate(
        request: SessionCreateRequest,
        goal: Goal,
    ): SessionCreateResult {
        const firstMessage = goal.state.messages[0];
        const creationInputId = firstMessage?.role === "user"
            && firstMessage.source.kind === "user_input"
            ? firstMessage.source.inputId
            : undefined;
        // 创建身份只认首条持久输入；后续消息不能冒充创建凭据。
        if (creationInputId !== request.inputId) {
            return this.failure(
                "INPUT_CONFLICT",
                `Goal "${request.goalId}" already exists without the requested creation input`,
            );
        }
        const record = findSessionInputRecord(goal, request.inputId);
        if (record === undefined) {
            return this.failure(
                "INPUT_CONFLICT",
                `Goal "${request.goalId}" already exists without the requested creation input`,
            );
        }
        const digest = computeSessionInputDigest({
            kind: "message",
            inputId: request.inputId,
            content: request.content,
        });
        if (record.digest !== digest || record.kind !== "message") {
            return this.failure(
                "INPUT_CONFLICT",
                `Goal "${request.goalId}" was created with a different input payload`,
            );
        }
        // 创建重试只连接原 Goal：既不推进 Run，也不把重试当作恢复指令。
        return {
            ok: true,
            existing: true,
            session: this.createHandle(request.goalId),
            receipt: toSessionInputReceipt(request.goalId, record),
        };
    }

    private createHandle(goalId: string): Session {
        return new Session(goalId, `session-${randomUUID()}`, this);
    }

    /**
     * 受理后唤醒执行所有者。
     *
     * @remarks
     * 只有新的普通消息或显式继续队列会唤醒；创建重试、只读连接和普通查询都
     * 不会。运行中或重建后仍需显式恢复的 Run 不会被唤醒，避免隐式解除恢复约束。
     */
    private wakeAfterAdmission(goalId: string, input: SessionInput): void {
        const explicitContinuation = input.kind === "queue_control" && input.action === "continue";
        if (input.kind !== "message" && input.kind !== "spec" && !explicitContinuation) return;
        if (explicitContinuation) this.explicitContinuations.add(goalId);
        if (this.executions.has(goalId)) {
            // 执行所有者正在运行：在它退出前重新检查队列，避免新受理项无人消费。
            this.pendingWakes.add(goalId);
            return;
        }
        if (this.activeGoalId !== undefined && this.activeGoalId !== goalId) return;
        const task = this.runWake(goalId, explicitContinuation);
        this.backgroundTasks.add(task);
        void task.catch(() => undefined).finally(() => {
            this.backgroundTasks.delete(task);
        });
    }

    /**
     * 在会话内联推进（交互回答、显式恢复）后继续消费队列。
     *
     * @remarks 只有终态、未暂停且仍有待处理消息的 Goal 会重新启动执行所有者；
     * 等待与运行中的结果保持原状。
     */
    private continueQueueIfEligible(goalId: string): void {
        if (this.executions.has(goalId)) return;
        if (this.activeGoalId !== undefined && this.activeGoalId !== goalId) return;
        const task = this.runWake(goalId, false);
        this.backgroundTasks.add(task);
        void task.catch(() => undefined).finally(() => {
            this.backgroundTasks.delete(task);
        });
    }

    private async runWake(goalId: string, explicitContinuation: boolean): Promise<void> {
        const goal = await this.store.restore(goalId);
        if (goal === undefined) return;
        const status = goal.state.run.status;
        const queue = goal.state.messageQueue;
        if (queue?.pause !== undefined && !explicitContinuation) return;
        if ((queue?.items.length ?? 0) === 0) return;
        if (!isRunEnded(status)) return;
        if (this.executions.has(goalId)) return;
        if (this.activeGoalId !== undefined && this.activeGoalId !== goalId) return;
        // 终态上的新受理消息或显式继续已通过持久化暂停门禁，允许创建后继 Run。
        if (status === "failed" || status === "cancelled") this.explicitContinuations.add(goalId);
        this.startExecution(goalId);
    }

    /**
     * 在提交前取得推进名额。
     *
     * @remarks
     * `acquired` 携带本次调用独占的所有权令牌；`shared` 表示同一 Goal 已有执行
     * 所有者，交由它接手；`busy` 与 `closed` 不写入任何受理状态。
     */
    private claimPromotion(goalId: string): PromotionClaim {
        if (this.closing) return { kind: "closed" };
        if (this.activeGoalId !== undefined && this.activeGoalId !== goalId) return { kind: "busy" };
        if (this.executions.has(goalId) || this.activeGoalId === goalId) return { kind: "shared" };
        this.activeGoalId = goalId;
        const token = {};
        this.promotionToken = token;
        return { kind: "acquired", token };
    }

    /** 释放本次调用独占且尚未交接的名额；共享交接与其他所有权不动。 */
    private releasePromotion(goalId: string, claim: PromotionClaim): void {
        if (claim.kind !== "acquired" || this.promotionToken !== claim.token) return;
        this.promotionToken = undefined;
        if (this.activeGoalId === goalId) this.activeGoalId = undefined;
    }

    /** 把已提交的推进交给后台执行所有者；已有执行者时由它继续消费。 */
    private handoffPromotion(
        goalId: string,
        claim: PromotionClaim,
        authorization?: { readonly runId: string; readonly authorizedActionId: string },
    ): void {
        if (claim.kind === "acquired" && this.promotionToken === claim.token) {
            this.promotionToken = undefined;
        }
        if (authorization !== undefined) {
            this.pendingAuthorizations.set(goalId, authorization);
        }
        this.startExecution(goalId);
    }

    /** 把在途推进写入纳入关闭结算，不改变其返回值或异常。 */
    private trackPromotion<T>(goalId: string, operation: Promise<T>): Promise<T> {
        const settled = operation.then(() => undefined, () => undefined);
        this.pendingPromotions.set(settled, goalId);
        void settled.finally(() => {
            this.pendingPromotions.delete(settled);
        });
        return operation;
    }

    private startExecution(goalId: string): void {
        if (this.closing) return;
        if (this.executions.has(goalId)) return;
        if (this.activeGoalId !== undefined && this.activeGoalId !== goalId) return;
        this.activeGoalId = goalId;
        const task = this.runExecution(goalId);
        this.executions.set(goalId, task);
        this.backgroundTasks.add(task);
        void task.catch(() => undefined).finally(() => {
            this.backgroundTasks.delete(task);
        });
        this.trackBackgroundTask?.("session_execution", task);
    }

    private async runExecution(goalId: string): Promise<void> {
        try {
            // 同一执行所有者在 Run 结束后继续消费队列；等待、暂停与无消息时释放名额。
            // eslint-disable-next-line no-constant-condition
            while (true) {
                const goal = await this.store.restore(goalId);
                if (goal === undefined) return;
                const status = goal.state.run.status;
                if (status === "created" || status === "running") {
                    this.alignModelBinding?.(goal.state.modelSelection);
                    const authorization = this.pendingAuthorizations.get(goalId);
                    if (authorization !== undefined) {
                        this.pendingAuthorizations.delete(goalId);
                    }
                    const result = authorization !== undefined && authorization.runId === goal.state.run.id
                        ? await this.coordinator.scheduleAuthorizedAction(
                            { goalId, runId: goal.state.run.id },
                            authorization.authorizedActionId,
                        )
                        : await this.coordinator.advance({ goalId, runId: goal.state.run.id });
                    if (!result.ok) {
                        this.onBackgroundFailure?.(goalId, new Error(`${result.error.code}: ${result.error.message}`));
                        return;
                    }
                    continue;
                }
                if (status === "waiting") return;

                const queue = goal.state.messageQueue;
                if (queue?.pause !== undefined) return;
                if ((queue?.items.length ?? 0) === 0) return;

                if (status === "failed" || status === "cancelled") {
                    if (!this.explicitContinuations.delete(goalId)) {
                        await this.pauseQueueAfterTerminalRun(goalId);
                        return;
                    }
                }
                const advanced = await this.startNextQueuedRun(goalId);
                if (!advanced) return;
            }
        } catch (error) {
            // 后台异常被观察：保留真实恢复状态，不伪装为终态或成功。
            this.onBackgroundFailure?.(goalId, error);
        } finally {
            this.executions.delete(goalId);
            if (this.activeGoalId === goalId) {
                this.activeGoalId = undefined;
                this.promotionToken = undefined;
            }
            if (this.pendingWakes.delete(goalId)) {
                this.continueQueueIfEligible(goalId);
            }
        }
    }

    /**
     * 为队首消息创建后继 Run。
     *
     * @remarks 归档旧 Run、追加真实用户消息、创建新 Run 与应用队首输入在同一
     * Snapshot 提交中完成；队列修订或队首身份失配时不创建 Run，也不跳过旧项。
     */
    private async startNextQueuedRun(goalId: string): Promise<boolean> {
        const goal = await this.store.restore(goalId);
        if (goal === undefined) return false;
        const queue = goal.state.messageQueue;
        const head = queue?.items[0];
        if (head === undefined || queue === undefined) return false;
        this.alignModelBinding?.(goal.state.modelSelection);
        const result = await this.coordinator.continue(
            { goalId, runId: goal.state.run.id },
            head.content,
            undefined,
            undefined,
            { inputId: head.inputId, queueRevision: queue.revision },
        );
        if (!result.ok) {
            this.onBackgroundFailure?.(goalId, new Error(`${result.error.code}: ${result.error.message}`));
            return false;
        }
        return true;
    }

    /** 为缺少暂停标记的失败或取消终态快照幂等补齐队列暂停。 */
    private async pauseQueueAfterTerminalRun(goalId: string): Promise<void> {
        try {
            await withGoalMutationGate(this.store, goalId, async () => {
                const latest = await this.store.restore(goalId);
                if (latest === undefined) return;
                const status = latest.state.run.status;
                if (status !== "failed" && status !== "cancelled") return;
                const messageQueue = pauseQueuedMessagesForTerminalRun(
                    latest.state.messageQueue,
                    latest.state.run,
                );
                if (messageQueue === latest.state.messageQueue) return;
                const paused: Goal = {
                    ...latest,
                    state: {
                        ...latest.state,
                        ...(messageQueue === undefined ? {} : { messageQueue }),
                    },
                };
                await this.committer.commit(paused, { sessionState: "caller" });
            });
        } catch (error) {
            this.onBackgroundFailure?.(goalId, error);
        }
    }

    private failure(code: SessionManagerErrorCode, message: string): { readonly ok: false; readonly error: { readonly code: SessionManagerErrorCode; readonly message: string } } {
        return { ok: false, error: { code, message } };
    }
}

/** 把整理不可用的稳定原因转换为面向用户的反馈。 */
function compactionUnavailableMessage(
    reason: "unsupported" | "goal_not_found" | "run_mismatch" | "not_at_safe_boundary" | "empty_window" | "not_reduced",
): string {
    switch (reason) {
        case "unsupported":
            return "Context compaction is not configured for this runtime";
        case "goal_not_found":
            return "The Goal no longer exists";
        case "run_mismatch":
            return "The Goal has advanced to another Run; retry compaction on the current Run";
        case "not_at_safe_boundary":
            return "The Goal is waiting on an external action and cannot switch context windows yet";
        case "empty_window":
            return "There is no older working window to compact";
        case "not_reduced":
            return "The compaction result was not smaller than the history it replaces";
    }
}
