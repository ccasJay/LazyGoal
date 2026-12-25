/**
 * Web HTTP、SSE 与浏览器投影的原生 TypeScript wire 类型。
 *
 * @remarks
 * 本文件是 Web 传输字段与约束的唯一来源。`contracts/catalog.json` 只登记边界根类型、
 * 生成策略与制品路径；生成的 Schema、校验器与绑定由构建入口读取本文件产生。类型
 * 不拥有执行、审批、授权或持久化语义。
 */

/** JSON 协议允许的 Web wire 值。 */
export type BrowserJsonValue =
    | null
    | boolean
    | number
    | string
    | readonly BrowserJsonValue[]
    | { readonly [key: string]: BrowserJsonValue };

/**
 * Goal Server 健康探针的成功响应。
 *
 * @remarks
 * `GET /healthz` 只表示 HTTP 服务可响应，不包含业务依赖、配置或诊断状态。
 *
 * @example
 * ```ts
 * const response: HealthzResponse = { status: "ok" };
 * ```
 */
export interface HealthzResponse {
    readonly status: "ok";
}

/** wire 上可用的授权期限。 */
export type BrowserGrantScope = "action" | "goal" | "workspace";

/** Run 生命周期状态。 */
export type BrowserRunStatus =
    | "created"
    | "running"
    | "waiting"
    | "completed"
    | "failed"
    | "cancelled";

/** Run 进程活动状态。 */
export type BrowserExecutionState = "active" | "recoverable" | "inactive";

/** 会话输入种类。 */
export type BrowserSessionInputKind =
    | "message"
    | "spec"
    | "steer"
    | "interrupt"
    | "respond"
    | "resume"
    | "retry"
    | "queue_control"
    | "compact";

/** 输入账本中的受理状态。 */
export type BrowserSessionInputStatus = "pending" | "applied" | "cleared" | "rejected";

/** 当前交互视图的种类。 */
export type BrowserInteractionKind =
    | "question"
    | "action_approval"
    | "action_recovery";

/** 当前交互允许的决定。 */
export type BrowserInteractionDecision =
    | "answer_questions"
    | "reply_to_question"
    | "skip_question"
    | "approve_action"
    | "approve_action_revision"
    | "reject_action"
    | "retry_unknown_action"
    | "decline_unknown_action_retry";

/**
 * 浏览器可读的 Run 内消息位置。
 *
 * @remarks
 * `afterSequence` 对应消息前最后一条已提交 Run 事实，`order` 保持同锚点消息的
 * Snapshot 次序；该值不表示墙钟时间或执行 Step。
 *
 * @example
 * ```ts
 * const position: BrowserMessagePosition = { afterSequence: 12, order: 0 };
 * ```
 */
export interface BrowserMessagePosition {
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly afterSequence: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly order: number;
}

/** 权限边界中的单个外部文件/目录条目。 */
export interface BrowserPermissionExtraFile {
    /** @pattern \S */
    readonly canonicalPath: string;
    readonly access: "read" | "write";
    readonly kind: "file" | "directory_tree";
}

/** 沙箱权限审阅摘要。 */
export interface BrowserSandboxReview {
    readonly extraFiles: readonly BrowserPermissionExtraFile[];
    readonly network: "none" | "all_outbound";
    readonly networkNotice?: string;
}

/**
 * 一条已持久化输入的收据投影。
 *
 * @remarks 中断为 `pending` 表示宿主已受理；`applied` 表示 Runtime 保存了中断，
 * 不表示进程或 Run 终止。明确拒绝使用 `rejected`，带稳定原因且不再派发。
 *
 * @example
 * ```ts
 * const receipt: BrowserSessionInputReceipt = { goalId: "goal-1", inputId: "stop-1",
 *   kind: "interrupt", sequence: 1, status: "pending", admittedAtRevision: 0, targetRunId: "run-1" };
 * ```
 */
export interface BrowserSessionInputReceipt {
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly inputId: string;
    readonly kind: BrowserSessionInputKind;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly sequence: number;
    readonly status: BrowserSessionInputStatus;
    /** 仅表示已受理中断的明确拒绝，不用于超时或读取失败。 */
    readonly rejection?: "RUN_NOT_FOUND" | "RUN_NOT_RUNNING" | "INTERRUPT_CONFLICT";
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly admittedAtRevision: number;
    /** @pattern \S */
    readonly targetRunId?: string;
    /** @pattern \S */
    readonly appliedRunId?: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly messageIndex?: number;
}

/** 当前已提交等待的类型化交互视图摘要。 */
export interface BrowserInteractionView {
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly runId: string;
    readonly kind: BrowserInteractionKind;
    /** @pattern \S */
    readonly interactionId: string;
    /** @pattern \S */
    readonly requestId?: string;
    /** @pattern \S */
    readonly actionId?: string;
    /** @pattern \S */
    readonly recoveryRef?: string;
    /** @minItems 1 */
    readonly decisions: readonly BrowserInteractionDecision[];
    readonly truncated: boolean;
}

/**
 * 一个 Goal 的实际执行位置。
 *
 * @remarks
 * `root` 是该 Goal 当前读写文件的工作目录；`projectRoot` 是创建时授权的目录，用于判断
 * 原目录是否仍挂载在所属项目上。两者都是绝对路径，本地执行时相同，worktree 执行时
 * `root` 指向 worktree。
 *
 * @example
 * ```ts
 * const place: BrowserGoalWorkspace = {
 *     mode: "shared",
 *     root: "/workspace/project",
 *     projectRoot: "/workspace/project",
 * };
 * ```
 */
export interface BrowserGoalWorkspace {
    /** 执行位置策略：本地目录或独立 worktree。 */
    readonly mode: "shared" | "worktree";
    /** 该 Goal 实际执行目录的绝对路径。 */
    readonly root: string;
    /** 创建时授权的项目目录绝对路径。 */
    readonly projectRoot: string;
}

/** Run 提交边界与执行活动投影。 */
export interface BrowserGoalExecution {
    readonly state: BrowserExecutionState;
    readonly committedThroughSequence: number;
    /** 该 Goal 的实际执行位置；受理前尚无执行位置时省略。 */
    readonly workspace?: BrowserGoalWorkspace;
}

/** 会话时间线中的用户或助手文本消息。 */
export interface BrowserSessionMessage {
    /** @pattern \S */
    readonly messageId: string;
    readonly role: "user" | "assistant";
    readonly content: string;
    /** @pattern \S */
    readonly runId: string;
    readonly position: BrowserMessagePosition;
}

/** Bash 命令执行的有界观察结果详情。 */
export interface BrowserBashExecutionDetail {
    readonly command: string;
    readonly exitCode?: number;
    readonly stdout?: string;
    readonly stderr?: string;
    readonly failure?: string;
}

/** 已提交 Step 与 Activity Think 共用的字段形状。 */
export interface BrowserSessionStepThink {
    readonly goal: string;
    readonly output?: string;
    readonly truncated?: true;
}

/** 会话单步执行的安全投影。 */
export interface BrowserSessionStep {
    /** @pattern \S */
    readonly runId: string;
    /** @pattern \S */
    readonly executionUnitId: string;
    /** @pattern \S */
    readonly sourceEventId?: string;
    /** @pattern \S */
    readonly actionId?: string;
    readonly activityBoundaryBefore?: true;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly sequence: number;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly stepIndex: number;
    readonly decisionKind?: string;
    readonly toolId?: string;
    readonly inputSummary?: string;
    readonly actionStatus?: "awaiting_approval" | "approved" | "rejected";
    readonly status: "recorded" | "completed" | "failed" | "rejected";
    readonly summary?: string;
    readonly think?: BrowserSessionStepThink;
    readonly bashExecution?: BrowserBashExecutionDetail;
    readonly bashExecutionOmitted?: true;
    readonly recoveryAttempts?: readonly string[];
    /** @pattern \S */
    readonly stageId?: string;
}

/** 阶段生命周期状态。 */
export type BrowserRunStageStatus = "in_progress" | "review_pending" | "accepted";

/** 阶段修订历史记录。 */
export interface BrowserRunStageRevision {
    readonly revision: number;
    readonly target: string;
    readonly reason?: string;
}

/** 阶段审查拒绝反馈。 */
export interface BrowserRunStageRejection {
    readonly code: string;
    readonly issues: readonly string[];
}

/** 前序阶段结果引用。 */
export interface BrowserRunStageResultRef {
    /** @pattern \S */
    readonly stageId: string;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly revision: number;
}

/** Run 中按稳定身份聚合的阶段执行与审查记录看板投影。 */
export interface BrowserRunStageGroup {
    /** @pattern \S */
    readonly stageId: string;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly revision: number;
    readonly target: string;
    readonly acceptanceCriteria: readonly string[];
    readonly status: BrowserRunStageStatus;
    readonly resultSummary?: string;
    readonly latestReviewRejection?: BrowserRunStageRejection;
    readonly previousStageResultRef?: BrowserRunStageResultRef;
    readonly revisions?: readonly BrowserRunStageRevision[];
    readonly steps: readonly BrowserSessionStep[];
}

/** Run 会话中单个 Run 的终态原因详情。 */
export interface BrowserSessionRunTerminalDetail {
    readonly code?: string;
    readonly message: string;
}

/** 会话中单个 Run 的历史投影。 */
export interface BrowserSessionRun {
    /** @pattern \S */
    readonly runId: string;
    readonly status: BrowserRunStatus;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly stepCount: number;
    readonly steps: readonly BrowserSessionStep[];
    readonly current: boolean;
    readonly stages?: readonly BrowserRunStageGroup[];
    readonly terminalDetail?: BrowserSessionRunTerminalDetail;
}

/**
 * 一份已提交 Spec Mode 草案的列表摘要。
 *
 * @remarks
 * 摘要只来自已提交的 Run 终态产物引用，不包含正文；正文经独立只读路由读取。
 *
 * @example
 * ```ts
 * const draft: BrowserRunSpecDraft = { runId: "run-1", runNumber: 1, feature: "native-spec-mode", bytes: 1200 };
 * ```
 */
export interface BrowserRunSpecDraft {
    /**
     * 产出该草案的 Run 稳定标识。
     *
     * @pattern \S
     */
    readonly runId: string;
    /**
     * 草案所属 Run 在 Goal 中的顺序（从 1 开始），不受历史窗口裁剪影响。
     *
     * @asType integer
     * @minimum 1
     * @maximum 9007199254740991
     */
    readonly runNumber: number;
    /**
     * 草案 frontmatter 声明的 feature 名称。
     *
     * @pattern \S
     */
    readonly feature: string;
    /**
     * 已落盘正文的 UTF-8 字节数。
     *
     * @asType integer
     * @minimum 0
     * @maximum 9007199254740991
     */
    readonly bytes: number;
}

/**
 * 一份已提交草案的只读正文。
 *
 * @example
 * ```ts
 * const draft: BrowserRunSpecContent = {
 *   goalId: "goal-1", runId: "run-1", feature: "native-spec-mode", content: "---\n", bytes: 4,
 * };
 * ```
 */
export interface BrowserRunSpecContent {
    /**
     * Goal 稳定标识。
     *
     * @pattern \S
     */
    readonly goalId: string;
    /**
     * Run 稳定标识。
     *
     * @pattern \S
     */
    readonly runId: string;
    /**
     * 草案 feature 名称。
     *
     * @pattern \S
     */
    readonly feature: string;
    /** 完整 `spec.md` 正文。 */
    readonly content: string;
    /**
     * 正文的 UTF-8 字节数。
     *
     * @asType integer
     * @minimum 0
     * @maximum 9007199254740991
     */
    readonly bytes: number;
}

/** 结构化问卷选项。 */
export interface BrowserAskUserOption {
    /** @pattern \S */
    readonly id: string;
    readonly label: string;
    readonly description?: string;
}

/** 结构化问卷问题。 */
export interface BrowserAskUserQuestion {
    /** @pattern \S */
    readonly id: string;
    readonly header: string;
    readonly question: string;
    readonly multiSelect: boolean;
    readonly options: readonly BrowserAskUserOption[];
}

/** 结构化问卷单个问题的用户回答。 */
export interface BrowserAskUserAnswer {
    /** @pattern \S */
    readonly questionId: string;
    readonly optionIds: readonly string[];
    readonly otherText?: string;
}

/** 目标拆解计划中的条目。 */
export interface BrowserGoalPlanItem {
    /** @pattern \S */
    readonly id: string;
    readonly content: string;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly position: number;
    readonly status: "pending" | "in_progress" | "completed" | "cancelled";
}

/** Goal 的多步任务执行计划视图。 */
export interface BrowserGoalPlan {
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly revision: number;
    readonly items: readonly BrowserGoalPlanItem[];
}

/** 父程序调用标识。 */
export interface BrowserParentProgram {
    /** @pattern \S */
    readonly actionId: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly callNumber: number;
}

/** 待用户审批的工具或沙箱 Action 视图。 */
export interface BrowserPendingAction {
    /** @pattern \S */
    readonly actionId: string;
    /** @pattern \S */
    readonly toolId: string;
    readonly status: "approved" | "awaiting_approval" | "outcome_unknown";
    readonly inputSummary?: string;
    readonly inputPreview: string;
    readonly inputPreviewTruncated: boolean;
    readonly targetPath?: string;
    readonly approvalKind?: "tool" | "sandbox";
    readonly sandboxReview?: BrowserSandboxReview;
    readonly parentProgram?: BrowserParentProgram;
}

/**
 * 工作区 Goal 列表的白名单摘要，不包含输入、审批正文或文件内容。
 *
 * @example
 * ```ts
 * const status = goal.waitingFor === "action_approval" ? "Awaiting approval" : goal.runStatus;
 * ```
 */
export interface BrowserGoalListItem {
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly runId: string;
    readonly title?: string;
    readonly intent: string;
    readonly workflowPhase: string;
    readonly runStatus: BrowserRunStatus;
    /** 已提交且仍需处理的等待原因；省略表示没有可声明的原因，不以等待状态推断授权。 */
    readonly waitingFor?: BrowserSessionState["waitingFor"];
    readonly execution?: BrowserGoalExecution;
    readonly updatedAt: string;
    /**
     * 近期 Goal 的最近已结算 Run 中，有实际文件操作记录的相对路径样例。
     * 不表示完整改动，也不保证文件仍在磁盘；没有可用摘要时省略。
     *
     * @maxItems 3
     */
    readonly recentArtifactPaths?: readonly string[];
    readonly archived: boolean;
}

/** 工作区 Goal 列表响应信封。 */
export interface BrowserGoalList {
    readonly goals: readonly BrowserGoalListItem[];
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly unreadableCount: number;
}

/** 已受理且尚未进入模型输入的 Steer 消息。 */
export interface BrowserPendingSteer {
    /** @pattern \S */
    readonly messageId: string;
    readonly content: string;
}

/** 已受理、尚未应用的普通消息。 */
export interface BrowserPendingMessage {
    /** @pattern \S */
    readonly inputId: string;
    readonly content: string;
}

/** 消息队列修订与暂停事实。 */
export interface BrowserQueueState {
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly revision: number;
    readonly paused: boolean;
    readonly pauseReason?: "run_failed" | "user_interrupt";
}

/** 已受理的用户终止及取消结算状态。 */
export interface BrowserInterruption {
    /** @pattern \S */
    readonly requestId: string;
    readonly status: "requested" | "finished";
    readonly outcomeUnknown?: boolean;
}

/** 完整 Goal 会话详情的传输对象。 */
export interface BrowserGoalSession {
    /** @pattern \S */
    readonly goalId: string;
    readonly title?: string;
    readonly intent: string;
    /** @pattern \S */
    readonly currentRunId: string;
    readonly runStatus: BrowserRunStatus;
    /** 当前 Goal 是否持有 workspace 的 supervisor 身份。 */
    readonly supervisor?: boolean;
    readonly execution?: BrowserGoalExecution;
    readonly messages: readonly BrowserSessionMessage[];
    readonly pendingSteers?: readonly BrowserPendingSteer[];
    readonly pendingMessages?: readonly BrowserPendingMessage[];
    readonly queue?: BrowserQueueState;
    readonly interruption?: BrowserInterruption;
    readonly runs: readonly BrowserSessionRun[];
    /** 当前与已归档 Run 已提交的 Spec Mode 草案摘要；按 Run 顺序排列。 */
    readonly specDrafts?: readonly BrowserRunSpecDraft[];
    readonly goalPlan?: BrowserGoalPlan;
    readonly interaction?: BrowserInteractionView;
    readonly pendingAction?: BrowserPendingAction;
    readonly historyTruncated: boolean;
}

/** 窄 Goal 状态中指向 Activity 窗口的历史标记。 */
export interface BrowserActivityHistoryMarker {
    readonly included: false;
    readonly source: "activity";
}

