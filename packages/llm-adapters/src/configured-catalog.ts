import type { CatalogModel, CatalogSource } from "../../llm-core/src/index";
import type { ProviderAdapterDefinition } from "./registry";
import { DEFAULT_ANTHROPIC_BASE_URL } from "./anthropic";
import { OPENCODE_GO_BASE_URL } from "./opencode-go";
import { DEFAULT_OPENROUTER_BASE_URL } from "./openrouter";
import { DEFAULT_OPENAI_BASE_URL } from "./openai";
import { OPENAI_RESPONSES_PROTOCOL } from "./protocols";

/**
 * 判断连接是否使用内置供应商的官方模型目录。
 *
 * @remarks
 * 通用协议的自定义端点以本地模型声明为准。历史 OpenAI 家族的 Mistral 连接也按官方端点识别。
 *
 * @example
 * ```ts
 * usesPresetModelDiscovery("openai-compatible", "https://api.mistral.ai/v1");
 * ```
 */
export function usesPresetModelDiscovery(family: string, baseURL?: string, protocol?: string): boolean {
    const endpoint = baseURL?.replace(/\/+$/, "");
    switch (family) {
        case "openai":
            return protocol === OPENAI_RESPONSES_PROTOCOL
                ? endpoint === undefined || endpoint === DEFAULT_OPENAI_BASE_URL
                : endpoint === "https://api.mistral.ai/v1";
        case "openai-compatible":
            return endpoint === "https://api.mistral.ai/v1";
        case "opencode-go":
            return endpoint === undefined || endpoint === OPENCODE_GO_BASE_URL;
        case "openrouter":
            return endpoint === undefined || endpoint === DEFAULT_OPENROUTER_BASE_URL;
        case "anthropic":
            return endpoint === undefined || endpoint === DEFAULT_ANTHROPIC_BASE_URL;
        case "google":
            return endpoint === undefined || endpoint === "https://generativelanguage.googleapis.com/v1beta";
        default:
            return false;
    }
}

/**
 * 由配置声明生成目录来源。
 *
 * @remarks
 * 配置实例继承家族适配器的协议与在线发现，并把配置中的 `models[]` 作为静态事实。
 * 发现调用把供应商标识替换为家族标识，端点与认证仍来自实例连接。
 *
 * @param definition - 实例所属家族的适配器声明。
 * @param provider - 配置实例的供应商标识。
 * @param models - 配置声明的模型事实。
 * @param protocol - 连接选择的执行协议，省略时继承家族默认值。
 * @param onlineDiscovery - 宿主已提供授权目录时关闭普通 API 在线发现。
 * @returns 可直接注入 `createLlmModelCatalog` 的目录来源。
 *
 * @example
 * ```ts
 * const source = createConfiguredCatalogSource(definition, "mistral", models);
 * ```
 */
export function createConfiguredCatalogSource(
    definition: ProviderAdapterDefinition,
    provider: string,
    models: readonly CatalogModel[],
    protocol = definition.protocol,
    onlineDiscovery = true,
): CatalogSource {
    const discover = onlineDiscovery ? definition.catalog.discover : undefined;
    return {
        provider,
        protocol,
        staticModels: models,
        includeStaticModelsWhenLive: true,
        ...(definition.catalog.requireLiveCapacity === undefined
            ? {}
            : { requireLiveCapacity: definition.catalog.requireLiveCapacity }),
        ...(discover === undefined
            ? {}
            : {
                discover: (config, options) => discover({ ...config, provider: definition.id }, options),
            }),
    };
}
