import {
    LLMConfigurationError,
    LLMRequestModeMismatchError,
    type LLMRequest,
    type LLMAdapter,
    type LLMConfig,
    type NativeConversationIdentity,
} from "../../llm-core/src/index";
import type { CatalogSource } from "../../llm-core/src/index";
import { ChatCompletionsAdapter } from "./chat-completions-adapter";
import { DefaultProviderModelFetcher } from "./catalog-fetchers";
import { CHAT_COMPLETIONS_PROTOCOL, OPENAI_RESPONSES_PROTOCOL } from "./protocols";
import { generateOpenAIResponses, streamOpenAIResponses, type OpenAIResponsesConnection } from "../../wire-openai-responses/src/index";
import type { ProviderAdapterDefinition } from "./registry";
import { readStaticCatalogModels } from "./static-catalog";

/** LazyGoal 自有 User-Agent；替代供应商默认标识。 */
export const LAZYGOAL_USER_AGENT = "lazygoal";

/** OpenCode Go 的 OpenAI Chat Completions 端点前缀。 */
export const OPENCODE_GO_BASE_URL = "https://opencode.ai/inference/go/openai/v1";

/** OpenCode Go 的稳定会话头。 */
export const OPENCODE_GO_SESSION_HEADER = "x-opencode-session";

/**
 * 创建 OpenCode Go 目录来源。
 *
 * @remarks
 * 在线模型必须提供容量与工具能力才可选；端点与认证归本适配器。
 *
 * @returns 静态模型事实与在线发现。
 *
 * @example
 * ```ts
 * const source = createOpenCodeGoCatalogSource();
 * ```
 */
export function createOpenCodeGoCatalogSource(): CatalogSource {
    const fetcher = new DefaultProviderModelFetcher();
    return {
        provider: "opencode-go",
        protocol: CHAT_COMPLETIONS_PROTOCOL,
        staticModels: readStaticCatalogModels("opencode-go"),
        requireLiveCapacity: true,
        discover: (config, options) => fetcher.fetchModels(config, options),
    };
}

/**
 * 创建 OpenCode Go 执行适配器。
 *
 * @remarks
 * 端点固定由适配器拥有，不接受调用方覆盖。请求始终携带 LazyGoal User-Agent；
 * 提供 `sessionId` 时写入稳定会话头；按已选模型的记录协议构造请求。
 *
 * @param config - 已校验的 OpenCode Go 连接配置。
 * @returns 使用 Chat Completions 或 Responses 线格式的适配器。
 * @throws LLMConfigurationError 连接不属于 OpenCode Go 时抛出。
 *
 * @example
 * ```ts
 * const adapter = createOpenCodeGoAdapter({ provider: "opencode-go", apiKey: "secret", model: "beam-free" });
 * ```
 */
export function createOpenCodeGoAdapter(config: LLMConfig): LLMAdapter {
    if (config.provider !== "opencode-go") {
        throw new LLMConfigurationError([], `Provider "${config.provider}" is not the OpenCode Go adapter`);
    }
    if (config.protocol === OPENAI_RESPONSES_PROTOCOL) {
        return createOpenCodeGoResponsesAdapter(config);
    }
    if (config.protocol !== undefined && config.protocol !== CHAT_COMPLETIONS_PROTOCOL) {
        throw new LLMConfigurationError([], `Unsupported OpenCode Go protocol "${config.protocol}"`);
    }
    const identity: NativeConversationIdentity = {
        provider: "openai-compatible",
        endpoint: OPENCODE_GO_BASE_URL,
        model: config.model,
        protocol: "openai-chat",
    };
    return new ChatCompletionsAdapter({
        url: `${OPENCODE_GO_BASE_URL}/chat/completions`,
        headers: {
            Authorization: `Bearer ${config.apiKey}`,
            "User-Agent": LAZYGOAL_USER_AGENT,
        },
        model: config.model,
        ...(config.maxOutputTokens === undefined ? {} : { maxOutputTokens: config.maxOutputTokens }),
        identity,
        includeStreamUsage: true,
        nativeStructuredOutput: false,
        supportsRequiredToolChoice: config.supportsRequiredToolChoice !== false,
        ...(config.reasoningEfforts === undefined ? {} : { reasoningEfforts: config.reasoningEfforts }),
        sessionHeader: OPENCODE_GO_SESSION_HEADER,
    });
}

function createOpenCodeGoResponsesAdapter(config: LLMConfig): LLMAdapter {
    const connection: OpenAIResponsesConnection = {
        identity: { provider: "openai", endpoint: OPENCODE_GO_BASE_URL, model: config.model, protocol: "openai-responses" },
        bearerToken: () => config.apiKey,
        makeHeaders: request => ({
            "User-Agent": LAZYGOAL_USER_AGENT,
            ...(request.sessionId === undefined ? {} : { [OPENCODE_GO_SESSION_HEADER]: request.sessionId }),
        }),
        ...(config.maxOutputTokens === undefined ? {} : { maxOutputTokens: config.maxOutputTokens }),
    };
    const projectRequest = (request: LLMRequest): LLMRequest => {
        if (request.reasoningEffort !== undefined && !config.reasoningEfforts?.includes(request.reasoningEffort)) {
            throw new LLMRequestModeMismatchError(`Model "${config.model}" on this connection does not support reasoning effort "${request.reasoningEffort}"`);
        }
        return request.toolChoice === "required" && config.supportsRequiredToolChoice !== true
            ? { ...request, toolChoice: "auto" }
            : request;
    };
    return {
        nativeConversationIdentity: connection.identity,
        generate: async (request, control) => generateOpenAIResponses(connection, projectRequest(request), control),
        stream: async function* (request, control) {
            yield* streamOpenAIResponses(connection, projectRequest(request), control);
        },
    };
}

/**
 * OpenCode Go 的注册表声明。
 *
 * @returns 供应商标识、协议、目录来源与适配器工厂。
 *
 * @example
 * ```ts
 * const registry = createProviderRegistry([createOpenCodeGoProviderAdapter()]);
 * ```
 */
export function createOpenCodeGoProviderAdapter(): ProviderAdapterDefinition {
    return {
        id: "opencode-go",
        endpointOverridable: false,
        protocol: CHAT_COMPLETIONS_PROTOCOL,
        catalog: createOpenCodeGoCatalogSource(),
        createAdapter: createOpenCodeGoAdapter,
    };
}
