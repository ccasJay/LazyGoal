/**
 * 生成可安全展示的凭据掩码。
 *
 * @remarks
 * 掩码只用于界面与响应展示，不能反推凭据；调用方不得把明文与掩码同时投影到同一响应。
 *
 * @param apiKey - 明文凭据。
 * @returns 空凭据返回空串；长度不超过 8 时返回纯占位符，否则附上末四位。
 * @example
 * ```ts
 * const masked = maskProviderApiKey("sk-canary-openai-abc123"); // "****c123"
 * ```
 */
export function maskProviderApiKey(apiKey: string): string {
    const trimmed = apiKey.trim();
    if (trimmed.length === 0) return "";
    if (trimmed.length <= 8) return "****";
    return `****${trimmed.slice(-4)}`;
}
