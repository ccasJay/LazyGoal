import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { headlessAgentEvidence } from "../src/headless-agent";
import { resolveAgentDefinition } from "../src/runtime";

const cli = fileURLToPath(new URL("../../../bin/lazygoal.cjs", import.meta.url));
const model = "offline-test";
const instruction = "Check this repository. 中文\nQuoted $() ' content, task-text-canary.\n";
type ToolReply = [name: string, args: Record<string, unknown>];
type Reply = ToolReply | {
    calls: readonly ToolReply[];
    tail?: "duplicate" | "extra_arguments" | "length";
    completeArguments?: boolean;
    partialText?: string;
    missingUsage?: boolean;
} | "answer" | "stall" | "invalid_stream" | "length" | "batch" | "context_overflow" | "compacted" | "rate_limited_backoff" | 401 | 400 | 503;
const begin: Reply = ["system_start_run_stage", { target: "Inspect workspace", acceptanceCriteria: ["Report result"] }];
const discover: Reply = ["system_find_tools", { query: "bash" }];

async function fixture(replies: Reply[], options: {
    task?: string; effort?: string; extraArgs?: readonly string[]; maxRequests?: string; budget?: string; timeoutMs?: number; signalMarker?: boolean; differentModel?: boolean; missingUsage?: boolean;
    answerText?: string; readFixtures?: boolean; damageModelInputOnAnswer?: boolean;
    openBudget?: boolean; contextWindow?: number; maxOutputTokens?: number;
} = {}) {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-headless-test-"));
    const home = join(root, "config");
    const work = join(root, "work");
    const output = join(root, "out");
    const marker = join(work, "marker");
    const requests: string[] = [];
    const requestIds: unknown[] = [];
    let streamClosed = false;
    let timer: NodeJS.Timeout | undefined;
    const server = createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk);
        requests.push(Buffer.concat(chunks).toString());
        requestIds.push(req.headers["x-client-request-id"]);
        const n = requests.length;
        const reply = replies[n - 1];
        if (reply === "rate_limited_backoff") {
            res.writeHead(429, { "Content-Type": "application/json", "Retry-After": "60" }).end("{}");
            return;
        }
        if (!reply || typeof reply === "number") {
            res.writeHead(reply || 500, { "Content-Type": "application/json" }).end("{}");
            return;
        }
        if (reply === "context_overflow") {
            res.writeHead(400, { "Content-Type": "application/json" }).end(JSON.stringify({
                error: { code: "context_length_exceeded", message: "Context window exceeded" },
            }));
            return;
        }
        if (reply === "compacted") {
            res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
                id: "summary-" + n, model, choices: [{ index: 0,
                    message: { role: "assistant", content: "Inspected both workspace files." }, finish_reason: "stop",
                }],
            }));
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
        if (reply === "answer" && options.damageModelInputOnAnswer) {
            // 请求已发出，此时破坏本次试验的输入清单以验证导出失败隔离。
            const inputs = (await readdir(root, { recursive: true })).filter(path => basename(path) === "model-inputs.jsonl");
            assert.equal(inputs.length, 1);
            await writeFile(join(root, inputs[0]!), "corrupt-fixture\n");
        }
        const calls = reply === "answer" ? [] : Array.isArray(reply) ? [reply] : reply.calls;
        const extended = typeof reply !== "string" && !Array.isArray(reply) ? reply : undefined;
        const tail = extended?.tail;
        const delta = reply === "answer" ? { content: options.answerText ?? "Finished fixture" } : {
            ...(extended?.partialText === undefined ? {} : { content: extended.partialText }),
            tool_calls: calls.map(([name, args], index) => ({
                type: "function", index, id: "probe-" + n + "-" + index,
                function: { name, arguments: tail === "length" && !extended?.completeArguments ? "{" : JSON.stringify(args) },
            })),
        };
        const id = "msg-" + n;
        const usage = { prompt_tokens: 300, completion_tokens: 15, prompt_tokens_details: { cached_tokens: 150 } };
        emit({ id, model, choices: [{ index: 0, delta: { role: "assistant", reasoning_content: "opaque-" + n, ...delta },
            finish_reason: reply === "answer" ? "stop" : tail === "length" ? "length" : "tool_calls" }] });
        if (tail === "duplicate" || tail === "extra_arguments") {
            emit({ id, model, choices: [{ index: 0, finish_reason: "tool_calls", delta: tail === "duplicate"
                ? { role: "assistant", content: "", tool_calls: [] }
                : { tool_calls: [{ index: 0, function: { arguments: "}" } }] } }], usage });
        } else if (!options.missingUsage && !extended?.missingUsage) {
            emit({ id, model, choices: [], usage });
        }
        res.end("data: [DONE]\n\n");
    });
    try {
        await Promise.all([home, work].map(path => mkdir(path)));
        if (options.readFixtures) {
            await writeFile(join(work, "a.txt"), "read-fixture-a");
            await writeFile(join(work, "b.txt"), "read-fixture-b");
        }
        await new Promise<void>((ok, err) => { server.once("error", err); server.listen(0, "127.0.0.1", ok); });
        const addr = server.address();
        assert.ok(addr && typeof addr !== "string");
        await writeFile(join(home, "settings.json"), JSON.stringify({
            providers: { "openai-compatible": { local: {
                baseUrl: "http://127.0.0.1:" + addr.port + "/v1", apiKey: "loopback-placeholder",
                models: [{ id: model, contextWindow: options.contextWindow ?? 128000,
                    maxOutputTokens: options.openBudget ? undefined : options.maxOutputTokens ?? 4096,
                    tools: true, nativeStructuredOutput: false, reasoningEfforts: ["high", "max"] }],
            } } },
            selection: { family: "openai-compatible", name: "local", model },
        }));
        const child = spawn(process.execPath, [cli, "run", "--headless", "--workspace", work,
            "--model", options.differentModel ? "not-selected" : model,
            ...(options.openBudget ? [] : ["--max-steps", options.budget ?? "12"]),
            ...(options.effort ? ["--reasoning-effort", options.effort] : []),
            ...(options.extraArgs ?? []),
            ...(options.maxRequests ? ["--max-requests", options.maxRequests] : []),
            ...(options.openBudget ? [] : ["--timeout-ms", String(options.timeoutMs ?? 20_000)]),
            "--output-dir", output], {
            env: { PATH: process.env.PATH, HOME: home, LAZYGOAL_HOME: home, SCRATCH_SECRET: "env-canary" },
            stdio: ["pipe", "pipe", "pipe"],
        });
        let stdout = "";
        let stderr = "";
        child.stdout.setEncoding("utf8").on("data", data => { stdout += data; });
        child.stderr.setEncoding("utf8").on("data", data => { stderr += data; });
        child.stdin.on("error", () => { /* 输入校验在模型前关闭可能使 stdin 提前关闭。 */ });
        child.stdin.end(options.task ?? instruction);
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
        return { code, result, trace, requests, requestIds, files, dirs, streamClosed, diagnostics, stdout, stderr,
            marker: await readFile(marker, "utf8").catch(() => undefined) };
    } finally {
        clearTimeout(timer);
        server.closeAllConnections();
        await new Promise<void>(ok => server.close(() => ok()));
        await rm(root, { force: true, recursive: true });
    }
}

