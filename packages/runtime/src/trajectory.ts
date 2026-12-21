import {
    isModelAssistantMessage,
    readModelToolCalls,
    type ModelAssistantMessage,
    type NativeConversationIdentity,
} from "../../model-contracts/src/index";
import { isRecord } from "../../contracts/src/index";
import { createHash } from "node:crypto";

import type {
    AgentDecision,
    AskUserAnswer,
    ExecutionErrorCode,
    Goal,
    JsonValue,
    Observation,
    ToolCallAction,
    MemoryPatchAcceptedPayload,
    ModelContextEpochState,
} from "./domain";
import { MODEL_OUTPUT_TRUNCATED, type RuntimeFeedback } from "./runtime-feedback";
import { recoveryActions } from "./generation-policy";
import { MAX_MODEL_REQUEST_ATTEMPTS } from "./model-request-failure";
import type { SessionInputKind } from "./session-input";
import type { GoalPlanPatchOperation } from "./goal-plan";
import type {
    ContextLookupRequest,
    ContextLookupResult,
} from "./context-retrieval";
import type { GoalStore } from "./goal-store";
import type { FileChangeRef, ToolObservation } from "../../tool-core/src/index";
import {
    workspaceDeltaValidationError,
    type EffectiveSandboxScope,
    type WorkspaceDelta,
} from "../../sandbox/src/index";

/** Trajectory 事件允许出现的 Runtime 业务阶段。 */
export type TrajectoryPhase = "executing";

/** 模型请求中的动态 Section 所属阶段。 */
export type ModelContextStage = "decide" | "think";

/**
 * 一次原生模型响应实际产出的形态。
 *
 * @remarks
 * `text_answer` 表示零工具调用的正文回答，`tool_calls` 表示至少包含一个工具调用的
 * 响应。Runtime 在提交响应时按当次分级结果记录该形态，回放直接读取它，不从消息块
 * 重新推断。
 *
 * @example
 * ```ts
 * const form: ModelResponseForm = "tool_calls";
 * ```
 */
export type ModelResponseForm = "text_answer" | "tool_calls";

/**
 * 已注册动态 Section 的稳定身份元数据。
 *
 * @remarks
 * 恢复时必须与当前 Registry 中同 ID 的定义完全匹配，避免旧模板或来源语义继续提供比较基线。
 *
 * @example
 * ```ts
 * const identity: ModelContextSectionIdentity = {
 *     sectionId: "run_mode", order: 10, source: "RunState.mode",
 *     role: "user", templateId: "run-mode@1",
 * };
 * ```
 */
export interface ModelContextSectionIdentity {
    readonly sectionId: string;
    readonly order: number;
    readonly source: string;
    readonly role: "user";
    readonly templateId: string;
}

/**
 * 一次模型请求实际发送的 Section 更新及其结构化比较状态。
 *
 * @remarks
 * `projection` 是比较基线；`content` 是模型实际收到的语义更新。恢复不得从 `content`
 * 反解析当前状态。失效更新使用 `status: "invalidated"` 与 `projection: null`。
 *
 * @example
 * ```ts
 * const update: ModelContextSectionUpdate = {
 *     sectionId: "run_mode", order: 10, source: "RunState.mode",
 *     role: "user", templateId: "run-mode@1", status: "active",
 *     projection: { mode: "normal" }, content: "当前为普通模式",
 * };
 * ```
 */
export interface ModelContextSectionUpdate extends ModelContextSectionIdentity {
    /** `active` 保存当前投影；`invalidated` 保存 tombstone 状态。 */
    readonly status: "active" | "invalidated";
    /** 失效时为 null；比较状态不会从 `content` 反解析。 */
    readonly projection: JsonValue | null;
    /** 实际随该请求发给模型的完整更新文本。 */
    readonly content: string;
}

/**
 * 一次成功模型响应对应的模型可见 Section frame。
 *
 * @remarks
 * frame 只记录本请求实际发送的动态 Section 更新；空数组表示本次请求没有追加 Section
 * 消息。Frame 自身仍作为 Trajectory 事实提交，以保留阶段和 Conversation 位置；
 * modelCallId 仅关联独立的完整输入日志，不推进或重建上下文基线。
 *
 * @example
 * ```ts
 * const frame: ModelContextFramePayload = {
 *     type: "model_context_frame", stage: "decide", epochNumber: 0,
 *     conversationPosition: 1, sections: [],
 * };
 * ```
 */
export interface ModelContextFramePayload {
    /** 当前请求的原生续接身份；null 表示语义路径并结束之前的续接段。 */
    readonly nativeIdentity?: NativeConversationIdentity | null;
    /** 对应完整模型输入日志的调用身份；不作为 Section 比较或恢复基线。 */
    readonly modelCallId?: string;
    readonly type: "model_context_frame";
    readonly stage: ModelContextStage;
    readonly epochNumber: number;
    /** 该 frame 对应请求的 Conversation 插入位置。 */
    readonly conversationPosition: number;
    /** 本次请求实际发送的 Section 更新；未变化时可以为空。 */
    readonly sections: readonly ModelContextSectionUpdate[];
}

/**
 * Domain Event 的稳定事实载荷集合。
 *
 * @remarks
 * 每个事件信封绑定一个 Goal 与 Run。AskUser 回答与取消携带同一交互的 `requestId`，
 * 消费者可据此识别过期操作。
 * `think_requested` 与 `think_completed` 记录一个 Step 内的阶段控制与自由文本，不是
 * AgentDecision、Tool Observation 或完成证据。
 *
 * @example
 * ```ts
 * const answered: TrajectoryEventPayload = {
 *     type: "ask_user_answered",
 *     requestId: "ask-1",
 *     answers: [],
 * };
 * ```
 */
export type TrajectoryEventPayload =
    | {
        readonly type: "goal_created";
        readonly intent: string;
    }
    | { readonly type: "run_started" }
    | {
        readonly type: "session_input_admitted";
        readonly inputId: string;
        readonly kind: SessionInputKind;
        readonly sequence: number;
    }
    | {
        readonly type: "session_input_applied";
        readonly inputId: string;
        readonly runId: string;
        readonly messageIndex: number;
    }
    | {
        readonly type: "session_input_cleared";
        readonly inputId: string;
        readonly queueRevision: number;
    }
    | { readonly type: "steer_input_received"; readonly messageId: string }
    | { readonly type: "steer_input_applied"; readonly messageId: string; readonly messageIndex: number }
    | { readonly type: "run_interrupt_requested"; readonly requestId: string }
    | { readonly type: "run_interrupted_action_unknown"; readonly requestId: string; readonly actionId: string; readonly toolId: string }
    | {
        readonly type: "run_created";
    }
    | { readonly type: "run_resumed" }
    | {
        readonly type: "run_retry_requested";
        readonly inputId: string;
    }
    | {
        readonly type: "supervisor_promoted";
        readonly supervisorProfileId: string;
        readonly baseProfileId: string;
    }
    | { readonly type: "supervisor_released"; readonly profileId: string }
    | {
        readonly type: "goal_plan_updated";
        readonly revision: number;
        readonly operations: readonly GoalPlanPatchOperation[];
    }
    | {
        readonly type: "ask_user_answered";
        readonly requestId: string;
        readonly answers: readonly AskUserAnswer[];
    }
    | {
        readonly type: "ask_user_replied";
        readonly requestId: string;
        readonly content: string;
    }
    | {
        readonly type: "ask_user_skipped";
        readonly requestId: string;
    }
    | {
        readonly type: "decision_received";
        readonly decision: AgentDecision;
        readonly thought?: string;
    }
    | {
        readonly type: "decide_batch_accepted";
        readonly batchId: string;
        readonly callIds: readonly string[];
        readonly remainingCount: number;
    }
    | {
        readonly type: "think_requested";
        readonly requestId: string;
        readonly stepOrdinal: number;
        readonly goal: string;
    }
    | {
        readonly type: "think_completed";
        readonly requestId: string;
        readonly stepOrdinal: number;
        readonly goal: string;
        readonly output: string;
    }
    | {
        readonly type: "model_repair_attempt_started";
        readonly stage: ModelContextStage;
        readonly attempt: number;
        /** 本次调用直接针对前一次输出拒绝时，引用已提交的反馈事件和有界原因码。 */
        readonly outputRetry?: { readonly feedbackEventId: string; readonly code: string };
        readonly inputBoundary: string;
        readonly thinkRequestId?: string;
    }
    | {
        readonly type: "model_repair_feedback_recorded";
        readonly stage: ModelContextStage;
        readonly attempt: number;
        readonly feedback: RuntimeFeedback;
    }
    | {
        readonly type: "model_request_retry_recorded";
        readonly stage: ModelContextStage;
        readonly attempt: number;
        readonly reason: "rate_limited" | "service_unavailable" | "connection" | "timeout";
        readonly status?: number;
        readonly detail?: string;
    }
    | {
        readonly type: "model_response_received";
        readonly modelCallId: string;
        readonly stage: ModelContextStage;
        readonly conversationPosition: number;
        readonly epochNumber: number;
        readonly message: ModelAssistantMessage;
        /** 本次响应实际产出的形态；回放据此决定是否附带工具结果。 */
        readonly form: ModelResponseForm;
    }
    | ModelContextFramePayload
    | {
        readonly type: "context_lookup_requested";
        readonly lookupId: string;
        readonly request: ContextLookupRequest;
    }
    | {
        readonly type: "context_lookup_completed";
        readonly lookupId: string;
        readonly result: Extract<ContextLookupResult, { readonly status: "found" }>;
    }
    | {
        readonly type: "context_lookup_not_found";
        readonly lookupId: string;
        readonly result: Extract<ContextLookupResult, { readonly status: "not_found" }>;
    }
    | {
        readonly type: "context_lookup_failed";
        readonly lookupId: string;
        readonly code: string;
        readonly message: string;
    }
    | MemoryPatchAcceptedPayload
    | {
        readonly type: "context_epoch_advanced";
        readonly closedEpoch: EpochRange;
        readonly openedEpoch: ModelContextEpochState;
        readonly reason: "conversation_pruned" | "input_threshold" | "threshold_compaction" | "context_window_recovery" | "command_compaction";
        readonly memoryRevisionEventId?: string;
        /** 一轮提炼产物；省略表示本次切换不是由 Compact 产生。 */
        readonly compaction?: ContextEpochCompaction;
    }
    | {
        readonly type: "context_epoch_closed";
        readonly epoch: EpochRange;
        readonly reason: "run_completed" | "run_failed" | "run_cancelled";
    }
    | {
        readonly type: "action_staged";
        readonly action: ToolCallAction;
        readonly approvalStatus: "approved" | "awaiting_approval";
        readonly approvalKind?: "tool" | "sandbox" | undefined;
        readonly effectiveSandboxScope?: EffectiveSandboxScope | undefined;
    }
    | {
        readonly type: "program_started";
        readonly programId: string;
        readonly parentActionId: string;
        readonly codeHash: string;
        readonly workerHash: string;
        readonly nodeVersion: string;
    }
    | {
        readonly type: "program_settled";
        readonly programId: string;
        readonly parentActionId: string;
        readonly outcome: "success" | "failure" | "rejected";
    }
    | {
        readonly type: "action_approved";
        readonly actionId: string;
        readonly approvalScope?: "action" | "goal" | "workspace";
        readonly grantId?: string;
        /** 批准决定的稳定身份；持续授权按该身份暂存与激活。 */
        readonly approvalInputId?: string;
    }
    | {
        /**
         * 审批者修订了同一工具的最终参数并获批。
         *
         * @remarks 保留原请求参数与最终 canonical 参数的关联；原始暂存事实不被
         * 覆盖。
         */
        readonly type: "action_revised";
        readonly actionId: string;
        readonly reviewRef: string;
        readonly originalInput: JsonValue;
        readonly finalInput: JsonValue;
        readonly approvalScope?: "action" | "goal" | "workspace";
        readonly grantId?: string;
        /** 批准决定的稳定身份；持续授权按该身份暂存与激活。 */
        readonly approvalInputId?: string;
        /** 修订来源；程序结果信封据此重建一致的修订说明。 */
        readonly revisionSource?: "user" | "host";
        /** 修订后重新计算的实际权限范围。 */
        readonly effectiveSandboxScope?: {
            readonly extraFiles: readonly {
                readonly canonicalPath: string;
                readonly access: "read" | "write";
                readonly kind: "file" | "directory_tree";
            }[];
            readonly network: "none" | "all_outbound";
        };
        /** 因修订而失效的同批次未开始 Action 身份。 */
        readonly invalidatedBatchActionIds?: readonly string[];
    }
    | {
        /** 明确允许结果未知的操作按获批版本再次执行。 */
        readonly type: "action_reexecution_authorized";
        readonly actionId: string;
        readonly recoveryRef: string;
    }
    | {
        /** 拒绝结果未知的操作再次执行；此前效果未知的事实保持不变。 */
        readonly type: "action_reexecution_declined";
        readonly actionId: string;
        readonly recoveryRef: string;
        readonly reason: string;
    }
    | {
        readonly type: "tool_grant_revoked";
        readonly grantId: string;
        readonly scope: "goal" | "workspace";
    }
    | {
        readonly type: "sandbox_grant_revoked";
        readonly grantId: string;
        readonly scope: "goal" | "workspace";
    }
    | {
        readonly type: "action_rejected";
        readonly actionId: string;
        readonly reason: string;
    }
    | {
        readonly type: "action_recovered";
        readonly actionId: string;
        readonly replayPolicy: "safe" | "manual";
    }
    | {
        readonly type: "tool_started";
        readonly actionId: string;
        readonly toolId: string;
        readonly input: JsonValue;
        /**
         * 实际执行相对原请求的修订说明。
         *
         * @remarks 只在审批者修订过参数时存在；`input` 始终是实际执行的最终参数。
         */
        readonly revision?: {
            readonly reviewRef: string;
            readonly originalInput: JsonValue;
        };
    }
    | {
        readonly type: "tool_attempt_started";
        readonly actionId: string;
        readonly attempt: number;
    }
    | {
        readonly type: "tool_attempt_failed";
        readonly actionId: string;
        readonly attempt: number;
        readonly reason: string;
        readonly retryAfterMs?: number;
    }
    | {
        readonly type: "program_time_reserved";
        readonly programId: string;
        readonly sliceIndex: number;
        readonly milliseconds: 1000;
    }
    | {
        readonly type: "tool_finished";
        readonly actionId: string;
        readonly toolId: string;
        readonly observation: ToolObservation;
    }
    | {
        readonly type: "observation_recorded";
        readonly actionId: string;
        readonly observation: Observation;
    }
    | {
        readonly type: "run_waiting";
        readonly reason: string;
        readonly requestId?: string;
    }
    | {
        readonly type: "run_completed";
        readonly summary: string;
    }
    | {
        readonly type: "run_failed";
        readonly code: ExecutionErrorCode | string;
        readonly message: string;
    }
    | {
        readonly type: "run_cancelled";
        readonly reason: string;
    }
    | {
        readonly type: "execution_error";
        readonly code: ExecutionErrorCode | string;
        readonly message: string;
        readonly actionId?: string;
    }
    | {
        readonly type: "run_stage_declared";
        readonly stageId: string;
        readonly revision: number;
        readonly target: string;
        readonly acceptanceCriteria: readonly string[];
        readonly previousStageResultRef?: { readonly stageId: string; readonly sequence: number } | undefined;
        readonly reason?: string | undefined;
    }
    | {
        readonly type: "run_stage_rejected";
        readonly stageId: string;
        readonly revision: number;
        readonly feedback: string;
    }
    | {
        readonly type: "run_stage_accepted";
        readonly stageId: string;
        readonly revision: number;
        readonly summary?: string | undefined;
        readonly evidenceSequences?: readonly number[] | undefined;
    }
    | {
        readonly type: "context_note_declared";
        readonly noteId: string;
        readonly revision: number;
        readonly category: "decision" | "user_emphasis";
        readonly content: string;
        readonly reason?: string | undefined;
        readonly stageId?: string | undefined;
        readonly source: {
            readonly kind: "user_message" | "user_decision" | "agent_decision";
            readonly messageId?: string | undefined;
            readonly actionId?: string | undefined;
            readonly verbatimSnippet?: string | undefined;
            readonly summary?: string | undefined;
        };
        readonly supersedesNoteId?: string | undefined;
    }
    | {
        readonly type: "state_committed";
        readonly committedThroughSequence: number;
    };

