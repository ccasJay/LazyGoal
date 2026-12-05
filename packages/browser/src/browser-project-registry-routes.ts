import { Hono } from "hono";

import type {
    BrowserProjectOpenResult,
    BrowserUnreadableGoal,
} from "./browser-project-routes";

const MAX_WORKSPACE_ID_LENGTH = 128;

/**
 * 一个已登记项目当前是否可用。
 *
 * @remarks
 * `opened` 表示 sidecar 已装配该项目，可受理 Goal 请求；`closed` 表示已登记但当前没有实例；
 * `failed` 表示最近一次打开失败，`unavailable` 表示登记目录当前不可用。两种失败都在
 * `error` 中给出稳定原因，项目仍保留在侧栏。
 *
 * @example
 * ```ts
 * const state: BrowserRegisteredProjectState = "opened";
 * ```
 */
export type BrowserRegisteredProjectState = "opened" | "closed" | "failed" | "unavailable";

/**
 * 登记表中的一个项目及其当前状态。
 *
 * @remarks
 * `workspaceId` 与 `workspaceRoot` 来自登记表，是侧栏展示与项目路由的权威身份；`state`
 * 是本次读取时的运行状态，不写回登记表。`error` 只说明当前不可用的原因，可能是打开错误码、
 * `directory_missing` 或 `project_identity_changed`。诊断不携带快照正文。
 *
 * @example
 * ```ts
 * const project: BrowserRegisteredProject = {
 *     workspaceId: "a1b2",
 *     workspaceRoot: "/workspace/project",
 *     state: "failed",
 *     error: "project_goal_unreadable",
 *     diagnosis: { goalId: "goal-1", category: "invalid_snapshot" },
 * };
 * ```
 */
export interface BrowserRegisteredProject {
    /** 添加时计算出的稳定工作区标识。 */
    readonly workspaceId: string;
    /** 添加时规范化后的项目根目录。 */
    readonly workspaceRoot: string;
    /** 本次读取时的运行状态。 */
    readonly state: BrowserRegisteredProjectState;
    /** 当前不可用的稳定原因；`opened` 与 `closed` 省略。 */
    readonly error?: Extract<BrowserProjectOpenResult, { readonly ok: false }>["error"]
        | "directory_missing"
        | "project_identity_changed";
    /** 阻止打开的 Goal 诊断；仅 `project_goal_unreadable` 时存在。 */
    readonly diagnosis?: BrowserUnreadableGoal;
    /** 已打开项目本次启动被隔离的 Goal 诊断；没有时省略。 */
    readonly unreadableGoals?: readonly BrowserUnreadableGoal[];
}

/**
 * 读取登记表的结果。
 *
 * @remarks
 * `project_registry_invalid` 表示 Home 中的 `projects.json` 损坏或版本不支持；此时没有
 * 可信的项目列表，界面应提示修复文件后重试，而不是显示空列表。
 *
 * @example
 * ```ts
 * const result: BrowserProjectRegistryListResult = { ok: true, projects: [] };
 * ```
 */
export type BrowserProjectRegistryListResult =
    | { readonly ok: true; readonly projects: readonly BrowserRegisteredProject[] }
    | { readonly ok: false; readonly error: "project_registry_invalid" };

/**
 * 登记一个本地目录的结果。
 *
 * @remarks
 * 重复添加同一目录返回已有条目，不追加第二条。成功只表示登记表已更新，不表示项目实例
 * 已装配；打开仍由项目打开入口完成。
 *
 * @example
 * ```ts
 * const result: BrowserProjectRegistryAddResult = { ok: false, error: "project_not_found" };
 * ```
 */
export type BrowserProjectRegistryAddResult =
    | { readonly ok: true; readonly project: BrowserRegisteredProject }
    | {
        readonly ok: false;
        readonly error: "project_not_found" | "project_registry_invalid" | "invalid_project_request";
    };

