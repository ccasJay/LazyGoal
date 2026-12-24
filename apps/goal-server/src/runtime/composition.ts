import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

import {
    createToolRegistration,
    InMemoryToolRegistry,
} from "../../../../packages/tool-core/src/index";
import {
    CheckpointGateGoalStore,
    ManagedResourceRegistry,
    RuntimeLifecycle,
    DEFAULT_GOAL_MODEL_SELECTION,
    DefaultGoalModelSelectionCoordinator,
    TrajectoryCheckpointCommitter,
    allocateDiagnosticTraceRecord,
    readTrajectoryAtSnapshot,
    launch,
    SessionManager,
    type SessionManagerDependencies,
    type GoalInteractionView,
    type InteractionHandlerAttachOptions,
    type InteractionHandlerAttachResult,
    type SessionInteractionHandlers,
    SUPERVISOR_PROFILE_ID,
    type AgentProfile,
    type Goal,
    type GoalCatalog,
    type GoalStore,
    type GoalModelSelection,
    type GoalModelSelectionCoordinator,
    type GoalProtocolValidator,
    type ModelCallMetricsRecorder,
    type TrajectoryReadQuery,
    type TrajectoryReadResult,
    type TrajectoryQueryPort,
    type TrajectoryStore,
    type ToolPolicy,
    type RunnerDependencies,
    IndexedContextLookupService,
    hasUnsettledSessionWork,
} from "../../../../packages/runtime/src/index";
import type { ProjectPermissionProfileStore } from "../../../../packages/permission/src/index";
import {
    DEFAULT_WORKING_MEMORY_LIMITS,
    type WorkingMemoryLimits,
} from "../../../../packages/working-memory/src/index";
import {
    AgentProfileConfigurationError,
    JsonFileDiagnosticTraceSink,
    JsonFileModelInputStore,
    JsonFileRunSpecStore,
    JsonFileAgentProfileStore,
    JsonFileGoalStore,
    JsonFileMetricsStore,
    JsonFileTrajectoryStore,
    JsonFileContextRetrievalIndexStore,
    JsonFileSandboxGrantStore,
    JsonFileProjectPermissionProfileStore,
    JsonFileModelPreferenceStore,
    JsonFileProcessSessionStore,
} from "../../../../packages/storage/src/index";
import { SessionMetricsService } from "../../../../packages/session-metrics/src/index";
import { createAgentExecutor } from "../../../../packages/agent/src/index";
import type { ModelCallContextObserver } from "../../../../packages/model-call/src/index";
import {
    createDefaultModelContextBudgetPolicy,
    createModelContextBudgetPolicy,
    DEFAULT_LLM_CONVERSATION_CHAR_BUDGET,
    DropOldestContextCompactor,
    resolveModelInputEstimator,
    createModelCapabilities,
    ModelCapabilitiesError,
    ModelContextHardOverflowError,
    TokenBudgetPlanner,
    resolveTokenEstimatorEncoding,
    resolveEpochCapacity,
    tryResolveEpochCapacity,
    type EpochCapacity,
    type ModelCapabilities,
    type ModelContextBudgetPolicy,
    type ModelContextBudgetPolicyInput,
    type ModelInputEstimator,
} from "../../../../packages/context-budget/src/index";
import { TrajectoryModelContextAssembler } from "../../../../packages/model-context/src/index";
import {
    createModelExecutionBinding,
    MutableModelBinding,
    type ModelExecutionBinding,
} from "../../../../packages/model-execution/src/index";
import {
    createDefaultPromptBundleRenderer,
    renderContextCompactionPrompt,
    createDefaultPromptBundleProtocolValidator,
} from "../../../../packages/prompt-bundle/src/index";
import {
    readLLMConfig,
} from "../../../../packages/config/src/index";
import {
    LLMConfigurationError,
    readAssistantText,
    type LLMConfig,
} from "../../../../packages/llm-core/src/index";
import { loadContextConfig, loadRuntimeConfig, resolveSelectionConfig, toProviderDeclarations } from "../../../../packages/config/src/index";
import type { RuntimeProviderDeclaration, SettingsDocument } from "../../../../packages/config/src/index";
import {
    ensureSecureConfigFile,
    ensureSecureHomeDirectories,
    ensureSecureWorkspaceDirectories,
    ensureWorkspaceManifest,
    resolveLazyGoalHomePaths,
    resolveWorkspaceHomePaths,
} from "../../../../packages/config/src/index";
import { createLlmStageAdapters, type LlmStageAdapters } from "../../../../packages/llm/src/index";
import type { LLMAdapter, LLMRequest } from "../../../../packages/llm-core/src/index";
import {
    createLlmModelCatalog,
    type LlmModelCatalog,
} from "../../../../packages/model-catalog/src/index";
import {
    createBuiltinCatalogSources,
    createConfiguredCatalogSource,
    createOpenAIChatGPTPlanAdapter,
    isProtocolImplemented,
    createDefaultProviderRegistry,
    createProviderRegistry,
    resolveOpenCodeGoExecutionMetadata,
    usesPresetModelDiscovery,
} from "../../../../packages/llm-adapters/src/index";
import { requestChatGPTPlanToken } from "../chatgpt-plan";
import {
    createDefaultToolRegistrations,
    BashTool,
    createExecuteProgramRegistration,
    EditFileTool,
    ReadFileTool,
    WriteFileTool,
} from "../../../../packages/tools/src/index";
import { ProcessManager } from "../../../../packages/process-runtime/src/index";
import {
    InMemoryExecutionStreamPublisher,
    type ExecutionStreamPublisher,
} from "../../../../packages/execution-stream/src/index";
import { createRuntimeSkillAccess } from "./skill-access";
import { createArchitectureAccess, createArchitectureApprovalVerifier, createArchitectureProposalAccess } from "../architecture-access";
import { readProjectGoalFileRoot } from "../project-file-root";
import { createRunChangeRecorder } from "../run-change-recorder";
import { ProjectRegistry } from "../project-registry";
import { isFolderMounted } from "../project-folders";
import { NotifyingGoalStore } from "../notifying-goal-store";
import { DEFAULT_AGENT_ID, freezeAgentDefinition, resolveAgentDefinition, type AgentToolScope } from "./agent-definition";
import { assertSupervisorProfile } from "./supervisor-profile";
import { resolveWorkspaceIdentityRoot } from "./workspace-identity";
import {
    createExecutionComponents,
    type ExecutionCommands,
} from "./execution-composition";
import { createSpecDraftChecker, DESKTOP_PROJECT_RUNTIME_ENV, desktopSpecDraftChecker } from "./spec-writing-service";
import {
    startSettingsReloader,
    type SettingsReloadDiagnostic,
    type SettingsReloader,
} from "./settings-reload";


/**
 * 默认 Tool 执行策略。
 *
 * @remarks
 * 工具不再逐条申请审批：资源边界由工作区权限档位的 `sandbox`、`approvals` 与
 * `reviewer` 在执行期裁决，Tool 的暴露与输入校验由 Registry 和 Input Contract
 * 负责。因此该策略对已注册 Tool 一律返回 `allow`，不产生 Tool 级审批或授权记录。
 *
 * @returns 允许所有已注册 Tool 的确定性策略。
 * @example
 * ```ts
 * const policy = createDefaultToolPolicy();
 * ```
 */
export function createDefaultToolPolicy(): ToolPolicy {
    return { evaluate: () => "allow" };
}

/**
 * 连接选择坐标：适配器家族、连接实例名与模型标识。
 *
 * @remarks
 * `family` 对应 `providers.<family>`，`name` 对应 `providers.<family>.<name>`；
 * `name` 省略表示该坐标只由组合根的启动连接服务。
 *
 * @example
 * ```ts
 * const coordinate: ProviderConnectionSelection = { family: "openai", name: "mistral", modelId: "mistral-large-latest" };
 * ```
 */
export interface ProviderConnectionSelection {
    /** 已注册的适配器家族标识。 */
    readonly family: string;
    /** 连接实例名；省略时只接受启动连接自身的模型。 */
    readonly name?: string | undefined;
    /** 目标模型标识。 */
    readonly modelId: string;
}

/**
 * 会话执行前显式失败使用的模型绑定错误。
 *
 * @remarks
 * Goal 的模型选择无法解析为当前配置中的具体连接时抛出：不会回退另一个连接、
 * 另一个模型或启动配置，调用方应保持可恢复状态并要求重新选择。
 *
 * @example
 * ```ts
 * throw new ModelBindingUnavailableError({ family: "openai", modelId: "gpt-4o" }, "the Goal selection names no provider connection");
 * ```
 */
export class ModelBindingUnavailableError extends Error {
    readonly code = "MODEL_BINDING_UNAVAILABLE" as const;

    /**
     * @param selection - 无法解析的连接选择坐标。
     * @param reason - 面向用户的不可解析原因；不含凭据。
     */
    constructor(
        readonly selection: ProviderConnectionSelection,
        readonly reason: string,
    ) {
        super(`Goal model selection cannot be resolved: ${reason}`);
        this.name = "ModelBindingUnavailableError";
    }
}

export class ConversationBudgetConfigurationError extends Error {
    readonly code = "INVALID_LLM_CONVERSATION_CHAR_BUDGET" as const;
    readonly variableName = "LLM_CONVERSATION_CHAR_BUDGET" as const;

    constructor() {
        super("LLM_CONVERSATION_CHAR_BUDGET must be a positive safe integer");
        this.name = "ConversationBudgetConfigurationError";
    }
}

export function readConversationCharBudget(
    env: NodeJS.ProcessEnv = process.env,
): number {
    const raw = env.LLM_CONVERSATION_CHAR_BUDGET;
    if (raw === undefined || raw.trim() === "") {
        return DEFAULT_LLM_CONVERSATION_CHAR_BUDGET;
    }
    const normalized = raw.trim();
    if (!/^\d+$/.test(normalized)) {
        throw new ConversationBudgetConfigurationError();
    }
    const budget = Number(normalized);
    if (!Number.isSafeInteger(budget) || budget <= 0) {
        throw new ConversationBudgetConfigurationError();
    }
    return budget;
}

