import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";

import { LLMConfigurationError, type LLMConfig, type LLMRequest } from "../../llm-core/src/index";
import { resolveLazyGoalHomePaths, type LazyGoalHomePaths } from "./home";
import { isAcceptableBaseUrl, isPositiveSafeInteger } from "./provider-rules";
import { parseSettingsText, readSettingsSnapshot } from "./settings-file";

/** 设置文件的默认文件名。 */
export const SETTINGS_FILE_NAME = "settings.json";

const TOP_LEVEL_KEYS = new Set(["$schema", "providers", "selection", "gepa", "context", "executionMode", "workspace"]);
const CONNECTION_KEYS = new Set(["baseUrl", "apiKey", "models", "protocol", "chatGPTPlan"]);
/** Desktop 为套餐账户维护的非敏感目录连接名。 */
export const CHATGPT_PLAN_CONNECTION = "chatgpt-plan";
const MODEL_KEYS = new Set([
    "id", "displayName", "contextWindow", "maxOutputTokens",
    "reasoning", "reasoningEfforts", "vision", "tools", "supportsRequiredToolChoice", "nativeStructuredOutput",
]);
const REASONING_EFFORTS = ["none", "low", "medium", "high", "xhigh", "max"] as const;

/** 判断模型目录或设置文件中的档位能否映射到当前 Run 的请求协议。 */
export function isSettingsReasoningEffort(value: unknown): value is NonNullable<LLMRequest["reasoningEffort"]> {
    return REASONING_EFFORTS.some(effort => effort === value);
}

const SELECTION_KEYS = new Set(["family", "name", "model"]);
const GEPA_KEYS = new Set(["reflection"]);
const CONTEXT_KEYS = new Set(["epochLimitTokens", "compactThresholdPercent"]);
const WORKSPACE_KEYS = new Set(["root"]);

/**
 * 一次模型选择的完整坐标。
 *
 * @remarks
 * `family` 是已注册的适配器家族，`name` 是 `providers.<family>` 下的连接实例名，
 * `model` 是该连接 `models[]` 中的模型标识。三者共同构成下游唯一键，
 * 不允许退化为单独的模型标识。
 *
 * @example
 * ```ts
 * const selection: SettingsSelection = { family: "openai", name: "mistral", model: "deepseek-v4-1-flash-1017" };
 * ```
 */
export interface SettingsSelection {
    /** 已注册的适配器家族。 */
    readonly family: string;
    /** 连接实例名，在同一 family 内唯一，且全局不与其他 family 的实例重名。 */
    readonly name: string;
    /** 该连接声明的模型标识。 */
    readonly model: string;
}

/**
 * 设置文件声明的单个模型事实。
 *
 * @remarks
 * `contextWindowTokens` 必填，压缩触发与预算分配都依赖它；`maxOutputTokens` 缺省表示不发送该参数。
 *
 * @example
 * ```ts
 * const model: SettingsModel = { id: "gpt-4o", displayName: "gpt-4o", contextWindowTokens: 128000 };
 * ```
 */
export interface SettingsModel {
    /** 模型标识，在所属连接内唯一。 */
    readonly id: string;
    /** 展示名；缺省时取 `id`。 */
    readonly displayName: string;
    /** 上下文窗口 Token 容量。 */
    readonly contextWindowTokens: number;
    /** 单次补全最大输出 Token；缺省表示交给服务端默认。 */
    readonly maxOutputTokens?: number | undefined;
    /** 模型是否具备原生推理能力。 */
    readonly reasoning?: boolean | undefined;
    /** 该目录声明的显式推理档位。空列表表示没有可选档位，省略表示目录未提供。 */
    readonly reasoningEfforts?: readonly NonNullable<LLMRequest["reasoningEffort"]>[];
    /** 模型是否接受图像等视觉输入。 */
    readonly vision?: boolean | undefined;
    /** 模型是否支持工具调用。 */
    readonly tools?: boolean | undefined;
    /** 供应商是否接受强制工具选择。 */
    readonly supportsRequiredToolChoice?: boolean | undefined;
    /** 供应商是否原生约束结构化输出。 */
    readonly nativeStructuredOutput?: boolean | undefined;
}

