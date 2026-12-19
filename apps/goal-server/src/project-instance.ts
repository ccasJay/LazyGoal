import { processSuperGoalCollaborations, SuperGoalWorkspaceUnavailableError } from "./runtime/index";
import { existsSync } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { join } from "node:path";

import {
    ensureProjectManifest,
    ensureSecureConfigFile,
    ensureSecureHomeDirectories,
    ensureSecureProjectDirectories,
    resolveLazyGoalHomePaths,
    resolveProjectHomePaths,
} from "../../../packages/config/src/index";
import type {
    ActionApprovalReviewResult,
    ActionApprovalScope,
    Goal,
    GoalCatalogScan,
    GoalInteractionView,
    GoalModelSelection,
    GoalTextAttachment,
    SkillSelection,
    GoalSessionState,
    GoalUserAction,
    InteractionDetail,
    InteractionDetailResult,
    InteractionViewRef,
    JsonValue,
    SessionInputKind,
    SessionInputReceipt,
    SessionMessageListResult,
    SessionMessageQuery,
    SessionOutputEvent,
} from "../../../packages/runtime/src/index";
import { DEFAULT_LIFECYCLE_GRACE_PERIOD_MS, SessionInputAdmission, hasUnsettledSessionWork } from "../../../packages/runtime/src/index";
import { isLiveEvent, type BrowserGoalEvent } from "../../../packages/web-contracts/src/index";
import {
    refreshArchitectureCrap,
    type BrowserGoalApiPort,
    type BrowserGoalWorkspaceMount,
    type CrapRefreshResult,
} from "../../../packages/browser/src/index";
import type { GoalTriggerContext } from "../../../packages/runtime/src/domain";
import type { Trigger } from "../../../packages/runtime/src/trigger";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { GoalSnapshotProtocolError } from "../../../packages/storage/src/goal-snapshot";
import { SupervisorOwnership } from "../../../packages/storage/src/supervisor-ownership";
import { validateAuthorizedTrigger, type TriggerIngressPrincipal } from "../../../packages/storage/src/trigger-ingress";
import { TriggerStore } from "../../../packages/storage/src/trigger-store";
import type {
    TriggerGoalQueueRecord,
    TriggerWorkerRecoveryRecord,
} from "../../../packages/storage/src/trigger-store";
import type { BrowserUnreadableGoal } from "../../../packages/browser/src/index";
import { createProjectGoalApiPort } from "./project-goal-api";
import { readProjectGoalFileRoot } from "./project-file-root";
import { createArchitectureApprovalVerifier } from "./architecture-access";
import type { GoalFileRoot } from "../../../packages/browser/src/index";
import {
    additionalFolderRoots,
    isFolderMounted,
    mainFolderPath,
    readRegisteredProject,
} from "./project-folders";
import type { ProjectRegistry } from "./project-registry";
import {
    WorkerScheduler,
    DESKTOP_PROJECT_RUNTIME_ENV,
    allocateGoalWorkspace,
    WorkerExecutionUnavailableError,
    admitTrigger,
    createRuntimeComposition,
    deriveTriggerName,
    resolveWorkspaceRoot,
    resumeUnroutedWorkTriggers,
    resumeUnroutedWorkTrigger,
    summarizeTriggerName,
    type CommittedAnswerPush,
    type RuntimeComposition,
    type WorkerQueueInput,
    type WorkerQueueInputOutcome,
} from "./runtime/index";

/**
 * 宿主打开一个项目实例所需的身份。
 *
 * @remarks
 * `projectId` 来自项目登记表，是实例映射与项目数据目录的唯一依据；`mainFolderRoot`
 * 是该项目的当前主目录。项目数据目录由项目标识在 LazyGoal Home 中解析，不随主目录
 * 移动而变化。
 *
 * @example
 * ```ts
 * const request: LocalProjectOpenRequest = { projectId, mainFolderRoot: "/workspace/project" };
 * ```
 */
export interface LocalProjectOpenRequest {
    /** 登记表中的项目稳定标识。 */
    readonly projectId: string;
    /** 项目主目录的当前路径；项目还没有主目录时为 `null`。 */
    readonly mainFolderRoot: string | null;
}

/**
 * 已解析的项目身份与存储位置。
 *
 * @example
 * ```ts
 * const identity = await resolveLocalProjectIdentity(request, process.env);
 * ```
 */
export interface LocalProjectIdentity {
    /** 登记表中的项目稳定标识。 */
    readonly projectId: string;
    /** 主目录规范化后的执行根；Goal 的工具与沙箱从这里开始。 */
    readonly workspaceRoot: string;
    /** 该项目的 Trigger、锁与 Goal 数据目录。 */
    readonly dataDirectory: string;
}

/**
 * 项目没有主目录时拒绝打开。
 *
 * @remarks
 * 只有登记项存在但 `mainFolderId` 为 `null`（或目录已被移除）时触发；调用方应提示用户
 * 先为该目录指定主目录，而不是把它当作路径错误。
 *
 * @example
 * ```ts
 * try {
 *     await host.openProject({ projectId, mainFolderRoot: null });
 * } catch (error) {
 *     if (error instanceof ProjectMainFolderRequiredError) console.warn(error.code);
 * }
 * ```
 */
export class ProjectMainFolderRequiredError extends Error {
    /** 稳定错误码，供宿主映射 HTTP 状态。 */
    readonly code = "project_main_folder_required";

    /** @param projectId - 缺少主目录的项目标识，用于诊断。 */
    constructor(projectId: string) {
        super(`Project ${projectId} has no main folder`);
        this.name = "ProjectMainFolderRequiredError";
    }
}

/** 创建 Goal 的输入；`goalId` 省略时由 Runtime 生成。
 *
 * @example
 * ```ts
 * const request: CreateGoalRequest = { inputId: "input-1", intent: "Inspect the repository" };
 * ```
 */
export interface CreateGoalRequest {
    /** 原始浏览器创建参数的稳定指纹，同身份重试时不重新解析绑定。 */
    readonly requestKey?: string;
    /** 此次用户创建时显式提交的引用。 */
    readonly skillSelection?: SkillSelection | null;
    readonly goalId?: string;
    /** 调用方持有的稳定输入标识，用于持久化 Trigger 身份。 */
    readonly inputId: string;
    readonly intent: string;
    /** 显式选择内置父角色；普通 Harness 省略。 */
    readonly goalMode?: "supergoal";
    /** 已验证并随首条用户消息冻结的文本附件。 */
    readonly textAttachments?: readonly GoalTextAttachment[];
    /** 已在宿主边界解析的模型选择；省略时使用实例默认选择。 */
    readonly modelSelection?: GoalModelSelection;
}

/** 提交结构化人工回复所需的目标与输入。
 *
 * @example
 * ```ts
 * const request: RespondToGoalRequest = { goalId, runId, requestId, inputId: "answer-1", action };
 * ```
 */
export interface RespondToGoalRequest {
    readonly goalId: string;
    readonly runId: string;
    /** 当前等待的请求或 Action 标识。 */
    readonly requestId: string;
    /** 调用方持有的稳定输入标识，用于持久化 Trigger 身份。 */
    readonly inputId: string;
    /** 直接复用 Runtime 已定义的 Goal 用户动作。 */
    readonly action: GoalUserAction;
}

/** 一次已受理并完成路由的人工回复。
 *
 * @example
 * ```ts
 * const result: RespondToGoalResult = { goalId, runId, inputId: "answer-1" };
 * ```
 */
export interface RespondToGoalResult {
    readonly goalId: string;
    readonly runId: string;
    readonly inputId: string;
}

/** 当前等待的交互视图与完整审阅内容。
 *
 * @remarks
 * `view` 用于识别等待种类与允许的决定；`detail` 提供问题正文或待审 Action 的
 * canonical 输入。两者来自同一次已提交快照，不会与其他等待拼接。
 *
 * @example
 * ```ts
 * const interaction = await project.readInteraction(goalId);
 * if (interaction?.view.kind === "question") console.log(interaction.detail);
 * ```
 */
export interface ProjectInteraction {
    /** 当前可决定的等待视图。 */
    readonly view: GoalInteractionView;
    /** 与视图身份一致的完整审阅内容。 */
    readonly detail: InteractionDetail;
}

/** 审批预检的 Goal、Run、Action 与拟修订范围。
 *
 * @remarks
 * 预检只读，不保存批准、不激活授权、不解除等待；调用方应在提交修订时原样带回
 * 返回的 `reviewRef`。
 *
 * @example
 * ```ts
 * const review = await project.reviewActionApproval(goalId, { runId, actionId, scope: "action" });
 * ```
 */
export interface ReviewActionApprovalRequest {
    /** 等待所属的 Run 身份。 */
    readonly runId: string;
    /** 当前待审批 Action 的稳定标识。 */
    readonly actionId: string;
    /** 拟审阅的最终参数；省略表示按原请求审阅。 */
    readonly input?: JsonValue | undefined;
    /** 拟申请的授权期限；省略表示单次放行。 */
    readonly scope?: ActionApprovalScope | undefined;
}

/** 从已确认退出的 Worker 检查点恢复原 Run。
 *
 * @remarks
 * `commitRevision` 必须与当前快照一致；运行中的 Goal 可能已产生外部副作用，
 * 只有显式确认未知副作用后才能恢复。恢复继续原 Run，不创建新的 Goal。
 *
 * @example
 * ```ts
 * await project.resume({ goalId, runId, commitRevision: 4, inputId: "resume-1" });
 * ```
 */
export interface ResumeGoalRequest {
    /** 目标 Goal 的稳定标识。 */
    readonly goalId: string;
    /** 要恢复的原 Run 身份。 */
    readonly runId: string;
    /** 调用方读取到的当前提交修订。 */
    readonly commitRevision: number;
    /** 调用方持有的稳定输入标识。 */
    readonly inputId: string;
    /** 运行中 Goal 可能已产生外部副作用时的显式确认。 */
    readonly acknowledgeUnknownEffects?: boolean | undefined;
}

/** 已受理恢复请求的稳定引用。
 *
 * @example
 * ```ts
 * const result: ResumeGoalResult = { goalId, runId, inputId: "resume-1" };
 * ```
 */
export interface ResumeGoalResult {
    /** 被恢复的 Goal。 */
    readonly goalId: string;
    /** 继续执行的原 Run。 */
    readonly runId: string;
    /** 本次恢复的输入身份。 */
    readonly inputId: string;
}

/** 用显式用户文本解除 blocked 等待。
 *
 * @remarks
 * 只适用于没有待回答问卷或待审批 Action 的 `waiting` Run；输入文本会作为真实用户
 * 消息与恢复事实同次提交，继续原 Run。Worker 已在确认退出后进入恢复检查点时，
 * 调用方应改用 {@link ProjectInstance.resume}。
 *
 * @example
 * ```ts
 * await project.resumeBlocked({ goalId, runId, commitRevision: 4, inputId: "resume-1", content: "继续执行" });
 * ```
 */
export interface ResumeBlockedGoalRequest {
    /** 目标 Goal 的稳定标识。 */
    readonly goalId: string;
    /** 要恢复的原 Run 身份。 */
    readonly runId: string;
    /** 调用方读取到的当前提交修订。 */
    readonly commitRevision: number;
    /** 调用方持有的稳定输入标识。 */
    readonly inputId: string;
    /** 非空的显式用户文本。 */
    readonly content: string;
}

/**
 * 手动重试失败 Run 中未完成的模型阶段。
 *
 * @remarks
 * 只适用于已结算的 `failed` Run；重试沿用原 Run 身份与已提交的工作。执行由新的 Worker
 * 按该项目自己的队列状态重新派发，本请求不等待模型结果。
 *
 * @example
 * ```ts
 * await project.retryFailedRun({ goalId, runId, commitRevision: 4, inputId: "retry-1" });
 * ```
 */
