import { randomUUID } from "node:crypto";
import { realpath, stat } from "node:fs/promises";
import { isAbsolute } from "node:path";

import {
    normalizeProjectName,
    PROJECT_NAME_MAX_LENGTH,
    ProjectRegistryFileError,
    readProjectRegistry,
    resolveLazyGoalHomePaths,
    resolveProjectHomePaths,
    serializeFileWrite,
    writeProjectRegistry,
    type ProjectHomePaths,
    type RegisteredProject,
} from "../../../packages/config/src/index";

/**
 * 项目登记表操作失败的可定位原因。
 *
 * @remarks
 * `project_not_registered` 表示登记表中没有该项目；`project_folder_not_found` 表示项目
 * 内没有该目录；`project_not_found` 表示磁盘上没有该目录；`invalid_project_request`
 * 表示请求内容不满足项目名或目录约束；`project_registry_invalid` 表示登记表文件损坏，
 * 调用方应先修复或删除该文件。
 *
 * @example
 * ```ts
 * const error: ProjectRegistryError = "project_not_registered";
 * ```
 */
export type ProjectRegistryError =
    | "invalid_project_request"
    | "project_not_registered"
    | "project_folder_not_found"
    | "project_not_found"
    | "project_registry_invalid";

/**
 * 一次项目登记表操作的结果。
 *
 * @remarks
 * 成功时返回登记表内的权威项目；失败时不修改磁盘。读取与写入由同一个串行队列执行，
 * 因此并发操作不会互相覆盖。
 *
 * @example
 * ```ts
 * const result = await registry.create("Desktop Suite");
 * if (result.ok) console.log(result.project.projectId);
 * ```
 */
export type ProjectRegistryResult =
    | {
        readonly ok: true;
        readonly project: RegisteredProject;
        /** 仅添加目录返回：规范化目录的身份，以及本次事务是否实际追加了条目。 */
        readonly folderAddition?: { readonly folderId: string; readonly added: boolean };
    }
    | { readonly ok: false; readonly error: ProjectRegistryError };

/**
 * LazyGoal Home 中的项目登记表。
 *
 * @remarks
 * 登记表记录用户创建的项目及其本地目录，是项目身份、项目名与主目录的唯一权威来源；
 * 它不表示项目实例是否已装配，后者仍由 {@link LocalHost} 管理。项目身份是创建时生成的
 * `projectId`，与目录内容、Git 仓库或工作区身份无关：同一仓库的两个子目录是同一项目的
 * 两个目录，项目也可以暂时没有任何目录。
 *
 * 目录在添加时按 `realpath` 规范化，同一项目内重复添加同一路径返回已有条目。读改写在
 * 进程内串行执行并原子替换文件；目录暂时不存在时保留原条目。
 *
 * @example
 * ```ts
 * const registry = new ProjectRegistry(process.env);
 * const created = await registry.create("Desktop Suite");
 * if (created.ok) await registry.addFolder(created.project.projectId, "/workspace/project");
 * for (const project of await registry.list()) console.log(project.name);
 * ```
 */
export class ProjectRegistry {
    private readonly home: ReturnType<typeof resolveLazyGoalHomePaths>;
    private readonly file: string;

    /** @param env - 解析 `LAZYGOAL_HOME` 的环境；省略时使用当前进程环境。 */
    constructor(env: NodeJS.ProcessEnv = process.env) {
        this.home = resolveLazyGoalHomePaths(env);
        this.file = this.home.projectRegistryFile;
    }

    /**
     * 读取已登记项目。
     *
     * @returns 按创建顺序排列的项目；从未创建过项目时为空。
     * @throws `ProjectRegistryFileError` 登记表损坏或版本不支持时抛出。
     * @example
     * ```ts
     * const projects = await registry.list();
     * ```
     */
    list(): Promise<readonly RegisteredProject[]> {
        return readProjectRegistry(this.file);
    }

    /**
     * 按项目标识查找登记项。
     *
     * @param projectId - 项目稳定标识。
     * @returns 登记表中的权威条目；没有该项目时为 `undefined`。
     * @throws `ProjectRegistryFileError` 登记表损坏或版本不支持时抛出。
     * @example
     * ```ts
     * const project = await registry.findById(projectId);
     * ```
     */
    async findById(projectId: string): Promise<RegisteredProject | undefined> {
        return (await readProjectRegistry(this.file)).find((project) => project.projectId === projectId);
    }

