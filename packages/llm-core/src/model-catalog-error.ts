/**
 * 模型目录请求失败分类。
 *
 * @remarks
 * 区分凭据故障、网络超时与非法响应；鉴权、权限与协议错误禁止目录降级。
 *
 * @example
 * ```ts
 * const kind: ModelCatalogErrorKind = "timeout";
 * ```
 */
export type ModelCatalogErrorKind =
    | "cancelled"
    | "authentication"
    | "permission"
    | "timeout"
    | "unavailable"
    | "unsupported"
    | "protocol";

/**
 * 模型目录查询与校验错误。
 *
 * @remarks
 * 封装脱敏错误分类，不包含 API Key、Authorization 头或任意敏感响应正文。
 * 目录实现依据 `kind` 决定是否降级到静态声明；Provider 适配器负责在原生接口边界构造该错误。
 *
 * @example
 * ```ts
 * throw new ModelCatalogError("authentication", "Authentication failed for provider openai", 401);
 * ```
 */
export class ModelCatalogError extends Error {
    /** 稳定的错误标识。 */
    public readonly code = "MODEL_CATALOG_ERROR" as const;

    /**
     * @param kind - 抽象错误类型。
     * @param message - 脱敏错误描述。
     * @param status - 可选的 HTTP 状态码。
     */
    constructor(
        public readonly kind: ModelCatalogErrorKind,
        message: string,
        public readonly status?: number | undefined,
    ) {
        super(message);
        this.name = "ModelCatalogError";
    }
}
