import { isDeepStrictEqual } from "node:util";
import { Hono } from "hono";
import {
    parseNodeTestInvocation, readGoalVerificationRequests, readNodeTestCounts, trajectoryVisibility,
    type Goal, type GoalStore, type NodeTestCounts, type Observation, type TrajectoryEvent, type TrajectoryStore,
} from "../../runtime/src/index";
import { readVerificationWorkspace, type VerificationWorkspace } from "../../sandbox/src/index";
import { isRecord, type BrowserGoalVerification } from "../../web-contracts/src/index";
import type { GoalFileRoot } from "./browser-goal-files";

type Report = BrowserGoalVerification;
type Check = Report["requirements"][number];
type Evidence = Report["evidence"][number];
type Requirement = Pick<Check, "id" | "requestedRunNumber" | "scopes"> & { readonly afterSequence: number };
type Attempt = Omit<Evidence, "current"> & { readonly startedAt: number; readonly stamp: string | null };
type Started = Extract<TrajectoryEvent, { eventType: "tool_started" }>;
type Finished = Extract<TrajectoryEvent, { eventType: "tool_finished" }>;

const MAX_RUNS = 16;
const MAX_CHECKS = 16;
const MAX_HISTORY = 12;

function countResult(value: unknown): NodeTestCounts | null {
    if (!isRecord(value)) return null;
    const { tests, passed, failed, skipped, cancelled, todo } = value;
    if (typeof tests !== "number" || typeof passed !== "number" || typeof failed !== "number"
        || typeof skipped !== "number" || typeof cancelled !== "number" || typeof todo !== "number"
        || ![tests, passed, failed, skipped, cancelled, todo].every(n => n >= 0 && Number.isSafeInteger(n))
        || passed + failed + skipped + cancelled + todo !== tests) return null;
    return { tests, passed, failed, skipped, cancelled, todo };
}

function resultOf(observation: Observation): Pick<Attempt, "exitCode" | "counts" | "stamp"> | undefined {
    const data = observation.kind === "success" ? observation.output
        : observation.kind === "failure" && observation.code === "COMMAND_FAILED" ? observation.details : undefined;
    if (isRecord(data) && isRecord(data.nodeTestResult)) {
        const { exitCode, counts, workspaceStamp } = data.nodeTestResult;
        if (typeof exitCode !== "number" || !Number.isSafeInteger(exitCode) || exitCode < 0 || exitCode > 255
            || (observation.kind === "success") !== (exitCode === 0)) return undefined;
        const stamp = typeof workspaceStamp === "string" && /^workspace-v1:[0-9a-f]{64}$/u.test(workspaceStamp)
            ? workspaceStamp : null;
        return { exitCode, counts: countResult(counts), stamp };
    }
    // 老记录可作为真实历史查看，但没有工作区版本印记，不能用于宣称当前验证通过。
    if (observation.kind === "success" && isRecord(observation.output) && observation.output.exitCode === 0) {
        const stdout = observation.output.stdout;
        return { exitCode: 0, counts: typeof stdout === "string" ? readNodeTestCounts(stdout) ?? null : null, stamp: null };
    }
    if (observation.kind === "failure" && observation.code === "COMMAND_FAILED") {
        const status = /^Command exited with code ([1-9][0-9]{0,2})(?:$|: )/u.exec(observation.message);
        const exitCode = status === null ? 0 : Number(status[1]);
        if (exitCode !== 0 && exitCode <= 255) {
            return { exitCode, counts: readNodeTestCounts(observation.message) ?? null, stamp: null };
        }
    }
    return undefined;
}

function readAttempts(events: readonly TrajectoryEvent[], runId: string, runNumber: number, watermark: number): readonly Attempt[] {
    const starts = new Map<string, Started>();
    const results = new Map<string, Finished>();
    const attempts: Attempt[] = [];
    for (const event of events) {
        // 绑定一个确定的工具调用及其 Observation，不把程序返回文本或同名 Action 当作凭据。
        if (event.runId !== runId || event.programId !== undefined) continue;
        const eventType = event.eventType;
        if (eventType === "tool_started" && event.payload.toolId === "bash") {
            starts.set(event.payload.actionId, event);
            results.delete(event.payload.actionId);
        } else if (eventType === "tool_finished" && event.payload.toolId === "bash") {
            const began = starts.get(event.payload.actionId);
            if (began !== undefined && began.executionUnitId === event.executionUnitId) {
                results.set(event.payload.actionId, event);
            }
        } else if (eventType === "observation_recorded") {
            const { actionId, observation } = event.payload;
            const began = starts.get(actionId);
            const ended = results.get(actionId);
            if (began === undefined || ended === undefined || ended.executionUnitId !== event.executionUnitId
                || !isDeepStrictEqual(ended.payload.observation, observation)) continue;
            results.delete(actionId);
            const input = began.payload.input;
            if (!isRecord(input) || typeof input.command !== "string") continue;
            const invocation = parseNodeTestInvocation(input.command);
            const result = resultOf(observation);
            if (invocation === undefined || result === undefined) continue;
            attempts.push({
                ...result,
                runId, runNumber, watermark, sequence: event.sequence, startedAt: began.sequence,
                command: input.command, paths: invocation.paths,
            });
        }
    }
    return attempts;
}