/** Domain Event 的稳定事件类型名称。 */
export type TrajectoryEventType = TrajectoryEventPayload["type"];

/**
 * 计算单条文本的 canonical UTF-8 SHA-256 content hash。
 *
 * @param content - 需要绑定来源的原始文本。
 * @returns 带 `sha256:` 前缀的小写十六进制摘要。
 * @example
 * ```ts
 * const hash = computeContentHash("用户约束");
 * ```
 */
export function computeContentHash(content: string): `sha256:${string}` {
    return `sha256:${createHash("sha256").update(content, "utf8").digest("hex")}`;
}

/** Epoch 关闭时使用的完整范围。 */
export interface EpochRange {
    readonly number: number;
    readonly conversationStartIndex: number;
    readonly conversationEndIndexExclusive: number;
    readonly closedThroughSequence: number;
}

/**
 * 一个 Epoch 的阈值提炼产物。
 *
 * @remarks
 * 正文只记录仍影响接续的已验证发现、未解决问题与关键决策理由；来源范围指向被移出
 * 工作窗口的已提交事件，供恢复时核验。正文不进入 Goal 快照。
 *
 * @example
 * ```ts
 * const compaction: ContextEpochCompaction = {
 *     body: "已验证：改用原生 dialog。",
 *     sourceRunId: "run-1",
 *     firstSequence: 1,
 *     lastSequence: 12,
 *     eventIds: ["event-1", "event-12"],
 * };
 * ```
 */
export interface ContextEpochCompaction {
    /** 保留接续所需信息的压缩正文。 */
    readonly body: string;
    /** 被提炼历史的来源 Run。 */
    readonly sourceRunId: string;
    /** 来源范围的首个已提交序号。 */
    readonly firstSequence: number;
    /** 来源范围的末个已提交序号。 */
    readonly lastSequence: number;
    /** 来源范围内的代表事件身份，用于恢复核验。 */
    readonly eventIds: readonly string[];
}

interface TrajectoryEventMetadata {
    readonly goalId: string;
    readonly runId: string;
    readonly phase: TrajectoryPhase;
    readonly executionUnitId?: string;
    readonly stepIndex?: number;
    readonly actionId?: string;
    readonly parentEventId?: string;
    /** 内部程序调用的宿主身份；缺失表示普通模型 Action。 */
    readonly programId?: string;
    /** 程序内部从零开始的调用序号。 */
    readonly callIndex?: number;
}

/** 仅保存在工具返回事件的信封中，不进入模型或检索消费的 payload。 */
type ToolResultMetadata = {
    /** 按实际执行的注册项记录；未记录时不能据此推定只读。 */
    readonly readOnly?: boolean;
    /** 仅本次尝试已核验的写入；不代表该工具的全部副作用。 */
    readonly fileChanges?: readonly FileChangeRef[];
    /** 本次尝试的工作区变化有界元数据；不含文件正文，不进入模型或检索消费的 payload。 */
    readonly workspaceDelta?: WorkspaceDelta;
    /** 仅供同一 Run 核验写前解析失败是否仍适用；不含补丁、路径或文件正文。 */
    readonly prewriteFailureKey?: string;
};

type DraftForPayload<P extends TrajectoryEventPayload> =
    TrajectoryEventMetadata & {
        readonly eventType: P["type"];
        readonly payload: P;
    } & (P["type"] extends "tool_finished" ? ToolResultMetadata : {});

/**
 * 未分配服务端事件身份的 Domain Event 草稿。
 *
 * @remarks
 * 草稿只描述已经发生的事实；`eventId`、`sequence` 和 `occurredAt` 由
 * `TrajectorySink` 分配。`eventType` 与 `payload.type` 在类型和运行时都必须一致。
 * 当前状态、计划和 pending Action 等派生结果不能作为 payload 字段写入。
 *
 * @example
 * ```ts
 * const draft: TrajectoryEventDraft = {
 *     goalId: "goal-1",
 *     runId: "run-1",
 *     phase: "executing",
 *     eventType: "run_started",
 *     payload: { type: "run_started" },
 * };
 * ```
 */
export type TrajectoryEventDraft = {
    [P in TrajectoryEventPayload as P["type"]]: DraftForPayload<P>
}[TrajectoryEventType];

type EventForPayload<P extends TrajectoryEventPayload> = DraftForPayload<P> & {
    readonly eventSchemaVersion: 1;
    readonly eventId: string;
    readonly sequence: number;
    readonly occurredAt: string;
};

/**
 * 已由 TrajectorySink 分配身份和顺序的不可变 Domain Event。
 *
 * @remarks
 * `sequence` 只在同一 `(goalId, runId)` 内保证单调递增。事件是事实账本，不能被
 * Runtime State 的当前结果回写或覆盖；需要当前结果时应读取 Goal Snapshot。
 *
 * @example
 * ```ts
 * const event: TrajectoryEvent = await sink.append(draft);
 * console.log(event.sequence, event.payload.type);
 * ```
 */
export type TrajectoryEvent = {
    [P in TrajectoryEventPayload as P["type"]]: EventForPayload<P>
}[TrajectoryEventType];

/** Trajectory 消费者可见的事件分类。 */
export type TrajectoryEventCategory =
    | "lifecycle"
    | "decision"
    | "memory"
    | "action"
    | "tool"
    | "observation"
    | "terminal"
    | "commit";

/**
 * 事件的只读投影，不携带可变 payload。
 *
 * @remarks
 * 投影用于 TUI、报告等只读消费者快速建立关联；它不参与 Runtime State reduce，
 * 也不能替代原始 Domain Event。
 *
 * @example
 * ```ts
 * const view = projectTrajectoryEvent(event);
 * if (view.category === "tool") console.log(view.actionId);
 * ```
 */
export interface TrajectoryEventProjection {
    readonly eventId: string;
    readonly sequence: number;
    readonly eventType: TrajectoryEventType;
    readonly category: TrajectoryEventCategory;
    readonly phase: TrajectoryPhase;
    readonly executionUnitId?: string;
    readonly actionId?: string;
    readonly parentEventId?: string;
    /** 内部调用所属程序；省略时为普通执行事件。 */
    readonly programId?: string;
    /** 程序内部的调用位置，用于审批和审计关联。 */
    readonly callIndex?: number;
}

/**
 * 追加并分配 Domain Event 元数据的边界。
 *
 * @remarks
 * 实现必须在同一 `(goalId, runId)` 内串行分配 `sequence`，并返回不再与草稿共享
 * 可变引用的事件。追加失败必须拒绝 Promise；调用方据此停止后续状态推进。
 *
 * @example
 * ```ts
 * const sink: TrajectorySink = {
 *     async append(draft) {
 *         return allocateImmutableEvent(draft, 1);
 *     },
 * };
 * ```
 */
export interface TrajectorySink {
    /**
     * @param draft - 只包含已发生事实的事件草稿。
     * @returns 分配了事件身份、顺序和时间的不可变事件。
     * @throws 草稿违反协议或底层追加失败时拒绝。
     */
    append(draft: TrajectoryEventDraft): Promise<Readonly<TrajectoryEvent>>;
}

/**
 * 支持读取的 Trajectory 持久化边界。
 *
 * @remarks
 * 读取结果必须按 `sequence` 升序返回且不暴露可变存储引用；缺少对应轨迹时应返回
 * 空数组。提交边界由 Goal Snapshot 提供，不能由该接口根据 marker 自行推导。
 *
 * @example
 * ```ts
 * const events = await store.read({ goalId: "goal-1", runId: "run-1" });
 * ```
 */
