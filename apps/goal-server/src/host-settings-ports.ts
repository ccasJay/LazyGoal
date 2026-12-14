import {
    applySettingsEdits,
    isAcceptableBaseUrl,
    maskProviderApiKey,
    parseSettingsDocument,
    parseSettingsText,
    readSettingsDocument,
    readSettingsSnapshot,
    resolveLazyGoalHomePaths,
    type SettingsSelection,
    SettingsConfigurationError,
    SettingsFileError,
} from "../../../packages/config/src/index";
import type { BrowserProviderActionPort, BrowserSettingsPort } from "../../../packages/browser/src/index";
import { ModelCatalogError } from "../../../packages/llm-core/src/index";
import { DefaultProviderModelFetcher } from "../../../packages/llm-adapters/src/index";
import { CHATGPT_PLAN_CONNECTION } from "../../../packages/config/src/index";
import type { LlmModelCatalog } from "../../../packages/model-catalog/src/index";
import type {
    BrowserProviderConnectionTestError,
    BrowserSettingsConnection,
    BrowserSettingsDiagnostic,
    BrowserSettingsSelection,
} from "../../../packages/web-contracts/src/index";
import type { HostSettingsWriteRequest, HostSettingsWriteResult } from "./host-settings";

function record(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

type SettingsPortsOptions = {
    readonly env: NodeJS.ProcessEnv;
    readonly mode: "web" | "desktop";
    readonly providerFamilyIds: () => readonly string[];
    readonly acceptsEndpointOverride: (family: string) => boolean;
    readonly hasProviderFamily: (family: string) => boolean;
    readonly discover: LlmModelCatalog["discover"];
    readonly writeSettings: (request: HostSettingsWriteRequest) => Promise<HostSettingsWriteResult>;
};

/**
 * 将宿主设置与模型目录适配为 Settings 和 Provider HTTP 端口。
 *
 * @param options - 宿主环境、注册的 Provider 能力、模型发现与设置写入入口。
 * @returns 脱敏设置读写以及无需项目实例的 Provider 发现与连接测试。
 * @remarks 桌面模式可从空 Home 创建设置。两种模式删除连接时一并清除指向它的 GEPA 选型。
 */
export function createHostSettingsPorts(options: SettingsPortsOptions): {
    readonly settings: BrowserSettingsPort;
    readonly providerActions: BrowserProviderActionPort;
} {
    const homePathsForSettings = resolveLazyGoalHomePaths(options.env);
    const desktop = options.mode === "desktop";
    const providerModelFetcher = new DefaultProviderModelFetcher();
    const readSnapshot = () => readSettingsSnapshot(homePathsForSettings.settingsFile, desktop);
    const parseOptions = () => ({
        knownProviderFamilies: options.providerFamilyIds(),
        acceptsEndpointOverride: options.acceptsEndpointOverride,
    });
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
                ...parseOptions(),
            });
            return document?.connections.find(connection => connection.name === name);
        } catch {
            return undefined;
        }
    };
    return {
        settings: {
            read: async () => {
                const snapshot = await readSnapshot();
                if (snapshot === undefined) return { ok: false as const, error: "settings_unavailable" as const };
                let providers: BrowserSettingsConnection[] = [];
                let selection: BrowserSettingsSelection | undefined;
                let context: { readonly epochLimitTokens?: number; readonly compactThresholdPercent?: number } | undefined;
                let executionMode: string | undefined;
                let workspaceRoot: string | undefined;
                let gepa: { reflection?: BrowserSettingsSelection } | undefined;
                let diagnostics: { path: string; message: string }[] = [];
                try {
                    const document = parseSettingsDocument(snapshot.text, parseOptions());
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
                            ...(model.reasoningEfforts === undefined ? {} : { reasoningEfforts: model.reasoningEfforts }),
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
                    diagnostics = settingsDiagnostics(error);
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
                if (input.edits.some(edit => edit.path[0] !== "providers" || typeof edit.path[1] !== "string"
                    || typeof edit.path[2] !== "string" || (desktop && edit.path[2] === CHATGPT_PLAN_CONNECTION))) {
                    return { ok: false as const, error: "settings_path_not_writable" as const };
                }
                const edits = input.edits.map(edit => ({ path: edit.path, value: edit.value }));
                const snapshot = await readSnapshot();
                if (snapshot === undefined || snapshot.version.sha256 !== input.expected.sha256
                    || (snapshot.version.mtimeMs === 0) !== (input.expected.mtimeMs === 0)) {
                    return { ok: false, error: "settings_conflict" };
                }
                try {
                    const providers = parseSettingsText(snapshot.text).providers;
                    const registry = record(providers);
                    const existingNames = new Set(Object.values(registry).flatMap(family => Object.keys(record(family))));
                    const created = new Map<string, string>();
                    for (const edit of edits) {
                        const family = edit.path[1] as string;
                        const name = edit.path[2] as string;
                        if (edit.path.length !== 3 || edit.value === undefined) continue;
                        // 整连接写入只用于创建；同名属于全局冲突。正式写入锁内仍比较此快照摘要。
                        if (existingNames.has(name) || created.has(name)) return { ok: false, error: "settings_conflict" };
                        created.set(name, family);
                    }
                    if (edits.some(edit => edit.path.length > 3 && typeof edit.path[1] === "string"
                        && typeof edit.path[2] === "string" && created.get(edit.path[2]) !== edit.path[1]
                        && !Object.hasOwn(record(registry[edit.path[1]]), edit.path[2]))) {
                        return { ok: false, error: "settings_conflict" };
                    }
                    const deleted = edits.filter(edit => edit.path.length === 3 && edit.value === undefined);
                    if (deleted.length > 0) {
                        const document = parseSettingsDocument(snapshot.text, parseOptions());
                        const referencesDeleted = (selection: SettingsSelection | undefined) =>
                            selection !== undefined && deleted.some(({ path }) =>
                                path[1] === selection.family && path[2] === selection.name);
                        if (referencesDeleted(document.selection)) edits.push({ path: ["selection"], value: undefined });
                        if (referencesDeleted(document.gepaReflection)) {
                            edits.push({ path: ["gepa", "reflection"], value: undefined });
                        }
                    }
                    if (desktop || created.size > 0 || deleted.length > 0) {
                        parseSettingsDocument(applySettingsEdits(snapshot.text, edits), parseOptions());
                    }
                } catch (error) {
                    const diagnostics = settingsDiagnostics(error);
                    return { ok: false, error: "settings_invalid", diagnostics };
                }
                const result = await options.writeSettings({
                    expected: input.expected,
                    edits,
                });
                if (result.ok) return { ok: true as const, version: result.version };
                if (result.error === "settings_conflict") {
                    return { ok: false as const, error: "settings_conflict" as const };
                }
                return {
                    ok: false as const,
                    error: "settings_invalid" as const,
                    diagnostics: result.diagnostics.map(item => ({
                        path: item.path === undefined ? `${item.line}:${item.column}` : item.path.join("."),
                        message: item.message,
                    })),
                };
            },
        },
        providerActions: {
            fetchModels: async (input, signal) => {
                const saved = input.name === undefined ? undefined : await readSettingsConnection(input.name);
                const baseURL = input.baseURL ?? saved?.baseURL;
                if (!options.hasProviderFamily(input.family)
                    || (input.baseURL !== undefined && (!options.acceptsEndpointOverride(input.family) || !isAcceptableBaseUrl(input.baseURL)))
                    || (input.family === "openai-compatible" && baseURL === undefined)) {
                    return { ok: false as const, error: "provider_connection_invalid" as const };
                }
                if (input.name !== undefined && (saved === undefined || saved.family !== input.family)) {
                    return { ok: false as const, error: "provider_connection_not_found" as const };
                }
                const apiKey = input.apiKey ?? saved?.apiKey;
                if (apiKey === undefined) return { ok: false as const, error: "provider_connection_invalid" as const };
                try {
                    const models = await options.discover(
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
            test: async (connectionName, signal) => {
                const connection = await readSettingsConnection(connectionName);
                if (connection === undefined) return { ok: false as const, error: "provider_connection_not_found" as const };
                try {
                    const models = await providerModelFetcher.fetchModels({
                        provider: connection.family,
                        apiKey: connection.apiKey,
                        ...(connection.baseURL === undefined ? {} : { baseURL: connection.baseURL }),
                    }, { signal });
                    if (models.length === 0) return { ok: false as const, error: "provider_connection_invalid" as const };
                    return { ok: true as const, modelCount: models.length };
                } catch (error) {
                    return { ok: false as const, error: modelCatalogFailure(error) };
                }
            },
        },
    };
}

/** 把模型目录失败映射为动作端点的稳定失败分类。 */
function modelCatalogFailure(error: unknown): BrowserProviderConnectionTestError {
    const kind = error instanceof ModelCatalogError ? error.kind : undefined;
    if (kind === "authentication") return "model_catalog_authentication";
    if (kind === "permission") return "model_catalog_permission";
    if (kind === "protocol") return "model_catalog_protocol";
    return "model_catalog_unavailable";
}

function settingsDiagnostics(error: unknown): BrowserSettingsDiagnostic[] {
    if (error instanceof SettingsFileError) {
        return error.diagnostics.map(item => ({
            path: item.path === undefined ? `${item.line}:${item.column}` : item.path.join("."),
            message: item.message,
        }));
    }
    if (error instanceof SettingsConfigurationError) return [...error.issues];
    throw error;
}
