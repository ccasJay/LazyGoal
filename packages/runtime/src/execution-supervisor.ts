import {
    isExecutionAbortedError,
    throwIfAborted,
    type ExecutionControl,
} from "../../execution-control/src/index";
import type { Goal, PendingAction, RunStatus } from "./domain";
import type {
    ExecutionLifecycleEvent,
    ExecutionResumeKind,
    ToolExecutionOutcome,
} from "./execution-lifecycle";
import type { TrajectoryEvent } from "./trajectory";
import {
    createGenerationSupervisionFacts,
    reduceGenerationState,
    type GenerationState,
    type GenerationSupervisionFacts,
} from "./generation-policy";
import {
    defaultSupervisionPolicy,
    type SupervisionContext,
    type SupervisionDecision,
    type SupervisionGuidanceRecord,
    type SupervisionPolicy,
} from "./supervision-policy";

/** 监督器保留的已完成/已终止请求历史上限，避免长 Run 无限积累。 */
const MAX_GENERATION_HISTORY = 16;

/**
 * 工具批次汇总结果，供 `AfterToolBatch` 事件与监督评估使用。
 *
 * @example
 * ```ts
 * const summary: ToolBatchSummary = {
 *     batchId: "batch-1", toolCallCount: 2,
 *     outcomes: { success: 2, failure: 0, rejected: 0, unknown: 0 },
 * };
 * ```
 */
export interface ToolBatchSummary {
    readonly batchId: string;
    readonly toolCallCount: number;
    readonly outcomes: Readonly<Record<ToolExecutionOutcome, number>>;
}

/**
 * 从已提交 Goal Snapshot 派生的恢复事实。
 *
 * @remarks
 * 只描述恢复时可见的入口状态；不复制 Goal 消息、待执行参数或可变持久化结构。
 *
 * @example
 * ```ts
 * const facts: ResumeSupervisionFacts = {
 *     goalId: "goal-1", runId: "run-1", status: "running",
 *     stepCount: 1, committedThroughSequence: 4, pendingSteerCount: 0,
 *     interruptionPending: false, resumeKind: "running",
 * };
 * ```
 */
export interface ResumeSupervisionFacts {
    readonly goalId: string;
    readonly runId: string;
    readonly status: RunStatus;
    readonly stepCount: number;
    readonly committedThroughSequence: number;
    readonly pendingSteerCount: number;
    readonly interruptionPending: boolean;
    readonly resumeKind: ExecutionResumeKind;
    readonly pendingActionId?: string;
    readonly pendingActionStatus?: PendingAction["status"];
    readonly pendingBatchId?: string;
    readonly pendingProgramId?: string;
}

/**
 * 从已提交 Trajectory 重建的未结算工具批次。
 *
 * @example
 * ```ts
 * const batch: ResumedToolBatch = {
 *     batchId: "batch-1", actionIds: ["action-a", "action-b"],
 *     outcomes: { "action-a": "success" },
 * };
 * ```
 */
export interface ResumedToolBatch {
    readonly batchId: string;
    readonly actionIds: readonly string[];
    readonly outcomes: Readonly<Record<string, ToolExecutionOutcome>>;
}

/**
 * 一次恢复可重建的全部瞬时监督事实。
 *
 * @example
 * ```ts
 * const state = deriveResumeSupervisionState(goal, committedEvents);
 * ```
 */
export interface ResumeSupervisionState {
    readonly facts: ResumeSupervisionFacts;
    readonly activeBatch?: ResumedToolBatch;
}

interface ActiveToolBatch {
    readonly batchId: string;
    readonly actionIds: readonly string[];
    readonly outcomes: Map<string, ToolExecutionOutcome>;
}

/**
 * 从已提交 Snapshot 与 Trajectory 事实重建瞬时监督状态。
 *
 * @remarks
 * 只读取已提交事件；已结算动作计入批次结果且不会被再次执行。没有待恢复批次时
 * 返回 `undefined` 的 `activeBatch`，不会对历史已完成批次补发评估。
 *
 * @param goal - 最新已提交 Goal 快照。
 * @param committedEvents - 该 Run 在 Snapshot 提交边界内的 Trajectory 事实；省略时仅依赖快照。
 * @returns 恢复事实与可能的未结算批次。
 *
 * @example
 * ```ts
 * const state = deriveResumeSupervisionState(goal, committedEvents);
 * ```
 */
