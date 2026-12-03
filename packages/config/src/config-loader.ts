import { LLMConfigurationError, type LLMConfig } from "../../llm-core/src/index";
import type { LazyGoalHomePaths } from "./home";
import {
    readSettingsDocument,
    resolveSelectionConfig,
    selectionIdentity,
    toProviderDeclarations,
    type RuntimeModelDeclaration,
    type RuntimeProviderDeclaration,
    type SettingsDocument,
    type SettingsSelection,
} from "./settings-config";

/** 进程级选型覆盖；只影响本次进程，不回写设置文件。 */
export interface CliConfigOverrides {
    /** 连接实例名，即 `providers.<family>.<name>` 中的 `name`。 */
    readonly provider?: string;
    /** 模型标识，必须在目标连接声明的模型内。 */
    readonly model?: string;
    /** 凭据覆盖，必须与连接可解析性一并满足。 */
    readonly apiKey?: string;
    /** 端点覆盖。 */
    readonly baseUrl?: string;
    /** workspace 根覆盖。 */
    readonly workspaceRoot?: string;
    /** 执行模式覆盖。 */
    readonly executionMode?: string;
}

/** 加载设置时可注入的环境、路径与已注册家族。 */
export interface LoadConfigOptions {
    readonly env?: NodeJS.ProcessEnv;
    readonly homePaths?: LazyGoalHomePaths;
    /** 显式设置文件路径；优先于 Home 下的默认位置。 */
    readonly settingsFile?: string;
    readonly cliArgs?: CliConfigOverrides;
    /** 显式选择坐标；优先于文件中的 `selection`，但仍是环境变量之后。 */
    readonly selection?: SettingsSelection;
    /** 组合根已注册的供应商家族。 */
    readonly knownProviderFamilies?: readonly string[];
    /** 端点可覆盖性判定，由适配器注册表提供。 */
    readonly acceptsEndpointOverride?: (family: string) => boolean;
    /**
     * 允许在没有选型的情况下返回配置。
     *
     * @remarks
     * 供按连接与候选模型工作、把选型推迟到首次执行的宿主使用：设置文件只有 `providers`
     * 或完全没有设置文件时返回省略 `llm` 的配置，而不是抛出 {@link LLMConfigurationError}。
     * 显式给出的选型若无法解析仍然失败，不回退。
     */
    readonly allowMissingSelection?: boolean;
}

/**
 * 一次启动解析出的运行配置。
 *
 * @remarks
 * `llm` 是已解析的连接配置；只有允许缺省选型的加载路径才会省略它。`providers` 是不含
 * 凭据的供应商事实，供组合根生成目录来源。未配置的字段整体省略，不以空值伪装成已配置。
 *
 * @example
 * ```ts
 * const config = await loadRuntimeConfig({ cliArgs: { model: "gpt-4o" } });
 * ```
 */
export interface LazyGoalRuntimeConfig {
    /** 已解析的连接配置；只有 `allowMissingSelection` 路径可能省略。 */
    readonly llm?: LLMConfig;
    /**
     * 选型所属的适配器家族；环境变量路径省略。
     *
     * @remarks
     * `llm.provider` 是连接实例名，适配器注册表按家族登记；需要直接构造适配器的调用方
     * 按本字段投影，不自行维护家族清单。
     */
    readonly family?: string;
    /**
     * 本次解析使用的已校验设置文件内容；设置文件路径下无文件时省略。
     *
     * @remarks
     * 含连接凭据，只供持有连接的组合根按选择坐标解析连接使用；不得写入日志、快照或诊断。
     */
    readonly document?: SettingsDocument;
    readonly providers?: readonly RuntimeProviderDeclaration[];
    readonly context?: {
        readonly epochLimitTokens?: number | undefined;
        readonly compactThresholdPercent?: number | undefined;
    };
    readonly tui?: { readonly executionMode: string };
    readonly workspaceRoot?: string;
}

/**
 * 加载运行时配置。
 *
 * @remarks
 * 选型来源只有两处，优先级固定：完整的环境变量组合优先，否则使用设置文件中的 `selection`。
 * 部分环境变量被视为错误而不是静默回退。设置文件的声明校验、选择解析与容量判定全部在加载期完成。
 *
 * @param options - 环境、路径、已注册家族与进程级覆盖。
 * @returns 已解析的运行配置；`allowMissingSelection` 且没有选型时省略 `llm`。
 * @throws SettingsFileError 设置文件语法非法。
 * @throws SettingsConfigurationError 设置文件结构非法。
 * @throws LLMConfigurationError 需要选型才能继续时选型缺失或无法解析。
 * @example
 * ```ts
 * const config = await loadRuntimeConfig({ knownProviderFamilies: ["openai"] });
 * ```
 */
