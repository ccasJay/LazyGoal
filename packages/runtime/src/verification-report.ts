import { isDeepStrictEqual } from "node:util";
import { isRecord } from "../../contracts/src/index";
import { readVerificationWorkspace, type VerificationWorkspace } from "../../sandbox/src/index";
import type { Goal, Observation } from "./domain";
import type { CommittedEvidenceIndex } from "./evidence-gate";
import { parseNodeTestInvocation, readGoalVerificationRequests, type NodeTestCounts } from "./goal-verification";
import { trajectoryVisibility, type TrajectoryEvent, type TrajectoryStore } from "./trajectory";
import { acceptanceCriteria, assessCriteria, isRequirementMessage, readStageAcceptanceCriterion, type CheckAttempt } from "./acceptance";
import {
    buildAcceptanceLedger,
    type AcceptanceEvaluatedRequirement,
    type AcceptanceLedger,
    type AcceptanceModelEvidenceSuggestion,
    type AcceptanceObservedCriterion,
    type AcceptanceStageAcceptance,
    type AcceptanceStageDeclaration,
} from "./acceptance-ledger";
import { discoverProjectAcceptanceCandidates, type ProjectAcceptanceDiscovery } from "./project-acceptance";
import { verificationKind } from "./verification-kind";
import {
    extractVerificationEvidence,
    readNodeTestResult,
    type VerificationEvidenceModelAssociation,
    type VerificationEvidenceRecord,
} from "./verification-evidence";

type GoalFileRoot = { readonly ok: true; readonly root: string } | { readonly ok: false };
type Check = {
    readonly id: string;
    readonly requestedRunNumber: number;
    readonly scopes: readonly string[];
    readonly status: "passed" | "failed" | "unverified";
    readonly reason: "not_run" | "partial_scope" | "output_incomplete" | "workspace_changed"
        | "workspace_unavailable" | "scope_unspecified" | "history_partial" | null;
    readonly unverifiedScopes: readonly string[];
};
type Evidence = {
    readonly runId: string;
    readonly runNumber: number;
    readonly sequence: number;
    readonly watermark: number;
    readonly command: string;
    readonly paths: readonly string[];
    readonly exitCode: number;
    readonly current: boolean;
    readonly counts: NodeTestCounts | null;
};
type Report = {
    readonly criteria?: ReturnType<typeof assessCriteria>;
    readonly ledger: AcceptanceLedger;
    readonly verificationEvidence: readonly VerificationEvidenceRecord[];
    readonly goalId: string;
    readonly currentRunId: string;
    readonly historyPartial: boolean;
    readonly requirements: readonly Check[];
    readonly evidence: readonly Evidence[];
};
type Requirement = Pick<Check, "id" | "requestedRunNumber" | "scopes"> & { readonly afterSequence: number };
type Attempt = Omit<Evidence, "current"> & { readonly startedAt: number; readonly stamp: string | null };
type Started = Extract<TrajectoryEvent, { eventType: "tool_started" }>;
type Finished = Extract<TrajectoryEvent, { eventType: "tool_finished" }>;

const MAX_RUNS = 16;
const MAX_CHECKS = 16;
const MAX_HISTORY = 12;

export { readNodeTestResult } from "./verification-evidence";

