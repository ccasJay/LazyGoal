import type { ModelContextStage } from "./trajectory";
import type { TransientModelFailureReason } from "../../execution-control/src/index";
import type { RuntimeOutputTruncationKind } from "./runtime-feedback";

/**
 * 统一执行生命周期的全部事件种类。
 *
 * @remarks
 * 名称对应现有 Agent Loop、模型调用与工具结算边界；事件只用于同进程观察和监督，
 * 不写入 Goal Snapshot 或 Trajectory。
 *
 * @example
 * ```ts
 * const kinds: ExecutionLifecycleEventKind[] = ["BeforeModelRequest", "AfterToolBatch"];
 * ```
 */
export type ExecutionLifecycleEventKind =
    | "BeforeModelRequest"
    | "ModelResponseStarted"
    | "ModelResponseProgress"
    | "AfterModelResponse"
    | "ModelRequestFailed"
    | "BeforeToolExecution"
    | "AfterToolExecution"
    | "AfterToolBatch"
    | "BeforeCompletion"
    | "BudgetPressure"
    | "BeforeTermination"
    | "OnResume";

/** 一次 Run 恢复时的主要待处理状态。 */
export type ExecutionResumeKind =
    | "running"
    | "pending_action"
    | "pending_program"
    | "pending_spec_submission"
    | "pending_repair"
    | "pending_batch"
    | "pending_steer"
    | "interruption";

/** 模型响应的内容无关进度阶段。 */
export type ModelResponseProgressPhase =
    | "block_started"
    | "block_delta"
    | "block_completed"
    | "response_completed";

/** 工具执行结果的粗粒度结果分类。 */
export type ToolExecutionOutcome = "success" | "failure" | "rejected" | "unknown";

/** 模型请求失败的脱敏分类；`timeout` 表示单次请求达到请求级期限。 */
export type ModelRequestFailureKind =
    | "transient"
    | "timeout"
    | "context_window"
    | "output_truncated"
    | "request_failure"
    | "unknown";

/**
 * 一次可由监督器评估的生命周期事件载荷。
 *
 * @remarks
 * 载荷只允许身份、阶段、计数、耗时、结果分类与稳定错误码；不得包含供应商推理正文、
 * 模型流式正文、完整工具参数、工具输出、原始异常消息或用户原文。所有事件共享
 * `goalId`、`runId`、`stepIndex` 与可选 `executionUnitId` 身份。
 *
 * @example
 * ```ts
 * const report: ExecutionLifecycleReport = {
 *     kind: "BeforeModelRequest", goalId: "goal-1", runId: "run-1",
 *     stepIndex: 1, stage: "decide", repair: false,
 * };
 * ```
 */
