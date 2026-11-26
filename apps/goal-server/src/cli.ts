import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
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
    listBrowserGoals,
    projectBrowserModelCatalog,
    readBrowserGoalActivity,
    readBrowserGoalSession,
    refreshArchitectureCrap,
    resolveBrowserDraftModelCatalog,
    type BrowserModelCatalog,
    type BrowserModelSource,
    type BrowserPermissionExemptionSummary,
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
import type { GoalTriggerContext } from "../../../packages/runtime/src/domain";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { SupervisorOwnership } from "../../../packages/storage/src/supervisor-ownership";
import { TriggerStore } from "../../../packages/storage/src/trigger-store";
import { JsonFileModelPreferenceStore } from "../../../packages/storage/src/index";
import {
    isAcceptableBaseUrl,
    maskProviderApiKey,
    parseSettingsDocument,
    readSettingsDocument,
    readSettingsSnapshot,
    resolveLazyGoalHomePaths,
    resolveWorkspaceHomePaths,
    SettingsConfigurationError,
    SettingsFileConflictError,
    SettingsFileError,
    updateSettingsFile,
} from "../../../packages/config/src/index";
import type {
    BrowserExecutionState,
    BrowserModelSourceRef,
    BrowserProviderConnectionTestError,
    BrowserSettingsConnection,
    BrowserSettingsSelection,
} from "../../../packages/web-contracts/src/index";
import {
    createCompositionRoot,
    type CompositionRoot,
    type CompositionRootOptions,
} from "./composition-root";
import { allocateGoalWorkspace, resumeUnroutedWorkTriggers, WorkerScheduler } from "./runtime/index";
import { createTriggerBrowserSessionPort } from "./browser-session-port";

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

/** 把模型目录失败映射为动作端点的稳定失败分类。 */
function modelCatalogFailure(error: unknown): BrowserProviderConnectionTestError {
    const kind = error instanceof ModelCatalogError ? error.kind : undefined;
    if (kind === "authentication") return "model_catalog_authentication";
    if (kind === "permission") return "model_catalog_permission";
    if (kind === "protocol") return "model_catalog_protocol";
    return "model_catalog_unavailable";
}

export interface CliRunOptions extends CompositionRootOptions {
    readonly writeOutput?: (message: string) => void;
    readonly writeError?: (message: string) => void;
}