function readAttempts(events: readonly TrajectoryEvent[], runId: string, runNumber: number, watermark: number, checks: CheckAttempt[]): readonly Attempt[] {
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
            if (input.sandboxAccess === undefined && verificationKind(input.command)) {
                checks.push({
                    runId, startedAt: began.sequence, sequence: event.sequence, command: input.command, observation,
                    runNumber, watermark, eventSequences: [ended.sequence, event.sequence],
                });
            }
            const invocation = parseNodeTestInvocation(input.command);
            const result = readNodeTestResult(observation);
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
        if (!isRequirementMessage(message)) continue;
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
 * 只读核对用户要求、当前阶段条件和实际项目检查。HTTP 与单任务 CLI 使用相同的执行证据和工作区时效规则。
 *
 * @param goal - 已恢复的快照，限定各 Run 可读取的提交边界。
 * @param trajectory - 同一工作区的轨迹读取端口。
 * @param resolveRoot - 重新核对执行根，无法确认时不得宣称通过。
 * @param signal - 取消后不继续扫描工作区。
 * @param current - 本次模型决策已读取的提交索引。仅复用同一 Goal、Run 和可见边界的证据。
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
    current?: CommittedEvidenceIndex,
): Promise<Report> {
    const goalId = goal.id;
    const currentRunId = goal.state.run.id;
    const runIds = [...(goal.state.completedRuns ?? []).map(run => run.runId), currentRunId];
    const runOrder = new Map(runIds.map((runId, i) => [runId, i + 1]));
    const requested = activeRequirements(goal, runOrder);
    const criteria = acceptanceCriteria(goal);
    const checks: CheckAttempt[] = [];
    const stageDeclarations: AcceptanceStageDeclaration[] = [];
    const stageAcceptances: AcceptanceStageAcceptance[] = [];
    const modelEvidenceSuggestions: AcceptanceModelEvidenceSuggestion[] = [];
    const evidenceRuns: {
        readonly runId: string;
        readonly runNumber: number;
        readonly events: readonly TrajectoryEvent[];
    }[] = [];
    const specified = requested.filter(request => request.scopes.length > 0);
    const firstRun = Math.min(runIds.length, ...specified.map(request => request.requestedRunNumber),
        ...criteria.map(item => runOrder.get(item.runId) ?? runIds.length));
    const start = Math.max(firstRun - 1, runIds.length - MAX_RUNS);
    let missingThroughRun = start > firstRun - 1 ? start : 0;
    const attempts: Attempt[] = [];
    for (const runId of runIds.slice(start)) {
        if (signal.aborted) break;
        const { committedThroughSequence, excludedSequences } = trajectoryVisibility(goal, runId);
        if (committedThroughSequence === 0) continue;
        try {
            const canReuse = current?.goalId === goalId && current.runId === runId
                && current.committedThroughSequence === committedThroughSequence && excludedSequences.length === 0;
            const committed = canReuse
                ? [...current.events.values()].sort((a, b) => a.sequence - b.sequence)
                : (await trajectory.readWithBoundary({ goalId, runId, excludedSequences }, committedThroughSequence)).committed;
            if (committed.length === 0) {
                missingThroughRun = runOrder.get(runId)!;
            } else {
                const ordered = [...committed].sort((left, right) => left.sequence - right.sequence);
                const runNumber = runOrder.get(runId)!;
                evidenceRuns.push({ runId, runNumber, events: ordered });
                let activeStage: { readonly stageId: string; readonly revision: number } | undefined;
                for (const event of ordered) {
                    if (event.eventType === "run_stage_declared") {
                        const payload = event.payload;
                        activeStage = { stageId: payload.stageId, revision: payload.revision };
                        stageDeclarations.push({
                            runId, runNumber, sequence: event.sequence,
                            stageId: payload.stageId, revision: payload.revision,
                            target: payload.target, acceptanceCriteria: [...payload.acceptanceCriteria],
                        });
                    } else if (event.eventType === "run_stage_accepted") {
                        const payload = event.payload;
                        stageAcceptances.push({
                            runId, runNumber, sequence: event.sequence,
                            stageId: payload.stageId, revision: payload.revision,
                            ...(payload.evidenceSequences === undefined
                                ? {}
                                : { evidenceSequences: [...payload.evidenceSequences] }),
                        });
                    } else if (event.eventType === "decision_received" && activeStage !== undefined) {
                        const decision = event.payload.decision as unknown;
                        if (isRecord(decision) && decision.kind === "complete"
                            && Array.isArray(decision.evidenceSequences)) {
                            const sequences = decision.evidenceSequences.filter((value): value is number =>
                                typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
                            if (sequences.length > 0) {
                                modelEvidenceSuggestions.push({
                                    runId, stageId: activeStage.stageId, sequences,
                                });
                            }
                        }
                    }
                }
                attempts.push(...readAttempts(ordered, runId, runNumber, committedThroughSequence, checks));
            }
        } catch {
            missingThroughRun = runOrder.get(runId)!;
        }
    }
    const modelAssociations: VerificationEvidenceModelAssociation[] = [];
    for (const acceptance of stageAcceptances) {
        if (acceptance.evidenceSequences === undefined) continue;
        const runNumber = runOrder.get(acceptance.runId) ?? 1;
        for (const sequence of acceptance.evidenceSequences) {
            if (modelAssociations.length >= 16) break;
            modelAssociations.push({ runId: acceptance.runId, runNumber, sequence, stageId: acceptance.stageId });
        }
    }
    for (const suggestion of modelEvidenceSuggestions) {
        if (modelAssociations.length >= 16) break;
        const runNumber = runOrder.get(suggestion.runId) ?? 1;
        for (const sequence of suggestion.sequences) {
            if (modelAssociations.length >= 16) break;
            modelAssociations.push({ runId: suggestion.runId, runNumber, sequence, stageId: suggestion.stageId });
        }
    }
    const relevant = attempts.filter(attempt => specified.some(request => afterRequest(attempt, request)
        && request.scopes.some(scope => relates(attempt, scope))));
    const scope = new Set(criteria.map(item => item.command));
    const explicitCount = criteria.length;
    for (const check of [...checks].reverse()) {
        if (criteria.length - explicitCount >= MAX_CHECKS) break;
        if (check.runId !== currentRunId || scope.has(check.command)) continue;
        const kind = verificationKind(check.command);
        if ((kind !== "test" && kind !== "build") || parseNodeTestInvocation(check.command)) continue;
        scope.add(check.command);
        criteria.push({ source: "observed", label: check.command, command: check.command, afterSequence: 0, runId: currentRunId });
    }
    const observedCriteria: AcceptanceObservedCriterion[] = criteria
        .filter((item) => item.source === "observed")
        .map((item) => ({
            label: item.label,
            ...(item.command === undefined ? {} : { command: item.command }),
            ...(item.target === undefined ? {} : { target: item.target }),
            runId: item.runId,
            afterSequence: item.afterSequence,
        }));
    const artifactPaths = new Set<string>();
    for (const item of criteria) {
        const match = /^test -[efs] ([\w./-]+)$/u.exec(item.command ?? "");
        if (match?.[1] !== undefined) artifactPaths.add(match[1]);
    }
    for (const declaration of stageDeclarations) {
        for (const criterionText of declaration.acceptanceCriteria) {
            const parsed = readStageAcceptanceCriterion(criterionText);
            const match = /^test -[efs] ([\w./-]+)$/u.exec(parsed.command ?? "");
            if (match?.[1] !== undefined) artifactPaths.add(match[1]);
        }
    }
    const needsWorkspace = checks.some(check => scope.has(check.command)) || relevant.some(attempt => attempt.stamp !== null)
        || artifactPaths.size > 0;
    let root: GoalFileRoot | undefined;
    if (needsWorkspace) {
        root = await resolveRoot(goalId);
    } else {
        try {
            root = await resolveRoot(goalId);
        } catch {
            root = { ok: false };
        }
    }
    const workspace = root?.ok
        ? await readVerificationWorkspace(root.root, [], signal) : undefined;
    const stillMounted = root?.ok && workspace !== undefined
        ? await resolveRoot(goalId) : undefined;
    const currentWorkspace = stillMounted?.ok && root?.ok && stillMounted.root === root.root ? workspace : undefined;
    const requirements = requested.map(requirement => evaluate(requirement, relevant, currentWorkspace, missingThroughRun));
    const requestedById = new Map(requested.map(requirement => [requirement.id, requirement]));
    const evidence: Evidence[] = relevant.slice(-MAX_HISTORY).reverse().map(({ stamp, startedAt: _anchor, ...attempt }) => ({
        ...attempt, current: stamp !== null && stamp === currentWorkspace?.stamp,
    }));
    const assessment = assessCriteria(criteria, checks, currentWorkspace?.stamp, runOrder, missingThroughRun);
    const verificationEvidence = await extractVerificationEvidence({
        currentRunId,
        checks,
        runs: evidenceRuns,
        rootPath: root?.ok ? root.root : undefined,
        workspaceStamp: currentWorkspace?.stamp,
        signal,
        artifactPaths: [...artifactPaths],
        modelAssociations,
        missingThroughRun,
        historyPartial: missingThroughRun > 0,
    });
    let project: ProjectAcceptanceDiscovery = { status: "unavailable", fingerprint: "", candidates: [] };
    if (root?.ok && (!needsWorkspace || currentWorkspace !== undefined)) {
        project = await discoverProjectAcceptanceCandidates(root.root, signal);
    }
    const evaluatedRequirements: AcceptanceEvaluatedRequirement[] = requirements.map(requirement => {
        const anchor = requestedById.get(requirement.id);
        return {
            id: requirement.id,
            scopes: requirement.scopes,
            status: requirement.status,
            reason: requirement.reason,
            evidenceIds: anchor === undefined ? [] : relevant
                .filter(attempt => afterRequest(attempt, anchor)
                    && requirement.scopes.some(scope => relates(attempt, scope)))
                .slice(-MAX_HISTORY)
                .reverse()
                .map(attempt => `ev:${attempt.runId}:${attempt.sequence}`),
        };
    });
    const ledger = buildAcceptanceLedger({
        goal,
        checks,
        runOrder,
        ...(currentWorkspace?.stamp === undefined ? {} : { workspaceStamp: currentWorkspace.stamp }),
        missingThroughRun,
        historyPartial: missingThroughRun > 0,
        ...(stageDeclarations.length === 0 ? {} : { stageDeclarations }),
        ...(stageAcceptances.length === 0 ? {} : { stageAcceptances }),
        ...(modelEvidenceSuggestions.length === 0 ? {} : { modelEvidenceSuggestions }),
        ...(observedCriteria.length === 0 ? {} : { observedCriteria }),
        ...(evaluatedRequirements.length === 0 ? {} : { evaluatedRequirements }),
        ...(verificationEvidence.length === 0 ? {} : { verificationEvidence }),
        project,
    });
    return {
        goalId, currentRunId, historyPartial: missingThroughRun > 0, requirements, evidence,
        verificationEvidence,
        ...(assessment.length ? { criteria: assessment } : {}),
        ledger,
    };
}

/** 投影用户明确要求的检查；缺少证据不能推断失败，单项通过也不代表整个任务完成。 */
export function requestedCheckProgress(check: Check) {
    return {
        scopes: check.scopes,
        status: checkStatus(check),
        reason: check.reason,
        remaining: check.unverifiedScopes,
    };
}

function checkStatus(check: Check): "passed" | "failed" | "stale" | "partial" | "unavailable" | "unknown" {
    if (check.status !== "unverified") return check.status;
    switch (check.reason) {
        case "workspace_changed": return "stale";
        case "partial_scope": return "partial";
        case "history_partial":
        case "workspace_unavailable":
        case "output_incomplete": return "unavailable";
        default: return "unknown";
    }
}
