import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

import type { WorkspaceDelta, WorkspaceDeltaEntry } from "../../sandbox/src/index";
import { buildCommittedEvidenceIndex } from "../src/evidence-gate";
import { executionProgress } from "../src/execution-progress";
import type { ExecutionProgress } from "../src/execution-progress";
import { createGoal, type Goal } from "../src/domain";
import { allocateImmutableEvent, type TrajectoryEvent, type TrajectoryEventDraft } from "../src/trajectory";
import type { GenerationBudgetAllocation } from "../src/generation-budget";
import {
    assessProgress,
    assessProgressRisk,
    type ProgressAssessment,
} from "../src/progress-assessment";
import { currentProtocols } from "./current-fixtures";

const ref = { goalId: "g", runId: "r", phase: "executing" } as const;
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const success = (output: unknown = {}, summary = "ok") => ({
    kind: "success" as const,
    output: output as never,
    summary,
});

function goalOf(intent: string): Goal {
    return createGoal({
        ...currentProtocols,
        id: "g",
        runId: "r",
        promptBundleVersion: 1,
        maxSteps: 100,
        intent,
        profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: ["read_file", "write_file", "bash"] },
    });
}

function toolResult(
    toolId: string,
    actionId: string,
    observation: ReturnType<typeof success> | {
        kind: "failure";
        code: string;
        message: string;
        retryable: boolean;
    },
    extra: {
        readonly readOnly?: boolean;
        readonly fileChanges?: readonly { path: string; before: string | null; after: string | null }[];
        readonly workspaceDelta?: WorkspaceDelta;
    } = {},
): TrajectoryEventDraft {
    return {
        ...ref,
        eventType: "tool_finished",
        actionId,
        readOnly: extra.readOnly ?? !["write_file", "edit_file", "apply_patch", "bash"].includes(toolId),
        ...(extra.fileChanges === undefined ? {} : { fileChanges: extra.fileChanges }),
        ...(extra.workspaceDelta === undefined ? {} : { workspaceDelta: extra.workspaceDelta }),
        payload: {
            type: "tool_finished",
            actionId,
            toolId,
            observation,
        },
    };
}

function shell(
    command: string,
    failed = false,
    stdout = "3 passed in 0.22s",
    extra: { readonly workspaceDelta?: WorkspaceDelta } = {},
): TrajectoryEventDraft[] {
    const tool = { actionId: "shell", toolId: "bash" };
    return [
        { ...ref, eventType: "tool_started", actionId: tool.actionId,
            payload: { type: "tool_started", ...tool, input: { command } } },
        { ...ref, eventType: "tool_finished", actionId: tool.actionId, readOnly: false,
            ...(extra.workspaceDelta === undefined ? {} : { workspaceDelta: extra.workspaceDelta }),
            payload: { type: "tool_finished", ...tool, observation: failed
                ? { kind: "failure", code: "COMMAND_FAILED", message: "failed", retryable: true }
                : { ...success({ exitCode: 0, stdout }) } } },
    ];
}

function eventsOf(drafts: readonly TrajectoryEventDraft[]): readonly TrajectoryEvent[] {
    return drafts.map((draft, index) => allocateImmutableEvent(draft, index + 1, `e${index + 1}`));
}

function indexOf(events: readonly TrajectoryEvent[], committedThroughSequence = events.length) {
    return buildCommittedEvidenceIndex({
        goalId: "g",
        runId: "r",
        committedThroughSequence,
        events,
    });
}

function baseProgress(events: readonly TrajectoryEvent[]): ExecutionProgress {
    return executionProgress(indexOf(events));
}

function assess(goal: Goal, events: readonly TrajectoryEvent[], progress?: ExecutionProgress) {
    return assessProgress({
        goal,
        evidence: indexOf(events),
        ...(progress === undefined ? {} : { progress }),
    });
}

const completeDelta = (entries: readonly WorkspaceDeltaEntry[]): WorkspaceDelta => ({
    coverage: "complete",
    attribution: "action",
    scope: "action",
    entries,
    omitted: 0,
    reasons: [],
});

const noBudget: GenerationBudgetAllocation = {
    recoveryCapacity: {},
    admission: { kind: "admit" },
    prioritizeVerification: false,
};