/**
 * 设置文件声明的一个连接实例。
 *
 * @remarks
 * 凭据只存在于本对象与进程内 `LLMConfig`，不得进入 Goal、Trajectory 或诊断输出。
 *
 * @example
 * ```ts
 * const connection: SettingsConnection = {
 *     family: "openai", name: "mistral", apiKey: "sk-...", baseURL: "https://api.mistral.ai/v1", models: [],
 * };
 * ```
 */
export interface SettingsConnection {
    /** 已注册的适配器家族。 */
    readonly family: string;
    /** 连接实例名。 */
    readonly name: string;
    /** API 访问凭据。 */
    readonly apiKey: string;
    /** 端点覆盖；适配器声明是否接受。 */
    readonly baseURL?: string | undefined;
    /** OpenAI 连接可显式启用 Responses；省略时采用家族默认协议。 */
    readonly protocol?: "responses";
    /** 套餐凭据由 Desktop 宿主提供；设置只保存连接与模型目录。 */
    readonly chatGPTPlan?: true;
    /** 该连接声明的模型。 */
    readonly models: readonly SettingsModel[];
}

/** 设置文件中的一处结构问题；`path` 用点号连接，数组下标用数字。 */
export interface SettingsIssue {
    /** 字段路径，例如 `providers.openai.mistral.models[0].contextWindow`。 */
    readonly path: string;
    /** 面向用户的问题描述。 */
    readonly message: string;
}

/**
 * 设置文件结构不合法。
 *
 * @remarks
 * 加载期一次性报告全部问题；`issues` 永不为空。调用方据此定位，不得据错误文本做分支判断。
 */
export class SettingsConfigurationError extends Error {
    readonly code = "INVALID_SETTINGS";

    constructor(readonly issues: readonly SettingsIssue[]) {
        super(`The settings file has ${issues.length} problem(s): ${issues.map(issue => `${issue.path}: ${issue.message}`).join("; ")}`);
        this.name = "SettingsConfigurationError";
    }
}

/**
 * 旧版配置布局仍然存在。
 *
 * @remarks
 * `config.toml`、`profiles/*.toml` 与 `provider-profiles.json` 不再被读取。
 * 加载不会自动迁移或删除它们，也不会静默忽略：缺少 `settings.json` 时直接失败并列出全部旧路径。
 */
export class LegacySettingsLayoutError extends Error {
    readonly code = "LEGACY_SETTINGS_LAYOUT";

    constructor(readonly files: readonly string[], readonly settingsFile: string) {
        super(
            `Legacy configuration is no longer read (${files.join(", ")}). `
            + `Port the values you still need into ${settingsFile}, then delete the legacy files. Nothing was migrated or deleted.`,
        );
        this.name = "LegacySettingsLayoutError";
    }
}

/**
 * 已校验的设置文件内容。
 *
 * @remarks
 * 只含非敏感事实与已解析的选择坐标；凭据保留在 `connections` 内，按需投影到 `LLMConfig`。
 *
 * @example
 * ```ts
 * const document = parseSettingsDocument('{ "providers": {}, "selection": null }');
 * console.log(document.connections.length);
 * ```
 */
export interface SettingsDocument {
    /** 全部连接实例，顺序即声明顺序。 */
    readonly connections: readonly SettingsConnection[];
    /** 默认选择；缺省表示只有环境变量能提供选型。 */
    readonly selection?: SettingsSelection | undefined;
    /** GEPA Reflection 选择；缺省表示未配置反射模型。 */
    readonly gepaReflection?: SettingsSelection | undefined;
    /** Context 工作窗口覆盖。 */
    readonly context?: {
        readonly epochLimitTokens?: number | undefined;
        readonly compactThresholdPercent?: number | undefined;
    } | undefined;
    /** 执行模式覆盖。 */
    readonly executionMode?: string | undefined;
    /** workspace 根覆盖。 */
    readonly workspaceRoot?: string | undefined;
}

