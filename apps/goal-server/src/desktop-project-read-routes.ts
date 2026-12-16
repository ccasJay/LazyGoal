import { listRuntimeSkills } from "./skill-catalog";
import { execFile } from "node:child_process";
import { lstat, realpath } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { promisify } from "node:util";
import {
    createBrowserArchitectureRoutes,
    readPublishedArchitectureProposal,
    createBrowserGoalArchitectureRoutes,
    createBrowserGoalFiles,
    createBrowserGoalVerificationRoutes,
    createBrowserModelInputRoutes,
    createBrowserRunArtifactRoutes,
    createBrowserRunChangeRoutes,
    createBrowserRunSpecRoutes,
    createBrowserTrajectoryRoutes,
    createBrowserWorkspaceRoutes,
    createBrowserSkillRoutes,
    type BrowserProjectExtraRoute,
    type CrapRefreshResult,
} from "../../../packages/browser/src/index";
import { createSessionMetricsRoutes } from "../../../packages/session-metrics/src/index";
import { atomicWriteJson } from "../../../packages/storage/src/json-file-write";
import { readRunFileVersion } from "./run-change-recorder";
import type { ProjectReadApiDependencies } from "./project-instance";
const execute = promisify(execFile);

async function editorDataDirectory(homeDirectory: string, dataDirectory: string): Promise<string> {
    const segments = relative(homeDirectory, dataDirectory).split(sep);
    const [section, projectId] = segments;
    if (segments.length !== 2 || section !== "projects" || !projectId || projectId === "..") {
        throw new Error("Invalid editor project data directory");
    }
    // 规范化宿主配置的 Home（包括 macOS 的系统目录别名），不接受任何项目内部的重定向。
    const canonicalHome = await realpath(homeDirectory);
    const directory = join(canonicalHome, section, projectId);
    if (await realpath(directory) !== directory || !(await lstat(directory)).isDirectory()) {
        throw new Error("Invalid editor project data directory");
    }
    return directory;
}

/**
 * 构造项目查询和架构指标采集的 HTTP 路由。
 *
 * @remarks
 * workspace、architecture、trajectory、model-inputs 与 spec-drafts 复用 Web 入口的
 * 路由工厂；architecture 从当前项目的数据目录读取快照，并通过项目端口启动采集。
 * metrics 的公开路径不带 `/api` 前缀，因此挂到 `/api` 前缀下。
 * Goal 级 architecture 路由挂在 `/api/goals/{goalId}/architecture`：扫描根取该 Goal
 * 快照的执行目录，执行目录不存在时报告原位置，不退化为项目根。项目级 architecture
 * 路由仍按项目执行根提供，供尚未按 Goal 读取的调用方使用。
 * 指标路由使用同一 Origin allowlist，页面源不必与回环服务同源。文件产物操作由
 * Desktop 本机路由复核已提交来源与当前文件后调用 macOS。
 *
 * @param dependencies - 项目 Runtime 的只读依赖视图。
 * @param allowedOrigins - 启动方注入的页面 Origin allowlist。
 * @param homeDirectory - 宿主配置的 LazyGoal Home；只为编辑器恢复目录规范化该路径。
 * @param refreshMetrics - 绑定到项目执行根的指标采集入口。
 * @param refreshGoalMetrics - 绑定到 Goal 执行目录的指标采集入口。
 * @returns 由项目子应用按前缀挂载的路由列表。
 * @example
 * ```ts
 * const routes = createDesktopProjectReadRoutes(
 *     project.createReadApiDependencies(),
 *     allowedOrigins,
 *     homeDirectory,
 *     (scope) => project.refreshArchitectureMetrics(scope),
 *     (executionRoot, scope) => project.refreshGoalArchitectureMetrics(executionRoot, scope),
 * );
 * ```
 */
