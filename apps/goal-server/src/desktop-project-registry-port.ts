import { execFile as execFileCallback } from "node:child_process";
import { stat } from "node:fs/promises";
import { promisify } from "node:util";

import type {
    BrowserProjectOpenErrorCode,
    BrowserProjectOpenResult,
    BrowserProjectRegistryListResult,
    BrowserProjectRegistryMutationResult,
    BrowserProjectRegistryOpenResult,
    BrowserProjectRegistryPort,
    BrowserRegisteredProject,
    BrowserRegisteredProjectFolder,
    BrowserUnreadableGoal,
} from "../../../packages/browser/src/index";
import { ProjectRegistryFileError, type RegisteredProject } from "../../../packages/config/src/index";
import { LocalHost } from "./local-host";
import { openProjectForHttp } from "./project-open-result";
import { ProjectRegistry } from "./project-registry";

const execFile = promisify(execFileCallback);

/** 一次打开、重开或关闭失败留下的可定位原因。 */
interface OpenFailure {
    readonly error: BrowserProjectOpenErrorCode | "project_goal_unreadable" | "project_close_failed";
    readonly diagnosis?: BrowserUnreadableGoal;
}

/**
 * 桌面宿主对项目登记表的实现。
 *
 * @remarks
 * 登记表只记录用户希望保留的项目；这里把登记项与本次进程的运行状态合并：已装配的实例、
 * 最近一次打开失败的原因、主目录当前是否可用，以及每个目录的 Git 分支与存在性。失败原因
 * 只保留在内存中，宿主重启后项目回到 `closed`，用户重新打开即可得到新的结论。登记项不因
 * 失败被移除。
 *
 * 已打开项目的目录列表或主目录变化后，实例按新状态重开：先关闭旧实例再打开同一项目，
 * 数据目录与 Goal 快照不变，运行中的 Worker 按既有分离语义保留。重开失败时项目保持关闭
 * 状态并记录原因，不会留下半开的实例。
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

    /**
     * 关闭并重开一个仍在运行的项目实例。
     *
     * @remarks
     * 目录或主目录变化后实例装配的执行根、附加目录已经在登记表里变了；重开让运行状态与
     * 登记表一致，且不改数据目录与 Goal 快照。关闭失败或重开失败都只记录原因：项目保持
     * 关闭状态，等用户重新打开时再得到新结论。项目当前没有实例时什么都不做。
     *
     * @param project - 变更后的登记项。
     */
    const reopen = async (project: RegisteredProject): Promise<void> => {
        if (options.host.findProject(project.projectId) === undefined) return;
        try {
            await options.host.closeProject(project.projectId);
        } catch {
            // 关闭未完整完成时保留关闭状态与原因，不尝试在旧实例之上再装配一个实例。
            failures.set(project.projectId, { error: "project_close_failed" });
            return;
        }
        await openEntry(project);
    };

    /**
     * 按登记项打开项目并记录失败原因。
     *
     * @param project - 目标登记项。
     * @returns 打开后的项目摘要，或稳定的失败分类。
     */
    const openEntry = async (project: RegisteredProject): Promise<BrowserProjectOpenResult> => {
        const mainFolder = project.folders.find((folder) => folder.folderId === project.mainFolderId);
        const result = await openProjectForHttp(options.host, {
            projectId: project.projectId,
            name: project.name,
            mainFolderRoot: mainFolder?.path ?? null,
        });
        if (result.ok) {
            failures.delete(project.projectId);
            return result;
        }
        failures.set(project.projectId, {
            error: result.error,
            ...(result.error === "project_goal_unreadable" ? { diagnosis: result.diagnosis } : {}),
        });
        return result;
    };

    const describe = async (project: RegisteredProject): Promise<BrowserRegisteredProject> => {
        const folders = await Promise.all(project.folders.map(describeFolder));
        const registered = {
            projectId: project.projectId,
            name: project.name,
            mainFolderId: project.mainFolderId,
            folders,
        };
        const opened = options.host.findProject(project.projectId);
        if (opened !== undefined) {
            const unreadableGoals = opened.unreadableGoals();
            return {
                ...registered,
                state: "opened",
                ...(unreadableGoals.length === 0 ? {} : { unreadableGoals }),
            };
        }
        const failure = failures.get(project.projectId);
        if (failure !== undefined) {
            return {
                ...registered,
                state: "failed",
                error: failure.error,
                ...(failure.diagnosis === undefined ? {} : { diagnosis: failure.diagnosis }),
            };
        }
        if (project.mainFolderId === null) {
            return { ...registered, state: "unavailable", error: "project_main_folder_required" };
        }
        const mainFolder = folders.find((folder) => folder.folderId === project.mainFolderId);
        if (mainFolder === undefined || mainFolder.missing) {
            return { ...registered, state: "unavailable", error: "directory_missing" };
        }
        return { ...registered, state: "closed" };
    };

    return {
        async list(): Promise<BrowserProjectRegistryListResult> {
            const listed = await readProjects(options.registry);
            if (!listed.ok) return listed;
            return { ok: true, projects: await Promise.all(listed.projects.map(describe)) };
        },

        async create(name: string): Promise<BrowserProjectRegistryMutationResult> {
            return describeMutation(await options.registry.create(name), describe);
        },

        async addFolder(projectId: string, directory: string): Promise<BrowserProjectRegistryMutationResult> {
            return applyFolderMutation(await options.registry.addFolder(projectId, directory), describe);
        },

        async removeFolder(projectId: string, folderId: string): Promise<BrowserProjectRegistryMutationResult> {
            return applyFolderMutation(await options.registry.removeFolder(projectId, folderId), describe);
        },

        async setMainFolder(projectId: string, folderId: string | null): Promise<BrowserProjectRegistryMutationResult> {
            return applyFolderMutation(await options.registry.setMainFolder(projectId, folderId), describe);
        },

        async open(projectId: string): Promise<BrowserProjectRegistryOpenResult> {
            let entry: RegisteredProject | undefined;
            try {
                entry = await options.registry.findById(projectId);
            } catch (error) {
                if (error instanceof ProjectRegistryFileError) {
                    return { ok: false, error: "project_registry_invalid" };
                }
                throw error;
            }
            if (entry === undefined) return { ok: false, error: "project_not_registered" };
            return openEntry(entry);
        },
    };

    /**
     * 完成一次目录或主目录变更，并让已打开实例反映新状态。
     *
     * @param result - 登记表写操作结果。
     * @param describe - 项目状态投影。
     * @returns 更新后的项目；写入被拒绝时原样返回失败原因。
     */
    async function applyFolderMutation(
        result: Awaited<ReturnType<ProjectRegistry["addFolder"]>>,
        describe: (project: RegisteredProject) => Promise<BrowserRegisteredProject>,
    ): Promise<BrowserProjectRegistryMutationResult> {
        if (!result.ok) return result;
        await reopen(result.project);
        return { ok: true, project: await describe(result.project) };
    }
}

