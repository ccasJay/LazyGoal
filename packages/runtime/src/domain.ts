import type { GoalTextAttachment, SkillSelection } from "./trigger";
export type { SkillSelection } from "./trigger";

/**
 * Goal 已提交的 Skill 绑定；来源不改变权限，正文不进入快照。
 * @example
 * ```ts
 * const active: ActiveSkill = { id: "global:review", version: "a".repeat(64), source: "user" };
 * ```
 */
export interface ActiveSkill extends SkillSelection {
    readonly source: "user" | "agent";
}

/** 在真实用户输入提交时替换或移除绑定；未携带选择的普通消息保留原状态。 */
export function applyUserSkillSelection(state: GoalState, selection: SkillSelection | null | undefined): GoalState {
    if (selection === undefined) return state;
    const { activeSkill: _prior, ...rest } = state;
    return selection === null ? rest : { ...rest, activeSkill: { id: selection.id, version: selection.version, source: "user" } };
}

/** 校验不可信输入边界的最小 Skill 引用，不接受正文、任意路径或额外权限字段。 */
export function isSkillSelection(value: unknown): value is SkillSelection {
    if (typeof value !== "object" || value === null || !("id" in value) || !("version" in value)) return false;
    return Object.keys(value).length === 2 && typeof value.id === "string" && typeof value.version === "string"
        && /^(?:global|project):[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.id)
        && value.id.split(":")[1]!.length <= 64 && /^[a-f0-9]{64}$/.test(value.version);
}

import type { AgentProfile } from "./agent-profile";
import type { JsonValue } from "../../contracts/src/index";
import { randomUUID } from "node:crypto";
import type {
    AgentDecision,
    BlockerCreate,
    BlockerUpdate,
    FactProposal,
    FactScalar,
    FactStability,
    FactValue,
    HypothesisCreate,
    HypothesisUpdate,
    MemoryPatchOperation,
    ModelContextCheckpointResult,
    RetireFactProposal,
    StructuredAgentDecision,
    ToolCallAction,
    WorkingMemoryPatch,
    AskUserQuestion,
    AskUserAnswer,
} from "../../model-contracts/src/index";
import type {
    ContextLookupRequest,
    ContextLookupResult,
} from "./context-retrieval";
import type { ToolObservation } from "../../tool-core/src/index";
import type { GoalPlan } from "./goal-plan";
import type { EffectiveSandboxScope, SandboxExecutionPlan } from "../../sandbox/src/index";
import type {
    RunStageState,
    RunStageRejection,
    PreviousStageResultRef,
} from "./run-stage";
import type { RuntimeContextNote } from "./context-notes";
import type { SessionInputRecord, SessionMessageQueue } from "./session-input";

import {
    isMemoryProtocol,
    type Blocker,
    type CanonicalMemoryOperation,
    type EvidenceBackedFact,
    type Hypothesis,
    type MemoryEntry,
    type MemoryEntryBase,
    type MemoryEntryKind,
    type MemoryEntryScope,
    type MemoryEntrySource,
    type MemoryEntryStatus,
    type MemoryOriginPhase,
    type MemoryPatch,
    type MemoryProtocol,
    type MemoryRevision,
    type WorkingMemory,
} from "../../working-memory/src/index";

export type {
    AskUserQuestion,
    AskUserAnswer,
    ToolObservation,
    SandboxExecutionPlan,
    RunStageState,
    RunStageRejection,
    PreviousStageResultRef,
};
export type { GoalPlan, GoalPlanItem, GoalPlanPatch, GoalPlanPatchOperation, GoalPlanStatus } from "./goal-plan";

/** Goal 工作流使用的稳定阶段名称。 */
export type GoalPhase =
    | "executing";

/** Goal 创建后冻结的模型上下文协议。 */
export type ModelContextProtocol = {
    readonly kind: "trajectory-layered";
    readonly version: 1;
};

/** Goal 创建后冻结的 Cold Trajectory 检索协议。 */
export type ContextRetrievalProtocol = {
    readonly kind: "bm25-lite";
    readonly version: 1;
};



/**
 * 指向最新已提交 accepted Patch 的不可变 revision。
 *
 * @example
 * ```ts
 * const revision: MemoryRevision = { eventId: "event-12", sequence: 12 };
 * ```
 */

/**
 * 当前 Step 内未完成的 Decide/Think 输出修复链。
 *
 * @remarks
 * 指针仅保存恢复所需的阶段、输入摘要、已开始次数和 Trajectory 事实身份；修复内容
 * 从最新已提交的反馈事实读取。恢复必须核对 Goal、Run、Step、执行单元和阶段输入。
 *
 * @example
 * ```ts
 * const repair: PendingModelRepair = {
 *     goalId: "goal-1", runId: "run-1", stepOrdinal: 1,
 *     executionUnitId: "unit-1", stage: "decide",
 *     inputBoundary: "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
 *     attemptsStarted: 1, latestAttemptEventId: "event-10",
 * };
 * ```
 */
export interface PendingModelRepair {
    readonly goalId: string;
    readonly runId: string;
    readonly stepOrdinal: number;
    readonly executionUnitId: string;
    readonly stage: "decide" | "think";
    readonly inputBoundary: `sha256:${string}`;
    /**
     * 已开始的协议类纠错调用数。
     *
     * @remarks 只统计契约、Tool 选择、Tool 输入与证据类失败；不推进类失败使用独立计数，
     * 两类预算互不占用，各自含首次最多三次。
     */
    readonly attemptsStarted: number;
    /**
     * 已开始的不推进类调用数。
     *
     * @remarks 统计零调用正文与无可用结果（`NO_USABLE_RESULT`）。与 `attemptsStarted` 相互独立；
     * 有效 `request_think` 结束当前链时两者一并归零。省略等同 0。
     */
    readonly continuationsStarted?: number | undefined;
    /**
     * 最近一次失败的类别，决定下一次调用计入哪个预算。
     *
     * @remarks 省略表示尚未发生失败，下一次调用计入协议类预算。
     */
    readonly latestFailureClass?: "non_advancing" | "protocol" | undefined;
    readonly latestAttemptEventId: string;
    readonly latestFeedbackEventId?: string;
    readonly thinkRequestId?: string;
}


/**
 * 当前 executing Step 的已提交 Think 链恢复指针。
 *
 * @remarks
 * 指针只引用当前 Step 最近一个已提交的 Think 输出；完整目标和输出从 Snapshot
 * 边界内的 Trajectory 事实恢复。`inputBoundary` 绑定 Step 起始输入与模型选择，
 * 输入身份变化时不得复用旧 Think 输出。
 *
 * @example
 * ```ts
 * const pendingThink: PendingThink = {
 *     goalId: "goal-1", runId: "run-1", stepOrdinal: 3,
 *     executionUnitId: "execution-unit-1",
 *     inputBoundary: "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
 *     latestThinkEventId: "event-42",
 * };
 * ```
 */
export interface PendingThink {
    /** 持有该阶段链的 Goal 稳定标识。 */
    readonly goalId: string;
    /** 持有该阶段链的 Run 稳定标识。 */
    readonly runId: string;
    /** 当前尚未完成 Step 的一基序号，即 `stepCount + 1`。 */
    readonly stepOrdinal: number;
    /** 当前 Step 的稳定执行单元 ID；恢复后沿用以验证阶段事实归属。 */
    readonly executionUnitId: string;
    /** 对 Step 起始输入、授权工具和模型选择的 canonical SHA-256 摘要。 */
    readonly inputBoundary: `sha256:${string}`;
    /** Snapshot 边界内最近一个 `think_completed` Trajectory Event 的 ID。 */
    readonly latestThinkEventId: string;
}

export type {
    BlockerCreate,
    BlockerUpdate,
    FactProposal,
    FactScalar,
    FactValue,
    HypothesisCreate,
    HypothesisUpdate,
    MemoryPatchOperation,
    RetireFactProposal,
    WorkingMemoryPatch,
};


/**
 * 写入 Trajectory 的 accepted Memory Patch 事实载荷。
 *
 * @example
 * ```ts
 * const payload: MemoryPatchAcceptedPayload = { type: "memory_patch_accepted",
 *   protocolVersion: 1, producers: ["runtime_lifecycle"], operations: [] };
 * ```
 */
export interface MemoryPatchAcceptedPayload {
    readonly type: "memory_patch_accepted";
    readonly protocolVersion: 1;
    readonly producers: readonly ("model" | "tool_projector" | "runtime_lifecycle")[];
    readonly parentRevisionEventId?: string;
    readonly operations: readonly CanonicalMemoryOperation[];
}

/**
 * 供 Runtime 与 Agent 组合根校验冻结协议组合的输入。
 *
 * @example
 * ```ts
 * const input: GoalProtocolValidationInput = {
 *     promptBundleVersion: 1,
 *     memoryProtocol: { kind: "structured", version: 1 },
 *     modelContextProtocol: { kind: "trajectory-layered", version: 1 },
 *     contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
 * };
 * ```
 */
export interface GoalProtocolValidationInput {
    readonly promptBundleVersion: 1;
    readonly memoryProtocol: MemoryProtocol;
    readonly modelContextProtocol: ModelContextProtocol;
    readonly contextRetrievalProtocol: ContextRetrievalProtocol;
}

/**
 * 验证 Goal 的 Prompt Bundle 与 Memory 协议是否为受支持的组合。
 *
 * @remarks
 * Validator 只读输入，不调用模型、不推进 Goal、不写 Snapshot 或 Trajectory。
 * 实现应在任何模型或持久化副作用前拒绝未知版本和交叉组合，并抛出可识别的
 * `GoalProtocolError` 或等价稳定错误。
 *
 * @example
 * ```ts
 * const validator: GoalProtocolValidator = {
 *     validate: ({ promptBundleVersion }) => {
 *         if (promptBundleVersion !== 1) {
 *             throw new GoalProtocolError("不支持的 Prompt Bundle 版本");
 *         }
 *     },
 * };
 * ```
 */