export function deriveResumeSupervisionState(
    goal: Goal,
    committedEvents: readonly TrajectoryEvent[] = [],
): ResumeSupervisionState {
    const run = goal.state.run;
    const pendingSteerCount = (run.steerInputs ?? []).filter((input) => input.status === "pending").length;
    const interruptionPending = run.interruption?.status === "requested";
    const pendingActionId = run.pendingAction?.action.actionId;
    const pendingProgramId = run.pendingProgram?.programId;
    const pendingProgramActionId = run.pendingProgram?.action.actionId;
    const pendingBatch = run.pendingActionBatch;
    const resumeKind: ExecutionResumeKind = interruptionPending
        ? "interruption"
        : run.pendingProgram !== undefined
            ? "pending_program"
            : run.pendingSpecSubmission !== undefined
                ? "pending_spec_submission"
                : run.pendingAction !== undefined
                    ? "pending_action"
                    : pendingBatch !== undefined
                        ? "pending_batch"
                        : run.pendingThink !== undefined || run.pendingModelRepair !== undefined
                            ? "pending_repair"
                            : pendingSteerCount > 0
                                ? "pending_steer"
                                : "running";
    const facts: ResumeSupervisionFacts = {
        goalId: goal.id,
        runId: run.id,
        status: run.status,
        stepCount: run.stepCount,
        committedThroughSequence: run.committedThroughSequence,
        pendingSteerCount,
        interruptionPending,
        resumeKind,
        ...(pendingActionId === undefined ? {} : { pendingActionId }),
        ...(run.pendingAction === undefined ? {} : { pendingActionStatus: run.pendingAction.status }),
        ...(pendingBatch === undefined ? {} : { pendingBatchId: pendingBatch.batchId }),
        ...(pendingProgramId === undefined ? {} : { pendingProgramId }),
    };

    const batchEvent = [...committedEvents].reverse().find((event) => {
        if (event.eventType !== "decide_batch_accepted") return false;
        if (pendingBatch !== undefined && event.payload.batchId === pendingBatch.batchId) return true;
        if (pendingActionId !== undefined && event.payload.callIds.includes(pendingActionId)) return true;
        return pendingProgramActionId !== undefined && event.payload.callIds.includes(pendingProgramActionId);
    });
    if (batchEvent?.eventType !== "decide_batch_accepted") {
        return { facts };
    }
    const actionIds = [...batchEvent.payload.callIds];
    const outcomes: Record<string, ToolExecutionOutcome> = {};
    for (const event of committedEvents) {
        if (event.eventType !== "observation_recorded") continue;
        const actionId = event.actionId ?? event.payload.actionId;
        if (!actionIds.includes(actionId) || outcomes[actionId] !== undefined) continue;
        const observation = event.payload.observation;
        outcomes[actionId] = observation.kind === "success"
            ? "success"
            : observation.kind === "rejected" || observation.code === "TOOL_NOT_AUTHORIZED"
                ? "rejected"
                : "failure";
    }
    const settledCount = Object.keys(outcomes).length;
    const hasPendingBatchWork = pendingBatch !== undefined
        || run.pendingAction !== undefined
        || run.pendingProgram !== undefined;
    if (!hasPendingBatchWork || settledCount >= actionIds.length) {
        return { facts };
    }
    return {
        facts,
        activeBatch: {
            batchId: batchEvent.payload.batchId,
            actionIds,
            outcomes,
        },
    };
}

/**
 * 创建内部执行监督器所需的策略依赖。
 *
 * @example
 * ```ts
 * const options: ExecutionSupervisorOptions = { policy: defaultSupervisionPolicy };
 * ```
 */
export interface ExecutionSupervisorOptions {
    readonly policy?: SupervisionPolicy;
}

/**
 * 持有当前 Run 瞬时监督状态的内部 Runtime 组件。
 *
 * @remarks
 * 监督器只保存未结算批次、最近提示等瞬时信息；不保存第二份 Goal、Run 或 Snapshot
 * 状态，不调用模型或业务工具。策略评估前检查中止信号，并在返回非 `Continue` 决定后
 * 通过 `verifyCurrent` 丢弃已被 Interrupt、Steer 或快照变化淘汰的决定。
 *
 * @example
 * ```ts
 * const supervisor = new ExecutionSupervisor({ policy: defaultSupervisionPolicy });
 * const decision = await supervisor.assess(event, context);
 * ```
 */