export interface RetryFailedRunRequest {
    /** 目标 Goal 的稳定标识。 */
    readonly goalId: string;
    /** 失败 Run 的稳定标识。 */
    readonly runId: string;
    /** 调用方读取到的当前提交修订。 */
    readonly commitRevision: number;
    /** 调用方持有的稳定输入标识。 */
    readonly inputId: string;
}

/** 已受理的失败模型阶段重试引用。 */
export type RetryFailedRunOutcome =
    | { readonly ok: true }
    | { readonly ok: false; readonly error: string };

/** 已受理的 blocked 恢复引用。
 *
 * @example
 * ```ts
 * const result: ResumeBlockedGoalOutcome = { ok: true, goalId, runId, inputId: "resume-1" };
 * ```
 */
export type ResumeBlockedGoalOutcome =
    | {
        readonly ok: true;
        /** 被恢复的 Goal。 */
        readonly goalId: string;
        /** 继续执行的原 Run。 */
        readonly runId: string;
        /** 本次恢复的输入身份。 */
        readonly inputId: string;
    }
    | {
        readonly ok: false;
        /** 稳定的业务拒绝码；调用方据此展示或重试。 */
        readonly error: string;
    };

/** 一条已持久化输入的项目级收据。
 *
 * @remarks
 * 统一覆盖 Worker Trigger 与 Runtime 输入账本，省略 Runtime 内部摘要字段；调用方
 * 以 `inputId` 判断输入是否已受理、是否仍待处理或已应用。
 *
 * @example
 * ```ts
 * const receipt: ProjectInputReceipt = {
 *     goalId: "goal-1", inputId: "input-1", kind: "message", sequence: 1,
 *     status: "applied", admittedAtRevision: 2,
 * };
 * ```
 */
export interface ProjectInputReceipt {
    readonly goalId: string;
    readonly inputId: string;
    readonly kind: SessionInputKind;
    readonly sequence: number;
    readonly status: "pending" | "applied" | "cleared" | "rejected";
    /** 已受理中断的明确拒绝原因，不表示 Worker 通道故障。 */
    readonly rejection?: "RUN_NOT_FOUND" | "RUN_NOT_RUNNING" | "INTERRUPT_CONFLICT";
    readonly admittedAtRevision: number;
    readonly targetRunId?: string | undefined;
    readonly appliedRunId?: string | undefined;
    readonly messageIndex?: number | undefined;
}

/** 按输入身份查询项目收据的结果。 */
export type ProjectInputQueryResult =
    | { readonly ok: true; readonly found: false }
    | { readonly ok: true; readonly found: true; readonly receipt: ProjectInputReceipt }
    | { readonly ok: false; readonly error: "GOAL_NOT_FOUND" | "input_read_failed" };

/** 项目事件源中的 Worker 公开活动。
 *
 * @remarks
 * Worker 在独立进程中产生活动，经 Scheduler 进入项目事件源；本地宿主与 Web
 * 适配器消费同一份来源，不自行订阅 Worker 通道。
 *
 * @example
 * ```ts
 * const event: ProjectWorkerActivity = { type: "activity", goalId, runId, activity };
 * ```
 */
export type ProjectWorkerActivity = Extract<BrowserGoalEvent, { readonly type: "activity" }>;

/**
 * 项目级 Goal 事件。
 *
 * @remarks
 * `state_sync` 是可直接应用的已提交状态；`session` 携带 Runtime 会话的其余公开
 * 输出；`worker` 携带独立 Worker 的公开生成活动；`committed_answer` 是 Supervisor
 * 成功保存后推送的正式答复。恢复记录或执行归属变化会在没有新快照时也重发
 * `state_sync`。消费者按 `type` 分派，HTTP 与桌面各自编码传输格式。
 *
 * @example
 * ```ts
 * for await (const event of subscription.events) {
 *     if (event.type === "worker") console.log(event.event.activity.kind);
 * }
 * ```
 */
export type ProjectGoalEvent =
    | { readonly type: "state_sync"; readonly state: GoalSessionState }
    | {
        readonly type: "session";
        readonly event: Exclude<SessionOutputEvent, { readonly type: "state_sync" | "stream_fault" | "closed" }>;
    }
    | { readonly type: "worker"; readonly event: ProjectWorkerActivity }
    | { readonly type: "committed_answer"; readonly push: CommittedAnswerPush }
    | {
        readonly type: "stream_fault";
        readonly code: "gap" | "read_failed" | "backpressure" | "publisher_closed";
        readonly resync: readonly string[];
    }
    | {
        readonly type: "closed";
        readonly reason: "backpressure" | "closed" | "publisher_closed";
    };

/**
 * 一个 Goal 的已提交状态与后续项目事件。
 *
 * @remarks
 * 建立订阅时先产生一次 `state_sync`，随后合并 Runtime 输出、独立 Worker 的实时
 * 活动、正式答复推送与恢复状态变化。订阅独立于执行所有权；关闭只释放本订阅资源，
 * 不取消 Run。
 *
 * @example
 * ```ts
 * const subscription = await project.subscribeGoal(goalId);
 * if (subscription !== undefined) {
 *     for await (const event of subscription.events) console.log(event.type);
 * }
 * ```
 */
export interface ProjectGoalSubscription {
    /** 订阅的 Goal 稳定标识。 */
    readonly goalId: string;
    /** 建立订阅时读取到的最新已提交会话状态。 */
    readonly state: GoalSessionState;
    /** 以 `state_sync` 开头的单消费者项目事件流。提前结束迭代会释放订阅。 */
    readonly events: AsyncIterable<ProjectGoalEvent>;
    /** 幂等释放本订阅的队列、监听与会话句柄；不改变 Goal 执行。 */
    close(): void;
}

/**
 * 解析登记项对应的项目身份与数据目录。
 *
 * @remarks
 * 执行根取主目录的 `realpath`，因此符号链接指向同一次读取；项目数据目录固定为
 * `<LAZYGOAL_HOME>/projects/<projectId>`，与主目录位置和 Git 仓库无关。本函数不创建
 * 目录或清单，也不读取登记表。
 *
 * @param request - 项目标识与主目录。
 * @param env - 解析 `LAZYGOAL_HOME` 的进程环境。
 * @returns 项目标识、规范化执行根与项目数据目录。
 * @throws `ProjectMainFolderRequiredError` 当项目还没有主目录时抛出。
 * @throws 主目录不存在、规范化路径不是目录或 `LAZYGOAL_HOME` 无效时抛出。
 * @example
 * ```ts
 * const identity = await resolveLocalProjectIdentity(
 *     { projectId, mainFolderRoot: "/workspace/project" },
 *     process.env,
 * );
 * ```
 */
export async function resolveLocalProjectIdentity(
    request: LocalProjectOpenRequest,
    env: NodeJS.ProcessEnv,
): Promise<LocalProjectIdentity> {
    if (request.mainFolderRoot === null) {
        throw new ProjectMainFolderRequiredError(request.projectId);
    }
    const workspaceRoot = await resolveWorkspaceRoot(request.mainFolderRoot);
    const workspaceStats = await stat(workspaceRoot);
    if (!workspaceStats.isDirectory()) {
        const error: NodeJS.ErrnoException = new Error(`Project root is not a directory: ${workspaceRoot}`);
        error.code = "ENOTDIR";
        throw error;
    }
    const homePaths = resolveLazyGoalHomePaths(env);
    return {
        projectId: request.projectId,
        workspaceRoot,
        dataDirectory: resolveProjectHomePaths(homePaths, request.projectId).projectDirectory,
    };
}

/**
 * 项目作用域只读路由所需的运行时依赖。
 *
 * @remarks
 * 全部引用项目自身的 Runtime 实例，不新建 Store、Scheduler 或指标服务。调用方应通过
 * `LocalHost.findProject` 取得仍可受理请求的实例，并在项目关闭后丢弃依赖。
 *
 * @example
 * ```ts
 * const dependencies = project.createReadApiDependencies();
 * ```
 */
export interface ProjectReadApiDependencies {
    /** 规范化后的项目执行根目录。 */
    readonly workspaceRoot: string;
    /**
     * 读取登记表当前的主目录；没有登记表或主目录缺失时回落到打开时的执行根。
     *
     * @remarks
     * 项目级架构路由用它表达“项目现在的主目录”，因此切换主目录后不必重开项目实例。
     * 读取失败同样回落到执行根，避免一次登记表读取失败让页面整体不可用。
     */
    readonly mainFolderRoot: () => Promise<string>;
    readonly skillProjectRoot?: () => Promise<string | null>;
    /** 返回仍获当前挂载授权的冻结执行根；缺失、关闭与失效时拒绝。 */
    readonly goalFileRoot: (goalId: string) => Promise<GoalFileRoot>;
    /** 该项目独立的数据目录；架构路由从此读取指标快照。 */
    readonly workspaceDataDirectory: string;
    /** 正式工作区 Goal Store；只读路由用它验证 Goal 与已提交引用。 */
    readonly workspaceGoalStore: RuntimeComposition["workspaceGoalStore"];
    /** 正式工作区轨迹查询端口；只读取固定 Snapshot 水位内的记录。 */
    readonly workspaceTrajectoryStore: RuntimeComposition["workspaceTrajectoryStore"];
    /** 按 Goal 与 Run 读取模型输入记录。 */
    readonly readWorkspaceModelInputs: RuntimeComposition["readWorkspaceModelInputs"];
    /** 按 Goal、Run 与摘要读取已提交 Spec 草案。 */
    readonly readWorkspaceRunSpec: RuntimeComposition["readWorkspaceRunSpec"];
    /** 项目的会话指标服务；指标路由用它读取快照与订阅更新。 */
    readonly sessionMetricsService: RuntimeComposition["sessionMetricsService"];
}

/**
 * 单个项目的 Runtime、Trigger Store、Supervisor 锁与 Worker 调度器。
 *
 * @remarks
 * 实例由 {@link LocalHost.openProject} 创建，调用方不应自行装配。创建与回复都通过
 * 持久化 Trigger 和真实 Worker 执行；关闭开始时停止受理新调用，等待已受理调用结算，
 * 然后依次分离 Worker、关闭 Runtime 与项目存储、释放 Supervisor 锁。
 * 关闭未完整完成时实例保持关闭状态，调用方应丢弃它并保留原项目目录，不能提前创建
 * 第二个实例。
 *
 * @example
 * ```ts
 * const created = await project.createGoal({ inputId: "input-1", intent: "Inspect the repository" });
 * const state = await project.readGoalState(created.id);
 * ```
 */
export class ProjectInstance {
    private readonly projectIdentity: string;
    private readonly runtime: RuntimeComposition;
    private readonly owner: SupervisorOwnership;
    private readonly triggers: TriggerStore;
    private readonly goals: JsonFileGoalStore;
    private readonly scheduler: WorkerScheduler;
    private readonly externalId: string;
    private readonly activeOperations = new Set<Promise<unknown>>();
    private readonly metricsRefreshAbort = new AbortController();
    private readonly subscriptions = new Set<ProjectGoalSubscription>();
    private readonly gracePeriodMs: number;
    private readonly unreadableGoalDiagnostics: readonly BrowserUnreadableGoal[];
    private readonly registry: ProjectRegistry | undefined;
    private closePromise: Promise<void> | undefined;
    private settlementPromise: Promise<unknown | undefined> | undefined;
    private settled = false;
    private goalApiPort: BrowserGoalApiPort | undefined;

