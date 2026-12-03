import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
    BrowserGoalCommandService,
    createBrowserArchitectureRoutes,
    createBrowserGoalRoutes,
    createBrowserModelInputRoutes,
    createBrowserRunSpecRoutes,
    createBrowserSessionAccess,
    createBrowserStaticRoutes,
    createBrowserTrajectoryRoutes,
    createBrowserWorkspaceRoutes,
    projectBrowserModelCatalog,
    readBrowserGoalActivity,
    readBrowserGoalSession,
    refreshArchitectureCrap,
    resolveBrowserDraftModelCatalog,
    toBrowserPermissionExemptions,
    type BrowserModelCatalog,
    type BrowserModelSource,
    type BrowserSessionAccess,
} from "../../../packages/browser/src/index";
import {
    DefaultProviderModelFetcher,
    resolveOpenAICompatibleReasoningEfforts,
    resolveOpenCodeGoExecutionMetadata,
    usesPresetModelDiscovery,
} from "../../../packages/llm-adapters/src/index";
import { ModelCatalogError, type LLMConfig, type LlmModelDescriptor } from "../../../packages/llm-core/src/index";
import {
    RuntimeLifecycleUnavailableError,
    SUPERVISOR_PROFILE_ID,
    isRunEnded,
    type GoalModelSelection,
    type ModelPreference,
    type ModelPreferenceStore,
} from "../../../packages/runtime/src/index";
import { JsonFileModelPreferenceStore } from "../../../packages/storage/src/index";
import {
    resolveLazyGoalHomePaths,
    resolveWorkspaceHomePaths,
} from "../../../packages/config/src/index";
import type {
    BrowserExecutionState,
    BrowserModelSourceRef,
} from "../../../packages/web-contracts/src/index";
import {
    createCompositionRoot,
    type CompositionRoot,
    type CompositionRootOptions,
    type RuntimeComposition,
} from "./composition-root";
import { createHostSettingsPorts } from "./host-settings-ports";
import { createTriggerBrowserSessionPort } from "./browser-session-port";
import { listProjectGoals, projectGoalExecutionState } from "./project-execution";