test("headless accepts omitted budgets and leaves generation capacity to the provider", async () => {
    const run = await fixture(["answer"], { openBudget: true, effort: "max" });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.result.timeoutMs, undefined);
    assert.equal(run.result.maxSteps, undefined);
    const request = JSON.parse(run.requests[0]!);
    assert.equal(request.max_tokens, undefined);
    assert.equal(request.reasoning_effort, "max");
});

test("headless rejects an explicit zero step limit or an unselected model before creating output", async () => {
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
    assert.equal(waiting.result.deliveryStatus, undefined);
    assert.equal(waiting.result.finalization, undefined);
    const limited = await fixture([begin], { budget: "1" });
    assert.equal(limited.code, 4, JSON.stringify(limited.result));
    for (const [status, exit] of [[401, 5], [400, 6]] as const) {
        const rejected = await fixture([status]);
        assert.equal(rejected.code, exit, JSON.stringify(rejected.result));
        assert.equal(rejected.requests.length, 1);
    }
});

test("headless applies the selected model context window before the first request", async () => {
    const run = await fixture(["answer"], {
        task: "x".repeat(40_000),
        contextWindow: 16_000,
        maxOutputTokens: 4_096,
    });
    assert.equal(run.code, 1, JSON.stringify(run.result));
    assert.equal(run.result.status, "failed");
    assert.equal(run.result.reason, "CONTEXT_ASSEMBLY_FAILED");
    assert.equal(run.result.finalization?.stopCode, "CONTEXT_ASSEMBLY_FAILED");
    assert.equal(run.result.deliveryStatus, "unknown");
    assert.equal(run.requests.length, 0, "超限的固定输入不得发给供应商");
});

test("headless does not wait to retry after spending its last request", async () => {
    const run = await fixture(["rate_limited_backoff"], { maxRequests: "1", timeoutMs: 6000 });
    assert.equal(run.code, 7, JSON.stringify(run.result));
    assert.equal(run.result.status, "request_limit");
    assert.equal(run.result.reason, "request_limit");
    assert.equal(run.result.runStatus, "failed");
    assert.equal(run.result.finalization?.status, "failed");
    assert.equal(run.result.finalization?.terminationReason, "max_model_requests_exceeded");
    assert.equal(run.result.finalization?.stopCode, "MAX_MODEL_REQUESTS_EXCEEDED");
    assert.equal(typeof run.result.deliveryStatus, "string");
    assert.equal(run.requests.length, 1);
    assert.deepEqual(run.result.modelAdapter.failures, [{ attempt: 1, code: "REQUEST_RATE_LIMITED" }]);
    assert.match(run.trace, /"type":"model_request_retry_recorded","stage":"decide","attempt":1,"reason":"rate_limited","status":429/);
});