    /** @internal 由 `openProjectInstance` 在完整装配后构造。 */
    constructor(dependencies: {
        readonly projectId: string;
        readonly runtime: RuntimeComposition;
        readonly owner: SupervisorOwnership;
        readonly triggers: TriggerStore;
        readonly goals: JsonFileGoalStore;
        readonly scheduler: WorkerScheduler;
        readonly externalId: string;
        readonly registry?: ProjectRegistry | undefined;
        readonly gracePeriodMs?: number | undefined;
        readonly unreadableGoals?: readonly BrowserUnreadableGoal[] | undefined;
    }) {
        this.projectIdentity = dependencies.projectId;
        this.runtime = dependencies.runtime;
        this.owner = dependencies.owner;
        this.triggers = dependencies.triggers;
        this.goals = dependencies.goals;
        this.scheduler = dependencies.scheduler;
        this.externalId = dependencies.externalId;
        this.registry = dependencies.registry;
        this.gracePeriodMs = dependencies.gracePeriodMs ?? DEFAULT_LIFECYCLE_GRACE_PERIOD_MS;
        this.unreadableGoalDiagnostics = dependencies.unreadableGoals ?? [];
    }

    /** 项目登记表中的稳定标识；项目作用域路由与宿主实例映射使用它。 */
    get projectId(): string {
        return this.projectIdentity;
    }

    /** 当前项目的规范化执行根目录。 */
    get workspaceRoot(): string {
        return this.runtime.workspaceRoot;
    }

    /** 当前项目的 Trigger、锁与 Goal 数据目录。 */
    get dataDirectory(): string {
        return this.runtime.dataDirectory;
    }

    /**
     * 本次启动被隔离、未参与自动派发的不可读 Goal 诊断。
     *
     * @remarks
     * 只覆盖已结算、无执行者且无待恢复记录的 Goal；诊断随实例保存，不写入或删除
     * 任何快照。需要读取的不可读 Goal 会在启动时拒绝打开，不会出现在此列表。
     *
     * @returns 按持久队列顺序排列的 Goal 标识与失败类别；没有时为空数组。
     * @example
     * ```ts
     * for (const goal of project.unreadableGoals()) console.warn(goal.goalId, goal.category);
     * ```
     */
    unreadableGoals(): readonly BrowserUnreadableGoal[] {
        return this.unreadableGoalDiagnostics;
    }

    /** 项目是否已停止受理调用。 */
    get isClosing(): boolean {
        return this.closePromise !== undefined;
    }

    /**
     * 关闭开始后资源结算的最终结果。
     *
     * @remarks
     * 关闭请求可能因超过结算期限而失败，但资源仍继续结算。调用方用本结果判断项目锁
     * 是否已经释放：`undefined` 表示结算完成，其他值表示失败原因。尚未开始关闭时为
     * `undefined`；本 Promise 不会拒绝。
     *
     * @example
     * ```ts
     * const failure = await project.settlement;
     * ```
     */
    get settlement(): Promise<unknown | undefined> | undefined {
        return this.settlementPromise;
    }

    /** 资源结算是否已经完成；`true` 时 {@link settlement} 已确定结果。 */
    get settlementDone(): boolean {
        return this.settled;
    }

    /**
     * 通过正常准入、持久化 Trigger 和真实 Worker 创建一个 Goal。
     *
     * @param request - Goal ID、输入 ID、意图与可选模型选择。
     * @returns 已保存的 Goal 快照；Worker 可能仍在推进首个 Run。
     * @throws 输入 ID 已存在、Goal ID 冲突、准入失败或存储/Worker 启动失败时抛出。
     * @throws 登记项目已没有主目录，或登记表不可用时抛出。
     * @remarks
     * 调用返回时 Goal 与创建 Trigger 已持久化；等待问卷等后续状态应读取快照。新 Goal 的
     * 项目根按登记表当前主目录解析，而不是实例打开时缓存的执行根，因此切换主目录后新建的
     * Goal 从新目录启动，已有 Goal 的授权工作区不变。
     * @example
     * ```ts
     * const goal = await project.createGoal({ inputId: "create-1", intent: "Fix the failing test" });
     * ```
     */
    createGoal(request: CreateGoalRequest): Promise<Goal> {
        return this.runAccepted(() => this.owner.runExclusive(JSON.stringify(["manual-submit", request.inputId]), async () => {
            const inputId = request.inputId;
            if (this.triggers.read(inputId) !== undefined) throw new Error("Input ID already exists");
            if (request.intent.trim().length === 0) throw new Error("Goal intent must not be empty");
            const goalId = request.goalId ?? this.runtime.goalIdGenerator();
            // 创建允许没有工作模型：没有解析出选型时只持久化 Goal 与它的意图，执行前必须先选模。
            const modelSelection = request.modelSelection ?? this.runtime.defaultModelSelection;
            const name = modelSelection === undefined
                ? deriveTriggerName(request.intent)
                : await summarizeTriggerName(
                    this.runtime.createSummaryAdapterForSelection(modelSelection),
                    request.intent,
                    goalId,
                    {
                        ...(modelSelection.maxOutputTokens === undefined
                            ? {}
                            : { maxOutputTokens: modelSelection.maxOutputTokens }),
                    },
                );
            const trigger: Trigger = {
                id: inputId,
                name,
                type: "work",
                source: { role: "external", externalId: this.externalId },
                target: "supervisor",
                payload: { action: "submitted", material: { kind: "text", text: request.intent },
                    ...(request.skillSelection === undefined ? {} : { skillSelection: request.skillSelection }) },
                sentAt: new Date().toISOString(),
            };
            const admission = await admitTrigger(
                this.owner,
                this.triggers,
                this.goals,
                this.runtime.adapter,
                trigger,
                this.userPrincipal(true),
                async (intent, reservedGoalId, workspaceMode) => {
                    const id = reservedGoalId ?? goalId;
                    return createGoalThroughWorker({
                        runtime: this.runtime,
                        scheduler: this.scheduler,
                        goalId: id,
                        intent,
                        modelSelection,
                        ...(request.goalMode === undefined ? {} : { goalMode: request.goalMode }),
                        ...(request.textAttachments === undefined ? {} : { textAttachments: request.textAttachments }),
                        workspaceMode,
                        projectRoot: await resolveGoalProjectRoot({
                            registry: this.registry,
                            projectId: this.projectIdentity,
                            workspaceRoot: this.runtime.workspaceRoot,
                        }),
                    });
                },
                request.requestKey ?? inputId,
            );
            if (admission.kind === "rejected") throw new Error("Goal ID conflicts with an existing Goal");
            if (admission.kind !== "accepted") throw new Error(`Goal admission was ${admission.kind}`);
            await this.dispatchAcceptedStart(admission.goalId);
            const goal = await this.goals.restore(admission.goalId);
            if (goal === undefined) throw new Error("Created Goal snapshot is missing");
            return goal;
        }));
    }

    /** 发布中断后沿用同一已冻结的创建意图，绝不再调 Worker 构造器。 */
    finishManualPublication(inputId: string, goalId: string): Promise<void> {
        return this.runAccepted(async () => {
            if (this.triggers.frozenGoal(inputId)?.id !== goalId) throw new Error("Manual Goal identity does not match");
            if (this.triggers.routeStatus(inputId) === "unrouted") {
                try {
                    await resumeUnroutedWorkTrigger(this.owner, this.triggers, this.goals, undefined, inputId,
                        async () => { throw new Error("No frozen manual Goal"); });
                } catch (error) {
                    // 另一个同身份请求可以先完成发布。
                    if (this.triggers.queuedGoalForTrigger(inputId) !== goalId) throw error;
                }
                if (this.triggers.queuedGoalForTrigger(inputId) === goalId) await this.dispatchAcceptedStart(goalId);
            }
        });
    }

    private async dispatchAcceptedStart(goalId: string): Promise<void> {
        try { await this.scheduler.pump(); } catch (error) {
            // 收据先于派发提交。仅原始尚未运行且未认领的快照可显示“启动受阻”；已认领项走既有检查点恢复。
            const queued = this.triggers.queueRecord(goalId);
            const live = await this.goals.restore(goalId);
            if (queued?.status === "queued" && live?.state.run.status === "created"
                && this.triggers.frozenGoal(queued.triggerId)?.state.run.id === live.state.run.id) {
                this.triggers.holdUnclaimedStart(goalId, live.state.run.id);
            }
            if (!(error instanceof WorkerExecutionUnavailableError)) process.stderr.write("Goal admitted but initial dispatch did not complete.\n");
        }
    }

    /**
     * 读取当前项目的 Goal 快照。
     *
     * @param goalId - Goal 的稳定标识。
     * @returns 最新快照；Goal 不存在时返回 `undefined`。
     * @throws 项目已开始关闭或存储读取失败时抛出。
     * @example
     * ```ts
     * const goal = await project.readGoalState("goal-1");
     * ```
     */
    readGoalState(goalId: string): Promise<Goal | undefined> {
        return this.runAccepted(() => this.goals.restore(goalId));
    }

    /**
     * 读取当前项目可展示的 Goal 目录。
     *
     * @returns 按最近更新时间倒序排列的 Goal 摘要与不可读条目计数。
     * @throws 项目已开始关闭、目录读取失败或快照损坏且无法容忍时抛出。
     * @remarks 使用正式 Goal Store 的完整历史目录，进程重启后可重新发现已有 Goal。
     * @example
     * ```ts
     * const goals = await project.listGoals();
     * ```
     */
    listGoals(): Promise<GoalCatalogScan> {
        return this.runAccepted(async () => {
            const history = this.goals.listHistory;
            if (history !== undefined) return history.call(this.goals);
            return { entries: await this.goals.listResumable(), unreadableCount: 0 };
        });
    }

    /**
     * 解析新 Goal 的已登记主目录；没有当前挂载时不退回上一次打开的目录。
     * @returns 当前主目录；项目尚未指定主目录时返回 null。
     */
    async currentSkillProjectRoot(): Promise<string | null> {
        if (this.registry === undefined) return this.runtime.workspaceRoot;
        const registered = await this.registry.findById(this.projectIdentity);
        return registered === undefined ? null : mainFolderPath(registered) ?? null;
    }

    /**
     * 构造与本项目共享 Runtime、Trigger、Scheduler 与 Goal Store 的 Goal API 端口。
     *
     * @remarks
     * 端口供项目作用域 HTTP 适配器使用：创建、人工回复、收据与事件都委派本实例，
     * 不新建 Store、Scheduler 或 Worker 通道。首次调用构造并缓存端口，同一实例的
     * 后续路由复用该端口。模型目录只发布项目当前配置的默认模型。
     *
     * @returns 可交给 `createBrowserProjectGoalRoutes` 按工作区标识挂载的窄端口。
     * @example
     * ```ts
     * const port = project.createGoalApiPort();
     * ```
     */
    createGoalApiPort(): BrowserGoalApiPort {
        this.goalApiPort ??= createProjectGoalApiPort({
            project: this,
            runtime: this.runtime,
            triggers: this.triggers,
            goals: this.goals,
            scheduler: this.scheduler,
            externalId: this.externalId,
        });
        return this.goalApiPort;
    }

    /**
     * 返回只读 HTTP 路由所需的项目运行时依赖。
     *
     * @remarks
     * 返回的对象只转发本实例的 Runtime 成员，不创建新的 Store、Scheduler 或指标服务。
     * 调用方应只对 `LocalHost.findProject` 返回的实例构造路由，并在项目关闭后停止使用。
     *
     * @returns 只读路由共用的依赖视图。
     * @example
     * ```ts
     * const dependencies = project.createReadApiDependencies();
     * ```
     */
    createReadApiDependencies(): ProjectReadApiDependencies {
        return {
            workspaceRoot: this.runtime.workspaceRoot,
            mainFolderRoot: async () => await this.currentMainFolderRoot(),
            skillProjectRoot: () => this.currentSkillProjectRoot(),
            goalFileRoot: goalId => readProjectGoalFileRoot(goalId, this.goals, this.runtime.dataDirectory, async root => {
                if (this.isClosing) return false;
                if (this.registry === undefined) return root === this.runtime.workspaceRoot;
                const registered = await readRegisteredProject(this.registry, this.projectIdentity);
                return !this.isClosing && isFolderMounted(registered, root);
            }),
            workspaceDataDirectory: this.runtime.dataDirectory,
            workspaceGoalStore: this.runtime.workspaceGoalStore,
            workspaceTrajectoryStore: this.runtime.workspaceTrajectoryStore,
            readWorkspaceModelInputs: this.runtime.readWorkspaceModelInputs,
            readWorkspaceRunSpec: this.runtime.readWorkspaceRunSpec,
            sessionMetricsService: this.runtime.sessionMetricsService,
        };
    }

