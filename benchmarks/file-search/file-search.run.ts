import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { CHATGPT_PLAN_CONNECTION, writeFileAtomic } from "../../packages/config/src/index";
import { ModelRequestFailure } from "../../packages/execution-control/src/index";
import { goalSnapshotCodec } from "../../packages/storage/src/index";
import { cases, corpus, revision, taskIntent, type SearchCase } from "./file-search.cases";
import { budget, execute, openPlan } from "./file-search.runtime";
import { publishBatch } from "../benchmark.report";

const usage = `Usage: npm run benchmark:file-search -- <command>
  list
  draft --snapshot <snapshot.json>
  replay [--case <id>]
  run --model <ChatGPT-plan-model-id> [--case <id>]`;

const directory = fileURLToPath(new URL("./.artifacts/", import.meta.url));

async function draft(path: string) {
    let intent: string;
    try {
        const goal = goalSnapshotCodec.decode(JSON.parse(await readFile(path, "utf8")));
        intent = goal.definition.intent;
    } catch {
        throw new Error("Could not read a valid current Goal snapshot. No draft was written.");
    }
    const file = join(directory, "drafts", `${randomUUID()}.json`);
    const seed: SearchCase = { id: "", source: "", intent, targets: [], replay: [] };
    await writeFileAtomic(file, JSON.stringify(seed, null, 2) + "\n", true);
    console.log(`Private draft: ${file}\nReview and redact the intent before authoring the case.`);
}

type Result = Awaited<ReturnType<typeof execute>>;

function summary(results: Result[], total: number, live: boolean) {
    const passed = results.filter(result => result.status === "passed");
    const errors = results.filter(result => result.status === "error").length;
    const pending = total - results.length;
    function average(value: (result: Result) => number | null) {
        let sum = 0;
        for (const result of passed) {
            const sample = value(result);
            if (sample === null) return null;
            sum += sample;
        }
        return sum / passed.length;
    }
    return {
        passed: passed.length, failed: results.length - passed.length - errors, errors, pending, total,
        passRate: live && pending === 0 && errors === 0 ? passed.length / total : null,
        meanPerPass: live && passed.length ? {
            toolCalls: average(item => item.search.toolCalls),
            callsToFirstHit: average(item => item.search.callsToFirstHit),
            callsToAllHits: average(item => item.search.callsToAllHits),
            firstHitMs: average(item => item.search.firstHitMs),
            allHitsMs: average(item => item.search.allHitsMs),
            repeatedCalls: average(item => item.search.repeatedCalls),
            returnedBytes: average(item => item.search.returnedBytes),
            readChars: average(item => item.search.readChars),
            elapsedMs: average(item => item.evidence.elapsedMs),
        } : null,
    };
}

async function batch(selected: SearchCase[], model?: string) {
    const files = corpus();
    const batchId = randomUUID();
    const path = join(directory, batchId, "report.json");
    const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
    const results: Result[] = [];
    const report = {
        mode: model ? "run" : "replay", startedAt: new Date().toISOString(),
        head: git("rev-parse", "HEAD"), dirty: Boolean(git("status", "--porcelain")),
        node: process.version, platform: process.platform, arch: process.arch,
        revision, fileCount: files.size,
        suiteDigest: createHash("sha256")
            .update(JSON.stringify(selected.map(task => ({ ...task, intent: taskIntent(task) }))))
            .digest("hex"),
        connection: model ? CHATGPT_PLAN_CONNECTION : undefined, model,
        budget, selected: selected.map(task => task.id), results,
    };
    const save = async (active: string | null, error?: { stage: string; code: string; id?: string }) => {
        const state = { ...report, active, error, summary: summary(results, selected.length, Boolean(model)) };
        await writeFileAtomic(path, JSON.stringify(state, null, 2) + "\n");
    };
    const plan = model ? await openPlan(model) : undefined;
    try {
        console.log(`Run evidence: ${path}`);
        if (plan) {
            try {
                await plan.checkAuthorization();
            } catch (error) {
                const code = error instanceof ModelRequestFailure ? error.message : "chatgpt_connection_failed";
                await save(null, { stage: "authorization", code });
                throw new Error(`ChatGPT plan authorization failed (${code}). No cases started.`);
            }
        } else {
            console.log("Scripted replay uses known answers. No model score.");
        }
        for (const task of selected) {
            await save(task.id);
            let result: Result;
            try {
                result = await execute(task, files, plan);
            } catch {
                await save(null, { stage: "execution", id: task.id, code: "case_unavailable" });
                throw new Error(`${task.id}: could not run this case. Check the pinned corpus and runtime.`);
            }
            results.push(result);
            await save(null);
            if (result.status === "error") throw new Error(`${task.id}: ${result.evidence.reason}. Stopped the batch.`);
            console.log(`${task.id}: ${result.status}, tools=${result.search.toolCalls}, ${result.evidence.elapsedMs} ms`);
            if (result.status !== "passed") process.exitCode = 1;
        }
        console.log(JSON.stringify(summary(results, selected.length, Boolean(model))));
    } finally {
        await plan?.close();
        const html = await publishBatch({
            suite: "file-search", batchId, startedAt: report.startedAt, mode: report.mode,
            model: model ?? null, head: report.head, dirty: report.dirty, requested: selected.length,
            revision, suiteDigest: report.suiteDigest, budget,
        }, results.map(({ id, status, search, score, evidence }) => ({
            caseId: id, status, elapsedMs: evidence.elapsedMs, peakRssBytes: evidence.peakRssBytes,
            reason: evidence.reason ?? (score?.valid === false ? "invalid_format" : null),
            metrics: {
                steps: evidence.steps, toolCalls: search.toolCalls, repeatedCalls: search.repeatedCalls,
                callsToFirstHit: search.callsToFirstHit, callsToAllHits: search.callsToAllHits,
                firstHitMs: search.firstHitMs, allHitsMs: search.allHitsMs,
                readChars: search.readChars, returnedBytes: search.returnedBytes,
                inputTokens: evidence.usage?.inputTokens ?? null, outputTokens: evidence.usage?.outputTokens ?? null,
                precision: score?.precision ?? null, recall: score?.recall ?? null,
            },
        })));
        if (html) console.log(`Report: ${html}`);
    }
}

async function main() {
    const { positionals, values } = parseArgs({
        allowPositionals: true,
        options: { case: { type: "string" }, snapshot: { type: "string" }, model: { type: "string" } },
    });
    const [command] = positionals;
    if (!positionals.length && !Object.keys(values).length) return console.log(usage);
    if (positionals.length !== 1) throw new Error(usage);
    if (command === "draft" && values.snapshot && Object.keys(values).length === 1) {
        return draft(values.snapshot);
    }
    const ids = new Set<string>();
    for (const task of cases) {
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(task.id) || ids.has(task.id)) throw new Error("Invalid or duplicate case ID.");
        ids.add(task.id);
    }
    if (command === "list" && !Object.keys(values).length) {
        for (const task of cases) console.log(task.id, task.intent);
        return;
    }
    if (values.snapshot !== undefined) throw new Error(usage);
    const selected = cases.filter(task => values.case === undefined || task.id === values.case);
    if (!selected.length) throw new Error("Unknown case. Use list to see available cases.");
    if (command === "replay" && values.model === undefined) return batch(selected);
    if (command === "run" && values.model?.trim()) return batch(selected, values.model);
    throw new Error(usage);
}

main().catch(error => {
    process.exitCode = 2;
    console.error(error instanceof Error ? error.message : "Benchmark failed.");
});