export interface GoalProtocolValidator {
    /**
     * @param input - Goal 冻结的 Prompt Bundle 与 Memory 协议组合。
     * @throws GoalProtocolError 或实现定义的稳定协议错误，当组合未知或不匹配时。
     */
    validate(input: GoalProtocolValidationInput): void;
}

/** Goal 协议组合错误的稳定错误码。 */
export const GOAL_PROTOCOL_ERROR_CODE = "GOAL_PROTOCOL_ERROR" as const;

/**
 * 表示冻结的 Prompt/Memory 协议组合不可用或不匹配。
 *
 * @remarks
 * 该错误表示调用方必须 fail closed；抛出后不得继续模型调用、状态推进或持久化。
 * `cause` 只供诊断使用，不承诺可序列化。
 *
 * @example
 * ```ts
 * throw new GoalProtocolError("不支持的 Memory 协议");
 * ```
 */
export class GoalProtocolError extends Error {
    readonly code = GOAL_PROTOCOL_ERROR_CODE;
    readonly cause?: unknown;

    /** @param message - 不包含会话正文的稳定诊断文本。 */
    constructor(message: string, cause?: unknown) {
        super(`${GOAL_PROTOCOL_ERROR_CODE}: ${message}`);
        this.name = "GoalProtocolError";
        if (cause !== undefined) {
            this.cause = cause;
        }
    }
}


/** 判断未知值是否为受支持的模型上下文协议判别联合。 */
export function isModelContextProtocol(
    value: unknown,
): value is ModelContextProtocol {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return false;
    }

    const candidate = value as Record<string, unknown>;
    return (
        candidate.kind === "trajectory-layered"
        && candidate.version === 1
        && Object.keys(candidate).every((key) => key === "kind" || key === "version")
    );
}

/** 判断未知值是否为受支持的 Cold Trajectory 检索协议。 */
export function isContextRetrievalProtocol(
    value: unknown,
): value is ContextRetrievalProtocol {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return false;
    }

    const candidate = value as Record<string, unknown>;
    return (
        candidate.kind === "bm25-lite"
        && candidate.version === 1
        && Object.keys(candidate).every((key) => key === "kind" || key === "version")
    );
}


/**
 * Tool 输入与 Observation 输出使用的 JSON 形状。
 *
 * @remarks
 * 静态形状由 `@lazygoal/contracts` 拥有，此处按 Runtime 领域词汇重新导出；运行时
 * 接受范围由动作边界执行 `isJsonValue` 判定，不由类型表达。
 */
export type { JsonObject, JsonValue } from "../../contracts/src/index";

/**
 * 正式消息的稳定来源分类。
 *
 * @remarks
 * 来源描述这条消息**为什么存在**，而不是它的正文：用户消息指向基础输入或交互
 * 请求，助手消息指向具体模型调用块、被接受的完成候选、宿主执行或 Runtime 通知。
 * 来源参与提交重试核对与原生历史去重判定；正文相同但来源不同的消息仍是两条
 * 独立消息。
 *
 * @example
 * ```ts
 * const source: GoalMessageSource = { kind: "user_input", inputId: "input-1" };
 * ```
 */
export type GoalMessageSource =
    /** 创建 Goal 时的原始意图；它是本 Goal 的第一条用户输入。 */
    | { readonly kind: "goal_intent"; readonly goalId: string }
    /** 已受理的会话输入（普通消息或 Steer）。 */
    | { readonly kind: "user_input"; readonly inputId: string }
    /** 用户对问答、任务审批或恢复请求的回复。 */
    | { readonly kind: "interaction_response"; readonly requestId: string }
    /** 模型公开正文块；指向本次模型调用与内容块。 */
    | { readonly kind: "model_text"; readonly modelCallId: string; readonly blockIndex: number }
    /**
     * Runtime 阶段执行产生的正文。
     *
     * @remarks
     * 只有在执行方没有报告模型调用身份时才使用；此时不得虚构 `modelCallId`
     * 或 Provider 内容块身份。
     */
    | { readonly kind: "stage_output"; readonly executionUnitId: string; readonly blockIndex: number }
    /** 通过完成门禁的最终答复候选。 */
    | { readonly kind: "completion_candidate"; readonly candidateId: string }
    /** 宿主执行结果；没有模型来源时使用真实执行来源。 */
    | { readonly kind: "host_execution"; readonly actionId: string }
    /** Runtime 自身的等待、失败或中断通知。 */
    | { readonly kind: "runtime_notice"; readonly noticeId: string };

/**
 * 助手消息的用途分类。
 *
 * @remarks
 * `process` 是模型在同一次响应中公开的过程正文；`answer` 是通过完成门禁并与 Run
 * 终态一起提交的最终答复；`notice` 是等待、失败等 Runtime 通知。三者用途不同，模型上下文与
 * Web 消费都必须据此区分“已生成”与“已结算”。
 *
 * @example
 * ```ts
 * const purpose: AssistantMessagePurpose = "answer";
 * ```
 */
export type AssistantMessagePurpose = "process" | "answer" | "notice";

/**
 * 正式消息在所属 Run 的已提交轨迹中的位置。
 *
 * @remarks
 * `afterSequence` 指消息之前最后一条已提交事实；Run 首条事实之前为 `0`。
 * 同一事实锚点上的消息按 Snapshot 顺序使用从 `0` 开始的 `order`，不代表时间或 Step。
 *
 * @example
 * ```ts
 * const position: GoalMessagePosition = { afterSequence: 12, order: 0 };
 * ```
 */
export interface GoalMessagePosition {
    /** 消息之前的最后一条已提交 Run 事实序列。 */
    readonly afterSequence: number;
    /** 同一 Run、同一事实锚点内按 Snapshot 顺序排列的零基序号。 */
    readonly order: number;
}

/**
 * 用户实际发送并需要随 Session 恢复的消息。
 *
 * @remarks
 * `messageId` 在所属 Runtime 提交边界分配并随快照保存，刷新、重试或切换 Run
 * 后仍可定位；`runId` 记录归属 Run；`source` 指向产生它的基础输入或交互请求；
 * `position` 以该 Run 的已提交事实与同锚点 Snapshot 次序定位消息。身份不由正文推导。
 *
 * @example
 * ```ts
 * const message: UserMessage = {
 *   role: "user",
 *   content: "继续",
 *   messageId: "msg-1",
 *   runId: "run-1",
 *   position: { afterSequence: 0, order: 0 },
 *   source: { kind: "user_input", inputId: "input-1" },
 * };
 * ```
 */
export interface UserMessage {
    readonly role: "user";
    /** 用户本次提交的文本快照；保留到 Goal 删除，不混入指令正文。 */
    readonly textAttachments?: readonly GoalTextAttachment[];
    readonly content: string;
    /** 该消息在所属 Goal 内稳定且唯一的身份。 */
    readonly messageId: string;
    /** 该消息所属的 Run 身份。 */
    readonly runId: string;
    /** 该消息在所属 Run 已提交事实流中的稳定位置。 */
    readonly position: GoalMessagePosition;
    /** 产生该消息的真实来源。 */
    readonly source: GoalMessageSource;
}

/**
 * Assistant 实际发送并需要随 Session 恢复的消息。
 *
 * @remarks
 * `profileId` 记录消息来源；Working Context 不属于真实消息。`purpose` 区分
 * 过程正文、最终答复与 Runtime 通知；`messageId`、`runId`、`position` 与 `source`
 * 与用户消息遵守同一身份契约。
 *
 * @example
 * ```ts
 * const message: AssistantMessage = {
 *   role: "assistant",
 *   assistant: { profileId: "default" },
 *   content: "需要批准后继续",
 *   messageId: "msg-2",
 *   runId: "run-1",
 *   position: { afterSequence: 4, order: 0 },
 *   purpose: "notice",
 *   source: { kind: "runtime_notice", noticeId: "notice-1" },
 * };
 * ```
 */
export interface AssistantMessage {
    readonly role: "assistant";
    readonly assistant: { readonly profileId: string };
    readonly content: string;
    /** 该消息在所属 Goal 内稳定且唯一的身份。 */
    readonly messageId: string;
    /** 该消息所属的 Run 身份。 */
    readonly runId: string;
    /** 该消息在所属 Run 已提交事实流中的稳定位置。 */
    readonly position: GoalMessagePosition;
    /** 该消息的用途分类。 */
    readonly purpose: AssistantMessagePurpose;
    /** 产生该消息的真实来源。 */
    readonly source: GoalMessageSource;
}

/** 按时间顺序持久化的真实 Session 消息。 */
export type GoalMessage = UserMessage | AssistantMessage;

/**
 * Goal 的 supervisor 身份绑定。
 *
 * @remarks
 * 绑定随快照持久化，只能在已提交的 Run 边界写入或删除。`baseProfile` 保存提升前的
 * Profile，供卸任恢复；持有绑定的 Goal 就是当前 workspace 的 supervisor。
 *
 * @example
 * ```ts
 * const binding: GoalSupervisorBinding = {
 *     promotedAt: "2026-11-17T00:00:00.000Z",
 *     promotedBy: "input-1",
 *     baseProfile: profile,
 * };
 * ```
 */
export interface GoalSupervisorBinding {
    /** 提升提交时刻（ISO 8601）。 */
    readonly promotedAt: string;
    /** 触发提升的输入或命令稳定身份。 */
    readonly promotedBy: string;
    /** 提升前的 Profile；卸任时恢复。 */
    readonly baseProfile: AgentProfile;
}

/**
 * 由可信 Supervisor 冻结的 Goal 来源关联与 Tool 暴露范围。
 *
 * @remarks
 * `triggerId` 指向持久化 Trigger 请求；`authorization` 只冻结工作区与可暴露的 Tool ID，
 * 不冻结文件或网络边界。资源边界由 workspace 级权限档位在执行期按 Action 判定，
 * 不能替代宿主约束或沙箱强制执行。
 *
 * @example
 * ```ts
 * const context: GoalTriggerContext = {
 *   triggerId: "work-1",
 *   authorization: {
 *     workspace: { mode: "shared", projectRoot: "/project", executionRoot: "/project" },
 *     toolIds: [],
 *   },
 * };
 * ```
 */
