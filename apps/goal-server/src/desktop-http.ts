import { createSupervisionManagement } from "./supervision/desktop";
import { createDesktopAssistant } from "./assistant/host";
import { randomBytes } from "node:crypto";
import {
    createBrowserHostSettingsRoutes,
    createBrowserProjectGoalRoutes,
    createBrowserProjectRegistryRoutes,
    createBrowserProjectRoutes,
    hasValidBearerToken,
} from "../../../packages/browser/src/index";
import {
    createHttpService,
    type HttpServiceAddress,
    type HttpServiceMiddleware,
} from "../../../packages/http/src/index";
import {
    acceptsEndpointOverride,
    createBuiltinCatalogSources,
    createDefaultProviderRegistry,
} from "../../../packages/llm-adapters/src/index";
import { createLlmModelCatalog } from "../../../packages/model-catalog/src/index";
import { ProjectRegistryFileError } from "../../../packages/config/src/index";
import { LocalHost, ProjectClosingError } from "./local-host";
import { createDesktopCorsMiddleware, readAllowedOrigins } from "./desktop-cors";
import { createDesktopProjectRegistryPort } from "./desktop-project-registry-port";
import { ProjectRegistry } from "./project-registry";
import { createDesktopProjectReadRoutes } from "./desktop-project-read-routes";
import { createHostSettingsPorts } from "./host-settings-ports";
import { DESKTOP_PROJECT_RUNTIME_ENV } from "./runtime";
import { CHATGPT_PLAN_CONNECTION, parseSettingsDocument, readSettingsSnapshot, resolveLazyGoalHomePaths } from "../../../packages/config/src/index";
import {
    ChatGPTPlan, CHATGPT_PLAN_BROKER_ENV, CHATGPT_PLAN_BROKER_SECRET_ENV, CHATGPT_PLAN_BROKER_PATH, planErrorCode,
} from "./chatgpt-plan";

/**
 * 桌面 sidecar 的启动配置。
 *
 * @remarks
 * `token` 由 Tauri 主进程在启动子进程时通过私有通道交付，只在本进程与主进程之间使用。
 * 所有 HTTP 路由都要求该 Bearer 令牌，不提供无需认证的静态资源入口。
 *
 * @example
 * ```ts
 * const server = createDesktopHttpServer({ token: "random-token", env: process.env });
 * ```
 */
export interface DesktopHttpServerOptions {
    /** 本次启动的随机 Bearer 令牌；不能为空。 */
    readonly token: string;
    /** 受信任的装配端可提供已打包的目标二进制；不从 WebView 或项目配置接收。 */
    readonly supervisionBinary?: string;
    /** 解析 `LAZYGOAL_HOME`、模型配置、Worker 与 `LAZYGOAL_ALLOWED_ORIGINS` 的环境；省略时使用当前进程环境。 */
    readonly env?: NodeJS.ProcessEnv;
    /** 写入 Trigger 来源的外部身份；省略时使用 `desktop-host`。 */
    readonly externalId?: string;
    /** 宿主创建隔离验收器的适配入口；默认按用户已提交的检查授权及平台隔离能力执行。 */
    readonly candidateVerifierFactory?: Parameters<typeof createDesktopAssistant>[3];
}

/**
 * 一个本地桌面 HTTP 服务及其项目宿主。
 *
 * @remarks
 * 服务只绑定 IPv4 回环地址；打开的项目由同一个 `LocalHost` 管理，Goal 路由按
 * `projectId` 委派到对应实例。项目只能通过登记表创建与打开。关闭先停止 HTTP 监听，
 * 再结算宿主中的全部项目。
 *
 * @example
 * ```ts
 * const server = createDesktopHttpServer({ token });
 * const address = await server.start(0);
 * await server.close();
 * ```
 */
export interface DesktopHttpServer {
    /** 承载所有打开项目的本地宿主。 */
    readonly host: LocalHost;
    /** 仅供受信任的宿主角色调度器使用，不通过 HTTP 暴露。 */
    readonly supervision: ReturnType<typeof createSupervisionManagement>["runtime"];
    /**
     * 在 `127.0.0.1` 监听。
     *
     * @param port - TCP 端口；省略或传 `0` 时由操作系统分配。
     * @returns 实际监听地址；端口与 Origin 由该结果报告给 Tauri 主进程。
     * @throws 重复启动、监听失败或服务已关闭时 reject。
     */
    start(port?: number): Promise<HttpServiceAddress>;
    /**
     * 停止监听并关闭所有项目。
     *
     * @remarks
     * 启动尚在进行时先等待本次启动结算，再停止监听；不会把启动阶段的拒绝留给后续关闭。
     * 关闭开始后不再接受新的启动请求。重复调用返回同一关闭结果。
     * @returns HTTP 与宿主都结算后完成；幂等。
     * @throws 任一资源未确认关闭时抛出聚合错误。
     */
    close(): Promise<void>;
}

