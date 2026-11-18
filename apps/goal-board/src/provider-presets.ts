import type { BrowserSettingsConnection } from "../../../packages/web-contracts/src/index";

/**
 * 创建连接时可选择的线格式协议。
 *
 * @remarks
 * `family` 是写入 `providers.<family>.<name>` 的适配器家族；`requiresEndpoint`
 * 表示该协议没有默认端点，创建时必须填写端点。
 */
export interface ProviderProtocol {
    /** 适配器家族，同时作为 `settings.json` 中 `providers` 的键。 */
    readonly family: string;
    /** 菜单与编辑页展示的协议名称。 */
    readonly label: string;
    /** 协议的一句话说明。 */
    readonly description: string;
    /** 创建连接时是否必须声明端点。 */
    readonly requiresEndpoint: boolean;
}

/**
 * AI 设置页中可直接配置的供应商预设。
 *
 * @remarks
 * 预设只提供创建连接时的默认家族、名称与端点，不写入设置文件；匹配已声明连接时按端点判断，
 * 使同一供应商的既有连接继续显示为已配置。
 */
export interface ProviderPreset {
    /** 稳定的预设标识，用于测试与匹配结果。 */
    readonly id: string;
    /** 展示名称。 */
    readonly name: string;
    /** 创建连接时使用的适配器家族。 */
    readonly family: string;
    /** 创建连接时预填的端点；省略时使用家族默认端点。 */
    readonly baseURL?: string;
    /** 该预设使用的线格式协议。 */
    readonly protocol: ProviderProtocol;
    /** 预设的一句话说明。 */
    readonly description: string;
    /** 供应商品牌图标标识。 */
    readonly icon: ProviderIconId;
    /** 获取 API key 的官方页面。 */
    readonly apiKeyURL: string;
}

/** 当前 UI 内置的供应商品牌图标。 */
export type ProviderIconId = "mistral";

const OPENAI_COMPATIBLE: ProviderProtocol = {
    family: "openai-compatible",
    label: "OpenAI compatible",
    description: "Chat Completions API at a custom endpoint.",
    requiresEndpoint: true,
};

const ANTHROPIC: ProviderProtocol = {
    family: "anthropic",
    label: "Anthropic",
    description: "Anthropic Messages API.",
    requiresEndpoint: false,
};

const GOOGLE: ProviderProtocol = {
    family: "google",
    label: "Google",
    description: "Google GenerateContent API.",
    requiresEndpoint: false,
};

/** 当前可创建的协议；顺序即 Add Provider 菜单顺序。 */
export const PROVIDER_PROTOCOLS: readonly ProviderProtocol[] = [OPENAI_COMPATIBLE, ANTHROPIC, GOOGLE];

/** 当前内置的供应商预设。 */
export const PROVIDER_PRESETS: readonly ProviderPreset[] = [{
    id: "mistral",
    name: "Mistral AI",
    family: OPENAI_COMPATIBLE.family,
    baseURL: "https://api.mistral.ai/v1",
    protocol: OPENAI_COMPATIBLE,
    description: "Mistral AI models through the OpenAI-compatible API.",
    icon: "mistral",
    apiKeyURL: "https://console.mistral.ai/api-keys",
}];

const FAMILY_LABELS: Readonly<Record<string, string>> = {
    openai: "OpenAI",
    "openai-compatible": "OpenAI compatible",
    anthropic: "Anthropic",
    google: "Google",
    deepseek: "DeepSeek",
    openrouter: "OpenRouter",
    "opencode-go": "OpenCode Go",
};

const FAMILY_ENDPOINT_OVERRIDABLE: Readonly<Record<string, boolean>> = {
    openai: true,
    "openai-compatible": true,
    anthropic: false,
    google: true,
    deepseek: false,
    openrouter: false,
    "opencode-go": false,
};

/** 返回界面展示的供应商标识；未知家族原样返回。 */
export function providerFamilyLabel(family: string): string {
    return FAMILY_LABELS[family] ?? family;
}

/** 判定该家族是否接受连接级端点覆盖；未知家族按配置解析的默认值处理。 */
export function providerFamilyAcceptsEndpoint(family: string): boolean {
    return FAMILY_ENDPOINT_OVERRIDABLE[family] ?? true;
}

/** 返回协议菜单中对应家族的标签；未登记家族回落到供应商标识。 */
export function providerProtocolLabel(family: string): string {
    return PROVIDER_PROTOCOLS.find(protocol => protocol.family === family)?.label ?? providerFamilyLabel(family);
}

/** 判定该家族创建连接时是否必须声明端点。 */
export function providerFamilyRequiresEndpoint(family: string): boolean {
    return PROVIDER_PROTOCOLS.find(protocol => protocol.family === family)?.requiresEndpoint ?? false;
}

/**
 * 判定连接是否由该预设配置。
 *
 * @remarks
 * 预设声明端点时只比较端点，使既有连接不必迁移到预设的家族即可显示为已配置。
 */
export function matchesProviderPreset(connection: BrowserSettingsConnection, preset: ProviderPreset): boolean {
    if (preset.baseURL === undefined) return connection.family === preset.family;
    return connection.baseURL !== undefined && normalizeEndpoint(connection.baseURL) === normalizeEndpoint(preset.baseURL);
}

/** 在已有连接名中生成不重复的预设默认名。 */
export function uniqueConnectionName(base: string, connections: readonly BrowserSettingsConnection[]): string {
    const taken = new Set(connections.map(connection => connection.name));
    if (!taken.has(base)) return base;
    let suffix = 2;
    while (taken.has(`${base}-${suffix}`)) suffix += 1;
    return `${base}-${suffix}`;
}

/**
 * 把已声明连接分配到预设与其余连接。
 *
 * @returns `matched` 以预设标识为键；`others` 保持传入顺序。
 */
export function matchProviderPresets(
    connections: readonly BrowserSettingsConnection[],
    presets: readonly ProviderPreset[],
): {
    readonly matched: ReadonlyMap<string, BrowserSettingsConnection>;
    readonly others: readonly BrowserSettingsConnection[];
} {
    const matched = new Map<string, BrowserSettingsConnection>();
    const claimed = new Set<BrowserSettingsConnection>();
    for (const preset of presets) {
        const connection = connections.find(candidate => matchesProviderPreset(candidate, preset));
        if (connection === undefined) continue;
        matched.set(preset.id, connection);
        claimed.add(connection);
    }
    return { matched, others: connections.filter(connection => !claimed.has(connection)) };
}

function normalizeEndpoint(value: string): string {
    return value.trim().replace(/\/+$/, "");
}