    /**
     * 在本项目中运行测试并刷新单个组件的 CRAP 快照。
     *
     * @remarks HTTP 路由负责限制每个项目的并发采集。测试从本项目解析开发依赖，各范围都用
     * 仓库锁定的 c8 采集 Node 测试并把快照来源记为 c8；Goal Board 还要求报告关联自身源码。
     * 关闭项目或退出宿主会取消尚未发布的采集，等待采集进程与快照写入结算。
     *
     * @param scope - 通过架构路由校验的组件范围。
     * @returns 已发布快照的摘要，或便于用户恢复的失败原因。
     * @throws 项目已停止受理操作或采集被取消时抛出。
     * @example
     * ```ts
     * const result = await project.refreshArchitectureMetrics("packages/runtime");
     * ```
     */
    refreshArchitectureMetrics(scope: string): Promise<CrapRefreshResult> {
        return this.runAccepted(() => refreshArchitectureCrap({
            workspaceRoot: this.workspaceRoot,
            workspaceDataDirectory: this.runtime.dataDirectory,
            scope,
            useWorkspaceToolchain: true,
            signal: this.metricsRefreshAbort.signal,
        }));
    }

    /**
     * 在一个 Goal 的实际执行目录中运行测试并刷新单个组件的 CRAP 快照。
     *
     * @remarks
     * 采集根由调用方按 Goal 快照的授权工作区解析，不由本方法推断，因此本地执行读取原目录、
     * worktree 执行读取该 worktree。快照仍写入本项目的数据目录，与项目级采集共享同一份
     * 指标；关闭项目或退出宿主会取消尚未发布的采集。
     *
     * @param executionRoot - Goal 实际执行目录的绝对路径。
     * @param scope - 通过架构路由校验的组件范围。
     * @returns 已发布快照的摘要，或便于用户恢复的失败原因。
     * @throws 项目已停止受理操作或采集被取消时抛出。
     * @example
     * ```ts
     * const result = await project.refreshGoalArchitectureMetrics(executionRoot, "packages/runtime");
     * ```
     */
    refreshGoalArchitectureMetrics(executionRoot: string, scope: string): Promise<CrapRefreshResult> {
        return this.runAccepted(() => refreshArchitectureCrap({
            workspaceRoot: executionRoot,
            workspaceDataDirectory: this.runtime.dataDirectory,
            scope,
            useWorkspaceToolchain: true,
            signal: this.metricsRefreshAbort.signal,
        }));
    }

    /**
     * 判定 Goal 创建时授权的项目目录是否仍属于本项目当前挂载的目录。
     *
     * @remarks
     * 续跑入口在受理前询问它：目录已从登记表移除时返回 `unmounted` 与原路径，读取历史
     * 不受影响。判定只看登记表的挂载列表，与目录当前是否存在于磁盘无关；宿主没有登记表
     * （单工作区宿主）时不做限制。快照没有授权工作区的 Goal 返回 `unauthorized`，由既有
     * 受理判定决定结果。
     *
     * @param goalId - 目标 Goal 的稳定标识。
     * @returns 挂载状态；`unmounted` 时带上快照记录的项目目录绝对路径。
     * @throws Goal 快照或登记表读取失败时抛出。
     * @example
     * ```ts
     * const mount = await project.goalWorkspaceMount("goal-1");
     * if (mount.state === "unmounted") console.warn(mount.directory);
     * ```
     */
    async goalWorkspaceMount(goalId: string): Promise<BrowserGoalWorkspaceMount> {
        const goal = await this.goals.restore(goalId);
        const projectRoot = goal?.definition.triggerContext?.authorization.workspace.projectRoot;
        if (projectRoot === undefined) return { state: "unauthorized" };
        if (this.registry === undefined) return { state: "mounted" };
        const registered = await readRegisteredProject(this.registry, this.projectIdentity);
        return isFolderMounted(registered, projectRoot)
            ? { state: "mounted" }
            : { state: "unmounted", directory: projectRoot };
    }

    /**
     * 读取登记表当前的主目录绝对路径。
     *
     * @remarks
     * 项目级只读路由用它表达“项目现在的主目录”，因此切换主目录后不需要重开项目实例。
     * 没有登记表（单工作区宿主）、没有主目录或登记表读取失败时回落到打开时的执行根，
     * 保持只读路由始终可服务。
     *
     * @returns 当前主目录；不可用时为打开时的执行根。
     * @example
     * ```ts
     * const root = await project.currentMainFolderRoot();
     * ```
     */
    async currentMainFolderRoot(): Promise<string> {
        if (this.registry === undefined) return this.runtime.workspaceRoot;
        try {
            const registered = await readRegisteredProject(this.registry, this.projectIdentity);
            return mainFolderPath(registered) ?? this.runtime.workspaceRoot;
        } catch {
            return this.runtime.workspaceRoot;
        }
    }

    /**
     * 向当前项目提交 Goal 的队列变更，关闭后停止受理。
     *
     * @param goalId - 当前项目中的目标 Goal。
     * @param input - 排队消息或管理命令。
     * @returns 持久受理结果，收据可按原输入身份查询。
     * @example
     * ```ts
     * await project.submitQueueInput(goalId, { kind: "queue_control", inputId: "i1", action: "clear", queueRevision: 2 });
     * ```
     */
    submitQueueInput(goalId: string, input: WorkerQueueInput): Promise<WorkerQueueInputOutcome> {
        return this.runAccepted(() => this.scheduler.submitDesktopQueueInput(goalId, input));
    }

    /**
     * 读取一个 Goal 的最新安全会话状态。
     *
     * @param goalId - 目标 Goal 的稳定标识。
     * @returns 可展示的会话投影；Goal 不存在时返回 `undefined`。
     * @throws 项目已开始关闭或快照读取失败时抛出。
     * @remarks 执行归属来自 Worker 调度器，未知退出等待来自持久化恢复记录。
     * @example
     * ```ts
     * const state = await project.readState(goalId);
     * ```
     */
    readState(goalId: string): Promise<GoalSessionState | undefined> {
        return this.runAccepted(async () => {
            const state = await this.runtime.sessions.readSessionState(goalId);
            return state === undefined ? undefined : this.withProjectExecutionState(goalId, state);
        });
    }

    /**
     * 按稳定身份读取有界消息列表。
     *
     * @param goalId - 目标 Goal 的稳定标识。
     * @param query - 追加起点、区间末尾与页大小。
     * @returns 消息列表，或明确的范围错误。
     * @throws 项目已开始关闭或快照读取失败时抛出。
     * @remarks 读取只作用于最近已提交快照，不推进执行。
     * @example
     * ```ts
     * const page = await project.readMessages(goalId, { limit: 50 });
     * ```
     */
    readMessages(goalId: string, query: SessionMessageQuery = {}): Promise<SessionMessageListResult> {
        return this.runAccepted(() => this.runtime.sessions.readSessionMessages(goalId, query));
    }

    /**
     * 读取当前等待的类型化视图与完整审阅内容。
     *
     * @param goalId - 目标 Goal 的稳定标识。
     * @returns 当前等待；没有可决定等待或 Goal 不存在时返回 `undefined`。
     * @throws 项目已开始关闭、快照读取失败或等待在读取期间变化时抛出。
     * @remarks 读取不推进等待，也不返回其他 Action 的输入。
     * @example
     * ```ts
     * const interaction = await project.readInteraction(goalId);
     * ```
     */
    readInteraction(goalId: string): Promise<ProjectInteraction | undefined> {
        return this.runAccepted(async () => {
            const view = await this.runtime.sessions.readSessionInteraction(goalId);
            if (view === undefined) return undefined;
            const result = await this.runtime.sessions.readSessionInteractionDetail(goalId, {
                runId: view.runId,
                interactionId: view.interactionId,
            });
            if (!result.ok) throw new Error(result.message);
            return { view, detail: result.detail };
        });
    }

    /**
     * 按调用方保存的稳定引用读取当前交互内容。
     *
     * @param goalId - 目标 Goal 的稳定标识。
     * @param ref - 调用方保存的 Run 与交互引用。
     * @returns 完整内容或引用过期、等待不匹配的稳定拒绝。
     * @throws 项目已开始关闭或快照读取失败时抛出。
     * @remarks 读取不推进等待；引用必须匹配当前 Run 与当前等待。
     * @example
     * ```ts
     * const detail = await project.readInteractionDetail(goalId, { runId, interactionId });
     * ```
     */
    readInteractionDetail(goalId: string, ref: InteractionViewRef): Promise<InteractionDetailResult> {
        return this.runAccepted(() => this.runtime.sessions.readSessionInteractionDetail(goalId, ref));
    }

    /**
     * 按输入身份查询已持久化的收据。
     *
     * @param goalId - 目标 Goal 的稳定标识。
     * @param inputId - 创建、回复或控制命令携带的稳定输入标识。
     * @returns 未找到、统一收据或稳定读取失败。
     * @throws 项目已开始关闭或存储读取失败时抛出。
     * @remarks
     * 查询同时覆盖 Worker Trigger 与 Runtime 输入账本；同身份重试时调用方据此
     * 判断输入是否已受理，而不生成新的输入身份。
     * @example
     * ```ts
     * const queried = await project.readInput(goalId, "answer-1");
     * ```
     */
    readInput(goalId: string, inputId: string): Promise<ProjectInputQueryResult> {
        return this.runAccepted(async () => {
            const trigger = this.triggers.read(inputId);
            if (trigger === undefined) {
                const queried = await this.runtime.sessions.querySessionInput(goalId, inputId);
                if (queried.ok) {
                    return queried.found
                        ? { ok: true, found: true, receipt: projectSessionInputReceipt(queried.receipt) }
                        : { ok: true, found: false };
                }
                return {
                    ok: false,
                    error: queried.code === "GOAL_NOT_FOUND" ? "GOAL_NOT_FOUND" : "input_read_failed",
                };
            }
            const ownedGoalId = triggerGoalId(trigger)
                ?? this.triggers.reservedGoal(inputId)
                ?? this.triggers.queuedGoalForTrigger(inputId);
            if (ownedGoalId !== goalId) return { ok: true, found: false };
            const routeStatus = this.triggers.routeStatus(inputId);
            const sequence = this.triggers.sequence(inputId);
            if (routeStatus === undefined || sequence === undefined) {
                throw new Error("Stored Trigger state is unavailable");
            }
            const goal = await this.goals.restore(goalId);
            const kind = projectInputKind(trigger);
            if (kind === "interrupt" && trigger.type === "instruction") {
                const targetRunId = trigger.payload.runId;
                const rejection = this.triggers.cancellationRejection(inputId);
                const runtimeApplied = goal?.state.inputLedger?.some((record) => record.kind === "interrupt"
                    && record.inputId === inputId && record.appliedRunId === targetRunId) === true
                    || (goal?.state.run.id === targetRunId && goal.state.run.interruption?.requestId === inputId);
                const applied = rejection === undefined && (runtimeApplied || routeStatus === "routed");
                return { ok: true, found: true, receipt: {
                    goalId, inputId, kind, sequence, targetRunId, admittedAtRevision: 0,
                    status: rejection !== undefined ? "rejected" : applied ? "applied" : "pending",
                    ...(rejection === undefined ? {} : { rejection }),
                    ...(applied ? { appliedRunId: targetRunId } : {}),
                } };
            }
            // 首条收据属于冻结的第一个 Run，不能因为后续续聊而改写。
            const firstRunId = trigger.type === "work" && !("goalId" in trigger) ? this.triggers.frozenGoal(inputId)?.state.run.id : undefined;
            const targetRunId = firstRunId ?? triggerRunId(trigger);
            const appliedRunId = firstRunId ?? goal?.state.run.id;
            return {
                ok: true,
                found: true,
                receipt: {
                    goalId,
                    inputId,
                    kind,
                    sequence,
                    status: routeStatus === "unrouted" ? "pending"
                        : kind === "message" && this.triggers.queuedGoalForTrigger(inputId) === undefined ? "cleared"
                            : "applied",
                    admittedAtRevision: this.triggers.startRetryRevision(inputId) ?? 0,
                    ...(targetRunId === undefined ? {} : { targetRunId }),
                    ...(routeStatus === "routed" && appliedRunId !== undefined ? { appliedRunId } : {}),
                },
            };
        });
    }