    /**
     * 解析一个项目的 Home 路径。
     *
     * @param projectId - 项目稳定标识。
     * @returns 项目数据、Goal、worktree、benchmark 与 GEPA 路径。
     * @throws `LazyGoalHomeConfigurationError` 当项目标识不能用作目录名时抛出。
     * @example
     * ```ts
     * const dataDirectory = registry.paths(projectId).projectDirectory;
     * ```
     */
    paths(projectId: string): ProjectHomePaths {
        return resolveProjectHomePaths(this.home, projectId);
    }

    /**
     * 创建空项目或登记带主目录的新项目。
     *
     * @remarks
     * 项目名会去掉首尾空白；空名或超过 72 字符时拒绝。新项目以新生成的 `projectId`
     * 追加到登记表末尾。提供目录时，先验证目录存在，再在同一次登记表写入中设为主目录。
     *
     * @param name - 用户给定的项目名。
     * @param directory - 可选的用户选定的绝对目录；缺失时创建空项目。
     * @returns 新建项目，或可映射为界面文案的失败原因。
     * @throws 底层文件系统写入失败时传播原错误。
     * @example
     * ```ts
     * const created = await registry.create("Desktop Suite");
     * ```
     */
    async create(name: string, directory?: string): Promise<ProjectRegistryResult> {
        const normalized = normalizeProjectName(name);
        if (normalized.length === 0 || normalized.length > PROJECT_NAME_MAX_LENGTH) {
            return { ok: false, error: "invalid_project_request" };
        }
        if (directory !== undefined && !isAbsolute(directory)) return { ok: false, error: "invalid_project_request" };
        const path = directory === undefined ? undefined : await resolveDirectory(directory);
        if (directory !== undefined && path === undefined) return { ok: false, error: "project_not_found" };
        const folder = path === undefined ? undefined : { folderId: randomUUID(), path };
        return this.mutate((projects) => {
            const project: RegisteredProject = {
                projectId: randomUUID(),
                name: normalized,
                mainFolderId: folder?.folderId ?? null,
                folders: folder === undefined ? [] : [folder],
            };
            return {
                projects: [...projects, project],
                write: true,
                result: { ok: true, project },
            };
        });
    }

    /**
     * 给项目添加一个本地目录。
     *
     * @remarks
     * 目录必须存在且是目录，添加时按 `realpath` 规范化；同一项目内重复添加同一路径返回
     * 已有条目，不追加第二个。两种成功结果均携带目标 folderId 与是否新建的回执（不持久化）。首次向空项目添加目录时设为主目录；之后不会替换已有选择。
     *
     * @param projectId - 目标项目标识。
     * @param directory - 用户选择的目录。
     * @returns 更新后的项目，或失败原因。
     * @throws 底层文件系统读取或写入失败时传播原错误（目录缺失已映射为结果）。
     * @example
     * ```ts
     * const added = await registry.addFolder(projectId, "/workspace/sub-project");
     * ```
     */
    async addFolder(projectId: string, directory: string): Promise<ProjectRegistryResult> {
        const path = await resolveDirectory(directory);
        if (path === undefined) return { ok: false, error: "project_not_found" };
        return this.mutate((projects) => {
            const project = projects.find((candidate) => candidate.projectId === projectId);
            if (project === undefined) return unchanged(projects, "project_not_registered");
            const existing = project.folders.find((folder) => folder.path === path);
            if (existing !== undefined) {
                return { projects, write: false, result: { ok: true, project, folderAddition: { folderId: existing.folderId, added: false } } };
            }
            const folder = { folderId: randomUUID(), path };
            const updated: RegisteredProject = {
                ...project,
                mainFolderId: project.folders.length === 0 ? folder.folderId : project.mainFolderId,
                folders: [...project.folders, folder],
            };
            return replaced(projects, project, updated, { folderId: folder.folderId, added: true });
        });
    }

