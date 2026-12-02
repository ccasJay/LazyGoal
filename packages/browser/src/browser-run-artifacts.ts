import { realpath, stat } from "node:fs/promises";
import { posix, resolve } from "node:path";
import { Hono } from "hono";
import { isRunEnded, trajectoryVisibility, type GoalStore, type TrajectoryEvent, type TrajectoryStore } from "../../runtime/src/index";
import { isRecord } from "../../web-contracts/src/index";

/**
 * 从单一 Run 的已提交轨迹提取文件产物。成功文件操作提供相对路径，补丁删除移除对应条目。
 * 文件是否仍存在由使用这些路径的本机操作复核。
 *
 * @example
 * ```ts
 * const paths = projectRunArtifactPaths(committedEvents);
 * ```
 */
export function projectRunArtifactPaths(committed: readonly TrajectoryEvent[]): readonly string[] {
    const paths = new Set<string>();
    for (const { payload } of committed) {
        if (payload.type !== "tool_finished" || payload.observation.kind !== "success") continue;
        const output: unknown = payload.observation.output;
        if (!isRecord(output)) continue;
        if (payload.toolId === "write_file" || payload.toolId === "edit_file") {
            const path = artifactPath(output.path);
            if (path !== undefined && output.alreadyApplied !== true) paths.add(path);
        }
        if (payload.toolId === "apply_patch" && Array.isArray(output.applied)) {
            for (const operation of output.applied) {
                if (!isRecord(operation)) continue;
                const path = artifactPath(operation.path);
                if (path === undefined) continue;
                if (operation.type === "delete") paths.delete(path);
                if (operation.type === "create" || operation.type === "modify") paths.add(path);
            }
        }
    }
    return [...paths];
}

function artifactPath(value: unknown): string | undefined {
    if (typeof value !== "string" || value.includes("\0") || posix.isAbsolute(value)) return undefined;
    const path = posix.normalize(value);
    return path === "." || path === ".." || path.startsWith("../") || path.endsWith("/") ? undefined : path;
}

/**
 * 装配受项目鉴权保护的 Run 产物动作路由。每次调用复核已提交来源、执行目录和当前文件。
 *
 * @example
 * ```ts
 * const routes = createBrowserRunArtifactRoutes(goals, trace, workspaceRoot, openLocalArtifact);
 * ```
 */
export function createBrowserRunArtifactRoutes(
    goals: Pick<GoalStore, "restore">,
    store: Pick<TrajectoryStore, "readWithBoundary">,
    workspaceRoot: string,
    act: (action: "open" | "reveal", path: string) => Promise<void>,
): Hono {
    const routes = new Hono();
    routes.post("/api/goals/:goalId/runs/:runId/artifacts/:action", async (context) => {
        const { goalId, runId, action } = context.req.param();
        const body: unknown = await context.req.json().catch(() => undefined);
        if ((action !== "open" && action !== "reveal") || !isRecord(body) || typeof body.path !== "string") {
            return context.json({ error: "invalid_artifact_action" }, 400);
        }

        try {
            const goal = await goals.restore(goalId);
            const status = goal?.state.run.id === runId ? goal.state.run.status
                : goal?.state.completedRuns?.find(run => run.runId === runId)?.status;
            if (goal === undefined || status === undefined || !isRunEnded(status)) {
                return context.json({ error: "artifact_not_found" }, 404);
            }
            const boundary = trajectoryVisibility(goal, runId);
            const trajectory = await store.readWithBoundary(
                { goalId, runId, excludedSequences: boundary.excludedSequences }, boundary.committedThroughSequence,
            );
            if (!projectRunArtifactPaths(trajectory.committed).includes(body.path)) {
                return context.json({ error: "artifact_not_found" }, 404);
            }

            const workspace = goal.definition.triggerContext?.authorization.workspace;
            if (workspace !== undefined && workspace.projectRoot !== workspaceRoot) {
                return context.json({ error: "artifact_not_found" }, 404);
            }
            const root = workspace?.executionRoot ?? workspaceRoot;
            const path = resolve(root, body.path);
            const file = await realpath(path).then(async canonical =>
                canonical === path && (await stat(canonical)).isFile() ? canonical : undefined,
            ).catch(() => undefined);
            if (file === undefined) return context.json({ error: "artifact_not_found" }, 404);

            await act(action, file);
            return context.json({ ok: true });
        } catch {
            return context.json({ error: "artifact_action_failed" }, 500);
        }
    });
    return routes;
}