test("headless keeps deadline cancellation during a retry that was affordable", async () => {
    const run = await fixture(["rate_limited_backoff"], { maxRequests: "2", timeoutMs: 6000 });
    assert.equal(run.code, 124, JSON.stringify(run.result));
    assert.equal(run.result.status, "timeout");
    assert.equal(run.result.reason, "timeout");
    assert.equal(run.result.runStatus, "failed");
    assert.equal(run.requests.length, 1);
    assert.deepEqual(run.result.modelAdapter.failures, [{ attempt: 1, code: "REQUEST_RATE_LIMITED" }]);
});

test("headless retries an affordable transient request and still completes the task", async () => {
    const run = await fixture([503, begin, "answer"], { maxRequests: "3" });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.result.runStatus, "completed");
    assert.equal(run.requests.length, 3);
    assert.deepEqual(run.result.modelAdapter.failures, [{ attempt: 1, code: "REQUEST_SERVICE_UNAVAILABLE" }]);
});

test("headless wall deadline cancels a stalled stream and reports timeout", async () => {
    const run = await fixture(["stall"], { timeoutMs: 5000 });
    assert.equal(run.code, 124, JSON.stringify(run.result));
    assert.equal(run.result.status, "timeout");
    assert.equal(run.result.runStatus, "failed");
    assert.equal(run.result.finalization?.status, "failed");
    assert.equal(run.result.finalization?.terminationReason, "time_limit_exceeded");
    assert.equal(run.result.finalization?.stopCode, "EXECUTION_TIME_LIMIT_EXCEEDED");
    assert.equal(run.result.deliveryStatus, "unknown");
    assert.equal(run.requests.length, 1);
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
    assert.equal(run.result.deliveryStatus, "unverified");
    assert.equal(run.result.finalization?.status, "completed");
    assert.equal(run.result.finalization?.terminationReason, "completed");
    assert.equal(run.result.finalization?.deliveryStatus, "unverified");
    assert.equal(typeof run.result.finalization?.deliverablesCount, "number");
    assert.equal(typeof run.result.finalization?.unmetCount, "number");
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
        assert.ok(!request.includes("remainingModelRequests"));
        assert.ok(!request.includes("model-calls.jsonl"));
        assert.ok(!request.includes("context.jsonl"));
        assert.ok(!request.includes("tool-calls.jsonl"));
    }
});

test("headless executes an OpenAI-compatible tool batch with an empty repeated terminal exactly once", async () => {
    const run = await fixture([begin, ["system_find_tools", { query: "read_file" }], {
        calls: [["read_file", { path: "a.txt" }], ["read_file", { path: "b.txt" }]], tail: "duplicate",
    }, "answer"], { readFixtures: true });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.result.toolCalls, 2);
    assert.equal(run.requests.length, 4);
    assert.equal(run.result.usage.reportedCalls, 4);
    assert.equal(run.result.usage.outputTokens, 60);
    const tools = diagnosticLines(run.diagnostics["tool-calls.jsonl"]);
    assert.deepEqual(tools.map(row => [row.toolId, row.outcome]), [["read_file", "success"], ["read_file", "success"]]);
    const models = diagnosticLines(run.diagnostics["model-calls.jsonl"]);
    assert.equal(models.length, 4);
    assert.ok(models.every(row => typeof row.stepIndex === "number"));
    assert.equal(diagnosticLines(run.diagnostics["context.jsonl"]).length, 4);
    assert.doesNotMatch(JSON.stringify(run.diagnostics), /read-fixture-[ab]|"a\.txt"|"b\.txt"/);
});

const findRead: ToolReply = ["system_find_tools", { query: "read_file" }];
const findBash: ToolReply = ["system_find_tools", { query: "bash" }];
const readA: ToolReply = ["read_file", { path: "a.txt" }];
const truncatedRead: Reply = { calls: [readA], tail: "length" };
const expectedFailureUsage = { inputTokens: 300, outputTokens: 15, cachedInputTokens: 150 };

test("headless rejects trailing tool arguments without retrying or executing the action", async () => {
    const run = await fixture([begin, findRead, { calls: [readA], tail: "extra_arguments" }], { readFixtures: true });
    assert.equal(run.code, 1, JSON.stringify(run.result));
    assert.equal(run.result.reason, "INVALID_AGENT_DECISION");
    assert.deepEqual(run.result.modelAdapter.failures, [{ attempt: 3, code: "CHAT_STREAM_DUPLICATE_FINISH_REASON" }]);
    assert.equal(run.result.toolCalls, 0);
    assert.equal(run.requests.length, 3);
});