test("空证据保持五个维度未知且不产生风险", () => {
    const goal = goalOf("Answer the question.");
    const assessment = assess(goal, []);
    assert.deepEqual(assessment, {
        information: {
            status: "unknown",
            distinctObservations: 0,
            repeatedObservations: 0,
            repeatedObservationStreak: 0,
            newPaths: 0,
            newErrorKinds: 0,
            evidenceSequences: [],
        },
        execution: {
            status: "unknown",
            successfulOperations: 0,
            failedOperations: 0,
            consecutiveFailedOperations: 0,
            workspaceChanges: 0,
            evidenceSequences: [],
        },
        deliverables: {
            requirement: "unknown",
            status: "unknown",
            presentPaths: 0,
            evidenceSequences: [],
        },
        verification: {
            status: "unknown",
            passedChecks: 0,
            failedChecks: 0,
            unresolvedChecks: 0,
            sourceChanged: false,
            evidenceSequences: [],
        },
        quality: {
            status: "unknown",
            resolvedErrorKinds: 0,
            unresolvedErrorKinds: 0,
            evidenceSequences: [],
        },
    } satisfies ProgressAssessment);
    const risk = assessProgressRisk({
        assessment,
        progress: { consecutiveReadOnlyTurns: 0, verification: "unknown" },
        requestBudget: noBudget,
    });
    assert.deepEqual(risk, { signals: [], intervention: "none", explicitFailure: false });
});

test("重复读取同一内容不增加信息，新的不同观察恢复信息增量", () => {
    const goal = goalOf("Audit the repository.");
    const readA = toolResult("read_file", "a1", success({ path: "README.md", text: "SECRET-READ-BODY" }, "Read README"));
    const readAgain = toolResult("read_file", "a2", success({ path: "README.md", text: "SECRET-READ-BODY" }, "Read README"));
    const firstEvents = eventsOf([readA]);
    const first = assess(goal, firstEvents);
    assert.equal(first.information.status, "advanced");
    assert.equal(first.information.distinctObservations, 1);
    assert.equal(first.information.repeatedObservations, 0);
    assert.equal(first.information.latestObservation, "new");
    assert.equal(first.information.latestObservationSequence, 1);
    assert.deepEqual(first.information.evidenceSequences, [1]);
    assert.equal(first.execution.status, "advanced");
    assert.equal(first.execution.successfulOperations, 1);
    assert.deepEqual(first.execution.evidenceSequences, [1]);
    assert.equal(first.deliverables.requirement, "not_required");
    assert.equal(first.deliverables.status, "not_required");
    assert.equal(first.verification.status, "unknown");
    assert.equal(first.quality.status, "unknown");

    const repeatedEvents = eventsOf([readA, readAgain]);
    const repeatedProgress = baseProgress(repeatedEvents);
    const repeated = assess(goal, repeatedEvents, repeatedProgress);
    assert.equal(repeated.information.status, "unchanged");
    assert.equal(repeated.information.distinctObservations, 1);
    assert.equal(repeated.information.repeatedObservations, 1);
    assert.equal(repeated.information.latestObservation, "repeated");
    assert.equal(repeated.information.latestObservationSequence, 2);
    assert.equal(repeated.information.repeatedObservationStreak, 1);
    assert.deepEqual(repeated.information.evidenceSequences, [1]);
    const repeatedRisk = assessProgressRisk({
        assessment: repeated,
        progress: repeatedProgress,
        requestBudget: noBudget,
    });
    assert.deepEqual(repeatedRisk.signals.map((signal) => signal.code), [
        "repeated_observation",
        "no_new_evidence",
    ]);
    assert.equal(repeatedRisk.intervention, "inform");
    assert.equal(repeatedRisk.explicitFailure, false);
    assert.deepEqual(repeatedRisk.signals[0]?.evidenceSequences, [2]);

    const readNew = toolResult("read_file", "a3", success({ path: "src/app.ts", text: "OTHER-BODY" }, "Read app"));
    const refreshedEvents = eventsOf([readA, readAgain, readNew]);
    const refreshed = assess(goal, refreshedEvents, baseProgress(refreshedEvents));
    assert.equal(refreshed.information.status, "advanced");
    assert.equal(refreshed.information.distinctObservations, 2);
    assert.equal(refreshed.information.repeatedObservations, 1);
    assert.equal(refreshed.information.latestObservation, "new");
    assert.equal(refreshed.information.repeatedObservationStreak, 0);
    assert.deepEqual(refreshed.information.evidenceSequences, [1, 3]);
    assert.deepEqual(assessProgressRisk({
        assessment: refreshed,
        progress: baseProgress(refreshedEvents),
        requestBudget: noBudget,
    }).signals, []);
});

