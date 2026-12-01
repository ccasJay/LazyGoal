import {
    createBrowserArchitectureRoutes,
    createBrowserModelInputRoutes,
    createBrowserRunSpecRoutes,
    createBrowserTrajectoryRoutes,
    createBrowserWorkspaceRoutes,
    type BrowserProjectExtraRoute,
    type CrapRefreshResult,
} from "../../../packages/browser/src/index";
import { createSessionMetricsRoutes } from "../../../packages/session-metrics/src/index";
import type { ProjectReadApiDependencies } from "./project-instance";

/**
 * 构造项目查询和架构指标采集的 HTTP 路由。
 *
 * @remarks
 * workspace、architecture、trajectory、model-inputs 与 spec-drafts 复用 Web 入口的
 * 路由工厂；architecture 从当前项目的数据目录读取快照，并通过项目端口启动采集。
 * metrics 的公开路径不带 `/api` 前缀，因此挂到 `/api` 前缀下。
 * 指标路由使用同一 Origin allowlist，页面源不必与回环服务同源。
 *
 * @param dependencies - 项目 Runtime 的只读依赖视图。
 * @param allowedOrigins - 启动方注入的页面 Origin allowlist。
 * @param refreshMetrics - 绑定到同一个项目的指标采集入口。
 * @returns 由项目子应用按前缀挂载的路由列表。
 * @example
 * ```ts
 * const routes = createDesktopProjectReadRoutes(
 *     project.createReadApiDependencies(), allowedOrigins, (scope) => project.refreshArchitectureMetrics(scope),
 * );
 * ```
 */
export function createDesktopProjectReadRoutes(
    dependencies: ProjectReadApiDependencies,
    allowedOrigins: ReadonlySet<string>,
    refreshMetrics: (scope: string) => Promise<CrapRefreshResult>,
): readonly BrowserProjectExtraRoute[] {
    return [
        { prefix: "/", routes: createBrowserWorkspaceRoutes(dependencies.workspaceRoot) },
        {
            prefix: "/",
            routes: createBrowserArchitectureRoutes(dependencies.workspaceRoot, {
                workspaceDataDirectory: dependencies.workspaceDataDirectory,
                refreshMetrics,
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