export interface TrajectoryStore extends TrajectorySink {
    /**
     * @param query - Goal/Run 必选键和可选的闭区间序列范围。
     * @returns 按 `sequence` 排序的不可变事件列表。
     * @throws 事件文件损坏或底层读取失败时拒绝。
     */
    read(query: TrajectoryReadQuery): Promise<readonly TrajectoryEvent[]>;

    /**
     * @param query - Goal/Run 必选键和可选的闭区间序列范围与排除项。
     * @param committedThroughSequence - 最新有效 Goal Snapshot 记录的提交边界。
     * @returns 按 Snapshot 边界分开的有效已提交事件与未提交/被取代 tail；同一 Run
     *   只保留最后一种终态类型，被放弃序号在两组中都不出现。
     * @throws 边界非法、事件文件损坏或底层读取失败时拒绝。
     */
    readWithBoundary(
        query: TrajectoryReadQuery,
        committedThroughSequence: number,
    ): Promise<Readonly<TrajectoryReadResult>>;
}

// Trajectory 不提供 durable Outbox、异步重试或原子双写，也不通过 replay 恢复 Runtime。

/**
 * Trajectory 的增量读取端口。
 *
 * @remarks
 * 调用方必须已经通过同一 Store 实例读取并校验过 `afterSequence` 及之前的全部事件。
 * 实现只校验 `afterSequence` 之后的后缀，因此不能替代 {@link TrajectoryStore.read}
 * 的全量 fail-closed 校验；索引缺失、损坏或身份不匹配时调用方应回退到全量读取。
 *
 * @example
 * ```ts
 * const suffix = await store.readAfter(
 *     { goalId: "goal-1", runId: "run-1", afterSequence: 42 },
 *     50,
 * );
 * console.log(suffix.committed.length);
 * ```
 */
export interface TrajectoryIncrementalReadPort {
    /**
     * @param query - Goal/Run 与已校验前缀的最后序号。
     * @param committedThroughSequence - 最新有效 Goal Snapshot 记录的提交边界。
     * @returns 只包含 `afterSequence` 之后事件并按提交边界分类的结果。
     * @throws 边界非法、后缀损坏或存储读取失败时拒绝；索引不可用时由实现回退全量读取。
     */
    readAfter(
        query: {
            readonly goalId: string;
            readonly runId: string;
            readonly afterSequence: number;
        },
        committedThroughSequence: number,
    ): Promise<Readonly<TrajectoryReadResult>>;
}

/**
 * Trajectory 派生索引的显式刷新端口。
 *
 * @remarks
 * 实现可以把可重建索引的写入推迟到提交边界。调用方在追加批次结束后调用
 * `flushIndex`，使索引不必对每条事件开启事务。索引不是恢复权威，也不影响
 * 已落盘的 JSONL 事实；刷新失败时实现丢弃该批索引写入并在后续读取时从
 * 事实源修复，调用方不因派生索引失败而回滚已完成的追加。
 *
 * @example
 * ```ts
 * await store.flushIndex?.("goal-1", "run-1");
 * ```
 */
export interface TrajectoryIndexFlushPort {
    /**
     * @param goalId - 事件所属 Goal。
     * @param runId - 事件所属 Run。
     * @returns 缓冲已提交或索引修复状态已失效时 resolve。
     * @throws 标识非法或无法打开索引时拒绝；已打开索引的事务错误由实现内部处理。
     */
    flushIndex(goalId: string, runId: string): Promise<void>;
}

/** Trajectory 按 Goal、Run 和序列范围读取的查询条件。 */
export interface TrajectoryReadQuery {
    /** Goal 稳定标识。 */
    readonly goalId: string;
    /** Run 稳定标识。 */
    readonly runId: string;
    /** 可选的最小序列（包含）。 */
    readonly fromSequence?: number;
    /** 可选的最大序列（包含）。 */
    readonly toSequence?: number;
    /** 可选：Snapshot 记录的被放弃事实序号；与提交水位共同定义可见性。 */
    readonly excludedSequences?: readonly number[];
}

/**
 * 以 Goal Snapshot 提交边界分类后的 Trajectory 读取结果。
 *
 * @remarks
 * `committed` 包含序号不大于 Snapshot 边界且未被更晚终态类型取代的事件。同一 Run
 * 只保留最后一种终态类型；水位内被取代的旧终态事实不出现在任何一组结果中，序号
 * 大于边界的事件保留在 `uncommittedTail` 中供同次提交认领。两组结果都不代表可
 * replay 的 Runtime State。
 *
 * @example
 * ```ts
 * const result = await store.readWithBoundary(
 *     { goalId: "goal-1", runId: "run-1" },
 *     goal.state.run.committedThroughSequence ?? 0,
 * );
 * console.log(result.uncommittedTail.length);
 * ```
 */
export interface TrajectoryReadResult {
    readonly committed: readonly TrajectoryEvent[];
    readonly uncommittedTail: readonly TrajectoryEvent[];
}

/**
 * 读取一个 Run 的最新提交边界。
 *
 * @remarks
 * 当前 Run 使用 `state.run.committedThroughSequence`；已完成的 Run 使用其
 * `completedRuns` 记录；未知 Run 或无记录时返回 0。该值只来自 Goal Snapshot，
 * 不得由 Trajectory 或索引自行推导。
 *
 * @param goal - 提供 Run 边界的 Goal Snapshot。
 * @param runId - 目标 Run 的稳定标识。
 * @returns 该 Run 的最大已提交序号；无记录时为 0。
 *
 * @example
 * ```ts
 * const watermark = trajectoryWatermark(goal, "run-1");
 * ```
 */
export function trajectoryWatermark(goal: Pick<Goal, "state">, runId: string): number {
    return goal.state.run.id === runId
        ? goal.state.run.committedThroughSequence ?? 0
        : goal.state.completedRuns?.find((record) => record.runId === runId)
            ?.committedThroughSequence ?? 0;
}

/**
 * 一个 Run 的提交水位与被放弃事实序号。
 *
 * @remarks
 * 两项都只来自 Goal Snapshot；读取实现必须先排除被放弃序号，再按水位分类，
 * 才能保证已提交视图与模型恢复看到同一组事实。
 *
 * @example
 * ```ts
 * const visibility = trajectoryVisibility(goal, "run-1");
 * ```
 */
export interface TrajectoryVisibility {
    /** 该 Run 的最大已提交序号。 */
    readonly committedThroughSequence: number;
    /** 已写入轨迹但被更晚决定放弃的事实序号，按升序排列。 */
    readonly excludedSequences: readonly number[];
}

/**
 * 读取一个 Run 的统一可见性边界。
 *
 * @remarks
 * 当前 Run 使用自身字段；已完成的 Run 使用其归档记录；未知 Run 或缺少快照时
 * 水位为 0 且没有排除项。
 *
 * @param goal - 提供 Run 边界与排除项的 Goal Snapshot。
 * @param runId - 目标 Run 的稳定标识。
 * @returns 该 Run 的提交水位与排除项。
 * @example
 * ```ts
 * const { committedThroughSequence, excludedSequences } = trajectoryVisibility(goal, "run-1");
 * ```
 */
export function trajectoryVisibility(
    goal: Pick<Goal, "state">,
    runId: string,
): TrajectoryVisibility {
    if (goal.state.run.id === runId) {
        return {
            committedThroughSequence: goal.state.run.committedThroughSequence ?? 0,
            excludedSequences: goal.state.run.excludedFactSequences ?? [],
        };
    }
    const completed = goal.state.completedRuns?.find((record) => record.runId === runId);
    return {
        committedThroughSequence: completed?.committedThroughSequence ?? 0,
        excludedSequences: completed?.excludedFactSequences ?? [],
    };
}

/**
 * 读取 Trajectory 并使用最新有效 Goal Snapshot 的提交边界完成分类。
 *
 * @param goalStore - 提供恢复权威 Snapshot 的只读 Port。
 * @param trajectoryStore - 提供事件读取的只读/追加 Port；本函数不会追加事件。
 * @param query - Goal/Run 标识和可选序列范围。
 * @returns 已提交事件与未提交 tail；当前 Run 使用当前边界，已完成 Run 使用其
 *   `completedRuns` 记录的边界，未知 Run 或缺少 Snapshot 时全部事件归入 tail。
 * @throws 底层 Snapshot 或 Trajectory 读取失败时拒绝。
 * @example
 * ```ts
 * const result = await readTrajectoryAtSnapshot(
 *     goalStore,
 *     trajectoryStore,
 *     { goalId: "goal-1", runId: "run-1" },
 * );
 * ```
 */
export async function readTrajectoryAtSnapshot(
    goalStore: GoalStore,
    trajectoryStore: TrajectoryStore,
    query: TrajectoryReadQuery,
): Promise<Readonly<TrajectoryReadResult>> {
    const goal = await goalStore.restore(query.goalId);
    const visibility = goal === undefined
        ? { committedThroughSequence: 0, excludedSequences: [] }
        : trajectoryVisibility(goal, query.runId);

    return trajectoryStore.readWithBoundary(
        { ...query, excludedSequences: visibility.excludedSequences },
        visibility.committedThroughSequence,
    );
}

/**
 * 与 Domain Event 分离的诊断记录写入边界。
 *
 * @remarks
 * Trace 可记录耗时、Provider metadata、脱敏后的原始请求/响应和异常，但不进入
 * Trajectory，也不参与 Snapshot 恢复。TraceSink 故障由调用方隔离，不得改写领域事实。
 *
 * @example
 * ```ts
 * const traceSink: DiagnosticTraceSink = {
 *     async append(record) {
 *         console.debug(record.kind);
 *     },
 * };
 * ```
 */
export interface DiagnosticTraceSink {
    /**
     * @param record - 已完成脱敏和大小限制的诊断记录。
     * @returns 记录完成后 resolve。
     * @throws 底层 Trace 写入失败；调用方不得因此改变 Snapshot 语义。
     */
    append(record: TraceRecord): Promise<void>;
}

/**
 * Diagnostic Trace 的最小记录格式。
 *
 * @remarks
 * `payload` 是诊断事实而不是可恢复状态；原始模型内容是否允许写入由上层脱敏策略决定。
 *
 * @example
 * ```ts
 * const record: TraceRecord = {
 *     traceSchemaVersion: 1,
 *     traceId: "trace-1",
 *     goalId: "goal-1",
 *     runId: "run-1",
 *     kind: "model_request",
 *     occurredAt: new Date().toISOString(),
 *     payload: { provider: "test" },
 * };
 * ```
 */
export interface TraceRecord {
    readonly traceSchemaVersion: 1;
    readonly traceId: string;
    readonly goalId: string;
    readonly runId: string;
    readonly kind: string;
    readonly occurredAt: string;
    readonly executionUnitId?: string;
    readonly payload: JsonValue;
}

/** 轨迹协议稳定错误代码。 */
export const TRAJECTORY_PROTOCOL_ERROR_CODE = "TRAJECTORY_PROTOCOL_ERROR" as const;

/** Domain Event 追加失败的稳定错误代码。 */
export const TRAJECTORY_APPEND_FAILED_CODE = "TRAJECTORY_APPEND_FAILED" as const;

/** Snapshot 成功后提交 marker 追加失败的稳定错误代码。 */
export const TRAJECTORY_COMMIT_MARKER_FAILED_CODE = "TRAJECTORY_COMMIT_MARKER_FAILED" as const;

/**
 * Domain Event 草稿或事件违反稳定协议时抛出的错误。
 *
 * @example
 * ```ts
 * try {
 *     assertValidTrajectoryEventDraft(input);
 * } catch (error) {
 *     if (error instanceof TrajectoryProtocolError) console.error(error.code);
 * }
 * ```
 */
export class TrajectoryProtocolError extends Error {
    readonly code = TRAJECTORY_PROTOCOL_ERROR_CODE;

    constructor(message: string) {
        super(message);
        this.name = "TrajectoryProtocolError";
    }
}