export interface GoalTriggerContext {
    readonly triggerId: string;
    readonly authorization: {
        readonly workspace: {
            readonly mode: "shared" | "worktree";
            readonly projectRoot: string;
            readonly executionRoot: string;
            readonly branch?: string;
            readonly baseBranch?: string;
            readonly baseCommit?: string;
        };
        readonly toolIds: readonly string[];
    };
}

/**
 * Goal 的冻结定义。
 *
 * @remarks
 * 原始意图、Prompt Bundle、上下文协议和执行策略在 Session 生命周期内保持不变。
 * 角色变更只在已提交的 Run 边界切换 Profile，不修改触发授权。
 *
 * @example
 * ```ts
 * const definition = goal.definition;
 * ```
 */
export interface GoalDefinition {
    /** Trigger 创建的 Goal 所冻结的来源关联与 Tool 暴露范围。 */
    readonly triggerContext?: GoalTriggerContext;
    /** 用于导航与列表展示的简短摘要标题；省略时由展示层回退到原始意图。 */
    readonly title?: string;
    readonly intent: string;
    /** 恢复时必须继续使用的当前 Prompt Bundle 版本。 */
    readonly promptBundleVersion: 1;
    /** Goal 创建时冻结的结构化 Working Memory 协议。 */
    readonly memoryProtocol: MemoryProtocol;
    /** Goal 创建时冻结的分层模型上下文协议。 */
    readonly modelContextProtocol: ModelContextProtocol;
    /** Goal 创建时冻结的 fielded BM25-lite 检索协议。 */
    readonly contextRetrievalProtocol: ContextRetrievalProtocol;
    readonly profile: AgentProfile;
    /** supervisor 身份绑定；存在即表示该 Goal 当前持有 workspace 的 supervisor 身份。 */
    readonly supervisor?: GoalSupervisorBinding;
    readonly executionPolicy: {
        /** 正整数表示上限，`0` 表示不以 Step 数量限制执行。 */
        readonly maxSteps: number;
        /** 正整数表示累计模型请求上限；省略表示不限制。 */
        readonly maxModelRequests?: number;
        /** 正整数表示 Runtime 活跃执行时间上限（毫秒）；省略表示不限制。 */
        readonly timeoutMs?: number;
    };
}

/**
 * 等待 AskUser 问答交互的挂起状态。
 *
 * @remarks
 * 包含全局请求 ID 及规范化后的 1 至 4 个问题。问答只承载信息采集，不携带
 * 路线授权或审批语义。
 *
 * @example
 * ```ts
 * const interaction: PendingInteractionAskUser = {
 *     kind: "ask_user",
 *     requestId: "ask-1",
 *     questions: [],
 * };
 * ```
 */
export interface PendingInteractionAskUser {
    readonly kind: "ask_user";
    readonly requestId: string;
    readonly questions: readonly AskUserQuestion[];
}

/**
 * 待处理的用户交互挂起状态。
 *
 * @remarks
 * 在 Run 进入 waiting 时记录，与 pendingAction 严格互斥。
 *
 * @example
 * ```ts
 * const interaction: PendingInteraction = {
 *     kind: "ask_user",
 *     requestId: "ask-1",
 *     questions: [],
 * };
 * ```
 */
export type PendingInteraction = PendingInteractionAskUser;

/**
 * Goal 工作流状态。
 *
 * @remarks
 * 只记录统一的 `executing` 生命周期；问答交互由当前 Run 持有。
 *
 * @example
 * ```ts
 * const workflow: GoalWorkflowState = {
 *     phase: "executing",
 * };
 * ```
 */
export type GoalWorkflowState = {
    readonly phase: "executing";
};

/**
 * Agent 请求 Runtime 调用的单个 Tool Action。
 *
 * @remarks
 * `actionId` 是一次 Action 生命周期的稳定身份；重放或审批必须沿用它。
 * `input` 只允许 JSON 值，Runtime 不把模型声明的执行结果当作 Observation。
 *
 * @example
 * ```ts
 * const action: ToolCallAction = {
 *   actionId: "action-1",
 *   toolId: "read_file",
 *   input: { path: "README.md" },
 * };
 * ```
 */
export type {
    ToolCallAction,
};


/**
 * Tool 执行环境返回的可信结果。
 *
 * @remarks
 * `success` 与 `failure` 都是正常 Tool 结果，`rejected` 表示策略或用户拒绝；
 * Tool 未能返回结果时由 Runtime 记录系统失败，不伪造 Observation。
 *
 * @example
 * ```ts
 * const observation: Observation = {
 *   kind: "success",
 *   output: "file content",
 *   summary: "已读取 README.md",
 * };
 * ```
 */
export type Observation =
    | ToolObservation
    | {
        readonly kind: "rejected";
        readonly reason: string;
    };

/**
 * Structured `complete` Decision 对每个完成标准提交的事实序列引用。
 *
 * @remarks
 * `criterionIndex` 按当前 Goal Task 的 `completionCriteria` 零基索引；Runtime
 * 只验证索引覆盖、引用已提交且属于允许证据类别，不判断自然语言摘要是否真实。
 * 空完成标准必须使用空数组，不能伪造无关证据。
 *
 * @example
 * ```ts
 * const evidence: CompletionEvidence = {
 *   criterionIndex: 0,
 *   evidenceSequences: [18, 21],
 * };
 * ```
 */
export type {
    AgentDecision,
    ModelContextCheckpointResult,
    StructuredAgentDecision,
};


/**
 * 当前未完成 Action 的持久化意图。
 *
 * @remarks
 * `approved` 表示已通过当前调度周期的授权，`awaiting_approval` 等待用户批准，
 * `outcome_unknown` 表示执行可能已经发生但结果未能保存；恢复时必须保留原
 * `actionId`。
 *
 * @example
 * ```ts
 * const pending: PendingAction = {
 *   action,
 *   status: "awaiting_approval",
 * };
 * ```
 */
export interface PendingAction {
    readonly action: ToolCallAction;
    readonly status: "approved" | "awaiting_approval" | "outcome_unknown";
    /**
     * 暂存该 Action 的执行单元身份。
     *
     * @remarks
     * 批准后执行仍复用同一单元，使 Decision、审批、Tool 生命周期与 Observation
     * 在 Trajectory 中保持为一个完整执行单元；旧快照或非单元来源省略。
     */
    readonly executionUnitId?: string;
    /** 已提交的 Tool 调用开始次数；只对获批 Action 设置，最多三次。 */
    readonly attemptsStarted?: number;
    /** 已批准 Action 使用的权限期限；单次批准为 action。 */
    readonly approvalScope?: "action" | "goal" | "workspace";
    /** 持续授权关联的待生效或有效 Grant；单次批准不设置。 */
    readonly grantId?: string;
    /** 审批类别：tool（常规工具审批）或 sandbox（沙箱越界能力审批）。 */
    readonly approvalKind?: "tool" | "sandbox";
    /** 获批或待审的规范化沙箱范围。 */
    readonly effectiveSandboxScope?: EffectiveSandboxScope;
    /**
     * 已获批 Action 的最终执行版本。
     *
     * @remarks 未修订的批准省略该字段，直接使用原请求参数；修订批准保存原请求
     * 引用与最终 canonical 参数的关联，获批后不可再编辑。
     */
    readonly executionVersion?: import("./action-approval").ActionExecutionVersion;
    /**
     * 批准该 Action 的稳定决定身份。
     *
     * @remarks 与持续授权账本的 Grant 来源使用同一身份；只有被该批准引用的一条
     * 暂存授权会被激活。
     */
    readonly approvalInputId?: string;
    /**
     * 结果未知等待的恢复身份。
     *
     * @remarks 由本次已提交尝试派生，跨重启稳定；同一 Action 再次产生未知结果时
     * 身份改变，旧恢复决定不能授权新一轮重执行。
     */
    readonly recoveryRef?: string;
}

/**
 * 一次 Decide 返回的多调用批次中尚未暂存的部分。
 *
 * @remarks
 * `pendingAction` 是当前队首，本结构保存其后按模型返回顺序排列、尚未产生结果的决策。
 * 每暂存一个 Action 就把队首推进到 `remaining[0]`，因此队列本身就是"已提交进度指针"；
 * 恢复时从 `pendingAction` 继续即满足"从第一个尚未提交结果的 Action 继续"。
 * 队首解码为控制请求（`complete`/`wait`/`fail` 等）时，执行后必须清空整个队列。
 *
 * @example
 * ```ts
 * const batch: PendingActionBatch = { batchId: "batch-1", remaining: [] };
 * ```
 */
export interface PendingActionBatch {
    /** 批次稳定标识；用于把同一次模型响应的多个决策关联起来。 */
    readonly batchId: string;
    /** 尚未暂存的后续业务 Action，按模型返回顺序排列；至少一条。 */
    readonly remaining: readonly ToolCallAction[];
}

/**
 * 最近一次已完成 Step 的有界记录。
 *
 * @remarks
 * Goal 只保存这一条记录，不累积完整 Action/Observation 轨迹。当前协议只
 * 产生 `action` 与 `decision` 两种记录。
 *
 * @example
 * ```ts
 * const step: StepRecord = {
 *   kind: "action",
 *   action,
 *   observation: { kind: "success", output: "ok", summary: "读取完成" },
 * };
 * ```
 */
export type StepRecord =
    | {
        readonly kind: "action";
        readonly action: ToolCallAction;
        readonly observation: Observation;
    }
    | {
        readonly kind: "decision";
        readonly result: Exclude<
            AgentDecision,
            | { readonly kind: "tool_call" }
            | { readonly kind: "context_checkpoint" }
            | { readonly kind: "ask_user" }
            | { readonly kind: "submit_spec" }
        >;
    };

/** 可识别的 Runtime 执行协议失败代码。 */
export type ExecutionErrorCode =
    | "TOOL_NOT_AUTHORIZED"
    | "TOOL_NOT_FOUND"
    | "INVALID_TOOL_INPUT"
    | "INVALID_MEMORY_PATCH"
    | "INVALID_AGENT_DECISION"
    | "MODEL_REQUEST_FAILED"
    | "CONTEXT_WINDOW_EXCEEDED"
    | "CONTEXT_WINDOW_RECOVERY_FAILED"
    | "CONTEXT_ASSEMBLY_FAILED"
    | "TOOL_EXECUTION_ERROR"
    | "SPEC_WRITING_UNAVAILABLE"
    | "SPEC_ARTIFACT_CONFLICT";