    /**
     * 从项目移除一个目录。
     *
     * @remarks
     * 被移除的目录如果是主目录，项目会回到没有主目录的状态，需要重新指定后才能打开。
     * 移除只修改登记表，不触碰磁盘目录或其数据。
     *
     * @param projectId - 目标项目标识。
     * @param folderId - 项目内的目录标识。
     * @returns 更新后的项目，或失败原因。
     * @throws 底层文件系统写入失败时传播原错误。
     * @example
     * ```ts
     * const removed = await registry.removeFolder(projectId, folderId);
     * ```
     */
    removeFolder(projectId: string, folderId: string): Promise<ProjectRegistryResult> {
        return this.mutate((projects) => {
            const project = projects.find((candidate) => candidate.projectId === projectId);
            if (project === undefined) return unchanged(projects, "project_not_registered");
            if (!project.folders.some((folder) => folder.folderId === folderId)) {
                return unchanged(projects, "project_folder_not_found");
            }
            const updated: RegisteredProject = {
                ...project,
                mainFolderId: project.mainFolderId === folderId ? null : project.mainFolderId,
                folders: project.folders.filter((folder) => folder.folderId !== folderId),
            };
            return replaced(projects, project, updated);
        });
    }

    /**
     * 设置或清除项目的主目录。
     *
     * @remarks
     * 主目录决定项目的执行根；没有主目录的项目不能打开。`folderId` 必须是本项目已有的
     * 目录，传 `null` 表示清除。
     *
     * @param projectId - 目标项目标识。
     * @param folderId - 本项目的目录标识，或 `null` 表示清除主目录。
     * @returns 更新后的项目，或失败原因。
     * @throws 底层文件系统写入失败时传播原错误。
     * @example
     * ```ts
     * const updated = await registry.setMainFolder(projectId, folderId);
     * ```
     */
    setMainFolder(projectId: string, folderId: string | null): Promise<ProjectRegistryResult> {
        return this.mutate((projects) => {
            const project = projects.find((candidate) => candidate.projectId === projectId);
            if (project === undefined) return unchanged(projects, "project_not_registered");
            if (folderId !== null && !project.folders.some((folder) => folder.folderId === folderId)) {
                return unchanged(projects, "project_folder_not_found");
            }
            if (project.mainFolderId === folderId) {
                return { projects, write: false, result: { ok: true, project } };
            }
            return replaced(projects, project, { ...project, mainFolderId: folderId });
        });
    }

    /**
     * 在串行队列中读改写登记表。
     *
     * @remarks
     * `update` 只计算新状态与结果，写盘由本方法负责；登记表损坏时统一映射为
     * `project_registry_invalid`，调用方无需重复判断文件状态。
     */
    private async mutate(
        update: (projects: readonly RegisteredProject[]) => MutationOutcome,
    ): Promise<ProjectRegistryResult> {
        try {
            return await serializeFileWrite(this.file, async (): Promise<ProjectRegistryResult> => {
                const projects = await readProjectRegistry(this.file);
                const outcome = update(projects);
                if (outcome.write) await writeProjectRegistry(this.file, outcome.projects);
                return outcome.result;
            });
        } catch (error) {
            if (error instanceof ProjectRegistryFileError) {
                return { ok: false, error: "project_registry_invalid" };
            }
            throw error;
        }
    }
}

/** 一次读改写的计算结果；`write` 为 false 时登记表保持原样。 */
interface MutationOutcome {
    readonly projects: readonly RegisteredProject[];
    readonly write: boolean;
    readonly result: ProjectRegistryResult;
}

function unchanged(
    projects: readonly RegisteredProject[],
    error: ProjectRegistryError,
): MutationOutcome {
    return { projects, write: false, result: { ok: false, error } };
}

function replaced(
    projects: readonly RegisteredProject[],
    previous: RegisteredProject,
    updated: RegisteredProject,
    folderAddition?: { readonly folderId: string; readonly added: boolean },
): MutationOutcome {
    return {
        projects: projects.map((project) => project === previous ? updated : project),
        write: true,
        result: { ok: true, project: updated, ...(folderAddition && { folderAddition }) },
    };
}

/** 规范化目录路径；目录不存在或不是目录时返回 `undefined`。 */
async function resolveDirectory(directory: string): Promise<string | undefined> {
    let path: string;
    try {
        path = await realpath(directory);
        if (!(await stat(path)).isDirectory()) return undefined;
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENOENT" || code === "ENOTDIR") return undefined;
        throw error;
    }
    return path;
}
