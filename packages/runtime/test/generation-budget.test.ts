import assert from "node:assert/strict";
import { test } from "node:test";

import {
    GENERATION_FINALIZATION_RESERVE_RATIO,
    GENERATION_RECOVERY_RESERVE_RATIO,
    GENERATION_VERIFICATION_RESERVE_RATIO,
    generationBudgetStopReason,
    planGenerationBudget,
    type GenerationBudgetInput,
    type GenerationProgressFacts,
} from "../src/generation-budget";

const baseUsage = {
    steps: 0,
    modelRequests: 0,
    elapsedMs: 0,
    recentRequestDurationsMs: [] as readonly number[],
};

const cleanProgress: GenerationProgressFacts = {
    verification: "unknown",
    unresolvedCriteria: 0,
    unresolvedChecks: 0,
};

test("unconfigured time and request dimensions stay unknown", () => {
    const frozen: GenerationBudgetInput = Object.freeze({
        policy: Object.freeze({ maxSteps: 96 }),
        usage: Object.freeze({ ...baseUsage, steps: 4, modelRequests: 2, elapsedMs: 900 }),
    });
    const allocation = planGenerationBudget(frozen);
    assert.deepEqual(allocation, {
        recoveryCapacity: {},
        admission: { kind: "admit" },
        prioritizeVerification: false,
    });
    assert.equal(allocation.availableGenerationTimeMs, undefined);
    assert.equal(allocation.finalizationReserveMs, undefined);
    assert.equal(allocation.verificationReserveMs, undefined);
    assert.equal(allocation.outputCapacity, undefined);
    assert.equal("requests" in allocation.recoveryCapacity, false);
    assert.equal("timeMs" in allocation.recoveryCapacity, false);
});

test("finalization guidance never consumes the last live request", () => {
    const timeoutMs = 10_000;
    assert.equal(GENERATION_FINALIZATION_RESERVE_RATIO, 0.1);
    const atReserve = planGenerationBudget({
        policy: { timeoutMs },
        usage: { ...baseUsage, elapsedMs: 9_500 },
        progress: cleanProgress,
    });
    assert.equal(atReserve.finalizationReserveMs, 1_000);
    assert.equal(atReserve.verificationReserveMs, 0);
    assert.equal(atReserve.availableGenerationTimeMs, 500);
    assert.deepEqual(atReserve.admission, { kind: "admit" });
    assert.equal(atReserve.prioritizeVerification, true);
    const expired = planGenerationBudget({ policy: { timeoutMs }, usage: { ...baseUsage, elapsedMs: timeoutMs } });
    assert.deepEqual(expired.admission, { kind: "deny", reason: "time_exhausted" });
    assert.equal(generationBudgetStopReason("time_exhausted"), "time_limit_exceeded");

    const aboveReserve = planGenerationBudget({
        policy: { timeoutMs },
        usage: { ...baseUsage, elapsedMs: 8_000 },
        progress: cleanProgress,
    });
    assert.equal(aboveReserve.availableGenerationTimeMs, 2_000);
    assert.deepEqual(aboveReserve.admission, { kind: "admit" });

    const unknownProgress = planGenerationBudget({
        policy: { timeoutMs },
        usage: { ...baseUsage, elapsedMs: 8_000 },
    });
    assert.equal(unknownProgress.verificationReserveMs, undefined);
    assert.equal(unknownProgress.availableGenerationTimeMs, 2_000);
});

test("slow requests inform guidance without denying admission", () => {
    const timeoutMs = 10_000;
    const tooSlow = planGenerationBudget({
        policy: { timeoutMs },
        usage: { ...baseUsage, elapsedMs: 7_000, recentRequestDurationsMs: [2_500] },
        progress: cleanProgress,
    });
    assert.equal(tooSlow.availableGenerationTimeMs, 3_000);
    assert.deepEqual(tooSlow.admission, { kind: "admit" });

    const affordable = planGenerationBudget({
        policy: { timeoutMs },
        usage: { ...baseUsage, elapsedMs: 6_000, recentRequestDurationsMs: [2_500] },
        progress: cleanProgress,
    });
    // 可用时间 3,000ms 足以容纳一个 2,500ms 的代表请求。
    assert.equal(affordable.availableGenerationTimeMs, 4_000);
    assert.deepEqual(affordable.admission, { kind: "admit" });

    const exact = planGenerationBudget({
        policy: { timeoutMs },
        usage: { ...baseUsage, elapsedMs: 6_500, recentRequestDurationsMs: [2_500] },
        progress: cleanProgress,
    });
    assert.equal(exact.availableGenerationTimeMs, 3_500);
    assert.deepEqual(exact.admission, { kind: "admit" });
});