function readModelCapacity(env: NodeJS.ProcessEnv): Pick<ModelCapabilities, "contextWindowTokens" | "maxOutputTokens"> | undefined {
    const windowRaw = env.LLM_CONTEXT_WINDOW_TOKENS;
    const outputRaw = env.LLM_MAX_OUTPUT_TOKENS;
    const encoding = env.LLM_TOKENIZER_ENCODING?.trim();
    if (
        (windowRaw === undefined || windowRaw.trim() === "")
        && (outputRaw === undefined || outputRaw.trim() === "")
        && !encoding
    ) {
        return undefined;
    }
    const parse = (raw: string | undefined, name: string): number => {
        if (raw === undefined || !/^\d+$/.test(raw.trim())) {
            throw new ModelCapabilitiesError(`${name} must be a positive safe integer`);
        }
        const value = Number(raw.trim());
        if (!Number.isSafeInteger(value) || value <= 0) {
            throw new ModelCapabilitiesError(`${name} must be a positive safe integer`);
        }
        return value;
    };
    const contextWindowTokens = parse(windowRaw, "LLM_CONTEXT_WINDOW_TOKENS");
    const maxOutputTokens = parse(outputRaw, "LLM_MAX_OUTPUT_TOKENS");
    if (maxOutputTokens >= contextWindowTokens) {
        throw new ModelCapabilitiesError("maxOutputTokens must be less than contextWindowTokens");
    }
    return { contextWindowTokens, maxOutputTokens };
}

/** 明确编码才建立 Token 能力；只有容量时保留容量并使用独立的字符兜底。 */
export function readModelCapabilities(
    env: NodeJS.ProcessEnv = process.env,
    estimator?: ModelInputEstimator,
): ModelCapabilities | undefined {
    const capacity = readModelCapacity(env);
    if (capacity === undefined) return undefined;
    const encoding = env.LLM_TOKENIZER_ENCODING?.trim() || estimator?.encoding;
    if (encoding === undefined) return undefined;
    const named = resolveTokenEstimatorEncoding(encoding);
    return createModelCapabilities({
        ...capacity,
        tokenEstimator: estimator?.unit === "token" && estimator.encoding === named.encoding ? estimator : named,
    });
}

function safeNotifyModelCallMetric(
    notify: NonNullable<RuntimeCompositionOptions["onModelCallMetric"]>,
    event: {
        readonly phase: "started" | "finished";
        readonly goalId: string;
        readonly runId: string;
        readonly callId: string;
    },
): void {
    try {
        notify(event);
    } catch {
        // 回调失败不阻断执行与本地指标落盘。
    }
}

function wrapModelCallMetricsRecorder(
    recorder: ModelCallMetricsRecorder,
    notify: RuntimeCompositionOptions["onModelCallMetric"],
): ModelCallMetricsRecorder {
    if (notify === undefined) return recorder;
    return {
        record: async (fact) => {
            const event = {
                phase: fact.recordType === "call_started" ? "started" as const : "finished" as const,
                goalId: fact.goalId,
                runId: fact.runId,
                callId: fact.callId,
            };
            if (fact.recordType !== "call_started") {
                try {
                    await recorder.record(fact);
                } finally {
                    safeNotifyModelCallMetric(notify, event);
                }
                return;
            }
            safeNotifyModelCallMetric(notify, event);
            try {
                await recorder.record(fact);
            } catch (error) {
                safeNotifyModelCallMetric(notify, { ...event, phase: "finished" });
                throw error;
            }
        },
    };
}

/** 为服务端明确配置的登记 OpenCode Go 模型补齐 Adapter 执行契约。 */
function configuredModelAdapterConfig(config: LLMConfig): LLMConfig {
    if (config.provider !== "opencode-go") return config;
    const metadata = resolveOpenCodeGoExecutionMetadata(config.model);
    return metadata === undefined ? config : {
        ...config,
        protocol: metadata.protocol,
        contextWindowTokens: metadata.contextWindowTokens,
        maxOutputTokens: metadata.maxOutputTokens,
        reasoning: metadata.reasoning,
        vision: metadata.vision,
        supportsRequiredToolChoice: metadata.supportsRequiredToolChoice,
    };
}

/**
 * 创建 Runtime 装配时由宿主提供的工作区与资源边界。
 *
 * @remarks
 * `cwd` 是实际工具与沙箱执行目录；使用 Git worktree 时，`workspaceIdentityRoot`
 * 仍指向其所属项目根，用于解析项目级权限及工作区数据。注入的 GoalStore 仍由宿主拥有。
 *
 * @example
 * ```ts
 * const options: RuntimeCompositionOptions = {
 *   cwd: "/var/lib/lazygoal/worktrees/goal-1",
 *   workspaceIdentityRoot: "/workspace/project",
 * };
 * ```
 */
export interface RuntimeCompositionOptions {
    readonly cwd?: string;
    /** 将执行工作目录映射回拥有权限账本的项目根目录。 */
    readonly workspaceIdentityRoot?: string;
    /**
     * 与执行根并列的已挂载目录绝对路径。
     *
     * @remarks
     * 透传给默认工具注册与其沙箱：这些目录内的读写被允许，但仍按现有权限与审批裁决；
     * 相对路径仍以执行根为基解析。省略时工具只覆盖执行根。
     */
    readonly additionalRoots?: readonly string[] | undefined;
    readonly dataDirectory?: string;
    readonly env?: NodeJS.ProcessEnv;
    /**
     * 注入的启动适配器。
     *
     * @remarks
     * 提供时它就是本实例唯一的连接；省略且没有任何可用选型时，实例不持有启动适配器，
     * 直到某个 Goal 的选型被解析并发布为模型绑定。
     */
    readonly adapter?: LLMAdapter;
    /**
     * 允许在没有运行模型选择的情况下完成装配。
     *
     * @remarks
     * 供按连接与候选模型工作、把选型推迟到首次执行的宿主使用：Home 只有 `providers`
     * 或完全没有设置文件时仍然打开实例，供应商声明与候选目录照常可用，但实例不持有
     * 默认选型与启动适配器。执行前必须先由 Goal 快照确定工作模型。
     */
    readonly allowUnconfiguredModels?: boolean;
    /** 由 Supervisor 持有的 Goal 快照 Port；注入后本实例不直接写 Goal 文件。 */
    readonly goalStore?: GoalStore;
    readonly thinkAdapter?: LLMAdapter;
    /** 新 Goal 的宿主工具范围；工作区宿主还兼容固定的本地定义文件。 */
    readonly agentScope?: AgentToolScope;
    readonly toolRegistry?: InMemoryToolRegistry;
    readonly toolPolicy?: ToolPolicy;
    readonly abortController?: AbortController;
    /** 项目权限档位存储；省略时使用工作区下的默认文件存储。 */
    readonly permissionProfileStore?: ProjectPermissionProfileStore;
    /**
     * 实例自有资源集合；省略时由本装配创建。
     *
     * @remarks 显式交付时，其中的资源视为实例自有资源：装配失败与实例关闭都会结算它们；宿主借出的 Port 不属于该集合。
     */
    readonly resources?: ManagedResourceRegistry;
    readonly goalIdGenerator?: () => string;
    readonly runIdGenerator?: () => string;
    readonly gracePeriodMs?: number;
    readonly modelInputEstimator?: ModelInputEstimator;
    readonly modelContextBudget?: ModelContextBudgetPolicyInput;
    /** 显式覆盖 `[context]` 小节；省略时从 Home 配置文件读取。 */
    readonly contextConfig?: {
        readonly epochLimitTokens?: number;
        readonly compactThresholdPercent?: number;
    };
    readonly modelCatalog?: LlmModelCatalog;
    readonly modelBinding?: MutableModelBinding;
    readonly goalModelSelectionCoordinator?: GoalModelSelectionCoordinator;
    /** 模型调用指标开始或结束时的实时同步通知（如独立 Worker 转发给 Supervisor）。 */
    readonly onModelCallMetric?: (event: {
        readonly phase: "started" | "finished";
        readonly goalId: string;
        readonly runId: string;
        readonly callId: string;
    }) => void;
    /** 每次实际模型请求交给适配器前观察上下文估算；回调失败不影响调用与恢复。 */
    readonly onModelContextObservation?: ModelCallContextObserver;
    readonly adapterFactory?: (
        selection: GoalModelSelection,
        stage: "think" | "decide",
    ) => LLMAdapter;
}

/**
 * 无界面宿主可用的交互接入端口。
 *
 * @remarks
 * `attach` 打开（或复用）指定 Goal 的 Runtime 会话并注册按交互种类分派的处理函数；
 * 历史等待不会因此被自动回答，只有本实例新产生的等待或宿主显式恢复发现的请求才会
 * 投递。`read` 只读读取当前等待的类型化视图，不推进状态。解除句柄不取消 Goal。
 *
 * @example
 * ```ts
 * const attached = await root.interactions.attach("goal-1", { onTaskApproval: async () => ({ kind: "unhandled" }) });
 * ```
 */
export interface RuntimeInteractionPort {
    /**
     * 打开 Goal 会话并注册交互处理器。
     *
     * @param goalId - 目标 Goal 的稳定标识。
     * @param handlers - 按交互种类注册的处理函数。
     * @param options - 可选的故障报告回调。
     * @returns 已连接句柄，或会话不可用、已有自动所有者时的稳定拒绝。
     */
    attach(
        goalId: string,
        handlers: SessionInteractionHandlers,
        options?: InteractionHandlerAttachOptions,
    ): Promise<InteractionHandlerAttachResult>;
    /**
     * 只读读取当前等待的类型化视图。
     *
     * @param goalId - 目标 Goal 的稳定标识。
     * @returns 当前等待视图；Goal 缺失或没有可决定等待时返回 `undefined`。
     */
    read(goalId: string): Promise<GoalInteractionView | undefined>;
}

