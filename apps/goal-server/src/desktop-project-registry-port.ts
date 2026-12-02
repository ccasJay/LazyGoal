import { stat } from "node:fs/promises";

import type {
    BrowserProjectOpenErrorCode,
    BrowserProjectRegistryAddResult,
    BrowserProjectRegistryListResult,
    BrowserProjectRegistryOpenResult,
    BrowserProjectRegistryPort,
    BrowserRegisteredProject,
    BrowserUnreadableGoal,
} from "../../../packages/browser/src/index";
import { ProjectRegistryFileError } from "../../../packages/config/src/index";
import { LocalHost } from "./local-host";
import { openProjectForHttp } from "./project-open-result";
import { ProjectRegistry } from "./project-registry";

/** 一次打开失败留下的可定位原因。 */
interface OpenFailure {
    readonly error: BrowserProjectOpenErrorCode | "project_identity_changed";
    readonly diagnosis?: BrowserUnreadableGoal;
}

/**
 * 桌面宿主对项目登记表的实现。
 *
 * @remarks
 * 登记表只记录用户希望保留的项目；这里把登记项与本次进程的运行状态合并：已装配的实例、
 * 最近一次打开失败的原因、登记目录当前是否可用。失败原因只保留在内存中，宿主重启后项目
 * 回到 `closed`，用户重新打开即可得到新的结论。登记项不因失败被移除。
 *
 * @param options - 注册表与项目宿主。
 * @returns 供登记表路由使用的端口。
 * @example
 * ```ts
 * const port = createDesktopProjectRegistryPort({ host, registry });
 * ```
 */
export function createDesktopProjectRegistryPort(options: {
    readonly host: LocalHost;
    readonly registry: ProjectRegistry;
}): BrowserProjectRegistryPort {
    const failures = new Map<string, OpenFailure>();

    const describe = async (
        workspaceId: string,
        workspaceRoot: string,
    ): Promise<BrowserRegisteredProject> => {
        const opened = options.host.findProject(workspaceId);
        if (opened !== undefined) {
            const unreadableGoals = opened.unreadableGoals();
            return {
                workspaceId,
                workspaceRoot,
                state: "opened",
                ...(unreadableGoals.length === 0 ? {} : { unreadableGoals }),
            };
        }
        const failure = failures.get(workspaceId);
        if (failure !== undefined) {
            return {
                workspaceId,
                workspaceRoot,
                state: "failed",
                error: failure.error,
                ...(failure.diagnosis === undefined ? {} : { diagnosis: failure.diagnosis }),
            };
        }
        if (!await isDirectory(workspaceRoot)) {
            return { workspaceId, workspaceRoot, state: "unavailable", error: "directory_missing" };
        }
        return { workspaceId, workspaceRoot, state: "closed" };
    };

    return {
        async list(): Promise<BrowserProjectRegistryListResult> {
            let projects;
            try {
                projects = await options.registry.list();
            } catch (error) {
                if (error instanceof ProjectRegistryFileError) {
                    return { ok: false, error: "project_registry_invalid" };
                }
                throw error;
            }
            return {
                ok: true,
                projects: await Promise.all(projects.map((project) =>
                    describe(project.workspaceId, project.workspaceRoot))),
            };
        },

        async add(directory: string): Promise<BrowserProjectRegistryAddResult> {
            const result = await options.registry.register(directory);
            if (!result.ok) return result;
            return {
                ok: true,
                project: await describe(result.project.workspaceId, result.project.workspaceRoot),
            };
        },

        async open(workspaceId: string): Promise<BrowserProjectRegistryOpenResult> {
            let entry;
            try {
                entry = (await options.registry.list()).find((project) => project.workspaceId === workspaceId);
            } catch (error) {
                if (error instanceof ProjectRegistryFileError) {
                    return { ok: false, error: "project_registry_invalid" };
                }
                throw error;
            }
            if (entry === undefined) return { ok: false, error: "project_not_registered" };

            const result = await openProjectForHttp(options.host, entry.workspaceRoot);
            if (result.ok) {
                if (result.project.workspaceId !== workspaceId) {
                    // 登记目录现在解析到另一个工作区身份：关闭刚装配的实例，避免界面按登记
                    // 标识读写另一个项目的数据。
                    await options.host.closeProject(result.project.workspaceId).catch(() => undefined);
                    failures.set(workspaceId, { error: "project_identity_changed" });
                    return { ok: false, error: "project_identity_changed" };
                }
                failures.delete(workspaceId);
                return result;
            }
            failures.set(workspaceId, {
                error: result.error,
                ...(result.error === "project_goal_unreadable" ? { diagnosis: result.diagnosis } : {}),
            });
            return result;
        },
    };
}

async function isDirectory(path: string): Promise<boolean> {
    try {
        return (await stat(path)).isDirectory();
    } catch {
        return false;
    }
}
