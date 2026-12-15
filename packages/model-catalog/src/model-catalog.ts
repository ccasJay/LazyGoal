import {
    ModelCatalogError,
    type CatalogDiscoverOptions,
    type CatalogModel,
    type CatalogSource,
    type LLMConfig,
    type LlmModelDescriptor,
    type ModelAvailabilitySource,
    type ModelDiscoveryConnection,
    type ModelMetadata,
    type ModelMetadataSource,
    type ProtocolId,
    type ProviderId,
    type ProviderModel,
} from "../../llm-core/src/index";

/**
 * 语言模型目录查询契约。
 *
 * @remarks
 * 目录只消费组合根注入的协议可用性与适配器目录来源，执行合并、排序、可选性与降级判定。
 *
 * @example
 * ```ts
 * const catalog = createLlmModelCatalog({ sources, isProtocolImplemented });
 * const models = await catalog.list(config);
 * ```
 */
export interface LlmModelCatalog {
    /**
     * @param config - 当前 LLM 配置。
     * @param options - 取消信号、注入 fetch 与是否要求 Token 容量。
     * @returns 排序并补全后的模型描述符。
     * @throws ModelCatalogError 鉴权、权限、协议错误或已取消时抛出。
     */
    list(
        config: LLMConfig,
        options?: {
            readonly signal?: AbortSignal | undefined;
            readonly fetch?: typeof fetch | undefined;
            readonly requireTokenCapacity?: boolean | undefined;
        },
    ): Promise<readonly LlmModelDescriptor[]>;

    /**
     * 读取供应商在线模型事实，不要求已选模型或 Token 容量。
     *
     * @param connection - 发现所需的供应商、凭据与可选端点。
     * @param options - 取消信号与注入的 fetch 实现。
     * @returns 在线模型事实；来源没有在线发现时返回其静态模型。
     * @throws ModelCatalogError 鉴权、权限、协议错误或已取消时抛出；可降级故障回退静态模型。
     */
    discover(
        connection: ModelDiscoveryConnection,
        options?: CatalogDiscoverOptions,
    ): Promise<readonly ProviderModel[]>;
}

/** 目录构造所需的注入事实。 */
export interface LlmModelCatalogOptions {
    /** 各供应商的目录来源；同一供应商只应登记一个来源。 */
    readonly sources: readonly CatalogSource[];
    /** 组合根判定的协议实现可用性。 */
    readonly isProtocolImplemented: (protocol: ProtocolId) => boolean;
}

/** 已知明显的非文本生成模型关键字匹配。 */
const NON_TEXT_MODEL_PATTERNS = [
    /\btext-embedding\b/i,
    /\bembedding\b/i,
    /\bdall-e\b/i,
    /\bimagen\b/i,
    /\btts\b/i,
    /\bwhisper\b/i,
    /\bmoderation\b/i,
    /\baudio\b/i,
    /\brealtime\b/i,
];

function isKnownNonTextModel(id: string): boolean {
    return NON_TEXT_MODEL_PATTERNS.some((pattern) => pattern.test(id));
}

/**
 * 判定模型在当前协议与预算条件下是否可选。
 *
 * @param input - 模型事实、协议可用性与 Token 预算要求。
 * @returns 可选性与不可选原因。
 *
 * @example
 * ```ts
 * const { selectable } = determineSelectability({ id: "gpt-4o", protocolImplemented: true, requireTokenCapacity: false });
 * ```
 */
export function determineSelectability(input: {
    readonly id: string;
    readonly protocolImplemented: boolean;
    readonly isTextGeneration?: boolean | undefined;
    readonly supportsTools?: boolean | undefined;
    readonly contextWindowTokens?: number | undefined;
    readonly maxOutputTokens?: number | undefined;
    readonly requireTokenCapacity: boolean;
}): { readonly selectable: boolean; readonly unavailableReason?: string | undefined } {
    if (!input.protocolImplemented) {
        return { selectable: false, unavailableReason: "Model protocol is not implemented." };
    }
    if (input.isTextGeneration === false || isKnownNonTextModel(input.id)) {
        return { selectable: false, unavailableReason: "Model does not support text generation." };
    }
    if (input.supportsTools === false) {
        return { selectable: false, unavailableReason: "Model does not support tool calls." };
    }
    const capacityRejection = determineCapacityRejection(input);
    if (capacityRejection !== undefined) {
        return { selectable: false, unavailableReason: capacityRejection };
    }
    return { selectable: true };
}