/** 非 Step 自身导致的 Run 终止原因。 */
export type RunStopReason =
    | { readonly kind: "max_steps_exceeded" }
    | { readonly kind: "max_model_requests_exceeded" }
    | { readonly kind: "time_limit_exceeded" }
    | {
        readonly kind: "execution_error";
        readonly code: ExecutionErrorCode;
        readonly message: string;
    };

/**
 * Run 终结时由已提交证据派生的交付状态。
 *
 * @remarks
 * 取值只描述已提交事实能够支持的最低结论，不使用百分比或模型自述：
 * `verified` 仅用于正常完成、全部必需要求已通过且存在当前有效实质证据；
 * `partially_verified` 用于正常完成但仍有必需缺口或仅部分验证；
 * `unverified` 用于正常完成但没有有效验证，或失败时存在条件/证据缺口；
 * `partial` 用于失败、终止或取消时存在已提交交付物或验证证据；
 * `unknown` 用于失败或取消时没有足够已提交事实判断。
 *
 * @example
 * ```ts
 * const status: DeliveryStatus = "partially_verified";
 * ```
 */
export type DeliveryStatus =
    | "verified"
    | "partially_verified"
    | "unverified"
    | "partial"
    | "unknown";

/**
 * Run 终结的规范化原因编码。
 *
 * @remarks
 * 与现有 `RunStatus` 和 `RunStopReason` 兼容，并补充终结提交路径的稳定分类；
 * `agent_failed` 表示模型提交显式失败决定，`spec_completed` 表示 Spec 草案完成。
 *
 * @example
 * ```ts
 * const reason: RunFinalizationReason = "user_interrupt";
 * ```
 */
export type RunFinalizationReason =
    | "completed"
    | "spec_completed"
    | "agent_failed"
    | "max_steps_exceeded"
    | "max_model_requests_exceeded"
    | "time_limit_exceeded"
    | "execution_error"
    | "user_interrupt"
    | "blocked_run_settled"
    | "cancelled";

/**
 * 终结报告中交付物的来源分类。
 *
 * @example
 * ```ts
 * const kind: RunFinalizationDeliverableKind = "created";
 * ```
 */
export type RunFinalizationDeliverableKind =
    | "created"
    | "modified"
    | "renamed"
    | "artifact";

/**
 * 一条有界、内容无关的已提交交付物引用。
 *
 * @remarks
 * 只来自可归因的精确文件引用或完整工作区增量，排除生成、临时、不完整、并发和
 * 聚合增量；不含文件正文。`digest` 是可选的 SHA-256 版本摘要，`sequence` 指向
 * 最后一次贡献该交付物的已提交事实。
 *
 * @example
 * ```ts
 * const deliverable: RunFinalizationDeliverable = {
 *     path: "src/app.ts",
 *     kind: "modified",
 *     digest: "a".repeat(64),
 *     sequence: 12,
 * };
 * ```
 */
export interface RunFinalizationDeliverable {
    /** 工作区相对路径或 Spec 产物路径；长度至多 512。 */
    readonly path: string;
    readonly kind: RunFinalizationDeliverableKind;
    /** 已验证内容摘要；格式为 64 位十六进制或 `sha256:<64 hex>`。 */
    readonly digest?: string;
    /** 贡献该交付物的最新已提交事实序号。 */
    readonly sequence?: number;
}

/**
 * 可进入终结报告的客观验证证据类型；模型关联不进入。
 *
 * @example
 * ```ts
 * const proofKind: RunFinalizationEvidenceProofKind = "test_result";
 * ```
 */
export type RunFinalizationEvidenceProofKind =
    | "tool_executed"
    | "artifact_exists"
    | "artifact_content"
    | "build_result"
    | "test_result"
    | "behavior_result"
    | "numeric_metric";

/**
 * 有界的验证证据引用。
 *
 * @remarks
 * 引用由已提交验证事实派生，不包含命令输出、文件正文或模型解释；模型建议
 * 关联记录始终排除。`freshness` 沿用统一验证证据时效语义，过期或未知不能支持
 * `verified`。
 *
 * @example
 * ```ts
 * const ref: RunFinalizationEvidenceRef = {
 *     id: "ve_1234",
 *     proofKind: "test_result",
 *     status: "passed",
 *     freshness: "current",
 *     sequence: 8,
 * };
 * ```
 */
export interface RunFinalizationEvidenceRef {
    /** 稳定证据身份；长度至多 96。 */
    readonly id: string;
    readonly proofKind: RunFinalizationEvidenceProofKind;
    readonly status: "passed" | "failed" | "unverified";
    readonly freshness: "current" | "stale" | "unknown";
    /** 证据对应的已提交事实序号。 */
    readonly sequence: number;
}

/**
 * 终结时仍未满足的必需验收条件摘要。
 *
 * @remarks
 * 只包含活跃、必需且尚未通过的条件；建议条件、已取消或被取代的条件不进入。
 * 标签截断至 96 个字符，不含原始输出或模型解释。
 *
 * @example
 * ```ts
 * const unmet: RunFinalizationUnmetCondition = {
 *     id: "u_1234",
 *     source: "user",
 *     kind: "command",
 *     status: "unverified",
 *     label: "npm test",
 *     revision: 1,
 * };
 * ```
 */
export interface RunFinalizationUnmetCondition {
    /** 条件稳定身份；长度至多 96。 */
    readonly id: string;
    readonly source: "user" | "stage" | "observed" | "project";
    readonly kind: "command" | "metric" | "artifact" | "deliverable" | "requirement";
    readonly status: "failed" | "stale" | "unverified" | "unverifiable";
    /** 有界条件标签；长度至多 96。 */
    readonly label: string;
    readonly revision: number;
}

/**
 * 最近失败事实的有界摘要。
 *
 * @remarks
 * 只保存稳定错误码、截断后的摘要文本与可选已提交事实序号；文本长度至多 240，
 * 不作为交付状态升级依据。
 *
 * @example
 * ```ts
 * const failure: RunFinalizationFailure = {
 *     code: "MODEL_REQUEST_FAILED",
 *     summary: "Model request timed out",
 * };
 * ```
 */
export interface RunFinalizationFailure {
    /** 稳定错误或失败编码；长度至多 80。 */
    readonly code: string;
    /** 有界失败摘要；长度至多 240。 */
    readonly summary: string;
    /** 若来自已提交工具失败，指向对应事实序号。 */
    readonly sequence?: number;
}

/**
 * 终结后可恢复性与未知结果提示。
 *
 * @remarks
 * `modelStageRetryable` 与 `retry_model_stage` 转换的前置条件一致；存在
 * 结果未知的已开始 Action 时给出有界 Action 身份，供后续 Run 或用户决定
 * 是否继续处理。终结本身不回滚工作区，也不自动重放未知操作。
 *
 * @example
 * ```ts
 * const recovery: RunFinalizationRecovery = {
 *     modelStageRetryable: false,
 *     unknownActionOutcome: true,
 *     pendingAction: { actionId: "action-1", toolId: "write_file" },
 * };
 * ```
 */
export interface RunFinalizationRecovery {
    /** 同一 Run 是否满足模型阶段重试的前置条件。 */
    readonly modelStageRetryable: boolean;
    /** 是否存在需要用户决定的未知 Action 结果。 */
    readonly unknownActionOutcome: boolean;
    /** 结果未知的当前 pendingAction 身份；仅在仍挂起时出现。 */
    readonly pendingAction?: {
        /** Action 稳定身份；长度至多 256。 */
        readonly actionId: string;
        /** Tool 稳定标识；长度至多 128。 */
        readonly toolId: string;
    };
}

/**
 * 终态 Run 的统一、有界、内容无关终结报告。
 *
 * @remarks
 * 全部终结路径在写入终态 Snapshot 的同一提交中生成并保存本记录；等待状态不会
 * 生成，模型阶段重试会清除，继续对话时归档到 `CompletedRunRecord`。`deliveryStatus`
 * 只由已提交交付物、验收条件与验证证据派生：模型完成声明、模型证据建议、仅编译
 * 通过或过期/未验证的必需条件都不会使其升级为 `verified`；取消或失败但存在已提交
 * 工作或证据时为 `partial`，没有任何可判断事实时为 `unknown`。字段数组与字符串
 * 均有界，不包含文件正文、模型推理或原始命令输出。
 *
 * @example
 * ```ts
 * const finalization: RunFinalization = {
 *     status: "failed",
 *     terminationReason: "execution_error",
 *     stopCode: "TOOL_EXECUTION_ERROR",
 *     stopSummary: "Tool execution failed",
 *     deliveryStatus: "partial",
 *     deliverables: [{ path: "src/app.ts", kind: "modified", sequence: 4 }],
 *     evidence: [],
 *     unmetConditions: [],
 *     failure: { code: "TOOL_EXECUTION_ERROR", summary: "Tool execution failed" },
 *     recovery: { modelStageRetryable: false, unknownActionOutcome: false },
 * };
 * ```
 */
export interface RunFinalization {
    /** 终结时的 Run 状态；必须与所属 Run 状态一致。 */
    readonly status: RunEndStatus;
    /** 规范化终止原因。 */
    readonly terminationReason: RunFinalizationReason;
    /** 终止错误或预算编码；成功完成时省略。 */
    readonly stopCode?: string;
    /** 有界终止摘要；成功完成时通常省略。 */
    readonly stopSummary?: string;
    /** 仅由已提交证据派生的交付状态。 */
    readonly deliveryStatus: DeliveryStatus;
    /** 当前仍存在的已提交交付物，按路径排序，最多 16 项。 */
    readonly deliverables: readonly RunFinalizationDeliverable[];
    /** 客观验证证据引用，最多 16 项。 */
    readonly evidence: readonly RunFinalizationEvidenceRef[];
    /** 活跃必需但未通过的验收条件摘要，最多 16 项。 */
    readonly unmetConditions: readonly RunFinalizationUnmetCondition[];
    /** 最近失败摘要；没有失败事实时省略。 */
    readonly failure?: RunFinalizationFailure;
    /** 可恢复性与未知结果提示。 */
    readonly recovery: RunFinalizationRecovery;
}