/** 把目录领域描述映射为 Web 投影允许接收的非敏感字段。 */
function toBrowserModelSources(
    models: readonly LlmModelDescriptor[],
    reasoningBaseURL?: string,
): readonly BrowserModelSource[] {
    return models.map((model) => {
        const reasoningEfforts = resolveOpenAICompatibleReasoningEfforts({
            model: model.id,
            ...(reasoningBaseURL === undefined ? {} : { baseURL: reasoningBaseURL }),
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
            ...(model.vision === undefined ? {} : { vision: model.vision }),
            ...(model.unavailableReason === undefined ? {} : { unavailableReason: model.unavailableReason }),
            ...(reasoningEfforts === undefined ? {} : { reasoningEfforts }),
        };
    });
}

export interface CliRunOptions extends CompositionRootOptions {
    readonly writeOutput?: (message: string) => void;
    readonly writeError?: (message: string) => void;
}

export type CliCommand =
    | { readonly kind: "desktop_guidance" }
    | { readonly kind: "web_retired" }
    | { readonly kind: "metrics_refresh"; readonly scope: string }
    | { readonly kind: "legacy"; readonly command: string };

/**
 * 读取工作区模型偏好；文件损坏或来自不兼容版本时视为未设置。
 *
 * @remarks
 * 偏好只影响草稿默认模型，不应让整个模型目录不可用。读取失败时返回 `undefined`，
 * 调用方按配置默认模型继续构建目录。
 */
export async function readOptionalModelPreference(
    store: Pick<ModelPreferenceStore, "get">,
): Promise<ModelPreference | undefined> {
    try {
        return await store.get();
    } catch {
        return undefined;
    }
}

export function parseCliArgs(argv: readonly string[]): CliCommand {
    if (argv.length === 0) {
        return { kind: "desktop_guidance" };
    }
    const first = argv[0];
    if (first === "web" && argv.length === 1) {
        return { kind: "web_retired" };
    }
    if (first === "metrics" && argv[1] === "refresh" && argv[2] === "--scope" && argv[3] !== undefined && argv.length === 4) {
        return { kind: "metrics_refresh", scope: argv[3] };
    }
    if (first === "-c" || first === "--continue") {
        return { kind: "legacy", command: "-c" };
    }
    if (first === "resume") {
        return { kind: "legacy", command: "resume" };
    }
    if (first === "inspect") {
        return { kind: "legacy", command: "inspect" };
    }
    throw new Error(`Unknown command line arguments: ${argv.join(" ")}`);
}

/**
 * 读取本实例的默认选型。
 *
 * @remarks Web 入口只有一套启动连接；没有可用连接时无法提供模型目录或创建 Goal，
 * 因此以可执行的配置指引失败，而不是借用占位模型。
 */
function requireDefaultModelSelection(root: RuntimeComposition): GoalModelSelection {
    const selection = root.defaultModelSelection;
    if (selection === undefined) {
        throw new Error("No model selection is available; declare providers in settings.json and select a model, or pass the LLM_* environment variables.");
    }
    return selection;
}

export async function runServerSession(
    root: CompositionRoot,
    access: BrowserSessionAccess,
    writeOutput: (message: string) => void,
): Promise<number> {
    let shutdownPromise: Promise<void> | undefined;
    let resolveShutdown: (() => void) | undefined;
    const shutdownSignal = new Promise<void>((resolve) => {
        resolveShutdown = resolve;
    });

    const requestShutdown = (): Promise<void> => {
        if (shutdownPromise !== undefined) {
            return shutdownPromise;
        }
        shutdownPromise = root.shutdownCoordinator.shutdown();
        return shutdownPromise;
    };

    const onSigint = (): void => {
        void requestShutdown().then(() => {
            resolveShutdown?.();
        }).catch(() => {
            resolveShutdown?.();
        });
    };

    process.on("SIGINT", onSigint);
    try {
        const { project: browserProject, triggers: triggerStore,
            goals: supervisorGoals, scheduler: workerScheduler } = await root.openProject(access.externalId);
        const staticDirectory = process.env.LAZYGOAL_STATIC_DIR
            ? resolve(process.env.LAZYGOAL_STATIC_DIR)
            : resolve(dirname(fileURLToPath(import.meta.url)), "../../goal-board/dist");
        if (!existsSync(join(staticDirectory, "index.html"))) {
            process.stderr.write("警告: WebUI 尚未构建，已启用引导模式。可运行 npm run build:web 进行构建。\n");
        }
        const preferenceStore = new JsonFileModelPreferenceStore(root.workspaceHomeDirectory);
        /**
         * 本实例的默认选型。
         *
         * @remarks Web 入口要求存在可用连接；没有连接时给出可执行的配置指引，而不是
         * 借用占位模型。
         */
        const defaultSelection = requireDefaultModelSelection(root);
        /** 启动连接所属的适配器家族与连接名；环境变量启动连接没有名字。 */
        const bootSource = (): { readonly family: string; readonly name?: string } => {
            const selection = defaultSelection;
            return {
                family: selection.provider,
                ...(selection.name === undefined ? {} : { name: selection.name }),
            };
        };
        const providerSources = (): readonly BrowserModelSourceRef[] => {
            const source = bootSource();
            if (source.name !== undefined) {
                return root.providerDeclarations()
                    .filter(connection => connection.models.length > 0 || usesPresetModelDiscovery(connection.family, connection.baseURL))
                    .map(connection => ({
                        kind: connection.family,
                        name: connection.provider,
                        label: connection.provider,
                        active: connection.provider === source.name,
                    }));
            }
            return [{
                kind: source.family,
                label: source.family,
                active: true,
            }];
        };
        /**
         * 定位连接。
         *
         * @remarks
         * 省略连接名时使用启动连接；显式携带连接名时只接受设置文件声明过的实例。
         * 无法定位时返回 `undefined`，调用方给出稳定失败，不回退启动连接或其它连接。
         */
        const resolveSource = (name: string | undefined): { readonly family: string; readonly name?: string } | undefined => {
            if (name === undefined) return bootSource();
            if (bootSource().name === undefined) return undefined;
            const declaration = root.providerDeclarations().find(candidate => candidate.provider === name);
            return declaration === undefined ? undefined : { family: declaration.family, name };
        };
        /** 目标连接中可用的模型标识：优先目标模型，否则取该连接声明的首个模型。 */
        const declaredModelId = (name: string | undefined, preferred: string): string | undefined => {
            if (name === undefined) return preferred;
            const declaration = root.providerDeclarations().find(candidate => candidate.provider === name);
            if (declaration === undefined) return undefined;
            if (usesPresetModelDiscovery(declaration.family, declaration.baseURL)) return preferred;
            return declaration.models.some(model => model.id === preferred)
                ? preferred
                : declaration.models[0]?.id;
        };
        /** 解析连接配置；设置文件权威时按连接名取凭据与端点，不可解析时抛出。 */
        const connectionConfig = (target: { readonly family: string; readonly name?: string }, preferredModelId: string) => {
            const modelId = declaredModelId(target.name, preferredModelId) ?? preferredModelId;
            return root.resolveModelCatalogConnection({
                family: target.family,
                ...(target.name === undefined ? {} : { name: target.name }),
                modelId,
            });
        };
        /** 预设接受在线目录中的模型；自定义连接及预设的静态降级仅使用已声明模型。 */
        const listConnectionModels = async (config: LLMConfig, options: {
            readonly signal?: AbortSignal | undefined;
            readonly requireTokenCapacity: boolean;
        }): Promise<readonly LlmModelDescriptor[]> => {
            const declaration = defaultSelection.name === undefined ? undefined
                : root.providerDeclarations().find(connection => connection.provider === config.provider);
            const models = await root.modelCatalog.list(config, options);
            if (declaration === undefined) return models;
            const declaredIds = new Set(declaration.models.map(model => model.id));
            const preset = usesPresetModelDiscovery(declaration.family, declaration.baseURL);
            return models.filter(model => declaredIds.has(model.id) || (preset && model.availabilitySource === "live"));
        };
        /** 由已选中的目录描述构造完整的非敏感 Goal 模型选择。 */
        const selectionForModel = (
            target: { readonly family: string; readonly name?: string },
            model: LlmModelDescriptor,
            inputEstimator: GoalModelSelection["inputEstimator"],
        ): GoalModelSelection => ({
            provider: target.family,
            ...(target.name === undefined ? {} : { name: target.name }),
            modelId: model.id,
            ...(model.contextWindowTokens === undefined ? {} : { contextWindowTokens: model.contextWindowTokens }),
            ...(model.maxOutputTokens === undefined ? {} : { maxOutputTokens: model.maxOutputTokens }),
            ...(target.name !== undefined && model.availabilitySource === "live"
                && root.providerDeclarations().some(connection => connection.provider === target.name
                    && usesPresetModelDiscovery(connection.family, connection.baseURL)
                    && !connection.models.some(declared => declared.id === model.id))
                ? { protocol: model.protocol }
                : model.contextWindowTokens === undefined || model.maxOutputTokens === undefined
                || target.family !== "opencode-go"
                || resolveOpenCodeGoExecutionMetadata(model.id) === undefined
                ? {}
                : { protocol: "chat-completions" as const }),
            ...(model.reasoning === undefined ? {} : { reasoning: model.reasoning }),
            ...(model.vision === undefined ? {} : { vision: model.vision }),
            ...(model.supportsRequiredToolChoice === undefined
                ? {}
                : { supportsRequiredToolChoice: model.supportsRequiredToolChoice }),
            inputEstimator,
        });
        const readDraftModel = async (signal?: AbortSignal, requestedName?: string): Promise<{
            readonly catalog: BrowserModelCatalog;
            readonly selection: GoalModelSelection | undefined;
        }> => {
            const preference = requestedName === undefined ? await readOptionalModelPreference(preferenceStore) : undefined;
            // 偏好记录的连接已不可解析时回到启动连接，并由投影给出 provider_changed；
            // 显式请求的连接无法解析则直接失败。
            const requested = requestedName ?? preference?.name;
            const target = resolveSource(requested)
                ?? (requestedName === undefined ? resolveSource(undefined) : undefined);
            if (target === undefined) {
                throw new Error("Model catalog unavailable.");
            }
            const configured = defaultSelection;
            const preferredModelId = preference !== undefined
                && preference.family === target.family
                && preference.name === target.name
                ? preference.modelId
                : configured.modelId;
            const config = connectionConfig(target, preferredModelId);
            const models = await listConnectionModels(
                config,
                { signal, requireTokenCapacity: configured.inputEstimator.kind === "token-encoding" },
            );
            const { catalog, selected } = resolveBrowserDraftModelCatalog(
                {
                    provider: config.provider,
                    family: target.family,
                    ...(target.name === undefined ? {} : { name: target.name }),
                    sources: providerSources(),
                },
                preferredModelId,
                preference,
                toBrowserModelSources(models, target.family === "openai-compatible" ? config.baseURL : undefined),
            );
            const selectedModel = selected === undefined ? undefined : models.find((model) =>
                model.provider === config.provider && model.id === selected.id && model.selectable);
            return {
                catalog,
                selection: selectedModel === undefined
                    ? undefined
                    : selectionForModel(target, selectedModel, configured.inputEstimator),
            };
        };
        /** 由本机模型目录验证 ID 并构造完整非敏感选择。 */
        const resolveModelSelection = async (
            modelId: string | undefined,
            current: GoalModelSelection | undefined,
            name?: string,
        ): Promise<GoalModelSelection | undefined> => {
            const target = resolveSource(name ?? current?.name);
            if (target === undefined) return undefined;
            const inputEstimator = current?.inputEstimator ?? defaultSelection.inputEstimator;
            const config = connectionConfig(target, modelId ?? current?.modelId ?? defaultSelection.modelId);
            const models = await listConnectionModels(
                config,
                { requireTokenCapacity: inputEstimator.kind === "token-encoding" },
            );
            const model = models.find((entry) => entry.provider === config.provider && entry.id === modelId && entry.selectable);
            if (model === undefined) return undefined;
            return selectionForModel(target, model, inputEstimator);
        };
        const executionStateFor = (goalId: string): BrowserExecutionState =>
            projectGoalExecutionState(goalId, triggerStore, workerScheduler);
        const activeGoalIds = (): readonly string[] => workerScheduler.assignments()
            .flatMap((assignment) => assignment.goalId === undefined ? [] : [assignment.goalId]);
        const readTriggerGoalList = () => listProjectGoals(root.workspaceGoalStore, triggerStore, workerScheduler);
        const commandService = new BrowserGoalCommandService({
            store: root.workspaceGoalStore,
            coordinator: {
                ...root.commands,
                listPermissionExemptions: async (ref) =>
                    toBrowserPermissionExemptions(await root.commands.listGrants(ref)),
                revokePermissionExemption: ({ ref, exemptionId }) =>
                    root.commands.revokeGrant({ ref, grantId: exemptionId }),
            },
            supervisorProfile: () => root.profiles.get(SUPERVISOR_PROFILE_ID),
            findSupervisorGoalId: async () => {
                // 历史扫描会跳过当前版本无法解码的旧快照，避免它们阻断 Supervisor 查找。
                const history = await supervisorGoals.listHistory();
                for (const entry of history.entries) {
                    if (isRunEnded(entry.runStatus)) continue;
                    const candidate = await supervisorGoals.restore(entry.goalId).catch(() => undefined);
                    if (candidate?.definition.supervisor !== undefined) return candidate.id;
                }
                return undefined;
            },
            modelSelectionCoordinator: root.goalModelSelectionCoordinator,
            resolveModelSelection,
            saveModelPreference: (selection) => preferenceStore.set({
                family: selection.provider,
                ...(selection.name === undefined ? {} : { name: selection.name }),
                modelId: selection.modelId,
            }),
            activeGoalIds,
            control: { signal: root.abortController.signal },
        });
        const browserSessionPort = createTriggerBrowserSessionPort({
            assertSpecWritingAvailable: () => root.checkSpecWritingAvailable(),
            externalId: access.externalId,
            root,
            triggers: triggerStore,
            scheduler: workerScheduler,
            goals: supervisorGoals,
            project: browserProject,
            resolveModelSelection: async (command) => {
                try {
                    const { selection } = await readDraftModel();
                    if (command.modelId === undefined) {
                        return { ok: true, selection: selection ?? defaultSelection };
                    }
                    const resolved = selection?.modelId === command.modelId
                        && (command.name === undefined || selection.name === command.name)
                        ? selection
                        : await resolveModelSelection(command.modelId, defaultSelection, command.name);
                    return resolved === undefined ? { ok: false, error: "model_not_selectable" } : { ok: true, selection: resolved };
                } catch {
                    return { ok: false, error: "model_catalog_unavailable" };
                }
            },
        });
        root.httpService.mount("/", createBrowserWorkspaceRoutes(root.workspaceRoot));
        const homePathsForSettings = resolveLazyGoalHomePaths(root.env);
        const workspaceHomePathsForMetrics = await resolveWorkspaceHomePaths(homePathsForSettings, root.workspaceRoot);
        root.httpService.mount("/", createBrowserArchitectureRoutes(root.workspaceRoot, {
            workspaceDataDirectory: workspaceHomePathsForMetrics.workspaceDirectory,
            refreshMetrics: (scope) => refreshArchitectureCrap({
                workspaceRoot: root.workspaceRoot,
                scope,
                workspaceDataDirectory: workspaceHomePathsForMetrics.workspaceDirectory,
            }),
        }));
        root.httpService.mount("/", createBrowserGoalRoutes({
            list: readTriggerGoalList,
            setArchived: async (goalId, archived) => {
                const result = await commandService.manageTerminalGoal(goalId, async () => {
                    await root.manageGoal.setArchived(goalId, archived);
                });
                return result === "ok" ? { ok: true } : { ok: false, error: result };
            },
            deleteGoal: async (goalId) => {
                const result = await commandService.manageTerminalGoal(goalId, async () => {
                    await root.manageGoal.delete(goalId);
                });
                return result === "ok" ? { ok: true } : { ok: false, error: result };
            },
            read: async (goalId) => {
                const goal = await readBrowserGoalSession(
                    goalId,
                    root.workspaceGoalStore,
                    root.readWorkspaceTrajectory,
                );
                return goal === undefined ? undefined : {
                    ...goal,
                    execution: {
                        state: executionStateFor(goalId),
                        committedThroughSequence: goal.execution?.committedThroughSequence ?? 0,
                    },
                };
            },
            readState: browserSessionPort.readControlSnapshot,
            readActivity: (goalId, query) => readBrowserGoalActivity(
                goalId,
                query,
                root.workspaceGoalStore,
                root.readWorkspaceTrajectory,
            ),
            session: browserSessionPort,
            promoteSupervisor: (goalId, command) => commandService.promoteSupervisor(goalId, command),
            releaseSupervisor: (goalId, command) => commandService.releaseSupervisor(goalId, command),
            selectModel: (goalId, command) => commandService.selectModel(goalId, command),
            ...createHostSettingsPorts({
                env: root.env,
                mode: "web",
                providerFamilyIds: root.providerFamilyIds,
                hasProviderFamily: root.hasProviderFamily,
                acceptsEndpointOverride: root.acceptsEndpointOverride,
                discover: (input, options) => root.modelCatalog.discover(input, options),
                writeSettings: root.writeSettings,
            }),
            setModelPreference: async (modelId, name) => {
                if (root.abortController.signal.aborted) return { ok: false, error: "service_shutting_down" };
                return root.runTrackedOperation("model_preference", async (): Promise<
                    | { readonly ok: true; readonly modelId: string }
                    | {
                        readonly ok: false;
                        readonly error:
                            | "model_catalog_unavailable"
                            | "model_not_selectable"
                            | "model_preference_unavailable"
                            | "service_shutting_down";
                    }
                > => {
                    const target = resolveSource(name);
                    if (target === undefined) return { ok: false, error: "model_catalog_unavailable" };
                    const configured = defaultSelection;
                    let selectable = false;
                    try {
                        const config = connectionConfig(target, modelId);
                        const models = await listConnectionModels(
                            config,
                            { requireTokenCapacity: configured.inputEstimator.kind === "token-encoding" },
                        );
                        selectable = models.some((model) => model.provider === config.provider && model.id === modelId && model.selectable);
                    } catch {
                        if (root.abortController.signal.aborted) return { ok: false, error: "service_shutting_down" };
                        return { ok: false, error: "model_catalog_unavailable" };
                    }
                    if (root.abortController.signal.aborted) return { ok: false, error: "service_shutting_down" };
                    if (!selectable) return { ok: false, error: "model_not_selectable" };
                    try {
                        if (root.abortController.signal.aborted) return { ok: false, error: "service_shutting_down" };
                        await preferenceStore.set({
                            family: target.family,
                            ...(target.name === undefined ? {} : { name: target.name }),
                            modelId,
                        });
                        return { ok: true, modelId };
                    } catch {
                        return { ok: false, error: "model_preference_unavailable" };
                    }
                }).catch((error: unknown) => {
                    if (error instanceof RuntimeLifecycleUnavailableError) {
                        return { ok: false as const, error: "service_shutting_down" as const };
                    }
                    throw error;
                });
            },
            modelSources: async (target) => {
                await root.refreshSettings();
                const preference = target === undefined ? await readOptionalModelPreference(preferenceStore) : undefined;
                const declarations = root.providerDeclarations();
                const sources = providerSources().map(source => {
                    const endpoint = declarations.find(connection => connection.provider === source.name)?.baseURL;
                    return { ...source, ...(endpoint === undefined ? {} : { endpointHost: new URL(endpoint).hostname }) };
                });
                let selection: { readonly family: string; readonly name?: string | undefined; readonly modelId: string };
                if (target !== undefined) {
                    const goal = await root.workspaceGoalStore.restore(target.goalId);
                    if (goal === undefined) return { ok: false, error: "goal_not_found" };
                    if (goal.state.run.id !== target.runId) return { ok: false, error: "stale_run" };
                    const current = goal.state.modelSelection ?? defaultSelection;
                    selection = { family: current.provider, name: current.name, modelId: current.modelId };
                } else {
                    const configured = defaultSelection;
                    const matchesPreference = preference !== undefined && sources.some(source =>
                        source.kind === preference.family && source.name === preference.name)
                        && (preference.name === undefined || declarations.some(connection =>
                            connection.provider === preference.name && (usesPresetModelDiscovery(connection.family, connection.baseURL)
                                || connection.models.some(model => model.id === preference.modelId))));
                    selection = matchesPreference
                        ? preference
                        : { family: configured.provider, name: configured.name, modelId: configured.modelId };
                }
                const { family, name, modelId } = selection;
                return { ok: true, data: {
                    current: { family, ...(name === undefined ? {} : { name }), modelId },
                    sources,
                } };
            },
            models: async (target, signal, name) => {
                if (target === undefined) {
                    try {
                        return { ok: true, catalog: (await readDraftModel(signal, name)).catalog };
                    } catch (error) {
                        if (!(error instanceof ModelCatalogError)) return { ok: false, error: "model_catalog_unavailable" };
                        if (error.kind === "authentication") return { ok: false, error: "model_catalog_authentication" };
                        if (error.kind === "permission") return { ok: false, error: "model_catalog_permission" };
                        if (error.kind === "protocol") return { ok: false, error: "model_catalog_protocol" };
                        return { ok: false, error: "model_catalog_unavailable" };
                    }
                }
                let currentModelId = defaultSelection.modelId;
                let requireTokenCapacity = defaultSelection.inputEstimator.kind === "token-encoding";
                let targetSource = resolveSource(name);
                if (target !== undefined) {
                    const goal = await root.workspaceGoalStore.restore(target.goalId);
                    if (goal === undefined) return { ok: false, error: "goal_not_found" };
                    if (goal.state.run.id !== target.runId) return { ok: false, error: "stale_run" };
                    const savedSelection = goal.state.modelSelection;
                    if (savedSelection !== undefined) {
                        currentModelId = savedSelection.modelId;
                        requireTokenCapacity = savedSelection.inputEstimator.kind === "token-encoding";
                    }
                    // 快照引用的连接已不可解析时，目录回退到本实例服务的启动连接，
                    // 以便用户重新选择；该回退只影响可选列表，不发布绑定也不改写快照。
                    targetSource = name === undefined
                        ? resolveSource(savedSelection?.name) ?? resolveSource(undefined)
                        : resolveSource(name);
                }
                if (targetSource === undefined) return { ok: false, error: "model_catalog_unavailable" };
                try {
                    const config = connectionConfig(targetSource, currentModelId);
                    const models = await listConnectionModels(
                        config,
                        { signal, requireTokenCapacity },
                    );
                    const reasoningBaseURL = targetSource.family === "openai-compatible"
                        ? config.baseURL
                        : undefined;
                    return {
                        ok: true,
                        catalog: projectBrowserModelCatalog(config.provider, currentModelId, toBrowserModelSources(models, reasoningBaseURL), undefined, {
                            ...(targetSource.name === undefined ? {} : { name: targetSource.name }),
                            sources: providerSources(),
                        }),
                    };
                } catch (error) {
                    if (!(error instanceof ModelCatalogError)) return { ok: false, error: "model_catalog_unavailable" };
                    if (error.kind === "authentication") return { ok: false, error: "model_catalog_authentication" };
                    if (error.kind === "permission") return { ok: false, error: "model_catalog_permission" };
                    if (error.kind === "protocol") return { ok: false, error: "model_catalog_protocol" };
                    return { ok: false, error: "model_catalog_unavailable" };
                }
            },
            readActionDetails: (goalId, runId, actionId) => commandService.readActionDetails(goalId, runId, actionId),
            readInteractionDetails: (goalId, runId, interactionId) => commandService.readInteractionDetails(goalId, runId, interactionId),
            listPermissionExemptions: (goalId, runId) => commandService.listPermissionExemptions(goalId, runId),
            revokePermissionExemption: (goalId, command) => commandService.revokePermissionExemption(goalId, command),
            reviewActionApproval: (goalId, command) => commandService.reviewActionApproval(goalId, command),
            getPermissionProfile: () => commandService.getPermissionProfile(),
            setPermissionProfile: (command) => commandService.setPermissionProfile(command),
        }));
        root.httpService.mount("/", createBrowserTrajectoryRoutes(root.workspaceGoalStore, root.workspaceTrajectoryStore));
        root.httpService.mount("/", createBrowserModelInputRoutes(root.workspaceGoalStore, root.readWorkspaceModelInputs, root.workspaceTrajectoryStore));
        root.httpService.mount("/", createBrowserRunSpecRoutes(root.workspaceGoalStore, root.readWorkspaceRunSpec));
        root.httpService.mount("/", createBrowserStaticRoutes(staticDirectory));
        const address = await root.httpService.start(0);
        access.bindOrigin(address.origin);
        writeOutput(access.createLaunchUrl(address.origin));
        await shutdownSignal;
        try {
            await shutdownPromise;
        } catch (error: unknown) {
            process.stderr.write(`Runtime shutdown incomplete: ${error instanceof Error ? error.message : String(error)}\n`);
        }
        return 130;
    } finally {
        process.off("SIGINT", onSigint);
        if (shutdownPromise === undefined) {
            await root.httpService.close().catch((error: unknown) => {
                process.stderr.write(`HTTP shutdown incomplete: ${error instanceof Error ? error.message : String(error)}\n`);
            });
            await root.closeProject().catch((error: unknown) => {
                process.stderr.write(`Runtime shutdown incomplete: ${error instanceof Error ? error.message : String(error)}\n`);
            });
        }
    }
}

export async function runCli(
    argv: readonly string[] = process.argv.slice(2),
    options: CliRunOptions = {},
): Promise<number> {
    const writeError = options.writeError ?? ((message: string) => {
        console.error(message);
    });
    const writeOutput = options.writeOutput ?? ((message: string) => {
        console.log(message);
    });
    let command: CliCommand;

    try {
        command = parseCliArgs(argv);
    } catch (error: unknown) {
        writeError(error instanceof Error ? error.message : String(error));
        return 2;
    }

    if (command.kind === "desktop_guidance") {
        writeOutput("LazyGoal Desktop is the interactive client. Open the LazyGoal app to create and run Goals. Standalone commands stay available, for example `lazygoal metrics refresh --scope <scope>` and `lazygoal eval ...`.");
        return 0;
    }

    if (command.kind === "web_retired") {
        writeError("The `lazygoal web` entry point is retired and no longer starts a server. Open the LazyGoal Desktop app to run Goals.");
        return 2;
    }

    if (command.kind === "legacy") {
        writeError(`The terminal command "${command.command}" has been removed. Open the LazyGoal Desktop app to run Goals.`);
        return 2;
    }

    if (command.kind === "metrics_refresh") {
        try {
            const workspaceRoot = resolve(options.cwd ?? process.cwd());
            const homePaths = resolveLazyGoalHomePaths(options.env ?? process.env);
            const workspaceHomePaths = await resolveWorkspaceHomePaths(homePaths, workspaceRoot);
            const result = await refreshArchitectureCrap({
                workspaceRoot,
                scope: command.scope,
                workspaceDataDirectory: workspaceHomePaths.workspaceDirectory,
            });
            if (!result.ok) {
                writeError(result.error);
                return 1;
            }
            writeOutput(`CRAP snapshot updated: ${result.scope}, ${result.fileCount} files, ${result.functionCount} functions, collected ${result.collectedAt}`);
            return 0;
        } catch (error) {
            writeError(error instanceof Error ? error.message : String(error));
            return 1;
        }
    }

    const browserAccess = createBrowserSessionAccess();
    let root: CompositionRoot;
    try {
        root = await createCompositionRoot({
            ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
            ...(options.env === undefined ? {} : { env: options.env }),
            ...(options.exitPort === undefined ? {} : { exitPort: options.exitPort }),
            ...(options.gracePeriodMs === undefined ? {} : { gracePeriodMs: options.gracePeriodMs }),
            httpMiddleware: browserAccess.middleware,
            ...(options.adapter !== undefined ? { adapter: options.adapter } : {}),
            ...(options.thinkAdapter !== undefined ? { thinkAdapter: options.thinkAdapter } : {}),
            ...(options.profile !== undefined ? { profile: options.profile } : {}),
            ...(options.toolRegistry !== undefined ? { toolRegistry: options.toolRegistry } : {}),
            ...(options.toolPolicy !== undefined ? { toolPolicy: options.toolPolicy } : {}),
            ...(options.abortController !== undefined ? { abortController: options.abortController } : {}),
            ...(options.goalIdGenerator !== undefined ? { goalIdGenerator: options.goalIdGenerator } : {}),
            ...(options.runIdGenerator !== undefined ? { runIdGenerator: options.runIdGenerator } : {}),
            ...(options.modelInputEstimator !== undefined ? { modelInputEstimator: options.modelInputEstimator } : {}),
            ...(options.modelContextBudget !== undefined ? { modelContextBudget: options.modelContextBudget } : {}),
            ...(options.modelCatalog !== undefined ? { modelCatalog: options.modelCatalog } : {}),
            ...(options.modelBinding !== undefined ? { modelBinding: options.modelBinding } : {}),
            ...(options.goalModelSelectionCoordinator !== undefined ? { goalModelSelectionCoordinator: options.goalModelSelectionCoordinator } : {}),
            ...(options.adapterFactory !== undefined ? { adapterFactory: options.adapterFactory } : {}),
            ...(options.dataDirectory !== undefined ? { dataDirectory: options.dataDirectory } : {}),
        });
    } catch (error: unknown) {
        writeError(error instanceof Error ? error.message : String(error));
        return 1;
    }

    try {
        return await runServerSession(
            root,
            browserAccess,
            options.writeOutput ?? ((message) => console.log(message)),
        );
    } catch (error: unknown) {
        writeError(error instanceof Error ? error.message : String(error));
        return 1;
    }
}

const entrypoint = process.argv[1] === undefined
    ? undefined
    : resolve(process.argv[1]);

if (entrypoint === fileURLToPath(import.meta.url)) {
    void runCli().then((exitCode) => {
        process.exitCode = exitCode;
    }).catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : String(error));
        process.exitCode = 1;
    });
}