/**
 * 判定 Token 预算要求与容量元数据之间的冲突。
 *
 * @param input - 容量事实与是否要求 Token 容量。
 * @returns 不可选原因；容量满足要求时返回 `undefined`。
 *
 * @remarks
 * 预算开关同时决定上下文窗口与输出容量两项必填检查；容量关系不合法时不依赖预算开关。
 */
function determineCapacityRejection(input: {
    readonly contextWindowTokens?: number | undefined;
    readonly maxOutputTokens?: number | undefined;
    readonly requireTokenCapacity: boolean;
}): string | undefined {
    const contextMissing = input.contextWindowTokens === undefined || input.contextWindowTokens <= 0;
    const outputMissing = input.maxOutputTokens === undefined || input.maxOutputTokens <= 0;
    if (input.requireTokenCapacity) {
        if (contextMissing) {
            return "Token budgeting requires context window capacity metadata.";
        }
        if (outputMissing) {
            return "Token budgeting requires max output token metadata.";
        }
    }
    if (hasInvalidCapacityRelation(input)) {
        return "Max output tokens must be strictly less than context window.";
    }
    return undefined;
}

/** 两项容量都已声明且输出容量未严格小于上下文窗口时，容量关系不合法。 */
function hasInvalidCapacityRelation(input: {
    readonly contextWindowTokens?: number | undefined;
    readonly maxOutputTokens?: number | undefined;
}): boolean {
    return input.contextWindowTokens !== undefined
        && input.maxOutputTokens !== undefined
        && input.maxOutputTokens >= input.contextWindowTokens;
}

/**
 * 对模型描述列表进行稳定排序：
 * 1. 当前模型优先；
 * 2. 可选择项优先；
 * 3. displayName 升序；
 * 4. id 升序。
 *
 * @param models - 待排序描述符。
 * @param currentModelId - 当前选择的模型标识。
 * @returns 新排序数组，不修改输入。
 *
 * @example
 * ```ts
 * const sorted = sortModelDescriptors(models, config.model);
 * ```
 */
export function sortModelDescriptors(
    models: readonly LlmModelDescriptor[],
    currentModelId: string,
): readonly LlmModelDescriptor[] {
    return models.slice().sort((a, b) => {
        const currentOrder = Number(b.id === currentModelId) - Number(a.id === currentModelId);
        if (currentOrder !== 0) return currentOrder;

        const selectableOrder = Number(b.selectable) - Number(a.selectable);
        if (selectableOrder !== 0) return selectableOrder;

        const nameOrder = a.displayName.localeCompare(b.displayName);
        if (nameOrder !== 0) return nameOrder;

        return a.id.localeCompare(b.id);
    });
}

/** 描述符构造所需的单模型事实；未声明的可选字段保持 `undefined`。 */
interface DescriptorFacts extends ModelMetadata {
    /** 供应商内唯一的模型标识。 */
    readonly id: string;
}

/** 描述符构造所需的模型外部事实与来源标签。 */
interface DescriptorTarget {
    /** 归属的供应商标识。 */
    readonly provider: ProviderId;
    /** 执行该模型所需的线格式协议。 */
    readonly protocol: ProtocolId;
    /** 组合根判定的协议实现可用性。 */
    readonly protocolImplemented: boolean;
    /** 可用性验证来源。 */
    readonly availabilitySource: ModelAvailabilitySource;
    /** 元数据来源。 */
    readonly metadataSource: ModelMetadataSource;
    /** 是否要求 Token 容量元数据。 */
    readonly requireTokenCapacity: boolean;
}

/**
 * 组装单模型描述符。
 *
 * @param facts - 已归一化的模型事实；字段缺省表示 Provider 未声明。
 * @param target - 供应商、协议与来源标签。
 * @returns 可选性已判定、可选字段按声明情况省略的描述符。
 *
 * @remarks
 * 在线、静态与配置回退三条路径共用本函数，可选性判定与字段省略规则只在此处维护。
 */