/**
 * 单个 Run 的可持久化执行状态。
 *
 * @remarks
 * `stepCount` 只统计 executing 阶段完成的决策或 Action/Observation 周期；
 * `lastStep` 只保留最新 Step。`pendingAction` 是有界执行记忆，不属于
 * Goal.messages。`pendingThink` 只保存当前 Step 的恢复指针，不复制 Think 文本。
 * 当前分层上下文 Epoch 始终由 Runtime 管理。
 * @example
 * ```ts
 * const run: RunState = createRun("run-1");
 * ```
 */
export interface RunState {
    readonly id: string;
    readonly status: RunStatus;
    /** 显式无源码写入的专用 Run；省略表示普通对话。 */
    readonly purpose?: "spec" | "architecture-proposal";
    /** 仅终态提案 Run 可由用户显式放弃；不改该 Run 的历史用途或执行权限。 */
    readonly architectureProposalDismissed?: true;
    /** 仅 Spec Run 的已记录待发布草案；终态提交前清理。 */
    readonly pendingSpecSubmission?: PendingSpecSubmission;
    /** 已提交的草案产物引用；仅完成的 Spec Run 存在。 */
    readonly specArtifact?: RunSpecArtifact;
    readonly stepCount: number;
    /**
     * 当前 Run 已持久化的预算消耗；省略表示尚未消耗。
     *
     * @remarks
     * `modelRequests` 在进入模型适配器前记账，失败与重试均计入；恢复不重置。
     * `elapsedMs` 只累计 Runtime 活跃执行时间，暂停等待用户不计入。
     */
    readonly executionBudgetUsage?: {
        readonly modelRequests: number;
        readonly elapsedMs: number;
    };
    /** 当前 Run 已向模型暴露完整 Schema 的工具 ID；只由 Runtime 更新并持久化。 */
    readonly exposedToolIds: readonly string[];
    /**
     * 最新有效 Goal Snapshot 纳入恢复边界的最大 Trajectory sequence。
     *
     * @remarks
     * 该字段是 Snapshot 纳入 Trajectory 恢复边界的最大 sequence。
     */
    readonly committedThroughSequence: number;
    /**
     * 已放弃问答尝试的事实序号。
     *
     * @remarks
     * 这些事实已写入 Trajectory，但产生它们的 Snapshot 从未提交。提交水位越过它们
     * 后，读取视图必须继续忽略；集合由 Runtime 维护、按升序随 Snapshot 持久化。
     */
    readonly excludedFactSequences?: readonly number[];
    /**
     * 当前 Snapshot 选择的最新 accepted Memory Patch 链头。
     *
     * @remarks 仅 structured 协议使用；省略表示尚未提交任何 Patch。该指针不携带
     * Memory 内容，恢复时由 Trajectory 反查并重放。
     */
    readonly memoryRevision?: MemoryRevision;
    /** 当前活动或最新已接受的 Run 内部阶段状态。 */
    readonly currentStage?: RunStageState;
    readonly lastStep?: StepRecord;
    readonly pendingAction?: PendingAction;
    /** 多调用批次中尚未暂存的后续决策；与 `pendingAction` 共同构成恢复点。 */
    readonly pendingActionBatch?: PendingActionBatch;
    /** 当前由 Runtime 持有的程序父 Action；内部调用结算前不得增加 Step。 */
    readonly pendingProgram?: PendingProgram;
    readonly pendingInteraction?: PendingInteraction;
    readonly pendingThink?: PendingThink;
    readonly pendingModelRepair?: PendingModelRepair;
    /** 当前 Run 已受理、尚待模型输入边界应用的 Steer 消息。 */
    readonly steerInputs?: readonly RunSteerInput[];
    /** 当前 Run 的持久化用户终止意图与取消结算状态。 */
    readonly interruption?: RunInterruption;
    readonly stopReason?: RunStopReason;
    /**
     * 终态 Run 的统一终结报告。
     *
     * @remarks
     * 只与终态 Snapshot 在同一次提交中写入；`waiting`、`created` 和 `running`
     * 不携带该字段。模型阶段重试清除该字段，继续对话时复制到归档记录。
     */
    readonly finalization?: RunFinalization;
    /**
     * 当前模型上下文 Epoch。
     *
     * @remarks
     * Epoch 是 Conversation 的投影代际，不是摘要或供应商会话对象。该字段由
     * Runtime 分配并持久化；模型响应不得提交其中任何编号或边界字段。
     * @example
     * ```ts
     * const run = createRun("run-1");
     * console.log(run.contextEpoch.number);
     * ```
     */
    readonly contextEpoch: ModelContextEpochState;
}

/**
 * 当前 Run 已提交的 `spec.md` 产物引用。
 *
 * @remarks
 * 引用只记录稳定身份与内容摘要，不复制正文；物理路径由 Storage 布局按 Goal/Run
 * 派生，读取时重新校验摘要。该引用只随完成终态提交。
 *
 * @example
 * ```ts
 * const artifact: RunSpecArtifact = {
 *   submissionId: "spec-submission-1",
 *   feature: "native-spec-mode",
 *   digest: "sha256:0123",
 *   bytes: 1200,
 * };
 * ```
 */
export interface RunSpecArtifact {
    /** 产生该产物的草案提交身份。 */
    readonly submissionId: string;
    /** 草案 frontmatter 声明的 feature 名称。 */
    readonly feature: string;
    /** 已落盘正文的 `sha256:<64 hex>` 摘要。 */
    readonly digest: string;
    /** 已落盘正文的 UTF-8 字节数。 */
    readonly bytes: number;
}

/**
 * 已持久化但尚未确认落盘的草案提交。
 *
 * @remarks
 * 正文与摘要先随 Snapshot 提交，再执行不覆盖写入；重启后按同一提交身份和正文
 * 摘要认领已写文件。终态提交按该身份复用已追加但尚未提交的终态事实，避免中断
 * 重试重复写入终态；提交成功进入终态时清理该记录，只在产物引用中保留摘要。
 *
 * @example
 * ```ts
 * const pending: PendingSpecSubmission = {
 *   submissionId: "spec-submission-1",
 *   feature: "native-spec-mode",
 *   content: "---\nfeature: native-spec-mode\n---",
 *   digest: "sha256:0123",
 * };
 * ```
 */
export interface PendingSpecSubmission {
    /** 本次草案提交的稳定身份。 */
    readonly submissionId: string;
    /** 草案 frontmatter 声明的 feature 名称。 */
    readonly feature: string;
    /** 完整 `spec.md` 正文，用于重启后重放写入。 */
    readonly content: string;
    /** 正文的 `sha256:<64 hex>` 摘要。 */
    readonly digest: string;
}

/**
 * waiting Run 对调用方公开的等待原因。
 *
 * @remarks
 * `blocked` 表示没有待处理交互或 Action 的 Agent 主动等待；该分类只投影 Run 状态，
 * 不写入 Snapshot。
 *
 * @example
 * ```ts
 * const waitingFor: RunWaitingFor = "action_approval";
 * ```
 */
export type RunWaitingFor =
    | "ask_user"
    | "action_approval"
    | "action_recovery"
    | "blocked";

/**
 * 从 waiting Run 派生稳定的等待原因。
 *
 * @remarks
 * 调用方须先确认 Run 状态为 `waiting`。持久化 Snapshot 校验负责确保交互与 Action
 * 互斥，并确保没有 pending 项的 waiting Run 对应已提交的 `wait` 决策。
 *
 * @param run - 当前已验证的 Run 状态。
 * @returns 当前等待原因；Agent 主动等待且没有 pending 项时返回 `blocked`。
 * @example
 * ```ts
 * const waitingFor = resolveWaitingFor(run);
 * ```
 */
export function resolveWaitingFor(run: RunState): RunWaitingFor {
    if (run.pendingInteraction !== undefined) return run.pendingInteraction.kind;

    switch (run.pendingAction?.status) {
        case "awaiting_approval":
            return "action_approval";
        case "outcome_unknown":
            return "action_recovery";
        case "approved":
        case undefined:
            return "blocked";
    }
}

/**
 * 当前 Run 的持久化 Steer 受理记录。
 *
 * @remarks
 * pending 项保存正文，应用后只保留稳定身份及真实 Goal 消息的位置，避免重复注入。
 * 数组顺序是同一 Run 的受理顺序；仅 Runtime 可将 pending 转为 applied。
 *
 * @example
 * ```ts
 * const input: RunSteerInput = { messageId: "msg-1", status: "pending", content: "保留现有 API" };
 * ```
 */
export type RunSteerInput =
    | { readonly messageId: string; readonly status: "pending"; readonly content: string }
    | { readonly messageId: string; readonly status: "applied"; readonly messageIndex: number };

/**
 * 用户 Interrupt 的持久化状态。
 *
 * @remarks
 * 该记录用于区分用户终止与宿主关闭，并恢复尚未完成的取消结算。进程内 AbortSignal
 * 不进入快照；只有明确受理的用户请求才建立此记录。
 * @example
 * ```ts
 * const interruption: RunInterruption = { requestId: "interrupt-1", status: "requested" };
 * ```
 */
export interface RunInterruption {
    readonly requestId: string;
    readonly status: "requested" | "finished";
    readonly interruptedActions?: readonly ToolCallAction[];
    readonly outcomeUnknown?: boolean;
}

/**
 * 程序执行的最小持久化恢复指针。
 *
 * @remarks
 * 代码保存在父 Action 输入中；工具的大结果只保存在已提交 Trajectory。
 * 每次恢复必须重新检查 worker、Node 与代码身份，不能依赖旧进程内存。
 *
 * @example
 * ```ts
 * const program: PendingProgram = {
 *   programId: "program-1", action: { actionId: "a1", toolId: "execute_program", input: { code: "return 1" } },
 *   executionUnitId: "unit-1", codeHash: "abc", workerHash: "def",
 *   nodeVersion: "v22", fixedTime: 0, seed: 1, nextCallIndex: 0,
 *   resultBytes: 0,
 * };
 * ```
 */
