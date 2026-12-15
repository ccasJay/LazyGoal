import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../../../bin/lazygoal.cjs", import.meta.url));
const model = "offline-test";
const instruction = "Check this repository. 中文\nQuoted $() ' content, task-text-canary.\n";
type Reply = [name: string, args: Record<string, unknown>] | "answer" | "stall" | 401 | 400;
const begin: Reply = ["system_start_run_stage", { target: "Inspect workspace", acceptanceCriteria: ["Report result"] }];
const discover: Reply = ["system_find_tools", { query: "bash" }];

async function fixture(replies: Reply[], options: {
    budget?: string; timeoutMs?: number; signalMarker?: boolean; differentModel?: boolean; missingUsage?: boolean;
} = {}) {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-headless-test-"));
    const home = join(root, "config");
    const work = join(root, "work");
    const output = join(root, "out");
    const marker = join(work, "marker");
    const requests: string[] = [];
    let streamClosed = false;
    let timer: NodeJS.Timeout | undefined;
    const server = createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk);
        requests.push(Buffer.concat(chunks).toString());
        const n = requests.length;
        const reply = replies[n - 1];
        if (!reply || typeof reply === "number") {
            res.writeHead(reply || 500, { "Content-Type": "application/json" }).end("{}");
            return;
        }
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        const emit = (value: unknown) => res.write("data: " + JSON.stringify(value) + "\n\n");
        if (reply === "stall") {
            res.on("close", () => { streamClosed = true; });
            emit({ id: "msg-" + n, model, choices: [{ index: 0, delta: { role: "assistant" } }] });
            return;
        }
        const delta = reply === "answer" ? { content: "Finished fixture" } : {
            tool_calls: [{ type: "function", index: 0, id: "probe-" + n,
                function: { name: reply[0], arguments: JSON.stringify(reply[1]) } }],
        };
        emit({ id: "msg-" + n, model, choices: [
            { index: 0, delta: { role: "assistant", ...delta }, finish_reason: reply === "answer" ? "stop" : "tool_calls" },
        ] });
        if (!options.missingUsage) emit({
            id: "msg-" + n, model, choices: [],
            usage: { prompt_tokens: 300, completion_tokens: 15, prompt_tokens_details: { cached_tokens: 150 } },
        });
        res.end("data: [DONE]\n\n");
    });
    try {
        await Promise.all([home, work].map(path => mkdir(path)));
        await new Promise<void>((ok, err) => { server.once("error", err); server.listen(0, "127.0.0.1", ok); });
        const addr = server.address();
        assert.ok(addr && typeof addr !== "string");
        await writeFile(join(home, "settings.json"), JSON.stringify({
            providers: { "openai-compatible": { local: {
                baseUrl: "http://127.0.0.1:" + addr.port + "/v1", apiKey: "loopback-placeholder",
                models: [{ id: model, contextWindow: 128000, maxOutputTokens: 4096,
                    tools: true, nativeStructuredOutput: false }],
            } } },
            selection: { family: "openai-compatible", name: "local", model },
        }));
        const child = spawn(process.execPath, [cli, "run", "--headless", "--workspace", work,
            "--model", options.differentModel ? "not-selected" : model, "--max-steps", options.budget ?? "12",
            "--timeout-ms", String(options.timeoutMs ?? 20_000), "--output-dir", output], {
            env: { PATH: process.env.PATH, HOME: home, LAZYGOAL_HOME: home, SCRATCH_SECRET: "env-canary" },
            stdio: ["pipe", "pipe", "pipe"],
        });
        let stdout = "";
        let stderr = "";
        child.stdout.setEncoding("utf8").on("data", data => { stdout += data; });
        child.stderr.setEncoding("utf8").on("data", data => { stderr += data; });
        child.stdin.on("error", () => { /* 输入校验在模型前关闭可能使 stdin 提前关闭。 */ });
        child.stdin.end(instruction);
        const maxWait = setTimeout(() => child.kill("SIGTERM"), 30_000);
        if (options.signalMarker) {
            const check = async () => {
                if (await readFile(marker).catch(() => undefined)) child.kill("SIGTERM");
                else if (child.exitCode === null && child.signalCode === null) timer = setTimeout(() => void check(), 25);
            };
            timer = setTimeout(() => void check(), 25);
        }
        const code = await new Promise<number | null>((ok, err) => {
            child.once("close", ok);
            child.once("error", err);
        }).finally(() => clearTimeout(maxWait));
        if (options.signalMarker) await new Promise(ok => setTimeout(ok, 1100));
        assert.ok(stdout.trim(), stderr);
        const result = JSON.parse(stdout);
        const trace = await readFile(join(output, "trajectory.jsonl"), "utf8").catch(() => "");
        const resultFile = await readFile(join(output, "result.json"), "utf8").catch(() => undefined);
        if (resultFile) assert.deepEqual(JSON.parse(resultFile), result);
        assert.doesNotMatch(trace + stdout + stderr, /task-text-canary|env-canary|loopback-placeholder/);
        const files = await readdir(work);
        const dirs = await readdir(root);
        assert.ok(!dirs.some(dir => dir.startsWith(".lazygoal-trial-")));
        return { code, result, trace, requests, files, dirs, streamClosed,
            marker: await readFile(marker, "utf8").catch(() => undefined) };
    } finally {
        clearTimeout(timer);
        server.closeAllConnections();
        await new Promise<void>(ok => server.close(() => ok()));
        await rm(root, { force: true, recursive: true });
    }
}