/**
 * Goal 普通消息续接的可用性投影。
 *
 * @remarks
 * 只有宿主确认手动创建、当前 Run 已结算终态且没有待恢复 Worker 记录的 Goal 才可续接。
 * 不可用时 `reason` 说明拒绝依据；浏览器不得自行推断来源或当前 Run 是否结算。
 *
 * @example
 * ```ts
 * if (goal.continuation?.available === true) showComposer();
 * ```
 */
export interface BrowserGoalContinuation {
    readonly available: boolean;
    readonly reason?: "not_web_created" | "run_not_terminal" | "run_settling" | "queue_pending";
}

/**
 * 当前 Goal 与 Run 的轻量状态；聊天与详情可共用同一次控制快照。
 *
 * @example
 * ```ts
 * const { currentRunId, currentRunStepCount, earlierRunCount } = snapshot.goal;
 * ```
 */
export interface BrowserGoalSessionState {
    /** @pattern \S */
    readonly goalId: string;
    readonly title?: string;
    readonly intent: string;
    /** @pattern \S */
    readonly currentRunId: string;
    readonly runStatus: BrowserRunStatus;
    /** 当前 Run 只允许读取和提出架构方案。 */
    readonly proposalOnly?: true;
    /** 冻结的 Goal 授权包含查询和提交提案两项能力。 */
    readonly architectureProposalAvailable?: true;
    /**
     * 当前 Goal 已提交的模型标识，随 Run 状态读取；用于在模型目录尚未就绪时显示绑定。
     * @pattern \S
     */
    readonly currentModelId?: string;
    /** 当前 Goal 是否持有 workspace 的 supervisor 身份。 */
    readonly supervisor?: boolean;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly currentRunStepCount: number;
    /**
     * 当前 Run 之前已归档的 Run 总数，不受历史窗口裁剪影响。
     *
     * @asType integer
     * @minimum 0
     * @maximum 9007199254740991
     */
    readonly earlierRunCount: number;
    readonly currentRunTerminalDetail?: BrowserSessionRunTerminalDetail;
    readonly execution?: BrowserGoalExecution;
    readonly continuation?: BrowserGoalContinuation;
    readonly pendingSteers?: readonly BrowserPendingSteer[];
    readonly pendingMessages?: readonly BrowserPendingMessage[];
    readonly queue?: BrowserQueueState;
    readonly interruption?: BrowserInterruption;
    readonly goalPlan?: BrowserGoalPlan;
    readonly interaction?: BrowserInteractionView;
    readonly pendingAction?: BrowserPendingAction;
    /** 当前与已归档 Run 已提交的 Spec Mode 草案摘要；按 Run 顺序排列。 */
    readonly specDrafts?: readonly BrowserRunSpecDraft[];
    readonly history: {
        readonly messages: BrowserActivityHistoryMarker;
        readonly steps: BrowserActivityHistoryMarker;
        readonly stages: BrowserActivityHistoryMarker;
    };
}

/** 会话消息的公开条目。 */
export interface BrowserSessionMessageEntry {
    /** @pattern \S */
    readonly messageId: string;
    readonly role: "user" | "assistant";
    /** @pattern \S */
    readonly runId: string;
    readonly position: BrowserMessagePosition;
    readonly purpose?: "process" | "answer" | "notice";
    readonly sourceKind: string;
    readonly sourceId: string;
    readonly content: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly contentLength: number;
    readonly truncated: boolean;
}

/** 有界消息列表的 wire 结果。 */
export type BrowserSessionMessageListResult =
    | {
        readonly ok: true;
        readonly messages: readonly BrowserSessionMessageEntry[];
        /** @pattern \S */
        readonly nextAfterMessageId?: string;
        /** @pattern \S */
        readonly throughMessageId?: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly total: number;
    }
    | {
        readonly ok: false;
        readonly error: "message_range_invalid" | "goal_not_found";
    };

/** 单条消息正文的 wire 结果。 */
export type BrowserSessionMessageResult =
    | {
        readonly ok: true;
        readonly message: BrowserSessionMessageEntry;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly nextOffset?: number;
    }
    | {
        readonly ok: false;
        readonly error: "message_not_found" | "goal_not_found";
    };

/** Activity 历史中允许投影的已提交事件类型。 */
export type BrowserActivityEventType =
    | "run_created"
    | "run_started"
    | "run_waiting"
    | "run_completed"
    | "run_failed"
    | "run_cancelled"
    | "run_stage_declared"
    | "run_stage_accepted"
    | "run_stage_rejected"
    | "decision_received"
    | "model_repair_feedback_recorded"
    | "model_request_retry_recorded"
    | "context_lookup_requested"
    | "context_lookup_completed"
    | "context_lookup_not_found"
    | "context_lookup_failed"
    | "action_staged"
    | "action_approved"
    | "action_revised"
    | "action_rejected"
    | "tool_started"
    | "tool_attempt_started"
    | "tool_attempt_failed"
    | "tool_finished"
    | "observation_recorded"
    | "ask_user_answered"
    | "ask_user_replied"
    | "ask_user_skipped"
    | "task_approved"
    | "task_feedback_received"
    | "session_input_applied"
    | "steer_input_applied";

/** Activity 历史中允许投影的已提交事件类型列表。 */
export const BROWSER_ACTIVITY_EVENT_TYPES: readonly BrowserActivityEventType[] = [
    "run_created",
    "run_started",
    "run_waiting",
    "run_completed",
    "run_failed",
    "run_cancelled",
    "run_stage_declared",
    "run_stage_accepted",
    "run_stage_rejected",
    "decision_received",
    "model_repair_feedback_recorded",
    "model_request_retry_recorded",
    "context_lookup_requested",
    "context_lookup_completed",
    "context_lookup_not_found",
    "context_lookup_failed",
    "action_staged",
    "action_approved",
    "action_revised",
    "action_rejected",
    "tool_started",
    "tool_attempt_started",
    "tool_attempt_failed",
    "tool_finished",
    "observation_recorded",
    "ask_user_answered",
    "ask_user_replied",
    "ask_user_skipped",
    "task_approved",
    "task_feedback_received",
    "session_input_applied",
    "steer_input_applied",
];

/** Activity 项在固定历史窗口内的稳定排序键。 */
export interface BrowserActivityPosition {
    /** @pattern \S */
    readonly runId: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly runOrder: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly sequence: number;
    readonly itemKind: "fact" | "message";
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly order: number;
}

/** Activity 事实项携带的已提交工具生命周期记录。 */
export interface BrowserActivityToolLifecycleEntry {
    readonly kind: "approval" | "execution" | "retry" | "result";
    /** @pattern \S */
    readonly title: string;
    readonly detail?: string;
}

/** Activity 事实项携带的已提交工具状态白名单投影。 */
export interface BrowserActivityToolState {
    /** @pattern \S */
    readonly toolId: string;
    readonly status: "recorded" | "pending-result" | "completed" | "failed" | "rejected";
    readonly actionStatus?: "awaiting_approval" | "approved" | "rejected";
    readonly inputSummary?: string;
    readonly summary?: string;
    readonly attempts?: readonly string[];
    readonly lifecycle?: readonly BrowserActivityToolLifecycleEntry[];
    /** @pattern \S */
    readonly revisionRef?: string;
    /** @pattern \S */
    readonly recoveryRef?: string;
    /** @pattern \S */
    readonly parentActionId?: string;
    readonly activityBoundaryBefore?: true;
}

/**
 * Activity 窗口中的正式消息摘要。
 *
 * @remarks
 * 只有在已提交阶段内产生的助手过程消息携带阶段身份。
 */
export interface BrowserActivityMessageItem {
    readonly type: "message";
    /** @pattern \S */
    readonly itemId: string;
    /** @pattern \S */
    readonly messageId: string;
    readonly role: "user" | "assistant";
    readonly purpose?: "process" | "answer" | "notice";
    /**
     * 消息提交位置所属的 Runtime 阶段，用于与同阶段活动一同展开。
     * @pattern \S
     */
    readonly stageId?: string;
    /**
     * 模型正文或阶段正文的 Runtime 来源键，用于接管同来源的临时正文。
     * @pattern \S
     */
    readonly sourceKey?: string;
    /** 问卷在会话中的交互标识，用于避免重复显示当前等待的题目。 @pattern \S */
    readonly questionnaireId?: string;
    /** @pattern \S */
    readonly runId: string;
    readonly position: BrowserActivityPosition;
    readonly content: string;
    /** 本次回答之前已提交的提案事实位置。
     * @maxItems 4 */
    readonly architectureProposals?: readonly {
        /** @minLength 1
         * @maxLength 80 */
        readonly title: string;
        /** @asType integer
         * @minimum 1
         * @maximum 9007199254740991 */
        readonly sequence: number;
    }[];
    /** 当前 Run 已提交的架构引用，供正式回答点击回图；不含证据正文。
     * @maxItems 4 */
    readonly architectureReferences?: readonly {
        /** @minLength 1
         * @maxLength 4096 */
        readonly label: string;
        /** @minLength 1
         * @maxLength 2048 */
        readonly reference: string;
    }[];
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly contentLength: number;
    readonly truncated: boolean;
}

/** Activity 窗口中的安全轨迹事实摘要。 */
export interface BrowserActivityFactItem {
    readonly type: "fact";
    /** @pattern \S */
    readonly itemId: string;
    /** @pattern \S */
    readonly eventId: string;
    /** @pattern \S */
    readonly runId: string;
    readonly position: BrowserActivityPosition;
    readonly eventType: BrowserActivityEventType;
    readonly title: string;
    readonly detail?: string;
    /** @pattern \S */
    readonly lookupId?: string;
    readonly lookupRequest?: string;
    readonly lookupErrorCode?:
        | "INVALID_CONTEXT_LOOKUP"
        | "CONTEXT_LOOKUP_CHAIN_LIMIT"
        | "CONTEXT_LOOKUP_UNAVAILABLE"
        | "CONTEXT_LOOKUP_FAILED"
        | "INVALID_CONTEXT_LOOKUP_RESULT";
    /** @pattern \S */
    readonly executionUnitId?: string;
    /** @pattern \S */
    readonly actionId?: string;
    /** @pattern \S */
    readonly stageId?: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly stageRevision?: number;
    /** @pattern \S */
    readonly stageTarget?: string;
    readonly tool?: BrowserActivityToolState;
}

/** Activity 窗口中的显式 Think 摘要。 */
export interface BrowserActivityThinkItem {
    readonly type: "think";
    /** @pattern \S */
    readonly itemId: string;
    /** @pattern \S */
    readonly runId: string;
    readonly position: BrowserActivityPosition;
    /** @pattern \S */
    readonly executionUnitId?: string;
    /**
     * 已提交 Think 请求所属的 Runtime 阶段；Run 级请求省略。
     * @pattern \S
     */
    readonly stageId?: string;
    readonly think: BrowserSessionStepThink;
}

/** 正式消息、安全轨迹事实与显式 Think 组成的原子 Activity 项。 */
export type BrowserActivityItem =
    | BrowserActivityMessageItem
    | BrowserActivityFactItem
    | BrowserActivityThinkItem;

/** Activity 的 Run 终态摘要。 */
export interface BrowserActivityRunTerminalDetail {
    readonly code?: string;
    readonly message: string;
}

/**
 * 一次读取涉及的 Run 上下文。产物路径和排队来源均来自窗口提交水位内的事实。
 * @example
 * ```ts
 * const run: BrowserActivityRunContext = { runId: "run-2", status: "completed", current: true,
 *   runOrder: 1, committedThroughSequence: 8, queuedStart: true, artifactPaths: ["report.md"] };
 * ```
 */
export interface BrowserActivityRunContext {
    /** @pattern \S */
    readonly runId: string;
    readonly status: BrowserRunStatus;
    readonly current: boolean;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly runOrder: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly committedThroughSequence: number;
    readonly terminalDetail?: BrowserActivityRunTerminalDetail;
    /** 该 Run 的首条用户消息是已消费的排队消息。 */
    readonly queuedStart?: true;
    /** 已结算 Run 由文件工具成功写入且未删除的执行目录相对路径。文件动作仍需复核当前文件。 */
    readonly artifactPaths?: readonly string[];
    /** 与审阅清单同一终态水位的净变更。只计有连续版本记录的路径（含删除）；不完整时不报零。 */
    readonly netChanges?:
        | {
            readonly status: "complete";
            /** @asType integer
             * @minimum 0
             * @maximum 128 */
            readonly fileCount: number;
        }
        | {
            readonly status: "partial";
            /** @asType integer
             * @minimum 1
             * @maximum 128 */
            readonly fileCount?: number;
        }
        | { readonly status: "unavailable" };
}

/** 固定 Activity 窗口中单个 Run 的消息和轨迹上界。 */
export interface BrowserActivityRunWindow {
    /** @pattern \S */
    readonly runId: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly messageCount: number;
    /** @pattern \S */
    readonly throughMessageId?: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly committedThroughSequence: number;
}

/** Activity 页中跨页阶段的安全上下文。 */
export interface BrowserActivityStageContext {
    /** @pattern \S */
    readonly runId: string;
    /** @pattern \S */
    readonly stageId: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly revision: number;
    readonly status: "executing" | "accepted" | "rejected";
    readonly target?: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly firstSequence: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly lastSequence?: number;
    /** 最后一个阶段项为过程消息时的精确位置，用于区分共用轨迹序号的事实和正文。 */
    readonly lastMessagePosition?: BrowserActivityPosition;
    readonly completeWithinPage: boolean;
}

/** Activity 页中跨页 Action 活动组的完整性提示。 */
export interface BrowserActivityActionContext {
    /** @pattern \S */
    readonly runId: string;
    /** @pattern \S */
    readonly actionId: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly firstSequence: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly lastSequence: number;
    readonly completeWithinPage: boolean;
}

/** 当前页之外、仍可按 Activity cursor 读取的连续项区间。 */
export interface BrowserActivityGap {
    readonly direction: "older" | "newer";
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly itemCount: number;
    readonly first: BrowserActivityPosition;
    readonly last: BrowserActivityPosition;
}

/** Activity 页的可用范围标记。 */
export interface BrowserActivityRange {
    readonly first?: BrowserActivityPosition;
    readonly last?: BrowserActivityPosition;
    readonly olderAvailable: boolean;
    readonly newerAvailable: boolean;
}

/** 固定水位的一页 Activity 查询结果。 */
export interface BrowserActivityPage {
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly runFilter?: string;
    /** @asType integer
     * @minimum 1
     * @maximum 100 */
    readonly limit: number;
    readonly items: readonly BrowserActivityItem[];
    readonly runs: readonly BrowserActivityRunContext[];
    readonly window: readonly BrowserActivityRunWindow[];
    /** @maxItems 2 */
    readonly gaps: readonly BrowserActivityGap[];
    readonly range: BrowserActivityRange;
    readonly stages: readonly BrowserActivityStageContext[];
    readonly actionGroups: readonly BrowserActivityActionContext[];
    /** @pattern ^[A-Za-z0-9_-]+$ */
    readonly beforeCursor?: string;
    /** @pattern ^[A-Za-z0-9_-]+$ */
    readonly afterCursor?: string;
}

/** Activity 读取路由的已验证参数。 */
export interface BrowserActivityQuery {
    /** @pattern \S */
    readonly runId?: string;
    /** @pattern ^[A-Za-z0-9_-]+$ */
    readonly before?: string;
    /** @pattern ^[A-Za-z0-9_-]+$ */
    readonly after?: string;
    /** @asType integer
     * @minimum 1
     * @maximum 100 */
    readonly limit?: number;
}

/** Activity 查询的稳定读取结果。 */
export type BrowserActivityReadResult =
    | { readonly ok: true; readonly page: BrowserActivityPage }
    | {
        readonly ok: false;
        readonly error: "goal_not_found" | "run_not_found" | "activity_cursor_invalid";
    };

/** 附件受理错误，不携带宿主路径或文件正文。 */
export type BrowserTextAttachmentError =
    | "ATTACHMENT_INVALID"
    | "ATTACHMENT_TOO_LARGE"
    | "ATTACHMENT_STALE"
    | "ATTACHMENT_UNAVAILABLE";

/**
 * 由用户显式附加的文本。引用必须与仍有效的 Goal 文件授权及版本一致；
 * 选区和外部文件是提交时的文本快照。每条消息最多四项、合计 32 KiB UTF-8。
 * @example
 * const attachment: BrowserTextAttachment = { kind: "upload", name: "build.log", text: "Finished" };
 */
