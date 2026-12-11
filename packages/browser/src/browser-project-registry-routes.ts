import { Hono, type Context } from "hono";

import type {
    BrowserProjectOpenResult,
    BrowserUnreadableGoal,
} from "./browser-project-routes";

/**
 * 一个已登记项目当前是否可用。
 *
 * @remarks
 * `opened` 表示 sidecar 已装配该项目，可受理 Goal 请求；`closed` 表示已登记但当前没有实例；
 * `failed` 表示最近一次打开失败，`unavailable` 表示项目还没有主目录或主目录当前不可用。
 * 两种不可用状态都在 `error` 中给出稳定原因，项目仍保留在侧栏。
 *
 * @example
 * ```ts
 * const state: BrowserRegisteredProjectState = "opened";
 * ```
 */
export type BrowserRegisteredProjectState = "opened" | "closed" | "failed" | "unavailable";

/**
 * 登记项目中的一个目录及其当前 Git 状态。
 *
 * @remarks
 * `path` 是添加时规范化后的绝对路径；`branch` 是该目录当前检出的 Git 分支，目录不是 Git
 * 仓库或读取失败时为 `null`；`missing` 表示该目录当前不存在，此时 `branch` 也是 `null`。
 *
 * @example
 * ```ts
 * const folder: BrowserRegisteredProjectFolder = {
 *     folderId: "f-1",
 *     path: "/workspace/project",
 *     branch: "main",
 *     missing: false,
 * };
 * ```
 */
export interface BrowserRegisteredProjectFolder {
    /** 项目内唯一的目录标识。 */
    readonly folderId: string;
    /** 添加时规范化后的目录绝对路径。 */
    readonly path: string;
    /** 该目录当前检出的 Git 分支；非 Git 仓库或读取失败为 `null`。 */
    readonly branch: string | null;
    /** 目录当前不存在。 */
    readonly missing: boolean;
}

/**
 * 登记表中的一个项目及其当前状态。
 *
 * @remarks
 * `projectId`、`name`、`mainFolderId` 与 `folders` 来自登记表，是侧栏展示与项目路由的权威
 * 身份；`state` 是本次读取时的运行状态，不写回登记表。`error` 只说明当前不可用的原因：
 * 打开错误码或 `directory_missing`。
 * 诊断不携带快照正文。
 *
 * @example
 * ```ts
 * const project: BrowserRegisteredProject = {
 *     projectId: "3f1b",
 *     name: "Desktop Suite",
 *     mainFolderId: "f-1",
 *     folders: [{ folderId: "f-1", path: "/workspace/project", branch: "main", missing: false }],
 *     state: "failed",
 *     error: "project_goal_unreadable",
 *     diagnosis: { goalId: "goal-1", category: "invalid_snapshot" },
 * };
 * ```
 */
