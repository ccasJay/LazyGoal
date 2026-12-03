import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, realpath, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

/**
 * LazyGoal Home 下全局资源的路径集合。
 *
 * @example
 * ```ts
 * const paths = resolveLazyGoalHomePaths();
 * console.log(paths.agentProfilesDir);
 * ```
 */
export interface LazyGoalHomePaths {
    /** LazyGoal Home 根目录。 */
    readonly homeDirectory: string;
    /** 全局设置文件。 */
    readonly settingsFile: string;
    /** 用户显式添加过的项目登记表。 */
    readonly projectRegistryFile: string;
    /** Agent JSON Profile 目录。 */
    readonly agentProfilesDir: string;
    /** 项目作用域数据根目录；每个项目在其 `projectId` 子目录下拥有独立数据。 */
    readonly projectsDir: string;
    /** workspace 隔离目录。 */
    readonly workspacesDir: string;
    /** 可重建缓存目录。 */
    readonly cacheDir: string;
}

/**
 * 当前 workspace 的 LazyGoal Home 路径集合。
 *
 * @example
 * ```ts
 * const paths = await resolveWorkspaceHomePaths(home, process.cwd());
 * console.log(paths.goalsDirectory);
 * ```
 */
export interface WorkspaceHomePaths {
    /** 由规范化 workspace 路径计算出的稳定标识。 */
    readonly workspaceId: string;
    /** 当前 workspace 的 Home 目录。 */
    readonly workspaceDirectory: string;
    /** workspace 身份清单文件。 */
    readonly manifestFile: string;
    /** Goal 目录根；每个 Goal 的快照、Run 执行文件、Blob 与索引都在其子目录内。 */
    readonly goalsDirectory: string;
    /** Benchmark 运行根目录。 */
    readonly benchmarksDirectory: string;
    /** GEPA 运行根目录。 */
    readonly gepaDirectory: string;
    /** Benchmark 全局可重建 cache 根目录。 */
    readonly benchmarkCacheDirectory: string;
}

/**
 * 一个项目在 LazyGoal Home 中的数据路径集合。
 *
 * @remarks
 * 目录名就是项目的 `projectId`，因此项目身份不随主目录或 Git 仓库变化。Goal 快照、
 * Goal 执行文件、Worker 执行 worktree、benchmark 与 GEPA 记录都限定在该目录内。
 *
 * @example
 * ```ts
 * const paths = resolveProjectHomePaths(home, "3f1b2c");
 * console.log(paths.goalsDirectory);
 * ```
 */
export interface ProjectHomePaths {
    /** 项目稳定标识；同时是项目数据目录名。 */
    readonly projectId: string;
    /** 项目数据根目录 `<home>/projects/<projectId>`。 */
    readonly projectDirectory: string;
    /** 项目清单文件 `project.json`。 */
    readonly manifestFile: string;
    /** 该项目的 Goal 目录根。 */
    readonly goalsDirectory: string;
    /** 该项目 Goal 执行 worktree 根目录。 */
    readonly worktreesDirectory: string;
    /** 该项目 Benchmark 运行根目录。 */
    readonly benchmarksDirectory: string;
    /** 该项目 GEPA 运行根目录。 */
    readonly gepaDirectory: string;
}

/**
 * 项目清单的当前协议。
 *
 * @remarks
 * 清单只记录项目身份，用于在读取项目数据前确认目录名与内容一致；目录、项目名和
 * 主目录仍以 `projects.json` 为权威来源。
 *
 * @example
 * ```ts
 * const manifest: ProjectManifest = { schemaVersion: 1, projectId: "3f1b2c" };
 * ```
 */
export interface ProjectManifest {
    readonly schemaVersion: 1;
    readonly projectId: string;
}

/**
 * workspace 身份清单的当前协议。
 *
 * @example
 * ```ts
 * const manifest: WorkspaceManifest = {
 *     schemaVersion: 1,
 *     workspaceRoot: "/workspace/project",
 * };
 * ```
 */
export interface WorkspaceManifest {
    readonly schemaVersion: 1;
    readonly workspaceRoot: string;
}

/** Home 路径配置错误。 */
export class LazyGoalHomeConfigurationError extends Error {
    readonly code = "INVALID_LAZYGOAL_HOME" as const;

    constructor(message: string) {
        super(message);
        this.name = "LazyGoalHomeConfigurationError";
    }
}

/** workspace 身份清单协议错误。 */
export class WorkspaceManifestProtocolError extends Error {
    readonly code = "INVALID_LAZYGOAL_WORKSPACE_MANIFEST" as const;

