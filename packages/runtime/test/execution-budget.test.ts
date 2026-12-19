import assert from "node:assert/strict";
import { test } from "node:test";

import { deriveExecutionBudgetSnapshot } from "../src/execution-budget";

test("derives independent step, request and time budget snapshots from usage", () => {
    const snapshot = deriveExecutionBudgetSnapshot(
        { maxSteps: 96, maxModelRequests: 24, timeoutMs: 900_000 },
        { steps: 42, modelRequests: 18, elapsedMs: 780_000, recentRequestDurationsMs: [20_000, 90_000, 40_000, 50_000] },
    );
    assert.deepEqual(snapshot, {
        remainingSteps: 54,
        remainingModelRequests: 6,
        remainingTimeMs: 120_000,
        stepsUsedRatio: 42 / 96,
        requestsUsedRatio: 18 / 24,
        timeUsedRatio: 780_000 / 900_000,
        recentAverageRequestMs: 60_000,
        estimatedRemainingRequests: 2,
        prioritizeVerification: true,
    });
});

test("omits unconfigured dimensions and predicts from whichever bound exists", () => {
    assert.deepEqual(
        deriveExecutionBudgetSnapshot({}, { steps: 3, modelRequests: 2, elapsedMs: 500, recentRequestDurationsMs: [] }),
        { prioritizeVerification: false },
    );
    assert.deepEqual(
        deriveExecutionBudgetSnapshot(
            { maxSteps: 0, maxModelRequests: 5 },
            { steps: 1, modelRequests: 1, elapsedMs: 50, recentRequestDurationsMs: [100, 300] },
        ),
        {
            remainingModelRequests: 4,
            requestsUsedRatio: 1 / 5,
            recentAverageRequestMs: 200,
            estimatedRemainingRequests: 4,
            prioritizeVerification: false,
        },
    );
    assert.deepEqual(
        deriveExecutionBudgetSnapshot(
            { timeoutMs: 1_000 },
            { steps: 0, modelRequests: 0, elapsedMs: 1_500, recentRequestDurationsMs: [100] },
        ),
        {
            remainingTimeMs: 0,
            timeUsedRatio: 1,
            recentAverageRequestMs: 100,
            estimatedRemainingRequests: 0,
            prioritizeVerification: true,
        },
    );
});

test("prioritizes verification when any bounded dimension is nearly exhausted", () => {
    const base = { steps: 0, modelRequests: 0, elapsedMs: 0, recentRequestDurationsMs: [] as number[] };
    assert.equal(
        deriveExecutionBudgetSnapshot({ maxSteps: 3, maxModelRequests: 24, timeoutMs: 900_000 }, { ...base, steps: 1 }).prioritizeVerification,
        true,
    );
    assert.equal(
        deriveExecutionBudgetSnapshot({ maxSteps: 96, maxModelRequests: 3, timeoutMs: 900_000 }, { ...base, modelRequests: 1 }).prioritizeVerification,
        true,
    );
    assert.equal(
        deriveExecutionBudgetSnapshot({ maxSteps: 96, maxModelRequests: 24, timeoutMs: 30_000 },
            { ...base, elapsedMs: 29_000, recentRequestDurationsMs: [1_000] }).prioritizeVerification,
        true,
    );
    assert.equal(
        deriveExecutionBudgetSnapshot({ maxSteps: 96, maxModelRequests: 24, timeoutMs: 900_000 }, base).prioritizeVerification,
        false,
    );
});

test("recent average ignores non-positive and non-finite samples and never returns zero", () => {
    const snapshot = deriveExecutionBudgetSnapshot(
        { timeoutMs: 1_000 },
        {
            steps: 0, modelRequests: 0, elapsedMs: 0,
            recentRequestDurationsMs: [Number.NaN, -4, Number.POSITIVE_INFINITY, 0.1],
        },
    );
    assert.equal(snapshot.recentAverageRequestMs, 1);
    assert.equal(snapshot.estimatedRemainingRequests, 1_000);
});
