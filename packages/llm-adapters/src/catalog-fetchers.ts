import {
    ModelCatalogError,
    type LLMReasoningEffort,
    type ModelDiscoveryConnection,
    type ProviderModel,
} from "../../llm-core/src/index";
import { CHAT_COMPLETIONS_PROTOCOL, OPENAI_RESPONSES_PROTOCOL } from "./protocols";

type ExecuteCatalogRequest = (url: string, headers: Record<string, string>) => Promise<unknown>;

type ProviderCatalogHandler = (
    fetcher: DefaultProviderModelFetcher,
    config: ModelDiscoveryConnection,
    executeRequest: ExecuteCatalogRequest,
) => Promise<readonly ProviderModel[]>;

/**
 * 七类 Provider 在线模型列表拉取器的默认实现。
 *
 * @remarks
 * 支持 OpenAI、Google、Anthropic、OpenRouter、DeepSeek、openai-compatible 和 opencode-go。
 * 负责各 Provider 的端点 URL 适配、认证头拼装、Google/Anthropic 分页遍历、
 * 共享超时（默认 5000ms）与外部取消控制，并将网络、HTTP 状态与协议异常分类映射为脱敏的 `ModelCatalogError`。
 *
 * @example
 * ```ts
 * const fetcher = new DefaultProviderModelFetcher();
 * const models = await fetcher.fetchModels(config);
 * ```
 */
export class DefaultProviderModelFetcher {
    /**
     * @param defaultTimeoutMs - 单次查询总操作超时（毫秒），多页分页共享此超时预算。
     */
    constructor(
        private readonly defaultTimeoutMs: number = 5000,
    ) {}

    /**
     * 拉取指定 Provider 在线模型原始列表。
     *
     * @param config - 当前 LLM 配置，包含 provider、apiKey 及可能的 baseURL。
     * @param options - 包含可选外部取消信号与用于测试的 fetch 实现。
     * @returns 原始模型信息数组。
     * @throws ModelCatalogError 当认证失败、权限不足、端点不支持、服务不可用、超时、取消或协议非法时抛出。
     *
     * @example
     * ```ts
     * const fetcher = new DefaultProviderModelFetcher();
     * const rawList = await fetcher.fetchModels(config, { signal: AbortSignal.timeout(3000) });
     * ```
     */
    public async fetchModels<Connection extends ModelDiscoveryConnection>(
        config: Connection,
        options?: { readonly signal?: AbortSignal | undefined; readonly fetch?: typeof fetch | undefined },
    ): Promise<readonly ProviderModel[]> {
        const externalSignal = options?.signal;
        if (externalSignal?.aborted) {
            throw new ModelCatalogError("cancelled", "Model catalog request was cancelled.");
        }

        const timeoutMs = this.defaultTimeoutMs;
        const internalController = new AbortController();
        let didTimeout = false;
        const timer = setTimeout(() => {
            didTimeout = true;
            internalController.abort();
        }, timeoutMs);

        const onExternalAbort = () => {
            internalController.abort();
        };
        externalSignal?.addEventListener("abort", onExternalAbort, { once: true });

        const budget: RequestBudget = {
            provider: config.provider,
            timeoutMs,
            fetchImpl: options?.fetch ?? fetch,
            externalSignal,
            internalSignal: internalController.signal,
            didTimeout: () => didTimeout,
        };
        const executeRequest: ExecuteCatalogRequest = (url, headers) =>
            executeCatalogJsonGet(url, headers, budget);

        try {
            const handler = DefaultProviderModelFetcher.providerHandlers[config.provider];
            if (handler === undefined) {
                throw new ModelCatalogError("unsupported", `Unsupported provider: ${config.provider}`);
            }
            return await handler(this, config, executeRequest);
        } finally {
            clearTimeout(timer);
            externalSignal?.removeEventListener("abort", onExternalAbort);
        }
    }

    private static readonly providerHandlers: Readonly<Record<string, ProviderCatalogHandler>> = {
        openai: (fetcher, config, exec) => fetcher.fetchOpenAi(config, exec),
        google: (fetcher, config, exec) => fetcher.fetchGoogle(config, exec),
        anthropic: (fetcher, config, exec) => fetcher.fetchAnthropic(config, exec),
        openrouter: (fetcher, config, exec) => fetcher.fetchOpenRouter(config, exec),
        deepseek: (fetcher, config, exec) => fetcher.fetchDeepSeek(config, exec),
        "openai-compatible": (fetcher, config, exec) => fetcher.fetchOpenAiCompatible(config, exec),
        "opencode-go": (fetcher, config, exec) => fetcher.fetchOpenCodeGo(config, exec),
    };