test("headless retries a truncated decision once, keeps committed actions and discards partial output",
    { skip: process.platform !== "linux" }, async () => {
        const first: ToolReply = ["bash", { command: "printf first >> marker; printf first-result" }];
        const rejected: ToolReply = ["bash", { command: "printf must-not-run >> marker" }];
        const next: ToolReply = ["bash", { command: "printf second >> marker" }];
        const run = await fixture([begin, findBash, first, {
            calls: [rejected], tail: "length", completeArguments: true, partialText: "truncated-plan-canary",
        }, next, "answer"], { maxRequests: "6" });
        assert.equal(run.code, 0, JSON.stringify(run.result));
        assert.equal(run.marker, "firstsecond");
        assert.equal(run.requests.length, 6);
        assert.equal(run.result.toolCalls, 2);
        assert.equal(run.result.decisionEvidence.repairFeedback, 1);
        assert.equal(run.result.modelAdapter.completed, 5);
        assert.deepEqual(run.result.modelAdapter.failures, [
            { attempt: 4, code: "CHAT_STREAM_LENGTH", usage: expectedFailureUsage },
        ]);
        assert.equal(run.result.usage.reportedCalls, 6);
        assert.equal(run.result.usage.outputTokens, 90);
        assert.equal(run.result.usage.missingCalls, 0);
        assert.match(run.requests[4]!, /MODEL_OUTPUT_TRUNCATED/);
        const budgets = run.requests.map(request => {
            const { remainingTimeMs, remainingModelRequests } = workingContext(request).execution;
            assert.ok(Number.isInteger(remainingTimeMs) && remainingTimeMs > 0 && remainingTimeMs <= 20_000);
            return { remainingTimeMs, remainingModelRequests };
        });
        assert.ok(budgets[4]!.remainingTimeMs <= budgets[3]!.remainingTimeMs);
        assert.deepEqual(budgets.map(budget => budget.remainingModelRequests), [6, 5, 4, 3, 2, 1]);
        assert.match(run.requests[4]!, /first-result/);
        assert.doesNotMatch(run.requests.slice(4).join(""), /truncated-plan-canary|must-not-run/);
        assert.deepEqual(diagnosticLines(run.diagnostics["model-calls.jsonl"]).map(row => row.stepIndex),
            [1, 2, 3, 4, 4, 5]);
        assert.doesNotMatch(run.stdout + run.stderr + run.trace + Object.values(run.diagnostics).join(""),
            /truncated-plan-canary|must-not-run/);
    });

test("headless starts with core tools and accepts an independent batch without discovery", async () => {
    const run = await fixture([{ calls: [readA, ["read_file", { path: "b.txt" }]] }, "answer"], { readFixtures: true });
    const first = JSON.parse(run.requests[0]!);
    const ids = first.tools.map((tool: { function: { name: string } }) => tool.function.name);
    for (const name of ["read_file", "search_code", "list_directory", "bash", "edit_file", "apply_patch",
        "write_file", "system_find_tools", "system_fail_goal"]) assert.ok(ids.includes(name), name);
    for (const name of ["ask_user", "system_request_think", "git_log"]) assert.ok(!ids.includes(name), name);
    assert.equal(first.tool_choice, "auto");
    assert.match(workingContext(run.requests[0]!).responseShapeGuide, /independent/);
    assert.equal(run.code, 0);
    assert.equal(run.result.toolCalls, 2);
    assert.equal(run.requests.length, 2);
    const next = JSON.parse(run.requests[1]!).messages;
    assert.deepEqual(next.filter((m: { role: string }) => m.role === "tool")
        .map((m: { tool_call_id: string }) => m.tool_call_id), ["probe-1-0", "probe-1-1"]);
});

test("rejected batches never replay their text or reasoning as accepted history", async () => {
    const rejected: Reply = { calls: [discover, discover], partialText: "rejected-candidate" };
    const run = await fixture([discover, rejected, rejected, "answer"]);
    assert.equal(run.code, 0, JSON.stringify(run.result));
    for (const raw of run.requests.slice(2)) {
        const messages = JSON.parse(raw).messages;
        const assistants = messages.filter((message: { role: string }) => message.role === "assistant");
        assert.equal(assistants.length, 1);
        assert.equal(assistants[0].reasoning_content, "opaque-1");
        assert.equal(assistants[0].tool_calls[0].id, "probe-1-0");
        assert.doesNotMatch(raw, /rejected-candidate|opaque-[23]/);
    }
});