    /**
     * 只读预检一次 Action 审批的最终参数与权限范围。
     *
     * @param goalId - 目标 Goal 的稳定标识。
     * @param request - 当前 Run、Action、拟修订参数与拟授权期限。
     * @returns 可审阅结果，或稳定拒绝。
     * @throws 项目已开始关闭或快照读取失败时抛出。
     * @remarks 预检不保存批准、不激活授权、不解除等待，也不执行 Action。
     * @example
     * ```ts
     * const review = await project.reviewActionApproval(goalId, { runId, actionId });
     * ```
     */
    reviewActionApproval(
        goalId: string,
        request: ReviewActionApprovalRequest,
    ): Promise<ActionApprovalReviewResult> {
        return this.runAccepted(() => this.runtime.sessions.reviewActionApproval(goalId, request));
    }

    /**
     * 从已确认退出的 Worker 检查点恢复原 Run。
     *
     * @param request - 目标 Goal、原 Run、提交修订、输入身份与未知副作用确认。
     * @returns 已受理恢复请求的稳定引用。
     * @throws 输入身份冲突、恢复记录不存在、修订或 Run 过期、缺少未知副作用确认，
     * 或 Worker/存储失败时抛出。
     * @remarks 恢复只接受本 Supervisor 观察并持久化的退出证据；运行中的 Goal 必须显式
     * 确认可能的外部副作用。恢复继续原 Run，不创建新 Goal。
     * @example
     * ```ts
     * await project.resume({ goalId, runId, commitRevision, inputId: "resume-1" });
     * ```
     */
    resume(request: ResumeGoalRequest): Promise<ResumeGoalResult> {
        return this.runAccepted(async () => {
            if (this.triggers.read(request.inputId) !== undefined) throw new Error("Input ID already exists");
            const goal = await this.goals.restore(request.goalId);
            if (goal === undefined) throw new Error("Goal was not found");
            if (this.triggers.startBlocked(request.goalId)) {
                await this.owner.runExclusive(JSON.stringify(["first-launch", request.goalId]), async () => {
                    const live = await this.goals.restore(request.goalId);
                    if (!live || live.state.run.status !== "created" || live.state.run.id !== request.runId
                        || (live.state.commitRevision ?? 0) !== request.commitRevision || live.state.modelSelection === undefined) {
                        throw new Error("Goal start no longer matches the original submission");
                    }
                    const original = live.definition.triggerContext?.triggerId;
                    if (!original || !this.triggers.isUnclaimedFirstRun(request.goalId, original, live.state.run.id)) {
                        throw new Error("Goal start has no unclaimed creation evidence");
                    }
                    const retry = validateAuthorizedTrigger({ id: request.inputId, name: "Retry Goal start", type: "instruction",
                        source: { role: "external", externalId: this.externalId }, target: "supervisor",
                        goalId: request.goalId, replyTo: original,
                        payload: { action: "resume", runId: request.runId, acknowledgeUnknownEffects: request.acknowledgeUnknownEffects === true },
                        sentAt: new Date().toISOString() }, this.userPrincipal(false, request.goalId));
                    this.triggers.retryUnclaimedStart(request.goalId, retry, request.commitRevision);
                    await this.dispatchAcceptedStart(request.goalId);
                });
                return { goalId: request.goalId, runId: request.runId, inputId: request.inputId };
            }
            const recovery = this.triggers.workerRecovery(request.goalId);
            if (recovery === undefined || goal.state.run.id !== request.runId
                || (goal.state.commitRevision ?? 0) !== request.commitRevision) {
                throw new Error("Goal recovery target does not match the current checkpoint");
            }
            if (recovery.status !== "pending") {
                throw new Error("Goal has no pending Worker recovery checkpoint");
            }
            const lifecycle = this.triggers.read(recovery.lifecycleTriggerId);
            if (lifecycle === undefined) throw new Error("Goal recovery checkpoint has no exit evidence");
            const trigger: Trigger = {
                id: request.inputId,
                name: "Resume Goal checkpoint",
                type: "instruction",
                source: { role: "external", externalId: this.externalId },
                target: "supervisor",
                goalId: request.goalId,
                replyTo: lifecycle.id,
                payload: {
                    action: "resume",
                    runId: request.runId,
                    acknowledgeUnknownEffects: request.acknowledgeUnknownEffects === true,
                },
                sentAt: this.triggers.read(request.inputId)?.sentAt ?? new Date().toISOString(),
            };
            await this.scheduler.handleWorkerRecoveryTrigger(
                trigger,
                this.userPrincipal(false, request.goalId),
            );
            await this.scheduler.pump();
            if (this.triggers.read(request.inputId) === undefined) {
                throw new Error("Goal recovery input was not persisted");
            }
            return { goalId: request.goalId, runId: request.runId, inputId: request.inputId };
        });
    }

    /** 仅删除从未绑定 Worker、没有待处理输入、由用户明确放弃的首启；与恢复互斥。 */
    discardUnclaimedStart(goalId: string): ReturnType<RuntimeComposition["manageGoal"]["delete"]> {
        return this.runAccepted(() => this.owner.runExclusive(JSON.stringify(["first-launch", goalId]), async () => {
            if (!this.triggers.startBlocked(goalId)) return "goal_not_terminal";
            const goal = await this.goals.restore(goalId);
            if (!goal) return "goal_not_found";
            const queue = this.triggers.queueRecord(goalId);
            const original = goal.definition.triggerContext?.triggerId;
            if (!original || !this.triggers.isUnclaimedFirstRun(goalId, original, goal.state.run.id)
                || goal.state.run.status !== "created" || (queue && (queue.status !== "queued" || queue.workerId !== undefined))
                || this.scheduler.assignments().some(item => item.goalId === goalId) || this.triggers.workerRecovery(goalId)) return "goal_not_terminal";
            if (hasUnsettledSessionWork(goal) || this.triggers.listGoalTriggers(goalId).some(event =>
                this.triggers.routeStatus(event.id) === "unrouted")) return "goal_has_pending_inputs";
            this.triggers.beginDiscardUnclaimed(goalId);
            const result = await this.runtime.manageGoal.delete(goalId, goal.state.run.id);
            if (result === "ok") this.triggers.finishDiscardUnclaimed(goalId);
            return result;
        }));
    }

    /**
     * 用显式用户文本解除 blocked 等待并继续原 Run。
     *
     * @remarks
     * 恢复由当前持有该 Goal 的 Worker Runtime 提交，输入文本、等待解除与收据写入在
     * 同一次快照提交内完成。项目端口不代答问卷或审批；已进入 Worker 退出恢复检查点
     * 的 Goal 必须使用 `resume`。结果不明时调用方须按原 `inputId` 读取收据。
     *
     * @param request - 目标 Goal、原 Run、提交修订、输入身份与显式文本。
     * @returns 已受理恢复请求的稳定引用或稳定业务拒绝码。
     * @throws Worker IPC 或存储失败时抛出；业务拒绝不写入快照。
     * @example
     * ```ts
     * await project.resumeBlocked({ goalId, runId, commitRevision: 4, inputId: "resume-1", content: "继续执行" });
     * ```
     */
    resumeBlocked(request: ResumeBlockedGoalRequest): Promise<ResumeBlockedGoalOutcome> {
        return this.runAccepted(async () => {
            const accepted = await this.scheduler.resumeBlockedGoal(
                request.goalId,
                request.runId,
                request.inputId,
                request.commitRevision,
                request.content,
            );
            return accepted.ok
                ? { ok: true, goalId: request.goalId, runId: request.runId, inputId: request.inputId }
                : { ok: false, error: accepted.error };
        });
    }

    /**
     * 手动重试已结算失败 Run 中未完成的模型阶段。
     *
     * @remarks
     * 提交由 Supervisor 的 Runtime 完成，执行交给重新派发的 Worker；本方法不等待模型结果。
     * 该 Goal 已被活跃 Worker 持有、仍在结算、或失败与提交修订不匹配时返回稳定拒绝。
     *
     * @param request - 目标 Goal、失败 Run、提交修订与输入身份。
     * @returns 已受理或无可用执行通道的稳定拒绝码。
     * @throws 项目已开始关闭或存储失败时抛出。
     * @example
     * ```ts
     * await project.retryFailedRun({ goalId, runId, commitRevision: 4, inputId: "retry-1" });
     * ```
     */
    retryFailedRun(request: RetryFailedRunRequest): Promise<RetryFailedRunOutcome> {
        return this.runAccepted(async () => {
            const retried = await this.scheduler.retryFailedRun(
                request.goalId,
                request.runId,
                request.commitRevision,
                request.inputId,
            );
            return retried.ok ? { ok: true } : { ok: false, error: retried.error };
        });
    }

