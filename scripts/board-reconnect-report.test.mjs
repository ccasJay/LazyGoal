import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { timingSummary, validateEvidence, validateSample } from "../benchmarks/board-sse-reconnect/board-sse.report.mjs";
import { runBoardReconnectBenchmark } from "../benchmarks/board-sse-reconnect/board-sse.run.mjs";

const build = { headSha: "dev-fixture", builtAt: "date-fixture", workingTreeDirty: false };
function attempt(value, {
    middleVisibility = "after-next-frame", middleSurface = "progress",
    postLinkFrames = ["progress", "generating"],
} = {}) {
    const meta = { schemaVersion: 1, scenario: "board-sse-reconnect", fixtureVersion: 1, mode: "macos-native-wdio" };
    const cutAt = 100;
    const releasedAt = cutAt + value;
    const linkedAt = releasedAt + 2 * value;
    const linkedToMiddle = value * { "at-link": 0, "before-next-frame": 1, "after-next-frame": 4, "after-final-release": 9 }[middleVisibility];
    const frames = postLinkFrames.map((surface, index) => {
        const start = linkedAt + (index === 0 ? 2 : 5) * value;
        return { releasedAt: start, visibleAt: surface === null ? null : start + 2 * value, surface };
    });
    return {
        status: "passed", build, headSha: build.headSha, workingTreeDirty: false,
        sample: {
            ...meta, model: "offline-scripted",
            invariants: { sameRun: true, middleEmittedDuringGap: true, postLinkEmittedWhileRunning: true,
                namingRequests: 1, modelStreams: 1, persistedAnswers: 1, observedToolEvents: 0 },
            board: { openedBeforeCut: 1, openedAfterRecovery: 2, gatedRetries: 1, middleVisibility, middleSurface,
                middleVisibleWhenLinked: middleVisibility === "at-link", postLinkFrames,
                streamingAfterLink: postLinkFrames.every(surface => surface !== null) },
            time: { unit: "ms", cutToAllow: value, allowToLinked: value * 2, cutToLinked: value * 3, linkedToMiddle },
        },
        evidence: {
            ...meta, status: "verified", phase: "complete",
            observation: {
                opened: 2, visibleRuns: 1, visibleAnswers: 1, witness: { sameRun: true },
                cutAt, releasedAt, linkedAt, middleVisibleAt: linkedAt + linkedToMiddle,
                middleVisibility, middleSurface, postLinkFrames: frames,
                postLinkEmittedWhileRunning: true, finalReleaseAt: linkedAt + 8 * value,
            },
        },
    };
}

test("样本只在真实断开、原 Run 和单一持久答复证据齐全时纳入", () => {
    const { sample } = attempt(2);
    validateSample(sample);
    assert.throws(() => validateSample({ ...sample, mode: "chromium" }));
    assert.throws(() => validateSample({ ...sample, invariants: { ...sample.invariants, persistedAnswers: 2 } }));
    assert.throws(() => validateSample({ ...sample, invariants: { ...sample.invariants, postLinkEmittedWhileRunning: false } }));
    assert.throws(() => validateSample({ ...sample, board: { ...sample.board, gatedRetries: 0 } }));
    assert.throws(() => validateSample({ ...sample, board: { ...sample.board, middleVisibility: "unknown" } }));
    assert.throws(() => validateSample({ ...sample, board: { ...sample.board, middleVisibleWhenLinked: true } }));
    assert.throws(() => validateSample({ ...sample, time: { ...sample.time, linkedToMiddle: -1 } }));
});

test("补显阶段和两次独立更新必须与逐帧证据一致", () => {
    for (const [middleVisibility, middleSurface, postLinkFrames] of [
        ["at-link", "generating", ["generating", "generating"]],
        ["before-next-frame", "progress", [null, "generating"]],
        ["after-next-frame", "progress", ["progress", "generating"]],
        ["after-final-release", "answer", [null, null]],
    ]) {
        const { sample, evidence } = attempt(2, { middleVisibility, middleSurface, postLinkFrames });
        validateSample(sample);
        validateEvidence(sample, evidence);
        assert.throws(() => validateSample({ ...sample, board: {
            ...sample.board, streamingAfterLink: !sample.board.streamingAfterLink,
        } }));
    }

    const { sample, evidence } = attempt(2);
    const [first, second] = evidence.observation.postLinkFrames;
    first.visibleAt = second.releasedAt + 1;
    assert.throws(() => validateEvidence(sample, evidence));
    first.visibleAt = second.releasedAt;
    validateEvidence(sample, evidence);
    second.surface = "progress";
    assert.throws(() => validateEvidence(sample, evidence));

    const combined = attempt(2, { postLinkFrames: [null, "generating"] });
    assert.equal(combined.sample.board.streamingAfterLink, false);
    const [missing] = combined.evidence.observation.postLinkFrames;
    missing.visibleAt = missing.releasedAt + 1;
    assert.throws(() => validateEvidence(combined.sample, combined.evidence));
});