test("recovery narrows committed exchanges, preserves the user and restores normal tool batching", async () => {
    const cut: Reply = { calls: [], tail: "length" };
    const run = await fixture([readA, readA, readA, cut, cut, readA, "answer"], { effort: "max", readFixtures: true });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    const requests = run.requests.map(line => JSON.parse(line));
    for (const [index, pairs] of [[4, 3], [5, 2]] as const) {
        const request = requests[index];
        assert.equal(request.parallel_tool_calls, false);
        assert.equal(request.reasoning_effort, "max");
        assert.match(run.requests[index]!, /task-text-canary/);
        const roles = request.messages.map((message: { role: string }) => message.role);
        assert.equal(roles.filter((role: string) => role === "tool").length, pairs);
        assert.equal(roles.filter((role: string) => role === "assistant").length, pairs);
        assert.match(run.requests[index]!, /probe-3-0/);
        assert.match(run.requests[index]!, /probe-1-0/);
        assert.doesNotMatch(run.requests[index]!, /opaque-[45]/);
    }
    assert.match(run.requests[6]!, /recovery_focus/);
    assert.notEqual(requests[6].parallel_tool_calls, false);
    assert.match(run.requests[6]!, /probe-1-0/);
});

test("headless keeps the selected effort across truncations and rejects unsupported effort", async () => {
    const run = await fixture([findRead, truncatedRead, truncatedRead, readA, "answer"],
        { effort: "max", readFixtures: true });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.result.reasoningEffort, "max");
    assert.deepEqual(run.requests.map(line => JSON.parse(line).reasoning_effort), ["max", "max", "max", "max", "max"]);
    assert.match(run.requests[2]!, /local edit/);
    const reasoning = await fixture([{ calls: [], tail: "length" }, { calls: [], tail: "length" }, readA, "answer"],
        { effort: "max", readFixtures: true });
    assert.equal(reasoning.code, 0, JSON.stringify(reasoning.result));
    assert.deepEqual(reasoning.requests.map(line => JSON.parse(line).reasoning_effort), ["max", "max", "max", "max"]);
    assert.ok(!reasoning.requests[1]!.includes("opaque-1"));
    const calls = diagnosticLines(reasoning.diagnostics["model-calls.jsonl"]);
    assert.deepEqual(reasoning.requestIds, calls.map((call, i) => `${call.callId}.${[0, 1, 2, 0][i]}`));
    const truncated = await fixture([
        { calls: [], tail: "length" }, { calls: [], tail: "length" }, { calls: [], tail: "length" },
    ], { effort: "max" });
    assert.equal(truncated.code, 1, JSON.stringify(truncated.result));
    assert.deepEqual(truncated.requests.map(line => JSON.parse(line).reasoning_effort), ["max", "max", "max"]);
    const removed = await fixture([], { effort: "max", extraArgs: ["--reasoning-policy", "fixed"] });
    assert.equal(removed.code, 2);
    assert.equal(removed.requests.length, 0);
    const invalid = await fixture([], { effort: "low" });
    assert.equal(invalid.code, 2);
    assert.equal(invalid.requests.length, 0);
});

test("headless uses a minimal decision after two truncations without replaying partial actions", async () => {
    const run = await fixture([begin, findRead, truncatedRead, { ...truncatedRead, missingUsage: true }, readA, "answer"],
        { readFixtures: true, maxRequests: "6" });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.result.toolCalls, 1);
    assert.equal(run.result.decisionEvidence.repairFeedback, 2);
    assert.match(run.requests[4]!, /one minimal complete action/);
    assert.equal(run.result.usage.reportedCalls, 5);
    assert.equal(run.result.usage.outputTokens, 75);
    assert.equal(run.result.usage.missingCalls, 1);
    const budget = workingContext(run.requests[4]!).execution;
    assert.ok(budget.recentAverageRequestMs > 0);
    assert.equal(budget.estimatedRemainingRequests, 2);
    assert.equal(budget.prioritizeVerification, true);
    assert.equal(workingContext(run.requests[4]!).progress.lastChangeSequence, undefined);
    assert.deepEqual(run.result.modelAdapter.failures, [
        { attempt: 3, code: "CHAT_STREAM_LENGTH", usage: expectedFailureUsage },
        { attempt: 4, code: "CHAT_STREAM_LENGTH" },
    ]);
});

function workingContext(request: string) {
    const control = JSON.parse(request).messages.find((message: { content?: string }) =>
        message.content?.startsWith('{"phase":"executing"'));
    return control && JSON.parse(control.content);
}

test("headless accounts for five batched reads independently from request and time budgets", async () => {
    const reads: ToolReply[] = Array.from({ length: 5 }, () => ["list_directory", { path: "." }]);
    const run = await fixture([begin, ["system_find_tools", { query: "list_directory" }], { calls: reads }, "answer"],
        { budget: "96", maxRequests: "24" });
    assert.equal(run.code, 0);
    const before = workingContext(run.requests[2]!).execution;
    const after = workingContext(run.requests[3]!).execution;
    assert.equal(before.remainingSteps, 94);
    assert.equal(after.remainingSteps, 89);
    assert.equal(after.remainingModelRequests, 21);
    assert.equal(after.requestsUsedRatio, 3 / 24);
    assert.ok(after.timeUsedRatio >= 0 && after.timeUsedRatio <= 1);
    assert.equal(workingContext(run.requests[0]!).execution.requestsUsedRatio, 0);
});

