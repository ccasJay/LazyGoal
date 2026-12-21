import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    type AgentProfile,
    type CompletedRunRecord,
    type Goal,
    type RunFinalization,
    type RunFinalizationDeliverable,
} from "../src/index";
import {
    deriveFinalizationGuidance,
    deriveResumeBriefing,
    type FinalizationGuidanceInput,
} from "../src/finalization-guidance";
import type { ExecutionProgress } from "../src/execution-progress";
import type { ProgressAssessment } from "../src/progress-assessment";
import { currentProtocols } from "./current-fixtures";

const profile: AgentProfile = {
    id: "guidance-profile",
    systemPrompt: "Test finalization guidance.",
    instructions: [],
    toolIds: ["bash", "write_file"],
};

function goalWith(completedRuns: readonly CompletedRunRecord[] = []): Goal {
    const created = createGoal({
        ...currentProtocols,
        promptBundleVersion: 1,
        id: "goal-guidance",
        intent: "Implement and verify the result.",
        profile,
        runId: "run-current",
        maxSteps: 8,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    });
    return {
        ...created,
        state: {
            ...created.state,
            completedRuns: [...completedRuns],
        },
    };
}

function assessment(overrides: Partial<ProgressAssessment> = {}): ProgressAssessment {
    return {
        information: {
            status: "advanced",
            distinctObservations: 2,
            repeatedObservations: 0,
            latestObservation: "new",
            latestObservationSequence: 2,
            repeatedObservationStreak: 0,
            newPaths: 1,
            newErrorKinds: 0,
            evidenceSequences: [2],
        },
        execution: {
            status: "advanced",
            successfulOperations: 2,
            failedOperations: 0,
            consecutiveFailedOperations: 0,
            workspaceChanges: 1,
            evidenceSequences: [1, 2],
        },
        deliverables: {
            requirement: "required",
            status: "present",
            presentPaths: 7,
            evidenceSequences: [2],
        },
        verification: {
            status: "failed",
            passedChecks: 1,
            failedChecks: 1,
            unresolvedChecks: 5,
            sourceChanged: true,
            evidenceSequences: [1, 2],
        },
        quality: {
            status: "unchanged",
            resolvedErrorKinds: 0,
            unresolvedErrorKinds: 0,
            evidenceSequences: [],
        },
        ...overrides,
    };
}

function progressWith(overrides: Partial<ExecutionProgress> = {}): ExecutionProgress {
    return {
        consecutiveReadOnlyTurns: 0,
        verification: "failed",
        assessment: assessment(),
        acceptance: [
            { id: "c1", source: "user", kind: "command", label: "npm test", status: "failed", assessment: "mandatory", revision: 1, evidenceCount: 1 },
            { id: "c2", source: "stage", kind: "requirement", label: "x".repeat(140), status: "stale", assessment: "mandatory", revision: 1, evidenceCount: 0 },
            { id: "c3", source: "user", kind: "requirement", label: "check edge", status: "unverified", assessment: "mandatory", revision: 1, evidenceCount: 0 },
            { id: "c4", source: "project", kind: "command", label: "advisory candidate", status: "unverified", assessment: "advisory", revision: 1, evidenceCount: 0 },
            { id: "c5", source: "user", kind: "requirement", label: "passed check", status: "passed", assessment: "mandatory", revision: 1, evidenceCount: 1 },
            { id: "c6", source: "stage", kind: "requirement", label: "manual confirmation", status: "unverifiable", assessment: "mandatory", revision: 1, evidenceCount: 0 },
            { id: "c7", source: "user", kind: "requirement", label: "slow check", status: "unverified", assessment: "mandatory", revision: 1, evidenceCount: 0 },
        ],
        risk: { signals: [{ code: "budget_pressure", evidenceSequences: [] }], intervention: "none", explicitFailure: false },
        ...overrides,
    };
}