/**
 * Domain Event 追加失败时抛出的稳定错误。
 *
 * @remarks
 * Runtime 会在外部效果或状态转换前暴露此错误并停止继续推进；已有事件和旧
 * Snapshot 不会被回写或删除。
 *
 * @example
 * ```ts
 * if (error instanceof TrajectoryAppendError) {
 *     console.error(error.code);
 * }
 * ```
 */
export class TrajectoryAppendError extends Error {
    readonly code = TRAJECTORY_APPEND_FAILED_CODE;

    constructor(message: string, options?: { readonly cause?: unknown }) {
        super(message, options);
        this.name = "TrajectoryAppendError";
    }
}

/**
 * Snapshot 已保存但 `state_committed` marker 未能追加时抛出的稳定错误。
 *
 * @remarks
 * 该错误不回滚已经保存的 Snapshot；恢复和消费者仍以 Snapshot 的提交边界为准。
 *
 * @example
 * ```ts
 * if (error instanceof TrajectoryCommitMarkerError) {
 *     // Snapshot 已经是恢复权威，等待诊断或重试 marker。
 * }
 * ```
 */
export class TrajectoryCommitMarkerError extends Error {
    readonly code = TRAJECTORY_COMMIT_MARKER_FAILED_CODE;

    constructor(message: string, options?: { readonly cause?: unknown }) {
        super(message, options);
        this.name = "TrajectoryCommitMarkerError";
    }
}

const TRAJECTORY_EVENT_TYPES: ReadonlySet<TrajectoryEventType> = new Set([
    "goal_created",
    "run_started",
    "session_input_admitted",
    "session_input_applied",
    "session_input_cleared",
    "steer_input_received",
    "steer_input_applied",
    "run_interrupt_requested",
    "run_interrupted_action_unknown",
    "run_created",
    "run_resumed",
    "run_retry_requested",
    "supervisor_promoted",
    "supervisor_released",
    "goal_plan_updated",
    "ask_user_answered",
    "ask_user_replied",
    "ask_user_skipped",
    "decision_received",
    "decide_batch_accepted",
    "think_requested",
    "think_completed",
    "model_repair_attempt_started",
    "model_repair_feedback_recorded",
    "model_request_retry_recorded",
    "model_context_frame",
    "model_response_received",
    "context_lookup_requested",
    "context_lookup_completed",
    "context_lookup_not_found",
    "context_lookup_failed",
    "memory_patch_accepted",
    "action_staged",
    "program_started",
    "program_settled",
    "action_approved",
    "action_revised",
    "action_reexecution_authorized",
    "action_reexecution_declined",
    "tool_grant_revoked",
    "sandbox_grant_revoked",
    "action_rejected",
    "action_recovered",
    "tool_started",
    "tool_attempt_started",
    "tool_attempt_failed",
    "program_time_reserved",
    "tool_finished",
    "observation_recorded",
    "run_waiting",
    "run_completed",
    "run_failed",
    "run_cancelled",
    "context_epoch_advanced",
    "context_epoch_closed",
    "run_stage_declared",
    "run_stage_rejected",
    "run_stage_accepted",
    "context_note_declared",
    "execution_error",
    "state_committed",
]);

const TRAJECTORY_PHASES: ReadonlySet<TrajectoryPhase> = new Set([
    "executing",
]);

const DERIVED_PAYLOAD_KEYS = new Set([
    "currentRunStatus",
    "currentPlan",
    "currentPendingAction",
]);

function assertNonEmptyString(value: unknown, field: string): asserts value is string {
    if (typeof value !== "string" || value.length === 0) {
        throw new TrajectoryProtocolError(`${field} must be a non-empty string`);
    }
}

function assertNonBlankString(value: unknown, field: string): asserts value is string {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new TrajectoryProtocolError(`${field} must contain non-whitespace text`);
    }
}

function assertPositiveInteger(value: unknown, field: string): asserts value is number {
    if (!Number.isSafeInteger(value) || (value as number) < 1) {
        throw new TrajectoryProtocolError(`${field} must be a positive safe integer`);
    }
}

function assertOptionalNonEmptyString(value: unknown, field: string): void {
    if (value !== undefined) assertNonEmptyString(value, field);
}

function assertAllowedKeys(
    record: Record<string, unknown>,
    allowedKeys: readonly string[],
    label: string,
): void {
    if (Object.keys(record).some((key) => !allowedKeys.includes(key))) {
        throw new TrajectoryProtocolError(`${label} contains unknown fields`);
    }
}

function assertNonNegativeInteger(
    value: unknown,
    field: string,
    message = `${field} is invalid`,
): asserts value is number {
    if (!Number.isSafeInteger(value) || (value as number) < 0) {
        throw new TrajectoryProtocolError(message);
    }
}

function assertOneOf(
    value: unknown,
    allowedValues: readonly string[],
    message: string,
): void {
    if (typeof value !== "string" || !allowedValues.includes(value)) {
        throw new TrajectoryProtocolError(message);
    }
}

function assertApprovalGrantFields(
    payload: Record<string, unknown>,
    eventType: "action_approved" | "action_revised",
    requireScopeForGrant: boolean,
): void {
    if (payload.approvalScope !== undefined) {
        assertOneOf(payload.approvalScope, ["action", "goal", "workspace"], `${eventType}.approvalScope is invalid`);
    }
    assertOptionalNonEmptyString(payload.grantId, `${eventType}.grantId`);
    if (payload.approvalScope !== undefined
        && ((payload.approvalScope === "action") !== (payload.grantId === undefined))) {
        throw new TrajectoryProtocolError(`${eventType} scope and Grant identity are inconsistent`);
    }
    if (requireScopeForGrant && payload.approvalScope === undefined && payload.grantId !== undefined) {
        throw new TrajectoryProtocolError(`${eventType} Grant requires an approval scope`);
    }
}

function assertRuntimeFeedback(value: unknown, stage: unknown, attempt: unknown): void {
    const field = "model_repair_feedback_recorded.feedback";
    if (!isRecord(value)
        || Object.keys(value).some((key) => ![
            "goalId", "runId", "executionUnitId", "stepOrdinal", "stage", "origin", "code",
            "attempt", "issues", "constraints", "recoveryAction",
        ].includes(key))) {
        throw new TrajectoryProtocolError(`${field} has an invalid shape`);
    }
    for (const key of ["goalId", "runId", "executionUnitId", "code"] as const) {
        assertNonEmptyString(value[key], `${field}.${key}`);
    }
    assertPositiveInteger(value.stepOrdinal, `${field}.stepOrdinal`);
    assertPositiveInteger(value.attempt, `${field}.attempt`);
    if (value.stage !== stage || value.attempt !== attempt) {
        throw new TrajectoryProtocolError(`${field} stage and attempt must match the event`);
    }
    // completion_review 来源已随完成审查链路退役；轨迹是只追加日志且没有版本字段，保留该字面量只为读取历史轨迹。
    if (![
        "response_parse", "output_contract", "decision_semantics", "tool_selection", "tool_input",
        "completion_evidence", "completion_review", "memory_patch",
    ].includes(value.origin as string)) {
        throw new TrajectoryProtocolError(`${field}.origin is invalid`);
    }
    if (value.recoveryAction !== undefined) {
        if (value.code !== MODEL_OUTPUT_TRUNCATED) throw new TrajectoryProtocolError("Unexpected recovery action");
        assertOneOf(value.recoveryAction, recoveryActions, "Invalid recovery action");
    }
    if (!Array.isArray(value.issues) || value.issues.length > 8) {
        throw new TrajectoryProtocolError(`${field}.issues must contain at most 8 items`);
    }
    for (const [index, issue] of value.issues.entries()) {
        const issueField = `${field}.issues[${index}]`;
        if (!isRecord(issue)
            || Object.keys(issue).some((key) => !["code", "path", "message"].includes(key))) {
            throw new TrajectoryProtocolError(`${issueField} has an invalid shape`);
        }
        for (const key of ["code", "message"] as const) assertNonEmptyString(issue[key], `${issueField}.${key}`);
        if ((issue.code as string).length > 80 || (issue.message as string).length > 240) {
            throw new TrajectoryProtocolError(`${issueField} exceeds its field limit`);
        }
        if (!Array.isArray(issue.path) || issue.path.length > 8
            || issue.path.some((part) => typeof part === "string"
                ? part.length > 80
                : !Number.isSafeInteger(part) || (part as number) < 0)) {
            throw new TrajectoryProtocolError(`${issueField}.path is invalid`);
        }
    }
    if (value.constraints !== undefined
        && (!Array.isArray(value.constraints)
            || value.constraints.length > 8
            || value.constraints.some((item) => typeof item !== "string" || item.length === 0 || item.length > 240))) {
        throw new TrajectoryProtocolError(`${field}.constraints is invalid`);
    }
    assertNonEmptyString(value.code, `${field}.code`);
    if (value.code.length > 80) throw new TrajectoryProtocolError(`${field}.code exceeds its field limit`);
}

interface SimplePayloadSchema {
    readonly allowedKeys: readonly string[];
    readonly nonEmptyStrings?: readonly string[];
    readonly optionalNonEmptyStrings?: readonly string[];
    readonly nonBlankStrings?: readonly string[];
    readonly positiveIntegers?: readonly string[];
    readonly nonNegativeIntegers?: readonly string[];
    readonly enums?: readonly (readonly [key: string, allowed: readonly string[], message?: string])[];
}

const SIMPLE_FIELD_ASSERTIONS: readonly (readonly [
    keyof Omit<SimplePayloadSchema, "allowedKeys" | "enums">,
    (value: unknown, field: string) => void,
])[] = [
    ["nonEmptyStrings", assertNonEmptyString],
    ["optionalNonEmptyStrings", assertOptionalNonEmptyString],
    ["nonBlankStrings", assertNonBlankString],
    ["positiveIntegers", assertPositiveInteger],
    ["nonNegativeIntegers", assertNonNegativeInteger],
];

const SIMPLE_PAYLOAD_SCHEMAS: Readonly<Record<string, SimplePayloadSchema>> = {
    run_created: { allowedKeys: ["type"] },
    run_retry_requested: {
        allowedKeys: ["type", "inputId"],
        nonEmptyStrings: ["inputId"],
    },
    action_reexecution_authorized: {
        allowedKeys: ["type", "actionId", "recoveryRef"],
        nonEmptyStrings: ["actionId", "recoveryRef"],
    },
    action_reexecution_declined: {
        allowedKeys: ["type", "actionId", "recoveryRef", "reason"],
        nonEmptyStrings: ["actionId", "recoveryRef", "reason"],
    },
    tool_grant_revoked: {
        allowedKeys: ["type", "grantId", "scope"],
        nonEmptyStrings: ["grantId"],
        enums: [["scope", ["goal", "workspace"]]],
    },
    sandbox_grant_revoked: {
        allowedKeys: ["type", "grantId", "scope"],
        nonEmptyStrings: ["grantId"],
        enums: [["scope", ["goal", "workspace"]]],
    },
    think_requested: {
        allowedKeys: ["type", "requestId", "stepOrdinal", "goal"],
        nonEmptyStrings: ["requestId"],
        positiveIntegers: ["stepOrdinal"],
        nonBlankStrings: ["goal"],
    },
    think_completed: {
        allowedKeys: ["type", "requestId", "stepOrdinal", "goal", "output"],
        nonEmptyStrings: ["requestId"],
        positiveIntegers: ["stepOrdinal"],
        nonBlankStrings: ["goal", "output"],
    },
    program_started: {
        allowedKeys: ["type", "programId", "parentActionId", "codeHash", "workerHash", "nodeVersion"],
        nonEmptyStrings: ["programId", "parentActionId", "codeHash", "workerHash", "nodeVersion"],
    },
    program_settled: {
        allowedKeys: ["type", "programId", "parentActionId", "outcome"],
        nonEmptyStrings: ["programId", "parentActionId"],
        enums: [["outcome", ["success", "failure", "rejected"]]],
    },
    supervisor_promoted: {
        allowedKeys: ["type", "supervisorProfileId", "baseProfileId"],
        nonEmptyStrings: ["supervisorProfileId", "baseProfileId"],
    },
    supervisor_released: {
        allowedKeys: ["type", "profileId"],
        nonEmptyStrings: ["profileId"],
    },
    ask_user_replied: {
        allowedKeys: ["type", "requestId", "content"],
        nonEmptyStrings: ["requestId", "content"],
    },
    ask_user_skipped: {
        allowedKeys: ["type", "requestId"],
        nonEmptyStrings: ["requestId"],
    },
    session_input_admitted: {
        allowedKeys: ["type", "inputId", "kind", "sequence"],
        nonEmptyStrings: ["inputId"],
        positiveIntegers: ["sequence"],
        enums: [["kind", ["message", "spec", "steer", "interrupt", "respond", "resume", "queue_control", "compact"]]],
    },
    session_input_applied: {
        allowedKeys: ["type", "inputId", "runId", "messageIndex"],
        nonEmptyStrings: ["inputId", "runId"],
        nonNegativeIntegers: ["messageIndex"],
    },
    session_input_cleared: {
        allowedKeys: ["type", "inputId", "queueRevision"],
        nonEmptyStrings: ["inputId"],
        nonNegativeIntegers: ["queueRevision"],
    },
    steer_input_received: {
        allowedKeys: ["type", "messageId"],
        nonEmptyStrings: ["messageId"],
    },
    steer_input_applied: {
        allowedKeys: ["type", "messageId", "messageIndex"],
        nonEmptyStrings: ["messageId"],
        nonNegativeIntegers: ["messageIndex"],
    },
    run_interrupt_requested: {
        allowedKeys: ["type", "requestId"],
        nonEmptyStrings: ["requestId"],
    },
    run_interrupted_action_unknown: {
        allowedKeys: ["type", "requestId", "actionId", "toolId"],
        nonEmptyStrings: ["requestId", "actionId", "toolId"],
    },
    run_stage_rejected: {
        allowedKeys: ["type", "stageId", "revision", "feedback"],
        nonEmptyStrings: ["stageId", "feedback"],
        positiveIntegers: ["revision"],
    },
};