test("headless counts read-only decisions across batches without limiting further exploration", async () => {
    const list: ToolReply = ["list_directory", { path: "." }];
    const run = await fixture([begin, ["system_find_tools", { query: "list_directory" }],
        { calls: [list, list] }, list, list, list, "answer"]);
    assert.equal(run.code, 0);
    assert.deepEqual(run.requests.slice(3).map(request => workingContext(request).progress.consecutiveReadOnlyTurns),
        [1, 2, 3, 4]);
    assert.equal(workingContext(run.requests[6]!).progress.verification, "unknown");
});

test("stage and final answers do not require a test for an ordinary write", async () => {
    const run = await fixture([begin, ["write_file", { path: "marker", content: "first" }],
        ["system_complete_run_stage", { summary: "ready", evidenceSequences: [] }], "answer"],
        { task: "Write first into marker." });
    assert.equal(run.requests.length, 4);
    assert.equal(run.code, 0);
    assert.equal(run.result.decisionEvidence.repairFeedback, 0);
    assert.equal(run.marker, "first");
    assert.equal(workingContext(run.requests[0]!).progress.lastChangeSequence, undefined);
    assert.ok(workingContext(run.requests[2]!).progress.lastChangeSequence > 0);
    assert.deepEqual(run.result.verification, { lastCheck: "unknown", requestedTests: "not_requested" });
    const shell = await fixture([["bash", { command: "printf first > marker" }], "answer"],
        { task: "Write first into marker." });
    assert.equal(shell.marker, run.marker);
    assert.equal(shell.code, 0);
    assert.deepEqual(shell.result.verification, run.result.verification);
});

test("plain answers cannot certify an explicit test request", async () => {
    const run = await fixture(["answer", "answer"], { task: "Run node --test ok.test.js.", answerText: "Tests passed." });
    assert.equal(run.code, 0);
    assert.equal(workingContext(run.requests[0]!).progress.requestedChecks[0].reason, "not_run");
    assert.equal(run.requests.length, 2);
    assert.equal(run.result.decisionEvidence.repairFeedback, 1);
    assert.deepEqual(run.result.verification, { lastCheck: "unknown", requestedTests: "unverified" });
    assert.equal(run.result.runStatus, "completed");
    assert.equal(run.result.deliveryStatus, "unverified");
});

test("test acceptance follows the requested scope and current workspace version", async () => {
    const task = "Run node --test ok.test.js.";
    const write: ToolReply = ["write_file", { path: "ok.test.js", content: "require('node:test')('ok', () => {});" }];
    const check: ToolReply = ["bash", { command: "node --test ok.test.js" }];
    const run = await fixture([write, check, "answer"], { task });
    assert.equal(run.code, 0);
    assert.equal(workingContext(run.requests[2]!).progress.verification, "passed");
    assert.equal(workingContext(run.requests[2]!).progress.requestedChecks[0].status, "passed");
    assert.deepEqual(run.result.verification, { lastCheck: "passed", requestedTests: "passed" });
    const changed = await fixture([write, check, ["write_file", { path: "marker", content: "first" }], "answer", "answer"], { task });
    assert.equal(changed.code, 0);
    assert.equal(workingContext(changed.requests[3]!).progress.verification, "stale");
    assert.equal(workingContext(changed.requests[3]!).progress.requestedChecks[0].status, "stale");
    assert.deepEqual(changed.result.verification, { lastCheck: "stale", requestedTests: "unverified" });
    const failed = await fixture([["write_file", { path: "ok.test.js",
        content: "require('node:test')('bad', () => {throw Error()});" }], check, "answer", "answer"], { task });
    assert.equal(failed.code, 0);
    assert.equal(workingContext(failed.requests[2]!).progress.requestedChecks[0].status, "failed");
    assert.deepEqual(failed.result.verification, { lastCheck: "failed", requestedTests: "failed" });
});

test("headless does not retry a failed transport or exceed the request cap during correction", async () => {
    const failed = await fixture([begin, findRead, truncatedRead, 503], { readFixtures: true });
    assert.equal(failed.requests.length, 4);
    assert.equal(failed.result.runStatus, "failed");
    assert.equal(failed.result.toolCalls, 0);
    assert.equal(failed.result.modelAdapter.failures[1].code, "REQUEST_SERVICE_UNAVAILABLE");
    const limited = await fixture(["length", "length", "answer"], { maxRequests: "2" });
    assert.equal(limited.requests.length, 2);
    assert.equal(limited.result.status, "request_limit");
});

test("headless stops a truncation correction at the existing step or time budget", async () => {
    const limited = await fixture([begin, findRead, truncatedRead, readA], { budget: "3", readFixtures: true });
    assert.equal(limited.code, 4, JSON.stringify(limited.result));
    assert.equal(limited.result.reason, "max_steps_exceeded");
    assert.equal(limited.result.steps, 3);
    assert.equal(limited.requests.length, 4);
    assert.equal(limited.result.toolCalls, 1);
    const timedOut = await fixture([begin, findRead, truncatedRead, "stall"], { timeoutMs: 6000, readFixtures: true });
    assert.equal(timedOut.code, 124, JSON.stringify(timedOut.result));
    assert.equal(timedOut.result.status, "timeout");
    assert.equal(timedOut.result.runStatus, "failed");
    assert.equal(timedOut.requests.length, 4);
    assert.equal(timedOut.result.toolCalls, 0);
    assert.equal(timedOut.streamClosed, true);
});