export type CliCommand =
    | { readonly kind: "browser" }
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
        return { kind: "browser" };
    }
    const first = argv[0];
    if (first === "web" && argv.length === 1) {
        return { kind: "browser" };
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
        await mkdir(root.dataDirectory, { recursive: true, mode: 0o700 });
        const triggerOwner = new SupervisorOwnership(join(root.dataDirectory, "supervisor-owner.db"));
        const triggerStore = new TriggerStore(join(root.dataDirectory, "triggers.db"));
        const supervisorGoals = new JsonFileGoalStore(root.goalsDirectory);
        const workerScheduler = new WorkerScheduler({
            owner: triggerOwner,
            triggers: triggerStore,
            goals: supervisorGoals,
            cwd: root.workspaceRoot,
            dataDirectory: root.dataDirectory,
            env: process.env,
            notifyGoalSaved: (goalId) => root.sessionMetricsService.notifyGoalSaved(goalId),
            notifyModelCallMetric: (event) => {
                if (event.phase === "started") {
                    root.sessionMetricsService.notifyModelCallStarted(event.goalId, event.runId, event.callId);
                } else {
                    root.sessionMetricsService.notifyModelCallFinished(event.goalId, event.runId, event.callId);
                }
            },
            clearModelCallMetrics: (goalId) => root.sessionMetricsService.clearExternalActiveCalls(goalId),
            readPermissionProfile: () => root.permissionProfileStore.get(root.workspaceId),
            readToolReplayPolicy: (toolId) => root.toolRegistry.get(toolId)?.replayPolicy,
            commitContinuation: ({ goalId, runId, inputId, content, reasoningEffort, purpose }) =>
                root.commands.commitContinuation({ goalId, runId }, content, inputId, undefined, reasoningEffort, purpose),
        });
        root.resources.register({ close: async () => {
            try { await workerScheduler.detachAll(); }
            finally {
                triggerStore.close();
                await triggerOwner.close();
            }
        } });
        const createRecoveredGoal = async (
            intent: string,
            reservedGoalId: string | undefined,
            workspaceMode: "shared" | "worktree",
        ) => {
            const goalId = reservedGoalId ?? root.goalIdGenerator();
            const workspace = await allocateGoalWorkspace(root.workspaceRoot, root.dataDirectory, goalId, workspaceMode);
            const goal = await workerScheduler.createGoal({
                goalId,
                intent,
                modelSelection: root.defaultModelSelection,
            }, workspace);
            const authorization: GoalTriggerContext["authorization"] = {
                workspace,
                toolIds: goal.definition.profile.toolIds.filter((toolId) => root.toolRegistry.get(toolId) !== undefined),
            };
            return { goal, authorization };
        };
        for (const queued of triggerStore.goalQueueRecords()) {
            await supervisorGoals.releaseCreationIntent(queued.triggerId);
        }
        await resumeUnroutedWorkTriggers(triggerOwner, triggerStore, supervisorGoals, root.adapter, createRecoveredGoal);
        await workerScheduler.pump();
        const staticDirectory = process.env.LAZYGOAL_STATIC_DIR
            ? resolve(process.env.LAZYGOAL_STATIC_DIR)
            : resolve(dirname(fileURLToPath(import.meta.url)), "../../goal-board/dist");
        if (!existsSync(join(staticDirectory, "index.html"))) {
            process.stderr.write("警告: WebUI 尚未构建，已启用引导模式。可运行 npm run build:web 进行构建。\n");
        }
        const preferenceStore = new JsonFileModelPreferenceStore(root.workspaceHomeDirectory);
        /** 启动连接所属的适配器家族与连接名；环境变量启动连接没有名字。 */
        const bootSource = (): { readonly family: string; readonly name?: string } => {
            const selection = root.defaultModelSelection;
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
            const declaration = root.defaultModelSelection.name === undefined ? undefined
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
            const configured = root.defaultModelSelection;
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
            modelId: string,
            current: GoalModelSelection,
            name?: string,
        ): Promise<GoalModelSelection | undefined> => {
            const target = resolveSource(name ?? current.name);
            if (target === undefined) return undefined;
            const config = connectionConfig(target, modelId);
            const models = await listConnectionModels(
                config,
                { requireTokenCapacity: current.inputEstimator.kind === "token-encoding" },
            );
            const model = models.find((entry) => entry.provider === config.provider && entry.id === modelId && entry.selectable);
            if (model === undefined) return undefined;
            return selectionForModel(target, model, current.inputEstimator);
        };
        const hasExecutionOwner = (goalId: string): boolean => workerScheduler.assignments()
            .some((assignment) => assignment.goalId === goalId);
        const executionStateFor = (goalId: string): BrowserExecutionState => {
            if (triggerStore.workerRecovery(goalId)?.status === "pending") return "recoverable";
            const queued = triggerStore.queueRecord(goalId);
            if (hasExecutionOwner(goalId) || queued?.status === "queued" || queued?.status === "claimed" || queued?.status === "waiting") return "active";
            return "inactive";
        };
        const readActiveGoalId = (): string | undefined => workerScheduler.assignments()
            .find((assignment) => assignment.goalId !== undefined)?.goalId;
        const readTriggerGoalList = async () => {
            const result = await listBrowserGoals(root.workspaceGoalStore);
            return {
                ...result,
                goals: result.goals.map((goal) => ({
                    ...goal,
                    execution: {
                        state: executionStateFor(goal.goalId),
                        committedThroughSequence: goal.execution?.committedThroughSequence ?? 0,
                    },
                })),
            };
        };
        const commandService = new BrowserGoalCommandService({
            store: root.workspaceGoalStore,
            coordinator: {
                ...root.commands,
                listPermissionExemptions: async (ref): Promise<readonly BrowserPermissionExemptionSummary[]> => {
                    const exemptions = await root.commands.listGrants(ref);
                    return exemptions.map((grant) => ({
                        id: grant.id,
                        scope: grant.scope,
                        network: grant.network,
                        extraFiles: grant.extraFiles.map((file) => ({
                            canonicalPath: file.canonicalPath,
                            access: file.access,
                            kind: file.kind,
                        })),
                        status: grant.status,
                    }));
                },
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
            readActiveGoalId,
            control: { signal: root.abortController.signal },
        });
        const browserSessionPort = createTriggerBrowserSessionPort({
            assertSpecWritingAvailable: () => root.checkSpecWritingAvailable(),
            externalId: access.externalId,
            root,
            owner: triggerOwner,
            triggers: triggerStore,
            scheduler: workerScheduler,
            goals: supervisorGoals,
            resolveModelSelection: async (command) => {
                try {
                    const { selection } = await readDraftModel();
                    if (command.modelId === undefined) {
                        return { ok: true, selection: selection ?? root.defaultModelSelection };
                    }
                    const resolved = selection?.modelId === command.modelId
                        ? selection
                        : await resolveModelSelection(command.modelId, root.defaultModelSelection);
                    return resolved === undefined ? { ok: false, error: "model_not_selectable" } : { ok: true, selection: resolved };
                } catch {
                    return { ok: false, error: "model_catalog_unavailable" };
                }
            },
        });
        root.httpService.mount("/", createBrowserWorkspaceRoutes(root.workspaceRoot));
        const homePathsForSettings = resolveLazyGoalHomePaths(process.env);
        const workspaceHomePathsForMetrics = await resolveWorkspaceHomePaths(homePathsForSettings, root.workspaceRoot);
        root.httpService.mount("/", createBrowserArchitectureRoutes(root.workspaceRoot, {
            workspaceDataDirectory: workspaceHomePathsForMetrics.workspaceDirectory,
        }));
        /**
         * 按连接名读取设置文件中的连接。
         *
         * @remarks
         * 动作端点只用它解析凭据与端点；设置文件缺失或无法解析时返回 `undefined`，
         * 由调用方给出稳定失败，不回退到启动连接。
         */
        const readSettingsConnection = async (name: string) => {
            try {
                const document = await readSettingsDocument({
                    homePaths: homePathsForSettings,
                    knownProviderFamilies: root.providerFamilyIds(),
                    acceptsEndpointOverride: root.acceptsEndpointOverride,
                });
                return document?.connections.find(connection => connection.name === name);
            } catch {
                return undefined;
            }
        };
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
            settings: {
                read: async () => {
                    const snapshot = await readSettingsSnapshot(homePathsForSettings.settingsFile);
                    if (snapshot === undefined) return { ok: false as const, error: "settings_unavailable" as const };
                    let providers: BrowserSettingsConnection[] = [];
                    let selection: BrowserSettingsSelection | undefined;
                    let context: { readonly epochLimitTokens?: number; readonly compactThresholdPercent?: number } | undefined;
                    let executionMode: string | undefined;
                    let workspaceRoot: string | undefined;
                    let gepa: { reflection?: BrowserSettingsSelection } | undefined;
                    let diagnostics: { path: string; message: string }[] = [];
                    try {
                        const document = parseSettingsDocument(snapshot.text, {
                            knownProviderFamilies: root.providerFamilyIds(),
                            acceptsEndpointOverride: root.acceptsEndpointOverride,
                        });
                        providers = document.connections.map(connection => ({
                            family: connection.family,
                            name: connection.name,
                            ...(connection.baseURL === undefined ? {} : { baseURL: connection.baseURL }),
                            hasApiKey: connection.apiKey.length > 0,
                            apiKeyMask: maskProviderApiKey(connection.apiKey),
                            models: connection.models.map(model => ({
                                id: model.id,
                                displayName: model.displayName,
                                contextWindowTokens: model.contextWindowTokens,
                                ...(model.maxOutputTokens === undefined ? {} : { maxOutputTokens: model.maxOutputTokens }),
                                ...(model.reasoning === undefined ? {} : { reasoning: model.reasoning }),
                                ...(model.vision === undefined ? {} : { vision: model.vision }),
                                ...(model.tools === undefined ? {} : { tools: model.tools }),
                                ...(model.supportsRequiredToolChoice === undefined ? {} : { supportsRequiredToolChoice: model.supportsRequiredToolChoice }),
                                ...(model.nativeStructuredOutput === undefined ? {} : { nativeStructuredOutput: model.nativeStructuredOutput }),
                            })),
                        }));
                        selection = document.selection;
                        gepa = document.gepaReflection === undefined ? undefined : { reflection: document.gepaReflection };
                        context = document.context === undefined ? undefined : {
                            ...(document.context.epochLimitTokens === undefined ? {} : { epochLimitTokens: document.context.epochLimitTokens }),
                            ...(document.context.compactThresholdPercent === undefined ? {} : { compactThresholdPercent: document.context.compactThresholdPercent }),
                        };
                        executionMode = document.executionMode;
                        workspaceRoot = document.workspaceRoot;
                    } catch (error) {
                        if (error instanceof SettingsFileError) {
                            diagnostics = error.diagnostics.map(item => ({ path: item.path === undefined ? `${item.line}:${item.column}` : item.path.join("."), message: item.message }));
                        } else if (error instanceof SettingsConfigurationError) {
                            diagnostics = error.issues.map(item => ({ path: item.path, message: item.message }));
                        } else {
                            throw error;
                        }
                    }
                    return {
                        ok: true as const,
                        settings: {
                            version: snapshot.version,
                            providers,
                            ...(selection === undefined ? {} : { selection }),
                            ...(gepa === undefined ? {} : { gepa }),
                            ...(context === undefined ? {} : { context }),
                            ...(executionMode === undefined ? {} : { executionMode }),
                            ...(workspaceRoot === undefined ? {} : { workspaceRoot }),
                            diagnostics,
                        },
                    };
                },
                write: async (input) => {
                    if (input.edits.some(edit => edit.path[0] !== "providers")) {
                        return { ok: false as const, error: "settings_path_not_writable" as const };
                    }
                    try {
                        const version = await updateSettingsFile(
                            homePathsForSettings.settingsFile,
                            input.expected,
                            input.edits.map(edit => ({ path: edit.path, value: edit.value })),
                        );
                        return { ok: true as const, version };
                    } catch (error) {
                        if (error instanceof SettingsFileConflictError) return { ok: false as const, error: "settings_conflict" as const };
                        if (error instanceof SettingsFileError) {
                            return {
                                ok: false as const,
                                error: "settings_invalid" as const,
                                diagnostics: error.diagnostics.map(item => ({
                                    path: item.path === undefined ? `${item.line}:${item.column}` : item.path.join("."),
                                    message: item.message,
                                })),
                            };
                        }
                        throw error;
                    }
                },
            },
            providerActions: {
                fetchModels: async (input, signal) => {
                    const saved = input.name === undefined ? undefined : await readSettingsConnection(input.name);
                    const baseURL = input.baseURL ?? saved?.baseURL;
                    if (!root.hasProviderFamily(input.family)
                        || (input.baseURL !== undefined && (!root.acceptsEndpointOverride(input.family) || !isAcceptableBaseUrl(input.baseURL)))
                        || (input.family === "openai-compatible" && baseURL === undefined)) {
                        return { ok: false as const, error: "provider_connection_invalid" as const };
                    }
                    if (input.name !== undefined && (saved === undefined || saved.family !== input.family)) {
                        return { ok: false as const, error: "provider_connection_not_found" as const };
                    }
                    const apiKey = input.apiKey ?? saved?.apiKey;
                    if (apiKey === undefined) return { ok: false as const, error: "provider_connection_invalid" as const };
                    try {
                        const models = await root.modelCatalog.discover(
                            {
                                provider: input.family,
                                apiKey,
                                ...(baseURL === undefined ? {} : { baseURL }),
                            },
                            { signal },
                        );
                        return {
                            ok: true as const,
                            models: models.map(model => ({
                                id: model.id,
                                name: model.displayName ?? model.id,
                                ...(model.contextWindowTokens === undefined ? {} : { contextWindowTokens: model.contextWindowTokens }),
                                ...(model.maxOutputTokens === undefined ? {} : { maxOutputTokens: model.maxOutputTokens }),
                                ...(model.isTextGeneration === undefined ? {} : { isTextGeneration: model.isTextGeneration }),
                                ...(model.supportsTools === undefined ? {} : { supportsTools: model.supportsTools }),
                            })),
                        };
                    } catch (error) {
                        return { ok: false as const, error: modelCatalogFailure(error) };
                    }
                },
                test: async (connectionName) => {
                    const connection = await readSettingsConnection(connectionName);
                    if (connection === undefined) return { ok: false as const, error: "provider_connection_not_found" as const };
                    try {
                        const models = await root.modelCatalog.discover({
                            provider: connection.family,
                            apiKey: connection.apiKey,
                            ...(connection.baseURL === undefined ? {} : { baseURL: connection.baseURL }),
                        });
                        if (models.length === 0) return { ok: false as const, error: "provider_connection_invalid" as const };
                        return { ok: true as const, modelCount: models.length };
                    } catch (error) {
                        return { ok: false as const, error: modelCatalogFailure(error) };
                    }
                },
            },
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
                    const configured = root.defaultModelSelection;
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
                    const current = goal.state.modelSelection;
                    selection = { family: current.provider, name: current.name, modelId: current.modelId };
                } else {
                    const configured = root.defaultModelSelection;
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
                let currentModelId = root.defaultModelSelection.modelId;
                let requireTokenCapacity = root.defaultModelSelection.inputEstimator.kind === "token-encoding";
                let targetSource = resolveSource(name);
                if (target !== undefined) {
                    const goal = await root.workspaceGoalStore.restore(target.goalId);
                    if (goal === undefined) return { ok: false, error: "goal_not_found" };
                    if (goal.state.run.id !== target.runId) return { ok: false, error: "stale_run" };
                    currentModelId = goal.state.modelSelection.modelId;
                    requireTokenCapacity = goal.state.modelSelection.inputEstimator.kind === "token-encoding";
                    // 快照引用的连接已不可解析时，目录回退到本实例服务的启动连接，
                    // 以便用户重新选择；该回退只影响可选列表，不发布绑定也不改写快照。
                    targetSource = name === undefined
                        ? resolveSource(goal.state.modelSelection.name) ?? resolveSource(undefined)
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
            await root.lifecycle.close().catch((error: unknown) => {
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

    if (command.kind === "legacy") {
        writeError(`终端命令 "${command.command}" 已被移除。请使用 lazygoal 或 lazygoal web 启动 Web 服务。`);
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