function assertSimplePayload(
    payload: Record<string, unknown>,
    eventType: string,
    schema: SimplePayloadSchema,
): void {
    assertAllowedKeys(payload, schema.allowedKeys, eventType);
    for (const [bucket, assertField] of SIMPLE_FIELD_ASSERTIONS) {
        for (const key of schema[bucket] ?? []) {
            assertField(payload[key], `${eventType}.${key}`);
        }
    }
    for (const [key, allowed, message] of schema.enums ?? []) {
        assertOneOf(payload[key], allowed, message ?? `${eventType}.${key} is invalid`);
    }
}

const MODEL_STAGES = ["decide", "think"] as const;
const MODEL_RESPONSE_FORMS = ["text_answer", "tool_calls"] as const;
const EPOCH_ADVANCE_REASONS = [
    "conversation_pruned",
    "input_threshold",
    "threshold_compaction",
    "context_window_recovery",
    "command_compaction",
] as const;
const COMPACTION_EPOCH_REASONS: ReadonlySet<string> = new Set([
    "threshold_compaction",
    "context_window_recovery",
    "command_compaction",
]);

function assertModelToolCallArguments(call: { readonly argumentsJson: string }): void {
    let argumentsValue: unknown;
    try {
        argumentsValue = JSON.parse(call.argumentsJson);
    } catch {
        throw new TrajectoryProtocolError("model_response_received contains invalid tool argument JSON");
    }
    if (!isRecord(argumentsValue)) {
        throw new TrajectoryProtocolError("model_response_received tool arguments must be an object");
    }
}

function assertModelResponseReceivedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(
        payload,
        ["type", "modelCallId", "stage", "conversationPosition", "epochNumber", "message", "form"],
        "model_response_received",
    );
    assertOneOf(payload.stage, MODEL_STAGES, "model_response_received contains invalid native response data");
    assertOneOf(payload.form, MODEL_RESPONSE_FORMS, "model_response_received contains invalid native response data");
    assertNonNegativeInteger(
        payload.conversationPosition,
        "model_response_received.conversationPosition",
        "model_response_received contains invalid native response data",
    );
    assertNonNegativeInteger(
        payload.epochNumber,
        "model_response_received.epochNumber",
        "model_response_received contains invalid native response data",
    );
    if (!isModelAssistantMessage(payload.message) || payload.message.continuation === undefined) {
        throw new TrajectoryProtocolError("model_response_received contains invalid native response data");
    }
    const toolCalls = readModelToolCalls(payload.message);
    if (payload.stage === "think" && toolCalls.length !== 0) {
        throw new TrajectoryProtocolError("model_response_received tool calls disagree with stage");
    }
    if ((payload.form === "tool_calls") !== (toolCalls.length > 0)) {
        throw new TrajectoryProtocolError("model_response_received form disagrees with its tool calls");
    }
    for (const call of toolCalls) {
        assertModelToolCallArguments(call);
    }
    assertModelContextJson(payload.message, "model_response_received.message");
    assertNonEmptyString(payload.modelCallId, "model_response_received.modelCallId");
}

function assertModelContextFrameNativeIdentity(nativeIdentity: unknown): void {
    if (nativeIdentity === undefined || nativeIdentity === null) return;
    const isGemini = isRecord(nativeIdentity) && nativeIdentity.protocol === "gemini-content";
    const isResponses = isRecord(nativeIdentity) && nativeIdentity.protocol === "openai-responses";
    const continuation = isGemini ? { identity: nativeIdentity, parts: [] }
        : isResponses ? { identity: nativeIdentity, responseItems: [] }
        : { identity: nativeIdentity };
    if (!isModelAssistantMessage({ role: "assistant", blocks: [], continuation })) {
        throw new TrajectoryProtocolError("model_context_frame.nativeIdentity is invalid");
    }
}

function assertModelContextFrameSection(
    section: unknown,
    sectionIds: Set<string>,
    previousOrder: number,
): number {
    if (!isRecord(section)) {
        throw new TrajectoryProtocolError("model_context_frame section must be an object");
    }
    if (typeof section.sectionId !== "string" || !/^[a-z][a-z0-9_]*$/.test(section.sectionId)) {
        throw new TrajectoryProtocolError("model_context_frame sectionId is invalid");
    }
    if (sectionIds.has(section.sectionId)) {
        throw new TrajectoryProtocolError("model_context_frame contains duplicate sectionId");
    }
    sectionIds.add(section.sectionId);
    if (!Number.isSafeInteger(section.order) || (section.order as number) <= previousOrder) {
        throw new TrajectoryProtocolError("model_context_frame section order is invalid");
    }
    assertNonEmptyString(section.source, "model_context_frame.source");
    assertNonEmptyString(section.templateId, "model_context_frame.templateId");
    assertOneOf(section.role, ["user"], "model_context_frame.role is invalid");
    assertOneOf(section.status, ["active", "invalidated"], "model_context_frame.status is invalid");
    assertModelContextJson(section.projection, "model_context_frame.projection");
    if ((section.status === "active") === (section.projection === null)) {
        throw new TrajectoryProtocolError("model_context_frame projection does not match status");
    }
    assertNonEmptyString(section.content, "model_context_frame.content");
    assertAllowedKeys(
        section,
        ["sectionId", "order", "source", "role", "templateId", "status", "projection", "content"],
        "model_context_frame section",
    );
    return section.order as number;
}

function assertModelContextFramePayload(payload: Record<string, unknown>): void {
    assertModelContextFrameNativeIdentity(payload.nativeIdentity);
    assertOptionalNonEmptyString(payload.modelCallId, "model_context_frame.modelCallId");
    assertAllowedKeys(
        payload,
        ["type", "stage", "epochNumber", "conversationPosition", "sections", "modelCallId", "nativeIdentity"],
        "model_context_frame",
    );
    assertOneOf(payload.stage, MODEL_STAGES, "model_context_frame.stage is invalid");
    assertNonNegativeInteger(payload.epochNumber, "model_context_frame.epochNumber");
    assertNonNegativeInteger(payload.conversationPosition, "model_context_frame.conversationPosition");
    if (!Array.isArray(payload.sections)) {
        throw new TrajectoryProtocolError("model_context_frame.sections must be an array");
    }
    const sectionIds = new Set<string>();
    let previousOrder = -1;
    for (const section of payload.sections) {
        previousOrder = assertModelContextFrameSection(section, sectionIds, previousOrder);
    }
}

function assertAskUserAnswerItem(answer: unknown): void {
    if (!isRecord(answer)
        || typeof answer.questionId !== "string"
        || !answer.questionId
        || !Array.isArray(answer.optionIds)
        || answer.optionIds.some((id: unknown) => typeof id !== "string" || !id)
        || (answer.otherText !== undefined && typeof answer.otherText !== "string")) {
        throw new TrajectoryProtocolError("ask_user_answered contains invalid answer");
    }
}

function assertAskUserAnsweredPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "requestId", "answers"], "ask_user_answered");
    assertNonEmptyString(payload.requestId, "ask_user_answered.requestId");
    if (!Array.isArray(payload.answers)) {
        throw new TrajectoryProtocolError("ask_user_answered answers must be an array");
    }
    for (const answer of payload.answers) {
        assertAskUserAnswerItem(answer);
    }
}

function assertContextEpochAdvancedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(
        payload,
        ["type", "closedEpoch", "openedEpoch", "reason", "memoryRevisionEventId", "compaction"],
        "context_epoch_advanced",
    );
    if (!isRecord(payload.closedEpoch) || !isRecord(payload.openedEpoch)) {
        throw new TrajectoryProtocolError("context_epoch_advanced payload is invalid");
    }
    assertOneOf(payload.reason, EPOCH_ADVANCE_REASONS, "context_epoch_advanced payload is invalid");
    assertEpochRange(payload.closedEpoch);
    assertEpochState(payload.openedEpoch);
    assertOptionalNonEmptyString(payload.memoryRevisionEventId, "memoryRevisionEventId");
    const isCompactionReason = COMPACTION_EPOCH_REASONS.has(payload.reason as string);
    if (payload.compaction !== undefined) {
        assertEpochCompaction(payload.compaction);
        if (!isCompactionReason) {
            throw new TrajectoryProtocolError("context_epoch_advanced compaction requires a compaction reason");
        }
    }
    if (isCompactionReason && payload.compaction === undefined) {
        throw new TrajectoryProtocolError("context_epoch_advanced compaction reason requires a compaction payload");
    }
}

function assertRunStageDeclaredPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(
        payload,
        ["type", "stageId", "revision", "target", "acceptanceCriteria", "previousStageResultRef", "reason"],
        "run_stage_declared",
    );
    assertNonEmptyString(payload.stageId, "run_stage_declared.stageId");
    assertPositiveInteger(payload.revision, "run_stage_declared.revision");
    assertNonEmptyString(payload.target, "run_stage_declared.target");
    if (!Array.isArray(payload.acceptanceCriteria) || payload.acceptanceCriteria.length === 0) {
        throw new TrajectoryProtocolError("run_stage_declared.acceptanceCriteria must be a non-empty array");
    }
    for (const [idx, item] of payload.acceptanceCriteria.entries()) {
        assertNonEmptyString(item, `run_stage_declared.acceptanceCriteria[${idx}]`);
    }
    if (payload.previousStageResultRef !== undefined) {
        if (!isRecord(payload.previousStageResultRef)) {
            throw new TrajectoryProtocolError("run_stage_declared.previousStageResultRef must be an object");
        }
        assertNonEmptyString(payload.previousStageResultRef.stageId, "run_stage_declared.previousStageResultRef.stageId");
        assertNonNegativeInteger(
            payload.previousStageResultRef.sequence,
            "run_stage_declared.previousStageResultRef.sequence",
            "run_stage_declared.previousStageResultRef.sequence must be non-negative integer",
        );
    }
    assertOptionalNonEmptyString(payload.reason, "run_stage_declared.reason");
}

function assertContextNoteDeclaredPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(
        payload,
        ["type", "noteId", "revision", "category", "content", "reason", "stageId", "source", "supersedesNoteId"],
        "context_note_declared",
    );
    assertNonEmptyString(payload.noteId, "context_note_declared.noteId");
    assertPositiveInteger(payload.revision, "context_note_declared.revision");
    assertOneOf(payload.category, ["decision", "user_emphasis"], "context_note_declared.category is invalid");
    assertNonEmptyString(payload.content, "context_note_declared.content");
    assertOptionalNonEmptyString(payload.reason, "context_note_declared.reason");
    assertOptionalNonEmptyString(payload.stageId, "context_note_declared.stageId");
    assertOptionalNonEmptyString(payload.supersedesNoteId, "context_note_declared.supersedesNoteId");
    if (!isRecord(payload.source)) {
        throw new TrajectoryProtocolError("context_note_declared.source must be an object");
    }
    assertAllowedKeys(
        payload.source,
        ["kind", "messageId", "actionId", "verbatimSnippet", "summary"],
        "context_note_declared.source",
    );
    assertOneOf(
        payload.source.kind,
        ["user_message", "user_decision", "agent_decision"],
        "context_note_declared.source.kind is invalid",
    );
    assertOptionalNonEmptyString(payload.source.messageId, "context_note_declared.source.messageId");
    assertOptionalNonEmptyString(payload.source.actionId, "context_note_declared.source.actionId");
    assertOptionalNonEmptyString(payload.source.verbatimSnippet, "context_note_declared.source.verbatimSnippet");
    assertOptionalNonEmptyString(payload.source.summary, "context_note_declared.source.summary");
}

function assertActionApprovedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "actionId", "approvalScope", "grantId", "approvalInputId"], "action_approved");
    assertNonEmptyString(payload.actionId, "action_approved.actionId");
    assertApprovalGrantFields(payload, "action_approved", true);
}

function assertActionRevisedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(
        payload,
        [
            "type", "actionId", "reviewRef", "originalInput", "finalInput", "approvalScope", "grantId",
            "approvalInputId", "revisionSource", "effectiveSandboxScope", "invalidatedBatchActionIds",
        ],
        "action_revised",
    );
    if (payload.invalidatedBatchActionIds !== undefined
        && (!Array.isArray(payload.invalidatedBatchActionIds)
            || !payload.invalidatedBatchActionIds.every((id) => typeof id === "string" && id.length > 0))) {
        throw new TrajectoryProtocolError("action_revised.invalidatedBatchActionIds is invalid");
    }
    assertNonEmptyString(payload.actionId, "action_revised.actionId");
    assertNonEmptyString(payload.reviewRef, "action_revised.reviewRef");
    assertApprovalGrantFields(payload, "action_revised", false);
}

function assertDecisionReceivedPayload(payload: Record<string, unknown>): void {
    if ("thought" in payload && payload.thought !== undefined && typeof payload.thought !== "string") {
        throw new TrajectoryProtocolError("thought must be a string");
    }
}

function assertToolAttemptStartedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "actionId", "attempt"], "tool_attempt_started");
    assertNonEmptyString(payload.actionId, "tool_attempt_started.actionId");
    assertPositiveInteger(payload.attempt, "tool_attempt_started.attempt");
    if (payload.attempt > 3) {
        throw new TrajectoryProtocolError("tool_attempt_started.attempt exceeds three");
    }
}

function assertToolAttemptFailedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "actionId", "attempt", "reason", "retryAfterMs"], "tool_attempt_failed");
    assertNonEmptyString(payload.actionId, "tool_attempt_failed.actionId");
    assertPositiveInteger(payload.attempt, "tool_attempt_failed.attempt");
    assertNonBlankString(payload.reason, "tool_attempt_failed.reason");
    if (payload.attempt > 3 || payload.reason.length > 120) {
        throw new TrajectoryProtocolError("tool_attempt_failed exceeds its bounds");
    }
    if (payload.retryAfterMs !== undefined
        && (!Number.isSafeInteger(payload.retryAfterMs)
            || (payload.retryAfterMs as number) < 0
            || (payload.retryAfterMs as number) > 30_000)) {
        throw new TrajectoryProtocolError("tool_attempt_failed.retryAfterMs is invalid");
    }
}

function assertProgramTimeReservedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "programId", "sliceIndex", "milliseconds"], "program_time_reserved");
    assertNonEmptyString(payload.programId, "program_time_reserved.programId");
    assertNonNegativeInteger(payload.sliceIndex, "program_time_reserved.sliceIndex", "program_time_reserved has an invalid slice");
    if (payload.milliseconds !== 1000) {
        throw new TrajectoryProtocolError("program_time_reserved has an invalid slice");
    }
}

function assertModelRepairAttemptStartedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "stage", "attempt", "inputBoundary", "thinkRequestId", "outputRetry"], "model_repair_attempt_started");
    assertOneOf(payload.stage, MODEL_STAGES, "model_repair_attempt_started stage is invalid");
    assertPositiveInteger(payload.attempt, "model_repair_attempt_started.attempt");
    const retry = payload.outputRetry;
    if (retry !== undefined) {
        if (payload.attempt === 1 || !isRecord(retry)) {
            throw new TrajectoryProtocolError("Output correction requires a previous model attempt and its feedback");
        }
        assertAllowedKeys(retry, ["feedbackEventId", "code"], "model_repair_attempt_started.outputRetry");
        assertNonBlankString(retry.feedbackEventId, "model_repair_attempt_started.outputRetry.feedbackEventId");
        assertNonBlankString(retry.code, "model_repair_attempt_started.outputRetry.code");
        if (retry.code.length > 80 || retry.code === "NO_USABLE_RESULT") {
            throw new TrajectoryProtocolError("Invalid output correction code");
        }
    }
    if (typeof payload.inputBoundary !== "string" || !/^sha256:[a-f0-9]{64}$/u.test(payload.inputBoundary)) {
        throw new TrajectoryProtocolError("model_repair_attempt_started inputBoundary is invalid");
    }
    assertOptionalNonEmptyString(payload.thinkRequestId, "model_repair_attempt_started.thinkRequestId");
}

function assertModelRepairFeedbackRecordedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "stage", "attempt", "feedback"], "model_repair_feedback_recorded");
    assertOneOf(payload.stage, MODEL_STAGES, "model_repair_feedback_recorded stage is invalid");
    assertPositiveInteger(payload.attempt, "model_repair_feedback_recorded.attempt");
    assertRuntimeFeedback(payload.feedback, payload.stage, payload.attempt);
}

function assertModelRequestRetryRecordedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "stage", "attempt", "reason", "status", "detail"], "model_request_retry_recorded");
    assertOneOf(payload.stage, MODEL_STAGES, "model_request_retry_recorded stage or reason is invalid");
    assertOneOf(
        payload.reason,
        ["rate_limited", "service_unavailable", "connection", "timeout"],
        "model_request_retry_recorded stage or reason is invalid",
    );
    assertPositiveInteger(payload.attempt, "model_request_retry_recorded.attempt");
    if (payload.attempt > MAX_MODEL_REQUEST_ATTEMPTS) {
        throw new TrajectoryProtocolError("model_request_retry_recorded exceeds its bounds");
    }
    if (payload.status !== undefined
        && (!Number.isInteger(payload.status) || (payload.status as number) < 100 || (payload.status as number) > 599)) {
        throw new TrajectoryProtocolError("model_request_retry_recorded exceeds its bounds");
    }
    if (payload.detail !== undefined
        && (typeof payload.detail !== "string" || payload.detail.trim().length === 0 || payload.detail.length > 200)) {
        throw new TrajectoryProtocolError("model_request_retry_recorded exceeds its bounds");
    }
}

function assertGoalPlanUpdatedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "revision", "operations"], "goal_plan_updated");
    assertPositiveInteger(payload.revision, "goal_plan_updated.revision");
    if (!Array.isArray(payload.operations)) {
        throw new TrajectoryProtocolError("goal_plan_updated operations must be an array");
    }
}

function assertRunWaitingPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "reason", "requestId"], "run_waiting");
    assertNonEmptyString(payload.reason, "run_waiting.reason");
    if (payload.reason === "ask_user") {
        assertNonEmptyString(payload.requestId, "run_waiting.requestId");
    } else if (payload.requestId !== undefined) {
        throw new TrajectoryProtocolError("run_waiting.requestId is only valid for ask_user");
    }
}

function assertContextEpochClosedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "epoch", "reason"], "context_epoch_closed");
    if (!isRecord(payload.epoch)) {
        throw new TrajectoryProtocolError("context_epoch_closed payload is invalid");
    }
    assertOneOf(payload.reason, ["run_completed", "run_failed", "run_cancelled"], "context_epoch_closed payload is invalid");
    assertEpochRange(payload.epoch);
}

function assertRunStageAcceptedPayload(payload: Record<string, unknown>): void {
    assertAllowedKeys(payload, ["type", "stageId", "revision", "summary", "evidenceSequences"], "run_stage_accepted");
    assertNonEmptyString(payload.stageId, "run_stage_accepted.stageId");
    assertPositiveInteger(payload.revision, "run_stage_accepted.revision");
    assertOptionalNonEmptyString(payload.summary, "run_stage_accepted.summary");
    if (payload.evidenceSequences === undefined) return;
    if (!Array.isArray(payload.evidenceSequences)) {
        throw new TrajectoryProtocolError("run_stage_accepted.evidenceSequences must be an array");
    }
    for (const seq of payload.evidenceSequences) {
        assertNonNegativeInteger(
            seq,
            "run_stage_accepted.evidenceSequences",
            "run_stage_accepted.evidenceSequences items must be non-negative integers",
        );
    }
}

const PAYLOAD_VALIDATORS: Readonly<Record<string, (payload: Record<string, unknown>) => void>> = {
    action_approved: assertActionApprovedPayload,
    action_revised: assertActionRevisedPayload,
    decision_received: assertDecisionReceivedPayload,
    tool_attempt_started: assertToolAttemptStartedPayload,
    tool_attempt_failed: assertToolAttemptFailedPayload,
    program_time_reserved: assertProgramTimeReservedPayload,
    model_repair_attempt_started: assertModelRepairAttemptStartedPayload,
    model_repair_feedback_recorded: assertModelRepairFeedbackRecordedPayload,
    model_request_retry_recorded: assertModelRequestRetryRecordedPayload,
    model_response_received: assertModelResponseReceivedPayload,
    model_context_frame: assertModelContextFramePayload,
    goal_plan_updated: assertGoalPlanUpdatedPayload,
    ask_user_answered: assertAskUserAnsweredPayload,
    run_waiting: assertRunWaitingPayload,
    context_epoch_advanced: assertContextEpochAdvancedPayload,
    context_epoch_closed: assertContextEpochClosedPayload,
    run_stage_declared: assertRunStageDeclaredPayload,
    run_stage_accepted: assertRunStageAcceptedPayload,
    context_note_declared: assertContextNoteDeclaredPayload,
};

function assertPayload(payload: unknown, eventType: unknown): void {
    if (!isRecord(payload) || payload.type !== eventType) {
        throw new TrajectoryProtocolError("payload.type must match eventType");
    }
    for (const key of DERIVED_PAYLOAD_KEYS) {
        if (key in payload) {
            throw new TrajectoryProtocolError(
                `payload must not contain derived state field: ${key}`,
            );
        }
    }
    const type = eventType as string;
    const simpleSchema = SIMPLE_PAYLOAD_SCHEMAS[type];
    if (simpleSchema !== undefined) {
        assertSimplePayload(payload, type, simpleSchema);
        return;
    }
    PAYLOAD_VALIDATORS[type]?.(payload);
}

function assertModelContextJson(value: unknown, label: string, depth = 0): asserts value is JsonValue | null {
    if (value === null) return;
    if (depth > 64) throw new TrajectoryProtocolError(`${label} exceeds maximum depth`);
    if (typeof value === "string" || typeof value === "boolean") return;
    if (typeof value === "number") {
        if (Number.isFinite(value)) return;
        throw new TrajectoryProtocolError(`${label} contains a non-finite number`);
    }
    if (Array.isArray(value)) {
        for (const item of value) assertModelContextJson(item, label, depth + 1);
        return;
    }
    if (isRecord(value)) {
        for (const [key, item] of Object.entries(value)) {
            assertModelContextJson(item, `${label}.${key}`, depth + 1);
        }
        return;
    }
    throw new TrajectoryProtocolError(`${label} must be JSON serializable`);
}

