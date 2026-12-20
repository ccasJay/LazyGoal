import {
    LLMConfigurationError,
    type LLMAdapter,
    type LLMConfig,
    type NativeConversationIdentity,
} from "../../llm-core/src/index";
import type { CatalogSource } from "../../llm-core/src/index";
import { ChatCompletionsAdapter } from "./chat-completions-adapter";
import { DefaultProviderModelFetcher } from "./catalog-fetchers";
import type { ProviderAdapterDefinition } from "./registry";
import { CHAT_COMPLETIONS_PROTOCOL, OPENAI_RESPONSES_PROTOCOL } from "./protocols";
import {
    generateOpenAIResponses, streamOpenAIResponses,
    type OpenAIResponsesConnection,
} from "../../wire-openai-responses/src/index";
import { readStaticCatalogModels } from "./static-catalog";

/** OpenAI 官方端点。 */
export const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";

/** OpenAI 适配器声明的供应商事实。 */
export interface OpenAIConnectionFacts {
    readonly baseURL?: string | undefined;
}

/**
 * 创建 OpenAI 官方目录来源。
 *
 * @remarks
 * 静态模型事实来自锁定版本目录；在线发现由本适配器拥有的 fetcher 提供。
 *
 * @returns 可交给 `model-catalog` 的供应商目录来源。
 *
 * @example
 * ```ts
 * const source = createOpenAICatalogSource();
 * ```
 */
export function createOpenAICatalogSource(): CatalogSource {
    const fetcher = new DefaultProviderModelFetcher();
    return {
        provider: "openai",
        protocol: CHAT_COMPLETIONS_PROTOCOL,
        staticModels: readStaticCatalogModels("openai"),
        discover: (config, options) => fetcher.fetchModels(config, options),
    };
}

/**
 * 创建 OpenAI 官方执行适配器。
 *
 * @param config - 已校验的 OpenAI 连接配置。
 * @returns 按连接协议使用 Responses 或默认 Chat Completions 的适配器。
 * @throws LLMConfigurationError 必填连接字段缺失时抛出。
 *
 * @example
 * ```ts
 * const adapter = createOpenAIAdapter({ provider: "openai", apiKey: "secret", model: "gpt-4o" });
 * ```
 */
export function createOpenAIAdapter(config: LLMConfig): LLMAdapter {
    if (config.provider !== "openai") {
        throw new LLMConfigurationError([], `Provider "${config.provider}" is not the OpenAI adapter`);
    }
    const endpoint = (config.baseURL ?? DEFAULT_OPENAI_BASE_URL).replace(/\/+$/, "");
    if (config.protocol === OPENAI_RESPONSES_PROTOCOL) {
        return responsesAdapter({
            identity: { provider: "openai", endpoint, model: config.model, protocol: "openai-responses" },
            bearerToken: () => config.apiKey,
            ...(config.maxOutputTokens === undefined ? {} : { maxOutputTokens: config.maxOutputTokens }),
        });
    }
    if (config.protocol !== undefined && config.protocol !== CHAT_COMPLETIONS_PROTOCOL) {
        throw new LLMConfigurationError([], `Unsupported OpenAI protocol "${config.protocol}"`);
    }
    const identity: NativeConversationIdentity = {
        provider: "openai",
        endpoint,
        model: config.model,
        protocol: "openai-chat",
    };
    return new ChatCompletionsAdapter({
        url: `${endpoint}/chat/completions`,
        headers: { Authorization: `Bearer ${config.apiKey}` },
        model: config.model,
        ...(config.maxOutputTokens === undefined ? {} : { maxOutputTokens: config.maxOutputTokens }),
        identity,
        ...(endpoint === DEFAULT_OPENAI_BASE_URL
            ? { cacheAffinityProjection: "prompt_cache_key" as const, includeStreamUsage: true } : {}),
        nativeStructuredOutput: true,
        supportsRequiredToolChoice: true,
        replayReasoningExtensions: true,
    });
}

/**
 * 为已授权的 ChatGPT 套餐连接创建 Responses Adapter。
 *
 * @remarks 仅连接 OpenAI 官方端点；登录、同意授权、模型发现与令牌续期由宿主负责。
 * @param model - 授权账户目录返回的推理 slug。
 * @param accessToken - 每次请求读取授权会话的当前访问令牌。
 * @example
 * ```ts
 * const adapter = createOpenAIChatGPTPlanAdapter(modelSlug, () => session.getAccessToken());
 * ```
 */
export function createOpenAIChatGPTPlanAdapter(model: string, accessToken: () => string | Promise<string>): LLMAdapter {
    return responsesAdapter({
        identity: { provider: "openai", endpoint: DEFAULT_OPENAI_BASE_URL, model, protocol: "openai-responses",
            credentialScope: "chatgpt-plan" },
        bearerToken: accessToken,
        chatGPTPlan: true,
    });
}

function responsesAdapter(connection: OpenAIResponsesConnection): LLMAdapter {
    return {
        nativeConversationIdentity: connection.identity,
        generate: (request, control) => generateOpenAIResponses(connection, request, control),
        stream: (request, control) => streamOpenAIResponses(connection, request, control),
    };
}

/**
 * OpenAI 官方的注册表声明。
 *
 * @returns 供应商标识、协议、目录来源与适配器工厂。
 *
 * @example
 * ```ts
 * const registry = createProviderRegistry([createOpenAIProviderAdapter()]);
 * ```
 */
export function createOpenAIProviderAdapter(): ProviderAdapterDefinition {
    return {
        id: "openai",
        endpointOverridable: true,
        protocol: CHAT_COMPLETIONS_PROTOCOL,
        catalog: createOpenAICatalogSource(),
        createAdapter: createOpenAIAdapter,
    };
}