function deliverables(): readonly RunFinalizationDeliverable[] {
    return [
        { path: "src/app.ts", kind: "modified" },
        { path: "src/long/" + "p".repeat(200) + ".ts", kind: "created" },
        { path: "src/z.ts", kind: "created" },
        { path: "src/b.ts", kind: "created" },
        { path: "src/a.ts", kind: "created" },
    ];
}

function finalization(
    overrides: Partial<Omit<RunFinalization, "failure">> & {
        readonly failure?: RunFinalization["failure"] | null;
    } = {},
): RunFinalization {
    const { failure: failureOverride, ...rest } = overrides;
    const failure = failureOverride === null
        ? undefined
        : failureOverride ?? { code: "TOOL_EXECUTION_ERROR", summary: "Tool execution failed", sequence: 4 };
    return {
        status: "completed",
        terminationReason: "completed",
        deliveryStatus: "verified",
        deliverables: [
            { path: "src/app.ts", kind: "modified" },
            { path: "src/second.ts", kind: "created" },
            { path: "long/" + "q".repeat(220) + ".ts", kind: "created" },
            { path: "out/report.md", kind: "created" },
            { path: "out/extra.txt", kind: "created" },
        ],
        evidence: [{ id: "ve_1", proofKind: "test_result", status: "passed", freshness: "current", sequence: 8 }],
        unmetConditions: [
            { id: "c1", source: "user", kind: "command", status: "failed", label: "npm test", revision: 1 },
            { id: "c2", source: "stage", kind: "requirement", status: "stale", label: "y".repeat(140), revision: 1 },
            { id: "c3", source: "user", kind: "requirement", status: "unverified", label: "check edge", revision: 1 },
            { id: "c4", source: "stage", kind: "requirement", status: "unverified", label: "manual check", revision: 1 },
            { id: "c5", source: "user", kind: "requirement", status: "unverified", label: "extra check", revision: 1 },
        ],
        ...(failure === undefined ? {} : { failure }),
        recovery: { modelStageRetryable: false, unknownActionOutcome: false },
        ...rest,
    };
}

function archived(runId: string, overrides: Partial<CompletedRunRecord> = {}): CompletedRunRecord {
    const final = overrides.finalization ?? finalization();
    return {
        runId,
        status: final.status,
        stepCount: 3,
        committedThroughSequence: 12,
        messageRange: { start: 0, end: 2 },
        finalization: final,
        ...overrides,
    };
}

const baseBudget = {
    remainingSteps: 1,
    remainingModelRequests: 2,
    remainingTimeMs: 5_000,
    stepsUsedRatio: 7 / 8,
    requestsUsedRatio: 0.9,
    timeUsedRatio: 0.95,
    recentAverageRequestMs: 2_500,
    estimatedRemainingRequests: 1,
    prioritizeVerification: true,
} as const;

const baseRequestBudget = {
    availableGenerationTimeMs: 1_000,
    finalizationReserveMs: 500,
    verificationReserveMs: 500,
    recoveryCapacity: {},
    admission: { kind: "admit" as const },
    prioritizeVerification: true,
};