    private async fetchOpenAi(
        config: ModelDiscoveryConnection,
        executeRequest: ExecuteCatalogRequest,
    ): Promise<readonly ProviderModel[]> {
        const rawBase = (config.provider === "openai" && config.baseURL) ? config.baseURL : "https://api.openai.com/v1";
        const baseURL = rawBase.replace(/\/$/, "");
        const url = `${baseURL}/models`;
        const headers: Record<string, string> = {
            Authorization: `Bearer ${config.apiKey}`,
        };
        return this.parseOpenAiModelList(await executeRequest(url, headers), { provider: "openai" });
    }

    private async fetchGoogle(
        config: ModelDiscoveryConnection,
        executeRequest: ExecuteCatalogRequest,
    ): Promise<readonly ProviderModel[]> {
        const rawBase = (config.provider === "google" && config.baseURL) ? config.baseURL : "https://generativelanguage.googleapis.com/v1beta";
        const baseURL = rawBase.replace(/\/$/, "");
        const headers: Record<string, string> = {
            "x-goog-api-key": config.apiKey,
        };
        const models: ProviderModel[] = [];
        const seenPageTokens = new Set<string>();
        let currentPageToken: string | undefined = undefined;

        while (true) {
            const url = new URL(`${baseURL}/models`);
            if (currentPageToken !== undefined) {
                url.searchParams.set("pageToken", currentPageToken);
            }
            const record = asRecord(await executeRequest(url.toString(), headers));
            if (record === undefined || !Array.isArray(record.models)) {
                throw new ModelCatalogError("protocol", 'Provider "google" returned malformed models response.');
            }
            models.push(...record.models.map(parseGoogleModelItem));

            const nextToken = readNextGooglePageToken(record, currentPageToken, seenPageTokens);
            if (nextToken === undefined) {
                break;
            }
            seenPageTokens.add(nextToken);
            currentPageToken = nextToken;
        }

        return models;
    }

    private async fetchAnthropic(
        config: ModelDiscoveryConnection,
        executeRequest: ExecuteCatalogRequest,
    ): Promise<readonly ProviderModel[]> {
        const headers: Record<string, string> = {
            "x-api-key": config.apiKey,
            "anthropic-version": "2023-06-01",
        };
        const models: ProviderModel[] = [];
        const seenCursors = new Set<string>();
        let currentCursor: string | undefined = undefined;

        while (true) {
            const url = new URL("https://api.anthropic.com/v1/models");
            if (currentCursor !== undefined) {
                url.searchParams.set("after_id", currentCursor);
            }
            const record = asRecord(await executeRequest(url.toString(), headers));
            if (record === undefined || !Array.isArray(record.data)) {
                throw new ModelCatalogError("protocol", 'Provider "anthropic" returned malformed models response.');
            }
            models.push(...record.data.map(parseAnthropicModelItem));

            if (record.has_more !== true) {
                break;
            }
            const lastId = readNonEmptyString(record.last_id);
            if (lastId === undefined || seenCursors.has(lastId) || lastId === currentCursor) {
                throw new ModelCatalogError("protocol", 'Provider "anthropic" returned non-advancing cursor.');
            }
            seenCursors.add(lastId);
            currentCursor = lastId;
        }

        return models;
    }

    private async fetchOpenRouter(
        config: ModelDiscoveryConnection,
        executeRequest: ExecuteCatalogRequest,
    ): Promise<readonly ProviderModel[]> {
        const url = "https://openrouter.ai/api/v1/models";
        const headers: Record<string, string> = {
            Authorization: `Bearer ${config.apiKey}`,
        };
        const record = asRecord(await executeRequest(url, headers));
        if (record === undefined || !Array.isArray(record.data)) {
            throw new ModelCatalogError("protocol", 'Provider "openrouter" returned malformed models response.');
        }
        return record.data.map(parseOpenRouterModelItem);
    }