export interface PendingProgram {
    readonly programId: string;
    readonly action: ToolCallAction;
    readonly executionUnitId: string;
    readonly codeHash: string;
    readonly workerHash: string;
    readonly nodeVersion: string;
    readonly fixedTime: number;
    readonly seed: number;
    readonly nextCallIndex: number;
    /** 已提交内部结果占用的 UTF-8 字节数。 */
    readonly resultBytes: number;
    /** 停止原因需等未知副作用处理后才结算父程序。 */
    readonly pendingStop?: { readonly code: string; readonly message: string };
}

/** 当前 Snapshot 持久化的模型上下文 Epoch 状态。 */
export interface ModelContextEpochState {
    readonly version: 1;
    readonly number: number;
    readonly conversationStartIndex: number;
    readonly openedAtSequence: number;
    /** 开启本 Epoch 的来源 Run ID；与 {@link originOpenedAtSequence} 成对出现。 */
    readonly originRunId?: string | undefined;
    /** 在 {@link originRunId} 局部序列空间中开启本 Epoch 的序号；与 {@link originRunId} 成对出现。 */
    readonly originOpenedAtSequence?: number | undefined;
    /** 压缩正文的来源 Run；省略时表示本 Epoch 不是由 Compact 开启。 */
    readonly compactionSourceRunId?: string | undefined;
}

/**
 * Goal 当前可变且需要持久化的状态。
 *
 * @remarks 交互不会消费 Run Step；已提交的 Tool Observation 会生成最新 Step；messages 只保存真实交互。
 * @example
 * ```ts
 * const state: GoalState = {
 *   workflow: { phase: "executing" },
 *   messages: [],
 *   run: createRun("run-1"),
 * };
 * ```
 */
/**
 * 结构化模型选择与执行参数恢复契约。
 *
 * @remarks
 * 记录 Goal 当前绑定的适配器家族、连接实例名、模型标识、线格式协议、容量上限与 Token 估算器。
 * 恢复时按 `(provider, name)` 从设置文件解析凭据与端点，`protocol` 仍决定线格式分发。
 * 持久化到 Goal 快照中，用于进程重启后重建完全一致的模型绑定，严禁包含 API Key、baseURL 或凭据。
 *
 * @example
 * ```ts
 * const selection: GoalModelSelection = {
 *   provider: "openai",
 *   name: "mistral",
 *   modelId: "mistral-large-latest",
 *   protocol: "chat-completions",
 *   contextWindowTokens: 128_000,
 *   maxOutputTokens: 8192,
 *   inputEstimator: { kind: "character-v1" },
 * };
 * ```
 */
export interface GoalModelSelection {
    /** 适配器家族标识（如 "openai", "google", "anthropic" 等）。 */
    readonly provider: string;
    /**
     * 连接实例名，即 `providers.<family>.<name>` 中的 `name`。
     *
     * @remarks 省略时该选择只由组合根的启动连接服务；设置文件是权威时省略即视为不可解析。
     */
    readonly name?: string | undefined;
    /** 模型唯一标识（如 "gpt-4o", "claude-sonnet-4-5"）。 */
    readonly modelId: string;
    /** 服务端目录解析的线格式协议；恢复后按注册表分发，缺失时按供应商声明。 */
    readonly protocol?: string | undefined;
    /** 模型上下文窗口 Token 容量上限。 */
    readonly contextWindowTokens?: number | undefined;
    /** 单次补全最大输出 Token 限制。 */
    readonly maxOutputTokens?: number | undefined;
    /** 是否保留该模型原生推理能力，用于进程重启后重建模型适配器。 */
    readonly reasoning?: boolean | undefined;
    /** 当前 Run 的推理档位，所有模型请求沿用；省略时采用供应商默认值。 */
    readonly reasoningEffort?: "none" | "low" | "medium" | "high" | "xhigh" | "max";
    /** 已选模型的档位能力，供 Worker 恢复连接时校验。 */
    readonly reasoningEfforts?: readonly NonNullable<GoalModelSelection["reasoningEffort"]>[];
    /** 模型是否接受图像等视觉输入，用于进程重启后重建模型适配器。 */
    readonly vision?: boolean | undefined;
    /** OpenAI Chat Completions 路径是否接受强制工具选择；未知时省略。 */
    readonly supportsRequiredToolChoice?: boolean | undefined;
    /** 输入估算器契约：字符估算或精确 Tokenizer 编码。 */
    readonly inputEstimator:
        | { readonly kind: "character-v1" }
        | { readonly kind: "token-encoding"; readonly encoding: "cl100k_base" | "o200k_base" };
}

/** 缺省模型选择基准，供未显式指定模型选择的场景使用。 */
export const DEFAULT_GOAL_MODEL_SELECTION: GoalModelSelection = Object.freeze({
    provider: "default",
    modelId: "default-model",
    contextWindowTokens: 200_000,
    maxOutputTokens: 8_192,
    inputEstimator: Object.freeze({ kind: "character-v1" as const }),
});

/**
 * Goal 当前可变且需要持久化的状态。
 *
 * @remarks
 * GoalPlan 与当前 Run 的状态独立，并在首次成功计划写入前保持缺省。
 *
 * @example
 * ```ts
 * const state: GoalState = {
 *   workflow: { phase: "executing" },
 *   messages: [],
 *   run: createRun("run-1"),
 *   modelSelection: { provider: "openai", modelId: "gpt-4o", inputEstimator: { kind: "character-v1" } },
 * };
 * ```
 */
export interface GoalState {
    /** 当前 Goal 的绑定。未设置表示没有启用 Skill。 */
    readonly activeSkill?: ActiveSkill;
    /**
     * Goal 级单调提交修订。
     *
     * @remarks
     * 每次成功的 Snapshot 提交递增，跨 Run 保持递增，用于恢复命令、状态同步与
     * 竞态判定；不复用 Run 内 Trajectory sequence。省略等同 0。
     */
    readonly commitRevision?: number;
    /** 已受理输入的账本；省略表示尚未受理任何输入。 */
    readonly inputLedger?: readonly SessionInputRecord[];
    /** 尚未应用的普通消息队列；省略表示空队列。 */
    readonly messageQueue?: SessionMessageQueue;
    readonly workflow: GoalWorkflowState;
    readonly messages: readonly GoalMessage[];
    readonly run: RunState;
    /**
     * 当前工作模型选择。
     *
     * @remarks
     * Goal 可以在没有模型的情况下被创建，选型在首次发送内容或显式选定时写入；省略表示
     * 尚未确定工作模型，此时不得启动依赖模型的执行。
     */
    readonly modelSelection?: GoalModelSelection | undefined;
    /** 可选的 Goal 进度计划；与当前 Run 的状态独立。 */
    readonly goalPlan?: GoalPlan;
    /** 已归档终态 Run 的只读摘要；初始 Goal 为空。 */
    readonly completedRuns?: readonly CompletedRunRecord[];
    /** 可选的 Goal 已归档历史阶段列表（用于模型请求中的工作导航投影）。 */
    readonly historicalStages?: readonly RunStageState[];
    /** 可选的 Goal 重要决策与用户强调记录列表（用于模型请求中的工作导航投影）。 */
    readonly notes?: readonly RuntimeContextNote[];
}

/** Run 生命周期结束时可能出现的状态；`waiting` 不属于此集合。 */
export const RUN_END_STATUSES = Object.freeze([
    "completed",
    "failed",
    "cancelled",
] as const);

/** 已结束 Run 的状态；不包含仍可恢复的 `waiting`。 */
export type RunEndStatus = typeof RUN_END_STATUSES[number];

const RUN_END_STATUS_SET: ReadonlySet<string> = new Set(RUN_END_STATUSES);

/**
 * 已归档终态 Run 的跨会话历史摘要。
 *
 * @remarks
 * 只保存归档时的状态、消息范围和轨迹边界；新 Run 不继承旧 Run 的证据。
 *
 * @example
 * ```ts
 * const previousRun: CompletedRunRecord = {
 *   runId: "run-1", status: "failed", stepCount: 1,
 *   committedThroughSequence: 8, messageRange: { start: 0, end: 1 },
 * };
 * ```
 */
export interface CompletedRunRecord {
    /** 已归档 Run 的稳定 ID。 */
    readonly runId: string;
    /** 归档时的终态，保留失败 Run 的真实状态。 */
    readonly status: RunEndStatus;
    /** 归档时的 Step 数量。 */
    readonly stepCount: number;
    /** 该 Run Snapshot 最后纳入的局部 Trajectory sequence。 */
    readonly committedThroughSequence: number;
    /** 已写入 Trajectory 但被更晚决定放弃的事实序号。 */
    readonly excludedFactSequences?: readonly number[];
    /** 该 Run 在 Goal.messages 中占用的半开区间。 */
    readonly messageRange: { readonly start: number; readonly end: number };
    /** 若该 Run 是通过可重试的浏览器消息续写，保存消息身份与唯一后继 Run。 */
    readonly continuation?: { readonly messageId: string; readonly content: string; readonly nextRunId: string };
    /** 该 Run 已提交的 Spec Mode 草案引用；普通 Run 省略。 */
    readonly specArtifact?: RunSpecArtifact;
    /** 归档 Run 的终结报告；旧快照或未终结归档可省略。 */
    readonly finalization?: RunFinalization;
    /** 终态时用户放弃的提案不可作为实施授权。 */
    readonly architectureProposalDismissed?: true;
}

/**
 * 一个可恢复的 Session 聚合，是 Runtime 的唯一领域真相。
 *
 * @remarks
 * definition 是冻结输入，state 是工作流推进产生的最新状态；Goal 不携带
 * Snapshot 版本、文件表示或迁移控制数据，持久化协议归 Storage Codec 所有。
 *
 * @example
 * ```ts
 * const goal = createGoal({ id: "goal-1", intent: "实现恢复", profile, runId: "run-1" });
 * ```
 */