export interface RuntimeComposition {
    /** 当前宿主配置的 Skill Home；只供服务端校验用户已选择的本地包。 */
    readonly skillHomeDirectory?: string;
    readonly workspaceRoot: string;
    /** 本工作区的稳定身份；权限档位、授权账本与 Trigger 绑定都使用它。 */
    readonly workspaceId: string;
    readonly workspaceHomeDirectory: string;
    readonly dataDirectory: string;
    readonly goalsDirectory: string;
    readonly llmConfig?: LLMConfig;
    /** 当前工作区权限档位的持久化存储；worker 与 Web 共用同一记录。 */
    readonly permissionProfileStore: ProjectPermissionProfileStore;
    /**
     * 判定家族是否已注册。
     *
     * @remarks
     * 供应商清单只存在于适配器注册表；配置解析与 HTTP 边界都通过本判定，不各自维护白名单。
     */
    hasProviderFamily(family: string): boolean;
    /** 已注册的家族标识，供设置投影展示与校验。 */
    providerFamilyIds(): readonly string[];
    /**
     * 判定家族是否接受连接级端点覆盖。
     *
     * @remarks
     * 事实由适配器声明；未注册的家族返回 `false`。
     */
    acceptsEndpointOverride(family: string): boolean;
    /**
     * 读取最近一次设置热加载失败的可定位诊断。
     *
     * @remarks
     * 只有完整解析与结构校验成功才替换解析视图并清空诊断；失败时上一版视图继续
     * 使用，文件不会被回写。注入适配器时不启用热加载，本方法始终返回 `undefined`。
     *
     * @returns 失败时返回非空诊断列表；最近一次重载成功或未启用热加载时为 `undefined`。
     * @example
     * ```ts
     * const diagnostics = root.settingsDiagnostics();
     * if (diagnostics !== undefined) console.warn(`${diagnostics[0]?.path}`);
     * ```
     */
    settingsDiagnostics(): readonly SettingsReloadDiagnostic[] | undefined;
    /** 等待设置文件版本检查。失败沿用上一版有效视图，由 settingsDiagnostics 提供详情。 */
    refreshSettings(): Promise<void>;
    /**
     * 当前解析视图中的供应商连接声明。
     *
     * @remarks
     * 返回最近一次成功解析的声明快照，不含凭据；热加载成功后立即反映新值。
     * 注入适配器时组合根不读取设置文件，声明为空。
     *
     * @returns 按设置文件声明顺序排列的供应商声明。
     * @example
     * ```ts
     * const names = root.providerDeclarations().map(declaration => declaration.provider);
     * ```
     */
    providerDeclarations(): readonly RuntimeProviderDeclaration[];
    readonly conversationCharBudget: number;
    readonly contextCompactor: DropOldestContextCompactor;
    readonly modelInputEstimator: ModelInputEstimator;
    readonly modelCapabilities?: ModelCapabilities;
    readonly modelContextPolicy: ModelContextBudgetPolicy;
    readonly trajectoryContextAssembler: TrajectoryModelContextAssembler;
    /**
     * 启动适配器。
     *
     * @remarks
     * 允许缺省选型的实例在没有可用连接时不持有它；调用方不得把它当成默认模型，
     * 需要按 Goal 快照解析出的选择构造适配器。
     */
    readonly adapter?: LLMAdapter | undefined;
    /**
     * 为一次性纯文本请求构造指定模型选择对应的摘要 Adapter。
     *
     * @remarks
     * 只构造 Adapter，不发布或修改进程级模型绑定；动态执行元数据按该选择解析。
     * 返回的 Adapter 用于不携带结构化输出、不携带工具的一次性文本生成，调用方应传入
     * 服务端已解析的模型选择，并为 OpenCode Go 请求提供稳定的 `sessionId`。
     *
     * @param selection - 经服务端模型目录确认可选的完整模型选择。
     * @returns 与该选择对应、可独立用于一次性纯文本请求的 Adapter。
     * @throws ModelBindingUnavailableError 当选择的 Provider 与其连接配置不一致时抛出。
     * @throws LLMConfigurationError 当选择记录的执行协议无法在当前连接上分发，或动态模型执行元数据不完整时抛出。
     * @example
     * ```ts
     * const adapter = root.createSummaryAdapterForSelection(selection);
     * ```
     */
    readonly createSummaryAdapterForSelection: (selection: GoalModelSelection) => LLMAdapter;
    /** 为协调会话的已选模型建立工具决策适配器，不改写其他 Goal 的当前绑定。 */
    readonly createRoleAdapterForSelection: (selection: GoalModelSelection) => LLMAdapter;
    /** 新建 Goal 冻结的定义；恢复中的 Goal 不使用此值。 */
    readonly agentDefinition: AgentProfile;
    readonly readFileTool?: ReadFileTool;
    readonly toolRegistry: InMemoryToolRegistry;
    readonly toolPolicy: ToolPolicy;
    readonly store: GoalStore & GoalCatalog;
    readonly workspaceGoalStore: Pick<GoalStore, "restore"> & GoalCatalog;
    readonly manageGoal: {
        readonly setArchived: (goalId: string, archived: boolean) => Promise<"ok" | "goal_not_found" | "goal_not_terminal" | "goal_has_pending_inputs">;
        readonly delete: (goalId: string, unclaimedFirstRunId?: string) => Promise<"ok" | "goal_not_found" | "goal_not_terminal" | "goal_has_pending_inputs">;
    };
    readonly notifyingStore: NotifyingGoalStore;
    readonly trajectoryStore: TrajectoryStore;
    /** 正式工作区的可查询 Trajectory Store；Browser 轨迹路由只使用这一实例。 */
    readonly workspaceTrajectoryStore: TrajectoryStore & TrajectoryQueryPort;
    readonly contextLookupService: IndexedContextLookupService;
    readonly modelCatalog: LlmModelCatalog;
    readonly modelBinding: MutableModelBinding;
    /**
     * 按已保存的 Goal 选择发布阶段适配器。
     *
     * @remarks
     * 选择与当前绑定时，不发布新 generation，也不重建适配器。连接不可解析时抛出异常并保留当前绑定。
     */
    readonly alignModelBinding: (selection: GoalModelSelection | undefined) => void;
    readonly goalModelSelectionCoordinator: GoalModelSelectionCoordinator;
    /**
     * 调用方显式提供的进程启动模型。
     *
     * @remarks
     * 环境变量或注入绑定可提供启动模型。只加载供应商声明时省略该属性；
     * 执行使用 Goal 快照保存的选型。
     */
    readonly defaultModelSelection?: GoalModelSelection | undefined;
    /**
     * 按选择坐标解析连接配置；所有凭据与端点获取的唯一路径。
     *
     * @remarks
     * 设置文件是权威时只按 `providers.<family>.<name>` 解析，`name` 缺失、连接不存在
     * 或模型未在该连接的 `models[]` 中声明都直接抛出，不回退其它连接或启动配置。
     * 环境变量是权威时（组合根未持有设置文档），只接受启动连接自身家族的选择。
     *
     * @param selection - 适配器家族、连接实例名与模型标识。
     * @returns 携带凭据、端点与声明容量的连接配置。
     * @throws ModelBindingUnavailableError 选择无法解析为当前可服务的连接。
     * @throws LLMConfigurationError 连接存在但模型未在该连接中声明。
     * @example
     * ```ts
     * const config = root.resolveConnectionSelection({ family: "openai", name: "mistral", modelId: "mistral-large-latest" });
     * ```
     */
    readonly resolveConnectionSelection: (selection: ProviderConnectionSelection) => LLMConfig;
    /**
     * 装配模型目录的查询连接。官方预设可查询尚未写在设置中的模型 ID。
     * @param selection - 查询目标，具名连接必须按家族与名称解析。
     * @returns 仅供服务端目录使用的连接配置，模型是否可执行由目录验证。
     * @throws 无法解析连接或自定义连接的模型未声明。
     */
    resolveModelCatalogConnection(selection: ProviderConnectionSelection): LLMConfig;
    readonly retrievalIndexStore: JsonFileContextRetrievalIndexStore;
    readonly traceSink: JsonFileDiagnosticTraceSink;
    readonly metricsStore: JsonFileMetricsStore;
    /** 指标核心服务；HTTP 指标路由由消费者装配。 */
    readonly sessionMetricsService: SessionMetricsService;
    readonly protocolValidator: GoalProtocolValidator;
    readonly workingMemoryLimits: WorkingMemoryLimits;
    readonly checkpointCommitter: TrajectoryCheckpointCommitter;
    readonly executionStream: ExecutionStreamPublisher;
    readTrajectory(
        query: TrajectoryReadQuery,
    ): Promise<Readonly<TrajectoryReadResult>>;
    readWorkspaceTrajectory(
        query: TrajectoryReadQuery,
    ): Promise<Readonly<TrajectoryReadResult>>;
    readWorkspaceModelInputs(goalId: string, runId: string): Promise<readonly import("../../../../packages/runtime/src/model-input").ModelInputRecord[]>;
    /** 读取已提交草稿正文；摘要必须与 Snapshot 引用一致。 */
    readWorkspaceRunSpec(goalId: string, runId: string, digest: string): Promise<string>;
    /** 启动 Spec Run 前检查固定上游校验依赖；不可用时抛出。 */
    checkSpecWritingAvailable(): Promise<void>;
    readonly checkpointStore: CheckpointGateGoalStore;
    /**
     * 现有无界面装配暴露的内部会话操作。
     *
     * @remarks
     * 仓库内调用方通过该入口完成创建、流式交互、审批、关闭与重建恢复，不需要启动
     * HTTP、绑定端口或手工组合 Runner。它不是对外稳定的 SDK API。
     *
     * @example
     * ```ts
     * const created = await root.sessions.create({
     *     goalId: "goal-1", inputId: "input-1", content: "实现恢复能力",
     * });
     * if (created.ok) await created.session.send({ kind: "message", inputId: "input-2", content: "继续" });
     * ```
     */
    readonly sessions: SessionManager;
    /**
     * 无界面宿主接入会话交互处理器的窄入口。
     *
     * @remarks
     * 只做「打开 Goal 会话 → 注册处理器」与只读等待视图读取，不暴露 SessionManager
     * 内部对象，也不需要启动 HTTP 或绑定进程信号。处理器结果仍按统一 `send`
     * 受理，受既有身份、授权与提交规则约束；同一 Goal 只允许一个自动所有者。
     *
     * @example
     * ```ts
     * const attached = await root.interactions.attach("goal-1", {
     *     onQuestion: async () => ({ kind: "respond", response: { kind: "skip_question" } }),
     * });
     * if (!attached.ok) console.error(attached.code);
     * ```
     */
    readonly interactions: RuntimeInteractionPort;
    readonly resources: ManagedResourceRegistry;
    readonly abortController: AbortController;
    readonly lifecycle: RuntimeLifecycle;
    /**
     * 调用方需要的执行与控制命令；写控制已纳入实例受理与关闭结算边界。
     *
     * @remarks
     * `launch` 在推进前把请求的选型（省略时为实例默认选型）对齐为当前模型执行绑定，
     * 使 Goal 选型与上下文预算、适配器能力一致；选型无法由当前连接服务时拒绝。
     */
    readonly commands: ExecutionCommands;
    /**
     * 无界面宿主使用的启动入口。
     *
     * @remarks
     * 与 `commands.launch` 共用同一选型对齐、默认选型与生命周期受理边界。
     */
    readonly launcher: {
        launch: (request: Parameters<typeof launch>[0], control?: Parameters<typeof launch>[2]) => ReturnType<typeof launch>;
    };
    /** 浏览器宿主使用的启动入口；要求显式选型，创建失败时恢复原模型绑定。 */
    readonly browserLauncher: {
        launch: (request: Parameters<typeof launch>[0], control?: Parameters<typeof launch>[2]) => ReturnType<typeof launch>;
    };
    /**
     * 把宿主已受理的写操作纳入同一生命周期受理边界。
     *
     * @param label - 关闭失败报告中使用的操作类别。
     * @param operation - 已受理的实际写操作。
     * @returns 操作结果；实例进入 closing 或 closed 后以 `RuntimeLifecycleUnavailableError` 拒绝，并持续参与关闭结算直到完成。
     */
    runTrackedOperation<T>(label: string, operation: () => Promise<T>): Promise<T>;
    /** 默认 Goal ID 生成器；省略时使用随机 UUID，调用方通常显式提供目标 Goal ID。 */
    readonly goalIdGenerator: () => string;
    readonly runIdGenerator: () => string;
}

