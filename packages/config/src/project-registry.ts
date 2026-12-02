import { readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";

import { writeFileAtomic } from "./durable-file";

/**
 * 一个由用户显式添加过的项目。
 *
 * @remarks
 * `workspaceId` 与 `workspaceRoot` 在添加时由现有工作区身份计算得到，二者一一对应。
 * 目录暂时不可用时登记项保持不变；身份不随目录内容变化，因此仍可作为路由标识。
 *
 * @example
 * ```ts
 * const project: RegisteredProject = {
 *     workspaceId: "9f2c…",
 *     workspaceRoot: "/workspace/project",
 * };
 * ```
 */
export interface RegisteredProject {
    /** 按工作区身份计算的稳定标识，用于项目作用域路由。 */
    readonly workspaceId: string;
    /** 添加时规范化后的项目执行根目录。 */
    readonly workspaceRoot: string;
}

/**
 * 项目登记表文件的当前协议。
 *
 * @example
 * ```ts
 * const document: ProjectRegistryDocument = { schemaVersion: 1, projects: [] };
 * ```
 */
export interface ProjectRegistryDocument {
    /** 登记表协议版本；当前只支持 1。 */
    readonly schemaVersion: 1;
    /** 按添加顺序排列的项目；同一 `workspaceId` 最多出现一次。 */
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
 * 读取项目登记表。
 *
 * @remarks
 * 文件不存在表示用户尚未添加任何项目，返回空列表。文件存在时按当前协议整体校验：
 * 版本不是 1、条目缺字段、根目录不是绝对路径或 `workspaceId` 重复都视为损坏。
 * 读取不修改磁盘，也不判断目录当前是否仍然存在。
 *
 * @param filePath - 登记表文件绝对路径。
 * @returns 按文件顺序排列的登记项。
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
 * @param projects - 新的完整登记项列表，顺序即侧栏顺序。
 * @returns 替换完成后的 Promise。
 * @throws `ProjectRegistryFileError` 条目不符合当前协议时抛出，磁盘保持原内容。
 * @throws 底层文件系统写入失败时传播原错误。
 * @example
 * ```ts
 * await writeProjectRegistry(file, [...projects, { workspaceId, workspaceRoot }]);
 * ```
 */
export async function writeProjectRegistry(
    filePath: string,
    projects: readonly RegisteredProject[],
): Promise<void> {
    const document = parseProjectRegistryDocument({ schemaVersion: 1, projects });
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
    if (schemaVersion !== 1) {
        throw new ProjectRegistryFileError(
            `projects.json 的 schemaVersion 不受支持: ${String(schemaVersion)}`,
        );
    }
    if (!Array.isArray(projects)) {
        throw new ProjectRegistryFileError("projects.json 的 projects 必须是数组");
    }

    const seen = new Set<string>();
    const parsed = projects.map((entry: unknown, index): RegisteredProject => {
        if (typeof entry !== "object" || entry === null) {
            throw new ProjectRegistryFileError(`projects[${index}] 必须是对象`);
        }
        const { workspaceId, workspaceRoot } = entry as {
            readonly workspaceId?: unknown;
            readonly workspaceRoot?: unknown;
        };
        if (typeof workspaceId !== "string" || workspaceId.length === 0) {
            throw new ProjectRegistryFileError(`projects[${index}].workspaceId 必须是非空字符串`);
        }
        if (typeof workspaceRoot !== "string" || !isAbsolute(workspaceRoot)) {
            throw new ProjectRegistryFileError(
                `projects[${index}].workspaceRoot 必须是绝对路径`,
            );
        }
        if (seen.has(workspaceId)) {
            throw new ProjectRegistryFileError(`projects[${index}].workspaceId 重复: ${workspaceId}`);
        }
        seen.add(workspaceId);
        return { workspaceId, workspaceRoot };
    });
    return { schemaVersion: 1, projects: parsed };
}