export type BrowserTextAttachment =
    | {
        readonly kind: "architecture-implementation";
        /** 提案所属历史 Run。
         * @pattern ^[A-Za-z0-9_-]{1,256}$ */
        readonly runId: string;
        /** 已提交的提案 Observation 的序号。
         * @asType integer
         * @minimum 1
         * @maximum 9007199254740991 */
        readonly sequence: number;
    }
    | {
        readonly kind: "architecture";
        /** 不透明的图引用；由当前 Goal 重新扫描并解析。
         * @minLength 1
         * @maxLength 2048 */
        readonly reference: string;
        /** 将本次明确发送的消息置为仅可提出架构方案，不授权修改源码。 */
        readonly propose?: true;
    }
    | {
        readonly kind: "upload";
        /** @maxLength 255
         * @pattern \S */
        readonly name: string;
        /** @maxLength 32768 */
        readonly text: string;
    }
    | {
        readonly kind: "selection";
        /** @maxLength 255
         * @pattern \S */
        readonly name: string;
        /** @maxLength 1024
         * @pattern \S */
        readonly path: string;
        /** @minimum 1
         * @maximum 10000000 */
        readonly startLine: number;
        /** @minimum 1
         * @maximum 10000000 */
        readonly endLine: number;
        /** @maxLength 32768 */
        readonly text: string;
    }
    | {
        readonly kind: "workspace-file";
        /** @maxLength 1024
         * @pattern \S */
        readonly path: string;
        /** @pattern ^[0-9a-f]{64}$ */
        readonly digest: string;
    };

/** 输入受理与查询的稳定 wire 拒绝代码。 */
export type BrowserSessionInputErrorCode = BrowserTextAttachmentError
    | "SKILL_UNAVAILABLE"
    | "INVALID_INPUT"
    | "SPEC_UNAVAILABLE"
    | "SPEC_CHECKER_UNAVAILABLE"
    | "model_selection_required"
    | "reasoning_effort_unsupported"
    | "INPUT_CONFLICT"
    | "INPUT_NOT_FOUND"
    | "GOAL_NOT_FOUND"
    | "BUSY"
    | "STEER_CONFLICT"
    | "INTERRUPT_CONFLICT"
    | "STALE_REVISION"
    | "INTERACTION_MISMATCH"
    | "INTERACTION_REQUIRED"
    | "QUEUE_PAUSED"
    | "RUN_NOT_RESUMABLE"
    | "QUEUE_FULL"
    | "QUEUE_TEXT_TOO_LARGE"
    | "TEXT_TOO_LARGE"
    | "QUEUE_NOT_PAUSED"
    | "QUEUE_REVISION_MISMATCH"
    | "QUEUED_MESSAGE_NOT_FOUND"
    | "RUN_NOT_FOUND"
    | "RUN_NOT_RUNNING"
    | "CONTINUATION_UNAVAILABLE"
    | "RUN_CONTROL_UNAVAILABLE"
    | "CONTEXT_COMPACTION_UNAVAILABLE"
    | "input_admission_failed"
    | "session_unavailable";

/** 统一会话输入的严格 wire 交互回答。 */
export type BrowserSessionInteractionResponse =
    | {
        readonly kind: "answer_ask_user";
        /**
         * 最多四条，只包含已作答的题目。全空提交使用空数组，由 Runtime 按未回答结算。
         *
         * @maxItems 4
         */
        readonly answers: readonly {
            /** @pattern \S */
            readonly questionId: string;
            /** @maxItems 3 */
            readonly optionIds: readonly string[];
            /** @pattern \S */
            readonly otherText?: string;
        }[];
    }
    | {
        readonly kind: "reply_to_question";
        /** @pattern \S */
        readonly content: string;
    }
    | { readonly kind: "skip_question" }
    | {
        readonly kind: "approve_action";
        /** @pattern \S */
        readonly actionId: string;
        readonly scope?: BrowserGrantScope;
    }
    | {
        readonly kind: "approve_action_revision";
        /** @pattern \S */
        readonly actionId: string;
        readonly input: unknown;
        /** @pattern \S */
        readonly reviewRef: string;
        readonly scope?: BrowserGrantScope;
    }
    | {
        readonly kind: "retry_unknown_action";
        /** @pattern \S */
        readonly actionId: string;
        /** @pattern \S */
        readonly recoveryRef: string;
    }
    | {
        readonly kind: "decline_unknown_action_retry";
        /** @pattern \S */
        readonly actionId: string;
        /** @pattern \S */
        readonly recoveryRef: string;
        /** @pattern \S */
        readonly reason: string;
    }
    | {
        readonly kind: "reject_action";
        /** @pattern \S */
        readonly actionId: string;
        /** @pattern \S */
        readonly reason: string;
    };

/** 排队消息转为 Steer 时的队列绑定。 */
export interface BrowserQueueBinding {
    /** @pattern \S */
    readonly messageId: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly queueRevision: number;
}

/** 单次 Run 的显式模型推理档位，省略时由连接采用供应商默认值。 */
export type BrowserReasoningEffort = "none" | "low" | "medium" | "high" | "xhigh" | "max";

/**
 * 全局库或当前执行根里的版本化 Skill 引用，只传稳定标识，不暴露本地路径。
 * @example
 * ```ts
 * const selection: BrowserSkillSelection = { id: "global:review", version: "a".repeat(64) };
 * ```
 */
export interface BrowserSkillSelection {
    /** @pattern ^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$ */
    readonly id: string;
    /** @pattern ^[0-9a-f]{64}$ */
    readonly version: string;
}

/**
 * 当前作用域的候选目录和 Goal 已提交的绑定。候选不含正文，active 不表示新一次调用。
 * @example
 * ```ts
 * const available: BrowserSkillCatalog = { skills: [], active: null };
 * ```
 */
export interface BrowserSkillCatalog {
    readonly skills: readonly {
        readonly id: string;
        readonly name: string;
        readonly description: string;
        readonly scope: "global" | "project";
        readonly version: string;
    }[];
    readonly active: {
        readonly id: string;
        readonly version: string;
        readonly source: "user" | "agent";
    } | null;
}

/** `POST /api/goals/:goalId/inputs` 的严格 wire 命令。 */
export type BrowserSessionInputCommand =
    | {
        readonly kind: "message";
        readonly skillSelection?: BrowserSkillSelection | null;
        readonly reasoningEffort?: BrowserReasoningEffort;
        /** Desktop 将正文受理为后继 Run 的待处理消息；省略时沿用终态续接。 */
        readonly delivery?: "queue";
        /** @pattern \S */
        readonly inputId: string;
        /** @pattern \S */
        readonly content: string;
        /** 已显式附加的文本；只允许普通续聊，不可与排队输入组合。
         * @maxItems 4 */
        readonly textAttachments?: readonly BrowserTextAttachment[];
        /** @pattern \S */
        readonly runId: string;
    }
    | {
        readonly kind: "spec";
        /** @pattern \S */
        readonly inputId: string;
        /** @pattern \S */
        readonly content: string;
    }
    | {
        readonly kind: "steer";
        /** @pattern \S */
        readonly inputId: string;
        /** @pattern \S */
        readonly runId: string;
        /** @pattern \S */
        readonly content: string;
        readonly queueBinding?: BrowserQueueBinding;
    }
    | {
        readonly kind: "interrupt";
        /** @pattern \S */
        readonly inputId: string;
        /** @pattern \S */
        readonly runId: string;
    }
    | {
        readonly kind: "respond";
        /** @pattern \S */
        readonly inputId: string;
        /** @pattern \S */
        readonly runId: string;
        /** @pattern \S */
        readonly requestId: string;
        readonly response: BrowserSessionInteractionResponse;
    }
    | {
        readonly kind: "resume";
        /** @pattern \S */
        readonly inputId: string;
        /** @pattern \S */
        readonly runId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly commitRevision: number;
        /** @pattern \S */
        readonly content?: string;
        /** 已确认 Worker 退出后恢复运行中检查点时，承认原动作的外部副作用可能未知。 */
        readonly acknowledgeUnknownEffects?: boolean;
    }
    | {
        /** 手动重试失败 Run 中未完成的模型阶段。 */
        readonly kind: "retry";
        /** @pattern \S */
        readonly inputId: string;
        /** @pattern \S */
        readonly runId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly commitRevision: number;
    }
    | {
        readonly kind: "queue_control";
        /** @pattern \S */
        readonly inputId: string;
        readonly action: "continue" | "clear" | "remove";
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly queueRevision: number;
        /** @pattern \S */
        readonly messageId?: string;
    }
    | {
        readonly kind: "compact";
        /** @pattern \S */
        readonly inputId: string;
        /** @pattern \S */
        readonly runId: string;
    };

/** 一条输入受理／拒绝的公开结果。 */
export interface BrowserSessionInputOutcome {
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly inputId: string;
    readonly kind: BrowserSessionInputKind;
    readonly ok: boolean;
    readonly existing?: boolean;
    readonly receipt?: BrowserSessionInputReceipt;
    readonly code?: BrowserSessionInputErrorCode;
}

/** 一次 inputs 受理的 wire 结果。 */
export type BrowserSessionInputResult =
    | {
        readonly ok: true;
        readonly existing: boolean;
        readonly receipt: BrowserSessionInputReceipt;
    }
    | {
        readonly ok: false;
        readonly error: BrowserSessionInputErrorCode;
    };

/** 按身份查询持久化收据的结果。 */
export type BrowserSessionInputQueryResult =
    | { readonly ok: true; readonly found: false }
    | {
        readonly ok: true;
        readonly found: true;
        readonly receipt: BrowserSessionInputReceipt;
    }
    | {
        readonly ok: false;
        readonly error: "GOAL_NOT_FOUND" | "input_read_failed";
    };

/** 当前等待交互的规范引用。 */
export interface BrowserSessionStateInteraction {
    /** @pattern \S */
    readonly interactionId: string;
    readonly kind: BrowserInteractionKind;
    /** @pattern \S */
    readonly runId: string;
    /** @pattern \S */
    readonly requestId?: string;
    /** @pattern \S */
    readonly actionId?: string;
}

/** 会话状态中有界消息范围的一条摘要。 */
export interface BrowserSessionStateMessage {
    /** @pattern \S */
    readonly messageId: string;
    readonly role: "user" | "assistant";
    /** @pattern \S */
    readonly runId: string;
    readonly position: BrowserMessagePosition;
    readonly purpose?: "process" | "answer" | "notice";
    /** @pattern \S */
    readonly sourceKind: string;
    /** @pattern \S */
    readonly sourceId: string;
}

/** 当前 Run 的用户中断状态。 */
export interface BrowserSessionStateInterruption {
    /** @pattern \S */
    readonly requestId: string;
    readonly status: "requested" | "finished";
    readonly outcomeUnknown: boolean;
}

/** 安全会话状态投影。 */
export interface BrowserSessionState {
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly runId: string;
    readonly runStatus: BrowserRunStatus;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly commitRevision: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly queueRevision: number;
    readonly queuePaused: boolean;
    readonly queuePauseReason?: "run_failed" | "user_interrupt";
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly pendingMessageCount: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly pendingSteerCount: number;
    readonly waitingFor?: "ask_user" | "action_approval" | "action_recovery" | "blocked";
    readonly interaction?: BrowserSessionStateInteraction;
    readonly messages: {
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly count: number;
        /** @pattern \S */
        readonly throughMessageId?: string;
        readonly recent: readonly BrowserSessionStateMessage[];
    };
    readonly needsRecovery: boolean;
    /** 首次启动已确认失败并且从未交给 Worker，可显式重试或放弃。 */
    readonly startBlocked?: boolean;
    readonly interruption?: BrowserSessionStateInterruption;
    readonly executionOwner: boolean;
}

/**
 * 创建 Session 并为首个 Run 绑定模型。
 *
 * @remarks
 * 显式选型可通过 `name` 区分同名模型所在的连接，选型只作用于本次创建。
 *
 * @example
 * ```ts
 * const command: BrowserCreateSessionCommand = {
 *   goalId: "goal-1", inputId: "input-1", intent: "Review the changes",
 *   name: "primary", modelId: "gpt-4.1",
 * };
 * ```
 */
export interface BrowserCreateSessionCommand {
    /** 发送时随首条消息提交的外部文件快照；新建 Goal 尚无文件引用作用域。
     * @maxItems 4 */
    readonly textAttachments?: readonly BrowserTextAttachment[];
    readonly skillSelection?: BrowserSkillSelection | null;
    /** 首个 Run 的推理档位，须由所选模型声明支持。 */
    readonly reasoningEffort?: BrowserReasoningEffort;
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly inputId: string;
    /** @pattern \S */
    readonly intent: string;
    /** 首个 Run 的模型 ID；省略时使用当前创建默认值。
     * @pattern \S */
    readonly modelId?: string;
    /** 已保存的连接名；提供时须同时指定 `modelId`。
     * @pattern \S
     * @maxLength 128 */
    readonly name?: string;
}

/**
 * 创建 Session 的 wire 结果。
 *
 * @remarks
 * `execution_unavailable` 表示本机执行通道不可用且可重试，`create_failed` 只用于未分类
 * 的内部创建失败；两者不互换，其余错误码保持既有含义。
 */
export type BrowserCreateSessionResult =
    | {
        readonly ok: true;
        readonly existing: boolean;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        readonly receipt: BrowserSessionInputReceipt;
    }
    | {
        readonly ok: false;
        readonly error:
            | "goal_id_conflict"
            | "input_conflict"
            | "goal_busy"
            | "model_not_selectable"
            | "reasoning_effort_unsupported"
            | "model_catalog_unavailable"
            | "profile_not_found"
            | "invalid_goal_input"
            | BrowserTextAttachmentError
            | "goal_unreadable"
            | "service_shutting_down"
            | "execution_unavailable"
            | "skill_unavailable"
            | "create_failed";
    };

/** 完整会话响应信封。 */
export interface BrowserGoalSessionEnvelope {
    readonly goal: BrowserGoalSession;
    readonly session?: BrowserSessionState;
}

/** 窄状态响应信封。 */
export interface BrowserGoalSessionStateEnvelope {
    readonly goal: BrowserGoalSessionState;
    readonly session?: BrowserSessionState;
}

/** Action 审阅可申请的授权期限。 */
export type BrowserActionReviewScope = "action" | "goal" | "workspace";

/** 只读审批预检的 wire 请求。 */
export interface BrowserActionReviewCommand {
    /** @pattern \S */
    readonly runId: string;
    /** @pattern \S */
    readonly actionId: string;
    readonly input?: unknown;
    readonly scope?: BrowserActionReviewScope;
}

/** 重新计算出的实际能力范围。 */
export interface BrowserActionCapability {
    readonly network: "none" | "all_outbound";
    readonly extraFiles: readonly BrowserPermissionExtraFile[];
    readonly targetPaths: readonly string[];
}

/** 只读审批预检返回的可审阅内容。 */
export interface BrowserActionReview {
    /** @pattern \S */
    readonly actionId: string;
    /** @pattern \S */
    readonly toolId: string;
    readonly originalInput: unknown;
    readonly finalInput: unknown;
    readonly changed: boolean;
    readonly scope: BrowserActionReviewScope;
    readonly availableScopes: readonly BrowserActionReviewScope[];
    readonly capability: BrowserActionCapability;
    readonly requiresSandboxApproval: boolean;
    /** @pattern \S */
    readonly reviewRef: string;
}

/** 可定位的字段级问题。 */
export interface BrowserActionReviewIssue {
    readonly path: readonly (string | number)[];
    readonly message: string;
}

/** 只读审批预检的 wire 结果。 */
export type BrowserActionReviewResult =
    | {
        readonly ok: true;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        readonly review: BrowserActionReview;
    }
    | {
        readonly ok: false;
        readonly error:
            | "goal_not_found"
            | "stale_run"
            | "action_not_waiting"
            | "action_id_mismatch"
            | "tool_not_found"
            | "invalid_tool_input"
            | "scope_unavailable"
            | "sandbox_scope_unavailable"
            | "review_unavailable";
        readonly issues?: readonly BrowserActionReviewIssue[];
    };

/** 当前交互的完整审阅内容。 */
export type BrowserInteractionDetail =
    | {
        readonly kind: "question";
        readonly questions: readonly BrowserAskUserQuestion[];
    }
    | {
        readonly kind: "action_approval";
        /** @pattern \S */
        readonly actionId: string;
        /** @pattern \S */
        readonly toolId: string;
        readonly approvalKind?: "tool" | "sandbox";
        readonly input: unknown;
        /** @pattern \S */
        readonly recoveryRef?: string;
        readonly parentProgram?: BrowserParentProgram;
    }
    | {
        readonly kind: "action_recovery";
        /** @pattern \S */
        readonly actionId: string;
        /** @pattern \S */
        readonly toolId: string;
        readonly approvalKind?: "tool" | "sandbox";
        readonly input: unknown;
        /** @pattern \S */
        readonly recoveryRef?: string;
        readonly parentProgram?: BrowserParentProgram;
    };

/** 当前交互完整详情读取的结果。 */
export type BrowserInteractionDetailResult =
    | {
        readonly ok: true;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        /** @pattern \S */
        readonly interactionId: string;
        readonly detail: BrowserInteractionDetail;
    }
    | {
        readonly ok: false;
        readonly error:
            | "goal_not_found"
            | "stale_run"
            | "interaction_not_waiting"
            | "interaction_mismatch"
            | "interaction_details_unavailable";
    };

