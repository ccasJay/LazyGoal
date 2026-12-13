import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { readPromptEvaluationResult } from "../index.js";
import { TASKSET_ID, fixtureGuidance, frozenTaskset, readFixtureTaskset, runDecideFixture } from "./fixture-evaluator.js";

test("候选实际进入模型请求，固定判据区分正反例且留出任务不进入优化跑次", async t => {
    const dir = await mkdtemp(join(tmpdir(), "lazygoal-decide-fixture-"));
    t.after(async () => rm(dir, { recursive: true, force: true }));
    const manifestPath = join(dir, "manifest.json");
    const requestPath = join(dir, "request.json");
    const rows = await readFixtureTaskset(fileURLToPath(frozenTaskset));
    assert.equal(new Set(rows.map(row => row.taskId)).size, 6);
    for (const partition of ["train", "validation", "holdout"] as const) {
        assert.equal(rows.filter(row => row.partition === partition).length, 2);
    }
    const train = rows.filter(row => row.partition === "train");
    await writeFile(manifestPath, JSON.stringify({ benchmark: TASKSET_ID, tasks: train }));

    const writeRequest = async (systemPrompt: string) => writeFile(requestPath, JSON.stringify({
        protocol: "prompt-evaluation@1",
        benchmark: { id: TASKSET_ID, manifestPath },
        // 使用同一个测试身份，防止替身按候选名称给分。
        candidate: { id: "same-id", baseProfileId: TASKSET_ID, systemPrompt, instructions: ["Judge the next action."] },
        model: { configId: "offline", modelId: "scripted" },
        outputDirectory: dir,
    }));
    await writeRequest("Report an outcome.");
    const baseline = await runDecideFixture(requestPath);
    await writeRequest(fixtureGuidance);
    const candidate = await runDecideFixture(requestPath);
    assert.notEqual(candidate.result.promptSha256, baseline.result.promptSha256);
    assert.deepEqual((await readPromptEvaluationResult(baseline.resultPath)).tasks.map(task => task.metricScore), [0, 0]);
    const passed = (await readPromptEvaluationResult(candidate.resultPath)).tasks;
    assert.deepEqual(passed.map(task => [task.taskId, task.metricScore, task.artifactLocator]),
        train.map(task => [task.taskId, 1, null]));

    await writeRequest("OFFLINE_FIXTURE_UNAVAILABLE");
    const infra = await runDecideFixture(requestPath);
    assert.equal(infra.result.status, "infrastructure_error");
    assert.ok(infra.result.tasks.every(task => task.domainResult === null && task.metricScore === undefined));
    await writeRequest(fixtureGuidance);
    const cancelled = await runDecideFixture(requestPath, { signal: AbortSignal.abort() });
    assert.equal(cancelled.result.status, "cancelled");
    assert.ok(cancelled.result.tasks.every(task => task.domainResult === null && task.metricScore === undefined));
    await writeFile(manifestPath, JSON.stringify({ benchmark: TASKSET_ID, tasks: [...train, ...rows.filter(row => row.partition === "holdout")] }));
    await assert.rejects(runDecideFixture(requestPath), /one declared partition/);
});