test("工作区变化按归因与来源计入交付物，生成与临时路径不算结果", () => {
    const goal = goalOf("Write the result to out.txt.");
    const exactEvents = eventsOf([toolResult("write_file", "w1", success({ path: "out.txt", bytes: 2 }), {
        fileChanges: [{ path: "out.txt", before: null, after: digest("ok") }],
    })]);
    const exactProgress = baseProgress(exactEvents);
    const exact = assess(goal, exactEvents, exactProgress);
    assert.equal(exact.deliverables.requirement, "required");
    assert.equal(exact.deliverables.status, "present");
    assert.equal(exact.deliverables.presentPaths, 1);
    assert.deepEqual(exact.deliverables.evidenceSequences, [1]);
    assert.equal(exact.information.newPaths, 1);
    assert.equal(exact.execution.workspaceChanges, 1);
    const exactRisk = assessProgressRisk({ assessment: exact, progress: exactProgress, requestBudget: noBudget });
    assert.deepEqual(exactRisk.signals.map((signal) => signal.code), ["verification_debt"]);
    assert.equal(exactRisk.intervention, "none", "单一验证债信号不升级干预");

    const shellEvents = eventsOf([toolResult("bash", "b1", success({ exitCode: 0 }, "done"), {
        readOnly: false,
        workspaceDelta: completeDelta([{ path: "out.txt", kind: "created", source: "metadata" }]),
    })]);
    const shell = assess(goal, shellEvents, baseProgress(shellEvents));
    assert.equal(shell.deliverables.status, "present");
    assert.equal(shell.deliverables.presentPaths, 1);
    assert.equal(shell.information.newPaths, 1);

    const artifactEvents = eventsOf([toolResult("bash", "b2", success({ exitCode: 0, stdout: "built" }), {
        readOnly: false,
        workspaceDelta: completeDelta([
            { path: "dist/out.js", kind: "generated", source: "metadata" },
            { path: "tmp/scratch.tmp", kind: "created", source: "metadata" },
            { path: "node_modules/pkg/index.js", kind: "created", source: "metadata" },
        ]),
    })]);
    const artifact = assess(goal, artifactEvents, baseProgress(artifactEvents));
    assert.equal(artifact.deliverables.status, "missing");
    assert.equal(artifact.deliverables.presentPaths, 0);
    assert.equal(artifact.information.newPaths, 0);
    assert.equal(artifact.execution.workspaceChanges, 0);
    assert.deepEqual(assessProgressRisk({
        assessment: artifact,
        progress: baseProgress(artifactEvents),
        requestBudget: noBudget,
    }).signals.map((signal) => signal.code), ["missing_deliverable"]);

    for (const delta of [
        { ...completeDelta([{ path: "out.txt", kind: "created", source: "metadata" }]), coverage: "partial" as const },
        { ...completeDelta([{ path: "out.txt", kind: "created", source: "metadata" }]), attribution: "uncertain" as const },
        { ...completeDelta([{ path: "out.txt", kind: "created", source: "metadata" }]), attribution: "batch" as const },
        { ...completeDelta([{ path: "out.txt", kind: "created", source: "metadata" }]), scope: "program" as const, attribution: "batch" as const },
        { ...completeDelta([{ path: "out.txt", kind: "created", source: "metadata" }]), attribution: "aggregate" as const, scope: "program" as const },
        { ...completeDelta([{ path: "out.txt", kind: "created", source: "metadata" }]), omitted: 1 },
    ]) {
        const events = eventsOf([toolResult("bash", "uncertain", success({ exitCode: 0 }), {
            readOnly: false,
            workspaceDelta: delta,
        })]);
        const result = assess(goal, events, baseProgress(events));
        assert.equal(result.deliverables.status, "missing", JSON.stringify(delta));
        assert.equal(result.deliverables.presentPaths, 0);
        assert.equal(result.execution.workspaceChanges, 0);
    }
});