/** 配置声明的单个模型事实投影；`maxOutputTokens` 缺省表示不发送该参数。 */
export interface RuntimeModelDeclaration {
    readonly id: string;
    readonly displayName: string;
    readonly contextWindowTokens: number;
    readonly maxOutputTokens?: number | undefined;
    readonly reasoning?: boolean | undefined;
    /** 该目录声明的显式推理档位。空列表表示没有可选档位，省略表示目录未提供。 */
    readonly reasoningEfforts?: readonly NonNullable<LLMRequest["reasoningEffort"]>[];
    readonly vision?: boolean | undefined;
    readonly tools?: boolean | undefined;
    readonly supportsRequiredToolChoice?: boolean | undefined;
    readonly nativeStructuredOutput?: boolean | undefined;
}

/** 配置声明的供应商事实；凭据只保留在已解析的 `llm` 连接中。 */
export interface RuntimeProviderDeclaration {
    /** 连接实例标识，即 `providers.<family>.<name>` 中的 `name`。 */
    readonly provider: string;
    /** 适配器家族，即 `providers.<family>.<name>` 中的 `family`。 */
    readonly family: string;
    /** 端点覆盖；省略时由适配器使用默认端点。 */
    readonly baseURL?: string | undefined;
    /** 连接显式选择的 OpenAI 执行协议，传给目录与运行时装配。 */
    readonly protocol?: "responses";
    /** 此目录来自已授权 ChatGPT 套餐，执行时由宿主提供令牌。 */
    readonly chatGPTPlan?: true;
    /** 该供应商声明的模型列表。 */
    readonly models: readonly RuntimeModelDeclaration[];
}

/** 解析设置文件文本为已校验文档。 */
export interface ParseSettingsOptions {
    /** 组合根已注册的供应商家族；省略时不校验家族是否已注册。 */
    readonly knownProviderFamilies?: readonly string[] | undefined;
    /**
     * 判定家族是否接受连接级端点覆盖；省略时不校验是否允许覆盖。
     *
     * @remarks
     * 事实来自适配器注册表，配置解析不维护第二份供应商清单。
     */
    readonly acceptsEndpointOverride?: ((family: string) => boolean) | undefined;
}

/**
 * 解析并校验设置文件文本。
 *
 * @remarks
 * 语法错误由 `parseSettingsText` 抛出并带行列；结构错误汇总为 `SettingsConfigurationError`。
 * 未知字段、容量关系、同连接内重复模型标识、跨 family 重复实例名与引用完整性都在此判定，
 * 不把校验推迟到首次模型调用。
 *
 * @param text - 设置文件原始文本。
 * @param options - 已注册家族集合。
 * @returns 已校验文档。
 * @throws SettingsFileError 语法非法。
 * @throws SettingsConfigurationError 结构非法。
 * @example
 * ```ts
 * const document = parseSettingsDocument(text, { knownProviderFamilies: ["openai", "anthropic"] });
 * ```
 */
export function parseSettingsDocument(text: string, options: ParseSettingsOptions = {}): SettingsDocument {
    const raw = parseSettingsText(text);
    const issues: SettingsIssue[] = [];
    reportUnknownKeys(raw, TOP_LEVEL_KEYS, "", issues);

    const connections = parseConnections(raw.providers, options, issues);
    const selection = parseSelection(raw.selection, "selection", connections, issues);
    const gepaReflection = parseGepa(raw.gepa, connections, issues);
    const context = parseContext(raw.context, issues);
    const executionMode = parseOptionalString(raw.executionMode, "executionMode", issues);
    const workspaceRoot = parseWorkspace(raw.workspace, issues);

    if (issues.length > 0) throw new SettingsConfigurationError(issues);
    return {
        connections,
        ...(selection === undefined ? {} : { selection }),
        ...(gepaReflection === undefined ? {} : { gepaReflection }),
        ...(context === undefined ? {} : { context }),
        ...(executionMode === undefined ? {} : { executionMode }),
        ...(workspaceRoot === undefined ? {} : { workspaceRoot }),
    };
}

/**
 * 读取并解析 Home 下的设置文件。
 *
 * @param options - 环境、路径与已注册家族集合。
 * @returns 已校验文档；文件不存在时为 `undefined`。
 * @throws SettingsFileError 语法非法。
 * @throws SettingsConfigurationError 结构非法。
 * @example
 * ```ts
 * const document = await readSettingsDocument({ knownProviderFamilies: ["openai"] });
 * ```
 */