export interface BrowserRegisteredProject {
    /** 项目稳定标识；项目作用域路由使用它定位实例。 */
    readonly projectId: string;
    /** 用户给定的项目显示名。 */
    readonly name: string;
    /** 主目录引用；项目没有主目录时为 `null`。 */
    readonly mainFolderId: string | null;
    /** 项目包含的目录及其当前 Git 状态。 */
    readonly folders: readonly BrowserRegisteredProjectFolder[];
    /** 本次读取时的运行状态。 */
    readonly state: BrowserRegisteredProjectState;
    /** 当前不可用的稳定原因；`opened` 与 `closed` 省略。 */
    readonly error?: Extract<BrowserProjectOpenResult, { readonly ok: false }>["error"]
        | "directory_missing";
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
 * 一次登记表写操作的稳定拒绝原因。
 *
 * @remarks
 * `invalid_project_request` 表示项目名、目录或目录标识不符合约束；
 * `project_not_registered` 表示没有该项目；`project_folder_not_found` 表示项目内没有该目录；
 * `project_not_found` 表示磁盘上没有该目录；`project_registry_invalid` 表示登记表文件损坏。
 *
 * @example
 * ```ts
 * const error: BrowserProjectRegistryMutationError = "project_folder_not_found";
 * ```
 */
export type BrowserProjectRegistryMutationError =
    | "invalid_project_request"
    | "project_not_registered"
    | "project_folder_not_found"
    | "project_not_found"
    | "project_registry_invalid";

/**
 * 创建项目、增删目录或设置主目录的结果。
 *
 * @remarks
 * 成功时返回登记表内的权威项目，界面据此刷新侧栏；失败时不修改磁盘。成功只表示登记表已
 * 更新，不表示项目实例已装配。
 *
 * @example
 * ```ts
 * const result: BrowserProjectRegistryMutationResult = { ok: false, error: "project_not_found" };
 * ```
 */
export type BrowserProjectRegistryMutationResult =
    | {
        readonly ok: true;
        readonly project: BrowserRegisteredProject;
        /** 仅 POST folders 返回；重复路径不改登记表，仍标明已有目录的身份。 */
        readonly folderAddition?: { readonly folderId: string; readonly added: boolean };
    }
    | { readonly ok: false; readonly error: BrowserProjectRegistryMutationError };

/**
 * 按登记标识打开项目的结果。
 *
 * @remarks
 * `project_not_registered` 表示登记表中没有该标识；`project_registry_invalid` 表示登记表
 * 文件损坏，无法定位登记项。其余拒绝原因与按登记项打开一致；项目没有主目录时返回
 * `project_main_folder_required`。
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
        readonly error: "project_not_registered" | "project_registry_invalid";
    };

/**
 * 项目登记表路由依赖的宿主端口。
 *
 * @remarks
 * 登记表的持久化与串行化由宿主负责；路由只做请求校验与状态码映射。`open` 按登记标识
 * 定位主目录，不复用调用方传入的路径；没有主目录的项目不能打开。
 *
 * @example
 * ```ts
 * const port: BrowserProjectRegistryPort = {
 *     list: async () => ({ ok: true, projects: [] }),
 *     create: async () => ({ ok: false, error: "invalid_project_request" }),
 *     addFolder: async () => ({ ok: false, error: "project_not_registered" }),
 *     removeFolder: async () => ({ ok: false, error: "project_folder_not_found" }),
 *     setMainFolder: async () => ({ ok: false, error: "project_folder_not_found" }),
 *     open: async () => ({ ok: false, error: "project_not_registered" }),
 * };
 * ```
 */
export interface BrowserProjectRegistryPort {
    /** 读取已登记项目及其当前状态。 */
    list(): Promise<BrowserProjectRegistryListResult>;
    /** 创建具名项目；提供目录时原子登记其首个主目录，省略时保留空项目。 */
    create(name: string, directory?: string): Promise<BrowserProjectRegistryMutationResult>;
    /** 规范化并把一个本地目录添加到项目。 */
    addFolder(projectId: string, directory: string): Promise<BrowserProjectRegistryMutationResult>;
    /** 从项目移除一个目录；移除主目录会让项目回到没有主目录的状态。 */
    removeFolder(projectId: string, folderId: string): Promise<BrowserProjectRegistryMutationResult>;
    /** 设置项目主目录；`null` 表示清除。 */
    setMainFolder(projectId: string, folderId: string | null): Promise<BrowserProjectRegistryMutationResult>;
    /** 按登记标识打开项目实例。 */
    open(projectId: string): Promise<BrowserProjectRegistryOpenResult>;
}

/**
 * 创建项目登记表的 HTTP 路由。
 *
 * @remarks
 * 每条路由都返回登记项或项目的当前状态：
 * `GET /api/project-registry` 登记表损坏返回 `500 project_registry_invalid`；
 * `POST /api/project-registry` 接收 `name`，名字无效返回 `400 invalid_project_request`；
 * `POST /api/project-registry/{projectId}/folders` 接收 `directory`，目录不存在返回
 * `400 project_not_found`、项目不存在返回 `404 project_not_registered`；
 * `DELETE /api/project-registry/{projectId}/folders/{folderId}` 与
 * `PUT /api/project-registry/{projectId}/main-folder`（接收 `folderId` 或 `null`）在项目或
 * 目录不存在时返回 `404`；
 * `POST /api/project-registry/{projectId}/open` 复用项目打开的状态码约定，项目没有主目录
 * 返回 `409 project_main_folder_required`。外层访问控制由挂载方负责。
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
        const body = await readJsonObject(context.req.raw);
        const name = body === undefined ? undefined : body.name;
        const directory = body?.directory;
        if (typeof name !== "string" || (directory !== undefined && (typeof directory !== "string" || !directory.trim()))) {
            return context.json({ error: "invalid_project_request" }, 400);
        }
        return mutationResponse(context, await port.create(name, directory));
    });

    routes.post("/api/project-registry/:projectId/folders", async (context) => {
        const body = await readJsonObject(context.req.raw);
        const directory = body === undefined ? undefined : body.directory;
        if (typeof directory !== "string" || directory.trim().length === 0) {
            return context.json({ error: "invalid_project_request" }, 400);
        }
        return mutationResponse(
            context,
            await port.addFolder(context.req.param("projectId"), directory),
        );
    });

    routes.delete("/api/project-registry/:projectId/folders/:folderId", async (context) => {
        return mutationResponse(
            context,
            await port.removeFolder(context.req.param("projectId"), context.req.param("folderId")),
        );
    });

    routes.put("/api/project-registry/:projectId/main-folder", async (context) => {
        const body = await readJsonObject(context.req.raw);
        const folderId = body === undefined ? undefined : body.folderId;
        if (folderId !== null && (typeof folderId !== "string" || folderId.length === 0)) {
            return context.json({ error: "invalid_project_request" }, 400);
        }
        return mutationResponse(
            context,
            await port.setMainFolder(context.req.param("projectId"), folderId),
        );
    });

    routes.post("/api/project-registry/:projectId/open", async (context) => {
        const result = await port.open(context.req.param("projectId"));
        if (!result.ok) {
            switch (result.error) {
                case "project_not_registered":
                    return context.json({ error: result.error }, 404);
                case "project_not_found":
                    return context.json({ error: result.error }, 400);
                case "project_main_folder_required":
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

function mutationResponse(context: Context, result: BrowserProjectRegistryMutationResult) {
    if (!result.ok) {
        switch (result.error) {
            case "invalid_project_request":
            case "project_not_found":
                return context.json({ error: result.error }, 400);
            case "project_not_registered":
            case "project_folder_not_found":
                return context.json({ error: result.error }, 404);
            case "project_registry_invalid":
                return context.json({ error: result.error }, 500);
        }
    }
    return context.json({ project: result.project, ...(result.folderAddition && { folderAddition: result.folderAddition }) });
}

async function readJsonObject(request: Request): Promise<Record<string, unknown> | undefined> {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return undefined;
    }
    return typeof body === "object" && body !== null ? body as Record<string, unknown> : undefined;
}