test("只读审计任务不因缺少写入而报告缺失交付物，也不因多轮读取被强制写入", () => {
    const goal = goalOf("Audit the repository and report findings.");
    const read = toolResult("read_file", "r1", success({ path: "README.md", text: "same" }, "Read"));
    const events = eventsOf([read, read, read]);
    const progress = { ...baseProgress(events), consecutiveReadOnlyTurns: 25 };
    const assessment = assess(goal, events, progress);
    assert.equal(assessment.deliverables.requirement, "not_required");
    assert.equal(assessment.deliverables.status, "not_required");
    const risk = assessProgressRisk({ assessment, progress, requestBudget: noBudget });
    assert.equal(risk.signals.some((signal) => signal.code === "missing_deliverable"), false);
    assert.equal(risk.intervention, "inform");
    assert.ok(risk.signals.every((signal) => signal.code !== "repeated_failure"));
});

test("必需交付物缺失与重复读取同时出现时才建议补齐最小结果", () => {
    const goal = goalOf("Write the result to out.txt.");
    const read = toolResult("read_file", "r1", success({ path: "README.md", text: "same" }, "Read"));
    const events = eventsOf([read, read]);
    const progress = baseProgress(events);
    const assessment = assess(goal, events, progress);
    assert.equal(assessment.deliverables.requirement, "required");
    assert.equal(assessment.deliverables.status, "missing");
    const risk = assessProgressRisk({ assessment, progress, requestBudget: noBudget });
    assert.deepEqual(risk.signals.map((signal) => signal.code), [
        "repeated_observation",
        "no_new_evidence",
        "missing_deliverable",
    ]);
    assert.equal(risk.intervention, "recommend");
    assert.equal(risk.explicitFailure, false);
});

test("检查通过后同命令来源变化置为陈旧，生成与临时产物不会自过期", () => {
    const goal = goalOf("Fix the bug.");
    const edit = toolResult("write_file", "w1", success({ path: "src.ts", bytes: 1 }), {
        fileChanges: [{ path: "src.ts", before: null, after: digest("x") }],
    });
    const passedEvents = eventsOf([edit, ...shell("pytest")]);
    const passedProgress = baseProgress(passedEvents);
    const passed = assess(goal, passedEvents, passedProgress);
    assert.equal(passed.verification.status, "passed");
    assert.equal(passed.verification.sourceChanged, true);
    assert.deepEqual(passed.verification.evidenceSequences, [1, 3]);
    assert.deepEqual(assessProgressRisk({
        assessment: passed,
        progress: passedProgress,
        requestBudget: noBudget,
    }).signals, []);

    const sourceDelta = completeDelta([{ path: "src/fix.ts", kind: "created", source: "metadata" }]);
    const changedEvents = eventsOf([
        edit,
        ...shell("pytest"),
        ...shell("sed -i s/a/b/ src/fix.ts", false, "", { workspaceDelta: sourceDelta }),
    ]);
    const changedProgress = baseProgress(changedEvents);
    assert.equal(changedProgress.verification, "stale");
    const changed = assess(goal, changedEvents, changedProgress);
    assert.equal(changed.verification.status, "stale");
    const changedRisk = assessProgressRisk({
        assessment: changed,
        progress: changedProgress,
        requestBudget: noBudget,
    });
    assert.deepEqual(changedRisk.signals.map((signal) => signal.code), ["verification_debt"]);
    assert.equal(changedRisk.intervention, "none");

    const generatedEvents = eventsOf([
        edit,
        ...shell("pytest"),
        ...shell("npm run build", false, "", {
            workspaceDelta: completeDelta([
                { path: "dist/app.js", kind: "generated", source: "metadata" },
                { path: "tmp/cache.tmp", kind: "created", source: "metadata" },
            ]),
        }),
    ]);
    const generatedProgress = baseProgress(generatedEvents);
    assert.equal(generatedProgress.verification, "passed");
    assert.equal(generatedProgress.build?.status, "passed");
    const generated = assess(goal, generatedEvents, generatedProgress);
    assert.equal(generated.verification.status, "passed");
    assert.equal(generated.verification.buildStatus, "passed");
    assert.deepEqual(assessProgressRisk({
        assessment: generated,
        progress: generatedProgress,
        requestBudget: noBudget,
    }).signals, []);

    const failedEvents = eventsOf([edit, ...shell("pytest", true)]);
    const failedProgress = baseProgress(failedEvents);
    const failed = assess(goal, failedEvents, failedProgress);
    assert.equal(failed.verification.status, "failed");
    const failedRisk = assessProgressRisk({
        assessment: failed,
        progress: failedProgress,
        requestBudget: noBudget,
    });
    assert.equal(failedRisk.explicitFailure, true);
    assert.equal(failedRisk.intervention, "recommend");
    assert.ok(failedRisk.signals.some((signal) => signal.code === "verification_debt"));
});