function buildDescriptor(facts: DescriptorFacts, target: DescriptorTarget): LlmModelDescriptor {
    const { selectable, unavailableReason } = determineSelectability({
        id: facts.id,
        protocolImplemented: target.protocolImplemented,
        isTextGeneration: facts.isTextGeneration,
        supportsTools: facts.supportsTools,
        contextWindowTokens: facts.contextWindowTokens,
        maxOutputTokens: facts.maxOutputTokens,
        requireTokenCapacity: target.requireTokenCapacity,
    });
    return {
        provider: target.provider,
        id: facts.id,
        displayName: facts.displayName ?? facts.id,
        protocol: target.protocol,
        ...(facts.contextWindowTokens === undefined ? {} : { contextWindowTokens: facts.contextWindowTokens }),
        ...(facts.maxOutputTokens === undefined ? {} : { maxOutputTokens: facts.maxOutputTokens }),
        ...(facts.reasoning === undefined ? {} : { reasoning: facts.reasoning }),
        ...(facts.reasoningEfforts === undefined ? {} : { reasoningEfforts: facts.reasoningEfforts }),
        ...(facts.vision === undefined ? {} : { vision: facts.vision }),
        ...(facts.supportsRequiredToolChoice === undefined
            ? {}
            : { supportsRequiredToolChoice: facts.supportsRequiredToolChoice }),
        availabilitySource: target.availabilitySource,
        metadataSource: target.metadataSource,
        ...(facts.isTextGeneration === true && facts.supportsTools === true ? { agentCapabilitiesConfirmed: true } : {}),
        selectable,
        ...(unavailableReason === undefined ? {} : { unavailableReason }),
    };
}

/**
 * 用静态声明补全在线事实的缺失字段。
 *
 * @param live - 在线发现的模型事实。
 * @param staticFacts - 同一模型的静态声明；没有任何静态声明时省略。
 * @returns 逐字段在线优先、静态兜底的事实。
 *
 * @remarks
 * 在线显式 `false` 表示 Provider 明确不支持，不会被静态 `true` 覆盖。
 */
function mergeLiveFacts(live: ProviderModel, staticFacts: ModelMetadata | undefined = {}): DescriptorFacts {
    return {
        id: live.id,
        displayName: live.displayName ?? staticFacts.displayName,
        contextWindowTokens: live.contextWindowTokens ?? staticFacts.contextWindowTokens,
        maxOutputTokens: live.maxOutputTokens ?? staticFacts.maxOutputTokens,
        reasoning: live.reasoning ?? staticFacts.reasoning,
        reasoningEfforts: live.reasoning === false ? undefined : live.reasoningEfforts ?? staticFacts.reasoningEfforts,
        vision: live.vision ?? staticFacts.vision,
        supportsTools: live.supportsTools ?? staticFacts.supportsTools,
        supportsRequiredToolChoice: live.supportsRequiredToolChoice ?? staticFacts.supportsRequiredToolChoice,
        isTextGeneration: live.isTextGeneration ?? staticFacts.isTextGeneration,
    };
}

/** 统计在线事实中已声明的字段数，用于 `metadataSource` 分类。 */
function countLiveFields(raw: ProviderModel): number {
    const declared: readonly unknown[] = [
        raw.displayName,
        raw.contextWindowTokens,
        raw.maxOutputTokens,
        raw.reasoning,
        raw.vision,
        raw.supportsTools,
        raw.supportsRequiredToolChoice,
    ];
    return declared.filter(fact => fact !== undefined).length;
}

/**
 * 按在线事实的完整度标注元数据来源。
 *
 * @param raw - 原始在线事实。
 * @param hasStaticRecord - 同一模型是否存在静态声明。
 * @returns `live`（五项以上事实或名称与两项容量齐全）、`catalog`（零项且有静态记录）
 * 或 `mixed`（其余情况）；零项且无静态记录仍记为 `live`。
 */
function liveMetadataSource(raw: ProviderModel, hasStaticRecord: boolean): ModelMetadataSource {
    const liveFieldCount = countLiveFields(raw);
    const hasCompleteCapacity = raw.displayName !== undefined
        && raw.contextWindowTokens !== undefined
        && raw.maxOutputTokens !== undefined;
    if (liveFieldCount >= 5 || hasCompleteCapacity) {
        return "live";
    }
    if (liveFieldCount === 0) {
        return hasStaticRecord ? "catalog" : "live";
    }
    return "mixed";
}

