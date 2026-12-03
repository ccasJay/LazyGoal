import { Hono } from "hono";

import { createBrowserGoalRoutes, type BrowserGoalApiPort } from "./browser-goal-routes";

const MAX_WORKSPACE_ID_LENGTH = 128;
const PROJECTS_PATH = "/api/projects/";
const PROJECT_GOAL_PREFIX = "/api/projects/:workspaceId";

/**
 * 项目启动时无法读取的 Goal 及其稳定错误类别。
 *
 * @remarks
 * 类别只说明失败阶段，不携带快照正文或凭据：`unsupported_version` 表示快照声明的
 * schemaVersion 不是当前版本，`invalid_snapshot` 表示结构或跨字段校验失败，
 * `read_failed` 表示存储读取失败，`snapshot_missing` 表示需要读取的 Goal 没有快照。
 *
 * @example
 * ```ts
 * const diagnosis: BrowserUnreadableGoal = { goalId: "goal-1", category: "invalid_snapshot" };
 * ```
 */
export interface BrowserUnreadableGoal {
    /** 无法读取的 Goal 稳定标识。 */
    readonly goalId: string;
    /** 失败阶段的可定位分类。 */
    readonly category: "unsupported_version" | "invalid_snapshot" | "read_failed" | "snapshot_missing";
}

/**
 * 一个已打开项目可展示的稳定身份。
 *
 * @remarks
 * `unreadableGoals` 只列出本次启动被隔离、未参与自动派发的 Goal；省略表示没有。
 * 诊断不携带快照正文。
 *
 * @example
 * ```ts
 * const summary: BrowserProjectSummary = { workspaceId: "a1b2", workspaceRoot: "/workspace/project" };
 * ```
 */
export interface BrowserProjectSummary {
    /** 按工作区身份计算的稳定标识；项目作用域路由使用它定位实例。 */
    readonly workspaceId: string;
    /** 规范化后的项目执行根目录。 */
    readonly workspaceRoot: string;
    /** 本次启动被隔离的不可读 Goal 诊断。 */
    readonly unreadableGoals?: readonly BrowserUnreadableGoal[];
}

/**
 * 拒绝打开项目时的稳定原因。
 *
 * @remarks
 * 每个码对应一种可定位的失败阶段，界面据此选择文案；新增码必须在路由映射中显式处理，
 * 不依赖错误消息文本。
 *
 * @example
 * ```ts
 * const code: BrowserProjectOpenErrorCode = "project_locked";
 * ```
 */
export type BrowserProjectOpenErrorCode =
    | "project_not_found"
    | "project_locked"
    | "project_closing"
    | "project_model_configuration_required"
    | "project_settings_invalid"
    | "project_open_failed";

/**
 * 按目录打开项目的结果。
 *
 * @remarks
 * 拒绝结果区分路径无效、项目被锁定、上一实例仍在结算、Home 缺少模型配置、设置文件无效、
 * 需要读取的 Goal 快照不可读与其他启动失败。错误码是稳定契约，路由据此映射状态码，
 * 不依赖错误消息文本。
 */
export type BrowserProjectOpenResult =
    | { readonly ok: true; readonly project: BrowserProjectSummary }
    | {
        readonly ok: false;
        readonly error: BrowserProjectOpenErrorCode;
    }
    | {
        readonly ok: false;
        readonly error: "project_goal_unreadable";
        /** 阻止打开的哪个 Goal 因何不可读。 */
        readonly diagnosis: BrowserUnreadableGoal;
    };

/**
 * 关闭一个项目的请求结果。
 *
 * @remarks
 * `project_closing` 表示关闭请求的等待期限已经用尽，但资源结算仍在继续；同一项目在结算
 * 完成前不能重新打开。`project_close_failed` 表示结算未完整完成，关闭状态保留。
 *
 * @example
 * ```ts
 * const result: BrowserProjectCloseResult = { ok: false, error: "project_closing" };
 * ```
 */
export type BrowserProjectCloseResult =
    | { readonly ok: true }
    | { readonly ok: false; readonly error: "project_closing" | "project_close_failed" };