test("重复读取与验证债同时存在时建议优先验证", () => {
    const goal = goalOf("Fix the bug.");
    const edit = toolResult("write_file", "w1", success({ path: "src.ts", bytes: 1 }), {
        fileChanges: [{ path: "src.ts", before: null, after: digest("x") }],
    });
    const read = toolResult("read_file", "r1", success({ path: "README.md", text: "same" }, "Read"));
    const events = eventsOf([edit, read, read]);
    const progress = baseProgress(events);
    const assessment = assess(goal, events, progress);
    assert.equal(assessment.verification.status, "unknown");
    const risk = assessProgressRisk({ assessment, progress, requestBudget: noBudget });
    assert.ok(risk.signals.some((signal) => signal.code === "verification_debt"));
    assert.ok(risk.signals.some((signal) => signal.code === "repeated_observation"));
    assert.equal(risk.intervention, "recommend");
});

test("质量维度从指标趋势与错误解决证据派生，回归作为明确失败证据", () => {
    const goal = goalOf("Audit the performance results.");
    const events = eventsOf([toolResult("read_file", "r1", success({ text: "x" }, "Read"))]);
    const base = baseProgress(events);
    const metric = (
        trend: "initial" | "improved" | "plateau" | "regressed",
        status: "passed" | "failed" | "unverified" = "unverified",
    ) => ({
        source: "user" as const,
        label: "./bench => speedup >= 2x",
        status,
        runId: "r",
        sequence: 5,
        metric: {
            name: "speedup", operator: ">=" as const, target: 2, unit: "x",
            current: 1.8, best: 1.8, trend,
        },
    });
    const regressedProgress = { ...base, criteria: [metric("regressed")] };
    const regressed = assess(goal, events, regressedProgress);
    assert.equal(regressed.quality.status, "regressed");
    assert.equal(regressed.quality.metricTrend, "regressed");
    const regressedRisk = assessProgressRisk({
        assessment: regressed,
        progress: regressedProgress,
        requestBudget: noBudget,
    });
    assert.equal(regressedRisk.explicitFailure, true);
    assert.equal(regressedRisk.intervention, "recommend");
    assert.deepEqual(regressedRisk.signals.map((signal) => signal.code), ["regression"]);

    const improved = assess(goal, events, { ...base, criteria: [metric("improved", "passed")] });
    assert.equal(improved.quality.status, "improved");
    assert.equal(improved.quality.metricTrend, "improved");
    const plateau = assess(goal, events, { ...base, criteria: [metric("plateau")] });
    assert.equal(plateau.quality.status, "unchanged");
    const initial = assess(goal, events, { ...base, criteria: [metric("initial")] });
    assert.equal(initial.quality.status, "unchanged");

    const failure = toolResult("probe", "p1", {
        kind: "failure", code: "E1", message: "bad", retryable: false,
    });
    const recoveredEvents = eventsOf([
        failure,
        toolResult("probe", "p2", success({ ok: true }, "ok")),
    ]);
    const recovered = assess(goal, recoveredEvents, baseProgress(recoveredEvents));
    assert.equal(recovered.quality.resolvedErrorKinds, 1);
    assert.equal(recovered.quality.unresolvedErrorKinds, 0);
    assert.equal(recovered.quality.status, "improved");

    const unresolvedEvents = eventsOf([failure]);
    const unresolved = assess(goal, unresolvedEvents, baseProgress(unresolvedEvents));
    assert.equal(unresolved.quality.resolvedErrorKinds, 0);
    assert.equal(unresolved.quality.unresolvedErrorKinds, 1);
    assert.equal(unresolved.quality.status, "unchanged");
});