export async function readSettingsDocument(options: LoadSettingsOptions = {}): Promise<SettingsDocument | undefined> {
    const homePaths = options.homePaths ?? resolveLazyGoalHomePaths(options.env);
    const file = options.settingsFile ?? join(homePaths.homeDirectory, SETTINGS_FILE_NAME);
    const snapshot = await readSettingsSnapshot(file);
    if (snapshot === undefined) {
        const legacy = await findLegacyConfiguration(homePaths);
        if (legacy.length > 0) throw new LegacySettingsLayoutError(legacy, file);
        return undefined;
    }
    return parseSettingsDocument(snapshot.text, {
        ...(options.knownProviderFamilies === undefined
            ? {}
            : { knownProviderFamilies: options.knownProviderFamilies }),
        ...(options.acceptsEndpointOverride === undefined
            ? {}
            : { acceptsEndpointOverride: options.acceptsEndpointOverride }),
    });
}

/** 读取设置文件的解析选项。 */
export interface LoadSettingsOptions extends ParseSettingsOptions {
    /** 环境对象；用于解析 LazyGoal Home。 */
    readonly env?: NodeJS.ProcessEnv;
    /** 已解析的 Home 路径；优先于 `env`。 */
    readonly homePaths?: LazyGoalHomePaths;
    /** 显式设置文件路径；优先于 Home 下的默认位置。 */
    readonly settingsFile?: string;
}

/**
 * 按选择坐标投影出可执行的连接配置。
 *
 * @param document - 已校验文档。
 * @param selection - 目标选择坐标；必须能在文档中解析。
 * @returns 携带凭据、端点与模型事实的连接配置。
 * @throws LLMConfigurationError 选择无法解析。
 * @example
 * ```ts
 * const llm = resolveSelectionConfig(document, document.selection!);
 * ```
 */
export function resolveSelectionConfig(document: SettingsDocument, selection: SettingsSelection): LLMConfig {
    const connection = document.connections.find(candidate => candidate.family === selection.family && candidate.name === selection.name);
    if (connection === undefined) {
        throw new LLMConfigurationError(
            ["selection"],
            `Unknown provider connection "${selection.family}/${selection.name}"; declare it under providers.${selection.family}.${selection.name}.`,
        );
    }
    const model = connection.models.find(candidate => candidate.id === selection.model);
    if (model === undefined) {
        throw new LLMConfigurationError(
            ["selection"],
            `Provider connection "${selection.family}/${selection.name}" does not declare model "${selection.model}".`,
        );
    }
    return {
        provider: connection.name,
        apiKey: connection.apiKey,
        model: model.id,
        ...(connection.protocol === undefined ? {} : { protocol: connection.protocol }),
        ...(connection.baseURL === undefined ? {} : { baseURL: connection.baseURL }),
        contextWindowTokens: model.contextWindowTokens,
        ...(model.maxOutputTokens === undefined ? {} : { maxOutputTokens: model.maxOutputTokens }),
        ...(model.reasoning === undefined ? {} : { reasoning: model.reasoning }),
        ...(model.reasoningEfforts === undefined ? {} : { reasoningEfforts: model.reasoningEfforts }),
        ...(model.vision === undefined ? {} : { vision: model.vision }),
        ...(model.supportsRequiredToolChoice === undefined ? {} : { supportsRequiredToolChoice: model.supportsRequiredToolChoice }),
        ...(model.nativeStructuredOutput === undefined ? {} : { nativeStructuredOutput: model.nativeStructuredOutput }),
    };
}

/**
 * 把连接声明投影为目录来源可用的供应商事实。
 *
 * @param document - 已校验文档。
 * @returns 不含凭据与端点的供应商声明。
 * @example
 * ```ts
 * const declarations = toProviderDeclarations(document);
 * ```
 */