/**
 * 项目管理路由依赖的宿主端口。
 *
 * @remarks
 * 打开按目录解析项目身份；重复打开同一项目应复用现有实例。关闭成功后允许重新打开，
 * 关闭未知项目视为成功。错误分类由宿主负责，路由只映射稳定状态码。上一实例仍在结算时
 * 打开立即返回 `project_closing`，调用方应提示稍后重试而不是等待结算完成。
 *
 * @example
 * ```ts
 * const port: BrowserProjectPort = {
 *     open: async () => ({ ok: false, error: "project_open_failed" }),
 *     list: () => [],
 *     close: async () => ({ ok: true }),
 * };
 * ```
 */
export interface BrowserProjectPort {
    /** 按目录打开项目并返回其稳定身份。 */
    open(directory: string): Promise<BrowserProjectOpenResult>;
    /** 列出当前可受理请求的项目。 */
    list(): readonly BrowserProjectSummary[];
    /** 关闭一个项目；未知标识视为已关闭。结算未结束时报告 `project_closing`。 */
    close(workspaceId: string): Promise<BrowserProjectCloseResult>;
}

/**
 * 创建打开、列出与关闭项目的 HTTP 路由。
 *
 * @remarks
 * 目录不存在或规范化路径不是目录返回 `400 project_not_found`，其他进程持有项目锁返回 `409 project_locked`，
 * 上一实例仍在结算返回 `409 project_closing`，Home 没有可用的 Provider 连接返回 `409 project_model_configuration_required`，
 * `settings.json` 语法或结构无效返回 `409 project_settings_invalid`，需要读取的 Goal 快照不可读返回带诊断的
 * `409 project_goal_unreadable`，其余启动失败返回 `500 project_open_failed`。
 * 关闭成功返回 `204`；仍在结算返回 `409 project_closing`，结算未完整完成返回 `500 project_close_failed`。
 * 请求体不是含非空 `directory` 的对象时返回 `400 invalid_project_request`。外层的访问控制由挂载方负责。
 *
 * @param port - 本地项目宿主端口。
 * @returns 可挂载到本机 HTTP 服务的项目管理路由。
 * @example
 * ```ts
 * httpService.mount("/", createBrowserProjectRoutes(port));
 * ```
 */
export function createBrowserProjectRoutes(port: BrowserProjectPort): Hono {
    const routes = new Hono();

    routes.post("/api/projects", async (context) => {
        let body: unknown;
        try {
            body = await context.req.json();
        } catch {
            return context.json({ error: "invalid_project_request" }, 400);
        }
        const directory = typeof body === "object" && body !== null && "directory" in body
            ? (body as { readonly directory?: unknown }).directory
            : undefined;
        if (typeof directory !== "string" || directory.trim().length === 0) {
            return context.json({ error: "invalid_project_request" }, 400);
        }
        const result = await port.open(directory);
        if (!result.ok) {
            switch (result.error) {
                case "project_not_found":
                    return context.json({ error: result.error }, 400);
                case "project_locked":
                case "project_closing":
                case "project_model_configuration_required":
                case "project_settings_invalid":
                    return context.json({ error: result.error }, 409);
                case "project_goal_unreadable":
                    return context.json({ error: result.error, diagnosis: result.diagnosis }, 409);
                case "project_open_failed":
                    return context.json({ error: result.error }, 500);
            }
        }
        return context.json(result.project);
    });

    routes.get("/api/projects", (context) => context.json({ projects: port.list() }));

    routes.delete("/api/projects/:workspaceId", async (context) => {
        const workspaceId = context.req.param("workspaceId");
        if (workspaceId.trim().length === 0 || workspaceId.length > MAX_WORKSPACE_ID_LENGTH) {
            return context.json({ error: "invalid_workspace_id" }, 400);
        }
        try {
            const result = await port.close(workspaceId);
            return result.ok ? context.body(null, 204) : context.json({ error: result.error }, result.error === "project_closing" ? 409 : 500);
        } catch {
            return context.json({ error: "project_close_failed" }, 500);
        }
    });

    return routes;
}