test("连续工具失败构成重复失败显式证据，单次失败不升级", () => {
    const goal = goalOf("Audit the repository.");
    const failure = (actionId: string, code: string) => toolResult("probe", actionId, {
        kind: "failure", code, message: "bad", retryable: false,
    });
    const singleEvents = eventsOf([failure("p1", "E1")]);
    const singleProgress = baseProgress(singleEvents);
    const single = assess(goal, singleEvents, singleProgress);
    const singleRisk = assessProgressRisk({
        assessment: single,
        progress: singleProgress,
        requestBudget: noBudget,
    });
    assert.equal(single.execution.consecutiveFailedOperations, 1);
    assert.equal(singleRisk.explicitFailure, false);
    assert.equal(singleRisk.intervention, "none");

    const repeatedEvents = eventsOf([failure("p1", "E1"), failure("p2", "E2")]);
    const repeatedProgress = baseProgress(repeatedEvents);
    const repeated = assess(goal, repeatedEvents, repeatedProgress);
    assert.equal(repeated.execution.failedOperations, 2);
    assert.equal(repeated.execution.consecutiveFailedOperations, 2);
    assert.equal(repeated.information.newErrorKinds, 2);
    const repeatedRisk = assessProgressRisk({
        assessment: repeated,
        progress: repeatedProgress,
        requestBudget: noBudget,
    });
    assert.equal(repeatedRisk.explicitFailure, true);
    assert.equal(repeatedRisk.intervention, "recommend");
    const signal = repeatedRisk.signals.find((item) => item.code === "repeated_failure");
    assert.equal(signal?.count, 2);
    assert.deepEqual(signal?.evidenceSequences, [1, 2]);
});

test("评估与风险仅从已提交事件重建且输出不含正文、路径或命令", () => {
    const goal = goalOf("Write the result to out.txt.");
    const secret = "TOP-SECRET-CONTENT-12345";
    const drafts: TrajectoryEventDraft[] = [
        toolResult("read_file", "r1", success({ path: "README.md", text: secret }, "Read README")),
        toolResult("read_file", "r2", success({ path: "README.md", text: secret }, "Read README")),
        toolResult("write_file", "w1", success({ path: "out.txt", bytes: 2 }), {
            fileChanges: [{ path: "out.txt", before: null, after: digest(secret) }],
        }),
        ...shell("pytest"),
    ];
    const events = eventsOf(drafts);
    const progress = baseProgress(events);
    const indexed = assessProgress({
        goal,
        evidence: indexOf(events),
        progress,
    });
    const reversed = assessProgress({
        goal,
        evidence: [...indexOf(events).events.values()].reverse(),
        progress,
    });
    assert.deepEqual(reversed, indexed);
    const truncated = assessProgress({
        goal,
        evidence: indexOf(events, 2),
        progress: baseProgress(events.slice(0, 2)),
    });
    const explicitTruncated = assess(goal, events.slice(0, 2), baseProgress(events.slice(0, 2)));
    assert.deepEqual(truncated, explicitTruncated);
    const risk = assessProgressRisk({ assessment: indexed, progress, requestBudget: noBudget });
    const serialized = JSON.stringify({ indexed, risk });
    assert.equal(serialized.includes(secret), false);
    assert.equal(serialized.includes("README"), false);
    assert.equal(serialized.includes("out.txt"), false);
    assert.equal(serialized.includes("pytest"), false);
});

test("预算压力仅与多个独立信号或显式失败合并时才提高干预等级", () => {
    const goal = goalOf("Audit the repository.");
    const read = toolResult("read_file", "r1", success({ path: "README.md", text: "same" }, "Read"));
    const events = eventsOf([read, read, read]);
    const progress = baseProgress(events);
    const assessment = assess(goal, events, progress);
    const pressure = assessProgressRisk({
        assessment,
        progress,
        budget: { prioritizeVerification: true },
        requestBudget: { ...noBudget, admission: { kind: "deny", reason: "time_exhausted" } },
    });
    assert.deepEqual(pressure.signals.map((signal) => signal.code), [
        "repeated_observation",
        "no_new_evidence",
        "budget_pressure",
    ]);
    assert.equal(pressure.intervention, "recommend");

    const freshEvents = eventsOf([read]);
    const freshProgress = baseProgress(freshEvents);
    const fresh = assess(goal, freshEvents, freshProgress);
    const budgetOnly = assessProgressRisk({
        assessment: fresh,
        progress: freshProgress,
        budget: { prioritizeVerification: true },
        requestBudget: { ...noBudget, admission: { kind: "deny", reason: "time_exhausted" } },
    });
    assert.deepEqual(budgetOnly.signals.map((signal) => signal.code), ["budget_pressure"]);
    assert.equal(budgetOnly.intervention, "none");
    assert.equal(budgetOnly.explicitFailure, false);
});

