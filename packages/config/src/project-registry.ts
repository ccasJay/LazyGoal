import { readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";

import { writeFileAtomic } from "./durable-file";

/** 项目名允许的最大字符数。 */
export const PROJECT_NAME_MAX_LENGTH = 72;

/**
 * 项目下的一个本地目录。
 *
 * @remarks
 * `folderId` 在所属项目内唯一，是主目录引用与目录删除的稳定标识；`path` 是添加时
 * `realpath` 规范化后的绝对路径。同一 Git 仓库的不同子目录是不同的 folder。
 *
 * @example
 * ```ts
 * const folder: RegisteredProjectFolder = { folderId: "f-1", path: "/workspace/project" };
 * ```
 */
export interface RegisteredProjectFolder {
    /** 项目内唯一的目录标识。 */
    readonly folderId: string;
    /** 添加时规范化后的目录绝对路径。 */
    readonly path: string;
}

/**
 * 一个已登记项目。
 *
 * @remarks
 * 项目身份是 `projectId`，与目录和 Git 仓库身份无关：项目可以暂时没有任何目录，
 * 目录被移走也不改变身份。`name` 是用户给定的显示名，落盘时已 `trim` 且长度在
 * 1..{@link PROJECT_NAME_MAX_LENGTH} 之间。`mainFolderId` 必须引用本项目的某个
 * folder 或为 `null`（没有主目录）。
 *
 * @example
 * ```ts
 * const project: RegisteredProject = {
 *     projectId: "3f1b…",
 *     name: "Desktop Suite",
 *     mainFolderId: "f-1",
 *     folders: [{ folderId: "f-1", path: "/workspace/project" }],
 * };
 * ```
 */
export interface RegisteredProject {
    /** 与目录无关的稳定项目标识，用于项目作用域路由与项目数据目录。 */
    readonly projectId: string;
    /** 用户给定的项目显示名。 */
    readonly name: string;
    /** 主目录引用；项目没有目录或用户未指定主目录时为 `null`。 */
    readonly mainFolderId: string | null;
    /** 项目包含的本地目录；同一项目内路径不重复。 */
    readonly folders: readonly RegisteredProjectFolder[];
}

/**
 * 项目登记表文件的当前协议。
 *
 * @example
 * ```ts
 * const document: ProjectRegistryDocument = { schemaVersion: 2, projects: [] };
 * ```
 */
export interface ProjectRegistryDocument {
    /** 登记表协议版本；当前只支持 2。 */
    readonly schemaVersion: 2;
    /** 按用户创建顺序排列的项目；`projectId` 全局唯一。 */
    readonly projects: readonly RegisteredProject[];
}

/** 项目登记表文件损坏、版本不支持或条目自相矛盾时抛出的错误。 */
export class ProjectRegistryFileError extends Error {
    /** 稳定错误码，供宿主映射 HTTP 状态。 */
    readonly code = "INVALID_PROJECT_REGISTRY_FILE" as const;

    /**
     * @param message - 可定位的失败说明。
     */
    constructor(message: string) {
        super(message);
        this.name = "ProjectRegistryFileError";
    }
}

/**
 * 把用户输入的项目名规范化为落盘形式。
 *
 * @remarks
 * 首尾空白不属于项目名。返回值仍需按 {@link PROJECT_NAME_MAX_LENGTH} 判断长度；
 * 本函数不拒绝空串，由调用方区分「没有输入」与「输入全是空白」。
 *
 * @param name - 用户给定的原始项目名。
 * @returns 去掉首尾空白后的项目名。
 * @example
 * ```ts
 * const name = normalizeProjectName("  Desktop Suite ");
 * // "Desktop Suite"
 * ```
 */
export function normalizeProjectName(name: string): string {
    return name.trim();
}

/**
 * 读取项目登记表。
 *
 * @remarks
 * 文件不存在表示用户尚未创建任何项目，返回空列表。文件存在时按当前协议整体校验：
 * 版本不是 2、条目缺字段、项目名为空或超过长度上限、目录不是绝对路径、
 * `projectId` 或项目内 `folderId` 重复、`mainFolderId` 引用不存在的 folder 都视为
 * 损坏。读取不修改磁盘，也不判断目录当前是否仍然存在。
 *
 * @param filePath - 登记表文件绝对路径。
 * @returns 按文件顺序排列的项目。
 * @throws `ProjectRegistryFileError` 文件无法解析或不符合当前协议时抛出。
 * @throws 底层文件系统读取失败时传播原错误。
 * @example
 * ```ts
 * const projects = await readProjectRegistry("/home/user/.lazygoal/projects.json");
 * ```
 */
export async function readProjectRegistry(
    filePath: string,
): Promise<readonly RegisteredProject[]> {
    let text: string;
    try {
        text = await readFile(filePath, "utf8");
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch (error) {
        throw new ProjectRegistryFileError(
            `projects.json 无法解析: ${error instanceof Error ? error.message : String(error)}`,
        );
    }
    return parseProjectRegistryDocument(parsed).projects;
}

/**
 * 原子替换项目登记表。
 *
 * @remarks
 * 写入前按当前协议自检，避免把不完整的状态落到磁盘；随后通过同目录临时文件与
 * 原子替换写入，异常退出不会留下半份文件。目录不存在时按 `0o700` 创建。
 *
 * @param filePath - 登记表文件绝对路径。
 * @param projects - 新的完整项目列表，顺序即侧栏顺序。
 * @returns 替换完成后的 Promise。
 * @throws `ProjectRegistryFileError` 条目不符合当前协议时抛出，磁盘保持原内容。
 * @throws 底层文件系统写入失败时传播原错误。
 * @example
 * ```ts
 * await writeProjectRegistry(file, [...projects, { projectId, name, mainFolderId: null, folders: [] }]);
 * ```
 */
export async function writeProjectRegistry(
    filePath: string,
    projects: readonly RegisteredProject[],
): Promise<void> {
    const document = parseProjectRegistryDocument({ schemaVersion: 2, projects });
    await writeFileAtomic(filePath, `${JSON.stringify(document, null, 2)}\n`);
}

function parseProjectRegistryDocument(value: unknown): ProjectRegistryDocument {
    if (typeof value !== "object" || value === null) {
        throw new ProjectRegistryFileError("projects.json 顶层必须是对象");
    }
    const { schemaVersion, projects } = value as {
        readonly schemaVersion?: unknown;
        readonly projects?: unknown;
    };
    if (schemaVersion !== 2) {
        throw new ProjectRegistryFileError(
            `projects.json 的 schemaVersion 不受支持: ${String(schemaVersion)}`,
        );
    }
    if (!Array.isArray(projects)) {
        throw new ProjectRegistryFileError("projects.json 的 projects 必须是数组");
    }

    const projectIds = new Set<string>();
    const parsed = projects.map((entry: unknown, index): RegisteredProject => {
        if (typeof entry !== "object" || entry === null) {
            throw new ProjectRegistryFileError(`projects[${index}] 必须是对象`);
        }
        const { projectId, name, mainFolderId, folders } = entry as {
            readonly projectId?: unknown;
            readonly name?: unknown;
            readonly mainFolderId?: unknown;
            readonly folders?: unknown;
        };
        if (typeof projectId !== "string" || projectId.length === 0) {
            throw new ProjectRegistryFileError(`projects[${index}].projectId 必须是非空字符串`);
        }
        if (projectIds.has(projectId)) {
            throw new ProjectRegistryFileError(`projects[${index}].projectId 重复: ${projectId}`);
        }
        projectIds.add(projectId);

        if (typeof name !== "string") {
            throw new ProjectRegistryFileError(`projects[${index}].name 必须是字符串`);
        }
        if (name.length === 0 || name.length > PROJECT_NAME_MAX_LENGTH || name !== normalizeProjectName(name)) {
            throw new ProjectRegistryFileError(
                `projects[${index}].name 必须是去掉首尾空白后 1..${String(PROJECT_NAME_MAX_LENGTH)} 字符的名字`,
            );
        }
        if (!Array.isArray(folders)) {
            throw new ProjectRegistryFileError(`projects[${index}].folders 必须是数组`);
        }

        const folderIds = new Set<string>();
        const paths = new Set<string>();
        const parsedFolders = folders.map((folder: unknown, folderIndex): RegisteredProjectFolder => {
            if (typeof folder !== "object" || folder === null) {
                throw new ProjectRegistryFileError(
                    `projects[${index}].folders[${folderIndex}] 必须是对象`,
                );
            }
            const { folderId, path } = folder as {
                readonly folderId?: unknown;
                readonly path?: unknown;
            };
            if (typeof folderId !== "string" || folderId.length === 0) {
                throw new ProjectRegistryFileError(
                    `projects[${index}].folders[${folderIndex}].folderId 必须是非空字符串`,
                );
            }
            if (folderIds.has(folderId)) {
                throw new ProjectRegistryFileError(
                    `projects[${index}].folders[${folderIndex}].folderId 重复: ${folderId}`,
                );
            }
            folderIds.add(folderId);
            if (typeof path !== "string" || !isAbsolute(path)) {
                throw new ProjectRegistryFileError(
                    `projects[${index}].folders[${folderIndex}].path 必须是绝对路径`,
                );
            }
            if (paths.has(path)) {
                throw new ProjectRegistryFileError(
                    `projects[${index}].folders[${folderIndex}].path 重复: ${path}`,
                );
            }
            paths.add(path);
            return { folderId, path };
        });

        if (mainFolderId !== null && typeof mainFolderId !== "string") {
            throw new ProjectRegistryFileError(
                `projects[${index}].mainFolderId 必须是字符串或 null`,
            );
        }
        if (typeof mainFolderId === "string" && !folderIds.has(mainFolderId)) {
            throw new ProjectRegistryFileError(
                `projects[${index}].mainFolderId 引用了不存在的 folder: ${mainFolderId}`,
            );
        }

        return { projectId, name, mainFolderId, folders: parsedFolders };
    });
    return { schemaVersion: 2, projects: parsed };
}