export class ExecutionSupervisor {
    private readonly policy: SupervisionPolicy;
    private activeBatch: ActiveToolBatch | undefined;
    private pendingDirective: Exclude<SupervisionDecision, { kind: "Continue" | "Stop" }> | undefined;
    private guidanceRecord: SupervisionGuidanceRecord | undefined;
    private lastObservedEvent: ExecutionLifecycleEvent | undefined;
    private currentGenerationState: GenerationState | undefined;
    private readonly generationHistoryStates: GenerationState[] = [];

    /**
     * 创建当前 Run 的瞬时监督器。
     *
     * @param options - 可选的受限监督策略；省略时使用保守 `Continue` 策略。
     * @remarks
     * 构造函数不读取或写入持久化状态，也不发起模型或工具调用。
     */
    constructor(options: ExecutionSupervisorOptions = {}) {
        this.policy = options.policy ?? defaultSupervisionPolicy;
    }

    /** 仅由下一次真实 Decide 取走，批内已排队的工具不消费提示。 */
    takeDirective() {
        const directive = this.pendingDirective;
        this.pendingDirective = undefined;
        return directive;
    }

    /** 最近一次成功记录的非持久化提示；没有时为 `undefined`。 */
    get lastGuidance(): SupervisionGuidanceRecord | undefined {
        return this.guidanceRecord;
    }

    /** 最近一次被观察的生命周期事件；仅用于诊断与测试观察。 */
    get lastObserved(): ExecutionLifecycleEvent | undefined {
        return this.lastObservedEvent;
    }

    /**
     * 当前或最近一次模型请求的瞬时生成状态。
     *
     * @remarks
     * 只含计时、输出 Token 与终止分类，不含正文或推理内容；恢复后在新事件到达前为空。
     */
    get currentGeneration(): GenerationState | undefined {
        return this.currentGenerationState;
    }

    /**
     * 当前 Run 已终止的模型请求生成状态历史，按发生顺序排列。
     *
     * @remarks
     * 历史上限为 16 项；返回副本，调用方不能改写监督器内部记录。
     */
    get generationHistory(): readonly GenerationState[] {
        return [...this.generationHistoryStates];
    }

    /**
     * 当前监督策略可见的完整生成事实快照。
     *
     * @remarks
     * 组合当前请求状态、前一终止分类、最近终止序列与已完成请求的速度摘要；
     * 不由持久化数据重建计时。
     */
    get generationFacts(): GenerationSupervisionFacts {
        return createGenerationSupervisionFacts(this.currentGenerationState, this.generationHistoryStates);
    }

    /**
     * 观察一项生命周期事件。
     *
     * @param event - 发射器生成的完整内容无关事件。
     * @remarks
     * 观察本身不触发决定，也不修改持久化状态；内容无关计时事件会被归约为当前请求
     * 生成状态与有界历史。终止事件仅在状态首次进入终止分类时记入历史，不重复记录。
     */
    observe(event: ExecutionLifecycleEvent): void {
        this.lastObservedEvent = event;
        const previous = this.currentGenerationState;
        const next = reduceGenerationState(previous, event);
        this.currentGenerationState = next;
        if (next !== undefined
            && previous?.termination === undefined
            && next.termination !== undefined) {
            this.generationHistoryStates.push(next);
            if (this.generationHistoryStates.length > MAX_GENERATION_HISTORY) {
                this.generationHistoryStates.splice(0, this.generationHistoryStates.length - MAX_GENERATION_HISTORY);
            }
        }
    }

    /**
     * 用已提交恢复事实重置瞬时监督状态。
     *
     * @param state - 从 Snapshot 与 Trajectory 重建的恢复状态。
     */
    restore(state: ResumeSupervisionState): void {
        this.guidanceRecord = undefined;
        this.pendingDirective = undefined;
        this.currentGenerationState = undefined;
        this.generationHistoryStates.length = 0;
        this.activeBatch = state.activeBatch === undefined
            ? undefined
            : {
                batchId: state.activeBatch.batchId,
                actionIds: [...state.activeBatch.actionIds],
                outcomes: new Map(Object.entries(state.activeBatch.outcomes)),
            };
    }