/** 设置文件的版本令牌。 */
export interface BrowserSettingsVersion {
    readonly mtimeMs: number;
    /** @pattern ^[0-9a-f]{64}$ */
    readonly sha256: string;
}

/** 设置文件中的一条结构诊断。 */
export interface BrowserSettingsDiagnostic {
    /** @pattern \S */
    readonly path: string;
    /** @pattern \S */
    readonly message: string;
}

/** 设置文件中声明的模型事实。 */
export interface BrowserSettingsModel {
    /** @pattern \S */
    readonly id: string;
    /** @pattern \S */
    readonly displayName: string;
    /**
     * @maximum 9007199254740991
     * @minimum 1
     */
    readonly contextWindowTokens: number;
    /**
     * @maximum 9007199254740991
     * @minimum 1
     */
    readonly maxOutputTokens?: number;
    readonly reasoning?: boolean;
    /** 文件里声明的推理档位；设置编辑器保持未经编辑的模型事实。 */
    readonly reasoningEfforts?: readonly BrowserReasoningEffort[];
    readonly vision?: boolean;
    readonly tools?: boolean;
    readonly supportsRequiredToolChoice?: boolean;
    readonly nativeStructuredOutput?: boolean;
}

/** 设置文件中声明的连接实例；凭据只以掩码呈现。 */
export interface BrowserSettingsConnection {
    /** @pattern \S */
    readonly family: string;
    /** @pattern \S */
    readonly name: string;
    /** @pattern \S */
    readonly baseURL?: string;
    readonly hasApiKey: boolean;
    readonly apiKeyMask: string;
    readonly models: readonly BrowserSettingsModel[];
}

/** 一次模型选择的坐标。 */
export interface BrowserSettingsSelection {
    /** @pattern \S */
    readonly family: string;
    /** @pattern \S */
    readonly name: string;
    /** @pattern \S */
    readonly model: string;
}

/** 设置文件的脱敏投影。 */
export interface BrowserSettings {
    readonly version: BrowserSettingsVersion;
    readonly providers: readonly BrowserSettingsConnection[];
    readonly selection?: BrowserSettingsSelection;
    readonly gepa?: { readonly reflection?: BrowserSettingsSelection };
    readonly context?: {
        readonly epochLimitTokens?: number;
        readonly compactThresholdPercent?: number;
    };
    /** @pattern \S */
    readonly executionMode?: string;
    /** @pattern \S */
    readonly workspaceRoot?: string;
    readonly diagnostics: readonly BrowserSettingsDiagnostic[];
}

/** 设置读写的稳定失败分类。 */
export type BrowserSettingsError =
    | "settings_conflict"
    | "settings_invalid"
    | "settings_path_not_writable"
    | "settings_unavailable";

/** 一次按字段路径的修改；`value` 省略表示删除该字段。 */
export interface BrowserSettingsEdit {
    readonly path: readonly (string | number)[];
    readonly value?: BrowserJsonValue;
}

/** 提交修改的输入。 */
export interface BrowserSettingsWriteInput {
    readonly expected: BrowserSettingsVersion;
    readonly edits: readonly BrowserSettingsEdit[];
}

/** 读取结果。 */
export type BrowserSettingsReadResult =
    | { readonly ok: true; readonly settings: BrowserSettings }
    | { readonly ok: false; readonly error: BrowserSettingsError };

/** 写入结果。 */
export type BrowserSettingsWriteResult =
    | { readonly ok: true; readonly version: BrowserSettingsVersion }
    | {
        readonly ok: false;
        readonly error: BrowserSettingsError;
        readonly diagnostics?: readonly BrowserSettingsDiagnostic[];
    };

/** 连接动作端点的稳定失败分类。 */
export type BrowserProviderConnectionTestError =
    | "provider_connection_not_found"
    | "provider_connection_invalid"
    | "model_catalog_authentication"
    | "model_catalog_permission"
    | "model_catalog_protocol"
    | "model_catalog_unavailable";

/** 连接测试结果。 */
export type BrowserProviderConnectionTestResult =
    | {
        readonly ok: true;
        /** @asType integer
         * @minimum 1
         * @maximum 9007199254740991 */
        readonly modelCount: number;
    }
    | { readonly ok: false; readonly error: BrowserProviderConnectionTestError };

/** 未保存表单的在线模型查询。 */
export interface BrowserProviderModelQuery {
    /** @pattern \S */
    readonly family: string;
    /** 已保存连接名；省略时只使用请求携带的凭据。
     * @pattern \S */
    readonly name?: string;
    /** @pattern \S */
    readonly apiKey?: string;
    /** @pattern \S */
    readonly baseURL?: string;
}

/** Provider 在线目录返回的单个模型事实。 */
export interface BrowserProviderModel {
    /** @pattern \S */
    readonly id: string;
    /** 面向用户的模型名称；Provider 未给出时由服务端回退到 id。 */
    readonly name: string;
    /** 上下文窗口 Token 容量；Provider 未声明时省略。 */
    readonly contextWindowTokens?: number;
    /** 单次补全最大输出 Token；Provider 未声明时省略。 */
    readonly maxOutputTokens?: number;
    /** 是否支持文本生成或聊天补全；未知时省略。 */
    readonly isTextGeneration?: boolean;
    /** 是否支持工具调用；未知时省略。 */
    readonly supportsTools?: boolean;
}

/** Provider 在线目录的成功响应。 */
export interface BrowserProviderModels {
    readonly ok: true;
    readonly models: readonly BrowserProviderModel[];
}

/** 受理的异步命令公共基础载荷。 */
export interface AcceptedCommand {
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly runId: string;
    readonly existing: boolean;
}

/** 提升当前 Goal 为 supervisor 的命令。 */
export interface BrowserGoalSupervisorCommand {
    /** @pattern \S */
    readonly runId: string;
}

/** 提升当前 Goal 为 supervisor 的结果。 */
export type BrowserGoalSupervisorResult =
    | {
        readonly ok: true;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        readonly existing: boolean;
    }
    | {
        readonly ok: false;
        readonly error:
            | "goal_not_found"
            | "stale_run"
            | "goal_busy"
            | "supervisor_busy"
            | "supervisor_exists"
            | "supervisor_profile_unavailable"
            | "supervisor_failed"
            | "service_shutting_down";
    };

/**
 * 选定 Goal 执行模型的命令。
 *
 * @remarks
 * Desktop 的 `blocked` 与 `ask_user` 等待点选择必须提交读取到的会话修订；终态 Run 的下一轮预选可省略修订。
 * `persistAsDefault` 仅请求宿主同时保存工作区默认模型；Desktop 等待点换模忽略该请求。
 *
 * @example
 * ```ts
 * const command: BrowserModelSelectionCommand = {
 *   runId: "run-1",
 *   commitRevision: 4,
 *   modelId: "gpt-4.1",
 * };
 * ```
 */
export interface BrowserModelSelectionCommand {
    /** @pattern \S */
    readonly runId: string;
    /** 等待点换模时必须与读取到的会话修订一致；终态 Run 预选可省略。 */
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly commitRevision?: number;
    /** @pattern \S */
    readonly modelId: string;
    /** 连接实例名，即 `providers.<family>.<name>` 中的 `name`。
     * @pattern \S */
    readonly name?: string;
    /** 是否同时保存当前工作区默认模型；Desktop 等待点选模不会写入此默认值。 */
    readonly persistAsDefault?: boolean;
}

/** 已提交的模型选择子结果。 */
export interface BrowserModelSelectionCommit {
    /** @pattern \S */
    readonly modelId: string;
    /** @pattern \S */
    readonly name?: string;
}

/** 可选的默认偏好子结果；未请求时省略。 */
export type BrowserModelPreferenceOutcome =
    | { readonly ok: true }
    | { readonly ok: false; readonly error: "model_preference_save_failed" };

/** 模型选择结果。 */
export type BrowserModelSelectionResult =
    | {
        readonly ok: true;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        readonly selection: BrowserModelSelectionCommit;
        /** 只在请求保存默认偏好时报告；模型切换已成功时仍可单独失败。 */
        readonly defaultPreference?: BrowserModelPreferenceOutcome;
    }
    | {
        readonly ok: false;
        readonly error:
            | "goal_not_found"
            | "stale_run"
            | "stale_revision"
            | "goal_busy"
            | "model_switch_not_allowed"
            | "model_not_selectable"
            | "model_catalog_unavailable"
            | "model_selection_failed"
            | "service_shutting_down";
    };

/** 设置工作区默认模型偏好命令。 */
export interface BrowserModelPreferenceCommand {
    /** @pattern \S */
    readonly modelId: string;
    /** 连接实例名，即 `providers.<family>.<name>` 中的 `name`。
     * @pattern \S */
    readonly name?: string;
}

/** 设置工作区默认模型偏好结果。 */
export type BrowserModelPreferenceResult =
    | {
        readonly ok: true;
        /** @pattern \S */
        readonly modelId: string;
    }
    | { readonly ok: false; readonly error: string };

/**
 * 工作区权限档位的 wire 形状。
 *
 * @remarks
 * `sandbox` 决定内核强制的文件与网络边界；`approvals` 与 `reviewer` 只决定越界 Action
 * 的裁决方式；`writableRoots` 列出自工作区树之外额外允许读写的工作区外根目录。
 *
 * @example
 * ```ts
 * const profile: BrowserPermissionProfile = {
 *     sandbox: "workspace-write",
 *     approvals: "on-request",
 *     reviewer: "user",
 *     writableRoots: [],
 * };
 * ```
 */
export interface BrowserPermissionProfile {
    readonly sandbox: "read-only" | "workspace-write" | "danger-full-access";
    readonly approvals: "on-request" | "never";
    readonly reviewer: "user" | "auto_review";
    /** 工作区树之外额外允许读写的工作区外根目录，元素为绝对路径。 */
    readonly writableRoots: readonly string[];
}

/**
 * 变更当前工作区权限档位的命令。
 *
 * @remarks
 * 工作区身份由服务端会话绑定决定，请求体不携带 `workspaceId`；`expectedRevision`
 * 必须是客户端读取到的当前版本，并发提交由服务端返回当前档位而不是静默覆盖。
 *
 * @example
 * ```ts
 * const command: BrowserPermissionProfileCommand = { profile, expectedRevision: 3 };
 * ```
 */
export interface BrowserPermissionProfileCommand {
    readonly profile: BrowserPermissionProfile;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly expectedRevision: number;
}

/**
 * 权限档位查询或设置结果。
 *
 * @remarks
 * 成功时返回当前完整档位与版本；版本冲突时 `error` 为 `conflict`，并附带冲突时刻的
 * `profile` 与 `revision`，调用方可直接展示而不必再次读取。
 */
export type BrowserPermissionProfileResult =
    | {
        readonly ok: true;
        readonly profile: BrowserPermissionProfile;
        /** @asType integer
         * @maximum 9007199254740991 */
        readonly revision: number;
    }
    | {
        readonly ok: false;
        readonly error: "permissions_unavailable" | "conflict" | "service_shutting_down";
        /** 冲突时当前已持久化的档位。 */
        readonly profile?: BrowserPermissionProfile;
        /** 冲突时当前已持久化的版本。
         * @asType integer
         * @maximum 9007199254740991 */
        readonly revision?: number;
    };

/**
 * 一条边界越界豁免。
 *
 * @remarks
 * 只描述越过权限边界后仍持续放行的文件与网络范围；Tool 级授权已退役，因此不包含
 * 工具身份、输入摘要或目标路径。撤销后同一越界重新进入裁决。
 *
 * @example
 * ```ts
 * const exemption: BrowserPermissionExemptionSummary = {
 *     id: "grant-1",
 *     scope: "goal",
 *     network: "none",
 *     extraFiles: [],
 *     status: "active",
 * };
 * ```
 */
export interface BrowserPermissionExemptionSummary {
    /** @pattern \S */
    readonly id: string;
    readonly scope: "goal" | "workspace";
    readonly network: "none" | "all_outbound";
    readonly extraFiles: readonly BrowserPermissionExtraFile[];
    readonly status: "pending" | "active" | "revoked";
}

/**
 * 边界豁免查询或撤销结果。
 *
 * @remarks
 * 成功时返回当前 Goal/Run 下仍可见的豁免列表；撤销后同样返回更新后的列表。
 */
export type BrowserPermissionExemptionResult =
    | {
        readonly ok: true;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        readonly exemptions: readonly BrowserPermissionExemptionSummary[];
    }
    | {
        readonly ok: false;
        readonly error:
            | "goal_not_found"
            | "stale_run"
            | "permissions_unavailable"
            | "exemption_failed"
            | "service_shutting_down";
    };

/**
 * 撤销边界豁免请求体；`exemptionId` 只来自路径。
 *
 * @example
 * ```ts
 * const body: BrowserPermissionExemptionRevokeBody = { runId: "run-1" };
 * ```
 */
export interface BrowserPermissionExemptionRevokeBody {
    /** @pattern \S */
    readonly runId: string;
}

/**
 * 撤销边界豁免命令。
 *
 * @example
 * ```ts
 * const command: BrowserPermissionExemptionRevokeCommand = { runId: "run-1", exemptionId: "grant-1" };
 * ```
 */
export interface BrowserPermissionExemptionRevokeCommand {
    /** @pattern \S */
    readonly runId: string;
    /** @pattern \S */
    readonly exemptionId: string;
}

/** Action 完整输入查询结果。 */
export type BrowserActionDetailsResult =
    | {
        readonly ok: true;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        /** @pattern \S */
        readonly actionId: string;
        /** @pattern \S */
        readonly toolId: string;
        readonly input: unknown;
    }
    | {
        readonly ok: false;
        readonly error:
            | "goal_not_found"
            | "stale_run"
            | "action_not_waiting"
            | "action_details_unavailable";
    };

/** 当前工作区上下文视图。 */
export interface BrowserWorkspaceContext {
    /** @pattern \S */
    readonly workspaceRoot: string;
    /** @pattern \S */
    readonly worktreeRoot: string | null;
    /** @pattern \S */
    readonly branch: string | null;
}

/** 工作区架构图中的源码组件。 */
export interface BrowserArchitectureComponent {
    /** 组件稳定身份。应用与包使用目录相对路径；根源码组件使用源码根的仓库相对路径。
     * @pattern \S */
    readonly id: string;
    /** 组件显示名，例如 `goal-board`、`web-contracts` 或配置的源码根路径。
     * @pattern \S */
    readonly name: string;
    /** 组件所属的源码根目录类别；`workspace` 表示工作区根 `src/` 或配置的自定义源码根。 */
    readonly kind: "app" | "package" | "workspace";
    /** 组件源码根目录的仓库相对 POSIX 路径，例如 `apps/goal-board/src`、`packages/web-contracts/src`、`src` 或配置的自定义根。
     * @pattern \S */
    readonly sourceRoot: string;
    /** 当前范围是否可由网页启动指标采集；只有规则支持的应用与包为 `true`。 */
    readonly collectable: boolean;
}

/** CRAP 指标相对当前源码的新鲜度。 */
export type BrowserArchitectureCrapFreshness = "current" | "stale" | "unknown";

/** 单个源文件的最高 CRAP 函数摘要。 */
export interface BrowserArchitectureCrapSummary {
    /** 该文件 CRAP 最高的函数名。
     * @pattern \S */
    readonly functionName: string;
    /** CRAP 分数。 */
    readonly crap: number;
    /** 函数圈复杂度。 */
    readonly cyclomaticComplexity: number;
    /** 函数覆盖率比例（0–1）。
     * @minimum 0
     * @maximum 1 */
    readonly coverage: number;
    /** 覆盖率采用的观测类型。 */
    readonly coverageKind: "branch" | "line";
    /** 本次采集完成时间，ISO 8601 字符串。
     * @pattern \S */
    readonly collectedAt: string;
    /** 采集范围，例如 `packages/runtime`。
     * @pattern \S */
    readonly scope: string;
    /** 指标相对当前源码的新鲜度；旧快照没有指纹时为 `unknown`。 */
    readonly freshness: BrowserArchitectureCrapFreshness;
}

/** Rust 源文件中的一个公开函数。
 *
 * @example
 * ```ts
 * const fn: BrowserArchitecturePublicFunction = { name: "open", line: 12 };
 * ```
 */
export interface BrowserArchitecturePublicFunction {
    /** 仅 Goal 级受权图中的唯一可定位函数有此不透明凭据；随源码、Goal 或宿主变化失效。 */
    readonly sourceAnchor?: string;
    /** 函数名。
     * @pattern \S */
    readonly name: string;
    /** 声明所在行的 1-based 行号。 */
    readonly line: number;
    /** 函数是否带 `#[tauri::command]` 注解。 */
    readonly tauriCommand?: boolean;
}

/** TypeScript 本地声明的类别。 */
export type BrowserArchitectureDeclarationKind = "function" | "class" | "interface" | "type";

