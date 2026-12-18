import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { headlessAgentEvidence } from "../src/headless-agent";
import { resolveAgentDefinition } from "../src/runtime";

const cli = fileURLToPath(new URL("../../../bin/lazygoal.cjs", import.meta.url));
const model = "offline-test";
const instruction = "Check this repository. 中文\nQuoted $() ' content, task-text-canary.\n";
type Reply = [name: string, args: Record<string, unknown>] | "answer" | "stall" | "invalid_stream" | "length" | "batch" | 401 | 400;
const begin: Reply = ["system_start_run_stage", { target: "Inspect workspace", acceptanceCriteria: ["Report result"] }];
const discover: Reply = ["system_find_tools", { query: "bash" }];

async function fixture(replies: Reply[], options: {
    maxRequests?: string; budget?: string; timeoutMs?: number; signalMarker?: boolean; differentModel?: boolean; missingUsage?: boolean;
    answerText?: string;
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
        if (reply === "batch") {
            emit({ id: "msg-" + n, model, choices: [{ index: 0, delta: {
                tool_calls: [0, 1].map(index => ({ type: "function", index, id: "call-" + index,
                    function: { name: "list_directory", arguments: JSON.stringify({ path: "." }) } })),
            }, finish_reason: "tool_calls" }] });
            res.end("data: [DONE]\n\n");
            return;
        }
        if (reply === "length") {
            emit({ id: "msg-" + n, model, choices: [{ index: 0, delta: {
                tool_calls: [{ type: "function", index: 0, id: "partial", function: {
                    name: "bash", arguments: '{"command":"touch marker"',
                } }],
            }, finish_reason: "length" }] });
            res.end("data: [DONE]\n\n");
            return;
        }
        if (reply === "stall") {
            res.on("close", () => { streamClosed = true; });
            emit({ id: "msg-" + n, model, choices: [{ index: 0, delta: { role: "assistant" } }] });
            return;
        }
        if (reply === "invalid_stream") {
            res.end("data: not-a-json-frame-canary\n\ndata: [DONE]\n\n");
            return;
        }
        const delta = reply === "answer" ? { content: options.answerText ?? "Finished fixture" } : {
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
            ...(options.maxRequests ? ["--max-requests", options.maxRequests] : []),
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
        const diagnostics: Record<string, string | undefined> = {};
        for (const name of ["model-calls.jsonl", "context.jsonl", "tool-calls.jsonl"]) {
            diagnostics[name] = await readFile(join(output, name), "utf8").catch(() => undefined);
        }
        const resultFile = await readFile(join(output, "result.json"), "utf8").catch(() => undefined);
        if (resultFile) assert.deepEqual(JSON.parse(resultFile), result);
        assert.doesNotMatch(stdout + stderr + Object.values(diagnostics).join(""),
            /task-text-canary|env-canary|loopback-placeholder|model-text-canary|stage-canary|not-a-json-frame-canary/);
        const files = await readdir(work);
        const dirs = await readdir(root);
        assert.ok(!dirs.some(dir => dir.startsWith(".lazygoal-trial-")));
        return { code, result, trace, requests, files, dirs, streamClosed, diagnostics, stdout, stderr,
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

test("headless reads stdin, runs Bash in the original workspace and records its trajectory",
    { skip: process.platform !== "linux" }, async () => {
        const run = await fixture([begin, discover, ["bash", {
            command: 'test -z "$SCRATCH_SECRET"; printf shell-ok > marker',
        }], "answer"]);
        assert.equal(run.code, 0, JSON.stringify({ result:run.result, requests:run.requests.length, trace:run.trace.slice(0,3000) }));
        assert.equal(run.result.runStatus, "completed");
        assert.equal(run.result.profile, "default");
        assert.deepEqual(run.result.headlessAgent, headlessAgentEvidence(resolveAgentDefinition("headless"), [
            "list_directory", "find_files", "search_code", "read_file", "write_file", "edit_file",
            "apply_patch", "bash", "git_status", "git_diff", "git_log", "git_show",
        ]));
        assert.ok(run.requests.some(line => JSON.parse(line).messages.some(
            (m: { content?: string }) => m.content?.includes("Advance the goal through safe, verified actions."))));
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

function diagnosticLines(content: string | undefined): Record<string, unknown>[] {
    assert.notEqual(content, undefined, "诊断文件应在清理前导出");
    return content === "" ? [] : content!.trimEnd().split("\n").map(line => JSON.parse(line) as Record<string, unknown>);
}

test("headless exports bounded diagnostics before cleanup and matches the summary", async () => {
    const run = await fixture([begin, discover, "answer"]);
    assert.equal(run.code, 0, JSON.stringify(run.result));
    const modelCalls = diagnosticLines(run.diagnostics["model-calls.jsonl"]);
    const context = diagnosticLines(run.diagnostics["context.jsonl"]);
    assert.notEqual(run.diagnostics["tool-calls.jsonl"], undefined);
    assert.equal(run.diagnostics["tool-calls.jsonl"], "", "无工具调用时生成有效空明细");
    assert.equal(modelCalls.length, run.requests.length);
    assert.equal(context.length, modelCalls.length);
    assert.deepEqual(
        new Set(context.map(row => row.callId)),
        new Set(modelCalls.map(row => row.callId)),
    );
    for (const row of modelCalls) {
        assert.equal(row.goalId, run.result.goalId);
        assert.equal(row.runId, run.result.runId);
        assert.equal(row.outcome, "completed");
        assert.equal(row.usageSource, "provider_reported");
        assert.equal(typeof row.callId, "string");
    }
    const sum = (key: string) => modelCalls.reduce((total, row) => total + (row[key] as number), 0);
    assert.equal(sum("inputTokens"), run.result.usage.inputTokens);
    assert.equal(sum("outputTokens"), run.result.usage.outputTokens);
    assert.equal(sum("cachedInputTokens"), run.result.usage.cachedInputTokens);
    assert.equal(run.files.length, 0, "诊断导出不改变工作区");
    assert.ok(!run.dirs.some(dir => dir.startsWith(".lazygoal-trial-")), "临时目录已清理");
    for (const row of context) {
        const parts = row.parts as Record<string, number>;
        assert.equal(Object.values(parts).reduce((total, value) => total + value, 0), row.total);
        assert.equal(row.method, "character-v1");
        assert.equal(row.unit, "character");
    }
});

test("headless keeps result output and records an empty tool-calls file without tools", async () => {
    const run = await fixture(["answer"]);
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.requests.length, 1);
    assert.equal(run.result.runStatus, "completed");
    assert.equal(run.diagnostics["tool-calls.jsonl"], "");
    assert.equal(diagnosticLines(run.diagnostics["model-calls.jsonl"]).length, 1);
    assert.equal(diagnosticLines(run.diagnostics["context.jsonl"]).length, 1);
    assert.deepEqual(run.files, []);
});

test("headless diagnostics stay projected and do not enter requests or outputs", async () => {
    const run = await fixture([
        ["system_start_run_stage", { target: "stage-canary", acceptanceCriteria: ["ok"] }],
        "answer",
    ], { answerText: "model-text-canary finished" });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.match(run.trace, /model-text-canary finished/);
    assert.match(run.trace, /stage-canary/);
    const outputs = [run.stdout, run.stderr, ...Object.values(run.diagnostics).map(value => value ?? "")].join("");
    assert.doesNotMatch(outputs, /task-text-canary|env-canary|loopback-placeholder|model-text-canary|stage-canary|not-a-json-frame-canary/);
    for (const request of run.requests) {
        assert.ok(!request.includes("model-calls.jsonl"));
        assert.ok(!request.includes("context.jsonl"));
        assert.ok(!request.includes("tool-calls.jsonl"));
    }
});

test("headless keeps stable request and stream failures without recording payloads", async () => {
    const rejected = await fixture([401]);
    assert.equal(rejected.result.status, "authentication");
    assert.deepEqual(rejected.result.modelAdapter.failures, [
        { attempt: 1, code: "REQUEST_REJECTED" },
    ]);

    const malformed = await fixture(Array<Reply>(8).fill("invalid_stream"), { budget: "3" });
    assert.ok(malformed.result.modelAdapter.failures.length > 0);
    assert.equal(malformed.result.modelAdapter.failures[0].code, "CHAT_STREAM_UNSUPPORTED_CONTENT");
    assert.ok(malformed.result.modelAdapter.failures.every(({ attempt, code }: { attempt: number; code: string }) =>
        Number.isSafeInteger(attempt)
        && (code === "CHAT_STREAM_UNSUPPORTED_CONTENT" || code === "REQUEST_SERVICE_UNAVAILABLE")));
});

test("headless discards truncated actions and bounds correction attempts", async () => {
    const recovered = await fixture([begin, discover, "length", "answer"]);
    assert.equal(recovered.code, 0, JSON.stringify(recovered.result));
    assert.match(recovered.requests[3]!, /CHAT_STREAM_LENGTH/);
    assert.deepEqual(recovered.files, []);
    assert.equal(recovered.result.toolCalls, 0);
    const exhausted = await fixture(["length", "length", "length"]);
    assert.equal(exhausted.result.status, "failed");
    assert.equal(exhausted.requests.length, 3);
    assert.equal(exhausted.result.toolCalls, 0);
});

test("headless exports independent diagnostics after batched tools", async () => {
    const run = await fixture([begin, ["system_find_tools", { query: "list_directory" }], "batch", "answer"]);
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.result.toolCalls, 2);
    assert.equal(diagnosticLines(run.diagnostics["tool-calls.jsonl"]).length, 2);
    assert.equal(diagnosticLines(run.diagnostics["model-calls.jsonl"]).length, 4);
    assert.equal(diagnosticLines(run.diagnostics["context.jsonl"]).length, 4);
});

test("headless denies an outside action and continues with an authorized alternative", async () => {
    const run = await fixture([begin, discover, ["bash", {
        command: "touch marker",
        sandboxAccess: { network: { targets: ["example.org"], purpose: "Check external data" } },
    }], ["system_find_tools", { query: "list_directory" }], ["list_directory", { path: "." }], "answer"]);
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.match(run.requests[0]!, /This run is unattended/);
    assert.match(run.requests[0]!, /fix them and retest/);
    assert.match(run.requests[3]!, /TOOL_NOT_AUTHORIZED/);
    assert.equal(run.result.runStatus, "completed");
    assert.deepEqual(run.files, []);
    assert.equal(run.result.toolCalls, 1);
    assert.match(run.trace, /"toolId":"list_directory"/);
});


test("headless stops before exceeding the request budget and retains committed events", async () => {
    const run = await fixture([begin, ["system_find_tools", { query: "list_directory" }],
        ["list_directory", { path: "." }], "answer"], { maxRequests: "3" });
    assert.equal(run.code, 7, JSON.stringify(run.result));
    assert.equal(run.result.status, "request_limit");
    assert.equal(run.requests.length, 3);
    const events = run.trace.trim().split("\n").map((line: string) => JSON.parse(line));
    assert.equal(events.find(event => event.eventType === "tool_started").payload.input.path, ".");
    assert.equal(events.find(event => event.eventType === "tool_finished").payload.observation.kind, "success");
    assert.equal(run.result.modelAdapter.attempts, 3);
    assert.equal((await fixture(["answer"], { maxRequests: "1" })).code, 0);
});
