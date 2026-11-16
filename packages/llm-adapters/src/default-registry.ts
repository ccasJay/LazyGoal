import { createAnthropicProviderAdapter } from "./anthropic";
import { createDeepSeekProviderAdapter } from "./deepseek";
import { createGoogleProviderAdapter } from "./google";
import { createOpenAICompatibleProviderAdapter } from "./openai-compatible";
import { createOpenAIProviderAdapter } from "./openai";
import { createOpenCodeGoProviderAdapter } from "./opencode-go";
import { createOpenRouterProviderAdapter } from "./openrouter";
import { createProviderRegistry, type ProviderRegistry } from "./registry";

/**
 * 创建内置供应商注册表。
 *
 * @remarks
 * 注册表是供应商清单的唯一来源；配置与组合根通过它校验并解析供应商标识。
 *
 * @returns 包含 OpenAI、DeepSeek、OpenRouter 与 OpenCode Go 的注册表。
 *
 * @example
 * ```ts
 * const registry = createDefaultProviderRegistry();
 * const adapter = registry.require(config.provider).createAdapter(config);
 * ```
 */
export function createDefaultProviderRegistry(): ProviderRegistry {
    return createProviderRegistry([
        createOpenAIProviderAdapter(),
        createAnthropicProviderAdapter(),
        createGoogleProviderAdapter(),
        createDeepSeekProviderAdapter(),
        createOpenRouterProviderAdapter(),
        createOpenCodeGoProviderAdapter(),
        createOpenAICompatibleProviderAdapter(),
    ]);
}

let defaultRegistry: ProviderRegistry | undefined;

/**
 * 按内置注册表判定家族是否接受连接级端点覆盖。
 *
 * @remarks
 * 端点可覆盖性是适配器事实；环境变量入口与 benchmark 入口共用本判定，避免配置侧维护第二份清单。
 *
 * @param family - 供应商标识。
 * @returns 已注册且声明可覆盖端点时为 `true`；未注册时为 `false`。
 * @example
 * ```ts
 * const config = readLLMConfig(env, { acceptsEndpointOverride });
 * ```
 */
export function acceptsEndpointOverride(family: string): boolean {
    defaultRegistry ??= createDefaultProviderRegistry();
    return defaultRegistry.has(family) && defaultRegistry.require(family).endpointOverridable;
}
