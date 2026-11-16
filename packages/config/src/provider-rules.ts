/**
 * 判定端点是否为可接受的 HTTP(S) URL。
 *
 * @remarks
 * 拒绝非 HTTP(S) 协议、内嵌凭据、查询参数与片段；空字符串视为不可接受。
 *
 * @param baseURL - 待校验的端点。
 * @returns 形状合法时为 `true`。
 * @example
 * ```ts
 * const ok = isAcceptableBaseUrl("https://gateway.example/v1");
 * ```
 */
export function isAcceptableBaseUrl(baseURL: string): boolean {
    let url: URL;
    try {
        url = new URL(baseURL);
    } catch {
        return false;
    }
    return (url.protocol === "https:" || url.protocol === "http:")
        && !url.username
        && !url.password
        && !url.search
        && !url.hash;
}

/**
 * 判定数值是否为正的安全整数。
 *
 * @param value - 待判定的数值。
 * @returns 有限、安全且大于零时为 `true`。
 * @example
 * ```ts
 * const isValid = isPositiveSafeInteger(4096);
 * ```
 */
export function isPositiveSafeInteger(value: number): boolean {
    return Number.isSafeInteger(value) && value > 0;
}
