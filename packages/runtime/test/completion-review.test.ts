import { test } from "node:test";
import assert from "node:assert/strict";
import { createGoal } from "../src/domain";
import { buildCommittedEvidenceIndex } from "../src/evidence-gate";
import { completionReview } from "../src/completion-review";
import { currentProtocols, testUserMessage } from "./current-fixtures";
import { allocateImmutableEvent } from "../src/trajectory";

const goal = createGoal({
    ...currentProtocols, id: "g", runId: "r", maxSteps: 10, promptBundleVersion: 1,
    intent: "Run node --test", profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: ["bash"] },
});
const index = buildCommittedEvidenceIndex({ goalId: "g", runId: "r", committedThroughSequence: 0, events: [] });
const progress = { consecutiveReadOnlyTurns: 0, verification: "unknown" } as const;
const budget = { prioritizeVerification: false };

test("复核只针对未解决的检查，不消耗最后的答复机会", () => {
    const checks = { ...progress, requestedChecks: [{ status: "partial", reason: "partial_scope", scopes: ["src"], remaining: ["src/b"] }] } as const;
    assert.equal(completionReview(goal, "u", checks, index, budget)?.code, "COMPLETION_REVIEW");
    for (const limited of [{ remainingSteps: 1 }, { remainingModelRequests: 1 }, { estimatedRemainingRequests: 1 }, { remainingTimeMs: 0 }]) {
        assert.equal(completionReview(goal, "u", checks, index, { ...budget, ...limited }), undefined);
    }
    for (const status of ["passed", "unavailable"] as const) {
        const clear = { ...progress, requestedChecks: [{ ...checks.requestedChecks[0], status, reason: null }] };
        assert.equal(completionReview(goal, "u", clear, index, budget), undefined);
    }
    for (const status of ["stale", "failed"] as const) {
        const criteria = [{ source: "stage", label: "pytest", status }] as const;
        assert.ok(completionReview(goal, "u", { ...progress, criteria }, index, budget));
    }
});

test("恢复时从已提交反馈去重，新的失败证据可以再次复核", () => {
    const failure = { source: "user", label: "pytest", status: "failed", sequence: 1 } as const;
    const first = { ...progress, criteria: [failure] };
    const feedback = completionReview(goal, "u", first, index, budget);
    assert.ok(feedback);
    const event = allocateImmutableEvent({
        goalId: "g", runId: "r", phase: "executing", executionUnitId: "u",
        eventType: "model_repair_feedback_recorded",
        payload: { type: "model_repair_feedback_recorded", stage: "decide", attempt: 1, feedback },
    }, 2);
    const restored = buildCommittedEvidenceIndex({ goalId: "g", runId: "r", committedThroughSequence: 2, events: [event] });
    assert.equal(completionReview(goal, "next", first, restored, budget), undefined);
    const next = { ...progress, criteria: [{ ...failure, sequence: 3 }] };
    assert.ok(completionReview(goal, "next", next, restored, budget));
    const pendingModelRepair = {
        goalId: "g", runId: "r", stage: "decide", stepOrdinal: 1, executionUnitId: "u",
        inputBoundary: "sha256:abc", attemptsStarted: 2, latestAttemptEventId: "attempt",
    } as const;
    const correcting = { ...goal, state: { ...goal.state, run: { ...goal.state.run, pendingModelRepair } } };
    assert.equal(completionReview(correcting, "u", next, restored, budget), undefined);
});

test("首次核验复核未执行的用户命令，区分提议、缺证和已经通过", () => {
    const candidate = { ...goal, state: { ...goal.state, run: { ...goal.state.run,
        pendingModelRepair: {
            goalId: "g", runId: "r", stage: "decide", stepOrdinal: 1, executionUnitId: "u",
            inputBoundary: "sha256:abc", attemptsStarted: 1, latestAttemptEventId: "attempt",
        } as const,
    } } };
    const missing = { source: "user", label: "pytest", status: "unverified" } as const;
    const remaining = { ...budget, remainingSteps: 2, remainingModelRequests: 2, estimatedRemainingRequests: 2 };
    assert.ok(completionReview(candidate, "u", { ...progress, criteria: [missing] }, index, remaining));
    for (const item of [{ ...missing, source: "stage" }, { ...missing, sequence: 9 }, { ...missing, status: "passed" }] as const) {
        assert.equal(completionReview(candidate, "u", { ...progress, criteria: [item] }, index, remaining), undefined);
    }
});

test("未声明范围的写入仍进入完成复核，纯分析与明确禁止验证不触发补测", () => {
    const changed = { ...progress, lastChangeSequence: 3 };
    assert.match(completionReview(goal, "u", changed, index, budget)!.issues[0]!.message, /unknown_coverage/);
    assert.equal(completionReview(goal, "u", progress, index, budget), undefined);
    const restricted = createGoal({
        ...currentProtocols, id: "g", runId: "r", maxSteps: 10, promptBundleVersion: 1,
        intent: "Update code without running tests.", profile: goal.definition.profile,
    });
    assert.equal(completionReview(restricted, "u", changed, index, budget), undefined);
});

test("新的用户请求可恢复验证，无关消息与助手陈述不改变测试限制", () => {
    const changed = { ...progress, lastChangeSequence: 3 };
    const withMessages = (...messages: string[]) => ({
        ...goal, state: { ...goal.state, messages: messages.map(text => testUserMessage(text)) },
    });
    assert.equal(completionReview(withMessages("Skip tests.", "Keep the API."), "u", changed, index, budget), undefined);
    assert.ok(completionReview(withMessages("Skip tests.", "Run node --test."), "u", changed, index, budget));
    assert.equal(completionReview(withMessages("Run node --test. Skip tests."), "u", changed, index, budget), undefined);
    assert.ok(completionReview(withMessages("Skip tests. Run node --test."), "u", changed, index, budget));
});

test("检查范围从账本去重，保留未关联请求和失败检查", () => {
    for (const [scopes, label] of [[[], "Run tests"], [["."], "node --test"], [["src"], "node --test src"]] as const) {
        const requestedChecks = [{ scopes, status: "unknown", reason: "not_run", remaining: scopes }] as const;
        const item = { source: "user", id: "u", kind: "command", label, status: "passed",
            assessment: "mandatory", revision: 1, evidenceCount: 1 } as const;
        const covered = { ...progress, requestedChecks, lastChangeSequence: 1, acceptance: [item] };
        assert.equal(completionReview(goal, "u", covered, index, budget), undefined);
        assert.ok(completionReview(goal, "u", { ...covered, acceptance: [{ ...item, label: "other" }] }, index, budget));
    }
    for (const verification of ["stale", "failed"] as const) {
        assert.ok(completionReview(goal, "u", { ...progress, verification }, index, budget));
    }
    assert.equal(completionReview(goal, "u", { ...progress, lastChangeSequence: 1, verification: "passed" }, index, budget), undefined);
});