function activeRequirements(goal: Goal, runOrder: ReadonlyMap<string, number>): readonly Requirement[] {
    const active = new Map<string, Requirement>();
    for (const message of goal.state.messages) {
        if (message.role !== "user" || (message.source.kind !== "goal_intent"
            && message.source.kind !== "user_input" && message.source.kind !== "interaction_response")) continue;
        const runNumber = runOrder.get(message.runId);
        if (runNumber === undefined) continue;
        for (const [index, request] of readGoalVerificationRequests(message.content).entries()) {
            if (request.kind === "cancel_tests") {
                active.clear();
                continue;
            }
            if (request.kind === "unspecified_tests" && active.size > 0) continue;
            if (request.kind === "node_test") active.delete("");
            const scopes = request.kind === "node_test" ? request.scopes : [];
            const key = [...scopes].sort().join("\n");
            active.delete(key);
            active.set(key, {
                id: `${message.messageId}:${index}`,
                requestedRunNumber: runNumber,
                scopes,
                afterSequence: message.position.afterSequence,
            });
        }
    }
    return [...active.values()].slice(-MAX_CHECKS);
}

const afterRequest = (attempt: Attempt, requirement: Requirement) => attempt.runNumber > requirement.requestedRunNumber
    || (attempt.runNumber === requirement.requestedRunNumber && attempt.startedAt > requirement.afterSequence);
const relates = (attempt: Attempt, scope: string) => scope === "." ? attempt.paths.length === 0
    : attempt.paths.some(path => path === scope || path.startsWith(scope + "/"));
const selectedTestPaths = (scope: string, workspace: VerificationWorkspace): readonly string[] =>
    workspace.testPaths.filter(path => path === scope || path.startsWith(scope + "/"));

function evaluate(
    requirement: Requirement, attempts: readonly Attempt[], workspace: VerificationWorkspace | undefined, historyMissingThroughRun: number,
): Check {
    const { afterSequence: _anchor, ...visible } = requirement;
    const unverified = (reason: Exclude<Check["reason"], null>, missing = requirement.scopes): Check => ({
        ...visible, status: "unverified", reason, unverifiedScopes: missing,
    });
    if (requirement.scopes.length === 0) return unverified("scope_unspecified");
    const relevant = attempts.filter(attempt => afterRequest(attempt, requirement)
        && requirement.scopes.some(scope => relates(attempt, scope)));
    const historyPartial = historyMissingThroughRun >= requirement.requestedRunNumber;
    if (relevant.length === 0) return unverified(historyPartial ? "history_partial" : "not_run");
    if (workspace === undefined) return unverified(historyPartial ? "history_partial" : "workspace_unavailable");
    const current = relevant.filter(attempt => attempt.stamp === workspace.stamp
        && attempt.runNumber > historyMissingThroughRun).reverse();
    if (current.length === 0) return unverified(historyPartial ? "history_partial"
        : relevant.some(attempt => attempt.stamp !== null) ? "workspace_changed" : "workspace_unavailable");

    const passed = (attempt: Attempt | undefined) => attempt?.exitCode === 0
        && attempt.counts !== null && attempt.counts.tests > 0 && attempt.counts.tests === attempt.counts.passed;
    let failed = false;
    let incomplete = false;
    const missing = requirement.scopes.filter(scope => {
        const named = scope === "." ? ["."] : selectedTestPaths(scope, workspace);
        // Node 支持显式运行非默认命名的文件；若范围恰好是这个已执行文件，可以核对它。
        const expected = named.length > 0 ? named : current.some(e => e.paths.includes(scope)) ? [scope] : [];
        if (expected.length === 0) return true;
        return expected.filter(path => {
            const result = current.find(attempt => path === "." ? attempt.paths.length === 0 : attempt.paths.includes(path));
            if (result === undefined || passed(result)) return result === undefined;
            // 命令确实报告测试失败才把要求标为 Failed。启动、截断或跳过不是断言失败。
            if (result.counts !== null && result.exitCode !== 0 && result.counts.failed > 0) failed = true;
            else incomplete = true;
            return true;
        }).length > 0;
    });
    if (failed) return { ...visible, status: "failed", reason: null, unverifiedScopes: missing };
    if (missing.length === 0) return { ...visible, status: "passed", reason: null, unverifiedScopes: [] };
    return unverified(incomplete ? "output_incomplete" : historyPartial ? "history_partial" : "partial_scope", missing);
}