test("headless disallows unlimited steps or an unselected model before creating output", async () => {
    for (const options of [{ budget: "0" }, { differentModel: true }]) {
        const run = await fixture([], options);
        assert.equal(run.code, 2);
        assert.equal(run.requests.length, 0);
        assert.ok(!run.dirs.includes("out"));
    }
});

test("headless reads stdin, runs Bash in the original workspace and redacts the trajectory",
    { skip: process.platform !== "linux" }, async () => {
        const run = await fixture([begin, discover, ["bash", {
            command: 'test -z "$SCRATCH_SECRET"; printf shell-ok > marker',
        }], "answer"]);
        assert.equal(run.code, 0, JSON.stringify({ result:run.result, requests:run.requests.length, trace:run.trace.slice(0,3000) }));
        assert.equal(run.result.runStatus, "completed");
        assert.equal(run.marker, "shell-ok");
        assert.deepEqual(run.files, ["marker"]);
        assert.equal(run.requests.length, 4);
        assert.ok(run.requests.every(line => JSON.parse(line).model === model));
        assert.ok(run.requests.some(line => JSON.parse(line).messages.some(
            (m: { content?: string }) => typeof m.content === "string" && m.content.includes("task-text-canary"))));
        assert.match(run.trace, /"toolId":"bash"/);
        assert.equal(run.result.usage.inputTokens, 1200);
        assert.equal(run.result.usage.cachedInputTokens, 600);
    });

test("headless separates human intervention, exhausted budgets and provider errors", async () => {
    const waiting = await fixture([["system_wait_for_input", { reason: "Check this fixture" }]], { missingUsage: true });
    assert.equal(waiting.code, 3, JSON.stringify(waiting.result));
    assert.equal(waiting.result.runStatus, "waiting");
    assert.equal(waiting.result.usage.coverage, "unavailable");
    const limited = await fixture([begin], { budget: "1" });
    assert.equal(limited.code, 4, JSON.stringify(limited.result));
    for (const [status, exit] of [[401, 5], [400, 6]] as const) {
        const rejected = await fixture([status]);
        assert.equal(rejected.code, exit, JSON.stringify(rejected.result));
        assert.equal(rejected.requests.length, 1);
    }
});

test("headless deadline cancels the model stream and records the Run cancellation", async () => {
    const run = await fixture(["stall"], { timeoutMs: 5000 });
    assert.equal(run.code, 124, JSON.stringify(run.result));
    assert.equal(run.result.runStatus, "cancelled");
    assert.equal(run.streamClosed, true);
});

test("SIGTERM reaches the actual CLI and kills its Bash child before a delayed write",
    { skip: process.platform !== "linux" }, async () => {
        const run = await fixture([begin, discover, ["bash", {
            command: "printf started >marker; sleep 1; printf late >late",
        }]], { signalMarker: true });
        assert.equal(run.code, 130, JSON.stringify(run.result));
        assert.equal(run.result.runStatus, "cancelled");
        assert.deepEqual(run.files, ["marker"]);
    });