/**
 * 把输出容量裁剪到上下文窗口以内。
 *
 * @param maxOutputTokens - 已声明的输出容量。
 * @param contextWindowTokens - 已声明的上下文窗口容量。
 * @returns 严格小于上下文窗口的输出容量；任一侧未声明时原样返回 `maxOutputTokens`。
 */
function clampMaxOutputTokens(
    maxOutputTokens: number | undefined,
    contextWindowTokens: number | undefined,
): number | undefined {
    if (maxOutputTokens === undefined || contextWindowTokens === undefined) {
        return maxOutputTokens;
    }
    return Math.min(maxOutputTokens, Math.max(0, contextWindowTokens - 1));
}

/**
 * 默认模型目录实现。
 *
 * @remarks
 * 在线列表成功时以其模型集合为准，并用同供应商静态元数据补全缺失字段；
 * 声明 `includeStaticModelsWhenLive` 的来源会追加未出现在在线列表中的静态模型，
 * 并标记为 `configured`。超时、不可用与不支持发现时降级到静态目录；
 * 鉴权、权限、协议错误与取消不降级。
 */
export class DefaultLlmModelCatalog implements LlmModelCatalog {
    private readonly sources: ReadonlyMap<string, CatalogSource>;

    /** @param options - 供应商来源与协议可用性注入。 */
    constructor(private readonly options: LlmModelCatalogOptions) {
        this.sources = new Map(options.sources.map(source => [source.provider, source]));
    }

    async list(
        config: LLMConfig,
        options?: {
            readonly signal?: AbortSignal | undefined;
            readonly fetch?: typeof fetch | undefined;
            readonly requireTokenCapacity?: boolean | undefined;
        },
    ): Promise<readonly LlmModelDescriptor[]> {
        const source = this.resolveSource(config.provider, options?.signal);
        const requireTokenCapacity = options?.requireTokenCapacity ?? false;
        const fallback = (): readonly LlmModelDescriptor[] =>
            this.fallback(config, source, requireTokenCapacity);
        const discover = source.discover;
        if (discover === undefined) {
            return fallback();
        }
        return this.recoverable(
            async () => this.processLiveModels(
                await discover(this.discoveryConnection(config), options),
                config,
                source,
                requireTokenCapacity,
            ),
            fallback,
        );
    }

    async discover(
        connection: ModelDiscoveryConnection,
        options?: CatalogDiscoverOptions,
    ): Promise<readonly ProviderModel[]> {
        const source = this.resolveSource(connection.provider, options?.signal);
        const discover = source.discover;
        if (discover === undefined) {
            return source.staticModels;
        }
        return this.recoverable(
            () => discover(connection, options),
            () => source.staticModels,
        );
    }

    /** 只有临时性失败允许回退静态声明；凭据、权限与协议错误必须暴露。 */
    private shouldDegrade(error: ModelCatalogError): boolean {
        return error.kind === "timeout" || error.kind === "unavailable" || error.kind === "unsupported";
    }

    /** 先检查取消，再按供应商标识查找目录来源；两种失败都以 `ModelCatalogError` 表达。 */
    private resolveSource(provider: ProviderId, signal: AbortSignal | undefined): CatalogSource {
        if (signal?.aborted) {
            throw new ModelCatalogError("cancelled", "Model catalog request was cancelled.");
        }
        const source = this.sources.get(provider);
        if (source === undefined) {
            throw new ModelCatalogError("unsupported", `No model catalog source is registered for provider "${provider}".`);
        }
        return source;
    }

    /** 执行在线发现；只有可降级的目录错误转换成回退结果，其它异常原样抛出。 */
    private async recoverable<T>(discover: () => Promise<T>, fallback: () => T): Promise<T> {
        try {
            return await discover();
        } catch (error) {
            if (error instanceof ModelCatalogError && this.shouldDegrade(error)) {
                return fallback();
            }
            throw error;
        }
    }

    /** 把当前配置收窄为发现所需的连接事实，不携带已选模型与容量。 */
    private discoveryConnection(config: LLMConfig): ModelDiscoveryConnection {
        return {
            provider: config.provider,
            apiKey: config.apiKey,
            ...(config.baseURL === undefined ? {} : { baseURL: config.baseURL }),
        };
    }