    /**
     * 建立 Goal 的已提交状态与后续输出订阅。
     *
     * @param goalId - 目标 Goal 的稳定标识。
     * @returns 以 `state_sync` 开头的订阅；Goal 不存在时返回 `undefined`。
     * @throws 项目已开始关闭、Goal 不可读或订阅资源建立失败时抛出。
     * @remarks
     * 订阅创建即注册缓冲并读取一致快照，重连、背压或进程重启后可再次建立并从持久
     * 状态补齐。关闭订阅不取消执行，也不影响其他订阅。
     * @example
     * ```ts
     * const subscription = await project.subscribeGoal(goalId);
     * ```
     */
    subscribeGoal(goalId: string): Promise<ProjectGoalSubscription | undefined> {
        return this.runAccepted(async () => {
            const opened = await this.runtime.sessions.open(goalId);
            if (!opened.ok) {
                if (opened.error.code === "GOAL_NOT_FOUND") return undefined;
                throw new Error(opened.error.message);
            }
            const session = opened.session;
            const stream = session.events();
            let subscription: ProjectGoalSubscription | undefined;
            let closed = false;
            let recoveryTimer: ReturnType<typeof setInterval> | undefined;
            let unsubscribeLiveActivity: (() => void) | undefined;
            let recoveryCheckActive = false;
            let lastStateJson = "";
            let lastRecoverySignature = this.recoverySignature(goalId);

            const close = (): void => {
                if (closed) return;
                closed = true;
                if (recoveryTimer !== undefined) clearInterval(recoveryTimer);
                unsubscribeLiveActivity?.();
                stream.close();
                session.detach();
                queue.close();
                if (subscription !== undefined) this.subscriptions.delete(subscription);
            };
            const queue = new ProjectGoalEventQueue(close);
            const push = (event: ProjectGoalEvent): void => {
                if (closed) return;
                if (!queue.push(event)) close();
            };
            const pushState = (state: GoalSessionState): void => {
                const projected = this.withProjectExecutionState(goalId, state);
                const serialized = JSON.stringify(projected);
                if (serialized === lastStateJson) return;
                lastStateJson = serialized;
                push({ type: "state_sync", state: projected });
            };
            const pushFault = (
                code: "gap" | "read_failed" | "backpressure" | "publisher_closed",
                resync: readonly string[],
            ): void => {
                push({ type: "stream_fault", code, resync });
            };
            const checkRecovery = (): void => {
                if (closed || recoveryCheckActive) return;
                const signature = this.recoverySignature(goalId);
                if (signature === lastRecoverySignature) return;
                recoveryCheckActive = true;
                void this.runtime.sessions.readSessionState(goalId).then((state) => {
                    if (state === undefined) {
                        pushFault("read_failed", ["session"]);
                        return;
                    }
                    lastRecoverySignature = signature;
                    pushState(state);
                }, () => {
                    pushFault("read_failed", ["session"]);
                }).finally(() => {
                    recoveryCheckActive = false;
                });
            };

            unsubscribeLiveActivity = this.scheduler.subscribeLiveActivity(goalId, ({ payload }) => {
                if (closed) return;
                if (isCommittedAnswerPush(payload)) {
                    push({ type: "committed_answer", push: payload });
                    return;
                }
                if (!isLiveEvent(payload) || payload.goalId !== goalId) return;
                if (payload.type === "activity") {
                    push({ type: "worker", event: payload });
                    return;
                }
                if (payload.type === "stream_fault") {
                    pushFault(payload.code, payload.resync);
                    if (payload.code === "backpressure") close();
                }
            });
            recoveryTimer = setInterval(checkRecovery, PROJECT_RECOVERY_POLL_INTERVAL_MS);
            recoveryTimer.unref?.();

            const initialState = this.withProjectExecutionState(goalId, opened.state);
            lastStateJson = JSON.stringify(initialState);
            push({ type: "state_sync", state: initialState });

            void (async () => {
                try {
                    for await (const event of stream) {
                        if (closed) return;
                        if (event.type === "state_sync") {
                            pushState(event.state);
                            continue;
                        }
                        if (event.type === "stream_fault") {
                            pushFault(event.event.kind === "gap" ? "gap" : "read_failed", ["session"]);
                            continue;
                        }
                        if (event.type === "closed") {
                            push({ type: "closed", reason: event.reason });
                            close();
                            continue;
                        }
                        push({ type: "session", event });
                    }
                    if (!closed) {
                        push({ type: "closed", reason: stream.closeReason ?? "publisher_closed" });
                        close();
                    }
                } catch {
                    if (!closed) {
                        pushFault("read_failed", ["session"]);
                        close();
                    }
                }
            })();

            subscription = {
                goalId: opened.state.goalId,
                state: initialState,
                events: queue,
                close,
            };
            this.subscriptions.add(subscription);
            return subscription;
        });
    }

    /**
     * 将人工回复路由到当前 Goal 的等待。
     *
     * @remarks
     * 回复按 `goalId`、`runId` 与 `requestId` 定位当前等待，并复用 Worker 的交互路由。
     * 返回时回复已由 Worker 应用并完成持久化路由。
     *
     * @param request - 目标 Goal、Run、等待请求、输入 ID 与用户动作。
     * @returns 已受理回复的稳定引用。
     * @throws Goal、Run 或等待不匹配，Worker 未接管，或存储/IPC 失败时抛出。
     * @example
     * ```ts
     * await project.respond({ goalId, runId, requestId, inputId: "answer-1", action });
     * ```
     */
    respond(request: RespondToGoalRequest): Promise<RespondToGoalResult> {
        return this.runAccepted(async () => {
            if (this.triggers.read(request.inputId) !== undefined) throw new Error("Input ID already exists");
            const goal = await this.goals.restore(request.goalId);
            if (goal === undefined) throw new Error("Goal was not found");
            const pending = goal.state.run.pendingInteraction;
            const pendingActionId = goal.state.run.pendingAction?.action.actionId;
            if (goal.state.run.id !== request.runId
                || goal.state.run.status !== "waiting"
                || (pending?.requestId !== request.requestId && pendingActionId !== request.requestId)) {
                throw new Error("Interaction target does not match the current Goal wait");
            }
            await this.awaitRoutableWait(request.goalId);
            const queue = this.triggers.queueRecord(request.goalId);
            if (queue?.workerId === undefined || queue.generation === undefined) {
                throw new Error("Interaction target has no attached Worker");
            }
            const permissionRequest = pendingActionId === undefined
                ? undefined
                : this.scheduler.actionPermissionStatuses(request.goalId)
                    .find((item) => item.pending && item.request.actionId === pendingActionId);
            const replyTo = permissionRequest?.request.requestId ?? goal.definition.triggerContext?.triggerId;
            if (replyTo === undefined) throw new Error("Interaction target has no reply trigger");
            const trigger: Trigger = {
                id: request.inputId,
                name: "Answer Goal interaction",
                type: "interaction",
                source: { role: "external", externalId: this.externalId },
                target: "worker",
                goalId: request.goalId,
                replyTo,
                payload: { action: "answered", answer: request.action },
                sentAt: new Date().toISOString(),
            };
            const result = await this.scheduler.handleInteractionTrigger(trigger, this.userPrincipal(false, request.goalId));
            if (result.progress.kind === "rejected" || this.triggers.routeStatus(request.inputId) !== "routed") {
                throw new Error("Interaction response was not applied");
            }
            return { goalId: request.goalId, runId: request.runId, inputId: request.inputId };
        });
    }

    /**
     * 停止受理新调用并结算项目自有资源。
     *
     * @returns 已受理调用、Worker、Runtime、存储与 Supervisor 锁都完成结算后完成。
     * @throws 任一资源未确认关闭时抛出；失败结果会被后续调用复用。
     * @remarks 关闭先停止新调用，再等待已受理调用和 Worker 分离。超过结算期限时报告失败；
     * 资源结算仍按原顺序推进，锁随资源结算释放。关闭成功后可重新打开并接管保留的 Worker。
     * @example
     * ```ts
     * await project.close();
     * ```
     */
    close(): Promise<void> {
        return this.closeWith("detach");
    }

    /**
     * 宿主退出时终止 Worker 并结算项目资源。
     *
     * @returns Worker 退出证据落盘、进程终止且资源结算后完成。
     * @throws 任一 Worker 未确认终止或资源未结算时抛出聚合错误。
     * @remarks
     * 与 {@link close} 不同，仍持有 Goal 的 Worker 会被终止而不是保留给下一位 Supervisor。
     * 终止不区分 Run 状态；本次调用会等待退出观察写入的恢复记录落盘，再关闭 Trigger
     * 与 Owner 存储。在途调用只在 grace 期限内等待，不会阻塞终止。首次调用生效，
     * 后续两种关闭入口返回同一结果。
     * @example
     * ```ts
     * await project.closeForHostExit();
     * ```
     */
    closeForHostExit(): Promise<void> {
        return this.closeWith("terminate");
    }

    private closeWith(mode: "detach" | "terminate"): Promise<void> {
        if (this.closePromise !== undefined) return this.closePromise;
        const outcome = this.startSettlement(mode);
        this.closePromise = outcome.request;
        this.settlementPromise = outcome.settlement;
        return this.closePromise;
    }

    private runAccepted<T>(operation: () => Promise<T>): Promise<T> {
        if (this.isClosing) return Promise.reject(new Error("Project instance is closed"));
        const promise = operation();
        this.activeOperations.add(promise);
        void promise.finally(() => this.activeOperations.delete(promise)).catch(() => undefined);
        return promise;
    }

    private startSettlement(mode: "detach" | "terminate"): {
        readonly request: Promise<void>;
        readonly settlement: Promise<unknown | undefined>;
    } {
        this.metricsRefreshAbort.abort(new Error("Metrics collection cancelled because the project closed."));
        for (const subscription of [...this.subscriptions]) subscription.close();
        const released: Promise<void> = mode === "terminate"
            ? this.releaseResourcesAfterTermination()
            : this.releaseResourcesAfterDetach();
        // 先登记结算结果，后续等待者才能同步读取 settled 与失败原因。
        const settlement = released.then(
            () => {
                this.settled = true;
                return undefined;
            },
            (error: unknown) => {
                this.settled = true;
                return error;
            },
        );
        if (mode === "terminate") return { request: settlement.then(throwFailure), settlement };
        return { request: this.waitForDetach(released, settlement), settlement };
    }

    /**
     * 终止模式下的资源结算：先结束在途调用，再终止 Worker、关闭 Runtime 与存储。
     */
    private async releaseResourcesAfterTermination(): Promise<void> {
        const termination = this.scheduler.terminateAll().then(
            (): readonly unknown[] => [],
            (error: unknown) => [error],
        );
        await this.waitForOperations(this.gracePeriodMs);
        for (const subscription of [...this.subscriptions]) subscription.close();
        const failures = [...await termination];
        failures.push(...await settleProjectResources({ runtime: this.runtime, triggers: this.triggers, owner: this.owner }));
        if (failures.length > 0) throw new AggregateError(failures, "Project instance did not close cleanly");
    }

    /**
     * 分离模式下的资源结算：等待已受理调用，再分离 Worker 并释放项目资源。
     */
    private releaseResourcesAfterDetach(): Promise<void> {
        const detach = Promise.allSettled([...this.activeOperations])
            .then(() => {
                for (const subscription of [...this.subscriptions]) subscription.close();
                return this.scheduler.detachAll();
            })
            .then((): unknown[] => [], (error: unknown) => [error]);
        return detach.then(async (failures) => {
            const resources = { runtime: this.runtime, triggers: this.triggers, owner: this.owner };
            const all = [...failures, ...await settleProjectResources(resources)];
            if (all.length > 0) throw new AggregateError(all, "Project instance did not close cleanly");
        });
    }

    /**
     * 等待在途调用与 Worker 分离在结算期限内完成，然后返回结算结果。
     */
    private async waitForDetach(released: Promise<void>, settlement: Promise<unknown | undefined>): Promise<void> {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
            await Promise.race([released, new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error("Project operations or Worker detachment did not settle within the grace period")), this.gracePeriodMs);
            })]);
        } finally {
            if (timer !== undefined) clearTimeout(timer);
        }
        throwFailure(await settlement);
    }

    private async waitForOperations(timeoutMs: number): Promise<void> {
        if (this.activeOperations.size === 0) return;
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
            await Promise.race([
                Promise.allSettled([...this.activeOperations]),
                new Promise<void>((resolve) => { timer = setTimeout(resolve, timeoutMs); }),
            ]);
        } finally {
            if (timer !== undefined) clearTimeout(timer);
        }
    }

    private recoverySignature(goalId: string): string {
        const recovery = this.triggers.workerRecovery(goalId);
        const queue = this.triggers.queueRecord(goalId);
        const executionOwner = this.scheduler.assignments()
            .some((assignment) => assignment.goalId === goalId);
        return JSON.stringify([
            recovery?.status,
            recovery?.workerId,
            recovery?.generation,
            queue?.status,
            queue?.workerId,
            queue?.generation,
            executionOwner,
        ]);
    }

    private withProjectExecutionState(goalId: string, state: GoalSessionState): GoalSessionState {
        const executionOwner = state.executionOwner
            || this.scheduler.assignments().some((assignment) => assignment.goalId === goalId);
        const recoveryPending = this.triggers.workerRecovery(goalId)?.status === "pending";
        const interruptionActive = state.interruption !== undefined && state.interruption.status !== "finished";
        return {
            ...state,
            executionOwner,
            ...(this.triggers.startBlocked(goalId) ? { startBlocked: true } : {}),
            needsRecovery: recoveryPending || (!executionOwner
                && (state.runStatus === "created" || state.runStatus === "running" || interruptionActive)),
        };
    }

    private async awaitRoutableWait(goalId: string): Promise<void> {
        const deadline = Date.now() + 5_000;
        for (;;) {
            const queue = this.triggers.queueRecord(goalId);
            if (queue?.status === "waiting" && queue.workerId !== undefined && queue.generation !== undefined) return;
            if (Date.now() >= deadline) throw new Error("Goal wait is not routable to its Worker yet");
            await new Promise((resolve) => setTimeout(resolve, 10));
        }
    }

    private userPrincipal(mayCreateGoal: boolean, goalId?: string): TriggerIngressPrincipal {
        return {
            role: "user",
            externalId: this.externalId,
            mayCreateGoal,
            goalIds: goalId === undefined ? [] : [goalId],
        };
    }
}

