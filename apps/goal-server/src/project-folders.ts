import { resolve } from "node:path";

import type { RegisteredProject } from "../../../packages/config/src/index";
import type { ProjectRegistry } from "./project-registry";

/**
 * 读取登记表中的项目。
 *
 * @remarks
 * 登记表是项目身份、主目录与已挂载目录的唯一权威，因此调用方每次执行前都应重新读取，
 * 不要缓存调用结果。宿主没有登记表（单工作区宿主）时返回 `undefined`，调用方据此使用
 * 实例自身的执行根。
 *
 * @param registry - 宿主持有的项目登记表；省略时表示宿主没有登记表。
 * @param projectId - 项目稳定标识。
 * @returns 登记项；项目已不在登记表中时返回 `undefined`。
 * @throws `ProjectRegistryFileError` 登记表损坏或版本不支持时抛出。
 * @example
 * ```ts
 * const project = await readRegisteredProject(registry, "3f1b…");
 * ```
 */
export async function readRegisteredProject(
    registry: ProjectRegistry | undefined,
    projectId: string,
): Promise<RegisteredProject | undefined> {
    return registry === undefined ? undefined : registry.findById(projectId);
}

/**
 * 读取项目当前主目录的绝对路径。
 *
 * @param project - 登记项，或 `undefined`。
 * @returns 主目录路径；项目没有主目录时为 `undefined`。
 * @example
 * ```ts
 * const main = mainFolderPath(project);
 * ```
 */
export function mainFolderPath(project: RegisteredProject | undefined): string | undefined {
    if (project === undefined || project.mainFolderId === null) return undefined;
    return project.folders.find((folder) => folder.folderId === project.mainFolderId)?.path;
}

/**
 * 读取项目当前挂载的附加目录。
 *
 * @remarks
 * 附加目录是已挂载目录中排除主根后的规范化绝对路径，供工具与沙箱扩大合法路径集合：
 * 它只增加可达目录，不改变权限与审批裁决。同一项目内路径不重复。
 *
 * @param project - 登记项，或 `undefined`。
 * @param mainRoot - 本次执行使用的主根；与之相同的目录不会重复出现。
 * @returns 附加目录绝对路径；没有其他已挂载目录时为空数组。
 * @example
 * ```ts
 * const roots = additionalFolderRoots(project, "/workspace/project");
 * ```
 */
export function additionalFolderRoots(
    project: RegisteredProject | undefined,
    mainRoot: string,
): readonly string[] {
    if (project === undefined) return [];
    return project.folders
        .map((folder) => resolve(folder.path))
        .filter((path) => path !== resolve(mainRoot));
}

/**
 * 判定一个目录是否属于项目当前挂载的目录。
 *
 * @remarks
 * 比较规范化后的绝对路径，与目录当前是否存在于磁盘无关：登记在册但暂时移走的目录仍算
 * 已挂载，重新挂载同一路径后旧 Goal 无需改写快照即可继续执行。
 *
 * @param project - 登记项，或 `undefined`。
 * @param directory - 待判定的绝对路径。
 * @returns 目录在本项目的挂载列表中时为 `true`。
 * @example
 * ```ts
 * const mounted = isFolderMounted(project, "/workspace/project");
 * ```
 */
export function isFolderMounted(project: RegisteredProject | undefined, directory: string): boolean {
    if (project === undefined) return false;
    return project.folders.some((folder) => resolve(folder.path) === resolve(directory));
}