/**
 * 一条挂载在项目子应用下的附加路由。
 *
 * @remarks
 * `prefix` 必须是绝对路径；路由与项目 Goal 路由共享同一子应用。
 *
 * @example
 * ```ts
 * const extra: BrowserProjectExtraRoute = {
 *     prefix: "/api",
 *     routes: createSessionMetricsRoutes(service),
 * };
 * ```
 */
export interface BrowserProjectExtraRoute {
    /** 挂载前缀；以 `/` 开头的绝对路径。 */
    readonly prefix: string;
    /** 挂载到该前缀的 Hono 子应用。 */
    readonly routes: Hono;
}

/**
 * 项目作用域 Goal 路由的端口解析入口。
 *
 * @example
 * ```ts
 * const routes = createBrowserProjectGoalRoutes({ resolve: (id) => ports.get(id) });
 * ```
 */
export interface BrowserProjectGoalRoutesOptions {
    /** 按路径中的工作区标识返回可受理请求的 Goal API 端口。 */
    resolve(workspaceId: string): BrowserGoalApiPort | undefined;
    /**
     * 为已解析的项目追加路由。
     *
     * @remarks
     * 返回的每条路由按自身 `prefix` 挂到项目子应用；只读路由以 `/api` 开头，
     * 路径不带 `/api` 的既有路由使用 `prefix: "/api"`。同一端口只调用一次，
     * 调用方应返回稳定实例。
     * @param workspaceId - 已解析项目的稳定工作区标识。
     * @returns 附加路由列表；省略时不追加。
     */
    createExtraRoutes?(workspaceId: string): readonly BrowserProjectExtraRoute[] | undefined;
}

/**
 * 把现有 Goal API 挂载到 `/api/projects/:workspaceId` 下。
 *
 * @remarks
 * 请求按路径中的 `workspaceId` 解析端口；项目段后的路径以 `/api/` 开头时原样交给
 * `createBrowserGoalRoutes`，其余简写（如 `/goals/...`）补上 `/api`。解析、状态码、
 * 结果映射与 SSE 编码因此与 Web 入口完全一致。未打开或正在关闭的项目返回
 * `404 project_not_open`。同一端口对象只构造一次子路由，调用方应让打开的项目复用
 * 稳定的端口实例。可选的额外路由按项目追加到同一子应用，用于复用 Web 现有只读路由。
 *
 * @param options - 端口解析与附加路由入口。
 * @returns 可挂载到本机 HTTP 服务的项目作用域 Goal 路由。
 * @example
 * ```ts
 * httpService.mount("/", createBrowserProjectGoalRoutes({
 *     resolve: (id) => ports.get(id),
 *     createExtraRoutes: (id) => [{ prefix: "/api", routes: metricsRoutes(id) }],
 * }));
 * ```
 */
export function createBrowserProjectGoalRoutes(options: BrowserProjectGoalRoutesOptions): Hono {
    const routes = new Hono();
    const apps = new WeakMap<BrowserGoalApiPort, Hono>();

    routes.all(`${PROJECT_GOAL_PREFIX}/*`, async (context) => {
        const workspaceId = context.req.param("workspaceId");
        const port = options.resolve(workspaceId);
        if (port === undefined) {
            return context.json({ error: "project_not_open" }, 404);
        }
        const request = context.req.raw;
        const url = new URL(request.url);
        const rest = url.pathname.startsWith(PROJECTS_PATH)
            ? url.pathname.slice(PROJECTS_PATH.length)
            : "";
        const boundary = rest.indexOf("/");
        if (boundary < 0) {
            return context.json({ error: "not_found" }, 404);
        }
        const projectPath = rest.slice(boundary);
        url.pathname = projectPath.startsWith("/api/") ? projectPath : `/api${projectPath}`;
        let app = apps.get(port);
        if (app === undefined) {
            app = createBrowserGoalRoutes(port);
            for (const extra of options.createExtraRoutes?.(workspaceId) ?? []) {
                app.route(extra.prefix, extra.routes);
            }
            apps.set(port, app);
        }
        return app.fetch(new Request(url, request));
    });

    return routes;
}