/**
 * 启动需要读取的 Goal 快照不可读时拒绝打开项目的稳定错误。
 *
 * @remarks
 * 只携带 Goal 标识与失败类别，不携带快照正文或凭据。原快照与恢复记录保持原样；
 * 调用方修复或移走数据后才能重新打开该项目。
 *
 * @example
 * ```ts
 * try {
 *     await host.openProject("/workspace/project");
 * } catch (error) {
 *     if (error instanceof ProjectGoalUnreadableError) console.warn(error.diagnosis);
 * }
 * ```
 */
export class ProjectGoalUnreadableError extends Error {
    /** 稳定错误码，供宿主映射 HTTP 响应。 */
    readonly code = "project_goal_unreadable";

    /**
     * @param diagnosis - 阻止打开的 Goal 标识与失败类别。
     * @param options - 原始解码或读取错误。
     */
    constructor(
        readonly diagnosis: BrowserUnreadableGoal,
        options?: ErrorOptions,
    ) {
        super(`Goal ${diagnosis.goalId} cannot be read (${diagnosis.category})`, options);
        this.name = "ProjectGoalUnreadableError";
    }
}

/** 项目启动的不可读快照扫描结果。 */
export interface StartupGoalSnapshotScan {
    /** 已结算、可隔离的不可读 Goal；本次启动不参与自动派发。 */
    readonly isolated: readonly string[];
    /** 与 `isolated` 对应的可定位诊断。 */
    readonly diagnostics: readonly BrowserUnreadableGoal[];
}

/**
 * 在启动派发前核对需要读取的 Goal 快照。
 *
 * @remarks
 * 待派发、正在执行或存在待恢复记录的 Goal 需要可信检查点，快照不可读时立即拒绝
 * 打开并保留原数据。已结算、无执行者且无待恢复记录的 Goal 只隔离本次启动的自动
 * 派发，其他 Goal 照常可用。
 *
 * @param input - Goal Store 与当前持久队列、恢复记录。
 * @returns 被隔离 Goal 与诊断；没有不可读 Goal 时两项都为空。
 * @throws ProjectGoalUnreadableError 需要读取的 Goal 快照不可读时抛出。
 * @example
 * ```ts
 * const scan = await scanStartupGoalSnapshots({ goals, records, recoveries });
 * ```
 */
export async function scanStartupGoalSnapshots(input: {
    readonly goals: Pick<JsonFileGoalStore, "restore">;
    readonly records: readonly TriggerGoalQueueRecord[];
    readonly recoveries: readonly TriggerWorkerRecoveryRecord[];
}): Promise<StartupGoalSnapshotScan> {
    const pendingRecovery = new Set(input.recoveries.map((record) => record.goalId));
    const isolated: string[] = [];
    const diagnostics: BrowserUnreadableGoal[] = [];
    for (const record of input.records) {
        const needsSnapshot = record.status !== "terminal" || pendingRecovery.has(record.goalId);
        const category = await readUnreadableCategory(input.goals, record.goalId);
        if (category === undefined) continue;
        // 已结算且无待恢复记录的 Goal 没有快照与已删除的终态 Goal 同义，保持既有容忍。
        if (category === "snapshot_missing" && !needsSnapshot) continue;
        const diagnosis: BrowserUnreadableGoal = { goalId: record.goalId, category };
        if (needsSnapshot) throw new ProjectGoalUnreadableError(diagnosis);
        isolated.push(record.goalId);
        diagnostics.push(diagnosis);
    }
    return { isolated, diagnostics };
}

async function readUnreadableCategory(
    goals: Pick<JsonFileGoalStore, "restore">,
    goalId: string,
): Promise<BrowserUnreadableGoal["category"] | undefined> {
    try {
        return await goals.restore(goalId) === undefined ? "snapshot_missing" : undefined;
    } catch (error) {
        if (error instanceof GoalSnapshotProtocolError) {
            return /unsupported schemaVersion/.test(error.message) ? "unsupported_version" : "invalid_snapshot";
        }
        return "read_failed";
    }
}

/**
 * 装配一个完整的本地项目实例。
 *
 * @remarks
 * 宿主提供登记表时，装配按它读取该项目当前已挂载的其他目录，把它们作为附加根交给工具
 * 注册与沙箱：附加目录内的读写与主根一样受现有权限与审批裁决。新建 Goal 的项目根与续跑
 * 门禁在每次执行前重新读取登记表，不使用本次装配缓存的值。宿主没有登记表时实例只覆盖
 * 自己的执行根，也不做挂载门禁。
 *
 * @param options - 已解析身份、宿主环境、外部身份与可选的登记表。
 * @returns 已取得锁、完成 Runtime/Trigger/Scheduler 装配并接管 Worker 的实例。
 * @throws 任一装配或恢复步骤失败时抛出；已取得资源会先结算。
 * @example
 * ```ts
 * const identity = await resolveLocalProjectIdentity({ projectId, mainFolderRoot }, env);
 * const project = await openProjectInstance({ identity, env, externalId: "local" });
 * ```
 */
export async function openProjectInstance(options: {
    readonly identity: LocalProjectIdentity;
    readonly env: NodeJS.ProcessEnv;
    readonly externalId: string;
    readonly registry?: ProjectRegistry | undefined;
}): Promise<ProjectInstance> {
    const { identity, env, externalId, registry } = options;
    const homePaths = resolveLazyGoalHomePaths(env);
    const projectPaths = resolveProjectHomePaths(homePaths, identity.projectId);
    await ensureSecureHomeDirectories(homePaths);
    if (existsSync(homePaths.settingsFile)) await ensureSecureConfigFile(homePaths.settingsFile);
    await ensureProjectManifest(projectPaths);
    await ensureSecureProjectDirectories(projectPaths);
    const additionalRoots = additionalFolderRoots(
        await readRegisteredProject(registry, identity.projectId),
        identity.workspaceRoot,
    );
    const { project } = await startProject({
        projectId: identity.projectId,
        dataDirectory: identity.dataDirectory,
        env,
        externalId,
        registry,
        additionalRoots,
        createRuntime: () => createRuntimeComposition({
            cwd: identity.workspaceRoot,
            dataDirectory: identity.dataDirectory,
            env,
            additionalRoots,
            // 宿主界面按 Goal 逐个选模：Home 没有全局默认模型时项目仍可打开。
            allowUnconfiguredModels: true,
        }),
    });
    return project;
}

/**
 * @internal 为已由宿主装配的 Runtime 启动同一套项目服务。
 *
 * @remarks
 * `registry` 是可选的项目登记表：桌面宿主用它把新建 Goal 的项目根解析为登记表当前主目录，
 * 并判定旧 Goal 的授权目录是否仍挂载；没有登记表的单工作区宿主以 Runtime 执行根作为项目根，
 * 也不做挂载门禁。`additionalRoots` 是本次装配可用的附加目录，构造后不再变化。
 */
export async function startProject(options: {
    readonly projectId: string;
    readonly dataDirectory: string;
    readonly env: NodeJS.ProcessEnv;
    readonly externalId: string;
    readonly createRuntime: () => Promise<RuntimeComposition>;
    readonly registry?: ProjectRegistry | undefined;
    readonly additionalRoots?: readonly string[] | undefined;
    readonly gracePeriodMs?: number | undefined;
}): Promise<{
    readonly project: ProjectInstance;
    readonly triggers: TriggerStore;
    readonly goals: JsonFileGoalStore;
    readonly scheduler: WorkerScheduler;
}> {

    const { projectId, dataDirectory, env, externalId, createRuntime, registry, additionalRoots, gracePeriodMs } = options;
    await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
    const owner = new SupervisorOwnership(join(dataDirectory, "supervisor-owner.db"));
    let runtime: RuntimeComposition | undefined;
    let triggers: TriggerStore | undefined;
    let scheduler: WorkerScheduler | undefined;
    try {
        const projectRuntime = await createRuntime();
        runtime = projectRuntime;
        triggers = new TriggerStore(join(dataDirectory, "triggers.db"));
        const goals = new JsonFileGoalStore(projectRuntime.goalsDirectory);
        const desktop = env[DESKTOP_PROJECT_RUNTIME_ENV] === "1";
        const workerScheduler = new WorkerScheduler({
            owner,
            triggers,
            goals,
            processSuperGoalCollaborations: candidates => processSuperGoalCollaborations({
                owner, triggers: triggers!, goals,
                createChild: async (parent, goalId, intent, workId) => {
                    const workspaceParent = parent.definition.triggerContext?.authorization.workspace;
                    if (workspaceParent === undefined || parent.definition.supergoal === undefined) {
                        throw new SuperGoalWorkspaceUnavailableError("Parent has no project workspace or worker model");
                    }
                    const currentRoot = await resolveGoalProjectRoot({ registry, projectId, workspaceRoot: projectRuntime.workspaceRoot });
                    if (currentRoot !== workspaceParent.projectRoot) {
                        throw new SuperGoalWorkspaceUnavailableError("Parent project root changed before dispatch");
                    }
                    const created = await createGoalThroughWorker({
                        runtime: projectRuntime, scheduler: workerScheduler,
                        projectRoot: currentRoot, workspaceMode: "worktree", goalId, intent,
                        parentGoalId: parent.id, modelSelection: parent.definition.supergoal.workerModel,
                    });
                    return { ...created.goal, definition: {
                        ...created.goal.definition,
                        triggerContext: { triggerId: workId, authorization: created.authorization },
                    } };
                },
                commitResult: async (parent, result) => {
                    const committed = await projectRuntime.commands.commitContinuation(
                        { goalId: parent.id, runId: parent.state.run.id }, "SuperGoal worker result",
                        result.id, undefined, undefined, undefined, undefined, undefined, undefined, result,
                    );
                    if (!committed.ok) throw new Error(committed.message);
                    return committed.runId;
                },
            }, candidates),
            cwd: projectRuntime.workspaceRoot,
            dataDirectory,
            env,
            ...(additionalRoots === undefined ? {} : { additionalRoots }),
            ...(desktop ? {
                desktopQueueAdmission: new SessionInputAdmission({
                    store: projectRuntime.checkpointStore,
                    committer: projectRuntime.checkpointCommitter,
                }),
                settleExitedBlockedRun: async ({ goalId, runId }: { readonly goalId: string; readonly runId: string }) => {
                    const result = await projectRuntime.commands.settleExitedBlockedRun({ goalId, runId }, "execution_owner_exited");
                    return result.ok ? "settled" as const : "skipped" as const;
                },
                settleExitedInterruptedRun: ({ goalId, runId, requestId }: {
                    readonly goalId: string; readonly runId: string; readonly requestId: string;
                }) => projectRuntime.commands.settleExitedInterruptedRun({ goalId, runId }, requestId),
            } : {}),
            notifyGoalSaved: (goalId) => projectRuntime.sessionMetricsService.notifyGoalSaved(goalId),
            notifyModelCallMetric: (event) => {
                if (event.phase === "started") {
                    projectRuntime.sessionMetricsService.notifyModelCallStarted(event.goalId, event.runId, event.callId);
                } else {
                    projectRuntime.sessionMetricsService.notifyModelCallFinished(event.goalId, event.runId, event.callId);
                }
            },
            clearModelCallMetrics: (goalId) => projectRuntime.sessionMetricsService.clearExternalActiveCalls(goalId),
            readPermissionProfile: () => projectRuntime.permissionProfileStore.get(projectRuntime.workspaceId),
            readToolReplayPolicy: (toolId) => projectRuntime.toolRegistry.get(toolId)?.replayPolicy,
            retryFailedModelStage: async ({ goalId, runId, inputId, commitRevision }) => {
                const admitted = await projectRuntime.sessions.sendSessionInput(goalId, {
                    kind: "retry",
                    inputId,
                    runId,
                    commitRevision,
                });
                return admitted.ok
                    ? { ok: true, existing: admitted.existing }
                    : { ok: false, code: admitted.code, message: admitted.message };
            },
            ...(desktop ? { verifyArchitectureApproval: createArchitectureApprovalVerifier(
                dataDirectory, projectRuntime.workspaceGoalStore, projectRuntime.workspaceTrajectoryStore,
                id => readProjectGoalFileRoot(id, goals, dataDirectory, async root => registry === undefined
                    ? root === projectRuntime.workspaceRoot : isFolderMounted(await registry.findById(projectId), root)),
            ) } : {}),
            commitContinuation: ({ goalId, runId, inputId, content, reasoningEffort, purpose, queueBinding, skillSelection, textAttachments }) =>
                projectRuntime.commands.commitContinuation({ goalId, runId }, content, inputId, undefined, reasoningEffort, purpose,
                    queueBinding === undefined ? { requireEmpty: desktop } : { binding: queueBinding }, skillSelection, textAttachments),
        });
        scheduler = workerScheduler;
        const startupScan = await scanStartupGoalSnapshots({
            goals,
            records: triggers.goalQueueRecords(),
            recoveries: triggers.workerRecoveries(),
        });
        for (const goalId of startupScan.isolated) workerScheduler.isolateGoal(goalId);
        for (const queued of triggers.goalQueueRecords()) {
            // 升级旧版：无模型且无原请求信息的已发布 Web 首启，绝不猜测默认模型或持续显示 Starting。
            if (queued.status === "queued" && triggers.goalOrigin(queued.triggerId) === "web-manual"
                && triggers.manualRequestKey(queued.triggerId) === undefined) {
                const old = await goals.restore(queued.goalId);
                if (old?.state.run.status === "created" && old.state.modelSelection === undefined) triggers.holdUnclaimedStart(queued.goalId, old.state.run.id);
            }
            await goals.releaseCreationIntent(queued.triggerId);
        }
        await resumeUnroutedWorkTriggers(owner, triggers, goals, projectRuntime.adapter,
            async (intent, reservedGoalId, workspaceMode) => createGoalThroughWorker({
                runtime: projectRuntime,
                scheduler: workerScheduler,
                goalId: reservedGoalId ?? projectRuntime.goalIdGenerator(),
                intent,
                modelSelection: projectRuntime.defaultModelSelection,
                workspaceMode,
                projectRoot: await resolveGoalProjectRoot({
                    registry,
                    projectId,
                    workspaceRoot: projectRuntime.workspaceRoot,
                }),
            }));
        await workerScheduler.pump();
        const project = new ProjectInstance({ projectId, runtime: projectRuntime, owner, triggers, goals,
            scheduler: workerScheduler, externalId, registry, gracePeriodMs, unreadableGoals: startupScan.diagnostics });
        return { project, triggers, goals, scheduler: workerScheduler };
    } catch (error) {
        const cleanupFailures = await settleProjectResources({ scheduler, triggers, runtime, owner });
        if (cleanupFailures.length > 0) {
            throw Object.assign(
                new AggregateError([error, ...cleanupFailures], "Project startup failed and cleanup was incomplete"),
                { cleanupIncomplete: true as const },
            );
        }
        throw error;
    }
}