test("中位数只汇总至少三个同一干净构建的完整样本，并保留功能观察计数", () => {
    const samples = [attempt(9), attempt(1), attempt(3)];
    const summary = timingSummary(samples, 3);
    assert.deepEqual(summary.values, { cutToAllow: 3, allowToLinked: 6, cutToLinked: 9, linkedToMiddle: 12 });
    assert.deepEqual(summary.observations, {
        sampleCount: 3,
        streamingAfterLinkPassed: 3,
        middleVisibilityCounts: { "at-link": 0, "before-next-frame": 0, "after-next-frame": 3, "after-final-release": 0 },
    });

    const oneSample = timingSummary(samples.slice(0, 1), 1);
    assert.equal(oneSample.reason, "fewer-than-three-samples");
    assert.equal(oneSample.observations.sampleCount, 1);
    assert.equal(oneSample.observations.streamingAfterLinkPassed, 1);
    assert.equal(oneSample.observations.middleVisibilityCounts["after-next-frame"], 1);
    const incomplete = timingSummary(samples.slice(0, 2), 3);
    assert.equal(incomplete.reason, "incomplete-samples");
    assert.equal(incomplete.observations.sampleCount, 2);
    const dirty = timingSummary([{ ...samples[0], workingTreeDirty: true }, ...samples.slice(1)], 3);
    assert.equal(dirty.reason, "unverified-identical-clean-build");
    assert.equal(dirty.observations.sampleCount, 3);
    assert.equal(dirty.observations.streamingAfterLinkPassed, 3);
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
                const { sample, evidence } = attempt(4);
                await writeFile(running.samplePath, JSON.stringify(sample));
                await writeFile(running.evidencePath, JSON.stringify(evidence));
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
    assert.equal(saved.attempts[0].sample.time.linkedToMiddle, 16);
    assert.equal((await json(saved.attempts[0].samplePath)).time.cutToLinked, 12);
    assert.equal(saved.attempts[1].reason, "scenario-failed");
    assert.equal(saved.summary.observations.sampleCount, 1);
    assert.equal(saved.summary.observations.streamingAfterLinkPassed, 1);
    assert.equal((await json(saved.attempts[1].evidencePath)).phase, "disconnect");
    assert.equal(launched.length, 2);
    const folder = join(artifactRoot, ".lg-report");
    assert.deepEqual((await readdir(folder)).sort(), ["environment.json", "report.html", "results.jsonl"]);
    const rows = (await readFile(join(folder, "results.jsonl"), "utf8")).trimEnd().split("\n").map(line => JSON.parse(line));
    assert.deepEqual(rows.map(row => row.status), ["passed", "failed"]);
    assert.equal(rows[0].metrics.cutToLinkedMs, 12);
    assert.equal(rows[1].metrics.cutToLinkedMs, null);
    assert.ok(rows.every(row => row.elapsedMs >= 0 && row.peakRssBytes > 0));
    const machines = await json(join(folder, "environment.json"));
    assert.equal(machines[rows[0].environmentId].nodeVersion, process.version);
    const html = await readFile(join(folder, "report.html"), "utf8");
    assert.ok(html.includes(rows[0].batchId));
    assert.ok(!html.includes(artifactRoot));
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
    const { sample, evidence: validEvidence } = attempt(4);
    const contradictoryEvidence = {
        ...validEvidence,
        observation: { ...validEvidence.observation, opened: 1 },
    };
    const timingContradiction = attempt(4).evidence;
    timingContradiction.observation.middleVisibleAt += 1;
    for (const [contents, evidence, reason] of [
        [undefined, undefined, "sample-missing"], ["not-json", undefined, "sample-invalid"],
        [JSON.stringify(sample), undefined, "evidence-missing"],
        [JSON.stringify(sample), contradictoryEvidence, "evidence-invalid"],
        [JSON.stringify(sample), timingContradiction, "evidence-invalid"],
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