export async function loadRuntimeConfig(options: LoadConfigOptions = {}): Promise<LazyGoalRuntimeConfig> {
    const env = options.env ?? process.env;
    const document = await readSettingsDocument({
        env,
        ...(options.homePaths === undefined ? {} : { homePaths: options.homePaths }),
        ...(options.settingsFile === undefined ? {} : { settingsFile: options.settingsFile }),
        ...(options.knownProviderFamilies === undefined ? {} : { knownProviderFamilies: options.knownProviderFamilies }),
        ...(options.acceptsEndpointOverride === undefined ? {} : { acceptsEndpointOverride: options.acceptsEndpointOverride }),
    });
    const providers = document === undefined ? [] : toProviderDeclarations(document);
    const resolved = resolveSelection(document, options.cliArgs, options.selection);
    const selection = resolved === undefined || options.cliArgs?.model === undefined
        ? resolved
        : { ...resolved, model: options.cliArgs.model };
    const llm = selection === undefined && options.allowMissingSelection === true
        ? undefined
        : selection === undefined || document === undefined
            ? resolveRuntimeLlm(document, options.cliArgs, options.selection)
            : resolveSelectionConfig(document, selection);
    const executionMode = options.cliArgs?.executionMode ?? document?.executionMode;
    const workspaceRoot = options.cliArgs?.workspaceRoot ?? document?.workspaceRoot;
    return {
        ...(llm === undefined ? {} : { llm }),
        ...(selection === undefined ? {} : { family: selection.family }),
        ...(document === undefined ? {} : { document }),
        ...(providers.length === 0 ? {} : { providers }),
        ...(document?.context === undefined ? {} : { context: document.context }),
        ...(executionMode === undefined ? {} : { tui: { executionMode } }),
        ...(workspaceRoot === undefined ? {} : { workspaceRoot }),
    };
}

/**
 * 读取 Context 工作窗口配置。
 *
 * @remarks
 * 只读设置文件的 `context` 小节，不解析凭据；允许在没有可用连接时单独读取。
 *
 * @param options - 环境与路径。
 * @returns `epochLimitTokens` 与 `compactThresholdPercent`；未配置时为 `undefined`。
 * @throws SettingsFileError 设置文件语法非法。
 * @throws SettingsConfigurationError 设置文件结构非法。
 * @example
 * ```ts
 * const context = await loadContextConfig({ homePaths });
 * ```
 */
export async function loadContextConfig(options: LoadConfigOptions = {}): Promise<{
    readonly epochLimitTokens?: number | undefined;
    readonly compactThresholdPercent?: number | undefined;
} | undefined> {
    const document = await readSettingsDocument(withSelectionOptions(options));
    return document?.context;
}

/**
 * 读取 GEPA Reflection 连接。
 *
 * @remarks
 * Reflection 必须由 `gepa.reflection` 显式声明；缺失时失败，不回退到 Working 连接。
 *
 * @param options - 环境与路径。
 * @returns Reflection 连接与它的身份字符串。
 * @throws LLMConfigurationError 未声明 Reflection 或无法解析。
 * @example
 * ```ts
 * const reflection = await loadReflectionRuntimeConfig();
 * ```
 */
export async function loadReflectionRuntimeConfig(options: LoadConfigOptions = {}): Promise<{
    readonly llm: LLMConfig;
    readonly profileName: string;
}> {
    const document = await readSettingsDocument(withSelectionOptions(options));
    if (document?.gepaReflection === undefined) {
        throw new LLMConfigurationError(
            ["gepa", "reflection"],
            "GEPA reflection is not configured; declare gepa.reflection with family, name and model.",
        );
    }
    const reflection = resolveSelectionConfig(document, document.gepaReflection);
    const working = document.selection === undefined
        ? undefined
        : resolveSelectionConfig(document, document.selection);
    if (working !== undefined && working.provider === reflection.provider && working.model === reflection.model) {
        throw new LLMConfigurationError(
            ["gepa", "reflection"],
            "GEPA reflection must use a different connection or model than the working selection; falling back to the working model is not allowed.",
        );
    }
    return {
        llm: reflection,
        profileName: selectionIdentity(document.gepaReflection),
    };
}

