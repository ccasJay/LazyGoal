import { createSessionMetricsRoutes } from "../../../packages/session-metrics/src/index";
import { createHealthzRoutes } from "../../../packages/browser/src/index";
import {
    createHttpService,
    type HttpService,
    type HttpServiceMiddleware,
} from "../../../packages/http/src/index";
import {
    HostShutdownCoordinator,
    ProcessExitPort,
    type ExitPort,
} from "./process-exit";
import {
    createRuntimeComposition,
    type RuntimeComposition,
    type RuntimeCompositionOptions,
} from "./runtime";
import { startProject } from "./project-instance";
import { HostSettings, type HostSettingsWriteRequest, type HostSettingsWriteResult } from "./host-settings";

export { createDefaultToolPolicy, resolveWorkspaceRoot } from "./runtime";
export type { RuntimeComposition, RuntimeCompositionOptions } from "./runtime";

export interface CompositionRootOptions extends RuntimeCompositionOptions {
    /** 宿主 HTTP 中间件（含浏览器访问控制）；关闭准入由本层追加。 */
    readonly httpMiddleware?: HttpServiceMiddleware;
    /** 宿主进程退出请求实现；省略时使用 `ProcessExitPort`。 */
    readonly exitPort?: ExitPort;
}

/** HTTP 宿主和它持有的单项目运行时。
 *
 * @example
 * ```ts
 * const root = await createCompositionRoot();
 * const { project } = await root.openProject(externalId);
 * ```
 */
export interface CompositionRoot extends RuntimeComposition {
    /** 已挂载健康探针与指标路由、尚未启动的 HTTP 服务。 */
    readonly httpService: HttpService;
    /** 宿主关闭协调：结算实例后按应用决定退出。 */
    readonly shutdownCoordinator: HostShutdownCoordinator;
    /** 该宿主传给 Runtime 和 Worker 的启动环境。 */
    readonly env: NodeJS.ProcessEnv;
    /**
     * 启动项目调度与恢复，重复调用共享同一次启动。
     * @param externalId - 已通过 HTTP 宿主认证的调用者身份。
     * @returns 完成项目接管后可供 HTTP 路由使用的服务。
     */
    openProject(externalId: string): ReturnType<typeof startProject>;
    /** 停止单一项目宿主：终止仍持有 Goal 的 Worker、结算资源并释放锁；失败时抛出。 */
    closeProject(): Promise<void>;
    /**
     * 按读取版本写入宿主的 Home 设置文件，项目开关不影响该入口。
     * @returns 新版本，或保持原文件的冲突或校验失败。
     * @throws HTTP 宿主开始关闭或底层文件写入失败时抛出。
     */
    writeSettings(request: HostSettingsWriteRequest): Promise<HostSettingsWriteResult>;
}

/**
 * 装配无界面运行时并叠加 HTTP/进程宿主职责。
 *
 * @remarks
 * 由 `createRuntimeComposition` 装配执行链，HTTP 宿主通过共享项目入口启动调度和恢复。
 * 关闭协调器结算项目与 HTTP 资源后请求退出；关闭开始时拒绝 Web 写请求。
 *
 * @param options - 运行时装配选项与宿主 HTTP/退出选项。
 * @returns 无界面运行时加上 HTTP 服务与宿主关闭协调器。
 * @throws 运行时装配失败时保留原始故障；装配层自有的资源已结算。
 */
export async function createCompositionRoot(
    options: CompositionRootOptions = {},
): Promise<CompositionRoot> {
    const env = options.env ?? process.env;
    const runtime = await createRuntimeComposition({ ...options, env });
    const settings = new HostSettings(env);
    let projectStartup: ReturnType<typeof startProject> | undefined;
    let projectClose: Promise<void> | undefined;
    function closeProject(): Promise<void> {
        projectClose ??= (async () => {
            const opened = await projectStartup?.catch(() => undefined);
            await (opened === undefined ? runtime.lifecycle.close() : opened.project.closeForHostExit());
        })();
        return projectClose;
    }
    const rejectWriteAfterShutdown = (method: string): boolean =>
        (projectClose !== undefined || runtime.abortController.signal.aborted)
        && (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE");
    const shutdownAdmission: HttpServiceMiddleware = async (context, next) => {
        if (rejectWriteAfterShutdown(context.req.method)) {
            return context.json({ error: "service_shutting_down" }, 503);
        }
        await next();
    };
    const httpMiddleware: HttpServiceMiddleware = options.httpMiddleware === undefined
        ? shutdownAdmission
        : async (context, next) => {
            let rejectedForShutdown = false;
            const middlewareResult = await options.httpMiddleware!(context, async () => {
                if (rejectWriteAfterShutdown(context.req.method)) {
                    rejectedForShutdown = true;
                    return;
                }
                await next();
            });
            if (rejectedForShutdown) return context.json({ error: "service_shutting_down" }, 503);
            return middlewareResult;
        };
    const httpService = createHttpService({ middleware: httpMiddleware });
    httpService.mount("/", createHealthzRoutes());
    httpService.mount("/", createSessionMetricsRoutes(runtime.sessionMetricsService));

    return {
        ...runtime,
        get defaultModelSelection() {
            return runtime.defaultModelSelection;
        },
        get modelCatalog() {
            return runtime.modelCatalog;
        },
        httpService,
        env,
        openProject(externalId) {
            if (projectClose !== undefined || runtime.abortController.signal.aborted) {
                return Promise.reject(new Error("Project instance is closed"));
            }
            projectStartup ??= startProject({
                dataDirectory: runtime.dataDirectory,
                env,
                externalId,
                createRuntime: async () => runtime,
                gracePeriodMs: options.gracePeriodMs,
            });
            return projectStartup;
        },
        closeProject,
        writeSettings: (request) => settings.write(request),
        shutdownCoordinator: new HostShutdownCoordinator({
            lifecycle: { close: closeProject },
            exitPort: options.exitPort ?? new ProcessExitPort(),
            closeAppResources: async () => {
                const settingsClose = settings.close();
                try {
                    await httpService.close();
                } finally {
                    await settingsClose;
                }
            },
        }),
    };
}
