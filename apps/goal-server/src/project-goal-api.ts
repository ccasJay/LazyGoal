import { projectSuperGoalStatus } from "./runtime/index";
import {
    BrowserGoalCommandService,
    projectBrowserModelCatalog,
    readBrowserGoalActivity,
    readBrowserGoalSession,
    toBrowserInteractionDetail,
    toBrowserPermissionExemptions,
    type BrowserGoalApiPort,
    type BrowserModelSource,
} from "../../../packages/browser/src/index";
import { usesPresetModelDiscovery } from "../../../packages/llm-adapters/src/index";
import type { LlmModelDescriptor } from "../../../packages/llm-core/src/index";
import {
    isRunEnded,
    type GoalModelSelection,
} from "../../../packages/runtime/src/index";
import type { TriggerStore } from "../../../packages/storage/src/trigger-store";
import type { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import type {
    BrowserModelCatalogReadResult,
    BrowserModelSourceRef,
} from "../../../packages/web-contracts/src/index";
import { createTriggerBrowserSessionPort, projectReasoningEfforts } from "./browser-session-port";
import { createProjectArtifactSummaryReader, listProjectGoals, projectGoalExecutionState } from "./project-execution";
import type { ProjectInstance } from "./project-instance";
import type { RuntimeComposition, WorkerScheduler } from "./runtime/index";

/**
 * 构造项目作用域 Goal API 端口所需的项目所有者与装配。
 *
 * @remarks
 * 所有字段都来自同一个已打开项目实例；端口不新建 Store、Scheduler 或 Worker 通道。
 *
 * @example
 * ```ts
 * const port = createProjectGoalApiPort({ project, runtime, triggers, goals, scheduler, externalId });
 * ```
 */
export interface ProjectGoalApiDependencies {
    /** 已打开的项目实例；创建、回复、收据与订阅都委派它。 */
    readonly project: ProjectInstance;
    /** 同一项目的 Runtime 装配。 */
    readonly runtime: RuntimeComposition;
    /** 同一项目的 Trigger 账本。 */
    readonly triggers: TriggerStore;
    /** 同一项目的正式 Goal Store。 */
    readonly goals: JsonFileGoalStore;
    /** 同一项目的 Worker 调度器。 */
    readonly scheduler: WorkerScheduler;
    /** 写入 Trigger 来源与授权账本的外部身份。 */
    readonly externalId: string;
}

/**
 * 构造与 Web 入口共用创建、回复、收据与事件来源的项目 Goal API 端口。
 *
 * @remarks
 * 端口把项目实例的现有操作投影为 `createBrowserGoalRoutes` 所需的窄接口。
 * 创建与换模都从项目设置声明的连接和模型目录解析选择，并将选择绑定至目标 Goal。
 * 默认选择在每次目录读取与创建受理时从 Runtime 读取，设置文件热加载后生效。
 * 读取类操作不推进执行。
 * Action 详情、审批预检、权限档位与豁免都委派同一项目的 Runtime 命令；终态 Goal
 * 的归档与删除先经管理服务确认终态与关闭状态，再交给 Runtime 写入。Supervisor
 * 提升与卸任复用同一项目的 Profile、Goal Store 与 Runtime 命令，项目之间互不共享绑定。
 *
 * @param dependencies - 同一项目实例及其 Runtime、Trigger、Store 与调度器。
 * @returns 可按 `workspaceId` 挂载到 `createBrowserGoalRoutes` 的端口。
 * @example
 * ```ts
 * const port = createProjectGoalApiPort({ project, runtime, triggers, goals, scheduler, externalId });
 * const routes = createBrowserGoalRoutes(port);
 * ```
 */
export function createProjectGoalApiPort(dependencies: ProjectGoalApiDependencies): BrowserGoalApiPort {
    const { project, runtime, triggers, goals, scheduler, externalId } = dependencies;
    const readRecentArtifacts = createProjectArtifactSummaryReader(runtime.workspaceTrajectoryStore);
    type ModelTarget = { readonly family: string; readonly name?: string };

    const declarationOf = (name: string) =>
        runtime.providerDeclarations().find(connection => connection.provider === name);

    /** 第一个可以列出候选模型的已声明连接；没有时省略。 */
    const firstDeclaredSource = (): ModelTarget | undefined => {
        const declaration = runtime.providerDeclarations().find(connection =>
            connection.models.length > 0 || usesPresetModelDiscovery(connection.family, connection.baseURL, connection.protocol));
        return declaration === undefined
            ? undefined
            : { family: declaration.family, name: declaration.provider };
    };

    /**
     * 目录读取使用的输入估算器描述。
     *
     * @remarks
     * 有 Goal 或实例选型时沿用其契约；两者都没有时按实例已配置的容量推导，
     * 未配置 Token 编码时使用字符估算。
     */
    const inputEstimatorOf = (
        selection: GoalModelSelection | undefined,
    ): GoalModelSelection["inputEstimator"] => {
        if (selection !== undefined) return selection.inputEstimator;
        const tokenEstimator = runtime.modelCapabilities?.tokenEstimator;
        return tokenEstimator?.encoding !== undefined
            ? { kind: "token-encoding", encoding: tokenEstimator.encoding }
            : { kind: "character-v1" };
    };

    const sourceOfSelection = (selection: GoalModelSelection): ModelTarget => ({
        family: selection.provider,
        ...(selection.name === undefined ? {} : { name: selection.name }),
    });

    /**
     * 解析候选模型来源。
     *
     * @remarks
     * 请求具名连接优先，其次 Goal 当前保存的连接，最后第一个已声明连接。具名请求无法
     * 解析时返回 `undefined`，不静默改用其它连接；没有连接与当前选型时同样省略。
     */
    const resolveSource = (
        name: string | undefined,
        current?: GoalModelSelection | undefined,
    ): ModelTarget | undefined => {
        if (name !== undefined) {
            const declaration = declarationOf(name);
            return declaration === undefined ? undefined : { family: declaration.family, name };
        }
        if (current !== undefined) return sourceOfSelection(current);
        return firstDeclaredSource();
    };

    const declaredModelId = (target: ModelTarget, preferredModelId: string | undefined): string | undefined => {
        if (target.name === undefined) return preferredModelId;
        const declaration = declarationOf(target.name);
        if (declaration === undefined) return undefined;
        if (usesPresetModelDiscovery(declaration.family, declaration.baseURL, declaration.protocol)) return preferredModelId;
        return declaration.models.some(model => model.id === preferredModelId)
            ? preferredModelId
            : declaration.models[0]?.id;
    };

    /**
     * 候选目录查询使用的首选模型标识。
     *
     * @remarks 目标连接与当前选型一致时沿用当前模型；否则使用该连接声明的首个模型。
     */
    const preferredModelIdFor = (
        target: ModelTarget,
        current: GoalModelSelection | undefined,
    ): string | undefined => {
        if (current !== undefined && current.provider === target.family && current.name === target.name) {
            return current.modelId;
        }
        if (target.name === undefined) return current?.modelId;
        return declarationOf(target.name)?.models[0]?.id ?? current?.modelId;
    };

    /**
     * 解析候选目录使用的连接配置与首选模型。
     *
     * @returns 连接配置与目录显示的当前模型；没有可命名的模型时省略，调用方按目录不可用处理。
     */
    const resolveCatalogTarget = (
        target: ModelTarget,
        preferredModelId: string | undefined,
    ): {
        readonly config: ReturnType<RuntimeComposition["resolveModelCatalogConnection"]>;
        readonly modelId: string;
    } | undefined => {
        const connection = target.name === undefined ? undefined : declarationOf(target.name);
        const presetModelQuery = connection !== undefined && usesPresetModelDiscovery(connection.family, connection.baseURL, connection.protocol)
            ? "" : undefined;
        const modelId = declaredModelId(target, preferredModelId) ?? preferredModelId ?? presetModelQuery;
        if (modelId === undefined) return undefined;
        return {
            modelId,
            config: runtime.resolveModelCatalogConnection({
                family: target.family,
                ...(target.name === undefined ? {} : { name: target.name }),
                modelId,
            }),
        };
    };

    const listConnectionModels = async (
        config: ReturnType<RuntimeComposition["resolveModelCatalogConnection"]>,
        signal: AbortSignal | undefined,
        inputEstimator: GoalModelSelection["inputEstimator"],
    ): Promise<readonly LlmModelDescriptor[]> => {
        const declaration = declarationOf(config.provider);
        const models = await runtime.modelCatalog.list(config, {
            ...(signal === undefined ? {} : { signal }),
            requireTokenCapacity: inputEstimator.kind === "token-encoding",
        });
        if (declaration === undefined) return models;
        const declaredIds = new Set(declaration.models.map(model => model.id));
        const preset = usesPresetModelDiscovery(declaration.family, declaration.baseURL, declaration.protocol);
        return models.filter(model => declaredIds.has(model.id) || (preset && model.availabilitySource === "live"));
    };

    const toBrowserModelSources = (
        models: readonly LlmModelDescriptor[],
        target: ModelTarget,
    ): readonly BrowserModelSource[] => models.map(model => {
        const reasoningEfforts = target.family === "opencode-go"
            ? (model.selectable ? model.reasoningEfforts : undefined)
            : projectReasoningEfforts(runtime, { ...target, modelId: model.id });
        return {
            id: model.id,
            displayName: model.displayName,
            provider: model.provider,
            availabilitySource: model.availabilitySource,
            metadataSource: model.metadataSource,
            ...(model.agentCapabilitiesConfirmed === true ? { agentCapabilitiesConfirmed: true } : {}),
            selectable: model.selectable,
            ...(model.contextWindowTokens === undefined ? {} : { contextWindowTokens: model.contextWindowTokens }),
            ...(model.maxOutputTokens === undefined ? {} : { maxOutputTokens: model.maxOutputTokens }),
            ...(model.reasoning === undefined ? {} : { reasoning: model.reasoning }),
            ...(reasoningEfforts === undefined ? {} : { reasoningEfforts }),
            ...(model.vision === undefined ? {} : { vision: model.vision }),
            ...(model.unavailableReason === undefined ? {} : { unavailableReason: model.unavailableReason }),
        };
    });

    const providerSourcesFor = (selection: GoalModelSelection | undefined): readonly BrowserModelSourceRef[] => {
        if (selection !== undefined && selection.name === undefined) {
            return [{ kind: selection.provider, label: selection.provider, active: true }];
        }
        return runtime.providerDeclarations()
            .filter(connection => connection.models.length > 0 || usesPresetModelDiscovery(connection.family, connection.baseURL, connection.protocol))
            .map(connection => ({
                kind: connection.family,
                name: connection.provider,
                label: connection.provider,
                active: connection.provider === selection?.name,
            }));
    };

    const selectionForModel = (
        target: ModelTarget,
        model: LlmModelDescriptor,
        inputEstimator: GoalModelSelection["inputEstimator"],
    ): GoalModelSelection => {
        const declaration = target.name === undefined ? undefined
            : runtime.providerDeclarations().find(connection => connection.provider === target.name);
        const dynamicPreset = declaration !== undefined
            && usesPresetModelDiscovery(declaration.family, declaration.baseURL, declaration.protocol)
            && !declaration.models.some(declared => declared.id === model.id)
            && model.availabilitySource === "live";
        const recordedProtocol = target.family === "opencode-go" ? model.protocol
            : declaration?.protocol ?? (dynamicPreset ? model.protocol : undefined);
        return {
            provider: target.family,
            ...(target.name === undefined ? {} : { name: target.name }),
            modelId: model.id,
            ...(recordedProtocol === undefined ? {} : { protocol: recordedProtocol }),
            ...(model.contextWindowTokens === undefined ? {} : { contextWindowTokens: model.contextWindowTokens }),
            ...(model.maxOutputTokens === undefined ? {} : { maxOutputTokens: model.maxOutputTokens }),
            ...(model.reasoning === undefined ? {} : { reasoning: model.reasoning }),
            ...(target.family === "opencode-go" && model.reasoningEfforts !== undefined ? { reasoningEfforts: model.reasoningEfforts } : {}),
            ...(model.vision === undefined ? {} : { vision: model.vision }),
            ...(model.supportsRequiredToolChoice === undefined
                ? {}
                : { supportsRequiredToolChoice: model.supportsRequiredToolChoice }),
            inputEstimator,
        };
    };

    /** 执行选型必须指定连接；环境变量启动的独立连接由进程显式绑定。 */
    const resolveModelSelection = async (
        modelId: string | undefined,
        current: GoalModelSelection | undefined,
        name?: string,
    ): Promise<GoalModelSelection | undefined> => {
        if (modelId === undefined || (name === undefined && (current === undefined || current.name !== undefined))) return undefined;
        const target = resolveSource(name, current);
        if (target === undefined) return undefined;
        const inputEstimator = inputEstimatorOf(current);
        const catalogTarget = resolveCatalogTarget(target, modelId);
        if (catalogTarget === undefined) return undefined;
        const models = await listConnectionModels(catalogTarget.config, undefined, inputEstimator);
        const model = models.find(entry => entry.provider === catalogTarget.config.provider
            && entry.id === modelId
            && entry.selectable);
        return model === undefined ? undefined : selectionForModel(target, model, inputEstimator);
    };

    const session = createTriggerBrowserSessionPort({
        externalId,
        assertSpecWritingAvailable: () => runtime.checkSpecWritingAvailable(),
        desktopMessageQueue: true,
        root: runtime,
        triggers,
        scheduler,
        goals,
        project,
        resolveModelSelection: async ({ modelId, name }) => {
            try {
                const selection = await resolveModelSelection(modelId, runtime.defaultModelSelection, name);
                return selection === undefined
                    ? { ok: false, error: "model_not_selectable" }
                    : { ok: true, selection };
            } catch {
                return { ok: false, error: "model_catalog_unavailable" };
            }
        },
    });

    const commandService = new BrowserGoalCommandService({
        store: goals,
        coordinator: {
            listPermissionExemptions: async (ref) =>
                toBrowserPermissionExemptions(await runtime.commands.listGrants(ref)),
            revokePermissionExemption: ({ ref, exemptionId }) =>
                runtime.commands.revokeGrant({ ref, grantId: exemptionId }),
            reviewActionApproval: (request, control) => runtime.commands.reviewActionApproval(request, control),
            promoteSupervisor: (ref, input, control) =>
                runtime.commands.promoteSupervisor(ref, input, control),
            releaseSupervisor: (ref, control) => runtime.commands.releaseSupervisor(ref, control),
            getPermissionProfile: () => runtime.commands.getPermissionProfile(),
            setPermissionProfile: (profile, expectedRevision) =>
                runtime.commands.setPermissionProfile(profile, expectedRevision),
        },
        findSupervisorGoalId: async () => {
            const history = await goals.listHistory();
            for (const entry of history.entries) {
                if (isRunEnded(entry.runStatus)) continue;
                const candidate = await goals.restore(entry.goalId).catch(() => undefined);
                if (candidate?.definition.supervisor !== undefined) return candidate.id;
            }
            return undefined;
        },
        activeGoalIds: () => scheduler.assignments()
            .flatMap((assignment) => assignment.goalId === undefined ? [] : [assignment.goalId]),
        allowWaitingModelSelection: true,
        allowQuestionWaitingModelSelection: true,
        selectWaitingModelSelection: (request) => scheduler.selectWaitingGoalModelSelection(
            request.ref.goalId,
            request.ref.runId,
            request.expectedRevision,
            request.selection,
        ),
        modelSelectionCoordinator: runtime.goalModelSelectionCoordinator,
        resolveModelSelection,
        control: { signal: runtime.abortController.signal },
    });

    /** Runtime 对终态 Goal 写入的稳定结果。 */
    type GoalManagementOutcome = "ok" | "goal_not_found" | "goal_not_terminal" | "goal_has_pending_inputs";

    /**
     * 在终态 Goal 上执行归档或删除，保留管理命令与 Runtime 两层的拒绝码。
     *
     * @param goalId - 要管理的 Goal 身份。
     * @param operation - Runtime 已受理的终态写入。
     * @returns 成功，或关闭、缺失、非终态与未结算输入的稳定拒绝码。
     */
    const manageTerminalGoal = async (
        goalId: string,
        operation: () => Promise<GoalManagementOutcome>,
    ): Promise<
        | { readonly ok: true }
        | { readonly ok: false; readonly error: Exclude<GoalManagementOutcome, "ok"> | "service_shutting_down" }
    > => {
        let outcome: GoalManagementOutcome = "ok";
        const guard = await commandService.manageTerminalGoal(goalId, async () => {
            const snapshot = await goals.restore(goalId);
            const parent = snapshot?.definition.parentGoalId === undefined ? snapshot
                : await goals.restore(snapshot.definition.parentGoalId);
            if (parent !== undefined && projectSuperGoalStatus(parent, triggers)?.status === "waiting") {
                outcome = "goal_not_terminal";
                return;
            }
            outcome = await operation();
        });
        if (guard !== "ok") return { ok: false, error: guard };
        return outcome === "ok" ? { ok: true } : { ok: false, error: outcome };
    };

    /**
     * 解析目录目标对应的模型选择。
     *
     * @returns 省略目标时仅返回进程显式绑定的连接。Goal 尚未确定工作模型时省略选型；
     * 目标存在但不匹配当前 Run 时返回稳定错误。
     */
    const selectionFor = async (
        target?: { readonly goalId: string; readonly runId: string },
    ): Promise<
        | { readonly ok: true; readonly selection: GoalModelSelection | undefined }
        | { readonly ok: false; readonly error: "goal_not_found" | "stale_run" }
    > => {
        if (target === undefined) return { ok: true, selection: runtime.defaultModelSelection };
        const goal = await goals.restore(target.goalId);
        if (goal === undefined) return { ok: false, error: "goal_not_found" };
        if (goal.state.run.id !== target.runId) return { ok: false, error: "stale_run" };
        return { ok: true, selection: goal.state.modelSelection };
    };

    return {
        list: () => listProjectGoals(goals, triggers, scheduler, readRecentArtifacts),
        dismissArchitectureProposal: (goalId, runId) => project.isClosing
            ? Promise.resolve({ ok: false, error: "service_shutting_down" })
            : runtime.commands.dismissArchitectureProposal({ goalId, runId }),
        setArchived: (goalId, archived) =>
            manageTerminalGoal(goalId, () => runtime.manageGoal.setArchived(goalId, archived)),
        deleteGoal: async (goalId) => {
            if (!triggers.startBlocked(goalId)) return manageTerminalGoal(goalId, () => runtime.manageGoal.delete(goalId));
            const outcome = await project.discardUnclaimedStart(goalId);
            return outcome === "ok" ? { ok: true } : { ok: false, error: outcome };
        },
        read: async (goalId) => {
            const goal = await readBrowserGoalSession(goalId, goals, runtime.readWorkspaceTrajectory);
            if (goal === undefined) return undefined;
            const snapshot = await goals.restore(goalId);
            const supergoal = snapshot === undefined ? undefined : projectSuperGoalStatus(snapshot, triggers);
            return {
                ...goal,
                ...(supergoal === undefined ? {} : { supergoal }),
                execution: {
                    state: projectGoalExecutionState(goalId, triggers, scheduler),
                    committedThroughSequence: goal.execution?.committedThroughSequence ?? 0,
                },
            };
        },
        readState: (goalId) => session.readControlSnapshot(goalId),
        readActivity: (goalId, query) =>
            readBrowserGoalActivity(goalId, query, goals, runtime.readWorkspaceTrajectory),
        readActionDetails: (goalId, runId, actionId) =>
            commandService.readActionDetails(goalId, runId, actionId),
        reviewActionApproval: (goalId, command) =>
            commandService.reviewActionApproval(goalId, command),
        listPermissionExemptions: (goalId, runId) =>
            commandService.listPermissionExemptions(goalId, runId),
        revokePermissionExemption: (goalId, command) =>
            commandService.revokePermissionExemption(goalId, command),
        promoteSupervisor: (goalId, command) => commandService.promoteSupervisor(goalId, command),
        releaseSupervisor: (goalId, command) => commandService.releaseSupervisor(goalId, command),
        getPermissionProfile: () => commandService.getPermissionProfile(),
        setPermissionProfile: (command) => commandService.setPermissionProfile(command),
        readInteractionDetails: async (goalId, runId, interactionId) => {
            let goal;
            try {
                goal = await project.readGoalState(goalId);
            } catch {
                return { ok: false, error: "interaction_details_unavailable" };
            }
            if (goal === undefined) return { ok: false, error: "goal_not_found" };
            if (goal.state.run.id !== runId) return { ok: false, error: "stale_run" };
            try {
                const result = await project.readInteractionDetail(goalId, { runId, interactionId });
                if (!result.ok) {
                    return {
                        ok: false,
                        error: result.code === "INTERACTION_NOT_WAITING"
                            ? "interaction_not_waiting"
                            : "interaction_mismatch",
                    };
                }
                return {
                    ok: true,
                    goalId,
                    runId,
                    interactionId,
                    detail: toBrowserInteractionDetail(result.detail),
                };
            } catch {
                return { ok: false, error: "interaction_details_unavailable" };
            }
        },
        session,
        models: async (target, signal, name): Promise<BrowserModelCatalogReadResult> => {
            try {
                await runtime.refreshSettings();
                const read = await selectionFor(target);
                if (!read.ok) return { ok: false, error: read.error };
                const modelTarget = resolveSource(name, read.selection);
                if (modelTarget === undefined) {
                    return { ok: false, error: "model_catalog_unavailable" };
                }
                const catalogTarget = resolveCatalogTarget(
                    modelTarget,
                    preferredModelIdFor(modelTarget, read.selection),
                );
                if (catalogTarget === undefined) {
                    return { ok: false, error: "model_catalog_unavailable" };
                }
                const models = await listConnectionModels(
                    catalogTarget.config,
                    signal,
                    inputEstimatorOf(read.selection),
                );
                return {
                    ok: true,
                    catalog: projectBrowserModelCatalog(
                        catalogTarget.config.provider,
                        catalogTarget.modelId,
                        toBrowserModelSources(models, modelTarget),
                        undefined,
                        {
                            ...(modelTarget.name === undefined ? {} : { name: modelTarget.name }),
                            sources: providerSourcesFor(read.selection),
                        },
                    ),
                };
            } catch {
                return { ok: false, error: "model_catalog_unavailable" };
            }
        },
        modelSources: async (target) => {
            try {
                await runtime.refreshSettings();
                const read = await selectionFor(target);
                if (!read.ok) return { ok: false, error: read.error };
                const endpoints = new Map(runtime.providerDeclarations().map(connection =>
                    [connection.provider, connection.baseURL]));
                const sources = providerSourcesFor(read.selection).map(source => {
                    const endpoint = source.name === undefined ? undefined : endpoints.get(source.name);
                    return endpoint === undefined ? source : { ...source, endpointHost: new URL(endpoint).hostname };
                });
                const current = read.selection;
                return {
                    ok: true,
                    data: {
                        ...(current === undefined ? {} : {
                            current: {
                                family: current.provider,
                                ...(current.name === undefined ? {} : { name: current.name }),
                                modelId: current.modelId,
                            },
                        }),
                        sources,
                    },
                };
            } catch {
                return { ok: false, error: "model_catalog_unavailable" };
            }
        },
        goalWorkspaceMount: (goalId) => project.goalWorkspaceMount(goalId),
        setModelPreference: async () => ({ ok: false, error: "model_preference_unavailable" }),
        selectModel: async (goalId, command) => {
            const result = await commandService.selectModel(goalId, command);
            // 尚未开始执行的 Goal 在选定模型后才派发首个 Run；其余状态没有待派发的记录。
            if (result.ok) await scheduler.pump();
            return result;
        },
    };
}