function assertEpochState(value: Record<string, unknown>): void {
    if (value.version !== 1
        || !Number.isSafeInteger(value.number) || (value.number as number) < 0
        || !Number.isSafeInteger(value.conversationStartIndex) || (value.conversationStartIndex as number) < 0
        || !Number.isSafeInteger(value.openedAtSequence) || (value.openedAtSequence as number) < 0) {
        throw new TrajectoryProtocolError("Epoch state is invalid");
    }
    if (value.compactionSourceRunId !== undefined) {
        assertNonEmptyString(value.compactionSourceRunId, "Epoch compactionSourceRunId");
    }
    const hasOriginRun = value.originRunId !== undefined;
    const hasOriginSeq = value.originOpenedAtSequence !== undefined;
    if (hasOriginRun !== hasOriginSeq) {
        throw new TrajectoryProtocolError("Epoch originRunId and originOpenedAtSequence must be paired");
    }
    if (hasOriginRun) {
        assertNonEmptyString(value.originRunId, "Epoch originRunId");
        if (!Number.isSafeInteger(value.originOpenedAtSequence) || (value.originOpenedAtSequence as number) < 0) {
            throw new TrajectoryProtocolError("Epoch originOpenedAtSequence is invalid");
        }
    }
}

function assertEpochCompaction(value: unknown): void {
    if (!isRecord(value)) {
        throw new TrajectoryProtocolError("context_epoch_advanced.compaction must be an object");
    }
    if (Object.keys(value).some((key) => ![
        "body", "sourceRunId", "firstSequence", "lastSequence", "eventIds",
    ].includes(key))) {
        throw new TrajectoryProtocolError("context_epoch_advanced.compaction contains unknown fields");
    }
    assertNonEmptyString(value.body, "context_epoch_advanced.compaction.body");
    assertNonEmptyString(value.sourceRunId, "context_epoch_advanced.compaction.sourceRunId");
    if (!Number.isSafeInteger(value.firstSequence) || (value.firstSequence as number) < 0
        || !Number.isSafeInteger(value.lastSequence) || (value.lastSequence as number) < (value.firstSequence as number)) {
        throw new TrajectoryProtocolError("context_epoch_advanced.compaction source range is invalid");
    }
    if (!Array.isArray(value.eventIds) || value.eventIds.length === 0) {
        throw new TrajectoryProtocolError("context_epoch_advanced.compaction.eventIds must be a non-empty array");
    }
    for (const [index, eventId] of (value.eventIds as unknown[]).entries()) {
        assertNonEmptyString(eventId, `context_epoch_advanced.compaction.eventIds[${index}]`);
    }
}

function assertEpochRange(value: Record<string, unknown>): void {
    if (!Number.isSafeInteger(value.number) || (value.number as number) < 0
        || !Number.isSafeInteger(value.conversationStartIndex) || (value.conversationStartIndex as number) < 0
        || !Number.isSafeInteger(value.conversationEndIndexExclusive) || (value.conversationEndIndexExclusive as number) < (value.conversationStartIndex as number)
        || !Number.isSafeInteger(value.closedThroughSequence) || (value.closedThroughSequence as number) < 0) {
        throw new TrajectoryProtocolError("Epoch range is invalid");
    }
}

/** 仅内置文件工具能逐文件报告写入版本；Shell 声明的路径不能代替证据。 */
export function recordsFileChanges(toolId: unknown): boolean {
    return toolId === "write_file" || toolId === "edit_file" || toolId === "apply_patch";
}

function assertToolResultMetadata(event: Record<string, unknown>): void {
    const { readOnly, fileChanges, workspaceDelta, prewriteFailureKey } = event;
    if (readOnly === undefined && fileChanges === undefined && workspaceDelta === undefined
        && prewriteFailureKey === undefined) return;
    if (event.eventType !== "tool_finished" || (readOnly !== undefined && typeof readOnly !== "boolean")) {
        throw new TrajectoryProtocolError("Invalid tool result metadata");
    }
    if (prewriteFailureKey !== undefined) {
        if (readOnly !== false || fileChanges !== undefined
            || typeof prewriteFailureKey !== "string" || !/^[a-f0-9]{64}$/u.test(prewriteFailureKey)
            || !isRecord(event.payload) || event.payload.toolId !== "apply_patch"
            || !isRecord(event.payload.observation) || event.payload.observation.kind !== "failure"
            || event.payload.observation.code !== "PATCH_PARSE_FAILED"
            || event.payload.observation.retryable !== false || event.payload.observation.details !== undefined) {
            throw new TrajectoryProtocolError("Invalid tool_finished prewrite failure key");
        }
    }
    if (fileChanges !== undefined) {
        if (readOnly || !isRecord(event.payload) || !recordsFileChanges(event.payload.toolId)
            || !Array.isArray(fileChanges) || fileChanges.length === 0 || fileChanges.length > 100) {
            throw new TrajectoryProtocolError("Invalid tool_finished file changes");
        }
        for (const ref of fileChanges) {
            if (!isRecord(ref)) throw new TrajectoryProtocolError("Invalid file change reference");
            assertAllowedKeys(ref, ["path", "before", "after"], "file change");
            assertNonEmptyString(ref.path, "file change path");
            if (ref.path.split("/").some(part => !part || part === "." || part === "..")
                || Buffer.byteLength(ref.path) > 4096 || /[\\:\x00-\x1f\x7f]/u.test(ref.path)) {
                throw new TrajectoryProtocolError("Invalid file change path");
            }
            const invalidHash = [ref.before, ref.after].some(
                hash => hash !== null && (typeof hash !== "string" || !/^[a-f0-9]{64}$/u.test(hash)),
            );
            if (invalidHash || (ref.before === null && ref.after === null)) {
                throw new TrajectoryProtocolError("Invalid file change digest");
            }
        }
    }
    if (workspaceDelta !== undefined) {
        if (readOnly !== false) {
            throw new TrajectoryProtocolError("Invalid tool_finished workspace delta");
        }
        const error = workspaceDeltaValidationError(workspaceDelta);
        if (error !== undefined) throw new TrajectoryProtocolError(error);
    }
}

function assertMetadata(value: unknown): asserts value is TrajectoryEventMetadata & {
    readonly eventType: TrajectoryEventType;
    readonly payload: TrajectoryEventPayload;
} {
    if (!isRecord(value)) throw new TrajectoryProtocolError("event draft must be an object");
    assertNonEmptyString(value.goalId, "goalId");
    assertNonEmptyString(value.runId, "runId");
    if (typeof value.phase !== "string" || !TRAJECTORY_PHASES.has(value.phase as TrajectoryPhase)) {
        throw new TrajectoryProtocolError("phase is invalid");
    }
    if (typeof value.eventType !== "string" || !TRAJECTORY_EVENT_TYPES.has(value.eventType as TrajectoryEventType)) {
        throw new TrajectoryProtocolError("eventType is invalid");
    }
    assertOptionalNonEmptyString(value.executionUnitId, "executionUnitId");
    assertOptionalNonEmptyString(value.actionId, "actionId");
    assertOptionalNonEmptyString(value.parentEventId, "parentEventId");
    assertOptionalNonEmptyString(value.programId, "programId");
    if (value.callIndex !== undefined
        && (!Number.isSafeInteger(value.callIndex) || (value.callIndex as number) < 0)) {
        throw new TrajectoryProtocolError("callIndex must be a non-negative integer");
    }
    if ((value.programId === undefined) !== (value.callIndex === undefined)) {
        throw new TrajectoryProtocolError("programId and callIndex must occur together");
    }
    if (
        value.stepIndex !== undefined
        && (typeof value.stepIndex !== "number"
            || !Number.isInteger(value.stepIndex)
            || value.stepIndex < 0)
    ) {
        throw new TrajectoryProtocolError("stepIndex must be a non-negative integer");
    }
    assertPayload(value.payload, value.eventType);
    assertToolResultMetadata(value);
}

/**
 * 校验事件草稿的运行时协议。
 *
 * @param draft - 可能来自外部边界的未知值。
 * @returns 无返回值；成功时 TypeScript 将其收窄为 `TrajectoryEventDraft`。
 * @throws `TrajectoryProtocolError` 当元数据、事件类型或事实 payload 非法时抛出。
 */
export function assertValidTrajectoryEventDraft(
    draft: unknown,
): asserts draft is TrajectoryEventDraft {
    assertMetadata(draft);
}

function assertEnvelope(value: unknown): asserts value is TrajectoryEvent {
    assertMetadata(value);
    const envelope = value as unknown as Record<string, unknown>;
    if (envelope.eventSchemaVersion !== 1) {
        throw new TrajectoryProtocolError("eventSchemaVersion must be 1");
    }
    assertNonEmptyString(envelope.eventId, "eventId");
    if (
        typeof envelope.sequence !== "number"
        || !Number.isInteger(envelope.sequence)
        || envelope.sequence <= 0
    ) {
        throw new TrajectoryProtocolError("sequence must be a positive integer");
    }
    assertNonEmptyString(envelope.occurredAt, "occurredAt");
    if (Number.isNaN(Date.parse(envelope.occurredAt))) {
        throw new TrajectoryProtocolError("occurredAt must be an ISO date string");
    }
}

function freezeDeep<T>(value: T, seen = new Set<object>()): T {
    if (typeof value !== "object" || value === null) return value;
    if (seen.has(value as object)) return value;
    seen.add(value as object);
    for (const child of Object.values(value as Record<string, unknown>)) {
        freezeDeep(child, seen);
    }
    return Object.freeze(value);
}

/**
 * 将带服务端元数据的事件复制并冻结。
 *
 * @param event - 已通过协议校验的事件。
 * @returns 与输入无共享可变引用的深度冻结事件。
 * @throws 事件元数据不符合协议时抛出 `TrajectoryProtocolError`。
 */
export function freezeTrajectoryEvent(event: TrajectoryEvent): Readonly<TrajectoryEvent> {
    assertEnvelope(event);
    return freezeDeep(structuredClone(event));
}

/**
 * 在测试 recorder 或 Sink 实现中为草稿分配最小事件信封。
 *
 * @param draft - 已发生事实的事件草稿。
 * @param sequence - 当前 Run 内的正整数序号。
 * @param eventId - 可选的稳定事件 ID；省略时生成进程内唯一 ID。
 * @param occurredAt - 可选的 ISO 时间；省略时使用当前 UTC 时间。
 * @returns 深度冻结的事件。
 * @throws 草稿或分配参数违反协议时抛出 `TrajectoryProtocolError`。
 */
export function allocateImmutableEvent(
    draft: TrajectoryEventDraft,
    sequence: number,
    eventId = createLocalId("event"),
    occurredAt = new Date().toISOString(),
): Readonly<TrajectoryEvent> {
    assertValidTrajectoryEventDraft(draft);
    if (!Number.isInteger(sequence) || sequence <= 0) {
        throw new TrajectoryProtocolError("sequence must be a positive integer");
    }
    assertNonEmptyString(eventId, "eventId");
    assertNonEmptyString(occurredAt, "occurredAt");
    const event = {
        ...structuredClone(draft),
        eventSchemaVersion: 1 as const,
        eventId,
        sequence,
        occurredAt,
    } as TrajectoryEvent;
    return freezeTrajectoryEvent(event);
}

/**
 * 为 Diagnostic Trace 草稿补充进程内身份并深度冻结。
 *
 * @param input - 已完成脱敏和大小限制的诊断字段。
 * @returns 可安全交给 `DiagnosticTraceSink` 的不可变记录。
 * @example
 * ```ts
 * const record = allocateDiagnosticTraceRecord({
 *     goalId: "goal-1",
 *     runId: "run-1",
 *     kind: "runtime_error",
 *     payload: { code: "EIO" },
 * });
 * ```
 */