test("提前收尾提示只在预算或资源压力存在时派生", () => {
    assert.equal(deriveFinalizationGuidance({}), undefined);
    assert.equal(deriveFinalizationGuidance({ budget: { prioritizeVerification: false }, requestBudget: {
        availableGenerationTimeMs: 100_000,
        recoveryCapacity: {},
        admission: { kind: "admit" },
        prioritizeVerification: false,
    } }), undefined);
    assert.equal(deriveFinalizationGuidance({
        budget: { prioritizeVerification: false, recentAverageRequestMs: 40_000, remainingTimeMs: 200_000 },
        requestBudget: {
            availableGenerationTimeMs: 120_000,
            recoveryCapacity: {},
            admission: { kind: "admit" },
            prioritizeVerification: false,
        },
    }), undefined);
    assert.equal(deriveFinalizationGuidance({
        budget: { prioritizeVerification: true, remainingSteps: 2 },
    })?.priority, "verify_and_preserve");
    assert.equal(deriveFinalizationGuidance({
        requestBudget: {
            recoveryCapacity: {},
            admission: { kind: "deny", reason: "time_exhausted" },
            prioritizeVerification: false,
        },
    })?.priority, "verify_and_preserve");
    assert.equal(deriveFinalizationGuidance({
        budget: { prioritizeVerification: false, recentAverageRequestMs: 40_000 },
        requestBudget: {
            availableGenerationTimeMs: 80_000,
            recoveryCapacity: {},
            admission: { kind: "admit" },
            prioritizeVerification: false,
        },
    })?.priority, "verify_and_preserve");
    assert.equal(deriveFinalizationGuidance({
        requestBudget: {
            recoveryCapacity: {},
            admission: { kind: "admit" },
            prioritizeVerification: true,
        },
    })?.priority, "verify_and_preserve");
    assert.equal(deriveFinalizationGuidance({
        progress: progressWith(),
    })?.priority, "verify_and_preserve");
});

test("提前收尾提示映射客观交付物、验证缺口与预算余量并有界内容无关", () => {
    const input: FinalizationGuidanceInput = {
        progress: progressWith(),
        budget: baseBudget,
        requestBudget: baseRequestBudget,
        deliverables: deliverables(),
    };
    const guidance = deriveFinalizationGuidance(input);
    assert.ok(guidance);
    assert.deepEqual(guidance, {
        priority: "verify_and_preserve",
        remainingTimeMs: 5_000,
        estimatedRemainingRequests: 1,
        deliverables: {
            requirement: "required",
            status: "present",
            count: 7,
            paths: [
                "src/app.ts",
                "src/long/" + "p".repeat(151),
                "src/z.ts",
                "src/b.ts",
            ],
        },
        verification: {
            status: "failed",
            unresolvedChecks: 5,
            unmetAcceptance: 5,
            unmetConditions: [
                { label: "npm test", status: "failed" },
                { label: "x".repeat(96), status: "stale" },
                { label: "check edge", status: "unverified" },
                { label: "manual confirmation", status: "unverifiable" },
            ],
        },
    });
    assert.deepEqual(deriveFinalizationGuidance(input), guidance);
    const serialized = JSON.stringify(guidance);
    assert.ok(serialized.length < 1_200);
    assert.equal(serialized.includes("advisory candidate"), false);
    assert.equal(serialized.includes("src/a.ts"), false);
    assert.equal(serialized.includes("ve_1"), false);
});

test("预算未限制时省略数字，进展评估缺失时不补造交付物或验证", () => {
    const limited = deriveFinalizationGuidance({
        budget: { prioritizeVerification: true, remainingSteps: 0 },
    });
    assert.deepEqual(limited, { priority: "verify_and_preserve" });
    const raw = deriveFinalizationGuidance({
        progress: {
            consecutiveReadOnlyTurns: 0,
            verification: "unknown",
            acceptance: progressWith().acceptance ?? [],
        },
        budget: baseBudget,
        deliverables: deliverables(),
    });
    assert.ok(raw);
    assert.equal("deliverables" in raw, false);
    assert.equal("verification" in raw, false);
    assert.equal(raw.remainingTimeMs, 5_000);
    assert.equal(raw.estimatedRemainingRequests, 1);
});