    private async fetchDeepSeek(
        config: ModelDiscoveryConnection,
        executeRequest: ExecuteCatalogRequest,
    ): Promise<readonly ProviderModel[]> {
        const url = "https://api.deepseek.com/models";
        const headers: Record<string, string> = {
            Authorization: `Bearer ${config.apiKey}`,
        };
        return this.parseOpenAiModelList(await executeRequest(url, headers), { provider: "deepseek" });
    }

    private async fetchOpenCodeGo(
        config: ModelDiscoveryConnection,
        executeRequest: ExecuteCatalogRequest,
    ): Promise<readonly ProviderModel[]> {
        const url = "https://opencode.ai/inference/go/v1/models";
        const headers: Record<string, string> = {
            Authorization: `Bearer ${config.apiKey}`,
        };
        const record = asRecord(await executeRequest(url, headers));
        if (!Array.isArray(record?.data)) {
            throw new ModelCatalogError("protocol", 'Provider "opencode-go" returned malformed models response.');
        }
        return record.data.map(parseOpenCodeGoModelItem);
    }

    private async fetchOpenAiCompatible(
        config: ModelDiscoveryConnection,
        executeRequest: ExecuteCatalogRequest,
    ): Promise<readonly ProviderModel[]> {
        const baseURL = (config as { baseURL: string }).baseURL.replace(/\/$/, "");
        const url = `${baseURL}/models`;
        const headers: Record<string, string> = {};
        if (config.apiKey && config.apiKey.trim()) {
            headers["Authorization"] = `Bearer ${config.apiKey.trim()}`;
        }
        return this.parseOpenAiModelList(await executeRequest(url, headers), {
            provider: "openai-compatible",
            acceptModelsKey: true,
            allowStringItems: true,
        });
    }

    /**
     * 解析 OpenAI 风格的模型列表，并提取可选的统一元数据。
     *
     * @remarks
     * 供 `openai`、`deepseek` 与 `openai-compatible` 三个同形端点共用。
     * 必需事实只有 `id`；`name`、`max_context_length` 与 `capabilities` 中的聊天、工具、推理、视觉标记
     * 在类型合法时提取，缺失或非法时省略，不猜测。Google/Anthropic/OpenRouter 的形状与分页不同，不适用此解析。
     *
     * @param json - 已反序列化的响应体。
     * @param options - Provider 名称与形状开关：`acceptModelsKey` 允许顶层 `models` 数组，
     *   `allowStringItems` 允许数组元素本身为字符串。
     * @returns 已提取的模型事实。
     * @throws ModelCatalogError 响应或必需 id 不合法时抛出 `protocol` 错误。
     */
    private parseOpenAiModelList(
        json: unknown,
        options: { readonly provider: string; readonly acceptModelsKey?: boolean | undefined; readonly allowStringItems?: boolean | undefined },
    ): readonly ProviderModel[] {
        const record = asRecord(json);
        const rawList = Array.isArray(record?.data)
            ? record.data
            : options.acceptModelsKey === true && Array.isArray(record?.models)
                ? record.models
                : null;
        if (rawList === null) {
            throw new ModelCatalogError("protocol", `Provider "${options.provider}" returned malformed models response.`);
        }
        const allowStringItems = options.allowStringItems === true;
        return rawList.map((item) => parseOpenAiModelItem(item, options.provider, allowStringItems));
    }
}

interface RequestBudget {
    readonly provider: string;
    readonly timeoutMs: number;
    readonly fetchImpl: typeof fetch;
    readonly externalSignal: AbortSignal | undefined;
    readonly internalSignal: AbortSignal;
    readonly didTimeout: () => boolean;
}

function mapHttpStatusToCatalogError(provider: string, status: number): ModelCatalogError {
    if (status === 401) {
        return new ModelCatalogError("authentication", `Provider "${provider}" authentication failed.`, 401);
    }
    if (status === 403) {
        return new ModelCatalogError("permission", `Provider "${provider}" permission denied.`, 403);
    }
    if (status === 404 || status === 405 || status === 501) {
        return new ModelCatalogError("unsupported", `Provider "${provider}" models endpoint is unsupported.`, status);
    }
    if (status >= 500 && status <= 599) {
        return new ModelCatalogError("unavailable", `Provider "${provider}" service is temporarily unavailable.`, status);
    }
    return new ModelCatalogError("protocol", `Provider "${provider}" returned HTTP status ${status}.`, status);
}

