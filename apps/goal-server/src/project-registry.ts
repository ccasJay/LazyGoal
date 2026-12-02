import {
    ProjectRegistryFileError,
    readProjectRegistry,
    resolveLazyGoalHomePaths,
    serializeFileWrite,
    writeProjectRegistry,
    type RegisteredProject,
} from "../../../packages/config/src/index";
import { resolveLocalProjectIdentity } from "./project-instance";

/**
 * 添加一个项目目录的结果。
 *
 * @remarks
 * `project_not_found` 表示目录不存在或不是目录；`project_registry_invalid` 表示登记表
 * 文件损坏，调用方应先修复或删除该文件。成功时返回登记表内的权威条目，重复添加同一
 * 目录得到同一条目。
 *
 * @example
 * ```ts
 * const result = await registry.register("/workspace/project");
 * ```
 */
export type RegisterProjectResult =
    | { readonly ok: true; readonly project: RegisteredProject }
    | { readonly ok: false; readonly error: "project_not_found" | "project_registry_invalid" };

/**
 * LazyGoal Home 中的项目登记表。
 *
 * @remarks
 * 登记表记录用户显式添加过的项目，是项目侧栏的权威来源；它不表示项目实例是否已装配，
 * 后者仍由 {@link LocalHost} 管理。添加时先按现有工作区身份计算规范化路径与稳定标识，
 * 因此同一目录（含符号链接与 worktree 指向同一身份）只登记一次。读改写在进程内串行执行，
 * 写入原子替换；登记项只增不减，目录暂时不存在时保留原条目。
 *
 * @example
 * ```ts
 * const registry = new ProjectRegistry(process.env);
 * await registry.register("/workspace/project");
 * for (const project of await registry.list()) console.log(project.workspaceRoot);
 * ```
 */
export class ProjectRegistry {
    private readonly env: NodeJS.ProcessEnv;
    private readonly file: string;

    /** @param env - 解析 `LAZYGOAL_HOME` 的环境；省略时使用当前进程环境。 */
    constructor(env: NodeJS.ProcessEnv = process.env) {
        this.env = env;
        this.file = resolveLazyGoalHomePaths(env).projectRegistryFile;
    }

    /**
     * 读取已登记项目。
     *
     * @returns 按添加顺序排列的登记项；从未添加过项目时为空。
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
     * 登记一个项目目录。
     *
     * @remarks
     * 目录必须存在且可规范化为项目根；身份相同的重复添加返回已有条目，不追加第二条。
     * 并发的添加按调用顺序串行执行，全部完成时登记表同时包含每个目录。
     *
     * @param directory - 用户选择的项目根目录。
     * @returns 登记成功时的权威条目，或可映射为界面文案的失败原因。
     * @throws 底层文件系统读取或写入失败时传播原错误。
     * @example
     * ```ts
     * const result = await registry.register("/workspace/project");
     * if (result.ok) console.log(result.project.workspaceId);
     * ```
     */
    async register(directory: string): Promise<RegisterProjectResult> {
        let identity: Awaited<ReturnType<typeof resolveLocalProjectIdentity>>;
        try {
            identity = await resolveLocalProjectIdentity(directory, this.env);
        } catch (error) {
            const code = error instanceof Error ? (error as NodeJS.ErrnoException).code : undefined;
            if (code === "ENOENT" || code === "ENOTDIR") return { ok: false, error: "project_not_found" };
            throw error;
        }

        const entry: RegisteredProject = {
            workspaceId: identity.workspaceId,
            workspaceRoot: identity.workspaceRoot,
        };
        try {
            return await serializeFileWrite(this.file, async (): Promise<RegisterProjectResult> => {
                const projects = await readProjectRegistry(this.file);
                const existing = projects.find((project) => project.workspaceId === entry.workspaceId);
                if (existing !== undefined) return { ok: true, project: existing };
                await writeProjectRegistry(this.file, [...projects, entry]);
                return { ok: true, project: entry };
            });
        } catch (error) {
            if (error instanceof ProjectRegistryFileError) {
                return { ok: false, error: "project_registry_invalid" };
            }
            throw error;
        }
    }
}