export type ExecutionLifecycleReport =
    | {
        readonly kind: "BeforeModelRequest";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        /** 本次逻辑模型请求所属阶段。 */
        readonly stage: ModelContextStage;
        /** 是否由既有阶段纠错或续写触发。 */
        readonly repair: boolean;
    }
    | {
        readonly kind: "ModelResponseStarted";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        readonly stage: ModelContextStage;
        readonly modelCallId: string;
    }
    | {
        readonly kind: "ModelResponseProgress";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        readonly stage: ModelContextStage;
        readonly modelCallId: string;
        readonly phase: ModelResponseProgressPhase;
        readonly blockIndex?: number;
        readonly blockType?: "text" | "reasoning" | "tool_call";
        readonly deltaKind?: "text" | "reasoning" | "tool_arguments";
        /** 增量长度或完成响应块数等有界计量，不包含文本内容。 */
        readonly size?: number;
        readonly hasToolCalls?: boolean;
        /** 响应完成时供应商实报的输出 Token 数；缺失表示未知，不补零。 */
        readonly outputTokens?: number;
    }
    | {
        readonly kind: "AfterModelResponse";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        readonly stage: ModelContextStage;
        readonly modelCallId?: string;
        readonly repair: boolean;
        readonly durationMs: number;
    }
    | {
        readonly kind: "ModelRequestFailed";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        readonly stage: ModelContextStage;
        readonly attempt: number;
        readonly failureKind: ModelRequestFailureKind;
        readonly reason?: TransientModelFailureReason;
        readonly status?: number;
        readonly willRetry: boolean;
        /** 已按本次提交的失败及预算规划，供监督器复用。 */
        readonly recoveryPlan?: import("./generation-policy").TruncationRecoveryPlan;
        readonly durationMs?: number;
        /** 失败请求的本地调用身份；仅执行方报告时存在。 */
        readonly modelCallId?: string;
        /** 供应商明确报告输出长度上限时已确认的输出类型；不携带正文。 */
        readonly outputKind?: RuntimeOutputTruncationKind;
        /** 截断响应由供应商实报的输出 Token 数；缺失表示未知。 */
        readonly outputTokens?: number;
    }
    | {
        readonly kind: "BeforeToolExecution";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        readonly actionId: string;
        readonly toolId: string;
        readonly attempt?: number;
        readonly batchId?: string;
        readonly program?: { readonly programId: string; readonly callIndex: number };
    }
    | {
        readonly kind: "AfterToolExecution";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        readonly actionId: string;
        readonly toolId: string;
        readonly outcome: ToolExecutionOutcome;
        readonly code?: string;
        readonly retryable?: boolean;
        readonly attemptsStarted?: number;
        readonly durationMs?: number;
        readonly sourceSequence?: number;
        readonly batchId?: string;
        readonly program?: { readonly programId: string; readonly callIndex: number };
    }
    | {
        readonly kind: "AfterToolBatch";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        readonly batchId: string;
        readonly toolCallCount: number;
        readonly outcomes: Readonly<Record<ToolExecutionOutcome, number>>;
    }
    | {
        readonly kind: "BeforeCompletion";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        readonly decisionKind: "complete";
    }
    | {
        readonly kind: "BudgetPressure";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        readonly remainingSteps?: number;
        readonly remainingModelRequests?: number;
        readonly remainingTimeMs?: number;
        readonly estimatedRemainingRequests?: number;
        readonly prioritizeVerification: boolean;
    }
    | {
        readonly kind: "BeforeTermination";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        readonly outcome: "completed" | "failed" | "cancelled";
        /** 稳定终止原因码；不携带诊断消息正文。 */
        readonly reason?: string;
    }
    | {
        readonly kind: "OnResume";
        readonly goalId: string;
        readonly runId: string;
        readonly stepIndex: number;
        readonly executionUnitId?: string;
        readonly resumeKind: ExecutionResumeKind;
        readonly committedThroughSequence: number;
        readonly stepCount: number;
        readonly pendingSteerCount: number;
        readonly interruptionPending: boolean;
        readonly pendingActionId?: string;
        readonly pendingActionStatus?: "approved" | "awaiting_approval" | "outcome_unknown";
        readonly pendingBatchId?: string;
        readonly pendingProgramId?: string;
    };

/**
 * 生命周期发射器为事件附加的单调序号与时间戳。
 *
 * @example
 * ```ts
 * const stamp: ExecutionLifecycleStamp = { sequence: 1, occurredAt: Date.now() };
 * ```
 */
export interface ExecutionLifecycleStamp {
    /** 同一发射器内单调递增的事件序号。 */
    readonly sequence: number;
    /** 发射时的墙钟毫秒时间戳。 */
    readonly occurredAt: number;
}

/**
 * 已附加序号与时间戳的完整生命周期事件联合。
 *
 * @remarks
 * 可辨识联合按 `kind` 收窄；监督器与宿主观察者接收此完整事件。
 *
 * @example
 * ```ts
 * const observer: ExecutionLifecycleObserver = (event) => {
 *     if (event.kind === "AfterModelResponse") console.log(event.durationMs);
 * };
 * ```
 */
export type ExecutionLifecycleEvent = {
    [K in ExecutionLifecycleReport["kind"]]: Extract<ExecutionLifecycleReport, { readonly kind: K }> & ExecutionLifecycleStamp;
}[ExecutionLifecycleReport["kind"]];

/**
 * 生命周期旁路观察回调。
 *
 * @remarks
 * 回调同步执行且属于旁路观察；实现抛错不会改变执行结果或恢复语义。
 */
export type ExecutionLifecycleObserver = (event: ExecutionLifecycleEvent) => void;

/**
 * 创建生命周期发射器所需的观察与时间依赖。
 *
 * @example
 * ```ts
 * const options: ExecutionLifecycleEmitterOptions = { observer: (event) => console.log(event.kind) };
 * ```
 */
export interface ExecutionLifecycleEmitterOptions {
    readonly observer?: ExecutionLifecycleObserver;
    /** 可注入墙钟用于确定性测试；默认使用 `Date.now`。 */
    readonly clock?: () => number;
}

