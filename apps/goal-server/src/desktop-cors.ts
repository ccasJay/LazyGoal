import type { HttpServiceMiddleware } from "../../../packages/http/src/index";

const ALLOWED_ORIGINS_ENV = "LAZYGOAL_ALLOWED_ORIGINS";
const ALLOW_HEADERS = "authorization, content-type, accept";
const ALLOW_METHODS = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
const MAX_AGE_SECONDS = "600";

/**
 * 读取桌面 sidecar 允许的页面来源。
 *
 * @remarks
 * 环境变量为逗号分隔的完整 Origin；值会去掉首尾空白并忽略空项。变量缺失或为空时
 * 返回空集合，表示拒绝所有带 `Origin` 的浏览器请求。CLI 与 curl 不带 `Origin`，
 * 继续按 Bearer 令牌工作。
 *
 * @param env - 启动方注入的环境。
 * @returns 允许的来源集合；只做精确匹配，不支持通配或正则。
 * @example
 * ```ts
 * const origins = readAllowedOrigins({ LAZYGOAL_ALLOWED_ORIGINS: "tauri://localhost" });
 * ```
 */
export function readAllowedOrigins(env: NodeJS.ProcessEnv): ReadonlySet<string> {
    return new Set(
        (env[ALLOWED_ORIGINS_ENV] ?? "")
            .split(",")
            .map((origin) => origin.trim())
            .filter((origin) => origin.length > 0),
    );
}

/**
 * 创建桌面 sidecar 的跨源访问中间件。
 *
 * @remarks
 * 预检请求在 Bearer 鉴权之前由本中间件结算：允许的来源返回 204 与协商头，不允许
 * 的来源返回 403。非预检请求带 `Origin` 时先校验来源，通过后再进入下游鉴权。
 * 不带 `Origin` 的请求保持原有行为。允许的响应统一带回显的
 * `Access-Control-Allow-Origin` 与 `Vary: Origin`，包括流式响应；项目作用域路由直接
 * 返回子应用构造的 Response，预置头不会自动合并，因此在结算后再次写入最终响应。
 *
 * @param allowedOrigins - 允许精确匹配的页面来源；空集合拒绝所有带 `Origin` 的请求。
 * @returns 应挂在 Bearer 校验之前的 HTTP 中间件。
 * @example
 * ```ts
 * const guard = createDesktopCorsMiddleware(new Set(["tauri://localhost"]));
 * const service = createHttpService({ middleware: guard });
 * ```
 */
export function createDesktopCorsMiddleware(allowedOrigins: ReadonlySet<string>): HttpServiceMiddleware {
    return async (context, next) => {
        const origin = context.req.header("origin");
        if (origin === undefined) {
            await next();
            return;
        }
        if (!allowedOrigins.has(origin)) {
            return context.json({ error: "origin_not_allowed" }, 403);
        }

        context.header("access-control-allow-origin", origin);
        context.header("vary", "Origin");
        if (context.req.method === "OPTIONS") {
            context.header("access-control-allow-headers", ALLOW_HEADERS);
            context.header("access-control-allow-methods", ALLOW_METHODS);
            context.header("access-control-max-age", MAX_AGE_SECONDS);
            return context.body(null, 204);
        }
        await next();
        context.res.headers.set("access-control-allow-origin", origin);
        const vary = context.res.headers.get("vary");
        if (vary === null) {
            context.res.headers.set("vary", "Origin");
        } else if (!vary.split(",").some((value) => value.trim().toLowerCase() === "origin")) {
            context.res.headers.set("vary", `${vary}, Origin`);
        }
    };
}