    constructor(message: string) {
        super(message);
        this.name = "WorkspaceManifestProtocolError";
    }
}

/** 项目清单协议错误。 */
export class ProjectManifestProtocolError extends Error {
    readonly code = "INVALID_LAZYGOAL_PROJECT_MANIFEST" as const;

    constructor(message: string) {
        super(message);
        this.name = "ProjectManifestProtocolError";
    }
}

/**
 * 解析 LazyGoal Home 的全局资源路径。
 *
 * @remarks
 * `LAZYGOAL_HOME` 缺失或空白时回退到当前用户 Home 下的 `.lazygoal`；非空值必须是绝对路径。
 * 该函数是纯路径解析，不创建目录或文件，也不读取旧的 XDG 路径。
 *
 * @param env - 可选的环境变量映射。
 * @returns 全局配置、Profile、workspace 与 cache 路径。
 * @throws `LazyGoalHomeConfigurationError` 当覆盖路径不是绝对路径时抛出。
 * @example
 * ```ts
 * const home = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: "/tmp/lazygoal" });
 * console.log(home.settingsFile); // /tmp/lazygoal/settings.json
 * ```
 */
export function resolveLazyGoalHomePaths(
    env: NodeJS.ProcessEnv = process.env,
): LazyGoalHomePaths {
    const configured = env.LAZYGOAL_HOME?.trim();
    const homeDirectory = configured === undefined || configured.length === 0
        ? join(env.HOME?.trim() || homedir(), ".lazygoal")
        : configured;

    if (!isAbsolute(homeDirectory)) {
        throw new LazyGoalHomeConfigurationError(
            `LAZYGOAL_HOME 必须是绝对路径，当前值为 "${configured}"`,
        );
    }

    return {
        homeDirectory,
        settingsFile: join(homeDirectory, "settings.json"),
        projectRegistryFile: join(homeDirectory, "projects.json"),
        agentProfilesDir: join(homeDirectory, "agent-profiles"),
        projectsDir: join(homeDirectory, "projects"),
        workspacesDir: join(homeDirectory, "workspaces"),
        cacheDir: join(homeDirectory, "cache"),
    };
}

/**
 * 解析一个项目在 LazyGoal Home 中的路径。
 *
 * @remarks
 * 纯路径拼接：不校验项目是否已登记，也不创建目录或清单。`projectId` 必须是单个路径
 * 段，避免通过项目标识逃出 `projects` 目录。目录、项目名与主目录仍由登记表决定。
 *
 * @param home - 已解析的 LazyGoal Home。
 * @param projectId - 已登记的项目稳定标识。
 * @returns 该项目的数据、Goal、worktree、benchmark 与 GEPA 路径。
 * @throws `LazyGoalHomeConfigurationError` 当 `projectId` 不是单个路径段时抛出。
 * @example
 * ```ts
 * const paths = resolveProjectHomePaths(home, project.projectId);
 * console.log(paths.manifestFile); // <home>/projects/<projectId>/project.json
 * ```
 */
export function resolveProjectHomePaths(
    home: LazyGoalHomePaths,
    projectId: string,
): ProjectHomePaths {
    if (!isSinglePathSegment(projectId)) {
        throw new LazyGoalHomeConfigurationError(
            `项目标识不能用作目录名: "${projectId}"`,
        );
    }
    const projectDirectory = join(home.projectsDir, projectId);
    return {
        projectId,
        projectDirectory,
        manifestFile: join(projectDirectory, "project.json"),
        goalsDirectory: join(projectDirectory, "goals"),
        worktreesDirectory: join(projectDirectory, "worktrees"),
        benchmarksDirectory: join(projectDirectory, "benchmarks"),
        gepaDirectory: join(projectDirectory, "gepa"),
    };
}

/**
 * 解析当前 workspace 的隔离路径。
 *
 * @remarks
 * 先解析 `workspaceRoot` 的真实路径，再以 SHA-256 生成稳定 ID；此函数不创建目录或 manifest。
 *
 * @param home - 已解析的 LazyGoal Home。
 * @param workspaceRoot - workspace 根目录。
 * @returns 当前 workspace 的 Store、模型调用指标、benchmark、GEPA 与 cache 路径。
 * @throws 底层 `realpath` 无法解析 workspace 时传播文件系统错误。
 * @example
 * ```ts
 * const paths = await resolveWorkspaceHomePaths(home, "/workspace/project");
 * console.log(paths.goalsDirectory);
 * ```
 */
