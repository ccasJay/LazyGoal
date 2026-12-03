import type { TransientModelFailureReason } from "../../execution-control/src/index";

const MAX_MODEL_FAILURE_DETAIL_LENGTH = 160;

/** 同一模型请求允许的总调用次数：首次调用加 5 次自动重试。 */
export const MAX_MODEL_REQUEST_ATTEMPTS = 6;

const TRANSIENT_FAILURE_SUMMARY: Readonly<Record<TransientModelFailureReason, string>> = {
    rate_limited: "the provider rate limited the request",
    service_unavailable: "the provider service was unavailable",
    connection: "the connection to the provider failed",
    timeout: "the connection to the provider timed out",
};

/**
 * 将模型请求失败细节脱敏并裁剪到安全有界长度。
 *
 * @remarks
 * 用于兜底过滤凭据令牌、URL 查询参数中的密钥以及超长文本，确保写入 Trajectory
 * 与 Run 终态的失败原因不包含敏感信息。
 *
 * @param detail - 原始失败细节。
 * @returns 脱敏且长度不超过 160 字符的摘要；空文本时返回 `undefined`。
 *
 * @example
 * ```ts
 * const safe = sanitizeModelFailureDetail("ECONNREFUSED: connect failed");
 * ```
 */
export function sanitizeModelFailureDetail(detail: string | undefined): string | undefined {
    if (detail === undefined) return undefined;
    const redacted = detail
        .replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]")
        .replace(/([?&](?:api[_-]?key|access[_-]?token|token|key|secret|password)=)[^&\s]+/gi, "$1[REDACTED]")
        .replace(/\b((?:api[_-]?key|access[_-]?token|token|secret|password)\s*[:=]\s*)\S+/gi, "$1[REDACTED]")
        .replace(/\bsk-[A-Za-z0-9_-]{6,}\b/g, "[REDACTED]")
        .replace(/\s+/g, " ")
        .trim();
    if (redacted.length === 0) return undefined;
    if (redacted.length <= MAX_MODEL_FAILURE_DETAIL_LENGTH) return redacted;
    return `${redacted.slice(0, MAX_MODEL_FAILURE_DETAIL_LENGTH - 1).trimEnd()}…`;
}

/**
 * 单次模型请求的稳定失败摘要。
 *
 * @example
 * ```ts
 * const attempt: ModelRequestAttemptFailure = {
 *     attempt: 1,
 *     reason: "service_unavailable",
 *     status: 503,
 *     detail: "Upstream gateway unavailable",
 * };
 * ```
 */
export interface ModelRequestAttemptFailure {
    readonly attempt: number;
    readonly reason: TransientModelFailureReason;
    readonly status?: number;
    readonly detail?: string;
}

/**
 * 同一模型请求达到 Runtime 调用上限后携带各次稳定失败摘要的终态错误。
 *
 * @example
 * ```ts
 * const failure = new ModelRequestRetriesExhaustedError([
 *     { attempt: 1, reason: "service_unavailable", status: 503, detail: "Bad Gateway" },
 * ]);
 * ```
 */
export class ModelRequestRetriesExhaustedError extends Error {
    /** @param attempts - 已发生的每次模型请求失败摘要，顺序与实际调用一致。 */
    constructor(readonly attempts: readonly ModelRequestAttemptFailure[]) {
        const lastAttempt = attempts.at(-1);
        const reason = lastAttempt === undefined
            ? "the provider request failed"
            : TRANSIENT_FAILURE_SUMMARY[lastAttempt.reason];
        const lastDetail = [...attempts]
            .reverse()
            .map((item) => sanitizeModelFailureDetail(item.detail))
            .find((item): item is string => item !== undefined);
        super(
            `Model request failed after ${attempts.length} attempts: ${reason}${
                lastDetail === undefined ? "" : ` (${lastDetail})`
            }`,
        );
        this.name = "ModelRequestRetriesExhaustedError";
    }
}