export interface Goal {
    readonly id: string;
    readonly definition: GoalDefinition;
    readonly state: GoalState;
}

/** Scheduler 与 Runner 使用的 Goal/Run 显式关联键。 */
export interface RunRef {
    readonly goalId: string;
    readonly runId: string;
}

/**
 * 一次调度调用的瞬时授权。
 *
 * @remarks
 * `authorizedActionId` 只在当前 Scheduler/Runner 调用链内有效，不写入 Goal
 * 快照。它必须匹配已持久化且状态为 `approved` 的 pendingAction；批准本身不
 * 增加 `stepCount`。`signal` 同样只属于本次调用，不会写入 Goal 快照。
 *
 * @example
 * ```ts
 * const controller = new AbortController();
 * const options: RunExecutionOptions = {
 *   authorizedActionId: "action-1",
 *   signal: controller.signal,
 * };
 * ```
 */
export interface RunExecutionOptions {
    readonly authorizedActionId?: string;
    /** 可选的调用级中止信号；不会写入 Goal 快照。 */
    readonly signal?: AbortSignal;
    /** 上一轮已提交 Context Lookup 的瞬时结果；不会写入 Snapshot。 */
    readonly contextLookupResult?: ContextLookupResult;
    /**
     * 经核准或显式授权的本次非持久化沙箱执行计划。
     *
     * @remarks
     * 仅用于当前调用的 Action 执行；不写入 Snapshot 或 Trajectory。
     * 进程重启或 Action 重新核准后须重新构建。
     */
    readonly sandboxExecutionPlan?: SandboxExecutionPlan;
}

/** Run 生命周期状态；`waiting` 可恢复，`RunEndStatus` 表示当前 Run 已结束。 */
export type RunStatus = "created" | "running" | "waiting" | RunEndStatus;

/**
 * 判断 Run 当前状态是否已结束。
 *
 * @remarks
 * `completed`、`failed` 和 `cancelled` 结束当前 Run；`waiting` 仍可恢复。
 * 此判断不修改 Run 状态。
 * @param status - 当前 Run 生命周期状态。
 * @returns Run 已结束时为 `true`，仍可执行或恢复时为 `false`。
 * @example
 * ```ts
 * const ended = isRunEnded("failed");
 * ```
 */
export function isRunEnded(status: RunStatus): status is RunEndStatus {
    return RUN_END_STATUS_SET.has(status);
}

/**
 * 传给 transition 的显式状态转换输入。
 *
 * @remarks
 * `stage_action` 只建立可恢复的 Action 意图，不消费 Step；`approve_action` 和
 * `recover_action` 只解除或改变 Action 恢复状态，不消费 Step；`observe_action`、
 * `reject_action` 和非 Tool 的 `decision` 完成一个 Step。`execution_error`
 * 停止当前 Run 但不额外消费 Step，并在存在待执行 Action 时保留其不确定结果。
 *
 * `resume` 由外部协调器在保存解除 Agent wait 的真实输入时使用；`recover_action`
 * 由 Runner 在进程恢复时用于把已批准但结果未知的 Action 转为可处理的等待点。
 *
 * @example
 * ```ts
 * const input: RunInput = {
 *   kind: "stage_action",
 *   action: {
 *     actionId: "action-1",
 *     toolId: "read_file",
 *     input: { path: "config.json" },
 *   },
 * };
 * ```
 */
export type RunInput =
    | { readonly kind: "start" }
    | {
        readonly kind: "stage_action";
        readonly action: ToolCallAction;
        /** 暂存该 Action 的执行单元；批准后执行复用同一身份。 */
        readonly executionUnitId?: string;
        readonly status?: "approved" | "awaiting_approval";
        readonly approvalKind?: "tool" | "sandbox";
        readonly effectiveSandboxScope?: EffectiveSandboxScope;
    }
    | {
        readonly kind: "observe_action";
        readonly actionId: string;
        readonly observation: Exclude<Observation, { readonly kind: "rejected" }>;
    }
    | { readonly kind: "tool_outcome_unknown"; readonly actionId: string }
    | {
        readonly kind: "decision";
        readonly decision: Exclude<
            AgentDecision,
            | { readonly kind: "tool_call" }
            | { readonly kind: "context_checkpoint" }
            | { readonly kind: "ask_user" }
            | { readonly kind: "goal_plan_update" }
            | { readonly kind: "run_stage_update" }
            | { readonly kind: "run_stage_complete" }
            | { readonly kind: "submit_spec" }
        >;
        /** 当 decision 为 complete 时，若当前存在活动阶段，可随 Run 完成原子更新为 accepted 阶段。 */
        readonly stage?: RunStageState;
    }
    | {
        /** 声明或修订当前 Run 内部阶段；推进 stepCount 并更新 currentStage。 */
        readonly kind: "stage_update";
        readonly stage: RunStageState;
        readonly decision: Extract<AgentDecision, { readonly kind: "run_stage_update" }>;
    }
    | {
        /**
         * 结算当前 Run 阶段完成候选（接受或拒绝）；推进 stepCount 并更新 currentStage，保持 running。
         *
         * @remarks
         * 中间阶段接受将 currentStage 标记为 accepted；审查拒绝记录 latestReviewRejection 缺口；
         * 均不终结 Run。
         */
        readonly kind: "stage_settle";
        readonly stage: RunStageState;
        readonly decision: Extract<AgentDecision, { readonly kind: "run_stage_complete" | "complete" }>;
    }
    | {
        /** 完成一次 GoalPlan 更新 Step；不改变 Run 的终态。 */
        readonly kind: "plan_update";
        readonly decision: Extract<AgentDecision, { readonly kind: "goal_plan_update" }>;
    }
    | {
        /** 完成一个 Context Lookup Step，但保持 Run running。 */
        readonly kind: "context_lookup";
        readonly request: ContextLookupRequest;
    }
    | {
        /** 完成一个工具发现 Step 并将 Runtime 匹配的工具并入可见集合。 */
        readonly kind: "tool_discovery";
        readonly decision: Extract<AgentDecision, { readonly kind: "tool_discovery" }>;
        readonly matchedToolIds: readonly string[];
    }
    | {
        readonly kind: "stage_interaction";
        readonly interaction: PendingInteraction;
    }
    | {
        readonly kind: "resolve_interaction";
        readonly interactionKind: PendingInteraction["kind"];
    }
    | {
        readonly kind: "reject_action";
        readonly actionId: string;
        readonly reason: string;
    }
    | {
        /**
         * 批准首次未执行的工具调用；不消费结果未知的恢复等待。
         *
         * @remarks 批准范围与 Grant 身份必须一致；单次批准不产生持久化授权。
         */
        readonly kind: "approve_action";
        readonly actionId: string;
        readonly approvalScope?: "action" | "goal" | "workspace";
        readonly grantId?: string;
        /** 批准决定的稳定身份；省略时由 Coordinator 按批准内容派生。 */
        readonly approvalInputId?: string;
    }
    | {
        /**
         * 批准同一工具的修订参数版本。
         *
         * @remarks 只接受首次未执行审批；最终执行版本与审阅引用由调用方在提交
         * 边界冻结，获批后不可再编辑。
         */
        readonly kind: "approve_action_revision";
        readonly actionId: string;
        readonly approvalScope?: "action" | "goal" | "workspace";
        readonly grantId?: string;
        /** 批准决定的稳定身份；省略时由 Coordinator 按批准内容派生。 */
        readonly approvalInputId?: string;
        readonly executionVersion: import("./action-approval").ActionExecutionVersion;
        /** 修订后重新计算的规范化沙箱范围；省略时沿用暂存时的范围。 */
        readonly effectiveSandboxScope?: EffectiveSandboxScope;
        /** 修订后实际的审批类别；省略时沿用暂存时的类别。 */
        readonly approvalKind?: "tool" | "sandbox";
    }
    | {
        /**
         * 明确允许结果未知的操作按获批版本再次执行。
         *
         * @remarks 绑定本次未知结果等待身份；不携带新参数或持续授权期限。
         */
        readonly kind: "retry_unknown_action";
        readonly actionId: string;
        readonly recoveryRef: string;
    }
    | {
        /**
         * 拒绝结果未知的操作再次执行。
         *
         * @remarks 保留此前效果未知的事实，不把原操作记作未执行、已回滚或成功。
         */
        readonly kind: "decline_unknown_action_retry";
        readonly actionId: string;
        readonly recoveryRef: string;
        readonly reason: string;
    }
    | {
        readonly kind: "recover_action";
        readonly actionId: string;
    }
    | {
        readonly kind: "execution_error";
        readonly code: ExecutionErrorCode;
        readonly message: string;
    }
    | {
        /**
         * 执行预算耗尽：停止当前 Run 且不额外消费 Step。
         *
         * @remarks 与 `execution_error` 使用同一终态清理；已批准但未结算的 Action
         * 转为 `outcome_unknown`。同一维度重复结算不重新开放预算。
         */
        readonly kind: "budget_exhausted";
        readonly reason: "max_steps_exceeded" | "max_model_requests_exceeded" | "time_limit_exceeded";
    }
    | { readonly kind: "resume" }
    | {
        /**
         * 恢复失败 Run 中未完成的模型阶段。
         *
         * @remarks
         * 只接受由模型请求失败终结、且没有结果未知 Action 的 Run；恢复后沿用原 Run
         * 身份、Step 计数与已提交的工作，从失败的模型阶段继续执行。
         */
        readonly kind: "retry_model_stage";
    }
    | { readonly kind: "cancel" };

/** 状态转换结果；非法转换返回原状态和稳定错误，不抛出异常。 */
export type TransitionResult<TState extends RunState = RunState> =
    | { readonly ok: true; readonly state: TState }
    | {
        readonly ok: false;
        readonly state: TState;
        readonly error: {
            readonly code: "INVALID_TRANSITION";
            readonly message: string;
        };
    };

/**
 * createGoal 接受的初始消息草稿。
 *
 * @remarks
 * 草稿只描述正文、身份、来源与用途；Run 归属和 Run 内位置由 {@link createGoal}
 * 在创建边界统一分配，因此调用方不能自行指定。
 *
 * @example
 * ```ts
 * const draft: GoalInitialMessageDraft = {
 *     role: "user",
 *     content: "补充上下文",
 *     source: { kind: "user_input", inputId: "input-1" },
 * };
 * ```
 */