export async function resolveWorkspaceHomePaths(
    home: LazyGoalHomePaths,
    workspaceRoot: string,
): Promise<WorkspaceHomePaths> {
    const normalizedRoot = await realpath(workspaceRoot);
    const workspaceId = createHash("sha256").update(normalizedRoot, "utf8").digest("hex");
    const workspaceDirectory = join(home.workspacesDir, workspaceId);

    return {
        workspaceId,
        workspaceDirectory,
        manifestFile: join(workspaceDirectory, "workspace.json"),
        goalsDirectory: join(workspaceDirectory, "goals"),
        benchmarksDirectory: join(workspaceDirectory, "benchmarks"),
        gepaDirectory: join(workspaceDirectory, "gepa"),
        benchmarkCacheDirectory: join(home.cacheDir, "benchmarks"),
    };
}

/**
 * 创建并修正 LazyGoal Home 的受保护目录。
 *
 * @param paths - 已解析的 Home 路径。
 * @returns 所有目录创建和权限修正完成后的 Promise。
 * @throws 底层文件系统创建失败时抛出。
 * @example
 * ```ts
 * await ensureSecureHomeDirectories(resolveLazyGoalHomePaths());
 * ```
 */
export async function ensureSecureHomeDirectories(paths: LazyGoalHomePaths): Promise<void> {
    const directories = [
        paths.homeDirectory,
        paths.agentProfilesDir,
        paths.projectsDir,
        paths.workspacesDir,
        paths.cacheDir,
        join(paths.cacheDir, "benchmarks"),
    ];
    await Promise.all(directories.map((directory) => mkdir(directory, { recursive: true, mode: 0o700 })));
    if (process.platform !== "win32") {
        await Promise.all(directories.map((directory) => chmod(directory, 0o700)));
    }
}

/**
 * 创建或校验 workspace 身份清单。
 *
 * @remarks
 * 已有清单必须与当前 workspaceRoot 一致；首次创建通过同目录临时文件和原子替换完成。
 *
 * @param paths - 已解析的 workspace 路径。
 * @param workspaceRoot - 已规范化的 workspace 根路径。
 * @returns 清单创建或校验完成后的 Promise。
 * @throws `WorkspaceManifestProtocolError` 当清单损坏、版本不支持或根路径不一致时抛出。
 * @example
 * ```ts
 * await ensureWorkspaceManifest(paths, realWorkspaceRoot);
 * ```
 */
export async function ensureWorkspaceManifest(
    paths: WorkspaceHomePaths,
    workspaceRoot: string,
): Promise<void> {
    if (existsSync(paths.manifestFile)) {
        let parsed: unknown;
        try {
            parsed = JSON.parse(await readFile(paths.manifestFile, "utf8"));
        } catch (error) {
            throw new WorkspaceManifestProtocolError(
                `workspace.json 无法解析: ${error instanceof Error ? error.message : String(error)}`,
            );
        }
        if (!isWorkspaceManifest(parsed) || parsed.workspaceRoot !== workspaceRoot) {
            throw new WorkspaceManifestProtocolError(
                `workspace.json 与当前 workspaceRoot 不一致: ${workspaceRoot}`,
            );
        }
        if (process.platform !== "win32") await chmod(paths.manifestFile, 0o600);
        return;
    }

    await mkdir(paths.workspaceDirectory, { recursive: true, mode: 0o700 });
    if (process.platform !== "win32") await chmod(paths.workspaceDirectory, 0o700);
    const temporaryFile = join(paths.workspaceDirectory, `.workspace-${randomUUID()}.tmp`);
    await writeFile(
        temporaryFile,
        `${JSON.stringify({ schemaVersion: 1, workspaceRoot } satisfies WorkspaceManifest, null, 2)}\n`,
        { encoding: "utf8", mode: 0o600 },
    );
    if (process.platform !== "win32") await chmod(temporaryFile, 0o600);
    await rename(temporaryFile, paths.manifestFile);
    if (process.platform !== "win32") await chmod(paths.manifestFile, 0o600);
}

/**
 * 创建或校验项目清单。
 *
 * @remarks
 * 已有清单必须声明同一个 `projectId`，否则说明目录被复用；首次创建通过同目录临时文件
 * 和原子替换完成，清单与目录都按 `0600`/`0700` 收紧。清单只确认项目身份，不记录目录、
 * 项目名或主目录。
 *
 * @param paths - 已解析的项目路径。
 * @returns 清单创建或校验完成后的 Promise。
 * @throws `ProjectManifestProtocolError` 清单损坏、版本不支持或 `projectId` 不一致时抛出。
 * @example
 * ```ts
 * await ensureProjectManifest(projectPaths);
 * ```
 */