function classifyFetchFailure(error: unknown, budget: RequestBudget): ModelCatalogError {
    if (error instanceof ModelCatalogError) {
        return error;
    }
    if (budget.externalSignal?.aborted) {
        return new ModelCatalogError("cancelled", "Model catalog request was cancelled.");
    }
    if (budget.didTimeout()) {
        return new ModelCatalogError("timeout", `Provider "${budget.provider}" request timed out after ${budget.timeoutMs}ms.`);
    }
    if (budget.internalSignal.aborted) {
        return new ModelCatalogError("cancelled", "Model catalog request was cancelled.");
    }
    return new ModelCatalogError("unavailable", `Provider "${budget.provider}" network request failed.`);
}

async function executeCatalogJsonGet(
    url: string,
    headers: Record<string, string>,
    budget: RequestBudget,
): Promise<unknown> {
    if (budget.externalSignal?.aborted) {
        throw new ModelCatalogError("cancelled", "Model catalog request was cancelled.");
    }
    if (budget.didTimeout()) {
        throw new ModelCatalogError("timeout", `Provider "${budget.provider}" request timed out after ${budget.timeoutMs}ms.`);
    }

    let res: Response;
    try {
        res = await budget.fetchImpl(url, {
            method: "GET",
            headers,
            signal: budget.internalSignal,
        });
    } catch (err: unknown) {
        throw classifyFetchFailure(err, budget);
    }

    if (!res.ok) {
        throw mapHttpStatusToCatalogError(budget.provider, res.status);
    }

    try {
        return await res.json();
    } catch {
        throw new ModelCatalogError("protocol", `Provider "${budget.provider}" returned invalid JSON.`);
    }
}

type OptionalProviderModelFields = {
    readonly [K in keyof Omit<ProviderModel, "id">]?: Omit<ProviderModel, "id">[K] | undefined;
} & {
    readonly supportedGenerationMethods?: readonly string[] | undefined;
};

/** 过滤值为 undefined 的可选字段，组装规范化的 ProviderModel。 */
function buildProviderModel(id: string, fields: OptionalProviderModelFields): ProviderModel {
    const definedEntries = Object.entries(fields).filter(([, value]) => value !== undefined);
    return { id, ...Object.fromEntries(definedEntries) } as ProviderModel;
}

/** 读取普通对象；数组、null 与原始值视为缺失。 */
function asRecord(value: unknown): Record<string, unknown> | undefined {
    return value !== null && typeof value === "object" && !Array.isArray(value)
        ? value as Record<string, unknown>
        : undefined;
}