    private processLiveModels(
        rawList: readonly ProviderModel[],
        config: LLMConfig,
        source: CatalogSource,
        requireTokenCapacity: boolean,
    ): readonly LlmModelDescriptor[] {
        const seenIds = new Set<string>();
        const results: LlmModelDescriptor[] = [];
        for (const raw of rawList) {
            if (seenIds.has(raw.id)) continue;
            seenIds.add(raw.id);
            const staticModel = source.staticModels.find(model => model.id === raw.id);
            const facts = mergeLiveFacts(raw, staticModel);
            const protocol = raw.protocol ?? source.protocol;
            results.push(buildDescriptor(
                {
                    ...facts,
                    maxOutputTokens: clampMaxOutputTokens(facts.maxOutputTokens, facts.contextWindowTokens),
                },
                {
                    provider: config.provider,
                    protocol,
                    protocolImplemented: this.options.isProtocolImplemented(protocol),
                    availabilitySource: "live",
                    metadataSource: liveMetadataSource(raw, staticModel !== undefined),
                    requireTokenCapacity: requireTokenCapacity || source.requireLiveCapacity === true,
                },
            ));
        }
        if (source.includeStaticModelsWhenLive === true) {
            for (const staticModel of source.staticModels) {
                if (seenIds.has(staticModel.id)) continue;
                seenIds.add(staticModel.id);
                results.push(this.staticDescriptor(config, source, staticModel, requireTokenCapacity, "configured"));
            }
        }
        return sortModelDescriptors(results, config.model);
    }

    private fallback(
        config: LLMConfig,
        source: CatalogSource,
        requireTokenCapacity: boolean,
    ): readonly LlmModelDescriptor[] {
        if (source.staticModels.length === 0) {
            const descriptor = this.configuredDescriptor(config, source, requireTokenCapacity);
            return [descriptor];
        }
        const results: LlmModelDescriptor[] = [];
        for (const staticModel of source.staticModels) {
            results.push(this.staticDescriptor(config, source, staticModel, requireTokenCapacity));
        }
        return sortModelDescriptors(results, config.model);
    }

    private configuredDescriptor(
        config: LLMConfig,
        source: CatalogSource,
        requireTokenCapacity: boolean,
    ): LlmModelDescriptor {
        return buildDescriptor(
            {
                id: config.model,
                displayName: config.model,
                contextWindowTokens: readPositive(config.contextWindowTokens),
                maxOutputTokens: readPositive(config.maxOutputTokens),
            },
            {
                provider: config.provider,
                protocol: source.protocol,
                protocolImplemented: this.options.isProtocolImplemented(source.protocol),
                availabilitySource: "configured",
                metadataSource: "configured",
                requireTokenCapacity,
            },
        );
    }

    private staticDescriptor(
        config: LLMConfig,
        source: CatalogSource,
        model: CatalogModel,
        requireTokenCapacity: boolean,
        availabilitySource: "catalog" | "configured" = "catalog",
    ): LlmModelDescriptor {
        const contextWindowTokens = readPositive(model.contextWindowTokens);
        const maxOutputTokens = contextWindowTokens !== undefined && model.maxOutputTokens !== undefined
            ? clampMaxOutputTokens(model.maxOutputTokens, contextWindowTokens)
            : readPositive(model.maxOutputTokens);
        return buildDescriptor(
            {
                id: model.id,
                displayName: model.displayName,
                contextWindowTokens,
                maxOutputTokens,
                reasoning: model.reasoning ?? false,
                reasoningEfforts: model.reasoningEfforts,
                vision: model.vision ?? false,
                supportsRequiredToolChoice: model.supportsRequiredToolChoice,
                isTextGeneration: model.isTextGeneration,
                supportsTools: model.supportsTools,
            },
            {
                provider: config.provider,
                protocol: source.protocol,
                protocolImplemented: this.options.isProtocolImplemented(source.protocol),
                availabilitySource,
                metadataSource: availabilitySource,
                requireTokenCapacity,
            },
        );
    }
}

function readPositive(value: number | undefined): number | undefined {
    return value !== undefined && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/**
 * 创建模型目录查询实例。
 *
 * @param options - 供应商来源与协议可用性注入。
 * @returns 目录实例。
 *
 * @example
 * ```ts
 * const catalog = createLlmModelCatalog({ sources, isProtocolImplemented: () => true });
 * ```
 */
export function createLlmModelCatalog(options: LlmModelCatalogOptions): LlmModelCatalog {
    return new DefaultLlmModelCatalog(options);
}