export function allocateDiagnosticTraceRecord(
    input: Omit<TraceRecord, "traceSchemaVersion" | "traceId" | "occurredAt"> & {
        readonly occurredAt?: string;
        readonly traceId?: string;
    },
): Readonly<TraceRecord> {
    const record = {
        ...structuredClone(input),
        traceSchemaVersion: 1 as const,
        traceId: input.traceId ?? createLocalId("trace"),
        occurredAt: input.occurredAt ?? new Date().toISOString(),
    } as TraceRecord;
    return freezeDeep(record);
}

/**
 * 按稳定事件类型分类，供只读消费者构建展示分组。
 *
 * @param event - Domain Event 或带事件类型的最小对象。
 * @returns 不依赖 payload 文本的稳定分类。
 */
export function classifyTrajectoryEvent(
    event: Pick<TrajectoryEvent, "eventType">,
): TrajectoryEventCategory {
    switch (event.eventType) {
        case "goal_created":
        case "run_started":
        case "run_created":
        case "run_resumed":
        case "run_retry_requested":
        case "supervisor_promoted":
        case "supervisor_released":
        case "ask_user_answered":
        case "ask_user_replied":
        case "ask_user_skipped":
        case "steer_input_received":
        case "steer_input_applied":
        case "session_input_admitted":
        case "session_input_applied":
        case "session_input_cleared":
        case "run_interrupt_requested":
        case "run_interrupted_action_unknown":
            return "lifecycle";
        case "goal_plan_updated":
            return "decision";
        case "context_epoch_advanced":
            return "decision";
        case "decision_received":
        case "decide_batch_accepted":
        case "think_requested":
        case "think_completed":
        case "model_repair_attempt_started":
        case "model_repair_feedback_recorded":
        case "model_request_retry_recorded":
        case "model_context_frame":
        case "model_response_received":
        case "context_lookup_requested":
        case "context_lookup_completed":
        case "context_lookup_not_found":
        case "context_lookup_failed":
        case "run_stage_declared":
        case "run_stage_rejected":
        case "run_stage_accepted":
        case "context_note_declared":
            return "decision";
        case "memory_patch_accepted":
            return "memory";
        case "action_staged":
        case "program_started":
        case "program_settled":
        case "action_approved":
        case "action_revised":
        case "action_reexecution_authorized":
        case "action_reexecution_declined":
        case "tool_grant_revoked":
        case "sandbox_grant_revoked":
        case "action_rejected":
        case "action_recovered":
            return "action";
        case "tool_started":
        case "tool_attempt_started":
        case "tool_attempt_failed":
        case "program_time_reserved":
        case "tool_finished":
            return "tool";
        case "observation_recorded":
            return "observation";
        case "run_waiting":
        case "run_completed":
        case "run_failed":
        case "run_cancelled":
        case "execution_error":
        case "context_epoch_closed":
            return "terminal";
        case "state_committed":
            return "commit";
    }
}

/**
 * 将事件映射为不包含 payload 的只读展示投影。
 *
 * @param event - 已完成协议校验的不可变事件。
 * @returns 新建且冻结的展示投影。
 */
export function projectTrajectoryEvent(
    event: TrajectoryEvent,
): Readonly<TrajectoryEventProjection> {
    const projection: TrajectoryEventProjection = {
        eventId: event.eventId,
        sequence: event.sequence,
        eventType: event.eventType,
        category: classifyTrajectoryEvent(event),
        phase: event.phase,
        ...(event.executionUnitId === undefined ? {} : { executionUnitId: event.executionUnitId }),
        ...(event.actionId === undefined ? {} : { actionId: event.actionId }),
        ...(event.parentEventId === undefined ? {} : { parentEventId: event.parentEventId }),
        ...(event.programId === undefined ? {} : { programId: event.programId }),
        ...(event.callIndex === undefined ? {} : { callIndex: event.callIndex }),
    };
    return Object.freeze(projection);
}

/**
 * 判断事件类型是否决定 Run 的终态。
 *
 * @remarks
 * 终态事实包括完成、失败、取消和执行错误。提交视图只承认同一 Run 的最后一种
 * 终态类型；更早的不同类型终态事实仍保留在轨迹中，但不再作为有效终态暴露。
 *
 * @param eventType - Trajectory 事件类型。
 * @returns 属于 Run 终态事实时返回 `true`。
 * @example
 * ```ts
 * isRunTerminalFactType("run_cancelled"); // true
 * ```
 */
export function isRunTerminalFactType(eventType: TrajectoryEvent["eventType"]): boolean {
    return eventType === "run_completed"
        || eventType === "run_failed"
        || eventType === "run_cancelled"
        || eventType === "execution_error";
}

/**
 * 按最新有效 Goal Snapshot 的提交边界分类事件。
 *
 * @remarks
 * `committed` 只包含序号不大于 Snapshot 边界的事件；同一 Run 只保留最后一种终态
 * 类型（完成、失败、取消或执行错误）。水位内被更晚终态取代的旧终态事实与
 * `excludedSequences` 都不出现在任何一组结果中，但物理轨迹仍可查询；序号大于
 * 边界的事件进入 `uncommittedTail`，供 Snapshot 写入失败后的同次提交认领。
 *
 * @param events - 按同一 Goal/Run 读取的 Domain Events。
 * @param committedThroughSequence - Snapshot 声明的最大已提交序号。
 * @param excludedSequences - Snapshot 记录的被放弃事实序号；与水位共同定义可见性。
 * @returns 深度冻结的分类结果；不会修改输入事件或根据 marker 推导边界。
 * @throws 提交边界不是非负整数时抛出 `TrajectoryProtocolError`。
 */
export function classifyTrajectoryTail(
    events: readonly TrajectoryEvent[],
    committedThroughSequence: number,
    excludedSequences: readonly number[] = [],
): Readonly<TrajectoryReadResult> {
    if (
        !Number.isInteger(committedThroughSequence)
        || committedThroughSequence < 0
    ) {
        throw new TrajectoryProtocolError(
            "committedThroughSequence must be a non-negative integer",
        );
    }

    const excluded = new Set(excludedSequences);
    const committedCandidates: TrajectoryEvent[] = [];
    const newerEvents: TrajectoryEvent[] = [];

    for (const event of events) {
        const immutableEvent = freezeTrajectoryEvent(event);
        if (excluded.has(immutableEvent.sequence)) {
            continue;
        }
        if (immutableEvent.sequence <= committedThroughSequence) {
            committedCandidates.push(immutableEvent);
        } else {
            newerEvents.push(immutableEvent);
        }
    }

    let latestTerminal: TrajectoryEvent | undefined;
    for (const event of committedCandidates) {
        if (isRunTerminalFactType(event.eventType)
            && (latestTerminal === undefined || event.sequence > latestTerminal.sequence)) {
            latestTerminal = event;
        }
    }

    const terminalType = latestTerminal?.eventType;
    const committed = committedCandidates.filter((event) =>
        terminalType === undefined
        || !isRunTerminalFactType(event.eventType)
        || event.eventType === terminalType);

    const uncommittedTail = newerEvents;

    return Object.freeze({
        committed: Object.freeze(committed),
        uncommittedTail: Object.freeze(uncommittedTail),
    });
}

/**
 * 已提交且与当前阶段、Epoch 和注册 Section 身份匹配的模型上下文 frame 查询。
 *
 * @example
 * ```ts
 * const query: CommittedModelContextFrameQuery = {
 *     goalId: "goal-1", runId: "run-1", committedThroughSequence: 12,
 *     stage: "decide", epochNumber: 2, conversationStartPosition: 4,
 *     sectionIdentities: [identity],
 * };
 * ```
 */
export interface CommittedModelContextFrameQuery {
    readonly goalId: string;
    readonly runId: string;
    readonly committedThroughSequence: number;
    readonly stage: ModelContextStage;
    readonly epochNumber: number;
    readonly conversationStartPosition: number;
    readonly sectionIdentities: readonly ModelContextSectionIdentity[];
}

/**
 * 从 Trajectory 事件中提取可用作比较基线的已提交模型上下文 frame。
 *
 * @remarks
 * 提交边界、Goal/Run 身份、推理阶段、Epoch 和 Conversation 起点均由调用方明确
 * 指定。未知 Section 或其来源、角色、顺序、模板身份与当前注册表不符时，恢复直接
 * 失败；它不能成为比较基线。该函数不解析更新文本，也不推导 Runtime 状态。
 *
 * @param events - 从 Trajectory Store 读取的事件；其中可能含未提交 tail。
 * @param query - 恢复时从 Snapshot 与当前 Section Registry 得到的查询条件。
 * @returns 按事件序号排列的匹配 frame，且只保留身份匹配的 Section 更新。
 * @throws 提交边界或查询位置非法、Section 注册身份冲突时抛出 `TrajectoryProtocolError`。
 * @example
 * ```ts
 * const frames = selectCommittedModelContextFrames(events, {
 *     goalId: "goal-1", runId: "run-1", committedThroughSequence: 12,
 *     stage: "decide", epochNumber: 2, conversationStartPosition: 4,
 *     sectionIdentities: registryIdentities,
 * });
 * ```
 */
export function selectCommittedModelContextFrames(
    events: readonly TrajectoryEvent[],
    query: CommittedModelContextFrameQuery,
): readonly Extract<TrajectoryEvent, { readonly eventType: "model_context_frame" }>[] {
    if (!Number.isSafeInteger(query.committedThroughSequence)
        || query.committedThroughSequence < 0
        || !Number.isSafeInteger(query.epochNumber)
        || query.epochNumber < 0
        || !Number.isSafeInteger(query.conversationStartPosition)
        || query.conversationStartPosition < 0
        || (query.stage !== "decide" && query.stage !== "think")) {
        throw new TrajectoryProtocolError("model context frame query is invalid");
    }

    const identities = new Map<string, ModelContextSectionIdentity>();
    for (const identity of query.sectionIdentities) {
        if (identities.has(identity.sectionId)) {
            throw new TrajectoryProtocolError("model context section registry contains duplicate identity");
        }
        identities.set(identity.sectionId, identity);
    }

    const frames: Extract<TrajectoryEvent, { readonly eventType: "model_context_frame" }>[] = [];
    for (const rawEvent of events) {
        if (rawEvent.sequence > query.committedThroughSequence
            || rawEvent.goalId !== query.goalId
            || rawEvent.runId !== query.runId
            || rawEvent.eventType !== "model_context_frame") {
            continue;
        }
        const event = freezeTrajectoryEvent(rawEvent);
        if (event.eventType !== "model_context_frame"
            || event.payload.stage !== query.stage
            || event.payload.epochNumber !== query.epochNumber
            || event.payload.conversationPosition < query.conversationStartPosition) {
            continue;
        }
        const sections = event.payload.sections.filter((section) => {
            const registered = identities.get(section.sectionId);
            if (registered === undefined) {
                throw new TrajectoryProtocolError(
                    `model context frame references unregistered section: ${section.sectionId}`,
                );
            }
            if (registered.order !== section.order
                || registered.source !== section.source
                || registered.role !== section.role
                || registered.templateId !== section.templateId) {
                throw new TrajectoryProtocolError(
                    `model context frame section identity does not match registry: ${section.sectionId}`,
                );
            }
            return true;
        });
        frames.push(freezeTrajectoryEvent({
            ...event,
            payload: { ...event.payload, sections },
        }) as Extract<TrajectoryEvent, { readonly eventType: "model_context_frame" }>);
    }
    return Object.freeze(frames.sort((left, right) => left.sequence - right.sequence));
}

let localIdCounter = 0;

function createLocalId(prefix: string): string {
    localIdCounter += 1;
    return `${prefix}-${Date.now().toString(36)}-${localIdCounter.toString(36)}`;
}

/** 创建隔离诊断失败的 no-op TraceSink。 */
export function createNoopDiagnosticTraceSink(): DiagnosticTraceSink {
    return {
        async append(record) {
            freezeDeep(structuredClone(record));
        },
    };
}