/**
 * 按正式 Goal 的用户消息和已提交命令观察生成可重建的测试验收报告。
 *
 * @remarks
 * 每项要求来自用户输入，不从模型的计划、命令字符串或终答推断成功。冻结旧 Run 事实，
 * 仅用仍与当前绑定工作区版本一致的结果判断当前状态。读取不启动测试，也不推进 Goal。
 *
 * @example
 * ```ts
 * const route = createBrowserGoalVerificationRoutes(store, trajectory, resolveGoalRoot);
 * ```
 */
export function createBrowserGoalVerificationRoutes(
    goals: Pick<GoalStore, "restore">,
    trajectory: Pick<TrajectoryStore, "readWithBoundary">,
    resolveRoot: (goalId: string) => Promise<GoalFileRoot>,
): Hono {
    const routes = new Hono();
    routes.get("/api/goals/:goalId/verification", async context => {
        context.header("Cache-Control", "no-store");
        const { goalId } = context.req.param();
        if (!/^[A-Za-z0-9_-]{1,128}$/u.test(goalId)) return context.json({ error: "invalid_goal_id" }, 400);
        try {
            const goal = await goals.restore(goalId);
            if (goal === undefined) return context.json({ error: "goal_not_found" }, 404);
            const report = await readGoalVerification(goal, trajectory, resolveRoot, context.req.raw.signal);
            return context.json(report);
        } catch {
            return context.json({ error: "goal_verification_unavailable" }, 503);
        }
    });
    return routes;
}

/**
 * 只读核对 Goal 中明确提出的测试要求。HTTP 与单任务 CLI 使用相同的执行证据和工作区时效规则。
 *
 * @param goal - 已恢复的快照，限定各 Run 可读取的提交边界。
 * @param trajectory - 同一工作区的轨迹读取端口。
 * @param resolveRoot - 重新核对执行根，无法确认时不得宣称通过。
 * @param signal - 取消后不继续扫描工作区。
 * @returns 当前可核对的要求及对应证据，不执行命令或改变 Run。
 * @example
 * ```ts
 * const report = await readGoalVerification(goal, trajectory, resolveRoot, signal);
 * ```
 */
export async function readGoalVerification(
    goal: Goal,
    trajectory: Pick<TrajectoryStore, "readWithBoundary">,
    resolveRoot: (goalId: string) => Promise<GoalFileRoot>,
    signal: AbortSignal,
): Promise<Report> {
    const goalId = goal.id;
    const currentRunId = goal.state.run.id;
    const runIds = [...(goal.state.completedRuns ?? []).map(run => run.runId), currentRunId];
    const runOrder = new Map(runIds.map((runId, i) => [runId, i + 1]));
    const requested = activeRequirements(goal, runOrder);
    if (requested.length === 0) {
        return { goalId, currentRunId, historyPartial: false, requirements: [], evidence: [] };
    }

    const specified = requested.filter(request => request.scopes.length > 0);
    const firstRun = specified.length > 0 ? Math.min(...specified.map(request => request.requestedRunNumber)) : runIds.length + 1;
    const start = Math.max(firstRun - 1, runIds.length - MAX_RUNS);
    let missingThroughRun = start > firstRun - 1 ? start : 0;
    const attempts: Attempt[] = [];
    for (const runId of runIds.slice(start)) {
        if (signal.aborted) break;
        const { committedThroughSequence, excludedSequences } = trajectoryVisibility(goal, runId);
        if (committedThroughSequence === 0) continue;
        try {
            const { committed } = await trajectory.readWithBoundary({ goalId, runId, excludedSequences }, committedThroughSequence);
            if (committed.length === 0 && committedThroughSequence > 0) {
                missingThroughRun = runOrder.get(runId)!;
            } else {
                attempts.push(...readAttempts(committed, runId, runOrder.get(runId)!, committedThroughSequence));
            }
        } catch {
            missingThroughRun = runOrder.get(runId)!;
        }
    }
    const relevant = attempts.filter(attempt => specified.some(request => afterRequest(attempt, request)
        && request.scopes.some(scope => relates(attempt, scope))));
    const root = relevant.some(attempt => attempt.stamp !== null) ? await resolveRoot(goalId) : undefined;
    const workspace = root?.ok ? await readVerificationWorkspace(root.root, [], signal) : undefined;
    const stillMounted = root?.ok && workspace !== undefined ? await resolveRoot(goalId) : undefined;
    const currentWorkspace = stillMounted?.ok && root?.ok && stillMounted.root === root.root ? workspace : undefined;
    const requirements = requested.map(requirement => evaluate(requirement, relevant, currentWorkspace, missingThroughRun));
    const evidence: Evidence[] = relevant.slice(-MAX_HISTORY).reverse().map(({ stamp, startedAt: _anchor, ...attempt }) => ({
        ...attempt, current: stamp !== null && stamp === currentWorkspace?.stamp,
    }));
    return { goalId, currentRunId, historyPartial: missingThroughRun > 0, requirements, evidence };
}