/**
 * 一次 GEPA 运行所需的双模型配置。
 *
 * @remarks
 * `workingProfileName` 与 `reflectionProfileName` 是跨语言边界使用的连接身份字符串，
 * 由 family 与实例名组成；两者相等意味着同一次运行没有物理隔离。
 *
 * @example
 * ```ts
 * const configs = await loadGepaModelConfigs();
 * ```
 */
export interface GepaModelConfigs {
    readonly working: LLMConfig;
    readonly reflection: LLMConfig;
    readonly workingProfileName: string;
    readonly reflectionProfileName: string;
}

/**
 * 读取 GEPA 的 Working 与 Reflection 双模型配置。
 *
 * @param options - 环境与路径。
 * @returns 双模型配置与各自的身份字符串。
 * @throws LLMConfigurationError 任一角色无法解析。
 * @example
 * ```ts
 * const configs = await loadGepaModelConfigs({ env });
 * ```
 */
export async function loadGepaModelConfigs(options: LoadConfigOptions = {}): Promise<GepaModelConfigs> {
    const document = await readSettingsDocument(withSelectionOptions(options));
    const working = resolveRuntimeLlm(document, options.cliArgs, options.selection);
    const reflection = await loadReflectionRuntimeConfig(options);
    return {
        working,
        reflection: reflection.llm,
        workingProfileName: workingSelectionIdentity(document, working),
        reflectionProfileName: reflection.profileName,
    };
}

function withSelectionOptions(options: LoadConfigOptions): LoadConfigOptions & { env: NodeJS.ProcessEnv } {
    return {
        ...options,
        env: options.env ?? process.env,
    };
}

function resolveSelection(
    document: SettingsDocument | undefined,
    cliArgs: CliConfigOverrides | undefined,
    selectionOverride?: SettingsSelection,
): SettingsSelection | undefined {
    return selectionOverride ?? selectionFromCli(document, cliArgs) ?? document?.selection;
}

function resolveRuntimeLlm(
    document: SettingsDocument | undefined,
    cliArgs: CliConfigOverrides | undefined,
    selectionOverride?: SettingsSelection,
): LLMConfig {
    const selection = resolveSelection(document, cliArgs, selectionOverride);
    if (selection === undefined || document === undefined) {
        throw new LLMConfigurationError(
            ["provider", "model"],
            "No model selection configured; declare selection in settings.json, or set LLM_PROVIDER, LLM_MODEL and LLM_API_KEY.",
        );
    }
    const effective = cliArgs?.model === undefined ? selection : { ...selection, model: cliArgs.model };
    return applyOverrides(resolveSelectionConfig(document, effective), cliArgs);
}

function selectionFromCli(
    document: SettingsDocument | undefined,
    cliArgs: CliConfigOverrides | undefined,
): SettingsSelection | undefined {
    if (document === undefined || cliArgs?.provider === undefined) return undefined;
    const connection = document.connections.find(candidate => candidate.name === cliArgs.provider);
    if (connection === undefined) {
        throw new LLMConfigurationError(
            ["provider"],
            `Unknown provider connection "${cliArgs.provider}"; declare it under providers.<family>.${cliArgs.provider}.`,
        );
    }
    const model = cliArgs.model ?? document.selection?.model ?? connection.models[0]?.id;
    if (model === undefined) {
        throw new LLMConfigurationError(["model"], `Connection "${cliArgs.provider}" declares no models.`);
    }
    return { family: connection.family, name: connection.name, model };
}

function applyOverrides(config: LLMConfig, cliArgs: CliConfigOverrides | undefined): LLMConfig {
    if (cliArgs === undefined) return config;
    const apiKey = cliArgs.apiKey?.trim();
    const baseURL = cliArgs.baseUrl?.trim();
    return {
        ...config,
        ...(apiKey === undefined || apiKey.length === 0 ? {} : { apiKey }),
        ...(baseURL === undefined || baseURL.length === 0 ? {} : { baseURL }),
    };
}

function workingSelectionIdentity(document: SettingsDocument | undefined, working: LLMConfig): string {
    const selection = document?.selection;
    if (selection !== undefined && selection.model === working.model && selection.name === working.provider) {
        return selectionIdentity(selection);
    }
    return working.provider;
}

export type { RuntimeModelDeclaration, RuntimeProviderDeclaration };
