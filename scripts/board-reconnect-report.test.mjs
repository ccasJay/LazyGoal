import assert from "node:assert/strict";
import { test } from "node:test";
import { timingSummary, validateSample } from "../benchmarks/board-sse-reconnect/src/report.mjs";

const build = { headSha: "dev-fixture", builtAt: "date-fixture", workingTreeDirty: false };
function attempt(value) {
    return {
        status: "passed", build, headSha: build.headSha, workingTreeDirty: false,
        sample: {
            schemaVersion: 1, scenario: "board-sse-reconnect", fixtureVersion: 1,
            mode: "macos-native-wdio", model: "offline-scripted",
            invariants: { sameRun: true, middleEmittedDuringGap: true, namingRequests: 1, modelStreams: 1, persistedAnswers: 1, observedToolEvents: 0 },
            board: { openedBeforeCut: 1, openedAfterRecovery: 2, gatedRetries: 1, middleVisibleWhenLinked: false },
            time: { unit: "ms", cutToAllow: value, allowToLinked: value * 2, cutToLinked: value * 3 },
        },
    };
}
test("样本只在真实断开、原 Run 和单一持久答复证据齐全时纳入", () => {
    const { sample } = attempt(2);
    validateSample(sample);
    assert.throws(() => validateSample({ ...sample, mode: "chromium" }));
    assert.throws(() => validateSample({ ...sample, invariants: { ...sample.invariants, persistedAnswers: 2 } }));
    assert.throws(() => validateSample({ ...sample, board: { ...sample.board, gatedRetries: 0 } }));
});
test("中位数只汇总至少三个同一干净构建的完整样本", () => {
    const samples = [attempt(9), attempt(1), attempt(3)];
    assert.deepEqual(timingSummary(samples, 3).values, { cutToAllow: 3, allowToLinked: 6, cutToLinked: 9 });
    assert.equal(timingSummary(samples.slice(0, 1), 1).reason, "fewer-than-three-samples");
    assert.equal(timingSummary(samples.slice(0, 2), 3).reason, "incomplete-samples");
    assert.equal(timingSummary([{ ...samples[0], workingTreeDirty: true }, ...samples.slice(1)], 3).reason, "unverified-identical-clean-build");
    assert.equal(timingSummary([{ ...samples[0], build: { ...build, builtAt: "other" } }, ...samples.slice(1)], 3).reason,
        "unverified-identical-clean-build");
    assert.equal(timingSummary([{ ...samples[0], status: "failed" }, ...samples.slice(1)], 3).reason, "incomplete-samples");
});