/**
 * 创建尚未监听的桌面 sidecar HTTP 服务。
 *
 * @remarks
 * 复用 Web 入口的 Goal 路由、只读路由与 SSE 编码，只把固定的单项目数据源换成按
 * `projectId` 解析的项目实例。设置与 Provider 动作由宿主提供，打开项目之前即可用；
 * 项目登记表是项目创建、目录与主目录的唯一入口。宿主与项目作用域路由共用同一个
 * Bearer 校验。
 * 跨源请求先按 `LAZYGOAL_ALLOWED_ORIGINS` allowlist 校验；预检在 Bearer 之前结算。
 * 本函数不启动 Tauri、不选择目录，也不生成端口报告；这些由调用方在进程边界完成。
 *
 * @param options - 令牌、环境与外部身份。
 * @returns 可启动和关闭的本地服务。
 * @throws 令牌为空时立即抛出。
 * @example
 * ```ts
 * const server = createDesktopHttpServer({ token: "random-token" });
 * const address = await server.start(0);
 * ```
 */
export function createDesktopHttpServer(options: DesktopHttpServerOptions): DesktopHttpServer {
    if (options.token.length === 0) {
        throw new Error("Desktop HTTP server requires a non-empty bearer token");
    }
    const env = options.env ?? process.env;
    const allowedOrigins = readAllowedOrigins(env);
    const brokerSecret = randomBytes(32).toString("base64url");
    const projectEnv: NodeJS.ProcessEnv = { ...env, [DESKTOP_PROJECT_RUNTIME_ENV]: "1",
        [CHATGPT_PLAN_BROKER_SECRET_ENV]: brokerSecret };
    const registry = new ProjectRegistry(env);
    const host = new LocalHost({
        env: projectEnv,
        externalId: options.externalId ?? "desktop-host",
        registry,
    });
    const { settingsFile, homeDirectory } = resolveLazyGoalHomePaths(env);
    const plan = new ChatGPTPlan(env, async models => {
        for (let attempt = 0; attempt < 3; attempt++) {
            const snapshot = await readSettingsSnapshot(settingsFile, true);
            if (snapshot === undefined) break;
            const existing = parseSettingsDocument(snapshot.text).connections.find(connection => connection.name === CHATGPT_PLAN_CONNECTION);
            if (existing !== undefined && existing.chatGPTPlan !== true) {
                if (models === undefined) return;
                throw new Error("The ChatGPT plan connection name is already in use");
            }
            if (models === undefined && existing === undefined) return;
            const result = await host.writeSettings({ expected: snapshot.version, edits: [{
                path: ["providers", "openai", CHATGPT_PLAN_CONNECTION],
                value: models === undefined ? undefined : { chatGPTPlan: true, protocol: "responses", models: [...models] },
            }] });
            if (result.ok) return;
            if (result.error !== "settings_conflict") break;
        }
        throw new Error("Could not update ChatGPT plan model settings");
    });
    const guard: HttpServiceMiddleware = async (context, next) => {
        context.header("cache-control", "no-store");
        context.header("x-content-type-options", "nosniff");
        if (context.req.path === CHATGPT_PLAN_BROKER_PATH) {
            if (context.req.method !== "POST" || context.req.header("origin") !== undefined
                || !hasValidBearerToken(context.req.header("authorization") ?? null, brokerSecret)) {
                return context.json({ error: "unauthorized" }, 401);
            }
            try { return context.json({ accessToken: await plan.accessToken() }); }
            catch (error) { return context.json({ error: planErrorCode(error) }, 409); }
        }
        if (!hasValidBearerToken(context.req.header("authorization") ?? null, options.token)) {
            return context.json({ error: "unauthorized" }, 401);
        }
        await next();
    };
    const planSettings: HttpServiceMiddleware = async (context, next) => {
        const refreshingModels = context.req.path === "/api/providers/chatgpt-plan/models";
        if (!refreshingModels && context.req.path !== "/api/providers/chatgpt-plan") return next();
        try {
            if (refreshingModels) {
                if (context.req.method !== "POST") return context.json({ error: "method_not_allowed" }, 405);
                return context.json(await plan.refreshModels());
            }
            switch (context.req.method) {
                case "GET": return context.json(await plan.status());
                case "POST": return context.json({ authorizationURL: (await plan.start()).href });
                case "PATCH":
                    plan.cancel();
                    return context.json(await plan.status());
                case "DELETE": return context.json(await plan.disconnect());
                default: return context.json({ error: "method_not_allowed" }, 405);
            }
        } catch (error) {
            return context.json({ error: planErrorCode(error) }, 409);
        }
    };
    const cors = createDesktopCorsMiddleware(allowedOrigins);
    const assistant = createDesktopAssistant(homeDirectory, registry, host, options.candidateVerifierFactory);
    const supervision = createSupervisionManagement(homeDirectory,options.supervisionBinary);
    const service = createHttpService({ middleware: [cors, guard, supervision.middleware, planSettings, assistant.middleware] });
    const providerRegistry = createDefaultProviderRegistry();
    const providers = providerRegistry.definitions();
    const modelCatalog = createLlmModelCatalog({
        sources: createBuiltinCatalogSources(),
        isProtocolImplemented: protocol => providers.some(provider => provider.protocol === protocol),
    });
    service.mount("/", createBrowserHostSettingsRoutes(createHostSettingsPorts({
        env,
        mode: "desktop",
        providerFamilyIds: () => providers.map(provider => provider.id),
        hasProviderFamily: family => providerRegistry.has(family),
        acceptsEndpointOverride,
        discover: (input, options) => modelCatalog.discover(input, options),
        writeSettings: request => host.writeSettings(request),
    })));
    service.mount("/", createBrowserProjectRegistryRoutes(
        createDesktopProjectRegistryPort({ host, registry }),
    ));
    service.mount("/", createBrowserProjectRoutes({
        async list() {
            let registered;
            try {
                registered = await registry.list();
            } catch (error) {
                if (error instanceof ProjectRegistryFileError) {
                    return { ok: false, error: "project_registry_invalid" };
                }
                throw error;
            }
            const projects = host.listProjects().flatMap((project) => {
                const entry = registered.find((candidate) => candidate.projectId === project.projectId);
                return entry === undefined ? [] : [{
                    projectId: project.projectId,
                    name: entry.name,
                    mainFolderRoot: project.workspaceRoot,
                }];
            });
            return { ok: true, projects };
        },
        close: async (projectId) => {
            try {
                await host.closeProject(projectId);
                return { ok: true };
            } catch (error) {
                return { ok: false, error: error instanceof ProjectClosingError ? "project_closing" : "project_close_failed" };
            }
        },
    }));
    service.mount("/", createBrowserProjectGoalRoutes({
        resolve: (projectId) => host.findProject(projectId)?.createGoalApiPort(),
        createExtraRoutes: (projectId) => {
            const project = host.findProject(projectId);
            if (project === undefined) return undefined;
            return createDesktopProjectReadRoutes(
                project.createReadApiDependencies(),
                allowedOrigins,
                homeDirectory,
                (scope) => project.refreshArchitectureMetrics(scope),
                (executionRoot, scope) => project.refreshGoalArchitectureMetrics(executionRoot, scope),
            );
        },
    }));

    let startPromise: Promise<HttpServiceAddress> | undefined;
    let closePromise: Promise<void> | undefined;

    return {
        host,
        supervision: supervision.runtime,
        start(port = 0) {
            if (closePromise !== undefined) {
                return Promise.reject(new Error("Desktop HTTP server is closed"));
            }
            if (startPromise !== undefined) return startPromise;
            startPromise = service.start(port).then(address => {
                projectEnv[CHATGPT_PLAN_BROKER_ENV] = address.origin;
                // Only an explicit legacy Assistant request may reopen its old database.
                return address;
            }).catch((error: unknown) => {
                startPromise = undefined;
                throw error;
            });
            return startPromise;
        },
        close() {
            if (closePromise !== undefined) return closePromise;
            closePromise = (async () => {
                const failures: unknown[] = [];
                // 启动中的监听尚未交给 service.close() 的合法阶段；先等本次启动结算，
                // 否则关闭会失败并缓存该失败，而监听在关闭后继续存在。
                if (startPromise !== undefined) {
                    await startPromise.catch(() => undefined);
                }
                await plan.close();
                await supervision.close();
                try {
                    await service.close();
                } catch (error) {
                    failures.push(error);
                }
                try {
                    await assistant.close();
                } catch (error) { failures.push(error); }
                try {
                    await host.close();
                } catch (error) {
                    failures.push(error);
                }
                if (failures.length > 0) {
                    throw new AggregateError(failures, "Desktop HTTP server did not close cleanly");
                }
            })();
            return closePromise;
        },
    };
}