/** 类成员类别。 */
export type BrowserArchitectureClassMemberKind = "constructor" | "method";

/** 类中的一个构造函数或方法。
 *
 * @example
 * ```ts
 * const member: BrowserArchitectureClassMember = { name: "list", kind: "method", line: 342 };
 * ```
 */
export interface BrowserArchitectureClassMember {
    /** 仅 Goal 级受权图中的唯一可定位函数有此不透明凭据；随源码、Goal 或宿主变化失效。 */
    readonly sourceAnchor?: string;
    /** 成员名；构造函数固定为 `constructor`。
     * @pattern \S */
    readonly name: string;
    /** 成员类别。 */
    readonly kind: BrowserArchitectureClassMemberKind;
    /** 声明所在行的 1-based 行号。 */
    readonly line: number;
}

/** 文件中的一个本地声明。
 *
 * @remarks
 * `name` 是声明写入绑定作用域的名字，`exportName` 是该声明对外导出的名字，两者在
 * `export { local as alias }` 下不同；未导出时省略 `exportName`。类的方法与构造函数
 * 按源码顺序放在 `members`，其他类别省略。
 *
 * @example
 * ```ts
 * const declaration: BrowserArchitectureDeclaration = {
 *   name: "DefaultLlmModelCatalog",
 *   kind: "class",
 *   line: 341,
 *   exportName: "DefaultLlmModelCatalog",
 *   members: [{ name: "list", kind: "method", line: 349 }],
 * };
 * ```
 */
export interface BrowserArchitectureDeclaration {
    /** 仅 Goal 级受权图中的唯一可定位函数有此不透明凭据；随源码、Goal 或宿主变化失效。 */
    readonly sourceAnchor?: string;
    /** 绑定作用域中的声明名。
     * @pattern \S */
    readonly name: string;
    /** 声明类别。 */
    readonly kind: BrowserArchitectureDeclarationKind;
    /** 声明所在行的 1-based 行号。 */
    readonly line: number;
    /** 对外导出名；未导出时省略，`export { local as alias }` 使用 `alias`。
     * @pattern \S */
    readonly exportName?: string;
    /** 类的方法与构造函数，按源码顺序；非类声明省略。 */
    readonly members?: readonly BrowserArchitectureClassMember[];
}

/** 文件中的一条转导出。
 *
 * @remarks
 * 对应 `export … from "…"` 的每个导出名；通配转导出使用 `name: "*"`，
 * `export * as ns from "…"` 使用 `ns`。`typeOnly` 表示该名字只能作为类型使用。
 *
 * @example
 * ```ts
 * const reExport: BrowserArchitectureReExport = {
 *   name: "CatalogOptions",
 *   from: "./model-catalog",
 *   line: 6,
 *   typeOnly: true,
 * };
 * ```
 */
export interface BrowserArchitectureReExport {
    /** 对外可见的导出名；通配转导出为 `*`。
     * @pattern \S */
    readonly name: string;
    /** 被转出模块的源码说明符，例如 `./model-catalog`。
     * @pattern \S */
    readonly from: string;
    /** 导出所在行的 1-based 行号。 */
    readonly line: number;
    /** 该导出是否只能作为类型使用。 */
    readonly typeOnly?: boolean;
}

/** 单个 TypeScript 文件的声明与转导出摘要。
 *
 * @remarks
 * 两类条目分别按源码行号排序；声明与转导出互不重叠，`export { local as alias }`
 * 只修饰本地声明，不产生转导出。名字或模块说明符不含非空白字符的条目省略，以保持
 * 契约的非空文本约束。
 *
 * @example
 * ```ts
 * const members: BrowserArchitectureFileMembers = {
 *   declarations: [],
 *   reExports: [{ name: "createLlmModelCatalog", from: "./model-catalog", line: 2 }],
 * };
 * ```
 */
export interface BrowserArchitectureFileMembers {
    /** 本文件的本地声明，按源码顺序。 */
    readonly declarations: readonly BrowserArchitectureDeclaration[];
    /** 本文件的转导出，按源码顺序。 */
    readonly reExports: readonly BrowserArchitectureReExport[];
}

/**
 * 源文件中一条已匹配操作的架构质量数据。
 *
 * @remarks
 * CC、覆盖率和 CRAP 来自同一份报告；没有覆盖数据时不补零。突变计数沿用
 * Mutator 的口径，不把未覆盖计入「已执行」分母。匹配只用于展示，不是源码访问凭据。
 *
 * @example
 * ```ts
 * const row: BrowserArchitectureQualityFunction = {
 *     name: "read", line: 7,
 *     coverage: { tool: "c8", freshness: "current", complexity: 4, ratio: 0.5, kind: "branch", crap: 6 },
 * };
 * ```
 */
export interface BrowserArchitectureQualityFunction {
    /** 报告中的操作名。 */
    readonly name: string;
    /** 报告中的 1-based 起始行；过期值不是当前源码定位。 */
    readonly line: number;
    /** 所属类或报告命名空间；顶层本地函数可以省略。 */
    readonly owner?: string;
    /** 复杂度和覆盖率的完整口径；覆盖未知时仅保留复杂度。 */
    readonly coverage?: {
        readonly tool: "c8" | "crapper";
        readonly freshness: BrowserArchitectureCrapFreshness;
        readonly complexity: number;
        /** @minimum 0
         * @maximum 1 */
        readonly ratio?: number;
        readonly kind?: "branch" | "line";
        readonly crap?: number;
    };
    /** Mutator 原始被杀、幸存和未覆盖计数；当前仅表示函数源码匹配。 */
    readonly mutation?: {
        readonly freshness: BrowserArchitectureCrapFreshness;
        readonly killed: number;
        readonly survived: number;
        readonly uncovered: number;
        readonly sites: number;
    };
}

/**
 * 只读导入过程中的覆盖缺口；无异常时不出现。
 *
 * @example
 * ```ts
 * const issues: BrowserArchitectureQualityIssues = { invalidReports: 1, unmatchedEntries: 0, limited: false };
 * ```
 */
export interface BrowserArchitectureQualityIssues {
    /** 无法安全读取或解析的报告文件数量。 */
    readonly invalidReports: number;
    /** 无法唯一匹配到已扫描源码的条目数量。 */
    readonly unmatchedEntries: number;
    /** 搜索达到文件或字节上限时为 true；已安全读取的结果仍保留。 */
    readonly limited: boolean;
}

/** 单个源文件到所属组件的归属。 */
export interface BrowserArchitectureFile {
    /** 源文件的仓库相对 POSIX 路径。
     * @pattern \S */
    readonly path: string;
    /** 所属组件的 `id`。
     * @pattern \S */
    readonly componentId: string;
    /** 该文件最高 CRAP 的函数摘要；没有有效指标时省略。 */
    readonly crap?: BrowserArchitectureCrapSummary;
    /** 匹配到该文件的函数质量条目；未扫描的文件不会因报告出现在图中。 */
    readonly quality?: readonly BrowserArchitectureQualityFunction[];
    /** Rust 文件的公开函数；没有公开函数时省略。 */
    readonly publicFunctions?: readonly BrowserArchitecturePublicFunction[];
    /** TypeScript 文件的本地声明与转导出；两类条目都为空时省略。 */
    readonly members?: BrowserArchitectureFileMembers;
}

/** 架构文件边违反依赖规则时的稳定标识。 */
export type BrowserArchitectureDependencyViolation =
    | "app_dependency_not_allowed"
    | "package_dependency_not_allowed";

/** 架构文件边的语义；省略时为相对导入。 */
export type BrowserArchitectureDependencyKind =
    | "tauri-command"
    | "rust-module"
    | "rust-use"
    | "rust-implements";

/** 一个源文件对另一个源文件的依赖。 */
export interface BrowserArchitectureDependency {
    /** 导入、调用或声明方源文件的仓库相对 POSIX 路径。
     * @pattern \S */
    readonly from: string;
    /** 被导入方、被调用命令或被声明模块所在源文件的仓库相对 POSIX 路径。
     * @pattern \S */
    readonly to: string;
    /** 边的语义；省略时为相对导入，`tauri-command` 表示前端 `invoke` 与 Rust 命令声明，`rust-module` 表示 `mod` 模块声明，`rust-use` 表示 Rust `use` 路径，`rust-implements` 表示 trait 实现。 */
    readonly kind?: BrowserArchitectureDependencyKind;
    /** 该文件边违反的依赖规则；合法边、Tauri 与模块边省略。 */
    readonly violation?: BrowserArchitectureDependencyViolation;
}

/** 源码实际引用的外部 crate。
 *
 * @example
 * ```ts
 * const crate: BrowserArchitectureExternalCrate = {
 *   id: "external:src-tauri/src:wire",
 *   componentId: "src-tauri/src",
 *   alias: "wire",
 *   package: "serde",
 *   referencedBy: ["src-tauri/src/config.rs"],
 * };
 * ```
 */
export interface BrowserArchitectureExternalCrate {
    /** 外部节点的稳定身份。
     * @pattern \S */
    readonly id: string;
    /** 所属 Rust 组件的 `id`。
     * @pattern \S */
    readonly componentId: string;
    /** 源码中使用的 crate 标识，可能是 Cargo 依赖别名。
     * @pattern \S */
    readonly alias: string;
    /** Cargo 依赖对应的实际包名。
     * @pattern \S */
    readonly package: string;
    /** 引用该 crate 的源文件仓库相对路径。 */
    readonly referencedBy: readonly string[];
}

/** 当前工作区源码组件、文件归属与相对导入依赖。 */
export interface BrowserArchitectureGraph {
    /** 已发现的源码组件；默认包含根 `src/`、`apps/<name>/src` 与 `packages/<name>/src`，存在 `archviewer.json` 时改用其 `sources` 清单，不含没有源码根的目录。 */
    readonly components: readonly BrowserArchitectureComponent[];
    /** 本次扫描开始时源码索引的版本；用于比较显示期间源码是否发生变化。 */
    readonly sourceRevision: string;
    /** 桌面 Goal 带有上下文授权时的证据版本；绑定范围、内容、拓扑与生效规则，不是文件访问凭据。
     * @pattern ^[a-f0-9]{64}$ */
    readonly contextRevision?: string;
    /** 已扫描的 JavaScript / TypeScript 源文件（以及显式配置的 Rust 源文件）及其组件归属；无配置时仅 `.ts` / `.tsx`。TypeScript 文件可带本地声明与转导出摘要。 */
    readonly files: readonly BrowserArchitectureFile[];
    /** 已解析的相对导入、Tauri 调用、Rust 模块声明、`use` 路径与 trait 实现；同一文件对同一关系只出现一次。 */
    readonly dependencies: readonly BrowserArchitectureDependency[];
    /** 源码实际引用的外部 crate；未使用或未声明的依赖不出现。 */
    readonly externalCrates?: readonly BrowserArchitectureExternalCrate[];
    /** 应用依赖规则检查状态；规则已加载时省略。`missing` 表示工作区没有规则文件，`invalid` 表示规则文件无法读取或格式无效。 */
    readonly ruleStatus?: "missing" | "invalid";
    /** 只读导入的缺口；不影响架构拓扑。 */
    readonly qualityIssues?: BrowserArchitectureQualityIssues;
}

/** 一个虚拟层，不改变磁盘组件或其依赖。 */
export interface BrowserArchitectureProposalLayer {
    /** @minLength 1
     * @maxLength 50 */
    readonly name: string;
    /** 图中实际组件的稳定身份。
     * @minItems 1
     * @maxItems 24 */
    readonly components: readonly string[];
}

/** 扫描与虚拟投影的静态关系计数，未分层边不参与方向规则判定。 */
export interface BrowserArchitectureProposalCounts {
    readonly relationships: number;
    readonly actualViolations: number;
    readonly crossLayer: number;
    readonly outward: number;
    readonly unranked: number;
    readonly ruleStatus: "loaded" | "missing" | "invalid";
}

/**
 * 只读复核提案，其中 baseline 是提交时已保存的基准，current 是最新扫描。
 * 不预测构建或运行时效果，也不确认源码已被移动。
 */
export interface BrowserArchitectureProposalReview {
    readonly title: string;
    readonly baselineRevision: string;
    readonly currentRevision: string;
    /** @minItems 1
     * @maxItems 10 */
    readonly layers: readonly BrowserArchitectureProposalLayer[];
    readonly baseline: BrowserArchitectureProposalCounts;
    readonly current: BrowserArchitectureProposalCounts;
    readonly missing: readonly string[];
    /** 仅完成且基准仍匹配的提案可以被明确确认实施。 */
    readonly implementationAllowed: boolean;
}

/**
 * 当前扫描范围的源码版本。
 *
 * @remarks
 * 不解析源码正文。Goal 路由同时考虑有效扫描配置、依赖规则和 Rust 清单；项目路由
 * 只使用源码元数据。页面用它与当前显示图的版本比较，判断是否需要重新扫描。
 *
 * @example
 * ```ts
 * const { sourceRevision } = await readSourceRevision();
 * ```
 */
export interface BrowserArchitectureSourceRevision {
    /** 当前扫描输入的稳定摘要，用于提示刷新，不用于附件授权。 */
    readonly sourceRevision: string;
}

/**
 * 两个源文件之间一处依赖的只读源码预览。
 *
 * @remarks
 * 行号从 1 开始；`referenceLine` 指向模块路径字面量或 Tauri `invoke` 调用所在行，
 * `lines` 从 `startLine` 起返回该行附近的有限上下文。片段只用于页面展示，不提供
 * 跳转或编辑能力。
 *
 * @example
 * ```ts
 * const preview: BrowserArchitectureReferencePreview = {
 *   startLine: 1,
 *   referenceLine: 1,
 *   lines: ['import { value } from "../contracts";'],
 * };
 * ```
 */
export interface BrowserArchitectureReferencePreview {
    /** 片段第一行的 1-based 行号。
     * @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly startLine: number;
    /** 模块路径字面量或 Tauri 调用所在行的 1-based 行号。
     * @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly referenceLine: number;
    /** 从 `startLine` 起的连续源码行；不含行尾换行符。
     * @minItems 1
     * @maxItems 7 */
    readonly lines: readonly string[];
}

/**
 * 启动指定工作区范围的指标采集。
 *
 * @remarks
 * `scope` 必须是架构图中标记为可采集的组件稳定身份。同一个 Web 服务一次只运行一个
 * 采集任务，重复提交由服务端拒绝。
 *
 * @example
 * ```ts
 * const request: BrowserArchitectureMetricsRefreshRequest = { scope: "packages/runtime" };
 * ```
 */
export interface BrowserArchitectureMetricsRefreshRequest {
    /** 可采集组件的稳定身份，例如 `packages/runtime`。
     * @pattern \S */
    readonly scope: string;
}

/**
 * 指标采集任务在 Web 服务内的最新状态。
 *
 * @remarks
 * 状态只覆盖当前路由实例；服务重启后重新从 `idle` 开始。`succeeded` 携带快照采集时间，
 * `failed` 携带首行失败原因；`running` 表示采集尚未结束。
 *
 * @example
 * ```ts
 * const status: BrowserArchitectureMetricsRefreshStatus = { scope: "packages/runtime", state: "running" };
 * ```
 */
export type BrowserArchitectureMetricsRefreshStatus =
    | { readonly scope: string; readonly state: "idle" }
    | { readonly scope: string; readonly state: "running" }
    | { readonly scope: string; readonly state: "succeeded"; readonly collectedAt: string }
    | { readonly scope: string; readonly state: "failed"; readonly error: string };

/** 归档或恢复 Goal 的 wire 命令。 */
export interface BrowserGoalArchiveCommand {
    readonly archived: boolean;
}

/** 归档 Goal 结果。 */
export type BrowserGoalArchiveResult =
    | { readonly ok: true; readonly archived: boolean }
    | { readonly ok: false; readonly error: string };

/** 删除 Goal 结果。 */
export type BrowserGoalDeleteResult =
    | { readonly ok: true; readonly deleted: true }
    | { readonly ok: false; readonly error: string };