export async function ensureProjectManifest(paths: ProjectHomePaths): Promise<void> {
    if (existsSync(paths.manifestFile)) {
        let parsed: unknown;
        try {
            parsed = JSON.parse(await readFile(paths.manifestFile, "utf8"));
        } catch (error) {
            throw new ProjectManifestProtocolError(
                `project.json 无法解析: ${error instanceof Error ? error.message : String(error)}`,
            );
        }
        if (!isProjectManifest(parsed) || parsed.projectId !== paths.projectId) {
            throw new ProjectManifestProtocolError(
                `project.json 与当前项目标识不一致: ${paths.projectId}`,
            );
        }
        if (process.platform !== "win32") await chmod(paths.manifestFile, 0o600);
        return;
    }

    await mkdir(paths.projectDirectory, { recursive: true, mode: 0o700 });
    if (process.platform !== "win32") await chmod(paths.projectDirectory, 0o700);
    const temporaryFile = join(paths.projectDirectory, `.project-${randomUUID()}.tmp`);
    await writeFile(
        temporaryFile,
        `${JSON.stringify({ schemaVersion: 1, projectId: paths.projectId } satisfies ProjectManifest, null, 2)}\n`,
        { encoding: "utf8", mode: 0o600 },
    );
    if (process.platform !== "win32") await chmod(temporaryFile, 0o600);
    await rename(temporaryFile, paths.manifestFile);
    if (process.platform !== "win32") await chmod(paths.manifestFile, 0o600);
}

/**
 * 创建并修正项目数据目录。
 *
 * @param paths - 已解析的项目路径。
 * @returns 项目运行目录创建和权限修正完成后的 Promise。
 * @throws 底层文件系统创建失败时抛出。
 * @example
 * ```ts
 * await ensureSecureProjectDirectories(projectPaths);
 * ```
 */
export async function ensureSecureProjectDirectories(paths: ProjectHomePaths): Promise<void> {
    const directories = [
        paths.projectDirectory,
        paths.goalsDirectory,
        paths.worktreesDirectory,
        paths.benchmarksDirectory,
        paths.gepaDirectory,
    ];
    await Promise.all(directories.map((directory) => mkdir(directory, { recursive: true, mode: 0o700 })));
    if (process.platform !== "win32") {
        await Promise.all(directories.map((directory) => chmod(directory, 0o700)));
    }
}

/**
 * 创建并修正当前 workspace Home 的受保护目录。
 *
 * @param paths - 已解析的 workspace Home 路径。
 * @returns workspace 运行目录创建和权限修正完成后的 Promise。
 * @throws 底层文件系统创建失败时抛出。
 * @example
 * ```ts
 * await ensureSecureWorkspaceDirectories(workspacePaths);
 * ```
 */
export async function ensureSecureWorkspaceDirectories(
    paths: WorkspaceHomePaths,
): Promise<void> {
    const directories = [
        paths.workspaceDirectory,
        paths.goalsDirectory,
        paths.benchmarksDirectory,
        paths.gepaDirectory,
    ];
    await Promise.all(directories.map((directory) => mkdir(directory, { recursive: true, mode: 0o700 })));
    if (process.platform !== "win32") {
        await Promise.all(directories.map((directory) => chmod(directory, 0o700)));
    }
}

function isWorkspaceManifest(value: unknown): value is WorkspaceManifest {
    if (typeof value !== "object" || value === null) return false;
    const record = value as Record<string, unknown>;
    return record.schemaVersion === 1 && typeof record.workspaceRoot === "string";
}

function isProjectManifest(value: unknown): value is ProjectManifest {
    if (typeof value !== "object" || value === null) return false;
    const record = value as Record<string, unknown>;
    return record.schemaVersion === 1 && typeof record.projectId === "string";
}

/** 项目标识是否可以原样作为单个目录名。 */
function isSinglePathSegment(value: string): boolean {
    return value.length > 0 && value !== "." && value !== ".." && !/[/\\]/u.test(value);
}

/**
 * 确保敏感配置文件使用 POSIX `0600` 权限。
 *
 * @param filePath - 配置或 Profile 文件路径。
 * @returns 权限修正完成后的 Promise。
 */
export async function ensureSecureConfigFile(filePath: string): Promise<void> {
    if (process.platform !== "win32") await chmod(filePath, 0o600);
}
