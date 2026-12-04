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
 * 预设提供创建连接时的默认家族、名称与官方端点。只有要求连接配置显式端点的家族会写入该地址。
 */
export interface ProviderPreset {
    /** 稳定的预设标识，用于测试与匹配结果。 */
    readonly id: string;
    /** 展示名称。 */
    readonly name: string;
    /** 创建连接时使用的适配器家族。 */
    readonly family: string;
    /** 预设使用的官方 API 基础地址，设置表单只读展示。 */
    readonly endpoint: string;
    /** 该预设使用的线格式协议。 */
    readonly protocol: ProviderProtocol;
    /** 预设的一句话说明。 */
    readonly description: string;
    /** 有品牌图标时使用的标识。 */
    readonly icon?: ProviderIconId;
    /** 获取 API key 的官方页面。 */
    readonly apiKeyURL: string;
}

/** 当前 UI 内置的供应商品牌图标。 */
export type ProviderIconId = "mistral" | "opencode";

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

/** 自定义连接可选择的协议。 */
export const PROVIDER_PROTOCOLS: readonly ProviderProtocol[] = [OPENAI_COMPATIBLE, ANTHROPIC, GOOGLE];

/** 当前内置的供应商预设。 */
export const PROVIDER_PRESETS: readonly ProviderPreset[] = [{
    id: "mistral",
    name: "Mistral AI",
    family: OPENAI_COMPATIBLE.family,
    endpoint: "https://api.mistral.ai/v1",
    protocol: OPENAI_COMPATIBLE,
    description: "Mistral AI models through the OpenAI-compatible API.",
    icon: "mistral",
    apiKeyURL: "https://console.mistral.ai/api-keys",
}, {
    id: "opencode-go",
    name: "OpenCode Go",
    family: "opencode-go",
    endpoint: "https://opencode.ai/inference/go/openai/v1",
    protocol: OPENAI_COMPATIBLE,
    description: "OpenCode Go subscription models through Chat Completions.",
    icon: "opencode",
    apiKeyURL: "https://opencode.ai/console",
}, {
    id: "openrouter",
    name: "OpenRouter",
    family: "openrouter",
    endpoint: "https://openrouter.ai/api/v1",
    protocol: OPENAI_COMPATIBLE,
    description: "Models from multiple providers through Chat Completions.",
    apiKeyURL: "https://openrouter.ai/settings/keys",
}, {
    id: "anthropic",
    name: "Anthropic",
    family: ANTHROPIC.family,
    endpoint: "https://api.anthropic.com/v1",
    protocol: ANTHROPIC,
    description: "Claude models through the Anthropic Messages API.",
    apiKeyURL: "https://platform.claude.com/settings/keys",
}, {
    id: "google",
    name: "Google Gemini",
    family: GOOGLE.family,
    endpoint: "https://generativelanguage.googleapis.com/v1beta",
    protocol: GOOGLE,
    description: "Gemini models through the Google GenerateContent API.",
    apiKeyURL: "https://aistudio.google.com/apikey",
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
 * Mistral 按端点识别历史连接。使用默认端点的预设按家族匹配，显式配置了其他端点的连接单独展示。
 */
export function matchesProviderPreset(connection: BrowserSettingsConnection, preset: ProviderPreset): boolean {
    const usesOfficialEndpoint = connection.baseURL !== undefined
        && normalizeEndpoint(connection.baseURL) === normalizeEndpoint(preset.endpoint);
    if (providerFamilyRequiresEndpoint(preset.family)) return usesOfficialEndpoint;
    return connection.family === preset.family && (connection.baseURL === undefined || usesOfficialEndpoint);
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
 * @returns `matched` 按预设标识收录该供应商的全部连接，组内与 `others` 均保持传入顺序。
 */
export function matchProviderPresets(
    connections: readonly BrowserSettingsConnection[],
    presets: readonly ProviderPreset[],
): {
    readonly matched: ReadonlyMap<string, readonly BrowserSettingsConnection[]>;
    readonly others: readonly BrowserSettingsConnection[];
} {
    const matched = new Map<string, BrowserSettingsConnection[]>();
    const others: BrowserSettingsConnection[] = [];
    for (const connection of connections) {
        const preset = presets.find(candidate => matchesProviderPreset(connection, candidate));
        if (preset === undefined) {
            others.push(connection);
            continue;
        }
        const group = matched.get(preset.id);
        if (group === undefined) matched.set(preset.id, [connection]);
        else group.push(connection);
    }
    return { matched, others };
}

function normalizeEndpoint(value: string): string {
    return value.trim().replace(/\/+$/, "");
}