/** 实时执行活动事件的稳定联合。 */
export type BrowserGoalActivityEvent =
    | {
        readonly kind: "assistant_text_delta";
        readonly text: string;
        readonly truncated: boolean;
        /** @pattern \S */
        readonly sourceEventId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 1 */
        readonly sourceCursor: number;
        /**
         * Runtime 正文来源键；同一公开正文块的所有增量共享同一个键。
         * @pattern \S
         */
        readonly sourceKey: string;
        /**
         * 本次正文在未截断块正文中的起始位置（UTF-16 code unit）。
         * @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly startOffset: number;
    }
    | {
        /** 公开原生思考流增量；只用于运行期展示，不转为正式消息。 */
        readonly kind: "assistant_reasoning_delta";
        readonly text: string;
        readonly truncated: boolean;
        /** @pattern \S */
        readonly sourceEventId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 1 */
        readonly sourceCursor: number;
        /**
         * Runtime 推理来源键；同一公开推理块的所有增量共享同一个键。
         * @pattern \S
         */
        readonly sourceKey: string;
        /**
         * 本次思考在未截断推理块中的起始位置（UTF-16 code unit）。
         * @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly startOffset: number;
        /**
         * 该推理所属的真实执行单元；用于按事件流顺序与同单元活动对齐。
         * @pattern \S
         */
        readonly executionUnitId?: string;
    }
    | {
        /**
         * Runtime 已确认该正文来源不会提交。
         *
         * @remarks
         * 前端释放对应临时正文；晚到的增量和重复作废不得重建它。
         */
        readonly kind: "assistant_text_invalidated";
        /** @pattern \S */
        readonly sourceEventId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 1 */
        readonly sourceCursor: number;
        /** @pattern \S */
        readonly sourceKey: string;
        readonly reason: "cancelled" | "failed" | "discarded";
    }
    | {
        readonly kind: "model_started";
        readonly stage?: "think" | "decide";
        /** @pattern \S */
        readonly modelCallId?: string;
        /** @pattern \S */
        readonly executionUnitId?: string;
        readonly occurredAt?: string;
    }
    | { readonly kind: "model_completed" }
    | { readonly kind: "step_started" }
    | {
        readonly kind: "tool_started";
        /** @pattern \S */
        readonly sourceEventId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 1 */
        readonly sourceCursor: number;
        /** @pattern \S */
        readonly actionId: string;
        /** @pattern \S */
        readonly executionUnitId: string;
        /** @pattern \S */
        readonly toolId: string;
        readonly inputSummary?: string;
    }
    | {
        readonly kind: "tool_finished";
        /** @pattern \S */
        readonly sourceEventId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 1 */
        readonly sourceCursor: number;
        /** @pattern \S */
        readonly actionId: string;
        /** @pattern \S */
        readonly toolId: string;
        readonly outcome: "success" | "failure";
        readonly summary?: string;
    }
    | {
        readonly kind: "tool_attempt_started";
        /** @pattern \S */
        readonly sourceEventId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 1 */
        readonly sourceCursor: number;
        /** @pattern \S */
        readonly actionId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 1 */
        readonly attempt: number;
    }
    | {
        readonly kind: "tool_attempt_failed";
        /** @pattern \S */
        readonly sourceEventId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 1 */
        readonly sourceCursor: number;
        /** @pattern \S */
        readonly actionId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 1 */
        readonly attempt: number;
        readonly reason: string;
    }
    | {
        readonly kind: "activity_boundary";
        /** @pattern \S */
        readonly sourceEventId: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 1 */
        readonly sourceCursor: number;
        readonly reason: "assistant_reply" | "user_wait" | "stage_change" | "terminal" | "failure" | "unknown";
    };

/** 已提交消息的实时推送摘要。 */
export interface BrowserCommittedMessageEvent {
    /** @pattern \S */
    readonly messageId: string;
    readonly role: "user" | "assistant";
    /** @pattern \S */
    readonly runId: string;
    readonly position: BrowserMessagePosition;
    readonly purpose?: "process" | "answer" | "notice";
    /** 模型正文或阶段正文来源键，用于同来源临时正文的无缝交接。 @pattern \S */
    readonly sourceKey?: string;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly commitRevision: number;
    /**
     * 已保存正文的有界投影。
     *
     * @remarks
     * 只在服务端确认保存后可用正文时提供；省略时页面必须从 Activity 恢复正文。
     * 长度上限与 Activity 消息投影相同，超出部分不进入推送。
     */
    readonly content?: string;
    /** 已保存正文的完整 UTF-16 长度；`content` 省略时一并省略。`@asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly contentLength?: number;
    /** `content` 是否被推送上限截断；`content` 省略时一并省略。 */
    readonly truncated?: boolean;
}

/** 交互要求的实时推送摘要。 */
export interface BrowserInteractionRequiredEvent {
    /** @pattern \S */
    readonly interactionId: string;
    readonly kind: "ask_user" | "action_approval" | "action_recovery";
    /** @pattern \S */
    readonly runId: string;
}

/** 浏览器端消费的 Goal 范围实时推送事件。 */
export type BrowserGoalEvent =
    | {
        readonly type: "state_sync";
        /** @pattern \S */
        readonly goalId: string;
        readonly state: BrowserSessionState;
        /**
         * 同一提交边界的完整控制快照；无法与 Runtime 状态对齐时省略。
         *
         * @remarks
         * 存在时页面可直接替换控制状态，不再完整重读 session 与 activity 历史；
         * 省略时页面按窄状态入口自行恢复。
         */
        readonly snapshot?: BrowserControlSnapshot;
    }
    | {
        readonly type: "input_result";
        /** @pattern \S */
        readonly goalId: string;
        readonly outcome: BrowserSessionInputOutcome;
    }
    | {
        readonly type: "activity";
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        readonly activity: BrowserGoalActivityEvent;
    }
    | {
        readonly type: "message_committed";
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        readonly message: BrowserCommittedMessageEvent;
    }
    | {
        readonly type: "state_committed";
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId?: string;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly commitRevision: number;
        /** @minItems 1 */
        readonly changed: readonly BrowserControlScope[];
    }
    | {
        readonly type: "run_status_changed";
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        readonly status: BrowserRunStatus;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly commitRevision?: number;
    }
    | {
        readonly type: "run_result";
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        readonly result: "completed" | "failed" | "cancelled";
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly commitRevision?: number;
    }
    | {
        readonly type: "interaction_opened";
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        /** @pattern \S */
        readonly interactionId: string;
        readonly kind: BrowserInteractionKind;
    }
    | {
        readonly type: "interaction_settled";
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        /** @pattern \S */
        readonly interactionId: string;
        readonly kind: BrowserInteractionKind;
    }
    | {
        readonly type: "tool_activity";
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        readonly activity: BrowserToolActivity;
    }
    | {
        readonly type: "stream_fault";
        /** @pattern \S */
        readonly goalId: string;
        readonly code: "gap" | "read_failed" | "backpressure" | "publisher_closed";
        /** @minItems 1 */
        readonly resync: readonly BrowserControlScope[];
    }
    | {
        readonly type: "closed";
        /** @pattern \S */
        readonly goalId: string;
        readonly reason: "backpressure" | "closed" | "publisher_closed";
    };

/** 指标覆盖度分类。 */
export type MetricsCoverage = "complete" | "partial" | "unavailable";

/**
 * 缓存汇总的非负安全整数计数；在可空字段中保留整数校验。
 *
 * @asType integer
 * @minimum 0
 * @maximum 9007199254740991
 */
export type CacheTokenCount = number;

/**
 * 单个 Run 与全会话共享的模型用量字段。
 *
 * @remarks
 * Token 累计只合计已记录、成功返回且供应商上报用量的调用，不代表全部请求或账单。
 * 缓存命中范围仅覆盖其中提供可用缓存分解的调用，与总体用量覆盖独立。
 */
export interface SessionMetricsValues {
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly stepCount: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly reportedCalls: number;
    /** 已知但未计入累计的调用数，包括失败、取消、用量不可用及采集缺口。
     * @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly missingCalls: number;
    /** 已计入调用的累计输入；没有上报样本时为 null。 */
    readonly inputTokens: number | null;
    /** 已计入调用的累计输出；没有上报样本时为 null。 */
    readonly outputTokens: number | null;
    /** 与 outputTokens 同口径的总生成量，含推理。 */
    readonly totalGenerationTokens?: CacheTokenCount | null;
    /** 所有已计入样本均有推理明细时的合计。 */
    readonly reasoningTokens?: CacheTokenCount | null;
    /** 总生成量扣除推理，明细不全时为 null。 */
    readonly nonReasoningOutputTokens?: CacheTokenCount | null;
    /** 输入与总生成量之和，不重复累计缓存或推理。 */
    readonly totalTokens?: CacheTokenCount | null;
    readonly coverage: MetricsCoverage;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly cacheMeasuredCalls: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly cacheExcludedCalls: number;
    /**
     * 可测调用中命中缓存的输入 Token 总数。上报为零时保留 0；
     * 无可测样本时为 null，未传输精确缓存计数的快照省略。
     */
    readonly cachedInputTokens?: CacheTokenCount | null;
    /**
     * 同一批可测调用的总输入 Token，作为命中率分母，不含缓存状况未知的输入。
     * 与 cachedInputTokens 同时返回；没有可测样本时为 null。
     */
    readonly cacheMeasuredInputTokens?: CacheTokenCount | null;
    /** 命中 Token 总数除以可测输入 Token 总数；不是计费折扣。 */
    readonly cacheHitRate: number | null;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly throughputMeasuredCalls: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly throughputExcludedCalls: number;
    readonly tokensPerSecond: number | null;
}

/** 单个 Run 的模型用量与步数统计。 */
export interface RunSessionMetrics extends SessionMetricsValues {
    /** @pattern \S */
    readonly runId: string;
}

/**
 * 当前工作窗口的容量。
 *
 * @remarks
 * 容量来自当前模型标称窗口或用户配置，与模型调用是否进行中或失败无关。
 *
 * @example
 * ```ts
 * const capacity: SessionMetricsContextCapacity = {
 *     capacityTokens: 1_000_000,
 *     source: "model",
 * };
 * ```
 */
export interface SessionMetricsContextCapacity {
    /** 容量基数（Token）；必须为正的安全整数。
     * @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly capacityTokens: number;
    /** 容量基数来源：模型标称窗口或用户配置。 */
    readonly source: "model" | "configured";
}

/**
 * 当前工作窗口的占用结算。
 *
 * @remarks
 * 用当前模型在有效工作窗口内最近一次已结算调用估计占用，不累加历史调用。`usedPercent` 以 `capacityTokens` 为基数；`source`
 * 说明基数来自模型标称窗口还是用户配置。无适用结算时，快照仍可单独提供窗口容量。
 *
 * @example
 * ```ts
 * const usage: SessionMetricsContextUsage = {
 *     usedPercent: 0.4,
 *     capacityTokens: 1_000_000,
 *     source: "model",
 *     estimated: false,
 * };
 * ```
 */
export interface SessionMetricsContextUsage {
    /** 已用比例（0–1）；超过容量时截断为 1。 */
    readonly usedPercent: number;
    /** 容量基数（Token）；必须为正的安全整数。 */
    readonly capacityTokens: number;
    /** 容量基数来源：模型标称窗口或用户配置。 */
    readonly source: "model" | "configured";
    /** 占用是否来自本地估算而不是供应商上报。 */
    readonly estimated: boolean;
}

/**
 * 整个 Goal 会话的模型指标聚合快照。
 *
 * @remarks
 * `contextCapacity` 独立于模型调用状态；展示用 `contextUsage` 会在当前 Run 调用进行中
 * 或失败、以及未跨过 Compact 边界的同模型新 Run 尚未结算时保留最近一次已结算占用。
 * 切换模型、最新成功调用无用量或跨过 Compact 边界时为 `null`。缺少用量时仍保留已知容量。
 *
 * @example
 * ```ts
 * const capacity = snapshot.contextCapacity;
 * const usage = snapshot.contextUsage;
 * ```
 */
export interface SessionMetricsSnapshot extends SessionMetricsValues {
    /** @pattern \S */
    readonly goalId: string;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly roundCount: number;
    /** 当前工作窗口容量；模型配置或用户设置无法解析时为 `null`。 */
    readonly contextCapacity: SessionMetricsContextCapacity | null;
    /** 供界面展示的同模型最近工作窗口占用；切模型、最新成功调用无用量或跨过压缩边界时为 `null`。 */
    readonly contextUsage?: SessionMetricsContextUsage | null;
    readonly runs: readonly RunSessionMetrics[];
}

/** 模型元数据来源分类。 */
export type BrowserModelMetadataSource = "live" | "catalog" | "execution" | "configured" | "mixed";

/** 模型可用性来源。 */
export type BrowserModelAvailabilitySource = "live" | "catalog" | "configured";

/** 候选模型项的展示属性。 */
export interface BrowserModelOption {
    /** 该连接与模型支持的显式请求档位，省略时没有可选档位。 */
    readonly reasoningEfforts?: readonly BrowserReasoningEffort[];
    /** @pattern \S */
    readonly id: string;
    /** @pattern \S */
    readonly displayName: string;
    readonly availabilitySource: BrowserModelAvailabilitySource;
    readonly metadataSource: BrowserModelMetadataSource;
    /** 目录明确声明支持文本生成与工具调用；未知仍可手动选择，但不用于首个草稿预选。 */
    readonly agentCapabilitiesConfirmed?: boolean;
    readonly selectable: boolean;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly contextWindowTokens?: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly maxOutputTokens?: number;
    readonly reasoning?: boolean;
    readonly vision?: boolean;
    readonly unavailableReason?: string;
}

/** 默认模型提示告警分类。 */
export type BrowserModelCatalogNotice = "provider_changed" | "model_unavailable";

/** 浏览器模型目录读取的稳定失败分类。 */
export type BrowserModelCatalogError =
    | "goal_not_found"
    | "stale_run"
    | "model_catalog_authentication"
    | "model_catalog_permission"
    | "model_catalog_protocol"
    | "model_catalog_unavailable";

/** 可供选择的模型来源。 */
export interface BrowserModelSourceRef {
    /** 连接实例名，即 `providers.<family>.<name>` 中的 `name`；环境变量启动连接省略。
     * @pattern \S */
    readonly name?: string;
    /** 适配器家族标识。 */
    readonly kind: string;
    readonly label: string;
    readonly active: boolean;
}

/**
 * 选模界面的来源清单，可在调用供应商目录前读取。
 *
 * @remarks
 * 草稿还没有工作模型时省略 `current`；来源为空表示这个项目没有可读取的 Provider 连接，
 * 界面据此提示先配置连接而不是报告目录故障。
 *
 * @example
 * ```ts
 * const sources: BrowserModelSources = {
 *     current: { family: "openai", modelId: "gpt-4o" },
 *     sources: [{ kind: "openai", label: "openai", active: true }],
 * };
 * ```
 */
export interface BrowserModelSources {
    /** 当前 Goal 选型；草稿未选模时省略，各连接目录决定候选是否可选。 */
    readonly current?: {
        readonly family: string;
        readonly name?: string;
        readonly modelId: string;
    };
    /** 可读取的连接，按配置顺序排列；端点只投影域名。 */
    readonly sources: readonly (BrowserModelSourceRef & { readonly endpointHost?: string })[];
}

/** 完整模型目录投影。 */
export interface BrowserModelCatalog {
    /** 目录来源标识，即模型描述中的 `provider`。
     * @pattern \S */
    readonly provider: string;
    /** 当前目录所属连接实例名；环境变量启动连接省略。
     * @pattern \S */
    readonly name?: string;
    readonly sources?: readonly BrowserModelSourceRef[];
    /** @pattern \S */
    readonly currentModelId: string;
    readonly defaultModelNotice?: BrowserModelCatalogNotice;
    readonly models: readonly BrowserModelOption[];
}

/** 供投影目录的最小模型元数据来源。 */
export interface BrowserModelSource extends BrowserModelOption {
    /** @pattern \S */
    readonly provider: string;
}

/** 读取模型目录结果。 */
export type BrowserModelCatalogReadResult =
    | { readonly ok: true; readonly catalog: BrowserModelCatalog }
    | { readonly ok: false; readonly error: BrowserModelCatalogError };

/** 模型输入消息的独立 wire 传输结构。 */
export interface BrowserModelInputMessageWire {
    readonly role: "system" | "user" | "assistant" | "tool";
    readonly content: string;
    readonly source:
        | "system"
        | "conversation"
        | "section"
        | "working_context"
        | "stage"
        | "request"
        | "native_history";
    readonly reasoning?: string;
    readonly toolCalls?: readonly BrowserModelInputToolCall[];
    readonly continuation?: unknown;
    /** @pattern \S */
    readonly callId?: string;
    /** @pattern \S */
    readonly toolId?: string;
}

/** 模型输入消息携带的工具调用摘要。 */
export interface BrowserModelInputToolCall {
    /** @pattern \S */
    readonly callId: string;
    /** @pattern \S */
    readonly toolId: string;
    readonly argumentsJson: string;
}

/** 完整模型输入调用的 wire 记录。 */
export interface BrowserModelInputRecordWire {
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly runId: string;
    /** @pattern \S */
    readonly callId: string;
    /** @pattern \S */
    readonly executionUnitId?: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly stepIndex: number;
    readonly stage: "think" | "decide";
    readonly occurredAt: string;
    readonly messages: readonly BrowserModelInputMessageWire[];
}

/** 模型输入预览消息。 */
export interface BrowserModelInputPreviewMessage {
    readonly role: "system" | "user" | "assistant" | "tool";
    readonly source:
        | "system"
        | "conversation"
        | "section"
        | "working_context"
        | "stage"
        | "request"
        | "native_history";
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly index: number;
    readonly preview: string;
    readonly truncated: boolean;
}

