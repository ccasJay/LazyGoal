import type { ProtocolId, ProviderId } from "./ids";
import type { LLMReasoningEffort } from "./types";

/**
 * Provider 模型的能力与容量事实。
 *
 * @remarks
 * 在线发现与静态声明共用同一份词表。字段缺省表示 Provider 没有声明该事实，
 * 不等于 `false`；只有显式 `false` 才表示不支持。目录只消费这些事实，
 * 不在此类型上实现合并、排序或可选性判定。
 *
 * @example
 * ```ts
 * const metadata: ModelMetadata = {
 *     displayName: "Mistral Large",
 *     contextWindowTokens: 131_072,
 *     isTextGeneration: true,
 *     supportsTools: true,
 *     reasoning: true,
 *     vision: false,
 * };
 * ```
 */
export interface ModelMetadata {
    /** 面向用户的模型名称；缺省时由调用方回退到 id。 */
    readonly displayName?: string | undefined;
    /** 上下文窗口 Token 容量；未知时省略。 */
    readonly contextWindowTokens?: number | undefined;
    /** 单次补全最大输出 Token；Provider 未声明时省略。 */
    readonly maxOutputTokens?: number | undefined;
    /** 是否支持原生推理思维链；未知时省略。 */
    readonly reasoning?: boolean | undefined;
    /** 当前模型声明支持的显式推理档位；未声明时省略。 */
    readonly reasoningEfforts?: readonly LLMReasoningEffort[] | undefined;
    /** 是否支持图像等视觉输入；未知时省略。 */
    readonly vision?: boolean | undefined;
    /** 是否支持 LazyGoal 执行所需的工具调用；未知时省略。 */
    readonly supportsTools?: boolean | undefined;
    /** 是否支持供应商原生强制工具选择；未知时省略。 */
    readonly supportsRequiredToolChoice?: boolean | undefined;
    /** 是否支持文本生成或聊天补全；未知时省略。 */
    readonly isTextGeneration?: boolean | undefined;
}

/**
 * 在线发现的单个模型事实。
 *
 * @remarks
 * 由 Provider 适配器的在线发现函数从原生模型接口映射而来，尚未与静态声明合并。
 * 该类型不携带端点、凭据或 HTTP 细节；失败通过 `ModelCatalogError` 表达。
 *
 * @example
 * ```ts
 * const model: ProviderModel = {
 *     id: "mistral-medium-latest",
 *     displayName: "mistral-medium-latest",
 *     contextWindowTokens: 262_144,
 *     isTextGeneration: true,
 *     supportsTools: true,
 * };
 * ```
 */
export interface ProviderModel extends ModelMetadata {
    /** 模型使用的协议覆盖；省略时继承目录来源。 */
    readonly protocol?: ProtocolId | undefined;
    /** 供应商内唯一的模型标识。 */
    readonly id: string;
}

/**
 * Provider 适配器静态登记的模型事实。
 *
 * @remarks
 * 与 `ProviderModel` 使用同一份能力词表，区别只在来源：静态声明不来自在线接口。
 * 目录会在在线发现缺失字段时用它补全，并在声明保留时追加未出现在在线列表中的模型。
 *
 * @example
 * ```ts
 * const model: CatalogModel = {
 *     id: "gpt-4o",
 *     displayName: "GPT-4o",
 *     contextWindowTokens: 128_000,
 *     maxOutputTokens: 16_384,
 * };
 * ```
 */
export interface CatalogModel extends ModelMetadata {
    /** 供应商内唯一的模型标识。 */
    readonly id: string;
}

/**
 * 在线模型发现所需的连接事实。
 *
 * @remarks
 * 只包含发现端点所需的供应商标识、凭据与可选端点，不要求已选模型或 Token 容量。
 * `apiKey` 由调用边界提供，不得写入日志、诊断或持久化目录结果。
 *
 * @example
 * ```ts
 * const connection: ModelDiscoveryConnection = {
 *     provider: "openai-compatible",
 *     apiKey: "secret",
 *     baseURL: "https://api.mistral.ai/v1",
 * };
 * ```
 */
export interface ModelDiscoveryConnection {
    /** 供应商标识；由调用方按注册表解析。 */
    readonly provider: ProviderId;
    /** 访问模型目录的凭据。 */
    readonly apiKey: string;
    /** 已由调用边界按供应商规则验证的端点。 */
    readonly baseURL?: string | undefined;
}

/**
 * 在线模型发现的可选控制参数。
 *
 * @remarks
 * `signal` 用于调用方取消；`fetch` 只供测试或宿主注入，生产调用省略时使用运行时 `fetch`。
 *
 * @example
 * ```ts
 * const options: CatalogDiscoverOptions = { signal: AbortSignal.timeout(5_000) };
 * ```
 */
export interface CatalogDiscoverOptions {
    /** 外部取消信号。 */
    readonly signal?: AbortSignal | undefined;
    /** 注入的 fetch 实现；省略时使用运行时 fetch。 */
    readonly fetch?: typeof fetch | undefined;
}

/**
 * 一个供应商的模型目录来源。
 *
 * @remarks
 * 由 Provider 适配器声明，目录实现只负责合并、排序、可选性与降级判定。
 * `protocol` 是执行该供应商模型所需的线格式协议，是否已实现由组合根注入。
 * `requireLiveCapacity` 表示在线模型即使未被 Token 预算要求，也必须具备容量元数据。
 * `includeStaticModelsWhenLive` 表示在线发现成功时仍保留未出现在在线列表中的静态模型，
 * 用于用户显式配置的连接，避免自定义端点未返回的已配置模型被隐藏。
 * `discover` 只读取并映射原生模型接口；接入新供应商时不得要求目录包增加供应商分支。
 *
 * @example
 * ```ts
 * const source: CatalogSource = {
 *     provider: "openai",
 *     protocol: "chat-completions",
 *     staticModels: [{ id: "gpt-4o" }],
 *     discover: async () => [],
 * };
 * ```
 */
export interface CatalogSource {
    /** 供应商标识。 */
    readonly provider: ProviderId;
    /** 执行该供应商模型所需的线格式协议。 */
    readonly protocol: ProtocolId;
    /** 该供应商静态登记的模型事实。 */
    readonly staticModels: readonly CatalogModel[];
    /** 是否要求在线模型具备容量元数据。 */
    readonly requireLiveCapacity?: boolean | undefined;
    /** 在线发现成功时是否保留未出现在在线列表中的静态模型。 */
    readonly includeStaticModelsWhenLive?: boolean | undefined;
    /**
     * 读取并映射供应商原生模型接口。
     *
     * @param connection - 发现所需的供应商、凭据与可选端点。
     * @param options - 取消信号与注入的 fetch 实现。
     * @returns 供应商声明的在线模型事实；顺序由供应商决定。
     * @throws ModelCatalogError 鉴权、权限、协议或网络失败时抛出；脱敏消息不得包含凭据或响应正文。
     */
    discover?(
        connection: ModelDiscoveryConnection,
        options?: CatalogDiscoverOptions,
    ): Promise<readonly ProviderModel[]>;
}