    /**
     * 登记一个由模型响应产生的多调用工具批次。
     *
     * @remarks
     * 单调用不产生批次登记；恢复时使用 {@link restore} 重建。
     * @param input - 稳定批次身份与模型返回顺序中的全部 Action 身份。
     */
    registerToolBatch(input: {
        readonly batchId: string;
        readonly actionIds: readonly string[];
    }): void {
        this.activeBatch = {
            batchId: input.batchId,
            actionIds: [...new Set(input.actionIds)],
            outcomes: new Map(),
        };
    }

    /**
     * 记录一个批次动作的结算结果；批次全部结算时返回一次性汇总。
     *
     * @param actionId - 已结算的 Action 稳定标识。
     * @param outcome - 已提交 Observation 的结果分类。
     * @returns 批次刚完成时的汇总；不属于当前批次、重复结算或尚未完成时返回 `undefined`。
     */
    recordToolOutcome(
        actionId: string,
        outcome: ToolExecutionOutcome,
    ): ToolBatchSummary | undefined {
        const batch = this.activeBatch;
        if (batch === undefined || !batch.actionIds.includes(actionId)) return undefined;
        if (batch.outcomes.has(actionId)) return undefined;
        batch.outcomes.set(actionId, outcome);
        if (batch.outcomes.size < batch.actionIds.length) return undefined;
        const counts: Record<ToolExecutionOutcome, number> = {
            success: 0,
            failure: 0,
            rejected: 0,
            unknown: 0,
        };
        for (const action of batch.actionIds) {
            const result = batch.outcomes.get(action) ?? "unknown";
            counts[result] += 1;
        }
        this.activeBatch = undefined;
        return {
            batchId: batch.batchId,
            toolCallCount: batch.actionIds.length,
            outcomes: counts,
        };
    }

    /**
     * 评估一项生命周期事件并返回受限决定。
     *
     * @remarks
     * 中止信号存在时在策略调用前后检查并传播 `ExecutionAbortedError`；上下文已声明
     * 待 Steer 或待 Interrupt 时不调用策略。非 `Continue` 决定在异步策略返回后再次检查
     * 中止、上下文与 `verifyCurrent`；被淘汰的决定按 `Continue` 返回，不记录提示。
     * 策略抛错按保守 `Continue` 处理，但中止检查仍优先。
     *
     * @param event - 已发射的完整事件。
     * @param context - 当前只读监督上下文。
     * @param control - 可选的执行中止控制。
     * @param verifyCurrent - 可选的最新提交状态核验；返回 `false` 时丢弃决定。
     * @returns 经取消与失效检查后的受限决定。
     * @throws ExecutionAbortedError 当执行信号已中止时抛出。
     */
    async assess(
        event: ExecutionLifecycleEvent,
        context: SupervisionContext,
        control?: ExecutionControl,
        verifyCurrent?: () => Promise<boolean>,
    ): Promise<SupervisionDecision> {
        throwIfAborted(control);
        if (context.interruptionPending || context.pendingSteerCount > 0) {
            return { kind: "Continue" };
        }
        let decision: SupervisionDecision;
        const assessedContext: SupervisionContext = {
            ...context,
            generation: this.generationFacts,
        };
        try {
            decision = await this.policy(event, assessedContext);
        } catch (error) {
            if (isExecutionAbortedError(error)) throw error;
            decision = { kind: "Continue" };
        }
        throwIfAborted(control);
        if (context.interruptionPending || context.pendingSteerCount > 0) {
            return { kind: "Continue" };
        }
        if (decision.kind === "Continue") return decision;
        if (verifyCurrent !== undefined && !(await verifyCurrent())) {
            return { kind: "Continue" };
        }
        throwIfAborted(control);
        // 传输重试使用同一输入，不能把连接失败当作模型已经接收的任务。
        const transportRetry = decision.kind === "Recover" && decision.reason === "model_failure";
        if (decision.kind !== "Stop" && !transportRetry) this.pendingDirective = decision;
        if (decision.kind === "Inform" || decision.kind === "Recommend") {
            this.guidanceRecord = {
                kind: decision.kind,
                ...(decision.guidance === undefined ? {} : { guidance: decision.guidance }),
                ...(assessedContext.requestBudget === undefined
                    ? {} : { requestBudget: assessedContext.requestBudget }),
            };
        }
        return decision;
    }
}