/** 模型输入摘要传输对象（用于调用列表展示）。 */
export interface BrowserModelInputSummary {
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly runId: string;
    /** @pattern \S */
    readonly callId: string;
    /** @pattern \S */
    readonly executionUnitId?: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly stepIndex: number;
    readonly stage: "think" | "decide";
    readonly occurredAt: string;
    readonly systemVersion: string;
    readonly systemChanged: boolean;
    readonly firstSystem: boolean;
    /** @pattern \S */
    readonly previousCallId: string | null;
    readonly messages: readonly BrowserModelInputPreviewMessage[];
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly omittedMessageCount: number;
}

/** 完整模型输入调用详情（用于只读比对）。 */
export interface BrowserModelInputDetail {
    readonly call: BrowserModelInputRecordWire;
    readonly previousSystem: string | null;
    /** @pattern \S */
    readonly previousCallId: string | null;
    readonly systemVersion: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly committedThroughSequence: number;
}

/** 模型输入列表响应。 */
export interface BrowserModelInputs {
    readonly calls: readonly BrowserModelInputSummary[];
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly total: number;
    /**
     * @maximum 9007199254740991
     * @minimum 0
     */
    readonly nextOffset: number | null;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly committedThroughSequence: number;
}

/**
 * 轨迹目录和事件页共用的 Run 投影。顺序来自同一 Goal 的快照，与目录分页无关。
 * @example
 * ```ts
 * const label = `Run ${run.runOrder + 1}`;
 * ```
 */
export interface BrowserTrajectoryRun {
    /** 与 Activity 一致的零基顺序；先前的 Run 从 0 起，当前 Run 排在最后。
     * @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly runOrder: number;
    /** @pattern \S */
    readonly runId: string;
    readonly status: BrowserRunStatus;
    readonly current: boolean;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly committedThroughSequence: number;
}

/** 单条轨迹事件列表条目。 */
export interface BrowserTrajectoryEntry {
    /** @pattern \S */
    readonly eventId: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly sequence: number;
    readonly occurredAt: string;
    readonly eventType: string;
    readonly category:
        | "lifecycle"
        | "decision"
        | "memory"
        | "action"
        | "tool"
        | "observation"
        | "terminal"
        | "commit";
    /** @pattern \S */
    readonly executionUnitId?: string;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly stepIndex?: number;
    /** @pattern \S */
    readonly actionId?: string;
    /** @pattern \S */
    readonly programId?: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly callIndex?: number;
    /** @pattern \S */
    readonly parentActionId?: string;
    readonly title: string;
    readonly preview: string;
    readonly previewTruncated: boolean;
    readonly inputPreview?: string;
    readonly resultPreview?: string;
    readonly modelCallId?: string;
    readonly modelStage?: "think" | "decide";
}

/** 轨迹分页查询响应页。 */
export interface BrowserTrajectoryPage {
    /** @pattern \S */
    readonly goalId: string;
    readonly run: BrowserTrajectoryRun;
    readonly entries: readonly BrowserTrajectoryEntry[];
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly total: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly committedCount: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly committedThroughSequence: number;
    /** 不透明游标；已到起点时为 `null`。 */
    readonly previousCursor: string | null;
    /** 不透明游标；已到终点时为 `null`。 */
    readonly nextCursor: string | null;
    /**
     * @maximum 9007199254740991
     * @minimum 0
     */
    readonly locatedSequence: number | null;
}

/** 执行单元事件页及显式上下文事件。 */
export interface BrowserExecutionUnitPage {
    /** @pattern \S */
    readonly goalId: string;
    readonly run: BrowserTrajectoryRun;
    readonly entries: readonly BrowserTrajectoryEntry[];
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly total: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly committedThroughSequence: number;
    readonly nextCursor: string | null;
    readonly contextBefore: readonly BrowserTrajectoryEntry[];
    readonly contextAfter: readonly BrowserTrajectoryEntry[];
}

/** 轨迹事件自身的稳定关联。 */
export interface BrowserTrajectoryCorrelation {
    /** @pattern \S */
    readonly actionId?: string;
    /** @pattern \S */
    readonly modelCallId?: string;
    /** @pattern \S */
    readonly programId?: string;
    /** @pattern \S */
    readonly parentActionId?: string;
}

/** 详情可返回的关联事件序号。 */
export interface BrowserTrajectoryRelatedSequences {
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly decision?: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly action?: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly toolStarted?: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly toolFinished?: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly observation?: number;
}

/** 外置 payload 的内容寻址引用。 */
export interface BrowserTrajectoryPayloadReference {
    /** @pattern ^[a-f0-9]{64}$ */
    readonly sha256: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly bytes: number;
    readonly encoding: "canonical-json";
}

/** 时间线的时间边界。 */
export interface BrowserTrajectoryTimeRange {
    readonly start: string;
    readonly end: string;
}

/** 单个事件类型在一个序列桶中的数量。 */
export interface BrowserTrajectoryEventTypeCount {
    readonly eventType: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly count: number;
}

/** 一个固定序列桶的事件统计。 */
export interface BrowserTrajectoryTimelineBucket {
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly startSequence: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly endSequence: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly eventCount: number;
    readonly eventTypes: readonly BrowserTrajectoryEventTypeCount[];
}

/** 一个 Run 的时间线概览。 */
export interface BrowserTrajectoryTimeline {
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly runId: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly committedThroughSequence: number;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly eventCount: number;
    readonly timeRange: BrowserTrajectoryTimeRange | null;
    readonly buckets: readonly BrowserTrajectoryTimelineBucket[];
}

/** 模型输出校验修复反馈。 */
export interface BrowserTrajectoryFeedbackWire {
    readonly code: string;
    readonly origin: string;
    readonly issues: readonly BrowserActionReviewIssue[];
    readonly constraints?: readonly string[];
}

/** 模型输出校验修复负载。 */
export interface BrowserModelRepairFeedbackRecordedPayload {
    readonly type: "model_repair_feedback_recorded";
    readonly stage: string;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly attempt: number;
    readonly feedback: BrowserTrajectoryFeedbackWire;
}

/** 执行错误停止负载。 */
export interface BrowserExecutionErrorPayload {
    readonly type: "execution_error";
    readonly code: string;
    readonly message: string;
}

/**
 * 模型阶段请求开始。尝试序号也会出现在恢复或续写中，不能单独证明输出重试。
 * @example
 * ```ts
 * const initial: BrowserModelRepairAttemptStartedPayload = {
 *     type: "model_repair_attempt_started", stage: "decide", attempt: 1,
 * };
 * ```
 */
export interface BrowserModelRepairAttemptStartedPayload {
    /** 仅在前次输出有对应的已记录纠错反馈时提供；不携带模型原始响应。 */
    readonly outputRetry?: { readonly feedbackEventId: string; readonly code: string };
    readonly type: "model_repair_attempt_started";
    readonly stage?: string;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly attempt: number;
}

/** 轨迹事件 payload 的 wire 结构：判别字段之外的 JSON 字段原样保留。 */
export interface BrowserTrajectoryEventPayloadWire {
    readonly type: string;
    readonly [key: string]: BrowserJsonValue;
}

/** 轨迹事件 payload 的开放 JSON 补充约束。 */
export type BrowserTrajectoryEventPayload = BrowserTrajectoryEventPayloadWire;

/** 轨迹事件的 wire 传输信封。 */
export interface BrowserTrajectoryEventWire {
    /** @pattern \S */
    readonly eventId: string;
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly runId: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly sequence: number;
    readonly occurredAt: string;
    readonly phase: string;
    readonly eventType: string;
    /** @pattern \S */
    readonly executionUnitId?: string;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly stepIndex?: number;
    /** @pattern \S */
    readonly actionId?: string;
    /** @pattern \S */
    readonly programId?: string;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly callIndex?: number;
    /** @pattern \S */
    readonly parentActionId?: string;
    readonly payload: BrowserTrajectoryEventPayloadWire;
    /** @asType integer
     * @maximum 9007199254740991 */
    readonly eventSchemaVersion?: number;
}

/** 观察结果 wire 表达；保留 Runtime 已提交 Observation 的开放 JSON 字段。 */
export interface BrowserTrajectoryObservationWire {
    readonly [key: string]: BrowserJsonValue;
}

/** 工具结束事件的 wire 投影。 */
export interface BrowserTrajectoryToolFinished {
    readonly eventType: string;
    readonly payload: {
        readonly observation?: unknown;
        readonly [key: string]: unknown;
    };
}

/** 轨迹 Run 列表响应。 */
export interface BrowserTrajectoryRuns {
    readonly runs: readonly BrowserTrajectoryRun[];
    /**
     * @maximum 9007199254740991
     * @minimum 0
     */
    readonly nextOffset: number | null;
}

/** 校验反馈中的具体问题条目。 */
export type BrowserTrajectoryIssueWire = BrowserActionReviewIssue;

/** 完整轨迹事件与关联上下文详情。 */
export interface BrowserTrajectoryDetail {
    readonly event: BrowserTrajectoryEventWire;
    readonly input?: unknown;
    readonly result?: BrowserTrajectoryObservationWire;
    readonly toolFinished?: BrowserTrajectoryToolFinished;
    readonly toolStartedAt?: string;
    readonly toolFinishedAt?: string;
    readonly toolDurationMs: number | null;
    readonly observationConfirmed: boolean;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly committedThroughSequence: number;
    readonly correlation: BrowserTrajectoryCorrelation;
    readonly related: BrowserTrajectoryRelatedSequences;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 0 */
    readonly payloadBytes: number;
    readonly payloadRef?: BrowserTrajectoryPayloadReference;
}

/**
 * 同一 Run 提交水位下按需读取的只读程序预览。
 *
 * @remarks
 * 不改变程序、权限或回放状态。缺少 `code` 或 `result` 表示未找到可验证的启动或结果事实；
 * 缺少 `calls` 表示无法确认程序身份，不等同于没有子调用。正文不进入 Activity 页或实时流。
 *
 * @example
 * ```ts
 * const detail: BrowserProgramActivityDetail = {
 *     goalId: "goal-1", runId: "run-1", actionId: "action-1", originSequence: 3,
 *     committedThroughSequence: 9, trajectorySequence: 4,
 *     code: { text: "return 7;", truncated: false },
 * };
 * ```
 */
export interface BrowserProgramActivityDetail {
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly runId: string;
    /** @pattern \S */
    readonly actionId: string;
    /** @asType integer
     * @minimum 1
     * @maximum 9007199254740991 */
    readonly originSequence: number;
    /** @asType integer
     * @minimum 1
     * @maximum 9007199254740991 */
    readonly committedThroughSequence: number;
    /** 启动事实或同一 Action 的来源事件，用于在轨迹中打开详细记录。
     * @asType integer
     * @minimum 1
     * @maximum 9007199254740991 */
    readonly trajectorySequence: number;
    /** 只取实际发起执行时记录的程序文本。 */
    readonly code?: BrowserProgramActivityPreview;
    /** 已提交的父 Observation，不使用尚未保存的返回或原始异常。 */
    readonly result?: { readonly kind: "success"; readonly preview: BrowserProgramActivityPreview }
        | { readonly kind: "failure" | "rejected"; readonly code?: string; readonly message: string };
    readonly calls?: {
        /** 只有同一程序已结算且关联证据完整时为 true。 */
        readonly complete: boolean;
        /** 当前水位已验证的调用数，可能大于展示条数。
         * @asType integer
         * @minimum 0
         * @maximum 128 */
        readonly recordedCount: number;
        /** @maxItems 8 */
        readonly entries: readonly BrowserProgramActivityCall[];
    };
}

/**
 * 局部记录的纯文本预览。截断不修改轨迹中的原文。
 *
 * @example
 * ```ts
 * const preview: BrowserProgramActivityPreview = { text: "return 7;", truncated: false };
 * ```
 */
export interface BrowserProgramActivityPreview {
    /** @maxLength 2400 */
    readonly text: string;
    readonly truncated: boolean;
}

/**
 * 由已提交程序身份和调用序号确认的子工具摘要。
 *
 * @remarks
 * 只包含既有白名单字段，不包含子工具原始参数、完整结果或原始异常。
 *
 * @example
 * ```ts
 * const call: BrowserProgramActivityCall = { callIndex: 0, sequence: 6, toolId: "read_file", status: "completed" };
 * ```
 */
export interface BrowserProgramActivityCall {
    /** @asType integer
     * @minimum 0
     * @maximum 127 */
    readonly callIndex: number;
    /** @asType integer
     * @minimum 1
     * @maximum 9007199254740991 */
    readonly sequence: number;
    /** @pattern \S */
    readonly toolId: string;
    readonly status: BrowserActivityToolState["status"] | "waiting" | "outcome-unknown";
    /** @maxLength 240 */
    readonly inputSummary?: string;
    /** @maxLength 500 */
    readonly summary?: string;
    /** 该调用存在已提交的失败尝试或额外尝试。 */
    readonly retried?: true;
}

/**
 * 同一提交边界的 Browser 控制快照。
 *
 * @remarks
 * `session` 是 Runtime 一致会话状态，拥有 Run 状态、队列修订、交互引用与执行
 * 所有者；`goal` 是同一 Run 的完整 Goal 控制投影，拥有待处理 Action、完整交互
 * 视图与队列明细。两者共同构成可直接替换页面控制状态的权威来源，仅由
 * `state_sync` 携带；增量事件不得伪造快照。
 *
 * @example
 * ```ts
 * if (event.type === "state_sync" && event.snapshot !== undefined) {
 *     applyControlSnapshot(event.snapshot);
 * }
 * ```
 */
export interface BrowserControlSnapshot {
    /** 同一 Run 的完整 Goal 控制投影。 */
    readonly goal: BrowserGoalSessionState;
    /** 同一订阅的 Runtime 一致会话状态。 */
    readonly session: BrowserSessionState;
}

/** Browser 控制投影的可失效作用域。 */
export type BrowserControlScope =
    | "session"
    | "activity"
    | "trajectory"
    | "metrics"
    | "goals"
    | "grants"
    | "permission"
    | "model";

/**
 * Goal/Workspace 作用域的统一控制命令。
 *
 * @remarks
 * `intentId` 是客户端控制身份，不写入 Goal Snapshot；`session_input` 复用其
 * `input.inputId` 作为同一身份。`permission_profile` 是 workspace 作用域，其余命令
 * 必须携带目标 `goalId`。
 */
export type BrowserControlIntentCommand =
    | {
        readonly kind: "create_session";
        /** @maxItems 4 */
        readonly textAttachments?: readonly BrowserTextAttachment[];
        /** 与直接创建端点相同；不得通过控制命令授予文件访问权限。 */
        readonly skillSelection?: BrowserSkillSelection | null;
        readonly reasoningEffort?: BrowserReasoningEffort;
        /** @pattern \S */
        readonly intentId: string;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly inputId: string;
        readonly intent: string;
        /** @pattern \S */
        readonly modelId?: string;
        /** 首个 Run 的连接名；提供时须同时指定 `modelId`。
         * @pattern \S
         * @maxLength 128 */
        readonly name?: string;
    }
    | {
        readonly kind: "session_input";
        /** @pattern \S */
        readonly intentId: string;
        /** @pattern \S */
        readonly goalId: string;
        readonly input: BrowserSessionInputCommand;
    }
    | {
        readonly kind: "model_selection";
        /** @pattern \S */
        readonly intentId: string;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        /** 等待点换模时必须与读取到的会话修订一致；终态 Run 预选可省略。 */
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly commitRevision?: number;
        /** @pattern \S */
        readonly modelId: string;
        /** 连接实例名，即 `providers.<family>.<name>` 中的 `name`。
         * @pattern \S */
        readonly name?: string;
        /** Desktop 的 blocked 等待点选模忽略此默认值写入请求。 */
        readonly persistAsDefault: boolean;
    }
    | {
        readonly kind: "permission_profile";
        /** @pattern \S */
        readonly intentId: string;
        readonly profile: BrowserPermissionProfile;
        /** @asType integer
         * @maximum 9007199254740991
         * @minimum 0 */
        readonly expectedRevision: number;
    }
    | {
        readonly kind: "exemption_revoke";
        /** @pattern \S */
        readonly intentId: string;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        /** @pattern \S */
        readonly exemptionId: string;
    }
    | {
        readonly kind: "architecture_proposal_dismiss";
        /** @pattern \S */
        readonly intentId: string;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
    }
    | {
        readonly kind: "goal_archive";
        /** @pattern \S */
        readonly intentId: string;
        /** @pattern \S */
        readonly goalId: string;
        readonly archived: boolean;
    }
    | {
        readonly kind: "goal_delete";
        /** @pattern \S */
        readonly intentId: string;
        /** @pattern \S */
        readonly goalId: string;
    }
    | {
        readonly kind: "action_review";
        /** @pattern \S */
        readonly intentId: string;
        /** @pattern \S */
        readonly goalId: string;
        /** @pattern \S */
        readonly runId: string;
        /** @pattern \S */
        readonly actionId: string;
        readonly input?: BrowserJsonValue;
        readonly scope?: BrowserActionReviewScope;
    };