/** 读取非空字符串并 trim；其它值视为缺失。 */
function readNonEmptyString(value: unknown): string | undefined {
    return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

/** 读取正安全整数；其它值视为缺失。 */
function readPositiveSafeInteger(value: unknown): number | undefined {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/** 读取布尔标记；非布尔值视为缺失。 */
function readBoolean(value: unknown): boolean | undefined {
    return typeof value === "boolean" ? value : undefined;
}

function parseGoogleModelItem(item: unknown): ProviderModel {
    const record = asRecord(item);
    const rawName = readNonEmptyString(record?.name);
    if (record === undefined || rawName === undefined) {
        throw new ModelCatalogError("protocol", 'Provider "google" returned malformed model item.');
    }
    const id = rawName.startsWith("models/") ? rawName.slice(7) : rawName;
    const supportedGenerationMethods = Array.isArray(record.supportedGenerationMethods)
        ? record.supportedGenerationMethods.filter((method): method is string => typeof method === "string")
        : undefined;
    return buildProviderModel(id, {
        displayName: readNonEmptyString(record.displayName),
        contextWindowTokens: readPositiveSafeInteger(record.inputTokenLimit),
        maxOutputTokens: readPositiveSafeInteger(record.outputTokenLimit),
        supportedGenerationMethods,
        isTextGeneration: supportedGenerationMethods?.includes("generateContent"),
    });
}

function readNextGooglePageToken(
    record: Record<string, unknown>,
    currentPageToken: string | undefined,
    seenPageTokens: ReadonlySet<string>,
): string | undefined {
    const nextToken = record.nextPageToken;
    if (nextToken === undefined || nextToken === null || nextToken === "") {
        return undefined;
    }
    if (typeof nextToken !== "string" || seenPageTokens.has(nextToken) || nextToken === currentPageToken) {
        throw new ModelCatalogError("protocol", 'Provider "google" returned non-advancing page token.');
    }
    return nextToken;
}

function parseAnthropicModelItem(item: unknown): ProviderModel {
    const record = asRecord(item);
    const id = readNonEmptyString(record?.id);
    if (record === undefined || id === undefined) {
        throw new ModelCatalogError("protocol", 'Provider "anthropic" returned malformed model item.');
    }
    return buildProviderModel(id, {
        displayName: readNonEmptyString(record.display_name),
        contextWindowTokens: readPositiveSafeInteger(record.max_input_tokens),
        maxOutputTokens: readPositiveSafeInteger(record.max_tokens),
    });
}

function readOpenRouterModality(
    architecture: unknown,
): Pick<OptionalProviderModelFields, "vision" | "isTextGeneration"> {
    const modality = readNonEmptyString(asRecord(architecture)?.modality);
    if (modality === undefined) {
        return {};
    }
    const arrowIndex = modality.indexOf("->");
    if (arrowIndex === -1) {
        return { vision: modality.includes("image") };
    }
    return {
        vision: modality.slice(0, arrowIndex).includes("image"),
        isTextGeneration: modality.slice(arrowIndex + 2).includes("text"),
    };
}

function parseOpenRouterModelItem(item: unknown): ProviderModel {
    const record = asRecord(item);
    const id = readNonEmptyString(record?.id);
    if (record === undefined || id === undefined) {
        throw new ModelCatalogError("protocol", 'Provider "openrouter" returned malformed model item.');
    }
    const topProvider = asRecord(record.top_provider);
    return buildProviderModel(id, {
        displayName: readNonEmptyString(record.name),
        contextWindowTokens: readPositiveSafeInteger(record.context_length),
        maxOutputTokens: readPositiveSafeInteger(topProvider?.max_completion_tokens),
        ...readOpenRouterModality(record.architecture),
    });
}

function parseOpenAiModelItem(
    item: unknown,
    provider: string,
    allowStringItems: boolean,
): ProviderModel {
    if (allowStringItems && typeof item === "string") {
        const id = readNonEmptyString(item);
        if (id === undefined) {
            throw new ModelCatalogError("protocol", `Provider "${provider}" returned malformed model item.`);
        }
        return { id };
    }
    const record = asRecord(item);
    const id = readNonEmptyString(record?.id);
    if (record === undefined || id === undefined) {
        throw new ModelCatalogError("protocol", `Provider "${provider}" returned malformed model item.`);
    }
    const capabilities = asRecord(record.capabilities) ?? {};
    return buildProviderModel(id, {
        displayName: readNonEmptyString(record.name),
        contextWindowTokens: readPositiveSafeInteger(record.max_context_length),
        isTextGeneration: readBoolean(capabilities.completion_chat),
        supportsTools: readBoolean(capabilities.function_calling),
        reasoning: readBoolean(capabilities.reasoning),
        vision: readBoolean(capabilities.vision),
    });
}

interface OpenCodeGoModelItem {
    readonly id?: unknown;
    readonly name?: unknown;
    readonly type?: unknown;
    readonly modalities?: { readonly input?: unknown; readonly output?: unknown };
    readonly capabilities?: {
        readonly reasoning?: { readonly supported?: unknown; readonly effort?: unknown };
        readonly tools?: { readonly supported?: unknown };
        readonly structured_output?: unknown;
    };
    readonly limit?: { readonly context?: unknown; readonly output?: unknown };
    readonly api?: unknown;
    readonly recommended_api?: unknown;
}

function readOpenCodeGoModalities(
    typed: OpenCodeGoModelItem,
): Pick<ProviderModel, "isTextGeneration" | "vision"> {
    const modalities = typed.modalities ?? {};
    const input = Array.isArray(modalities.input)
        ? modalities.input.filter((value): value is string => typeof value === "string")
        : undefined;
    const output = Array.isArray(modalities.output)
        ? modalities.output.filter((value): value is string => typeof value === "string")
        : [];
    const isTextGeneration = typed.type === "chat"
        && input !== undefined
        && input.includes("text")
        && output.includes("text");
    if (input === undefined) {
        return { isTextGeneration };
    }
    return {
        vision: input.some((modality) => /^image(?:\/|$)/i.test(modality)),
        isTextGeneration,
    };
}

const SUPPORTED_REASONING_EFFORTS: readonly LLMReasoningEffort[] = ["none", "low", "medium", "high", "xhigh", "max"];

function readOpenCodeGoCapabilities(typed: OpenCodeGoModelItem, protocol: string): {
    readonly reasoning?: boolean;
    readonly reasoningEfforts?: readonly LLMReasoningEffort[];
    readonly supportsTools?: boolean;
    readonly supportsRequiredToolChoice?: boolean;
    readonly supportsStrictOutput?: boolean;
} {
    const capabilities = typed.capabilities ?? {};
    const api = asRecord(asRecord(typed.api)?.[protocol]);
    const toolChoices = asRecord(asRecord(api?.capabilities)?.tools)?.choice;
    const efforts = capabilities.reasoning?.effort;
    const reasoningEfforts = capabilities.reasoning?.supported === true && Array.isArray(efforts)
        ? [...new Set(efforts.filter((effort): effort is LLMReasoningEffort => SUPPORTED_REASONING_EFFORTS.includes(effort)))]
        : undefined;
    const entries: readonly (readonly [string, boolean | undefined])[] = [
        ["reasoning", readBoolean(capabilities.reasoning?.supported)],
        ["supportsTools", readBoolean(capabilities.tools?.supported)],
        ["supportsRequiredToolChoice", Array.isArray(toolChoices) ? toolChoices.includes("required") : undefined],
        ["supportsStrictOutput", readBoolean(capabilities.structured_output)],
    ];
    return {
        ...Object.fromEntries(entries.filter(([, value]) => value !== undefined)),
        ...(reasoningEfforts === undefined ? {} : { reasoningEfforts }),
    };
}

function resolveOpenCodeGoWireProtocol(typed: OpenCodeGoModelItem): string {
    const apis = asRecord(typed.api);
    if (apis === undefined) return typed.api === undefined ? CHAT_COMPLETIONS_PROTOCOL : "opencode-go-unsupported";
    const preferred = readNonEmptyString(typed.recommended_api);
    const supported = [CHAT_COMPLETIONS_PROTOCOL, OPENAI_RESPONSES_PROTOCOL].filter(protocol => asRecord(apis[protocol]) !== undefined);
    if (preferred !== undefined && supported.some(protocol => protocol === preferred)) return preferred;
    if (supported[0] !== undefined) return supported[0];
    // Go 官方网关为文本模型提供 Chat Completions 翻译；未知或非聊天接口不猜测。
    const translated = ["messages", "generate-content", "interactions"].some(protocol => asRecord(apis[protocol]) !== undefined);
    return typed.type === "chat" && translated ? CHAT_COMPLETIONS_PROTOCOL : "opencode-go-unsupported";
}

function parseOpenCodeGoModelItem(item: unknown): ProviderModel {
    if (item === null || typeof item !== "object") {
        throw new ModelCatalogError("protocol", 'Provider "opencode-go" returned malformed model item.');
    }
    const typed = item as OpenCodeGoModelItem;
    const id = readNonEmptyString(typed.id);
    if (id === undefined) {
        throw new ModelCatalogError("protocol", 'Provider "opencode-go" returned malformed model item.');
    }
    const displayName = readNonEmptyString(typed.name);
    const contextWindowTokens = readPositiveSafeInteger(typed.limit?.context);
    const advertisedOutput = readPositiveSafeInteger(typed.limit?.output);
    // 若输入与输出共用近乎整个窗口，用保守的执行上限而不是为输出吃掉固定提示词的空间。
    const maxOutputTokens = advertisedOutput !== undefined && contextWindowTokens !== undefined
        && advertisedOutput >= Math.floor(contextWindowTokens * 0.9)
        ? Math.max(1, Math.floor(contextWindowTokens * 0.1))
        : advertisedOutput;
    const protocol = resolveOpenCodeGoWireProtocol(typed);
    return {
        id,
        ...(typed.api === undefined ? {} : { protocol }),
        ...(displayName === undefined ? {} : { displayName }),
        ...(contextWindowTokens === undefined ? {} : { contextWindowTokens }),
        ...(maxOutputTokens === undefined ? {} : { maxOutputTokens }),
        ...readOpenCodeGoModalities(typed),
        ...readOpenCodeGoCapabilities(typed, protocol),
    };
}