/**
 * 解析新建 Goal 的项目根目录。
 *
 * @remarks
 * 有登记表的宿主按 projectId 读取登记表的当前主目录：它不是实例打开时缓存的执行根，因此
 * 切换主目录后新建的 Goal 从新目录启动，已有 Goal 的授权工作区保持不变。没有登记表的
 * 单工作区宿主以 Runtime 执行根作为项目根。
 *
 * @param input - 项目登记表、项目标识与实例执行根。
 * @returns 项目根目录绝对路径；worktree 模式从该目录创建独立工作区。
 * @throws `ProjectMainFolderRequiredError` 登记项目没有主目录时抛出。
 * @throws 登记表损坏，或项目已不在登记表中时抛出。
 */
async function resolveGoalProjectRoot(input: {
    readonly registry: ProjectRegistry | undefined;
    readonly projectId: string;
    readonly workspaceRoot: string;
}): Promise<string> {
    const { registry, projectId, workspaceRoot } = input;
    if (registry === undefined) return workspaceRoot;
    const registered = await registry.findById(projectId);
    if (registered === undefined) throw new Error(`Project ${projectId} is no longer registered`);
    const mainRoot = mainFolderPath(registered);
    if (mainRoot === undefined) throw new ProjectMainFolderRequiredError(projectId);
    return mainRoot;
}

/**
 * 在给定项目根下分配工作区并创建 Goal。
 *
 * @remarks
 * 项目根由调用方在创建前解析，不读取实例装配时缓存的执行根；worktree 模式的执行目录由此
 * 创建，shared 模式的执行目录就是该目录。返回的授权对象原样写入 Goal 快照的创建上下文。
 */
async function createGoalThroughWorker(input: {
    readonly runtime: RuntimeComposition;
    readonly scheduler: WorkerScheduler;
    readonly projectRoot: string;
    readonly goalId: string;
    readonly intent: string;
    readonly goalMode?: "supergoal";
    readonly parentGoalId?: string;
    readonly textAttachments?: readonly GoalTextAttachment[];
    readonly modelSelection: GoalModelSelection | undefined;
    readonly workspaceMode: "shared" | "worktree";
}): Promise<{ readonly goal: Goal; readonly authorization: GoalTriggerContext["authorization"] }> {
    const workspace = await allocateGoalWorkspace(
        input.projectRoot,
        input.runtime.dataDirectory,
        input.goalId,
        input.workspaceMode,
    ).catch((error: unknown) => {
        if (input.parentGoalId === undefined) throw error;
        throw new SuperGoalWorkspaceUnavailableError("Unable to allocate an isolated worker workspace", { cause: error });
    });
    const goal = await input.scheduler.createGoal({
        goalId: input.goalId,
        intent: input.intent,
        ...(input.goalMode === undefined ? {} : { goalMode: input.goalMode }),
        ...(input.textAttachments === undefined ? {} : { textAttachments: input.textAttachments }),
        ...(input.modelSelection === undefined ? {} : { modelSelection: input.modelSelection }),
    }, workspace, input.parentGoalId === undefined ? undefined : []);
    return {
        goal: input.parentGoalId === undefined ? goal : {
            ...goal,
            definition: {
                ...goal.definition,
                parentGoalId: input.parentGoalId,
                profile: {
                    ...goal.definition.profile,
                    instructions: [
                        ...goal.definition.profile.instructions,
                        "To check your worktree's Git status, use git_status instead of bash. If the tool is not exposed, look it up with system_find_tools. If the query is unavailable, denied, or fails, report Git status as unknown, not clean.",
                    ],
                },
            },
        },
        authorization: {
            workspace,
            toolIds: goal.definition.profile.toolIds.filter(
                (toolId) => input.runtime.toolRegistry.get(toolId) !== undefined,
            ),
        },
    };
}

const PROJECT_RECOVERY_POLL_INTERVAL_MS = 250;
const MAX_PROJECT_EVENT_BACKLOG = 256;

/** 结算结果非 `undefined` 时抛出原错误。 */
function throwFailure(outcome: unknown | undefined): void {
    if (outcome !== undefined) throw outcome;
}

function projectSessionInputReceipt(receipt: SessionInputReceipt): ProjectInputReceipt {
    return {
        goalId: receipt.goalId,
        inputId: receipt.inputId,
        kind: receipt.kind,
        sequence: receipt.sequence,
        status: receipt.status,
        admittedAtRevision: receipt.admittedAtRevision,
        ...(receipt.targetRunId === undefined ? {} : { targetRunId: receipt.targetRunId }),
        ...(receipt.appliedRunId === undefined ? {} : { appliedRunId: receipt.appliedRunId }),
        ...(receipt.messageIndex === undefined ? {} : { messageIndex: receipt.messageIndex }),
    };
}

function triggerGoalId(trigger: Trigger): string | undefined {
    return "goalId" in trigger ? trigger.goalId : undefined;
}

function triggerRunId(trigger: Trigger): string | undefined {
    if (trigger.type === "instruction") return trigger.payload.runId;
    if (trigger.type === "response" && trigger.payload.action !== "goal_created") return trigger.payload.runId;
    return undefined;
}

function projectInputKind(trigger: Trigger): SessionInputKind {
    if (trigger.type === "instruction" && trigger.payload.action === "cancel") return "interrupt";
    if (trigger.type === "interaction" && trigger.payload.action === "answered") return "respond";
    if (trigger.type === "instruction" && trigger.payload.action === "resume") return "resume";
    return "message";
}

function isCommittedAnswerPush(value: unknown): value is CommittedAnswerPush {
    return typeof value === "object" && value !== null
        && (value as { readonly kind?: unknown }).kind === "committed_answer";
}

class ProjectGoalEventQueue implements AsyncIterable<ProjectGoalEvent>, AsyncIterator<ProjectGoalEvent> {
    private readonly events: ProjectGoalEvent[] = [];
    private readonly waiters: Array<(result: IteratorResult<ProjectGoalEvent>) => void> = [];
    private closed = false;

    constructor(private readonly onReturn: () => void) {}

    push(event: ProjectGoalEvent): boolean {
        if (this.closed) return false;
        const waiter = this.waiters.shift();
        if (waiter !== undefined) {
            waiter({ value: event, done: false });
            return true;
        }
        if (this.events.length >= MAX_PROJECT_EVENT_BACKLOG) {
            this.events.length = 0;
            this.events.push({ type: "stream_fault", code: "backpressure", resync: ["session"] });
            this.closed = true;
            return false;
        }
        this.events.push(event);
        return true;
    }

    close(): void {
        if (this.closed) return;
        this.closed = true;
        for (const waiter of this.waiters.splice(0)) {
            waiter({ value: undefined, done: true });
        }
    }

    next(): Promise<IteratorResult<ProjectGoalEvent>> {
        const event = this.events.shift();
        if (event !== undefined) return Promise.resolve({ value: event, done: false });
        if (this.closed) return Promise.resolve({ value: undefined, done: true });
        return new Promise((resolve) => this.waiters.push(resolve));
    }

    return(): Promise<IteratorResult<ProjectGoalEvent>> {
        this.events.length = 0;
        this.onReturn();
        return Promise.resolve({ value: undefined, done: true });
    }

    [Symbol.asyncIterator](): AsyncIterator<ProjectGoalEvent> {
        return this;
    }
}

async function settleProjectResources(resources: {
    readonly scheduler?: WorkerScheduler | undefined;
    readonly triggers: TriggerStore | undefined;
    readonly runtime: RuntimeComposition | undefined;
    readonly owner: SupervisorOwnership | undefined;
}): Promise<readonly unknown[]> {
    const failures: unknown[] = [];
    try {
        await resources.scheduler?.detachAll();
    } catch (error) {
        failures.push(error);
    }
    try {
        await resources.runtime?.lifecycle.close();
    } catch (error) {
        failures.push(error);
    }
    try {
        resources.triggers?.close();
    } catch (error) {
        failures.push(error);
    }
    try {
        await resources.owner?.close();
    } catch (error) {
        failures.push(error);
    }
    return failures;
}
