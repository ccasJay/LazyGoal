import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { timingSummary, validateSample } from "../benchmarks/board-sse-reconnect/board-sse.report.mjs";
import { runBoardReconnectBenchmark } from "../benchmarks/board-sse-reconnect/board-sse.run.mjs";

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

const fakeHost = { platform: "darwin", architecture: "arm64", osRelease: "fixture", nodeVersion: "fixture" };
const json = async path => JSON.parse(await readFile(path, "utf8"));

async function useArtifactRoot(t) {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-board-benchmark-test-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    return directory;
}

test("正在运行的样本和停止后的原始证据已落盘，未运行的样本不算失败", async t => {
    const artifactRoot = await useArtifactRoot(t);
    const launched = [];
    const result = await runBoardReconnectBenchmark(3, {
        host: fakeHost, artifactRoot, writeOutput() {},
        async launch({ artifactsDirectory, reuseBundle, expectedBundle }) {
            const n = launched.push(artifactsDirectory);
            const checkpoint = await json(join(dirname(artifactsDirectory), "report.json"));
            assert.equal(checkpoint.status, "running");
            const running = checkpoint.attempts.at(-1);
            assert.equal(running.status, "running");
            assert.equal(running.number, n);
            assert.equal(running.artifacts, artifactsDirectory);
            assert.equal(running.harnessReport, join(artifactsDirectory, "report.json"));
            assert.equal(reuseBundle, n > 1);
            assert.deepEqual(expectedBundle, n === 1 ? undefined : build);
            await mkdir(artifactsDirectory);
            const reportPath = join(artifactsDirectory, "report.json");
            const harness = { reportPath, artifacts: artifactsDirectory, bundle: build, headSha: build.headSha,
                workingTreeDirty: false, specs: [], exitCode: n === 1 ? 0 : 1 };
            await writeFile(reportPath, JSON.stringify(harness));
            if (n === 1) {
                const sample = attempt(4).sample;
                await writeFile(running.samplePath, JSON.stringify(sample));
                await writeFile(running.evidencePath, JSON.stringify({
                    schemaVersion: 1, scenario: sample.scenario, fixtureVersion: sample.fixtureVersion,
                    mode: sample.mode, status: "verified", phase: "complete",
                    observation: { opened: 2, visibleRuns: 1, visibleAnswers: 1, witness: { sameRun: true } },
                }));
            } else {
                await writeFile(running.evidencePath, JSON.stringify({ status: "failed", phase: "disconnect" }));
            }
            return harness;
        },
    });
    assert.equal(result.exitCode, 1);
    const saved = await json(result.reportPath);
    assert.deepEqual(saved.counts, { started: 2, passed: 1, failed: 1, running: 0, notRun: 1 });
    assert.equal(saved.summary.reason, "incomplete-samples");
    assert.equal(saved.attempts[0].sample.time.cutToLinked, 12);
    assert.equal((await json(saved.attempts[0].samplePath)).time.cutToLinked, 12);
    assert.equal(saved.attempts[1].reason, "scenario-failed");
    assert.equal((await json(saved.attempts[1].evidencePath)).phase, "disconnect");
    assert.equal(launched.length, 2);
});

test("harness 在返回前抛错时仍保留已写出的 WDIO 诊断路径", async t => {
    const artifactRoot = await useArtifactRoot(t);
    const result = await runBoardReconnectBenchmark(2, {
        host: fakeHost, artifactRoot, writeOutput() {},
        async launch({ artifactsDirectory }) {
            await mkdir(artifactsDirectory);
            await writeFile(join(artifactsDirectory, "report.json"), JSON.stringify({ exitCode: 1 }));
            throw new Error("fixture: failed during harness cleanup");
        },
    });
    assert.equal(result.exitCode, 1);
    const saved = await json(result.reportPath);
    assert.deepEqual(saved.counts, { started: 1, passed: 0, failed: 1, running: 0, notRun: 1 });
    assert.equal(saved.attempts[0].reason, "harness-error");
    assert.equal((await json(saved.attempts[0].harnessReport)).exitCode, 1);
});

test("WDIO 返回成功但实际样本或场景证据缺失、矛盾时拒绝判绿", async t => {
    const artifactRoot = await useArtifactRoot(t);
    const sample = attempt(4).sample;
    const contradictoryEvidence = {
        schemaVersion: 1, scenario: sample.scenario, fixtureVersion: sample.fixtureVersion,
        mode: sample.mode, status: "verified", phase: "complete",
        observation: { opened: 1, visibleRuns: 1, visibleAnswers: 1, witness: { sameRun: true } },
    };
    for (const [contents, evidence, reason] of [
        [undefined, undefined, "sample-missing"], ["not-json", undefined, "sample-invalid"],
        [JSON.stringify(sample), undefined, "evidence-missing"],
        [JSON.stringify(sample), contradictoryEvidence, "evidence-invalid"],
    ]) {
        const result = await runBoardReconnectBenchmark(1, {
            host: fakeHost, artifactRoot, writeOutput() {},
            async launch({ artifactsDirectory }) {
                await mkdir(artifactsDirectory);
                if (contents !== undefined) await writeFile(join(artifactsDirectory, "board-sse-reconnect.json"), contents);
                if (evidence) await writeFile(join(artifactsDirectory, "board-sse-reconnect-evidence.json"), JSON.stringify(evidence));
                return { artifacts: artifactsDirectory, bundle: build, exitCode: 0 };
            },
        });
        assert.equal(result.exitCode, 1);
        assert.equal((await json(result.reportPath)).attempts[0].reason, reason);
    }
});

test("不支持的原生宿主不会启动 WDIO 或创建样本目录", async () => {
    const output = [];
    const result = await runBoardReconnectBenchmark(3, {
        host: { ...fakeHost, platform: "linux" }, writeOutput: value => output.push(JSON.parse(value)),
        launch: () => assert.fail("unsupported host must not start the harness"),
    });
    assert.equal(result.exitCode, 2);
    assert.equal(result.reportPath, undefined);
    assert.equal(output[0].status, "unsupported");
    assert.deepEqual(output[0].counts, { started: 0, passed: 0, failed: 0, running: 0, notRun: 3 });
});