test("恢复简报只读取最新已归档终结报告并保持有界确定性", () => {
    const older = archived("run-old", {
        finalization: finalization({
            deliveryStatus: "partial",
            status: "failed",
            terminationReason: "time_limit_exceeded",
            stopCode: "EXECUTION_TIME_LIMIT_EXCEEDED",
            stopSummary: "old summary",
        }),
    });
    const latest = archived("run-latest", {
        finalization: finalization({
            recovery: {
                modelStageRetryable: true,
                unknownActionOutcome: true,
                pendingAction: { actionId: "a".repeat(300), toolId: "write_file" },
            },
        }),
    });
    const goal = goalWith([older, latest]);
    const briefing = deriveResumeBriefing(goal);
    assert.ok(briefing);
    assert.deepEqual(briefing, {
        deliveryStatus: "verified",
        outcome: "completed",
        terminationReason: "completed",
        deliverables: {
            count: 5,
            paths: [
                "src/app.ts",
                "src/second.ts",
                "long/" + "q".repeat(155),
                "out/report.md",
            ],
        },
        unmetAcceptance: {
            count: 5,
            items: [
                { label: "npm test", status: "failed" },
                { label: "y".repeat(96), status: "stale" },
                { label: "check edge", status: "unverified" },
                { label: "manual check", status: "unverified" },
            ],
        },
        failure: { code: "TOOL_EXECUTION_ERROR", summary: "Tool execution failed" },
        recovery: {
            modelStageRetryable: true,
            unknownActionOutcome: true,
            pendingAction: { actionId: "a".repeat(256), toolId: "write_file" },
        },
    });
    assert.deepEqual(deriveResumeBriefing(goal), briefing);
    const serialized = JSON.stringify(briefing);
    assert.ok(serialized.length < 1_500);
    assert.equal(serialized.includes("extra check"), false);
    assert.equal(serialized.includes("old summary"), false);
});

test("恢复简报忽略当前 Run 的终结报告，并被清除的终结或旧归档缺失正确省略", () => {
    const noArchived = goalWith();
    const currentOnly: Goal = {
        ...noArchived,
        state: {
            ...noArchived.state,
            run: {
                ...noArchived.state.run,
                status: "failed",
                finalization: finalization({ status: "failed", terminationReason: "execution_error" }),
            },
        },
    };
    assert.equal(deriveResumeBriefing(currentOnly), undefined);

    const clearedRetry: Goal = {
        ...noArchived,
        state: {
            ...noArchived.state,
            run: { ...noArchived.state.run, status: "failed" },
        },
    };
    assert.equal(deriveResumeBriefing(clearedRetry), undefined);

    const oldFinal = archived("run-older");
    const { finalization: _omitted, ...unfinalized } = archived("run-middle");
    const earlier = deriveResumeBriefing(goalWith([oldFinal, unfinalized]));
    assert.ok(earlier);
    assert.equal(earlier.deliveryStatus, "verified");
    assert.equal(earlier.failure?.code, "TOOL_EXECUTION_ERROR");
});

test("恢复简报仅在恢复提示存在时投影提示并省略空失败与未满足项", () => {
    const clean = finalization({
        status: "completed",
        terminationReason: "completed",
        deliveryStatus: "unverified",
        deliverables: [],
        unmetConditions: [],
        failure: null,
        recovery: { modelStageRetryable: false, unknownActionOutcome: false },
    });
    const briefing = deriveResumeBriefing(goalWith([archived("run-clean", { finalization: clean })]));
    assert.deepEqual(briefing, {
        deliveryStatus: "unverified",
        outcome: "completed",
        terminationReason: "completed",
        deliverables: { count: 0 },
        unmetAcceptance: { count: 0 },
    });
    const unknown = finalization({
        status: "cancelled",
        terminationReason: "cancelled",
        deliveryStatus: "unknown",
        deliverables: [],
        unmetConditions: [],
        failure: null,
        recovery: { modelStageRetryable: false, unknownActionOutcome: true },
    });
    const withUnknown = deriveResumeBriefing(goalWith([archived("run-unknown", { status: "cancelled", finalization: unknown })]));
    assert.deepEqual(withUnknown, {
        deliveryStatus: "unknown",
        outcome: "cancelled",
        terminationReason: "cancelled",
        deliverables: { count: 0 },
        unmetAcceptance: { count: 0 },
        recovery: { modelStageRetryable: false, unknownActionOutcome: true },
    });
});