export async function resolveWorkspaceRoot(
    cwd: string = process.cwd(),
): Promise<string> {
    return realpath(cwd);
}

export async function createRuntimeComposition(
    options: RuntimeCompositionOptions = {},
): Promise<RuntimeComposition> {
    const resources = options.resources ?? new ManagedResourceRegistry();
    try {
        return await assembleRuntimeComposition(options, resources);
    } catch (error) {
        // 装配失败时只结算实例自有资源；借出的 Port、Store 与控制器保持原状，初始故障原样抛出。
        await resources.closeAll().catch(() => undefined);
        throw error;
    }
}

async function assembleRuntimeComposition(
    options: RuntimeCompositionOptions,
    resources: ManagedResourceRegistry,
): Promise<RuntimeComposition> {
    if ("profile" in options) {
        throw new AgentProfileConfigurationError("<unsupported>", "<runtime>", "Agent definitions cannot be overridden at startup");
    }
    const env = options.env ?? process.env;
    const homePaths = resolveLazyGoalHomePaths(env);
    const providerRegistry = createDefaultProviderRegistry();
    const hasProviderFamily = (family: string): boolean => providerRegistry.has(family);
    const acceptsEndpointOverride = (family: string): boolean => {
        if (!providerRegistry.has(family)) return false;
        return providerRegistry.require(family).endpointOverridable;
    };
    const buildRuntimeRegistry = (declarations: readonly RuntimeProviderDeclaration[]) => {
        const sources = declarations.map(declaration => createConfiguredCatalogSource(
            providerRegistry.require(declaration.family),
            declaration.provider,
            declaration.models.map(model => ({
                id: model.id,
                displayName: model.displayName,
                contextWindowTokens: model.contextWindowTokens,
                ...(model.maxOutputTokens === undefined ? {} : { maxOutputTokens: model.maxOutputTokens }),
                ...(model.reasoning === undefined ? {} : { reasoning: model.reasoning }),
                ...(model.reasoningEfforts === undefined ? {} : { reasoningEfforts: model.reasoningEfforts }),
                ...(model.vision === undefined ? {} : { vision: model.vision }),
                ...(model.supportsRequiredToolChoice === undefined
                    ? {}
                    : { supportsRequiredToolChoice: model.supportsRequiredToolChoice }),
            })),
            declaration.protocol,
            declaration.chatGPTPlan !== true,
        ));
        return {
            sources,
            registry: createProviderRegistry([
                ...providerRegistry.definitions().filter(family => !declarations.some(declaration =>
                    declaration.family === family.id && declaration.provider === family.id)),
                ...declarations.map((declaration, index) => {
                    const family = providerRegistry.require(declaration.family);
                    return {
                        id: declaration.provider,
                        endpointOverridable: family.endpointOverridable,
                        protocol: declaration.protocol ?? family.protocol,
                        catalog: sources[index]!,
                        // 家族工厂以家族 id 校验连接配置；实例以自定义名称注册，调用前先投影回家族 id。
                        createAdapter: (config: LLMConfig) => declaration.chatGPTPlan === true
                            ? createOpenAIChatGPTPlanAdapter(config.model, () => requestChatGPTPlanToken(env))
                            : family.createAdapter({ ...config, provider: declaration.family }),
                    };
                }),
            ]),
        };
    };
    let runtimeRegistry = providerRegistry;
    let configuredSources: ReturnType<typeof buildRuntimeRegistry>["sources"] = [];
    const buildModelCatalog = (sources: typeof configuredSources): LlmModelCatalog =>
        options.modelCatalog ?? createLlmModelCatalog({
            sources: [...createBuiltinCatalogSources(), ...sources],
            isProtocolImplemented,
        });
    let modelCatalog: LlmModelCatalog;
    let declaredProviders: readonly RuntimeProviderDeclaration[] = [];
    let settingsReloader: SettingsReloader | undefined;
    let llmConfig: LLMConfig | undefined;
    /**
     * 设置文件是权威时持有的已校验文档；按选择坐标解析凭据与端点的单一来源。
     *
     * @remarks
     * 只在启动连接来自设置文件时维护；环境变量权威的组合根不读取、也不热替换它。
     */
    let settingsDocument: SettingsDocument | undefined;
    let usesHomeSettings = false;
    /**
     * 启动适配器。
     *
     * @remarks
     * 允许缺省选型且没有任何可用连接时为 `undefined`；此时执行前必须先解析 Goal 的
     * 工作模型并发布绑定，实例不会借用其它连接或占位模型。
     */
    let adapter: LLMAdapter | undefined;
    let configuredStageAdapters: Readonly<LlmStageAdapters> | undefined;
    const allowUnconfiguredModels = options.allowUnconfiguredModels === true;
    if (options.adapter !== undefined) {
        adapter = options.adapter;
        try {
            llmConfig = readLLMConfig(env, { acceptsEndpointOverride });
            configuredStageAdapters = createLlmStageAdapters(configuredModelAdapterConfig(llmConfig), { registry: runtimeRegistry });
        } catch {
            llmConfig = undefined;
            configuredStageAdapters = undefined;
        }
    } else {
        try {
            llmConfig = readLLMConfig(env, { acceptsEndpointOverride });
        } catch (error) {
            const hasHomeConfig = existsSync(homePaths.settingsFile);
            if (hasHomeConfig || allowUnconfiguredModels) {
                const runtimeConfig = await loadRuntimeConfig({
                    env,
                    homePaths,
                    knownProviderFamilies: providerRegistry.ids(),
                    acceptsEndpointOverride,
                    ...(allowUnconfiguredModels ? { allowMissingSelection: true } : {}),
                });
                llmConfig = runtimeConfig.llm;
                settingsDocument = runtimeConfig.document;
                usesHomeSettings = true;
                declaredProviders = runtimeConfig.providers ?? [];
                ({ sources: configuredSources, registry: runtimeRegistry } = buildRuntimeRegistry(declaredProviders));
            } else {
                if (error instanceof LLMConfigurationError) {
                    throw new LLMConfigurationError(
                        error.missing,
                        `${error.message} Please configure ${homePaths.settingsFile}, or pass the LLM_* environment variables.`,
                    );
                }
                throw error;
            }
        }
        if (llmConfig !== undefined) {
            configuredStageAdapters = createLlmStageAdapters(configuredModelAdapterConfig(llmConfig), { registry: runtimeRegistry });
            adapter = configuredStageAdapters.decideAdapter;
        }
    }
    if (llmConfig !== undefined) {
        const declared = declaredProviders.some(entry => entry.provider === llmConfig!.provider);
        const legacy = llmConfig.provider === "anthropic" || llmConfig.provider === "google";
        if (!providerRegistry.has(llmConfig.provider) && !declared && !legacy) {
            throw new LLMConfigurationError([], `Unknown provider "${llmConfig.provider}"; register an adapter or declare it under [providers.<family>.<name>]`);
        }
    }
    modelCatalog = buildModelCatalog(configuredSources);
    if (options.adapter === undefined) {
        // 注入适配器时由调用方拥有模型与上下文配置，组合根不读取真实 Home，也不监视设置文件。
        settingsReloader = startSettingsReloader({
            settingsFile: homePaths.settingsFile,
            knownProviderFamilies: providerRegistry.ids(),
            acceptsEndpointOverride,
            apply: (document) => {
                const declarations = toProviderDeclarations(document);
                const view = buildRuntimeRegistry(declarations);
                const catalog = buildModelCatalog(view.sources);
                declaredProviders = declarations;
                runtimeRegistry = view.registry;
                modelCatalog = catalog;
                // 只有设置文件已经是启动权威时才替换文档：环境变量权威的进程不中途改用文件里的凭据。
                if (usesHomeSettings) settingsDocument = document;
            },
        });
        resources.register({ close: () => settingsReloader?.close() });
    }
    const conversationCharBudget = readConversationCharBudget(env);
    const configuredEstimator = resolveModelInputEstimator(options.modelInputEstimator);
    const modelCapabilities = readModelCapabilities(env, configuredEstimator);
    const envCapacity = readModelCapacity(env);
    const modelInputEstimator = modelCapabilities?.tokenEstimator ?? resolveModelInputEstimator();
    // 注入适配器时由调用方拥有模型与上下文配置，不读取真实 Home 的设置文件。
    const contextConfig = options.contextConfig
        ?? (options.adapter === undefined ? await loadContextConfig({ homePaths }) : undefined);
    // 选择快照可能来自在线目录且不含容量；此时以该 Goal 所属 Provider 配置声明的窗口为准。
    const configuredContextWindowTokens = (): number | undefined => llmConfig !== undefined && "contextWindowTokens" in llmConfig
        ? llmConfig.contextWindowTokens
        : envCapacity?.contextWindowTokens;
    const resolveGoalEpochCapacity = (goal: Goal): EpochCapacity => resolveEpochCapacity({
        modelContextWindowTokens: goal.state.modelSelection?.contextWindowTokens
            ?? configuredContextWindowTokens(),
        configuredLimitTokens: contextConfig?.epochLimitTokens,
        thresholdPercent: contextConfig?.compactThresholdPercent,
    });
    const workspaceRoot = await resolveWorkspaceRoot(options.cwd ?? process.cwd());
    const workspaceIdentityRoot = await resolveWorkspaceIdentityRoot(options.workspaceIdentityRoot ?? workspaceRoot);
    const workspaceHomePaths = await resolveWorkspaceHomePaths(homePaths, workspaceIdentityRoot);
    const dataDirectory = options.dataDirectory !== undefined
        ? resolve(options.dataDirectory)
        : workspaceHomePaths.workspaceDirectory;
    const goalsDirectory = join(dataDirectory, "goals");
    const scope = options.agentScope ?? "workspace";
    const profilesDirectory = homePaths.agentProfilesDir;
    const profilePath = join(profilesDirectory, `${DEFAULT_AGENT_ID}.json`);
    // 固定文件仅供工作区读取兼容；其他历史 Profile 不再参与新 Goal 装配。
    const legacyProfiles = scope === "workspace" ? new JsonFileAgentProfileStore(profilesDirectory) : undefined;
    const legacyDefault = await legacyProfiles?.load(DEFAULT_AGENT_ID);
    const agentDefinition = legacyDefault === undefined ? resolveAgentDefinition(scope) : freezeAgentDefinition(legacyDefault);
    const supervisorDefinition = await legacyProfiles?.load(SUPERVISOR_PROFILE_ID);

    const abortController = options.abortController ?? new AbortController();
    const hostInstanceId = randomUUID();
    const processSessionStore = new JsonFileProcessSessionStore(dataDirectory, hostInstanceId);
    const processManager = new ProcessManager({
        store: processSessionStore,
        hostInstanceId,
        resources,
    });

    const desktopProject = dirname(dataDirectory) === homePaths.projectsDir;
    const skillProjectRegistry = desktopProject ? new ProjectRegistry(env) : undefined;
    const resolveFileRoot = (goalId: string) => readProjectGoalFileRoot(goalId, checkpointStore, dataDirectory, async path =>
        skillProjectRegistry ? isFolderMounted(await skillProjectRegistry.findById(basename(dataDirectory)), path)
            : path === workspaceRoot || path === workspaceIdentityRoot);
    const skillAccess = createRuntimeSkillAccess(homePaths.homeDirectory, async goal => {
        const workspace = goal.definition.triggerContext?.authorization.workspace;
        // 未分配工作树的桌面 Goal 不回退到主目录；单工作区宿主只能使用自身执行根。
        if (!workspace) return desktopProject || env[DESKTOP_PROJECT_RUNTIME_ENV] === "1" ? null : workspaceRoot;
        if (workspace.executionRoot !== workspaceRoot) return null;
        const root = await resolveFileRoot(goal.id);
        return root.ok ? root.root : null;
    });

    let toolRegistry: InMemoryToolRegistry;
    let readFileTool: ReadFileTool | undefined;
    if (options.toolRegistry !== undefined) {
        toolRegistry = options.toolRegistry;
        readFileTool = undefined;
    } else {
        readFileTool = new ReadFileTool(workspaceRoot);
        toolRegistry = new InMemoryToolRegistry(createDefaultToolRegistrations(workspaceRoot, {
            ...(desktopProject ? { beginFileChange: createRunChangeRecorder(goalsDirectory, workspaceRoot, resolveFileRoot) } : {}),
            processManager,
            processSessionStore,
            ...(scope === "workspace" ? {
                readArchitecture: createArchitectureAccess(workspaceRoot, dataDirectory,
                    { restore: id => checkpointStore.restore(id) }, resolveFileRoot),
                proposeArchitecture: createArchitectureProposalAccess(workspaceRoot, dataDirectory,
                    { restore: id => checkpointStore.restore(id) }, resolveFileRoot),
            } : {}),
            skillAvailable: async (id, selection) => {
                const goal = await checkpointStore.restore(id);
                return !!goal && await skillAccess.available(goal, selection);
            },
            additionalRoots: options.additionalRoots,
        }));
    }

    const missingToolId = agentDefinition.toolIds.find(
        (toolId) => toolRegistry.get(toolId) === undefined,
    );

    if (missingToolId !== undefined) {
        throw new AgentProfileConfigurationError(
            agentDefinition.id,
            legacyDefault === undefined ? `<agent:${scope}>` : profilePath,
            `toolIds 引用了未注册的 Tool "${missingToolId}"`,
        );
    }

    if (supervisorDefinition !== undefined) {
        assertSupervisorProfile(
            supervisorDefinition,
            toolRegistry,
            join(profilesDirectory, `${SUPERVISOR_PROFILE_ID}.json`),
        );
    }

    if (options.dataDirectory === undefined) {
        await ensureSecureHomeDirectories(homePaths);
        if (existsSync(homePaths.settingsFile)) {
            await ensureSecureConfigFile(homePaths.settingsFile);
        }
        if (legacyDefault !== undefined) {
            await ensureSecureConfigFile(profilePath);
        }
        await ensureWorkspaceManifest(workspaceHomePaths, workspaceIdentityRoot);
        if (dataDirectory === workspaceHomePaths.workspaceDirectory) {
            await ensureSecureWorkspaceDirectories(workspaceHomePaths);
        }
    }

    const modelContextPolicy = options.modelContextBudget === undefined
        ? modelCapabilities === undefined
            ? createDefaultModelContextBudgetPolicy(modelInputEstimator)
            : createModelContextBudgetPolicy({
                modelInputBudget: Math.floor(modelCapabilities.contextWindowTokens * 0.95),
                responseReserve: modelCapabilities.maxOutputTokens,
            }, modelInputEstimator)
        : createModelContextBudgetPolicy(
            options.modelContextBudget,
            modelInputEstimator,
        );
    const renderer = await createDefaultPromptBundleRenderer();
    const contextCompactor = new DropOldestContextCompactor(
        conversationCharBudget,
    );

    // Web Composition Root 直接使用正式工作区 GoalStore 与 TrajectoryStore，不使用终端 AggregatedStore
    const primaryGoalStore = new JsonFileGoalStore(goalsDirectory);
    const store: GoalStore & GoalCatalog = options.goalStore === undefined
        ? primaryGoalStore
        : {
            save: (goal) => options.goalStore!.save(goal),
            restore: (goalId) => options.goalStore!.restore(goalId),
            ...(options.goalStore.readRevision === undefined
                ? {}
                : { readRevision: (goalId: string) => options.goalStore!.readRevision!(goalId) }),
            listResumable: () => primaryGoalStore.listResumable(),
            listHistory: () => primaryGoalStore.listHistory(),
        };
    const metricsStore = new JsonFileMetricsStore(goalsDirectory);
    const sessionMetricsService = new SessionMetricsService(store, metricsStore, metricsStore, (goal) => tryResolveEpochCapacity({
        modelContextWindowTokens: goal.state.modelSelection?.contextWindowTokens
            ?? configuredContextWindowTokens(),
        configuredLimitTokens: contextConfig?.epochLimitTokens,
        thresholdPercent: contextConfig?.compactThresholdPercent,
    }));
    const metricsAwareGoalStore: GoalStore = {
        async save(goal) {
            await store.save(goal);
        },
        async restore(goalId) {
            const goal = await store.restore(goalId);
            if (goal !== undefined) {
                try {
                    await sessionMetricsService.initializeExistingGoal(goalId);
                } catch {
                    // 缺少覆盖标记时保守报告
                }
            }
            return goal;
        },
    };
    const primaryTrajectoryStore = new JsonFileTrajectoryStore(goalsDirectory);
    const sandboxGrantStore = new JsonFileSandboxGrantStore(workspaceHomePaths.workspaceDirectory);
    const permissionProfileStore = options.permissionProfileStore
        ?? new JsonFileProjectPermissionProfileStore(workspaceHomePaths.workspaceDirectory);
    const trajectoryStore = primaryTrajectoryStore;
    const retrievalIndexStore = new JsonFileContextRetrievalIndexStore(goalsDirectory);
    const contextLookupService = new IndexedContextLookupService({
        trajectoryStore,
        indexStore: retrievalIndexStore,
    });
    const traceSink = new JsonFileDiagnosticTraceSink(goalsDirectory);
    const modelInputStore = new JsonFileModelInputStore(goalsDirectory);
    const specDraftChecker = env[DESKTOP_PROJECT_RUNTIME_ENV] === "1"
        ? desktopSpecDraftChecker
        : createSpecDraftChecker();
    const runSpecStore = new JsonFileRunSpecStore(goalsDirectory);
    const trajectoryContextAssembler = new TrajectoryModelContextAssembler({
        trajectoryStore,
        policy: modelContextPolicy,
    });
    const notifyingStore = new NotifyingGoalStore(metricsAwareGoalStore);
    const unsubscribeMetricUpdates = notifyingStore.onSave((goal) => {
        sessionMetricsService.notifyGoalSaved(goal.id);
    });
    resources.register({ close: () => unsubscribeMetricUpdates() });
    const checkpointStore = new CheckpointGateGoalStore(notifyingStore);
    const lifecycle = new RuntimeLifecycle({
        checkpointStore,
        resources,
        abortController,
        ...(options.gracePeriodMs === undefined ? {} : { gracePeriodMs: options.gracePeriodMs }),
    });
    const protocolValidator = createDefaultPromptBundleProtocolValidator();
    const workingMemoryLimits: WorkingMemoryLimits = DEFAULT_WORKING_MEMORY_LIMITS;
    const checkpointCommitter = new TrajectoryCheckpointCommitter({
        store: checkpointStore,
        trajectoryStore,
        traceSink,
    });
    const executionStream = new InMemoryExecutionStreamPublisher();
    resources.register({ close: () => executionStream.dispose() });
    const toolPolicy = options.toolPolicy ?? createDefaultToolPolicy();
    const inputEstimator: GoalModelSelection["inputEstimator"] = modelCapabilities?.tokenEstimator.encoding !== undefined
        ? { kind: "token-encoding", encoding: modelCapabilities.tokenEstimator.encoding }
        : { kind: "character-v1" };
    const bootProviderFamily = llmConfig?.provider
        ?? (adapter as { readonly provider?: string } | undefined)?.provider
        ?? "openai";
    const defaultExecutionMetadata = bootProviderFamily === "opencode-go" && llmConfig !== undefined
        ? resolveOpenCodeGoExecutionMetadata(llmConfig.model)
        : undefined;
    /** 已发布的绑定选型；注入绑定尚未建立时省略。 */
    const boundModelSelection = options.modelBinding?.isBound() === true
        ? options.modelBinding.current().selection
        : undefined;
    /** 由启动连接推导的默认选型；本实例没有启动连接时省略。 */
    const bootSelectionFromConnection = (): GoalModelSelection | undefined => {
        if (options.adapter === undefined && options.adapterFactory === undefined && llmConfig === undefined) {
            return undefined;
        }
        return {
            provider: bootProviderFamily,
            modelId: llmConfig?.model
                ?? (adapter as { readonly modelId?: string } | undefined)?.modelId
                ?? "default-model",
            ...(defaultExecutionMetadata === undefined ? {} : { protocol: defaultExecutionMetadata.protocol }),
            ...(defaultExecutionMetadata === undefined ? {} : { reasoning: defaultExecutionMetadata.reasoning }),
            ...(defaultExecutionMetadata === undefined ? {} : { vision: defaultExecutionMetadata.vision }),
            ...(defaultExecutionMetadata === undefined
                ? {}
                : { supportsRequiredToolChoice: defaultExecutionMetadata.supportsRequiredToolChoice }),
            ...(defaultExecutionMetadata !== undefined ? {
                contextWindowTokens: defaultExecutionMetadata.contextWindowTokens,
                maxOutputTokens: defaultExecutionMetadata.maxOutputTokens,
            } : llmConfig !== undefined && "contextWindowTokens" in llmConfig ? {
                contextWindowTokens: llmConfig.contextWindowTokens,
                maxOutputTokens: llmConfig.maxOutputTokens,
            } : envCapacity ?? {
                contextWindowTokens: DEFAULT_GOAL_MODEL_SELECTION.contextWindowTokens!,
            }),
            inputEstimator,
        };
    };
    /**
     * 启动时冻结的默认选型。
     *
     * @remarks
     * 只有本实例确实持有可用连接（注入绑定、注入适配器、适配器工厂或已解析连接）时才存在；
     * 允许缺省选型的宿主没有启动连接，工作模型由各自 Goal 的请求决定。
     */
    const bootModelSelection: GoalModelSelection | undefined = boundModelSelection ?? bootSelectionFromConnection();
    const initialStageAdapters = bootModelSelection === undefined ? undefined : Object.freeze({
        thinkAdapter: options.thinkAdapter
            ?? (options.adapterFactory !== undefined
                ? options.adapterFactory(bootModelSelection, "think")
                : configuredStageAdapters?.thinkAdapter ?? adapter!),
        decideAdapter: adapter!,
    });
    /**
     * 按选择坐标解析连接配置；凭据、端点与声明容量的唯一获取路径。
     *
     * @remarks
     * 设置文件权威时只认 `(family, name)`；`name` 缺失、连接不存在或模型未声明的选择直接失败，
     * 不回退其它连接或启动配置。环境变量权威时只存在启动连接，模型可换为该连接内的其它 ID。
     */
    const resolveConnectionSelection = (selection: ProviderConnectionSelection): LLMConfig => {
        const document = settingsDocument;
        if (document !== undefined) {
            if (selection.name === undefined) {
                throw new ModelBindingUnavailableError(
                    selection,
                    `the Goal names no provider connection; declare and choose one under providers.${selection.family}`,
                );
            }
            return resolveSelectionConfig(document, {
                family: selection.family,
                name: selection.name,
                model: selection.modelId,
            });
        }
        if (selection.name !== undefined) {
            throw new ModelBindingUnavailableError(
                selection,
                `this instance runs on environment configuration, so connection "${selection.family}/${selection.name}" cannot be resolved`,
            );
        }
        const config = llmConfig;
        if (config === undefined) {
            throw new ModelBindingUnavailableError(
                selection,
                `no provider connection is configured for provider family "${selection.family}"`,
            );
        }
        if (config.provider !== selection.family) {
            throw new ModelBindingUnavailableError(
                selection,
                `this instance serves provider family "${config.provider}", not "${selection.family}"`,
            );
        }
        return config.model === selection.modelId ? config : { ...config, model: selection.modelId };
    };
    const undeclaredPresetConnection = (selection: ProviderConnectionSelection): LLMConfig | undefined => {
        const connection = settingsDocument?.connections.find(candidate =>
            candidate.family === selection.family && candidate.name === selection.name);
        if (connection === undefined || connection.chatGPTPlan === true
            || !usesPresetModelDiscovery(connection.family, connection.baseURL, connection.protocol)
            || connection.models.some(model => model.id === selection.modelId)) return undefined;
        return {
            provider: connection.name,
            model: selection.modelId,
            apiKey: connection.apiKey,
            ...(connection.protocol === undefined ? {} : { protocol: connection.protocol }),
            ...(connection.baseURL === undefined ? {} : { baseURL: connection.baseURL }),
        };
    };
    const resolveModelCatalogConnection = (selection: ProviderConnectionSelection): LLMConfig =>
        undeclaredPresetConnection(selection) ?? resolveConnectionSelection(selection);
    /**
     * 按记录的执行协议重建启动连接。
     *
     * @remarks
     * 环境变量启动连接只声明模型 ID；选择记录的协议与容量决定本次调用使用的执行事实。
     */
    const recordedProtocolConfig = (selection: GoalModelSelection, base: LLMConfig): LLMConfig => {
        // 分发按选择记录的线格式协议；本期登记模型属于 OpenCode Go，其它供应商声明不支持记录。
        if (base.provider !== "opencode-go") {
            throw new LLMConfigurationError([], `Recorded protocol requires OpenCode Go for model "${selection.modelId}"`);
        }
        if ((selection.protocol !== "chat-completions" && selection.protocol !== "responses")
            || selection.contextWindowTokens === undefined
            || selection.maxOutputTokens === undefined) {
            throw new LLMConfigurationError([], `Recorded protocol is unavailable for model "${selection.modelId}"`);
        }
        const metadata = resolveOpenCodeGoExecutionMetadata(selection.modelId);
        return {
            provider: "opencode-go",
            model: selection.modelId,
            apiKey: base.apiKey,
            protocol: selection.protocol,
            contextWindowTokens: selection.contextWindowTokens,
            maxOutputTokens: selection.maxOutputTokens,
            reasoning: selection.reasoning ?? metadata?.reasoning ?? false,
            reasoningEfforts: selection.reasoningEfforts,
            ...(selection.vision === undefined && metadata === undefined
                ? {}
                : { vision: selection.vision ?? metadata?.vision ?? false }),
            ...(selection.supportsRequiredToolChoice === undefined && metadata === undefined
                ? {}
                : {
                    supportsRequiredToolChoice: selection.supportsRequiredToolChoice
                        ?? metadata?.supportsRequiredToolChoice,
                }),
        };
    };
    /**
     * 选择对应的执行连接配置。
     *
     * @remarks
     * OpenCode Go 的协议由已选模型声明；其他设置连接必须与登记协议一致。
     *
     * @throws ModelBindingUnavailableError 选择无法解析为当前可服务的连接。
     * @throws LLMConfigurationError 记录协议与该家族的 wire 协议不一致。
     */
    const connectionConfigFor = (selection: GoalModelSelection): LLMConfig => {
        const coordinate: ProviderConnectionSelection = {
            family: selection.provider,
            ...(selection.name === undefined ? {} : { name: selection.name }),
            modelId: selection.modelId,
        };
        if (selection.protocol !== undefined && settingsDocument !== undefined && selection.provider !== "opencode-go") {
            const declaredProtocol = settingsDocument.connections.find(connection =>
                connection.family === selection.provider && connection.name === selection.name)?.protocol
                ?? providerRegistry.require(selection.provider).protocol;
            if (selection.protocol !== declaredProtocol) {
                throw new LLMConfigurationError(
                    [],
                    `Recorded protocol "${selection.protocol}" is unavailable for provider family "${selection.provider}"`,
                );
            }
        }
        // 目录验证后的具名预设选型把非敏感执行事实写入快照，Worker 恢复只读当前连接凭据。
        const online = selection.protocol === undefined ? undefined : undeclaredPresetConnection(coordinate);
        const config = online ?? resolveConnectionSelection(coordinate);
        if (online !== undefined || (selection.provider === "opencode-go" && selection.protocol !== undefined && settingsDocument !== undefined)) return {
            ...config,
            ...(selection.provider === "opencode-go" ? {
                protocol: selection.protocol,
                reasoningEfforts: selection.reasoningEfforts,
            } : {}),
            contextWindowTokens: selection.contextWindowTokens,
            maxOutputTokens: selection.maxOutputTokens,
            reasoning: selection.reasoning,
            vision: selection.vision,
            supportsRequiredToolChoice: selection.supportsRequiredToolChoice,
        };
        return selection.protocol === undefined || settingsDocument !== undefined
            ? config
            : recordedProtocolConfig(selection, config);
    };
    /**
     * 核验注入适配器能服务的选择。
     *
     * @remarks
     * 调用方注入适配器时，它就是本实例唯一的连接；家族不一致或选择记录了本实例无法分发的
     * 执行协议时直接失败，不回退其它连接。
     */
    const assertInjectedAdapterServes = (selection: GoalModelSelection): void => {
        const servedFamily = (adapter as { readonly provider?: string }).provider;
        if (servedFamily !== undefined && selection.provider !== servedFamily) {
            throw new ModelBindingUnavailableError(
                {
                    family: selection.provider,
                    ...(selection.name === undefined ? {} : { name: selection.name }),
                    modelId: selection.modelId,
                },
                `this instance serves provider family "${servedFamily}"`,
            );
        }
        if (selection.protocol !== undefined) {
            throw new LLMConfigurationError([], `Provider configuration is unavailable for dynamic model "${selection.modelId}"`);
        }
    };
    const createStageAdaptersForSelection = (
        selection: GoalModelSelection,
    ): Readonly<LlmStageAdapters> => {
        if (options.adapterFactory !== undefined) {
            return Object.freeze({
                thinkAdapter: options.adapterFactory(selection, "think"),
                decideAdapter: options.adapterFactory(selection, "decide"),
            });
        }
        if (settingsDocument !== undefined || llmConfig !== undefined) {
            return createLlmStageAdapters(connectionConfigFor(selection), { registry: runtimeRegistry });
        }
        if (adapter === undefined) {
            throw new ModelBindingUnavailableError(
                {
                    family: selection.provider,
                    ...(selection.name === undefined ? {} : { name: selection.name }),
                    modelId: selection.modelId,
                },
                "this instance holds no provider connection",
            );
        }
        assertInjectedAdapterServes(selection);
        return Object.freeze({ thinkAdapter: adapter, decideAdapter: adapter });
    };
    const modelBinding = options.modelBinding ?? new MutableModelBinding(
        bootModelSelection === undefined || initialStageAdapters === undefined
            ? undefined
            : createModelExecutionBinding({
                generation: 1,
                selection: bootModelSelection,
                ...initialStageAdapters,
                trajectoryStore,
                modelContextBudget: options.modelContextBudget,
                customEstimator: modelInputEstimator,
            }),
    );
    /**
     * 判断两个选择是否描述同一个模型绑定。
     *
     * @remarks
     * `inputEstimator` 按种类与编码比较。相同选择不得发布新绑定：重建适配器会
     * 递增 generation 并重算 Prompt 能力位，而调用方观察到的是同一模型。
     */
    const sameModelSelection = (left: GoalModelSelection, right: GoalModelSelection): boolean => {
        const sameEstimator = left.inputEstimator.kind === "character-v1"
            ? right.inputEstimator.kind === "character-v1"
            : right.inputEstimator.kind === "token-encoding"
                && right.inputEstimator.encoding === left.inputEstimator.encoding;
        return left.provider === right.provider
            && left.name === right.name
            && left.modelId === right.modelId
            && left.protocol === right.protocol
            && left.contextWindowTokens === right.contextWindowTokens
            && left.maxOutputTokens === right.maxOutputTokens
            && left.reasoning === right.reasoning
            && left.reasoningEfforts?.join("|") === right.reasoningEfforts?.join("|")
            && left.vision === right.vision
            && left.supportsRequiredToolChoice === right.supportsRequiredToolChoice
            && sameEstimator;
    };
    /**
     * 会话执行前的模型绑定对齐。
     *
     * @remarks
     * 先解析连接再判断是否同一绑定：设置文件改动后不可解析的选择必须阻断本次推进，
     * 不能因为“看起来是同一选择”而沿用旧绑定。缺失或本进程不可服务的模型选择会明确失败，
     * 而不是回退另一个 Goal、另一个连接或进程默认配置；失败时 Run 保留真实可恢复状态。
     */
    const alignModelBinding = (selection: GoalModelSelection | undefined): void => {
        // 尚未选定工作模型的 Goal 不建立绑定；启动执行前已由会话端口拒绝。
        if (selection === undefined) return;
        const ownsConnection = options.adapterFactory === undefined
            && (settingsDocument !== undefined || llmConfig !== undefined);
        if (ownsConnection) connectionConfigFor(selection);
        else if (options.adapterFactory === undefined && adapter !== undefined) {
            assertInjectedAdapterServes(selection);
        }
        if (modelBinding.isBound() && sameModelSelection(modelBinding.current().selection, selection)) return;
        const candidate = modelBinding.createCandidate({
            selection,
            ...createStageAdaptersForSelection(selection),
            trajectoryStore,
            modelContextBudget: options.modelContextBudget,
            customEstimator: modelInputEstimator,
        });
        modelBinding.publish(candidate);
    };
    const createSummaryAdapterForSelection = (selection: GoalModelSelection): LLMAdapter =>
        createStageAdaptersForSelection(selection).thinkAdapter;
    const goalIdGenerator = options.goalIdGenerator ?? randomUUID;
    const runIdGenerator = options.runIdGenerator ?? randomUUID;
    const contextCompaction: NonNullable<RunnerDependencies["contextCompaction"]> = {
        readOccupancy: async (goal) => {
            const occupancy = await sessionMetricsService.readSettledContextOccupancy(goal.id);
            if (occupancy === null) return null;
            return {
                occupiedTokens: occupancy.occupiedTokens,
                capacityTokens: occupancy.capacityTokens,
                thresholdPercent: occupancy.thresholdPercent,
            };
        },
        compact: async (input, control) => {
            const prompt = await renderContextCompactionPrompt(input);
            const binding = modelBinding.current();
            const selection = input.modelSelection ?? binding.selection;
            const request: LLMRequest = {
                messages: [
                    { role: "system", content: prompt },
                    { role: "user", content: "Produce the compacted summary now following the instructions above." },
                ],
                ...(selection.maxOutputTokens === undefined
                    ? {} : { maxOutputTokens: selection.maxOutputTokens }),
                ...(selection.reasoningEffort === undefined
                    ? {} : { reasoningEffort: selection.reasoningEffort }),
            };
            const policy = binding.modelContextPolicy;
            const overflow = binding.modelCapabilities === undefined
                ? policy.estimator.estimate(JSON.stringify(request)) > policy.modelInputBudget - policy.responseReserve
                : new TokenBudgetPlanner(binding.modelCapabilities).measure(request).hardOverflow;
            if (overflow) throw new ModelContextHardOverflowError();
            const response = await binding.decideAdapter.generate(request, control);
            const text = readAssistantText(response).trim();
            return text.length === 0 ? undefined : text;
        },
    };
    const metricsRecorder = wrapModelCallMetricsRecorder(sessionMetricsService, options.onModelCallMetric);
    const executionComponents = createExecutionComponents({
        unattended: scope === "headless",
        coreToolIds: scope === "file-search" ? [] : [
            "list_directory", "find_files", "search_code", "read_file", "write_file", "edit_file", "apply_patch", "bash",
        ],
        store: checkpointStore,
        executor: await createAgentExecutor({
            bindingProvider: modelBinding,
            readSkills: skillAccess.read,
            renderer,
            contextCompactor,
            traceSink,
            modelInputStore,
            metricsRecorder,
            ...(options.onModelContextObservation === undefined
                ? {}
                : { contextObserver: options.onModelContextObservation }),
            trajectoryContextAssembler,
            ...(modelCapabilities === undefined ? {} : { modelCapabilities }),
            assertEpochCapacity: (goal) => {
                resolveGoalEpochCapacity(goal);
            },
        }),
        agentDefinition,
        ...(supervisorDefinition === undefined ? {} : { supervisorDefinition }),
        toolRegistry,
        toolPolicy,
        sandboxGrantStore,
        permissionProfileStore,
        ...(scope === "workspace" ? { verifyArchitectureApproval: createArchitectureApprovalVerifier(
            dataDirectory, checkpointStore, trajectoryStore, resolveFileRoot,
        ) } : {}),
        workspaceId: workspaceHomePaths.workspaceId,
        workspaceRoot,
        backgroundWorkspaceActivity: () => processManager.getTotalRunningCount() > 0,
        sandboxPlanResolver: ({ workspaceRoot, action, effectiveScope }) => effectiveScope === undefined
            ? undefined
            : { actionId: action.actionId, workspaceRoot, scope: effectiveScope },
        contextCompaction,
        trajectoryStore,
        traceSink,
        workingMemoryLimits,
        protocolValidator,
        checkpointCommitter,
        contextLookupPort: contextLookupService,
        executionStream,
        runIdGenerator,
        specDraftChecker,
        runSpecStore,
    });
    const sessionDependencies: SessionManagerDependencies = {
        store: checkpointStore,
        committer: checkpointCommitter,
        coordinator: executionComponents.commands,
        compactContext: executionComponents.compactContext,
        agentDefinition,
        runIdGenerator,
        protocolValidator,
        trajectoryStore,
        traceSink,
        alignModelBinding: (selection) => {
            if (selection === undefined) return;
            alignModelBinding(selection);
        },
        ...(bootModelSelection === undefined ? {} : { defaultModelSelection: bootModelSelection }),
        executionStream,
        specDraftChecker,
        onBackgroundFailure: (goalId, error) => {
            // 后台执行异常已经写入真实恢复状态；这里只保留诊断事实。
            void traceSink.append(allocateDiagnosticTraceRecord({
                goalId,
                runId: "session-execution",
                kind: "session_execution_failed",
                payload: { reason: error instanceof Error ? error.message : String(error) },
            })).catch(() => undefined);
        },
        trackBackgroundTask: (label, task) => {
            const release = lifecycle.beginOperation(label);
            void task.finally(() => release());
        },
    };
    const sessions = new SessionManager(sessionDependencies);
    resources.register({
        close: () => sessions.close({ timeoutMs: 5000 }),
    });
    const rawCommands = executionComponents.commands;
    /** 将已受理的写操作纳入同一生命周期边界；读取保持可用，不受关闭阻塞。 */
    const runTrackedOperation = async <T>(label: string, operation: () => Promise<T>): Promise<T> => {
        const release = lifecycle.beginOperation(label);
        try {
            return await operation();
        } finally {
            release();
        }
    };
    /**
     * 把启动请求的选型对齐为当前模型绑定，并补上实例默认选择。
     *
     * @remarks
     * 无显式选择且没有启动连接时保持原样，由 Goal 快照决定工作模型；
     * 选择无法由当前连接服务时在保存 Goal 或调用模型前拒绝。
     */
    const resolveLaunchRequest = (
        request: Parameters<typeof launch>[0],
    ): Parameters<typeof launch>[0] => {
        if (request.modelSelection !== undefined) return request;
        const fallback = bootModelSelection;
        return fallback === undefined ? request : { ...request, modelSelection: fallback };
    };
    const launchWithAlignedBinding = (
        request: Parameters<typeof launch>[0],
        control?: Parameters<typeof launch>[2],
    ): ReturnType<typeof launch> => {
        const resolved = resolveLaunchRequest(request);
        if (resolved.modelSelection !== undefined) alignModelBinding(resolved.modelSelection);
        return rawCommands.launch(resolved, control);
    };
    const commands: ExecutionCommands = {
        launch: (request, control) =>
            runTrackedOperation("launch", () => launchWithAlignedBinding(request, control)),
        advance: (ref, control) =>
            runTrackedOperation("advance", () => rawCommands.advance(ref, control)),
        resume: (request, control) =>
            runTrackedOperation("resume", () => rawCommands.resume(request, control)),
        resumeForSession: (request, sessionInput, control) =>
            runTrackedOperation(
                "resume_for_session",
                () => rawCommands.resumeForSession(request, sessionInput, control),
            ),
        retryModelStage: (ref, input, control) =>
            runTrackedOperation("retry_model_stage", () => rawCommands.retryModelStage(ref, input, control)),
        scheduleAuthorizedAction: (ref, authorizedActionId, control) =>
            runTrackedOperation(
                "schedule_authorized_action",
                () => rawCommands.scheduleAuthorizedAction(ref, authorizedActionId, control),
            ),
        continue: (ref, content, control, continuation, queueBinding) =>
            runTrackedOperation("continue", () => rawCommands.continue(ref, content, control, continuation, queueBinding)),
        commitContinuation: (ref, content, inputId, control, reasoningEffort, purpose, queue, skillSelection, textAttachments) =>
            runTrackedOperation("commit_continuation", () => rawCommands.commitContinuation(ref, content, inputId, control, reasoningEffort, purpose, queue, skillSelection, textAttachments)),
        dismissArchitectureProposal: ref =>
            runTrackedOperation("dismiss_architecture_proposal", () => rawCommands.dismissArchitectureProposal(ref)),
        steer: (ref, messageId, content, ledger) =>
            runTrackedOperation("steer", () => rawCommands.steer(ref, messageId, content, ledger)),
        interrupt: (ref, requestId, ledger) =>
            runTrackedOperation("interrupt", () => rawCommands.interrupt(ref, requestId, ledger)),
        promoteSupervisor: (ref, input, control) =>
            runTrackedOperation("promote_supervisor", () => rawCommands.promoteSupervisor(ref, input, control)),
        releaseSupervisor: (ref, control) =>
            runTrackedOperation("release_supervisor", () => rawCommands.releaseSupervisor(ref, control)),
        getPermissionProfile: () => rawCommands.getPermissionProfile(),
        setPermissionProfile: (profile, expectedRevision) =>
            runTrackedOperation("set_permission_profile", () => rawCommands.setPermissionProfile(profile, expectedRevision)),
        listGrants: (ref) => rawCommands.listGrants(ref),
        revokeGrant: (request) =>
            runTrackedOperation("revoke_grant", () => rawCommands.revokeGrant(request)),
        reviewActionApproval: (request, control) =>
            runTrackedOperation("review_action_approval", () => rawCommands.reviewActionApproval(request, control)),
        settleExitedBlockedRun: (ref, reason) =>
            runTrackedOperation("settle_exited_blocked_run", () => rawCommands.settleExitedBlockedRun(ref, reason)),
        settleExitedInterruptedRun: (ref, requestId) =>
            runTrackedOperation("settle_exited_interrupted_run", () => rawCommands.settleExitedInterruptedRun(ref, requestId)),
    };
    const launcher = {
        async launch(request: Parameters<typeof launch>[0], control?: Parameters<typeof launch>[2]) {
            return runTrackedOperation("launch", async () => {
                try {
                    await sessionMetricsService.initializeNewGoal(request.goalId);
                } catch {
                    // 覆盖标记旁路失败忽略
                }
                // 未指定选择时冻结本实例真正服务的默认选择，避免记录无法在本实例执行的占位值。
                return launchWithAlignedBinding(request, control);
            });
        },
    };
    const browserLauncher = {
        async launch(request: Parameters<typeof launch>[0], control?: Parameters<typeof launch>[2]) {
            if (request.modelSelection === undefined) throw new Error("Browser launch requires model selection");
            const previous = modelBinding.isBound() ? modelBinding.current().selection : undefined;
            alignModelBinding(request.modelSelection);
            try {
                return await launcher.launch(request, control);
            } finally {
                const saved = await primaryGoalStore.restore(request.goalId);
                if (saved === undefined && previous !== undefined) alignModelBinding(previous);
            }
        },
    };
    const readTrajectory = (
        query: TrajectoryReadQuery,
    ): Promise<Readonly<TrajectoryReadResult>> =>
        readTrajectoryAtSnapshot(checkpointStore, trajectoryStore, query);
    const readWorkspaceTrajectory = (
        query: TrajectoryReadQuery,
    ): Promise<Readonly<TrajectoryReadResult>> =>
        readTrajectoryAtSnapshot(primaryGoalStore, primaryTrajectoryStore, query);

    const rawModelSelectionCoordinator = options.goalModelSelectionCoordinator
        ?? new DefaultGoalModelSelectionCoordinator({ store: checkpointStore });
    const goalModelSelectionCoordinator: GoalModelSelectionCoordinator = {
        updateModelSelection: (request, control) =>
            runTrackedOperation("model_selection", () => rawModelSelectionCoordinator.updateModelSelection(request, control)),
    };

    return {
        workspaceRoot,
        workspaceId: workspaceHomePaths.workspaceId,
        workspaceHomeDirectory: workspaceHomePaths.workspaceDirectory,
        skillHomeDirectory: homePaths.homeDirectory,
        dataDirectory,
        goalsDirectory,
        ...(llmConfig === undefined ? {} : { llmConfig }),
        permissionProfileStore,
        hasProviderFamily,
        providerFamilyIds: () => providerRegistry.ids(),
        acceptsEndpointOverride,
        settingsDiagnostics: () => settingsReloader?.settingsDiagnostics(),
        refreshSettings: () => settingsReloader?.refresh() ?? Promise.resolve(),
        providerDeclarations: () => declaredProviders,
        conversationCharBudget,
        contextCompactor,
        modelInputEstimator,
        ...(modelCapabilities === undefined ? {} : { modelCapabilities }),
        modelContextPolicy: modelBinding.isBound() ? modelBinding.current().modelContextPolicy : modelContextPolicy,
        trajectoryContextAssembler: modelBinding.isBound() ? modelBinding.current().trajectoryContextAssembler : trajectoryContextAssembler,
        adapter,
        agentDefinition,
        ...(readFileTool === undefined ? {} : { readFileTool }),
        toolRegistry,
        toolPolicy,
        store,
        workspaceGoalStore: primaryGoalStore,
        manageGoal: {
            setArchived: (goalId, archived) =>
                runTrackedOperation("archive_goal", async () => {
                    const goal = await primaryGoalStore.restore(goalId);
                    if (goal === undefined) return "goal_not_found";
                    const status = goal.state.run.status;
                    if (status !== "completed" && status !== "failed" && status !== "cancelled") return "goal_not_terminal";
                    if (hasUnsettledSessionWork(goal)) return "goal_has_pending_inputs";
                    await primaryGoalStore.setArchived(goalId, archived);
                    return "ok";
                }),
            delete: (goalId, unclaimedFirstRunId) =>
                runTrackedOperation("delete_goal", async () => {
                    const goal = await primaryGoalStore.restore(goalId);
                    if (goal === undefined) return "goal_not_found";
                    const status = goal.state.run.status;
                    if (status !== "completed" && status !== "failed" && status !== "cancelled"
                        && !(status === "created" && unclaimedFirstRunId === goal.state.run.id)) return "goal_not_terminal";
                    if (hasUnsettledSessionWork(goal)) return "goal_has_pending_inputs";
                    await sandboxGrantStore.deleteGoalGrants(workspaceHomePaths.workspaceId, goalId);
                    await processSessionStore.deleteGoalSessions(goalId);
                    await primaryGoalStore.deleteTerminal(goalId, unclaimedFirstRunId);
                    return "ok";
                }),
        },
        notifyingStore,
        trajectoryStore,
        workspaceTrajectoryStore: primaryTrajectoryStore,
        contextLookupService,
        retrievalIndexStore,
        traceSink,
        metricsStore,
        sessionMetricsService,
        protocolValidator,
        workingMemoryLimits,
        checkpointCommitter,
        executionStream,
        readTrajectory,
        readWorkspaceTrajectory,
        readWorkspaceModelInputs: (goalId, runId) => new JsonFileModelInputStore(goalsDirectory).read(goalId, runId),
        readWorkspaceRunSpec: (goalId, runId, digest) => runSpecStore.read({ goalId, runId, digest }),
        checkSpecWritingAvailable: () => specDraftChecker.assertAvailable(),
        checkpointStore,
        sessions,
        interactions: {
            attach: async (goalId, handlers, options) => {
                const opened = await runTrackedOperation("interaction-attach", () => sessions.open(goalId));
                if (!opened.ok) {
                    return { ok: false, code: "SESSION_DETACHED", message: opened.error.message };
                }
                return opened.session.attachInteractionHandlers(handlers, options);
            },
            read: (goalId) => sessions.readSessionInteraction(goalId),
        },
        resources,
        abortController,
        lifecycle,
        commands,
        runTrackedOperation,
        get modelCatalog() {
            return modelCatalog;
        },
        modelBinding,
        createSummaryAdapterForSelection,
        createRoleAdapterForSelection: selection => createStageAdaptersForSelection(selection).decideAdapter,
        alignModelBinding,
        goalModelSelectionCoordinator,
        resolveConnectionSelection,
        resolveModelCatalogConnection,
        get defaultModelSelection() {
            return bootModelSelection;
        },
        launcher,
        browserLauncher,
        goalIdGenerator,
        runIdGenerator,
    };
}