async function describeMutation(
    result: Awaited<ReturnType<ProjectRegistry["create"]>>,
    describe: (project: RegisteredProject) => Promise<BrowserRegisteredProject>,
): Promise<BrowserProjectRegistryMutationResult> {
    return result.ok ? { ok: true, project: await describe(result.project) } : result;
}

async function readProjects(
    registry: ProjectRegistry,
): Promise<
    | { readonly ok: true; readonly projects: readonly RegisteredProject[] }
    | { readonly ok: false; readonly error: "project_registry_invalid" }
> {
    try {
        return { ok: true, projects: await registry.list() };
    } catch (error) {
        if (error instanceof ProjectRegistryFileError) {
            return { ok: false, error: "project_registry_invalid" };
        }
        throw error;
    }
}

async function describeFolder(folder: RegisteredProject["folders"][number]): Promise<BrowserRegisteredProjectFolder> {
    if (!await isDirectory(folder.path)) {
        return { folderId: folder.folderId, path: folder.path, branch: null, missing: true };
    }
    return {
        folderId: folder.folderId,
        path: folder.path,
        branch: await readBranch(folder.path),
        missing: false,
    };
}

/** 读取目录当前检出的分支；非 Git 仓库、分离 HEAD 或调用失败时为 `null`。 */
async function readBranch(directory: string): Promise<string | null> {
    try {
        const { stdout } = await execFile(
            "git",
            ["-C", directory, "symbolic-ref", "--quiet", "--short", "HEAD"],
            { encoding: "utf8", maxBuffer: 1024 * 1024 },
        );
        const branch = stdout.trim();
        return branch.length === 0 ? null : branch;
    } catch {
        return null;
    }
}

async function isDirectory(path: string): Promise<boolean> {
    try {
        return (await stat(path)).isDirectory();
    } catch {
        return false;
    }
}