/**
 * 按登记标识打开项目的结果。
 *
 * @remarks
 * `project_not_registered` 表示登记表中没有该标识；`project_identity_changed` 表示登记目录
 * 现在解析出的工作区身份与登记项不同，宿主拒绝打开以免读写另一个项目的数据；
 * `project_registry_invalid` 表示登记表文件损坏，无法定位登记目录。其余拒绝原因与按目录
 * 打开一致。
 *
 * @example
 * ```ts
 * const result: BrowserProjectRegistryOpenResult = { ok: false, error: "project_not_registered" };
 * ```
 */
export type BrowserProjectRegistryOpenResult =
    | BrowserProjectOpenResult
    | {
        readonly ok: false;
        readonly error: "project_not_registered" | "project_identity_changed" | "project_registry_invalid";
    };

/**
 * 项目登记表路由依赖的宿主端口。
 *
 * @remarks
 * 登记表的持久化与串行化由宿主负责；路由只做请求校验与状态码映射。`open` 按登记标识
 * 定位目录，不复用调用方传入的路径。
 *
 * @example
 * ```ts
 * const port: BrowserProjectRegistryPort = {
 *     list: async () => ({ ok: true, projects: [] }),
 *     add: async () => ({ ok: false, error: "project_not_found" }),
 *     open: async () => ({ ok: false, error: "project_not_registered" }),
 * };
 * ```
 */
export interface BrowserProjectRegistryPort {
    /** 读取已登记项目及其当前状态。 */
    list(): Promise<BrowserProjectRegistryListResult>;
    /** 规范化并登记一个本地目录。 */
    add(directory: string): Promise<BrowserProjectRegistryAddResult>;
    /** 按登记标识打开项目实例。 */
    open(workspaceId: string): Promise<BrowserProjectRegistryOpenResult>;
}

/**
 * 创建项目登记表的 HTTP 路由。
 *
 * @remarks
 * `GET /api/project-registry` 返回登记项与当前状态，登记表损坏返回 `500 project_registry_invalid`。
 * `POST /api/project-registry` 接收 `directory`，目录无效返回 `400 project_not_found`，
 * 请求体无效返回 `400 invalid_project_request`。`POST /api/project-registry/{workspaceId}/open`
 * 复用按目录打开的状态码约定；未登记返回 `404 project_not_registered`，身份变化返回
 * `409 project_identity_changed`。外层访问控制由挂载方负责。
 *
 * @param port - 项目登记表宿主端口。
 * @returns 可挂载到本机 HTTP 服务的登记表路由。
 * @example
 * ```ts
 * httpService.mount("/", createBrowserProjectRegistryRoutes(port));
 * ```
 */
export function createBrowserProjectRegistryRoutes(port: BrowserProjectRegistryPort): Hono {
    const routes = new Hono();

    routes.get("/api/project-registry", async (context) => {
        const result = await port.list();
        if (!result.ok) return context.json({ error: result.error }, 500);
        return context.json({ projects: result.projects });
    });

    routes.post("/api/project-registry", async (context) => {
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
        const result = await port.add(directory);
        if (!result.ok) {
            switch (result.error) {
                case "invalid_project_request":
                case "project_not_found":
                    return context.json({ error: result.error }, 400);
                case "project_registry_invalid":
                    return context.json({ error: result.error }, 500);
            }
        }
        return context.json({ project: result.project });
    });

    routes.post("/api/project-registry/:workspaceId/open", async (context) => {
        const workspaceId = context.req.param("workspaceId");
        if (workspaceId.trim().length === 0 || workspaceId.length > MAX_WORKSPACE_ID_LENGTH) {
            return context.json({ error: "invalid_workspace_id" }, 400);
        }
        const result = await port.open(workspaceId);
        if (!result.ok) {
            switch (result.error) {
                case "project_not_registered":
                    return context.json({ error: result.error }, 404);
                case "project_not_found":
                    return context.json({ error: result.error }, 400);
                case "project_identity_changed":
                case "project_locked":
                case "project_closing":
                case "project_model_configuration_required":
                case "project_settings_invalid":
                    return context.json({ error: result.error }, 409);
                case "project_goal_unreadable":
                    return context.json({ error: result.error, diagnosis: result.diagnosis }, 409);
                case "project_open_failed":
                case "project_registry_invalid":
                    return context.json({ error: result.error }, 500);
            }
        }
        return context.json(result.project);
    });

    return routes;
}