/**
 * 控制命令的成功结果。
 *
 * @remarks
 * `kind` 与 `BrowserControlIntentCommand` 的判别式一致，`result` 复用该命令既有的
 * wire 结果类型。收据必须按命令类型校验结果：不同命令的结果字段高度重叠，缺少
 * 判别式时无法把一份结果唯一归属到某个命令。
 */
export type BrowserControlIntentResult =
    | { readonly kind: "create_session"; readonly result: BrowserCreateSessionResult }
    | { readonly kind: "session_input"; readonly result: BrowserSessionInputResult }
    | { readonly kind: "model_selection"; readonly result: BrowserModelSelectionResult }
    | { readonly kind: "permission_profile"; readonly result: BrowserPermissionProfileResult }
    | { readonly kind: "exemption_revoke"; readonly result: BrowserPermissionExemptionResult }
    | { readonly kind: "architecture_proposal_dismiss"; readonly result: { readonly ok: true } }
    | { readonly kind: "goal_archive"; readonly result: BrowserGoalArchiveResult }
    | { readonly kind: "goal_delete"; readonly result: BrowserGoalDeleteResult }
    | { readonly kind: "action_review"; readonly result: BrowserActionReviewResult };

/** 控制命令的受理收据；只表达受理结果，不表达 Runtime 事实。 */
export type BrowserControlReceipt =
    | {
        readonly intentId: string;
        readonly status: "accepted" | "existing";
        readonly result: BrowserControlIntentResult;
    }
    | {
        readonly intentId: string;
        readonly status: "rejected";
        readonly error: string;
        readonly refresh?: boolean;
        /** @asType integer
         * @maximum 9007199254740991 */
        readonly actualRevision?: number;
    }
    | { readonly intentId: string; readonly status: "unknown" };

/** 单个工具活动的公开控制状态。 */
export interface BrowserToolActivity {
    /** @pattern \S */
    readonly actionId: string;
    /** @pattern \S */
    readonly executionUnitId?: string;
    /** @pattern \S */
    readonly toolId?: string;
    /** @asType integer
     * @maximum 9007199254740991
     * @minimum 1 */
    readonly attempt?: number;
    readonly phase: "started" | "attempting" | "retrying" | "result_pending" | "observed_committed" | "unknown";
    readonly outcome?: "success" | "failure";
    readonly summary?: string;
    readonly reason?: string;
}

/** 控制事实事件；包含同步、命令结果与 Run／交互控制事实。 */
export type BrowserControlEvent = Extract<
    BrowserGoalEvent,
    {
        readonly type:
            | "state_sync"
            | "state_committed"
            | "input_result"
            | "run_status_changed"
            | "run_result"
            | "interaction_opened"
            | "interaction_settled"
            | "tool_activity"
            | "stream_fault"
            | "closed";
    }
>;

/** 内容事实事件；生成正文、候选与正式消息保持既有语义。 */
export type BrowserContentEvent = Extract<
    BrowserGoalEvent,
    {
        readonly type:
            | "activity"
            | "message_committed";
    }
>;


/**
 * Goal 执行目录中某一层的可见直接子项；路径均相对冻结执行根，游标不可跨目录或项目复用。
 * @example
 * ```ts
 * const page: BrowserGoalDirectoryPage = { path: "", entries: [{ name: "src", path: "src", kind: "directory" }] };
 * ```
 */
export interface BrowserGoalDirectoryPage {
    /** 所列目录的相对路径，空串表示根。 */
    readonly path: string;
    /** 仅返回当前页的可见普通目录与文件，不包含正文。 @maxItems 200 */
    readonly entries: readonly { readonly name: string; readonly path: string; readonly kind: "directory" | "file" }[];
    /** 服务端生成的续页凭据；不存在表示本页已到底。 */
    readonly nextCursor?: string;
}

/** 当前订阅对象可能已变，客户端须通过既有授权读取确认。 */
export interface BrowserGoalFileInvalidation {
    /** 需要重新查询的已订阅目录；不含新条目、正文或绝对路径。 @maxItems 32 */
    readonly directories: readonly string[];
    /** 当前订阅文件需要重新读取。 */
    readonly file: boolean;
}

/**
 * 从指定 Goal 当前执行目录读取的、有界 UTF-8 文档；不是历史 Run 证据。
 * @example
 * ```ts
 * const file: BrowserGoalFileText = { path: "src/main.ts", text: "" };
 * ```
 */
export interface BrowserGoalFileText {
    /** 经服务端复核的根内相对路径。 */
    readonly path: string;
    /** 只读展示的完整正文；空文件返回空串。 */
    readonly text: string;
}

/**
 * 源码与声明行取自经过同一内容指纹校验的文档；不接受客户端推测的行号。
 * @example
 * ```ts
 * const source: BrowserGoalFunctionSource = { path: "src/a.ts", text: "function a() {}", line: 1 };
 * ```
 */
export interface BrowserGoalFunctionSource extends BrowserGoalFileText {
    /** 函数声明的 1-based 行号。
     * @asType integer
     * @minimum 1 */
    readonly line: number;
}

/**
 * 可编辑当前文件的已验证版本；不供 Run 记录或签名函数预览使用。
 * @example
 * ```ts
 * const file: BrowserGoalFileEditor = { path: "src/main.ts", text: "", version: "server-token", hasPrevious: false };
 * ```
 */
export interface BrowserGoalFileEditor {
    /** 当前 Goal 执行根内的相对路径。 */
    readonly path: string;
    /** 完整、有界的 UTF-8 源文本。 */
    readonly text: string;
    /** 绑定宿主、Goal、根、路径以及内容／文件节点的服务端版本，不可跨文件复用。 */
    readonly version: string;
    /** 同一作用域有可读取的上次版本。读取不改变磁盘源文件。 */
    readonly hasPrevious: boolean;
}

/**
 * 用户明确提交一次现有文本文件保存；不支持强制覆盖、重命名或创建。
 * @example
 * ```ts
 * const command: BrowserGoalFileSaveInput = { version: "server-token", text: "replacement" };
 * ```
 */
export interface BrowserGoalFileSaveInput {
    /** 最近一次编辑状态读取时由服务端签发的版本。 @maxLength 1024 */
    readonly version: string;
    /** 要保存的完整正文，服务端验证 256 KiB UTF-8 字节上限。 @maxLength 262144 */
    readonly text: string;
}

/**
 * 已结算 Run 的受限文件写入审阅。仅比较有连续证据的文件版本，不等同于仓库差异。
 * @remarks
 * complete 仅覆盖本 Run 已确认的工具写入；partial 表示范围有缺口，unavailable 表示
 * 无法给出可靠比较。后两者即使没有文件也不能解释为没有改动。
 * @example
 * ```ts
 * const review: BrowserRunChanges = {
 *   goalId: "g", runId: "r", committedThroughSequence: 12, status: "complete", reasons: [], files: [],
 * };
 * ```
 */
export interface BrowserRunChanges {
    readonly goalId: string;
    readonly runId: string;
    /** @minimum 0 */
    readonly committedThroughSequence: number;
    readonly status: "complete" | "partial" | "unavailable";
    readonly reasons: readonly ("unsupported_tool" | "missing_evidence" | "discontinuous" | "limited" | "unconfirmed")[];
    /** 执行根内安全的相对路径。不可核实的文件不提供差异正文。 */
    readonly files: readonly {
        readonly path: string;
        readonly kind: "created" | "modified" | "deleted" | "unavailable";
    }[];
}

/**
 * 在同一 Run 水位核验过的单文件写入前后正文。null 表示该侧不存在，空文件用空字符串。
 * @remarks 只读记录不随磁盘、暂存区或编辑草稿变化；定位当前源码前须复核正文。
 * @example
 * ```ts
 * const file: BrowserRunChangeFile = {
 *   goalId: "g", runId: "r", committedThroughSequence: 12, path: "sample.ts", before: null, after: "",
 * };
 * ```
 */
export interface BrowserRunChangeFile {
    readonly goalId: string;
    readonly runId: string;
    /** @minimum 0 */
    readonly committedThroughSequence: number;
    readonly path: string;
    readonly before: string | null;
    readonly after: string | null;
}

/**
 * 用户要求、阶段条件与项目检查的只读核验结果。阶段提议不证明通过，响应省略原始输出与工作区印记。
 *
 * @example
 * ```ts
 * const { requirements } = await api.goalVerification(goalId);
 * ```
 */
export interface BrowserGoalVerification {
    /** 按来源区分用户要求、阶段提议和已观察到的项目检查；序号指向提交的观察。 */
    readonly criteria?: readonly {
        readonly source: "user" | "stage" | "observed";
        readonly label: string;
        readonly status: "passed" | "failed" | "stale" | "unverified";
        readonly runId?: string;
        readonly sequence?: number;
        readonly metric?: {
            readonly name: string;
            readonly operator: ">=" | "<=";
            readonly target: number;
            readonly unit: string;
            readonly current: number;
            readonly best: number;
            readonly trend: "initial" | "improved" | "plateau" | "regressed";
        };
    }[];
    /** @pattern \S */
    readonly goalId: string;
    /** @pattern \S */
    readonly currentRunId: string;
    /** 较早的 Run 已被预算裁剪或部分轨迹无法读取，不能把缺证当成未曾执行。 */
    readonly historyPartial: boolean;
    /**
     * 尚适用的用户要求，及在当前工作区能够确认和不能确认的部分。
     *
     * @maxItems 16
     */
    readonly requirements: readonly {
        readonly id: string;
        /** @asType integer */
        readonly requestedRunNumber: number;
        /** @maxItems 16 */
        readonly scopes: readonly string[];
        readonly status: "passed" | "failed" | "unverified";
        readonly reason: "not_run" | "partial_scope" | "output_incomplete" | "workspace_changed"
            | "workspace_unavailable" | "scope_unspecified" | "history_partial" | null;
        readonly unverifiedScopes: readonly string[];
    }[];
    /**
     * 由实际 Bash 启动、结束和提交 Observation 绑定的有界历史。工作区过期不会篡改历史结果。
     *
     * @maxItems 12
     */
    readonly evidence: readonly {
        readonly runId: string;
        /** @asType integer */
        readonly runNumber: number;
        /** @asType integer */
        readonly sequence: number;
        /** 记录所在 Run 的提交水位，定位 Trajectory 时不可替换为当前 Run 的值。 @asType integer */
        readonly watermark: number;
        /** @maxLength 2048 */
        readonly command: string;
        /** @maxItems 32 */
        readonly paths: readonly string[];
        /** @asType integer */
        readonly exitCode: number;
        /** 当前工作区与当时执行的文件版本一致。 */
        readonly current: boolean;
        readonly counts: {
            /** @asType integer */
            readonly tests: number;
            /** @asType integer */
            readonly passed: number;
            /** @asType integer */
            readonly failed: number;
            /** @asType integer */
            readonly skipped: number;
            /** @asType integer */
            readonly cancelled: number;
            /** @asType integer */
            readonly todo: number;
        } | null;
    }[];
}

/** 用户为一条验收标准明确批准的只读检查。仓库由宿主绑定到登记时的主目录。 */
export type BrowserAssistantCheck = {
    criterion: string;
    executable: string;
    args: readonly string[];
};

/** Assistant 的用户输入；环境从已认证的宿主路由绑定，角色、工具和委派不能由客户端指定。 */
export type BrowserAssistantCommand =
    | { kind: "delegate"; requestId: string; objective: string; acceptanceCriteria: readonly string[]; maxRequests: number; model?: {name:string;modelId:string}; checks?: readonly BrowserAssistantCheck[] }
    | { kind: "answer"; goalId: string; decisionId: string; approved: boolean }
    | { kind: "retry"; goalId: string; model?: {name:string;modelId:string} }
    | { kind: "control"; goalId:string; delegationId:string; runId:string; generation:string; requestId:string; action:"pause"|"resume"|"cancel" }
    | { kind: "confirm_effect"; goalId:string; delegationId:string; runId:string; generation:string; operationId:string; revision:number; observed:string };

/** 需要由用户裁决的不可变提案。权限批准仅对应原委派的具体操作，不是全局授权。 */
export type BrowserAssistantProposal =
    | { kind: "budget"; additionalRequests: number }
    | { kind: "criteria"; acceptanceCriteria: readonly string[] }
    | { kind: "permission"; operationId: string; tool: string; scope: string };

/** 按环境读取的工作与决定，不带模型消息、凭证或其他 Goal 的私有上下文。 */
export type BrowserAssistantSnapshot = {
    environmentId: string;
    /** 当前宿主是否具备隔离执行检查的能力；不是具体命令的权限。 */
    checksAvailable: boolean;
    goals: readonly {
        goalId: string;
        objective: string;
        acceptanceCriteria: readonly string[];
        usedRequests: number;
        maxRequests: number;
        blocked: boolean;
        execution: "queued" | "running" | "idle" | "needs_attention";
        candidates: readonly {repositoryId:string;commit:string}[];
        /** 原始授权可见；标准改变后不得用不匹配的检查执行验收。 */
        checks: readonly BrowserAssistantCheck[];
        /** 仅当前候选的独立检查结果；过期证据不作为现状展示。 */
        evidence: readonly {criterion:string;passed:boolean;evidence:string}[];
        model: {name:string;modelId:string} | null;
        workers: readonly {
            delegationId:string; responsibility:string; state:"available"|"running"|"waiting"|"idle"|"paused";
            /** 最近一次已落盘的公开汇报，并非当前 Run 的执行状态或 Goal 验收结果。 */
            report: {runId:string;summary:string;position:string} | null;
            control: {runId:string;generation:string; unknown: {revision:number;operationId:string;tool:string;targetHint?:string} | null} | null;
        }[];
        verdict: "unreviewed" | "pending" | "failed" | "stale" | "accepted";
        decisions: readonly {
            decisionId: string;
            delegationId: string;
            impact: string;
            proposal: BrowserAssistantProposal;
            state: "pending" | "approved" | "declined";
        }[];
    }[];
};

/** 已冻结的 Responses 连接修订与模型。模型名不是连接或凭据的身份。 */
export type SupervisionBinding = { connectionId: string; revision: number; modelId: string; runtimeId: "codex"; profileId: string };
export type SupervisionRoles = { assistant: SupervisionBinding; supervisor: SupervisionBinding; worker: SupervisionBinding; verifier: SupervisionBinding };
/** 用户确认的检查逐项绑定参数向量，禁止交由 Shell 拼接。 */
export type SupervisionBrief = {
    objective: string;
    files: string[];
    maxTurns: number;
    checks: Array<{ criterion: string; executable: string; args: string[] }>;
};
/** 草稿修订只在所属环境内递增。提交后保留修订，旧确认不能消费另一份草稿。 */
export type SupervisionDeskState = {
    revision: number;
    draft?: SupervisionBrief;
    messages: Array<{ speaker: "user" | "assistant"; text: string }>;
    goals: Array<{ id: string; brief: SupervisionBrief; revision: number; state: string;
        used: number; reserved: number; remaining: number; reason: string;
        decisions: Array<{ id: string; revision: number; detail: string; state: string }>;
        delegations: Array<{ id: string; instruction: string; state: string; version: string; revision: number }>;
        candidate: string; evidence: string[];
    }>;
};
/** Desktop 管理命令；只有写入连接时接收秘密，读取投影永不回传。 */
export type SupervisionCommand =
    | { kind: "control"; environmentId: string; goalId: string; delegationId: string | null; revision: number; action: "pause" | "resume" | "cancel" }
    | { kind: "draft"; environmentId: string; revision: number; brief: SupervisionBrief }
    | { kind: "ask"; environmentId: string; revision: number; message: string }
    | { kind: "confirm"; environmentId: string; revision: number; requestId: string; brief: SupervisionBrief }
    | { kind: "answer"; environmentId: string; goalId: string; decisionId: string; revision: number; approve: boolean }
    | { kind: "connection"; protocol: "responses"; label: string; endpoint: string; secret: string; id?: string; revision?: number }
    | { kind: "environment"; name: string; root: string; workers: number; bindings: SupervisionRoles };
/** 当前注册的仓库身份和基线；写入或恢复前还必须重新核对文件系统。 */
export type SupervisionRepository = { root: string; device: string; inode: string; gitDir: string; gitDevice: string; gitInode: string; baseline: string };
export type SupervisionSnapshot = {
    connections: Array<{ id: string; label: string; endpoint: string; revision: number }>;
    environments: Array<{ id: string; supervisor: string; name: string; repository: SupervisionRepository; bindings: SupervisionRoles; workers: number; desk: SupervisionDeskState }>;
};
