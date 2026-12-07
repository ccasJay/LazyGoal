import { hasValidBearerToken } from "../../../packages/browser/src/index";
import { createHttpService } from "../../../packages/http/src/index";
import { createDesktopCorsMiddleware, readAllowedOrigins } from "./desktop-cors";

/**
 * 创建 Linux 桌面启动预览的本机 HTTP 服务。
 *
 * @remarks
 * 只提供带令牌的就绪检查，不装配项目、Provider 或执行宿主，不读取用户项目与设置。
 * 这是运行时限制，不依赖页面隐藏按钮或环境变量。
 *
 * @param token - 当前 sidecar 启动令牌。
 * @param env - 仅用于解析允许的桌面页面源。
 * @returns 与桌面 sidecar 启动、关闭协议兼容的回环服务。
 */
export function createDesktopPreviewHttpServer(token: string, env: NodeJS.ProcessEnv) {
    return createHttpService({
        middleware: [
            createDesktopCorsMiddleware(readAllowedOrigins(env)),
            async (context) => {
                context.header("cache-control", "no-store");
                context.header("x-content-type-options", "nosniff");
                if (!hasValidBearerToken(context.req.header("authorization") ?? null, token)) {
                    return context.json({ error: "unauthorized" }, 401);
                }
                if (context.req.method === "GET" && context.req.path === "/api/preview") {
                    return context.json({ mode: "linux-preview" });
                }
                return context.json({ error: "linux_preview_execution_disabled" }, 403);
            },
        ],
    });
}