export function createDesktopProjectReadRoutes(
    dependencies: ProjectReadApiDependencies,
    allowedOrigins: ReadonlySet<string>,
    homeDirectory: string,
    refreshMetrics: (scope: string) => Promise<CrapRefreshResult>,
    refreshGoalMetrics: (executionRoot: string, scope: string) => Promise<CrapRefreshResult>,
): readonly BrowserProjectExtraRoute[] {
    const files = createBrowserGoalFiles(dependencies.goalFileRoot, {
        resolveDataDirectory: () => editorDataDirectory(homeDirectory, dependencies.workspaceDataDirectory),
        writeAtomic: (path, value) => atomicWriteJson({ path, value, durable: true, indent: undefined, trailingNewline: false }),
    });
    return [
        { prefix: "/api", routes: files.routes },
        {
            prefix: "/",
            routes: createBrowserGoalVerificationRoutes(
                dependencies.workspaceGoalStore,
                dependencies.workspaceTrajectoryStore,
                dependencies.goalFileRoot,
            ),
        },
        {
            prefix: "/",
            routes: createBrowserRunChangeRoutes(
                dependencies.workspaceGoalStore,
                dependencies.workspaceTrajectoryStore,
                dependencies.goalFileRoot,
                (goalId, runId, path, digest) => readRunFileVersion(
                    join(dependencies.workspaceDataDirectory, "goals"), goalId, runId, path, digest,
                ),
            ),
        },
        { prefix: "/api", routes: createBrowserSkillRoutes(async goalId => {
            if (goalId === undefined) {
                return { skills: await listRuntimeSkills(homeDirectory, await (dependencies.skillProjectRoot ?? dependencies.mainFolderRoot)()), active: null };
            }
            const goal = await dependencies.workspaceGoalStore.restore(goalId);
            if (!goal) return undefined;
            const root = await dependencies.goalFileRoot(goalId);
            const skills = await listRuntimeSkills(homeDirectory, root.ok ? root.root : null);
            return { skills, active: goal.state.activeSkill ?? null };
        }) },
        { prefix: "/", routes: createBrowserWorkspaceRoutes(dependencies.workspaceRoot) },
        {
            prefix: "/",
            routes: createBrowserRunArtifactRoutes(
                dependencies.workspaceGoalStore,
                dependencies.workspaceTrajectoryStore,
                dependencies.workspaceRoot,
                async (action, path) => {
                    // 文本产物交给编辑器，避免用系统文件关联启动同名脚本。
                    await execute("/usr/bin/open", [action === "reveal" ? "-R" : "-t", path], { timeout: 5_000 });
                },
            ),
        },
        {
            prefix: "/",
            routes: createBrowserArchitectureRoutes(dependencies.mainFolderRoot, {
                workspaceDataDirectory: dependencies.workspaceDataDirectory,
                refreshMetrics,
            }),
        },
        {
            prefix: "/api",
            routes: createBrowserGoalArchitectureRoutes(dependencies.workspaceGoalStore, {
                goalFileRoot: dependencies.goalFileRoot,
                readProposal: (goalId, runId, sequence) => readPublishedArchitectureProposal(
                    dependencies.workspaceGoalStore, dependencies.workspaceTrajectoryStore, goalId, runId, sequence),
                workspaceDataDirectory: dependencies.workspaceDataDirectory,
                refreshMetrics: refreshGoalMetrics,
                functionAnchors: files.functionAnchors,
            }),
        },
        {
            prefix: "/",
            routes: createBrowserTrajectoryRoutes(
                dependencies.workspaceGoalStore,
                dependencies.workspaceTrajectoryStore,
            ),
        },
        {
            prefix: "/",
            routes: createBrowserModelInputRoutes(
                dependencies.workspaceGoalStore,
                dependencies.readWorkspaceModelInputs,
                dependencies.workspaceTrajectoryStore,
            ),
        },
        {
            prefix: "/",
            routes: createBrowserRunSpecRoutes(
                dependencies.workspaceGoalStore,
                dependencies.readWorkspaceRunSpec,
            ),
        },
        {
            prefix: "/api",
            routes: createSessionMetricsRoutes(dependencies.sessionMetricsService, {
                allowOrigin: (origin) => allowedOrigins.has(origin),
            }),
        },
    ];
}
