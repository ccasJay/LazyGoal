import assert from "node:assert/strict";
import { test } from "node:test";

import { buildAcceptanceLedger } from "../src/acceptance-ledger";
import type { CheckAttempt } from "../src/acceptance";
import { deriveRunFinalization } from "../src/run-finalization";
import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    transition,
    type AgentProfile,
    type Goal,
    type RunState,
} from "../src/index";
import {
    allocateImmutableEvent,
    type TrajectoryEvent,
    type TrajectoryEventDraft,
} from "../src/trajectory";
import type { VerificationEvidenceRecord, VerificationEvidenceProofKind, VerificationEvidenceFreshness, VerificationEvidenceStatus } from "../src/verification-evidence";
import type { WorkspaceDelta, WorkspaceDeltaEntry } from "../../sandbox/src/index";
import { currentProtocols } from "./current-fixtures";

const DIGEST_A = "a".repeat(64);
const DIGEST_B = "b".repeat(64);
const STAMP = `workspace-v1:${"c".repeat(64)}`;
const profile: AgentProfile = {
    id: "finalization-profile",
    systemPrompt: "Test finalization.",
    instructions: [],
    toolIds: ["bash", "write_file"],
};

function goalWith(intent: string, options: {
    readonly status?: "running" | "completed" | "failed" | "cancelled";
    readonly run?: Partial<RunState>;
    readonly stageCriteria?: readonly string[];
} = {}): Goal {
    const created = createGoal({
        ...currentProtocols,
        promptBundleVersion: 1,
        id: "goal-final",
        intent,
        profile,
        runId: "run-final",
        maxSteps: 8,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    });
    const started = transition(created.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    if (!started.ok) throw new Error("start failed");
    let run: RunState = {
        ...started.state,
        ...(options.stageCriteria === undefined ? {} : {
            currentStage: {
                stageId: "stage-1",
                revision: 1,
                status: "executing" as const,
                target: "Verify delivery",
                acceptanceCriteria: [...options.stageCriteria],
            },
        }),
        ...options.run,
    };
    const status = options.status ?? "running";
    if (status === "completed") {
        const next = transition(run, { kind: "decision", decision: { kind: "complete", summary: "模型声称完成", evidenceSequences: [] } });
        assert.equal(next.ok, true);
        if (next.ok) run = next.state;
    } else if (status === "failed") {
        const next = transition(run, { kind: "decision", decision: { kind: "fail", error: "Agent failed" } });
        assert.equal(next.ok, true);
        if (next.ok) run = next.state;
    } else if (status === "cancelled") {
        const next = transition(run, { kind: "cancel" });
        assert.equal(next.ok, true);
        if (next.ok) run = next.state;
    }
    return { ...created, state: { ...created.state, run } };
}

function checkAttempt(goal: Goal, command: string, status: "passed" | "failed" = "passed", stamp = STAMP): CheckAttempt {
    const output = status === "passed"
        ? { exitCode: 0, stdout: command === "npm test" ? "Tests: 1 passed\n" : "", verificationStamp: stamp }
        : { exitCode: 1, stdout: "", verificationStamp: stamp };
    return {
        runId: goal.state.run.id,
        sequence: 5,
        startedAt: 3,
        command,
        observation: status === "passed"
            ? { kind: "success", summary: "ok", output }
            : { kind: "failure", code: "COMMAND_FAILED", message: "failed", retryable: true, details: output },
    };
}

function ledgerFor(goal: Goal, checks: readonly CheckAttempt[] = [], workspaceStamp: string | null = STAMP) {
    return buildAcceptanceLedger({
        goal,
        checks,
        runOrder: new Map([[goal.state.run.id, 1]]),
        ...(workspaceStamp === null ? {} : { workspaceStamp }),
    });
}

function evidenceOf(
    goal: Goal,
    overrides: {
        readonly id?: string;
        readonly proofKind?: VerificationEvidenceProofKind;
        readonly status?: VerificationEvidenceStatus;
        readonly freshness?: VerificationEvidenceFreshness;
        readonly sequence?: number;
        readonly provenance?: VerificationEvidenceRecord["provenance"];
    } = {},
): VerificationEvidenceRecord {
    const status = overrides.status ?? "passed";
    const freshness = overrides.freshness ?? "current";
    return {
        id: overrides.id ?? "ve_test_1",
        proofKind: overrides.proofKind ?? "test_result",
        adapter: "command",
        status,
        reason: status === "passed" ? "verified" : status === "failed" ? "tests_failed" : "test_unverified",
        scope: { commands: ["npm test"] },
        runId: goal.state.run.id,
        runNumber: 1,
        sequence: overrides.sequence ?? 5,
        eventSequences: [overrides.sequence ?? 5],
        freshness,
        freshnessReason: freshness === "current" ? "exact_stamp" : freshness === "stale" ? "workspace_changed" : "workspace_unavailable",
        provenance: overrides.provenance ?? "tool_receipt",
    };
}

function event(
    goal: Goal,
    draft: Omit<TrajectoryEventDraft, "goalId" | "runId" | "phase">,
    sequence: number,
): TrajectoryEvent {
    return allocateImmutableEvent({
        goalId: goal.id,
        runId: goal.state.run.id,
        phase: "executing",
        ...draft,
    } as TrajectoryEventDraft, sequence, `event-${sequence}`);
}

function delta(entries: readonly WorkspaceDeltaEntry[], overrides: Partial<WorkspaceDelta> = {}): WorkspaceDelta {
    return {
        coverage: "complete",
        attribution: "action",
        scope: "action",
        entries,
        omitted: 0,
        reasons: [],
        ...overrides,
    };
}

function writeEvent(
    goal: Goal,
    sequence: number,
    options: {
        readonly delta?: WorkspaceDelta;
        readonly fileChanges?: readonly { readonly path: string; readonly before: string | null; readonly after: string | null }[];
        readonly toolId?: string;
    },
): TrajectoryEvent {
    return event(goal, {
        actionId: `action-${sequence}`,
        eventType: "tool_finished",
        readOnly: false,
        ...(options.delta === undefined ? {} : { workspaceDelta: options.delta }),
        ...(options.fileChanges === undefined ? {} : { fileChanges: options.fileChanges }),
        payload: {
            type: "tool_finished",
            actionId: `action-${sequence}`,
            toolId: options.toolId ?? "write_file",
            observation: { kind: "success", output: "ok", summary: "written" },
        },
    } as Omit<TrajectoryEventDraft, "goalId" | "runId" | "phase">, sequence);
}

test("completed Runs derive verified only from current substantive passed evidence and all required conditions", () => {
    const goal = goalWith("check: npm test", { status: "completed" });
    const check = checkAttempt(goal, "npm test");
    const verificationEvidence = [evidenceOf(goal)];
    const finalization = deriveRunFinalization({
        goal,
        evidence: { ledger: ledgerFor(goal, [check]), verificationEvidence },
    });

    assert.equal(finalization.status, "completed");
    assert.equal(finalization.terminationReason, "completed");
    assert.equal(finalization.deliveryStatus, "verified");
    assert.equal(finalization.evidence.length, 1);
    assert.equal(finalization.evidence[0]?.proofKind, "test_result");
    assert.equal(finalization.evidence[0]?.freshness, "current");
    assert.deepEqual(finalization.unmetConditions, []);
});

test("model completion claims and model-only associations never upgrade delivery status", () => {
    const goal = goalWith("check: npm test", { status: "completed" });
    const finalization = deriveRunFinalization({
        goal,
        evidence: {
            ledger: ledgerFor(goal, [checkAttempt(goal, "npm test")], null),
            verificationEvidence: [
                evidenceOf(goal, { proofKind: "model_association", status: "unverified", freshness: "unknown", provenance: "model_suggestion" }),
            ],
        },
    });
    assert.equal(finalization.deliveryStatus, "unverified");
    assert.deepEqual(finalization.evidence, []);
    assert.equal(finalization.unmetConditions[0]?.id.startsWith("u_"), true);
    assert.equal(finalization.unmetConditions[0]?.status, "unverified");

    const noEvidence = deriveRunFinalization({ goal: goalWith("完成实现", { status: "completed" }) });
    assert.equal(noEvidence.deliveryStatus, "unverified");
});

test("compile only evidence cannot mark functional delivery verified", () => {
    const goal = goalWith("check: tsc --noEmit", { status: "completed" });
    const verificationEvidence = [
        evidenceOf(goal, { proofKind: "build_result", freshness: "current" }),
    ];
    const finalization = deriveRunFinalization({
        goal,
        evidence: {
            ledger: ledgerFor(goal, [checkAttempt(goal, "tsc --noEmit")]),
            verificationEvidence,
        },
    });
    assert.notEqual(finalization.deliveryStatus, "verified");
    assert.equal(finalization.deliveryStatus, "partially_verified");
});

test("generic required conditions and stale checks keep completed delivery below verified", () => {
    const generic = goalWith("完成功能", { status: "completed", stageCriteria: ["检查接口一致性"] });
    const withTest = deriveRunFinalization({
        goal: generic,
        evidence: {
            ledger: ledgerFor(generic, [checkAttempt(generic, "npm test")]),
            verificationEvidence: [evidenceOf(generic)],
        },
    });
    assert.equal(withTest.deliveryStatus, "partially_verified");
    assert.equal(withTest.unmetConditions.some((item) => item.status === "unverifiable"), true);

    const stale = goalWith("check: npm test", { status: "completed" });
    const staleEvidence = evidenceOf(stale, { freshness: "stale" });
    const finalization = deriveRunFinalization({
        goal: stale,
        evidence: {
            ledger: buildAcceptanceLedger({
                goal: stale,
                checks: [checkAttempt(stale, "npm test", "passed", STAMP)],
                runOrder: new Map([[stale.state.run.id, 1]]),
                workspaceStamp: `workspace-v1:${"d".repeat(64)}`,
            }),
            verificationEvidence: [{ ...staleEvidence, freshness: "stale", freshnessReason: "workspace_changed" }],
        },
    });
    assert.notEqual(finalization.deliveryStatus, "verified");
    assert.equal(finalization.unmetConditions[0]?.status, "stale");
});

test("failed and budget-terminated Runs are partial only when committed work or evidence exists", () => {
    const failedWithWork = goalWith("实现功能并写入文件", {
        status: "failed",
        run: { stopReason: { kind: "time_limit_exceeded" } },
    });
    const deliverables = [writeEvent(failedWithWork, 2, {
        fileChanges: [{ path: "src/feature.ts", before: null, after: DIGEST_A }],
    })];
    const partial = deriveRunFinalization({
        goal: failedWithWork,
        events: deliverables,
        termination: { reason: "time_limit_exceeded", code: "EXECUTION_TIME_LIMIT_EXCEEDED", summary: "The configured execution time budget was exceeded" },
    });
    assert.equal(partial.status, "failed");
    assert.equal(partial.terminationReason, "time_limit_exceeded");
    assert.equal(partial.deliveryStatus, "partial");
    assert.equal(partial.deliverables[0]?.path, "src/feature.ts");
    assert.equal(partial.deliverables[0]?.digest, DIGEST_A);
    assert.equal(partial.failure?.code, "EXECUTION_TIME_LIMIT_EXCEEDED");

    const failedWithEvidence = goalWith("check: npm test", {
        status: "failed",
        run: { stopReason: { kind: "execution_error", code: "MODEL_REQUEST_FAILED", message: "timeout" } },
    });
    const evidencePartial = deriveRunFinalization({
        goal: failedWithEvidence,
        evidence: {
            ledger: ledgerFor(failedWithEvidence, [], null),
            verificationEvidence: [evidenceOf(failedWithEvidence, { freshness: "unknown" })],
        },
    });
    assert.equal(evidencePartial.deliveryStatus, "partial");

    const failedUnknown = goalWith("执行任务", {
        status: "failed",
        run: { stopReason: { kind: "max_steps_exceeded" } },
    });
    const unknown = deriveRunFinalization({ goal: failedUnknown });
    assert.equal(unknown.deliveryStatus, "unknown");
    assert.equal(unknown.terminationReason, "max_steps_exceeded");

    const failedUnverified = goalWith("check: npm test", {
        status: "failed",
        run: { stopReason: { kind: "execution_error", code: "MODEL_REQUEST_FAILED", message: "timeout" } },
    });
    const unverified = deriveRunFinalization({ goal: failedUnverified });
    assert.equal(unverified.deliveryStatus, "unverified");
    assert.equal(unverified.recovery.modelStageRetryable, true);
});

test("cancelled Runs are unknown without committed outcomes and partial with deliverables or evidence", () => {
    const cancelled = goalWith("取消任务", { status: "cancelled" });
    const unknown = deriveRunFinalization({ goal: cancelled });
    assert.equal(unknown.status, "cancelled");
    assert.equal(unknown.terminationReason, "cancelled");
    assert.equal(unknown.deliveryStatus, "unknown");
    assert.deepEqual(unknown.deliverables, []);

    const withWork = goalWith("取消任务", { status: "cancelled" });
    const partial = deriveRunFinalization({
        goal: withWork,
        events: [writeEvent(withWork, 4, {
            delta: delta([{
                path: "src/output.ts",
                kind: "created",
                source: "metadata",
                content: { kind: "digest", before: null, after: DIGEST_B },
            }]),
        })],
    });
    assert.equal(partial.deliveryStatus, "partial");
    assert.equal(partial.deliverables[0]?.path, "src/output.ts");
    assert.equal(partial.deliverables[0]?.digest, DIGEST_B);
    assert.equal(partial.deliverables[0]?.sequence, 4);

    const withEvidence = goalWith("check: npm test", { status: "cancelled" });
    const evidencePartial = deriveRunFinalization({
        goal: withEvidence,
        evidence: {
            ledger: ledgerFor(withEvidence, [], null),
            verificationEvidence: [evidenceOf(withEvidence, { freshness: "unknown" })],
        },
    });
    assert.equal(evidencePartial.deliveryStatus, "partial");
});

test("blocked settlement and user interruption keep canonical termination reasons and unknown outcomes", () => {
    const goal = goalWith("等待后取消", { status: "cancelled" });
    const settled = deriveRunFinalization({
        goal,
        termination: { reason: "blocked_run_settled", code: "BLOCKED_RUN_SETTLED", summary: "execution_owner_exited" },
    });
    assert.equal(settled.terminationReason, "blocked_run_settled");
    assert.equal(settled.stopCode, "BLOCKED_RUN_SETTLED");
    assert.equal(settled.failure, undefined);

    const interrupted: Goal = {
        ...goal,
        state: {
            ...goal.state,
            run: {
                ...goal.state.run,
                interruption: { requestId: "interrupt-1", status: "finished", outcomeUnknown: true },
            },
        },
    };
    const cancelled = deriveRunFinalization({
        goal: interrupted,
        termination: { reason: "user_interrupt", code: "USER_INTERRUPT", summary: "Run interrupted by the user." },
    });
    assert.equal(cancelled.terminationReason, "user_interrupt");
    assert.equal(cancelled.recovery.unknownActionOutcome, true);
    assert.equal(cancelled.failure?.code, "TOOL_INTERRUPTED_OUTCOME_UNKNOWN");
});

test("deliverables stay attributed, bounded, deduplicated and content safe", () => {
    const goal = goalWith("写入文件", { status: "completed" });
    const entries: WorkspaceDeltaEntry[] = [
        { path: "src/keep.ts", kind: "created", source: "metadata", content: { kind: "digest", before: null, after: DIGEST_A } },
        { path: "dist/generated.js", kind: "created", source: "metadata", content: { kind: "digest", before: null, after: DIGEST_A } },
        { path: "tmp/cache.txt", kind: "created", source: "metadata", content: { kind: "digest", before: null, after: DIGEST_A } },
        { path: "src/uncertain.ts", kind: "uncertain", source: "metadata" },
    ];
    const events: TrajectoryEvent[] = [
        writeEvent(goal, 1, {
            delta: delta(entries),
            fileChanges: [{ path: "docs/readme.md", before: null, after: DIGEST_B }],
        }),
        writeEvent(goal, 2, { delta: delta([{ path: "src/batch.ts", kind: "created", source: "metadata" }], { attribution: "batch" }) }),
        writeEvent(goal, 3, { delta: delta([{ path: "src/partial.ts", kind: "created", source: "metadata" }], { coverage: "partial" }) }),
        writeEvent(goal, 4, { delta: delta([{ path: "src/aggregate.ts", kind: "created", source: "metadata" }], { attribution: "aggregate" }) }),
    ];
    const finalization = deriveRunFinalization({ goal, events });
    assert.deepEqual(finalization.deliverables.map((item) => item.path), ["docs/readme.md", "src/keep.ts"]);
    assert.equal(finalization.deliverables.find((item) => item.path === "src/keep.ts")?.sequence, 1);
    assert.equal(finalization.deliverables.find((item) => item.path === "docs/readme.md")?.digest, DIGEST_B);

    const many: WorkspaceDeltaEntry[] = Array.from({ length: 24 }, (_, index) => ({
        path: `src/file-${String(index).padStart(2, "0")}.ts`,
        kind: "created" as const,
        source: "metadata" as const,
        content: { kind: "digest" as const, before: null, after: DIGEST_A },
    }));
    const bounded = deriveRunFinalization({
        goal,
        events: [writeEvent(goal, 10, { delta: delta(many) })],
    });
    assert.equal(bounded.deliverables.length <= 16, true);
    assert.equal(bounded.deliverables.length > 0, true);
    const serialized = JSON.stringify(bounded);
    assert.equal(serialized.includes("generated.js"), false);
    assert.equal(serialized.includes("tmp/"), false);
    assert.equal(serialized.includes("模型声称完成"), false);
});

test("derivation is deterministic and degrades gracefully when evidence or workspace is unavailable", () => {
    const goal = goalWith("check: npm test", { status: "completed" });
    const input = {
        goal,
        events: [writeEvent(goal, 2, { fileChanges: [{ path: "src/app.ts", before: null, after: DIGEST_A }] })],
        evidence: {
            ledger: ledgerFor(goal, [], null),
            verificationEvidence: [evidenceOf(goal, { freshness: "unknown" })],
        },
    };
    const first = deriveRunFinalization(input);
    const second = deriveRunFinalization(input);
    assert.deepEqual(first, second);
    assert.equal(first.deliveryStatus, "unverified");
    assert.equal(first.deliverables[0]?.path, "src/app.ts");

    const waiting = goalWith("等待", { status: "running" });
    assert.throws(() => deriveRunFinalization({ goal: waiting }), /terminal Run/u);
});

test("没有目标条件时单个成功的检查不能证明整个交付", () => {
    const goal = goalWith("Describe the result.", { status: "completed" });
    const finalization = deriveRunFinalization({
        goal, evidence: { ledger: ledgerFor(goal), verificationEvidence: [evidenceOf(goal)] },
    });
    assert.equal(finalization.deliveryStatus, "partially_verified");
});