test("headless keeps independent diagnostics when model input readback fails", async () => {
    const run = await fixture([begin, ["system_find_tools", { query: "read_file" }],
        ["read_file", { path: "a.txt" }], "answer"], { readFixtures: true, damageModelInputOnAnswer: true });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.result.toolCalls, 1);
    const models = diagnosticLines(run.diagnostics["model-calls.jsonl"]);
    assert.equal(models.length, 4);
    assert.ok(models.every(row => row.stepIndex === null));
    assert.equal(diagnosticLines(run.diagnostics["context.jsonl"]).length, 4);
    assert.deepEqual(diagnosticLines(run.diagnostics["tool-calls.jsonl"]).map(row => row.outcome), ["success"]);
    assert.doesNotMatch(JSON.stringify(run.diagnostics), /corrupt-fixture/);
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
    assert.match(recovered.requests[3]!, /MODEL_OUTPUT_TRUNCATED/);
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
    assert.match(run.requests[0]!, /smallest independently testable change/);
    assert.match(run.requests[0]!, /repeat the failing check/);
    assert.match(run.requests[0]!, /Verify against the requirements stated in the task/);
    assert.match(run.requests[0]!, /Do not treat updating a plan or a successful compilation as runtime verification/);
    assert.match(run.requests[0]!, /fix it and retest while budget remains/);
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
    for (const [index, request] of run.requests.entries()) {
        assert.equal(workingContext(request).execution.remainingModelRequests, 3 - index);
    }
    assert.equal((await fixture(["answer"], { maxRequests: "1" })).code, 0);
});

test("headless request deadline stops in-flight context compaction without advancing the epoch", async () => {
    const run = await fixture([findRead, readA, ["read_file", { path: "b.txt" }], "context_overflow", "stall"],
        { timeoutMs: 6_000, readFixtures: true });
    assert.equal(run.code, 124, JSON.stringify(run.result));
    assert.equal(run.result.status, "timeout");
    assert.equal(run.result.reason, "timeout");
    assert.equal(run.result.runStatus, "failed");
    assert.equal(run.requests.length, 5);
    assert.equal(run.result.toolCalls, 2);
    const compact = JSON.parse(run.requests[4]!);
    assert.notEqual(compact.stream, true);
    assert.equal("reasoning_effort" in compact, false, "未配置档位时压缩请求应省略字段");
    assert.equal(compact.max_tokens, 4096, "压缩请求保持所选 maxOutputTokens 不变");
    assert.match(run.requests[4]!, /Produce the compacted summary now/);
    assert.equal(run.streamClosed, true);
    assert.doesNotMatch(run.trace, /"eventType":"context_epoch_advanced"/);
});

test("headless accounts for compaction before deciding whether the same step may resume", async () => {
    const replies: Reply[] = [findRead, readA, ["read_file", { path: "b.txt" }], "context_overflow", "compacted", "answer"];
    const shared = { readFixtures: true, effort: "max" };
    const run = await fixture(replies, { ...shared, maxRequests: "6" });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.result.runStatus, "completed");
    assert.equal(run.result.toolCalls, 2);
    assert.equal(run.requests.length, 6);
    const controls = run.requests.map(workingContext);
    assert.deepEqual(controls.map(control => control?.execution.remainingModelRequests), [6, 5, 4, 3, undefined, 1]);
    const before = controls[3].execution;
    const after = controls[5].execution;
    assert.equal(after.stepCount, before.stepCount);
    assert.equal(workingContext(run.requests[3]!).progress.consecutiveReadOnlyTurns, 2);
    assert.deepEqual(workingContext(run.requests[5]!).progress, workingContext(run.requests[3]!).progress);
    assert.ok(after.remainingTimeMs <= before.remainingTimeMs);
    assert.equal([...run.trace.matchAll(/"eventType":"context_epoch_advanced"/g)].length, 1);
    assert.match(run.trace, /"reason":"context_window_recovery"/);
    assert.match(run.requests[5]!, /Inspected both workspace files/);
    const compactBody = JSON.parse(run.requests[4]!) as { reasoning_effort?: string; max_tokens?: number };
    const retryBody = JSON.parse(run.requests[5]!) as { reasoning_effort?: string; max_tokens?: number };
    assert.equal(compactBody.reasoning_effort, "max");
    assert.equal(compactBody.max_tokens, 4096);
    assert.equal(retryBody.reasoning_effort, "max");
    assert.equal(retryBody.max_tokens, 4096);

    const limited = await fixture(replies, { ...shared, maxRequests: "5" });
    assert.equal(limited.code, 7, JSON.stringify(limited.result));
    assert.equal(limited.result.reason, "request_limit");
    assert.equal(limited.result.modelAdapter.attempts, 4);
    assert.equal(limited.requests.length, 4);
    assert.equal(limited.result.toolCalls, 2);
    assert.doesNotMatch(limited.trace, /"eventType":"context_epoch_advanced"/);
    const unlimited = await fixture(replies, shared);
    assert.equal(unlimited.code, 0, JSON.stringify(unlimited.result));
    assert.equal(unlimited.requests.length, 6);
    assert.ok(unlimited.requests.every(request => !request.includes("remainingModelRequests")));
});

