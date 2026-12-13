import { isDeepStrictEqual } from "node:util";
import { Hono, type Context } from "hono";
import {
    isRunEnded, trajectoryVisibility, type FileChangeRef, type GoalStore,
    type TrajectoryEvent, type TrajectoryStore, type TrajectoryVisibility,
} from "../../runtime/src/index";
import { isRecord, type BrowserActivityRunContext, type BrowserRunChangeFile, type BrowserRunChanges } from "../../web-contracts/src/index";
import { resolveGoalFileScope, type GoalFileRoot } from "./browser-goal-files";
import { checkRelativePath, GoalFileError } from "./goal-file-reader";

type Reason = BrowserRunChanges["reasons"][number];
type Finished = Extract<TrajectoryEvent, { eventType: "tool_finished" }>;
type FileVersions = Map<string, FileChangeRef | null>;
const MAX_PATHS = 128;

function includeWrite(
    files: FileVersions, reasons: Set<Reason>, path: unknown, refs: readonly FileChangeRef[],
) {
    if (typeof path !== "string") { reasons.add("missing_evidence"); return; }
    try { checkRelativePath(path, false); }
    catch { reasons.add("missing_evidence"); return; }
    if (!files.has(path) && files.size >= MAX_PATHS) { reasons.add("limited"); return; }

    const ref = refs.find(item => item.path === path);
    const previous = files.get(path);
    if (ref === undefined) {
        reasons.add("missing_evidence");
        files.set(path, null);
    } else if (previous === undefined) {
        files.set(path, ref);
    } else if (previous !== null) {
        // 其他 Goal 或用户可能在两次写入之间改了同一文件，断链后不能再拼接。
        if (previous.after !== ref.before) {
            reasons.add("discontinuous");
            files.set(path, null);
        } else {
            files.set(path, { path, before: previous.before, after: ref.after });
        }
    }
}

function includeToolResult(event: Finished, files: FileVersions, reasons: Set<Reason>) {
    const { toolId, observation } = event.payload;
    const refs = event.fileChanges ?? [];
    const add = (path: unknown) => includeWrite(files, reasons, path, refs);
    if (toolId === "apply_patch") {
        if (observation.kind === "failure") {
            // 晚期失败不回滚已经落盘的操作。失败项和待执行项不属于已确认写入。
            reasons.add("unconfirmed");
            const details = observation.details;
            if (isRecord(details) && Array.isArray(details.applied)) details.applied.forEach(add);
        } else if (isRecord(observation.output) && Array.isArray(observation.output.applied)) {
            for (const op of observation.output.applied) add(isRecord(op) ? op.path : undefined);
        } else reasons.add("missing_evidence");
    } else if (toolId === "write_file" || toolId === "edit_file") {
        if (observation.kind !== "success") { reasons.add("unconfirmed"); return; }
        const output = observation.output;
        if (toolId === "edit_file" && isRecord(output) && output.alreadyApplied === true) return;
        add(isRecord(output) ? output.path : undefined);
    } else if (event.readOnly !== true && toolId !== "execute_program") {
        // 程序父调用不直接操作文件，子调用各自提交；未记录写入范围的工具不能证明零改动。
        reasons.add("unsupported_tool");
    }
}

function actionKey(event: TrajectoryEvent) {
    return JSON.stringify([event.executionUnitId, event.actionId]);
}

/** 按正式观察结果认领工具返回时记录的版本；临时结果、失败尝试和不匹配的身份不能充当写入。 */
function projectChanges(committed: readonly TrajectoryEvent[], visibility: TrajectoryVisibility) {
    const files: FileVersions = new Map();
    const reasons = new Set<Reason>();
    const started = new Set<string>();
    const finished = new Map<string, Finished>();
    let terminal = false;
    for (const event of committed) {
        switch (event.eventType) {
            case "run_completed": case "run_cancelled": case "run_failed": case "execution_error":
                terminal = true;
                break;
            case "run_interrupted_action_unknown": case "tool_attempt_failed":
                reasons.add("unconfirmed");
                break;
            case "tool_attempt_started":
                if (event.payload.attempt > 1) reasons.add("unconfirmed");
                started.add(actionKey(event));
                break;
            case "tool_started":
                started.add(actionKey(event));
                break;
            case "tool_finished": {
                const key = actionKey(event);
                if (finished.has(key)) reasons.add("unconfirmed");
                finished.set(key, event);
                break;
            }
            case "observation_recorded": {
                const key = actionKey(event);
                const result = finished.get(key);
                if (!result) {
                    if (event.payload.observation.kind === "success") reasons.add("unconfirmed");
                    break;
                }
                finished.delete(key);
                started.delete(key);
                if (result.payload.actionId !== event.payload.actionId || result.sequence >= event.sequence
                    || !isDeepStrictEqual(result.payload.observation, event.payload.observation)) {
                    reasons.add("unconfirmed");
                    break;
                }
                includeToolResult(result, files, reasons);
                break;
            }
        }
    }
    // 轨迹按 Run 从 1 连续分配。除 Snapshot 明确排除的序号外，缺口可能是整组工具事实缺失，
    // 也可能是 classifyTrajectoryTail 滤掉了不同类型的旧终态。可见视图无法区分，均不报完整。
    const { committedThroughSequence, excludedSequences } = visibility;
    const excluded = excludedSequences.filter(sequence => sequence <= committedThroughSequence).length;
    if (!terminal || committed.length !== committedThroughSequence - excluded) reasons.add("missing_evidence");
    if (started.size || finished.size) reasons.add("unconfirmed");
    for (const [path, ref] of files) {
        if (ref && ref.before === ref.after) files.delete(path);
    }
    const status = reasons.size === 0 ? "complete"
        : [...files.values()].some(ref => ref !== null) || reasons.has("unsupported_tool") ? "partial" : "unavailable";
    return { files, reasons: [...reasons], status } as const;
}

