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
import {
    resolveOpenAICompatibleReasoningEfforts,
    resolveOpenCodeGoExecutionMetadata,
    usesPresetModelDiscovery,
} from "../../../packages/llm-adapters/src/index";
import type { LlmModelDescriptor } from "../../../packages/llm-core/src/index";
import {
    isRunEnded,
    SUPERVISOR_PROFILE_ID,
    type GoalModelSelection,
} from "../../../packages/runtime/src/index";
import type { TriggerStore } from "../../../packages/storage/src/trigger-store";
import type { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import type {
    BrowserModelCatalogReadResult,
    BrowserModelSources,
    BrowserModelSourceRef,
} from "../../../packages/web-contracts/src/index";
import { createTriggerBrowserSessionPort } from "./browser-session-port";
import { listProjectGoals, projectGoalExecutionState } from "./project-execution";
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
    type ModelTarget = { readonly family: string; readonly name?: string };

    const bootSource = (): ModelTarget => ({
        family: runtime.defaultModelSelection.provider,
        ...(runtime.defaultModelSelection.name === undefined ? {} : { name: runtime.defaultModelSelection.name }),
    });

    const resolveSource = (name: string | undefined): ModelTarget | undefined => {
        if (name === undefined) return bootSource();
        if (runtime.defaultModelSelection.name === undefined) return undefined;
        const declaration = runtime.providerDeclarations().find(connection => connection.provider === name);
        return declaration === undefined ? undefined : { family: declaration.family, name };
    };

    const declaredModelId = (target: ModelTarget, preferredModelId: string): string | undefined => {
        if (target.name === undefined) return preferredModelId;
        const declaration = runtime.providerDeclarations().find(connection => connection.provider === target.name);
        if (declaration === undefined) return undefined;
        if (usesPresetModelDiscovery(declaration.family, declaration.baseURL)) return preferredModelId;
        return declaration.models.some(model => model.id === preferredModelId)
            ? preferredModelId
            : declaration.models[0]?.id;
    };

    const connectionConfig = (target: ModelTarget, preferredModelId: string) => {
        const modelId = declaredModelId(target, preferredModelId) ?? preferredModelId;
        return runtime.resolveModelCatalogConnection({
            family: target.family,
            ...(target.name === undefined ? {} : { name: target.name }),
            modelId,
        });
    };

    const listConnectionModels = async (
        config: ReturnType<RuntimeComposition["resolveModelCatalogConnection"]>,
        signal: AbortSignal | undefined,
        inputEstimator: GoalModelSelection["inputEstimator"],
    ): Promise<readonly LlmModelDescriptor[]> => {
        const declaration = runtime.defaultModelSelection.name === undefined ? undefined
            : runtime.providerDeclarations().find(connection => connection.provider === config.provider);
        const models = await runtime.modelCatalog.list(config, {
            ...(signal === undefined ? {} : { signal }),
            requireTokenCapacity: inputEstimator.kind === "token-encoding",
        });
        if (declaration === undefined) return models;
        const declaredIds = new Set(declaration.models.map(model => model.id));
        const preset = usesPresetModelDiscovery(declaration.family, declaration.baseURL);
        return models.filter(model => declaredIds.has(model.id) || (preset && model.availabilitySource === "live"));
    };

    const toBrowserModelSources = (
        models: readonly LlmModelDescriptor[],
        family: string,
        baseURL?: string,
    ): readonly BrowserModelSource[] => models.map(model => {
        const reasoningEfforts = resolveOpenAICompatibleReasoningEfforts({
            model: model.id,
            ...(family === "openai-compatible" && baseURL !== undefined ? { baseURL } : {}),
        });
        return {
            id: model.id,
            displayName: model.displayName,
            provider: model.provider,
            availabilitySource: model.availabilitySource,
            metadataSource: model.metadataSource,
            selectable: model.selectable,
            ...(model.contextWindowTokens === undefined ? {} : { contextWindowTokens: model.contextWindowTokens }),
            ...(model.maxOutputTokens === undefined ? {} : { maxOutputTokens: model.maxOutputTokens }),
            ...(model.reasoning === undefined ? {} : { reasoning: model.reasoning }),
            ...(reasoningEfforts === undefined ? {} : { reasoningEfforts }),
            ...(model.vision === undefined ? {} : { vision: model.vision }),
            ...(model.unavailableReason === undefined ? {} : { unavailableReason: model.unavailableReason }),
        };
    });

    const providerSourcesFor = (selection: GoalModelSelection): readonly BrowserModelSourceRef[] => {
        if (selection.name === undefined) {
            return [{ kind: selection.provider, label: selection.provider, active: true }];
        }
        return runtime.providerDeclarations()
            .filter(connection => connection.models.length > 0 || usesPresetModelDiscovery(connection.family, connection.baseURL))
            .map(connection => ({
                kind: connection.family,
                name: connection.provider,
                label: connection.provider,
                active: connection.provider === selection.name,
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
            && usesPresetModelDiscovery(declaration.family, declaration.baseURL)
            && !declaration.models.some(declared => declared.id === model.id)
            && model.availabilitySource === "live";
        const recordedProtocol = dynamicPreset ? model.protocol
            : model.contextWindowTokens === undefined || model.maxOutputTokens === undefined
                || target.family !== "opencode-go"
                || resolveOpenCodeGoExecutionMetadata(model.id) === undefined
                ? undefined
                : "chat-completions" as const;
        return {
            provider: target.family,
            ...(target.name === undefined ? {} : { name: target.name }),
            modelId: model.id,
            ...(recordedProtocol === undefined ? {} : { protocol: recordedProtocol }),
            ...(model.contextWindowTokens === undefined ? {} : { contextWindowTokens: model.contextWindowTokens }),
            ...(model.maxOutputTokens === undefined ? {} : { maxOutputTokens: model.maxOutputTokens }),
            ...(model.reasoning === undefined ? {} : { reasoning: model.reasoning }),
            ...(model.vision === undefined ? {} : { vision: model.vision }),
            ...(model.supportsRequiredToolChoice === undefined
                ? {}
                : { supportsRequiredToolChoice: model.supportsRequiredToolChoice }),
            inputEstimator,
        };
    };

    const resolveModelSelection = async (
        modelId: string,
        current: GoalModelSelection,
        name?: string,
    ): Promise<GoalModelSelection | undefined> => {
        const target = resolveSource(name ?? current.name);
        if (target === undefined) return undefined;
        const config = connectionConfig(target, modelId);
        const models = await listConnectionModels(config, undefined, current.inputEstimator);
        const model = models.find(entry => entry.provider === config.provider && entry.id === modelId && entry.selectable);
        return model === undefined ? undefined : selectionForModel(target, model, current.inputEstimator);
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
            const current = runtime.defaultModelSelection;
            if (modelId === undefined || (name === undefined && modelId === current.modelId)) {
                return { ok: true, selection: current };
            }
            try {
                const selection = await resolveModelSelection(modelId, current, name);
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
        supervisorProfile: () => runtime.profiles.get(SUPERVISOR_PROFILE_ID),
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
            outcome = await operation();
        });
        if (guard !== "ok") return { ok: false, error: guard };
        return outcome === "ok" ? { ok: true } : { ok: false, error: outcome };
    };

    /**
     * 解析目录目标对应的模型选择。
     *
     * @returns 省略目标时为项目默认选择；目标存在但不匹配当前 Run 时为稳定错误。
     */
    const selectionFor = async (
        target?: { readonly goalId: string; readonly runId: string },
    ): Promise<GoalModelSelection | { readonly error: "goal_not_found" | "stale_run" }> => {
        if (target === undefined) return runtime.defaultModelSelection;
        const goal = await goals.restore(target.goalId);
        if (goal === undefined) return { error: "goal_not_found" };
        if (goal.state.run.id !== target.runId) return { error: "stale_run" };
        return goal.state.modelSelection;
    };

    return {
        list: () => listProjectGoals(goals, triggers, scheduler),
        setArchived: (goalId, archived) =>
            manageTerminalGoal(goalId, () => runtime.manageGoal.setArchived(goalId, archived)),
        deleteGoal: (goalId) => manageTerminalGoal(goalId, () => runtime.manageGoal.delete(goalId)),
        read: async (goalId) => {
            const goal = await readBrowserGoalSession(goalId, goals, runtime.readWorkspaceTrajectory);
            if (goal === undefined) return undefined;
            return {
                ...goal,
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
                const selection = await selectionFor(target);
                if ("error" in selection) return { ok: false, error: selection.error };
                const modelTarget = resolveSource(name ?? selection.name);
                if (modelTarget === undefined) {
                    return { ok: false, error: "model_catalog_unavailable" };
                }
                const preferredModelId = modelTarget.family === selection.provider && modelTarget.name === selection.name
                    ? selection.modelId
                    : runtime.defaultModelSelection.modelId;
                const config = connectionConfig(modelTarget, preferredModelId);
                const models = await listConnectionModels(
                    config,
                    signal,
                    selection.inputEstimator,
                );
                return {
                    ok: true,
                    catalog: projectBrowserModelCatalog(
                        config.provider,
                        preferredModelId,
                        toBrowserModelSources(models, modelTarget.family, config.baseURL),
                        undefined,
                        {
                            ...(modelTarget.name === undefined ? {} : { name: modelTarget.name }),
                            sources: providerSourcesFor(selection),
                        },
                    ),
                };
            } catch {
                return { ok: false, error: "model_catalog_unavailable" };
            }
        },
        modelSources: async (target) => {
            try {
                const selection = await selectionFor(target);
                if ("error" in selection) return { ok: false, error: selection.error };
                return {
                    ok: true,
                    data: {
                        current: {
                            family: selection.provider,
                            ...(selection.name === undefined ? {} : { name: selection.name }),
                            modelId: selection.modelId,
                        },
                        sources: providerSourcesFor(selection),
                    },
                };
            } catch {
                return { ok: false, error: "model_catalog_unavailable" };
            }
        },
        setModelPreference: async () => ({ ok: false, error: "model_preference_unavailable" }),
        selectModel: (goalId, command) => commandService.selectModel(goalId, command),
    };
}