test("headless reviews an unresolved artifact once and accepts a verified correction within budget", async () => {
    const task = "check: test -s marker";
    const run = await fixture(["answer", ["write_file", { path: "marker", content: "ok" }],
        ["bash", { command: "test -s marker" }], "answer"], { task });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.requests.length, 4);
    assert.equal(workingContext(run.requests[3]!).progress.criteria[0].status, "passed");
    assert.equal(run.result.acceptance[0].status, "passed");
    assert.equal(run.result.acceptance[0].label, undefined);
    assert.equal(run.result.deliveryStatus, "verified");
    assert.equal(run.result.finalization?.deliveryStatus, "verified");
    assert.equal(run.result.finalization?.unmetCount, 0);
    assert.ok((run.result.finalization?.evidenceCount ?? 0) >= 1);
    const limited = await fixture(["answer"], { task, maxRequests: "1" });
    assert.equal(limited.code, 0);
    assert.equal(limited.requests.length, 1);
    assert.equal(limited.result.acceptance[0].status, "unverified");
});

test("review is not repeated after unrelated reads", async () => {
    const run = await fixture(["answer", ["bash", { command: "pwd" }], "answer"],
        { task: "check: test -s marker" });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.requests.length, 3);
    assert.equal(run.result.decisionEvidence.repairFeedback, 1);
    assert.equal(run.result.acceptance[0].status, "unverified");
});

test("recovery prioritizes a pending requirement and identifies the workspace boundary after invalid paths", async () => {
    const run = await fixture([{ calls: [], tail: "length" }, ["read_file", { path: "../a.txt" }], readA, "answer"],
        { task: "Check the project.\ncheck: test -s a.txt", effort: "max", readFixtures: true, maxRequests: "4" });
    assert.match(run.requests[1]!, /recovery_focus/);
    assert.match(run.requests[2]!, /workspace-relative/);
    assert.equal(run.result.toolCalls, 1);
    assert.equal(run.code, 0);
});

test("completion reopens an uncovered user goal once and keeps script success distinct from proof", async () => {
    const verify: ToolReply = ["bash", { command: "cd . && node <<'JS'\nconsole.log('ALL CHECKS PASSED')\nJS" }];
    const run = await fixture([["write_file", { path: "marker", content: "first" }], "answer", verify, "answer"],
        { task: "Fix the module. Duplicate requests must preserve the balance.", effort: "max" });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.requests.length, 4);
    assert.match(run.requests[2]!, /COMPLETION_REVIEW/);
    assert.match(run.requests[2]!, /Duplicate requests must preserve the balance/);
    assert.equal(run.result.deliveryStatus, "unverified");
    assert.ok(run.result.finalization.evidenceCount >= 1);
    assert.ok(run.result.finalization.unmetCount >= 1);
});

test("completion requests a missing deliverable and respects explicit no-test scope", async () => {
    const missing = await fixture(["answer", "answer"], { task: "Create the file notes.md" });
    assert.equal(missing.requests.length, 2);
    assert.match(missing.requests[1]!, /missing_deliverable/);
    const restricted = await fixture([["write_file", { path: "marker", content: "ok" }], "answer"],
        { task: "Modify the file marker. Do not run tests." });
    assert.equal(restricted.code, 0);
    assert.equal(restricted.requests.length, 2);
    assert.notEqual(restricted.result.deliveryStatus, "verified");
});

test("headless pairs each accepted batch call with a result even when the middle input fails validation", async () => {
    const invalid: ToolReply = ["read_file", { path: "/outside/blocked.txt" }];
    const run = await fixture([{ calls: [readA, invalid, ["read_file", { path: "b.txt" }]] }, "answer"],
        { effort: "max", readFixtures: true });
    assert.equal(run.code, 0, JSON.stringify(run.result));
    assert.equal(run.requests.length, 2);
    assert.equal(run.result.toolCalls, 2);
    const replies = JSON.parse(run.requests[1]!).messages.filter((m: { role: string }) => m.role === "tool");
    assert.deepEqual(replies.map((m: { tool_call_id: string }) => m.tool_call_id), ["probe-1-0", "probe-1-1", "probe-1-2"]);
    assert.match(replies[1].content, /INVALID_TOOL_INPUT/);
});