/**
 * 从 Activity 已读取的终态 Run 生成审阅摘要。与清单共用写入证据，不另读文件或轨迹。
 * @param committed - 该 Run 排除已放弃事实后的完整已提交记录，不是可见页的切片。
 * @param visibility - 同一 Run 的 Snapshot 水位与排除集。
 * @returns 可核实的净变更文件数（含删除）；只有完整记录可报告零。
 * @example
 * ```ts
 * const summary = projectRunChangeSummary(committed, trajectoryVisibility(goal, runId));
 * ```
 */
export function projectRunChangeSummary(
    committed: readonly TrajectoryEvent[], visibility: TrajectoryVisibility,
): NonNullable<BrowserActivityRunContext["netChanges"]> {
    const { status, files } = projectChanges(committed, visibility);
    if (status === "unavailable") return { status };
    const fileCount = [...files.values()].filter(ref => ref !== null).length;
    if (status === "partial" && !fileCount) return { status };
    return { status, fileCount };
}

/**
 * 在 Desktop 项目鉴权内按 Goal 与 Run 水位读取只读写入证据。文件正文只在选择单项时加载。
 * @remarks
 * 每次请求都重新核对 Goal 执行根、终态、提交边界和排除集。调用方不可指定根、版本摘要或分支。
 * @example
 * ```ts
 * app.route("/", createBrowserRunChangeRoutes(goals, trajectory, goalFileRoot, readVersion));
 * ```
 */
export function createBrowserRunChangeRoutes(
    goals: Pick<GoalStore, "restore">,
    store: Pick<TrajectoryStore, "readWithBoundary">,
    resolveRoot: (goalId: string) => Promise<GoalFileRoot>,
    readVersion: (goalId: string, runId: string, path: string, digest: string) => Promise<string>,
): Hono {
    const routes = new Hono();
    const read = async (context: Context, detail: boolean) => {
        context.header("Cache-Control", "no-store");
        try {
            const { goalId, runId } = context.req.param();
            const params = new URL(context.req.url).searchParams;
            const allowed = detail ? ["through", "path"] : ["through"];
            const through = params.get("through") ?? "";
            if (!goalId || !runId || !/^[A-Za-z0-9_-]{1,128}$/.test(goalId) || !/^[A-Za-z0-9_-]{1,256}$/.test(runId)
                || !/^(0|[1-9]\d*)$/.test(through) || !Number.isSafeInteger(Number(through))
                || [...params.keys()].length !== allowed.length || allowed.some(name => !params.has(name))) {
                return context.json({ error: "invalid_run_changes_query" }, 400);
            }
            const path = params.get("path");
            if (path !== null) checkRelativePath(path, false);
            const goal = await goals.restore(goalId);
            if (!goal) return context.json({ error: "goal_not_found" }, 404);
            const status = goal.state.run.id === runId ? goal.state.run.status
                : goal.state.completedRuns?.find(item => item.runId === runId)?.status;
            if (!status) return context.json({ error: "run_not_found" }, 404);
            const { committedThroughSequence, excludedSequences } = trajectoryVisibility(goal, runId);
            if (!isRunEnded(status) || committedThroughSequence !== Number(through)) {
                return context.json({ error: "run_changes_stale" }, 409);
            }
            const { scope } = await resolveGoalFileScope(resolveRoot, goalId);
            const { committed } = await store.readWithBoundary({ goalId, runId, excludedSequences }, committedThroughSequence);
            const review = projectChanges(committed, { committedThroughSequence, excludedSequences });
            const identity = { goalId, runId, committedThroughSequence };
            let result: BrowserRunChanges | BrowserRunChangeFile;
            if (path === null) {
                result = {
                    ...identity, status: review.status, reasons: review.reasons,
                    files: Array.from(review.files, ([name, ref]) => ({
                        path: name,
                        kind: !ref ? "unavailable" : ref.before === null ? "created" : ref.after === null ? "deleted" : "modified",
                    })),
                };
            } else {
                const ref = review.files.get(path);
                if (!ref) return context.json({ error: "run_change_not_found" }, 404);
                const version = (digest: string | null) => digest === null ? null : readVersion(goalId, runId, path, digest);
                result = { ...identity, path, before: await version(ref.before), after: await version(ref.after) };
            }
            if ((await resolveGoalFileScope(resolveRoot, goalId)).scope !== scope) {
                return context.json({ error: "goal_root_unmounted" }, 403);
            }
            return context.json(result);
        } catch (error) {
            if (error instanceof GoalFileError) return context.json({ error: error.code }, error.status);
            return context.json({ error: "run_changes_unavailable" }, 503);
        }
    };
    const base = "/api/goals/:goalId/runs/:runId/changes";
    routes.get(base, context => read(context, false));
    routes.get(base + "/file", context => read(context, true));
    return routes;
}