test("Shell 增删改重命名与程序聚合增量按归因计数且不重复", () => {
    const goal = goalOf("Write the result to out.txt.");
    const events = eventsOf([toolResult("bash", "b1", success({ exitCode: 0 }), {
        readOnly: false,
        workspaceDelta: completeDelta([
            { path: "added.txt", kind: "created", source: "metadata" },
            { path: "existing.txt", kind: "modified", source: "metadata" },
            { path: "removed.txt", kind: "deleted", source: "metadata" },
            { path: "old-name.txt", kind: "renamed", previousPath: "old.txt", source: "metadata" },
            { path: "dist/bundle.js", kind: "generated", source: "metadata" },
        ]),
    })]);
    const result = assess(goal, events, baseProgress(events));
    assert.equal(result.information.newPaths, 3);
    assert.equal(result.execution.workspaceChanges, 4);
    assert.equal(result.deliverables.status, "present");
    assert.equal(result.deliverables.presentPaths, 3);
    assert.equal(result.verification.sourceChanged, true);

    const aggregateEvent = toolResult("execute_program", "p1", success({ result: 1 }), {
        readOnly: false,
        workspaceDelta: {
            coverage: "complete",
            attribution: "aggregate",
            scope: "program",
            entries: [{ path: "program-output.txt", kind: "created", source: "metadata" }],
            omitted: 0,
            reasons: [],
        },
    });
    const aggregate = assess(goal, eventsOf([aggregateEvent]), baseProgress(eventsOf([aggregateEvent])));
    assert.equal(aggregate.information.status, "unknown");
    assert.equal(aggregate.execution.status, "unknown");
    assert.equal(aggregate.deliverables.status, "missing");
    assert.equal(aggregate.deliverables.presentPaths, 0);
    assert.equal(aggregate.execution.workspaceChanges, 0);
});

test("恢复从提交边界重建，区分重复读取、只读发现和实际修改", () => {
    const truncated: TrajectoryEventDraft = {
        ...ref, executionUnitId: "u", stepIndex: 2, eventType: "model_repair_feedback_recorded",
        payload: {
            type: "model_repair_feedback_recorded", stage: "decide", attempt: 1,
            feedback: {
                goalId: ref.goalId, runId: ref.runId, executionUnitId: "u", stepOrdinal: 2,
                stage: "decide", origin: "response_parse", code: "MODEL_OUTPUT_TRUNCATED", attempt: 1,
                recoveryAction: "reduce_scope",
                issues: [{ code: "output_limit_reasoning_only", path: [], message: "Reduce scope." }],
            },
        },
    };
    const write = goalOf("Write the result to out.txt.");
    const audit = goalOf("Audit the repository and report findings.");
    const read = toolResult("read_file", "a", success("first"));
    const events = eventsOf([
        read, truncated, toolResult("read_file", "b", success("first")), truncated,
        toolResult("read_file", "c", success("new")),
        toolResult("write_file", "d", success(), {
            fileChanges: [{ path: "out.txt", before: null, after: digest("done") }],
        }),
    ]);
    const at = (goal: Goal, end: number) => assessProgress({ goal, evidence: indexOf(events, end) }).recovery;
    assert.equal(at(write, 1), undefined);
    assert.equal(at(write, 3)?.truncations, 1);
    assert.equal(at(audit, 3)?.truncations, 1);
    assert.equal(at(write, 4)?.truncations, 2);
    assert.equal(at(audit, 5), undefined);
    assert.equal(at(write, 5)?.truncations, 2);
    assert.equal(at(write, 6), undefined);
});