export type GoalInitialMessageDraft =
    | {
        readonly role: "user";
        readonly textAttachments?: readonly GoalTextAttachment[];
        readonly content: string;
        /** 可选的消息身份；省略时由创建边界分配。 */
        readonly messageId?: string | undefined;
        readonly source: GoalMessageSource;
    }
    | {
        readonly role: "assistant";
        readonly content: string;
        /** 可选的消息身份；省略时由创建边界分配。 */
        readonly messageId?: string | undefined;
        readonly source: GoalMessageSource;
        readonly purpose: AssistantMessagePurpose;
        readonly assistant: { readonly profileId: string };
    };

/**
 * createGoal 所需的确定性输入。
 *
 * @remarks intent 同时写入冻结定义和首条 user 消息；maxSteps 默认 0；
 * 当前实现只接受 Prompt Bundle v1 与唯一的三项上下文协议组合。
 * @example
 * ```ts
 * const input: GoalCreationInput = {
 *     id: "goal-1",
 *     intent: "实现恢复",
 *     promptBundleVersion: 1,
 *     profile,
 *     runId: "run-1",
 * };
 * ```
 */
export interface GoalCreationInput {
    readonly id: string;
    /** 附到首条用户消息，模型按 Run 读取，不写入 Goal 定义。 */
    readonly textAttachments?: readonly GoalTextAttachment[];
    readonly intent: string;
    /** Goal 创建时冻结的当前 Prompt Bundle 版本。 */
    readonly promptBundleVersion: 1;
    /** 新 Goal 使用的冻结结构化 Memory 协议。 */
    readonly memoryProtocol: MemoryProtocol;
    /** 新 Goal 使用的冻结分层模型上下文协议。 */
    readonly modelContextProtocol: ModelContextProtocol;
    /** 新 Goal 使用的冻结 fielded BM25-lite 检索协议。 */
    readonly contextRetrievalProtocol: ContextRetrievalProtocol;
    readonly profile: AgentProfile;
    readonly runId: string;
    readonly maxSteps?: number;
    readonly maxModelRequests?: number;
    readonly timeoutMs?: number;
    /**
     * 创建时随 Goal 一并提交的初始消息。
     *
     * @remarks
     * 这些消息一律归属 {@link GoalCreationInput.runId}，并按初始次序获得
     * `afterSequence: 0` 的连续 `order`；调用方提供的 Run 归属与位置不生效。
     */
    readonly messages?: readonly GoalInitialMessageDraft[];
    /**
     * 创建时已知的工作模型。
     *
     * @remarks
     * 省略表示创建时还没有工作模型：快照不保存选型，首次发送内容前必须选定模型。
     */
    readonly modelSelection?: GoalModelSelection | undefined;
}

function cloneModelSelection(selection: GoalModelSelection): GoalModelSelection {
    return {
        provider: selection.provider,
        ...(selection.name === undefined ? {} : { name: selection.name }),
        modelId: selection.modelId,
        ...(selection.protocol === undefined ? {} : { protocol: selection.protocol }),
        ...(selection.contextWindowTokens !== undefined ? { contextWindowTokens: selection.contextWindowTokens } : {}),
        ...(selection.maxOutputTokens !== undefined ? { maxOutputTokens: selection.maxOutputTokens } : {}),
        ...(selection.reasoning !== undefined ? { reasoning: selection.reasoning } : {}),
        ...(selection.reasoningEffort !== undefined ? { reasoningEffort: selection.reasoningEffort } : {}),
        ...(selection.reasoningEfforts !== undefined ? { reasoningEfforts: [...selection.reasoningEfforts] } : {}),
        ...(selection.vision !== undefined ? { vision: selection.vision } : {}),
        ...(selection.supportsRequiredToolChoice !== undefined
            ? { supportsRequiredToolChoice: selection.supportsRequiredToolChoice }
            : {}),
        inputEstimator: selection.inputEstimator.kind === "character-v1"
            ? { kind: "character-v1" }
            : { kind: "token-encoding", encoding: selection.inputEstimator.encoding },
    };
}

function cloneProfile(profile: AgentProfile): AgentProfile {
    return {
        ...profile,
        instructions: [...profile.instructions],
        toolIds: [...profile.toolIds],
    };
}

function cloneMessages(messages: readonly GoalMessage[]): readonly GoalMessage[] {
    return messages.map((message) => message.role === "user"
        ? {
            role: "user",
            content: message.content,
            ...(message.textAttachments && { textAttachments: message.textAttachments.map(file => ({ ...file })) }),
            messageId: message.messageId,
            runId: message.runId,
            position: { ...message.position },
            source: { ...message.source },
        }
        : {
            role: "assistant",
            assistant: { profileId: message.assistant.profileId },
            content: message.content,
            messageId: message.messageId,
            runId: message.runId,
            position: { ...message.position },
            purpose: message.purpose,
            source: { ...message.source },
        });
}

/**
 * 组装 Goal 创建边界上的初始消息集。
 *
 * @remarks
 * 创建时只存在首个 Run，因此初始消息一律归属该 Run；首条 Run 事实之前使用
 * `afterSequence: 0`，同一锚点内按初始次序连续编号 `order`。这保证创建出的
 * Goal 天然满足 Snapshot 的 Run 归属与位置不变量。
 *
 * @param input - Goal 创建输入。
 * @returns 归属创建 Run、位置连续的初始消息集。
 */
function initialGoalMessages(input: GoalCreationInput): readonly GoalMessage[] {
    const drafts: readonly GoalInitialMessageDraft[] = [
        {
            role: "user",
            content: input.intent,
            ...(input.textAttachments && { textAttachments: input.textAttachments }),
            messageId: `msg-intent-${input.id}`,
            source: { kind: "goal_intent", goalId: input.id },
        },
        ...(input.messages ?? []),
    ];

    return drafts.map((draft, index) => draft.role === "user"
        ? {
            role: "user",
            content: draft.content,
            ...(draft.textAttachments && { textAttachments: draft.textAttachments.map(file => ({ ...file })) }),
            messageId: draft.messageId ?? `msg-${randomUUID()}`,
            runId: input.runId,
            position: { afterSequence: 0, order: index },
            source: { ...draft.source },
        }
        : {
            role: "assistant",
            assistant: { profileId: draft.assistant.profileId },
            content: draft.content,
            messageId: draft.messageId ?? `msg-${randomUUID()}`,
            runId: input.runId,
            position: { afterSequence: 0, order: index },
            purpose: draft.purpose,
            source: { ...draft.source },
        });
}

/**
 * 创建统一 executing 生命周期的确定性 Goal 聚合。
 *
 * @remarks
 * 只有调用方给出工作模型时才写入 `state.modelSelection`；省略时 Goal 处于尚未选择
 * 模型的状态，执行前须由选模命令补上。
 *
 * @param input - Goal ID、原始意图、冻结 Prompt Bundle 版本、Profile、Run ID 与执行策略。
 * @returns 处于 executing 阶段且 Run 为 created/0 的全新 Goal。
 * @throws maxSteps 不是非负整数或协议字段不是当前组合时抛出 Error。
 */
export function createGoal(input: GoalCreationInput): Goal {
    const maxSteps = input.maxSteps ?? 0;

    if (!Number.isInteger(maxSteps) || maxSteps < 0) {
        throw new Error("maxSteps must be a non-negative integer");
    }
    if (input.maxModelRequests !== undefined
        && (!Number.isInteger(input.maxModelRequests) || input.maxModelRequests <= 0)) {
        throw new Error("maxModelRequests must be a positive integer");
    }
    if (input.timeoutMs !== undefined && (!Number.isInteger(input.timeoutMs) || input.timeoutMs <= 0)) {
        throw new Error("timeoutMs must be a positive integer");
    }

    if (input.promptBundleVersion !== 1) {
        throw new Error("promptBundleVersion must be 1");
    }

    if (
        !isMemoryProtocol(input.memoryProtocol)
        || !isModelContextProtocol(input.modelContextProtocol)
        || !isContextRetrievalProtocol(input.contextRetrievalProtocol)
    ) {
        throw new Error("Goal protocols must be structured@1, trajectory-layered@1, and bm25-lite@1");
    }

    return {
        id: input.id,
        definition: {
            intent: input.intent,
            promptBundleVersion: 1,
            memoryProtocol: { ...input.memoryProtocol },
            modelContextProtocol: { ...input.modelContextProtocol },
            contextRetrievalProtocol: { ...input.contextRetrievalProtocol },
            profile: cloneProfile(input.profile),
            executionPolicy: {
                maxSteps,
                ...(input.maxModelRequests === undefined ? {} : { maxModelRequests: input.maxModelRequests }),
                ...(input.timeoutMs === undefined ? {} : { timeoutMs: input.timeoutMs }),
            },
        },
        state: {
            workflow: {
                phase: "executing",
            },
            messages: initialGoalMessages(input),
            run: createRun(input.runId),
            ...(input.modelSelection === undefined
                ? {}
                : { modelSelection: cloneModelSelection(input.modelSelection) }),
            completedRuns: [],
        },
    };
}

/**
 * 创建只包含 Run 自身字段的初始状态。
 *
 * @param runId - Runtime 分配的 Run 稳定 ID。
 * @param options - 可选的 Run 写作目的；省略表示普通对话 Run。
 * @returns 处于 created 状态且尚未消费 Step 的 Run。
 * @example
 * ```ts
 * const run = createRun("run-1", { purpose: "spec" });
 * ```
 */
export function createRun(
    runId: string,
    options?: { readonly purpose?: "spec" | "architecture-proposal" },
): RunState {
    return {
        id: runId,
        status: "created",
        ...(options?.purpose === undefined ? {} : { purpose: options.purpose }),
        stepCount: 0,
        exposedToolIds: [],
        committedThroughSequence: 0,
        contextEpoch: {
            version: 1,
            number: 0,
            conversationStartIndex: 0,
            openedAtSequence: 0,
        },
    };
}