/**
 * 为运行时事件分配单调序号与时间戳并通知旁路观察者。
 *
 * @remarks
 * 发射器不持久化事件，也不等待异步观察者；观察者故障被隔离。监督器通过
 * `observe`/`assess` 另行消费同一份完整事件。
 *
 * @example
 * ```ts
 * const emitter = new ExecutionLifecycleEmitter({ observer: (event) => console.log(event.kind) });
 * emitter.report({
 *     kind: "BeforeModelRequest", goalId: "goal-1", runId: "run-1",
 *     stepIndex: 1, stage: "decide", repair: false,
 * });
 * ```
 */
export class ExecutionLifecycleEmitter {
    private readonly observer: ExecutionLifecycleObserver | undefined;
    private readonly clock: () => number;
    private sequence = 0;

    /**
     * 创建生命周期事件发射器。
     *
     * @param options - 可选的旁路观察者与墙钟。
     * @remarks
     * 序号从 1 开始在实例内单调递增；发射器不保留历史事件。
     */
    constructor(options: ExecutionLifecycleEmitterOptions = {}) {
        this.observer = options.observer;
        this.clock = options.clock ?? (() => Date.now());
    }

    /**
     * 发射一项生命周期事件。
     *
     * @param report - 尚未附加序号与时间戳的事件载荷。
     * @returns 已附加单调序号与时间戳的完整事件。
     */
    report(report: ExecutionLifecycleReport): ExecutionLifecycleEvent {
        this.sequence += 1;
        const event = {
            ...report,
            sequence: this.sequence,
            occurredAt: this.clock(),
        } as ExecutionLifecycleEvent;
        try {
            this.observer?.(event);
        } catch {
            // 生命周期观察是旁路，不得影响执行或恢复语义。
        }
        return event;
    }
}

/**
 * 低层模型执行向 Runtime 报告响应开始与内容无关进度所需的身份字段。
 *
 * @example
 * ```ts
 * const identity: ModelResponseLifecycleIdentity = {
 *     goalId: "goal-1", runId: "run-1", stepIndex: 1,
 *     stage: "decide", modelCallId: "call-1",
 * };
 * ```
 */
export interface ModelResponseLifecycleIdentity {
    readonly goalId: string;
    readonly runId: string;
    readonly stepIndex: number;
    readonly executionUnitId?: string;
    readonly stage: ModelContextStage;
    readonly modelCallId: string;
}

/**
 * 单次模型响应的内容无关进度事实。
 *
 * @remarks
 * 只描述块类型、增量类别、块下标和长度/块数；不得携带文本、推理正文或工具参数。
 *
 * @example
 * ```ts
 * const progress: ModelResponseProgressFact = { phase: "block_delta", blockIndex: 0, deltaKind: "text", size: 12 };
 * ```
 */
export interface ModelResponseProgressFact {
    readonly phase: ModelResponseProgressPhase;
    readonly blockIndex?: number;
    readonly blockType?: "text" | "reasoning" | "tool_call";
    readonly deltaKind?: "text" | "reasoning" | "tool_arguments";
    readonly size?: number;
    readonly hasToolCalls?: boolean;
    /** `response_completed` 时供应商实报的输出 Token 数；缺失表示未知。 */
    readonly outputTokens?: number;
}

/**
 * 由 lower-layer 模型执行实现调用的窄观察端口。
 *
 * @remarks
 * Runtime 通过 `StepExecutionInput.modelLifecycle` 下传该端口，使模型开始与流式进度
 * 可以进入统一生命周期，而不让 Runtime 反向依赖模型调用实现。端口调用为旁路观察，
 * 不得改变供应商请求、流消费或取消语义。
 *
 * @example
 * ```ts
 * const port: ModelResponseLifecyclePort = {
 *     started: (identity) => {},
 *     progress: (identity, fact) => {},
 * };
 * ```
 */
export interface ModelResponseLifecyclePort {
    /**
     * 报告一次模型响应开始生成。
     *
     * @param identity - 本次调用的稳定身份与阶段。
     */
    started(identity: ModelResponseLifecycleIdentity): void;

    /**
     * 报告一次模型响应的内容无关进度。
     *
     * @param identity - 本次调用的稳定身份与阶段。
     * @param progress - 块或响应级进度事实，不包含任何正文。
     */
    progress(identity: ModelResponseLifecycleIdentity, progress: ModelResponseProgressFact): void;
}

