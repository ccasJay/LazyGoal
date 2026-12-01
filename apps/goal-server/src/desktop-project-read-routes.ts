import {
    createBrowserArchitectureRoutes,
    createBrowserModelInputRoutes,
    createBrowserRunSpecRoutes,
    createBrowserTrajectoryRoutes,
    createBrowserWorkspaceRoutes,
    type BrowserProjectExtraRoute,
} from "../../../packages/browser/src/index";
import { createSessionMetricsRoutes } from "../../../packages/session-metrics/src/index";
import type { ProjectReadApiDependencies } from "./project-instance";

/**
 * 构造一个项目的全部只读 HTTP 路由。
 *
 * @remarks
 * workspace、architecture、trajectory、model-inputs 与 spec-drafts 复用 Web 入口的
 * 路由工厂；architecture 读取当前项目的数据目录中的指标快照，但不装配采集端口；
 * metrics 的公开路径不带 `/api` 前缀，因此挂到 `/api` 前缀下。
 * 指标路由使用同一 Origin allowlist，页面源不必与回环服务同源。
 *
 * @param dependencies - 项目 Runtime 的只读依赖视图。
 * @param allowedOrigins - 启动方注入的页面 Origin allowlist。
 * @returns 由项目子应用按前缀挂载的只读路由列表。
 * @example
 * ```ts
 * const routes = createDesktopProjectReadRoutes(project.createReadApiDependencies(), allowedOrigins);
 * ```
 */
export function createDesktopProjectReadRoutes(
    dependencies: ProjectReadApiDependencies,
    allowedOrigins: ReadonlySet<string>,
): readonly BrowserProjectExtraRoute[] {
    return [
        { prefix: "/", routes: createBrowserWorkspaceRoutes(dependencies.workspaceRoot) },
        {
            prefix: "/",
            routes: createBrowserArchitectureRoutes(dependencies.workspaceRoot, {
                workspaceDataDirectory: dependencies.workspaceDataDirectory,
            }),
        },
        {
            prefix: "/",
            routes: createBrowserTrajectoryRoutes(
                dependencies.workspaceGoalStore,
                dependencies.workspaceTrajectoryStore,
            ),
        },
        {
            prefix: "/",
            routes: createBrowserModelInputRoutes(
                dependencies.workspaceGoalStore,
                dependencies.readWorkspaceModelInputs,
                dependencies.workspaceTrajectoryStore,
            ),
        },
        {
            prefix: "/",
            routes: createBrowserRunSpecRoutes(
                dependencies.workspaceGoalStore,
                dependencies.readWorkspaceRunSpec,
            ),
        },
        {
            prefix: "/api",
            routes: createSessionMetricsRoutes(dependencies.sessionMetricsService, {
                allowOrigin: (origin) => allowedOrigins.has(origin),
            }),
        },
    ];
}