test("adds verification reserve only when committed gaps remain unverified", () => {
    const timeoutMs = 10_000;
    assert.equal(GENERATION_VERIFICATION_RESERVE_RATIO, 0.1);
    for (const progress of [
        { ...cleanProgress, verification: "failed" as const },
        { ...cleanProgress, verification: "stale" as const },
        { ...cleanProgress, unresolvedCriteria: 1 },
        { ...cleanProgress, unresolvedChecks: 2 },
        { ...cleanProgress, unresolvedDeliverables: 1 },
    ]) {
        const pending = planGenerationBudget({
            policy: { timeoutMs },
            usage: { ...baseUsage, elapsedMs: 6_000 },
            progress,
        });
        assert.equal(pending.finalizationReserveMs, 1_000);
        assert.equal(pending.verificationReserveMs, 1_000);
        assert.equal(pending.availableGenerationTimeMs, 4_000);
    }
    const resolved = planGenerationBudget({
        policy: { timeoutMs },
        usage: { ...baseUsage, elapsedMs: 6_000 },
        progress: { ...cleanProgress, verification: "passed", unresolvedDeliverables: 0 },
    });
    assert.equal(resolved.verificationReserveMs, 0);
    assert.equal(resolved.availableGenerationTimeMs, 4_000);
});

test("recovery advice leaves the last request available", () => {
    assert.equal(GENERATION_RECOVERY_RESERVE_RATIO, 0.1);
    const timeoutMs = 10_000;
    const usage = { ...baseUsage, elapsedMs: 6_000, modelRequests: 2 };
    const normal = planGenerationBudget({
        policy: { timeoutMs, maxModelRequests: 3 },
        usage,
        progress: cleanProgress,
        failures: { consecutiveFailures: 1, recentTruncations: 1 },
    });
    assert.deepEqual(normal.recoveryCapacity, { required: true, requests: 1, timeMs: 1_000 });
    assert.equal(normal.availableGenerationTimeMs, 4_000);
    assert.deepEqual(normal.admission, { kind: "admit" });

    const atRequestBoundary = planGenerationBudget({
        policy: { timeoutMs, maxModelRequests: 6 },
        usage,
        progress: cleanProgress,
        failures: { consecutiveFailures: 1 },
    });
    assert.deepEqual(atRequestBoundary.admission, { kind: "admit" });

    const recovery = planGenerationBudget({
        policy: { timeoutMs, maxModelRequests: 3 },
        usage,
        progress: cleanProgress,
        failures: { consecutiveFailures: 1 },
        recovery: true,
    });
    assert.equal(recovery.availableGenerationTimeMs, 4_000);
    assert.deepEqual(recovery.admission, { kind: "admit" });

    const minimumTwo = planGenerationBudget({
        policy: { timeoutMs, maxModelRequests: 4 },
        usage,
        progress: cleanProgress,
        failures: { consecutiveFailures: 1 },
        minimumRequests: 2,
    });
    assert.deepEqual(minimumTwo.admission, { kind: "admit" });

    const minimumTwoRecovery = planGenerationBudget({
        policy: { timeoutMs, maxModelRequests: 4 },
        usage,
        progress: cleanProgress,
        failures: { consecutiveFailures: 1 },
        recovery: true,
        minimumRequests: 2,
    });
    assert.deepEqual(minimumTwoRecovery.admission, { kind: "admit" });

    const exhausted = planGenerationBudget({
        policy: { timeoutMs, maxModelRequests: 2 },
        usage,
        progress: cleanProgress,
        failures: { consecutiveFailures: 1 },
    });
    assert.deepEqual(exhausted.admission, { kind: "deny", reason: "model_requests_exhausted" });
    assert.equal(generationBudgetStopReason("model_requests_exhausted"), "max_model_requests_exceeded");
});

test("recovery capacity distinguishes unknown, empty and present failure history", () => {
    const policy = { timeoutMs: 2_000, maxModelRequests: 4 };
    const usage = { ...baseUsage, elapsedMs: 500 };
    const unknown = planGenerationBudget({ policy, usage, progress: cleanProgress });
    assert.deepEqual(unknown.recoveryCapacity, {});
    assert.deepEqual(unknown.admission, { kind: "admit" });

    const clean = planGenerationBudget({
        policy, usage, progress: cleanProgress, failures: { consecutiveFailures: 0 },
    });
    assert.deepEqual(clean.recoveryCapacity, { required: false, requests: 0, timeMs: 0 });
    assert.deepEqual(clean.admission, { kind: "admit" });

    const failed = planGenerationBudget({
        policy: { maxModelRequests: 4 }, usage, progress: cleanProgress,
        failures: { consecutiveFailures: 1 },
    });
    assert.deepEqual(failed.recoveryCapacity, { required: true, requests: 1 });
    assert.equal(failed.availableGenerationTimeMs, undefined);
});

test("exposes advisory output capacity from provider facts without touching requests", () => {
    const capabilities = { contextWindowTokens: 200_000, maxOutputTokens: 8_192, supportsStreaming: true };
    const allocation = planGenerationBudget({
        policy: {},
        usage: baseUsage,
        progress: cleanProgress,
        capabilities,
    });
    assert.deepEqual(allocation.outputCapacity, {
        contextWindowTokens: 200_000,
        maxOutputTokens: 8_192,
        outputShare: 8_192 / 200_000,
        supportsStreaming: true,
    });
    assert.deepEqual(allocation.admission, { kind: "admit" });

    const partial = planGenerationBudget({
        policy: {},
        usage: baseUsage,
        capabilities: { maxOutputTokens: 4_096 },
    });
    assert.deepEqual(partial.outputCapacity, { maxOutputTokens: 4_096 });
    const empty = planGenerationBudget({
        policy: {},
        usage: baseUsage,
        capabilities: {},
    });
    assert.equal(empty.outputCapacity, undefined);
});