export function toProviderDeclarations(document: SettingsDocument): readonly RuntimeProviderDeclaration[] {
    return document.connections.map(connection => ({
        provider: connection.name,
        family: connection.family,
        ...(connection.baseURL === undefined ? {} : { baseURL: connection.baseURL }),
        ...(connection.protocol === undefined ? {} : { protocol: connection.protocol }),
        ...(connection.chatGPTPlan === undefined ? {} : { chatGPTPlan: connection.chatGPTPlan }),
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
}

/**
 * 生成跨边界可比较的连接标识。
 *
 * @remarks
 * 只由 family 与实例名组成，不含凭据；与模型标识组合后构成消费方身份。
 *
 * @param selection - 选择坐标。
 * @returns 形如 `openai/mistral` 的稳定标识。
 * @example
 * ```ts
 * const id = selectionIdentity({ family: "openai", name: "mistral", model: "m" });
 * ```
 */
export function selectionIdentity(selection: SettingsSelection): string {
    return `${selection.family}/${selection.name}`;
}

function parseConnections(value: unknown, options: ParseSettingsOptions, issues: SettingsIssue[]): SettingsConnection[] {
    if (value === undefined) return [];
    if (!isRecord(value)) {
        issues.push({ path: "providers", message: "must be an object" });
        return [];
    }
    const known = options.knownProviderFamilies;
    const connections: SettingsConnection[] = [];
    const seenNames = new Map<string, string>();
    for (const [family, entries] of Object.entries(value)) {
        if (known !== undefined && !known.includes(family)) {
            issues.push({
                path: `providers.${family}`,
                message: `unknown provider family; registered families: ${known.length === 0 ? "(none)" : known.join(", ")}`,
            });
            continue;
        }
        if (!isRecord(entries)) {
            issues.push({ path: `providers.${family}`, message: "must be an object keyed by connection name" });
            continue;
        }
        for (const [name, entry] of Object.entries(entries)) {
            const path = `providers.${family}.${name}`;
            const existing = seenNames.get(name);
            if (existing !== undefined) {
                issues.push({ path, message: `connection name "${name}" is already used by ${existing}` });
                continue;
            }
            seenNames.set(name, family);
            const connection = parseConnection(family, name, entry, path, options, issues);
            if (connection !== undefined) connections.push(connection);
        }
    }
    return connections;
}

function parseConnection(
    family: string,
    name: string,
    value: unknown,
    path: string,
    options: ParseSettingsOptions,
    issues: SettingsIssue[],
): SettingsConnection | undefined {
    if (!isRecord(value)) {
        issues.push({ path, message: "must be an object" });
        return undefined;
    }
    reportUnknownKeys(value, CONNECTION_KEYS, path, issues);
    const apiKey = value.apiKey;
    const chatGPTPlan = value.chatGPTPlan === true && family === "openai" && name === CHATGPT_PLAN_CONNECTION;
    if (chatGPTPlan && apiKey !== undefined) {
        issues.push({ path: `${path}.apiKey`, message: "ChatGPT plan credentials are stored outside settings" });
    } else if (!chatGPTPlan && (typeof apiKey !== "string" || apiKey.trim().length === 0)) {
        issues.push({ path: `${path}.apiKey`, message: "must be a non-empty string" });
    }
    if (value.chatGPTPlan !== undefined && (!chatGPTPlan || value.baseUrl !== undefined || value.protocol !== "responses")) {
        issues.push({ path: `${path}.chatGPTPlan`, message: "must use the managed OpenAI Responses connection" });
    }
    const baseURL = value.baseUrl;
    const protocol = value.protocol;
    if (protocol !== undefined && (family !== "openai" || protocol !== "responses")) {
        issues.push({ path: `${path}.protocol`, message: 'only OpenAI connections support the "responses" override' });
    }
    const acceptsOverride = options.acceptsEndpointOverride?.(family) ?? true;
    if (baseURL !== undefined) {
        if (!acceptsOverride) {
            issues.push({ path: `${path}.baseUrl`, message: `family "${family}" does not accept an endpoint override` });
        } else if (typeof baseURL !== "string" || !isAcceptableBaseUrl(baseURL)) {
            issues.push({ path: `${path}.baseUrl`, message: "must be an HTTP(S) URL without credentials, query or fragment" });
        }
    }
    const models = parseModels(value.models, `${path}.models`, issues);
    if (!chatGPTPlan && (typeof apiKey !== "string" || apiKey.trim().length === 0)) return undefined;
    if (baseURL !== undefined && (typeof baseURL !== "string" || !isAcceptableBaseUrl(baseURL))) return undefined;
    return {
        family,
        name,
        apiKey: typeof apiKey === "string" ? apiKey.trim() : "",
        ...(chatGPTPlan ? { chatGPTPlan: true } : {}),
        ...(typeof baseURL === "string" ? { baseURL } : {}),
        ...(family === "openai" && protocol === "responses" ? { protocol } : {}),
        models,
    };
}

function parseModels(value: unknown, path: string, issues: SettingsIssue[]): readonly SettingsModel[] {
    if (value === undefined) return [];
    if (!Array.isArray(value)) {
        issues.push({ path, message: "must be an array" });
        return [];
    }
    const models: SettingsModel[] = [];
    const seen = new Set<string>();
    value.forEach((entry, index) => {
        const entryPath = `${path}[${index}]`;
        if (!isRecord(entry)) {
            issues.push({ path: entryPath, message: "must be an object" });
            return;
        }
        reportUnknownKeys(entry, MODEL_KEYS, entryPath, issues);
        const id = entry.id;
        if (typeof id !== "string" || id.trim().length === 0) {
            issues.push({ path: `${entryPath}.id`, message: "must be a non-empty string" });
            return;
        }
        if (seen.has(id)) {
            issues.push({ path: `${entryPath}.id`, message: `duplicate model id "${id}" in this connection` });
            return;
        }
        seen.add(id);
        const contextWindow = entry.contextWindow;
        if (typeof contextWindow !== "number" || !isPositiveSafeInteger(contextWindow)) {
            issues.push({ path: `${entryPath}.contextWindow`, message: "must be a positive safe integer" });
            return;
        }
        const maxOutput = entry.maxOutputTokens;
        if (maxOutput !== undefined && (typeof maxOutput !== "number" || !isPositiveSafeInteger(maxOutput))) {
            issues.push({ path: `${entryPath}.maxOutputTokens`, message: "must be a positive safe integer" });
            return;
        }
        if (typeof maxOutput === "number" && maxOutput >= contextWindow) {
            issues.push({ path: `${entryPath}.maxOutputTokens`, message: "must be less than contextWindow" });
            return;
        }
        const efforts = entry.reasoningEfforts;
        if (efforts !== undefined && (!Array.isArray(efforts) || !efforts.every(isSettingsReasoningEffort))) {
            issues.push({ path: `${entryPath}.reasoningEfforts`, message: "must contain only supported reasoning efforts" });
            return;
        }
        const flags = ["reasoning", "vision", "tools", "supportsRequiredToolChoice", "nativeStructuredOutput"] as const;
        const booleans: Partial<Record<typeof flags[number], boolean>> = {};
        for (const flag of flags) {
            const raw = entry[flag];
            if (raw === undefined) continue;
            if (typeof raw !== "boolean") {
                issues.push({ path: `${entryPath}.${flag}`, message: "must be a boolean" });
                return;
            }
            booleans[flag] = raw;
        }
        const displayName = entry.displayName;
        if (displayName !== undefined && (typeof displayName !== "string" || displayName.trim().length === 0)) {
            issues.push({ path: `${entryPath}.displayName`, message: "must be a non-empty string" });
            return;
        }
        models.push({
            id,
            displayName: typeof displayName === "string" ? displayName.trim() : id,
            contextWindowTokens: contextWindow,
            ...(typeof maxOutput === "number" ? { maxOutputTokens: maxOutput } : {}),
            ...(efforts === undefined ? {} : { reasoningEfforts: [...new Set(efforts)] }),
            ...booleans,
        });
    });
    return models;
}

function parseSelection(value: unknown, path: string, connections: readonly SettingsConnection[], issues: SettingsIssue[]): SettingsSelection | undefined {
    if (value === undefined) return undefined;
    if (!isRecord(value)) {
        issues.push({ path, message: "must be an object" });
        return undefined;
    }
    reportUnknownKeys(value, SELECTION_KEYS, path, issues);
    const fields = ["family", "name", "model"] as const;
    for (const field of fields) {
        const raw = value[field];
        if (typeof raw !== "string" || raw.trim().length === 0) {
            issues.push({ path: `${path}.${field}`, message: "must be a non-empty string" });
        }
    }
    const { family, name, model } = value;
    if (typeof family !== "string" || typeof name !== "string" || typeof model !== "string") return undefined;
    const connection = connections.find(candidate => candidate.family === family && candidate.name === name);
    if (connection === undefined) {
        issues.push({ path, message: `references an undeclared connection "${family}/${name}"` });
        return undefined;
    }
    if (!connection.models.some(candidate => candidate.id === model)) {
        issues.push({ path: `${path}.model`, message: `connection "${family}/${name}" does not declare model "${model}"` });
        return undefined;
    }
    return { family, name, model };
}

function parseGepa(value: unknown, connections: readonly SettingsConnection[], issues: SettingsIssue[]): SettingsSelection | undefined {
    if (value === undefined) return undefined;
    if (!isRecord(value)) {
        issues.push({ path: "gepa", message: "must be an object" });
        return undefined;
    }
    reportUnknownKeys(value, GEPA_KEYS, "gepa", issues);
    if (value.reflection === undefined) return undefined;
    return parseSelection(value.reflection, "gepa.reflection", connections, issues);
}

function parseContext(value: unknown, issues: SettingsIssue[]): SettingsDocument["context"] {
    if (value === undefined) return undefined;
    if (!isRecord(value)) {
        issues.push({ path: "context", message: "must be an object" });
        return undefined;
    }
    reportUnknownKeys(value, CONTEXT_KEYS, "context", issues);
    const epoch = value.epochLimitTokens;
    if (epoch !== undefined && (typeof epoch !== "number" || !isPositiveSafeInteger(epoch))) {
        issues.push({ path: "context.epochLimitTokens", message: "must be a positive safe integer" });
    }
    const threshold = value.compactThresholdPercent;
    if (threshold !== undefined && (typeof threshold !== "number" || !Number.isSafeInteger(threshold) || threshold < 1 || threshold > 99)) {
        issues.push({ path: "context.compactThresholdPercent", message: "must be an integer between 1 and 99" });
    }
    if (typeof epoch !== "number" || (threshold !== undefined && typeof threshold !== "number")) return undefined;
    return {
        ...(typeof epoch === "number" ? { epochLimitTokens: epoch } : {}),
        ...(typeof threshold === "number" ? { compactThresholdPercent: threshold } : {}),
    };
}

function parseWorkspace(value: unknown, issues: SettingsIssue[]): string | undefined {
    if (value === undefined) return undefined;
    if (!isRecord(value)) {
        issues.push({ path: "workspace", message: "must be an object" });
        return undefined;
    }
    reportUnknownKeys(value, WORKSPACE_KEYS, "workspace", issues);
    return parseOptionalString(value.root, "workspace.root", issues);
}

function parseOptionalString(value: unknown, path: string, issues: SettingsIssue[]): string | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== "string" || value.trim().length === 0) {
        issues.push({ path, message: "must be a non-empty string" });
        return undefined;
    }
    return value.trim();
}

function reportUnknownKeys(value: Record<string, unknown>, allowed: ReadonlySet<string>, prefix: string, issues: SettingsIssue[]): void {
    for (const key of Object.keys(value)) {
        if (allowed.has(key)) continue;
        issues.push({ path: prefix.length === 0 ? key : `${prefix}.${key}`, message: "unknown field" });
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 列出现存但不再被读取的旧配置路径。
 *
 * @param homePaths - 已解析的 Home 路径。
 * @returns 排序后的绝对路径；没有旧配置时为空数组。
 */
async function findLegacyConfiguration(homePaths: LazyGoalHomePaths): Promise<readonly string[]> {
    const found = [
        join(homePaths.homeDirectory, "config.toml"),
        join(homePaths.homeDirectory, "provider-profiles.json"),
    ].filter(candidate => existsSync(candidate));
    const profilesDirectory = join(homePaths.homeDirectory, "profiles");
    try {
        const entries = await readdir(profilesDirectory, { withFileTypes: true });
        for (const entry of entries) {
            if (entry.isFile() && entry.name.endsWith(".toml")) found.push(join(profilesDirectory, entry.name));
        }
    } catch {
        // 目录不存在即没有旧 Profile；不创建目录。
    }
    return found.sort();
}
