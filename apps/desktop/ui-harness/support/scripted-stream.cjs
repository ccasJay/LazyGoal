"use strict";

/**
 * UI harness 的模型响应 preload。
 *
 * Worker 以独立进程启动，父进程的 fetch 替身不会传入；测试通过
 * `NODE_OPTIONS=--require <本文件>` 让 sidecar 与每个 Worker 使用同一份脚本响应，
 * 不监听 HTTP 端口。场景来自 `UI_HARNESS_SCENARIO` 指向的 JSON。
 */

const fs = require("node:fs");
const {
    STEER_MODEL, RECONNECT_MODEL, createSteerModelScenario, createReconnectModelScenario,
} = require("./model-scenario.cjs");

const RELEASE_POLL_MS = 100;
const KEEP_ALIVE_MS = 5000;

const scenario = loadScenario();
const strictScenarios = [
    [STEER_MODEL, createSteerModelScenario, scenario.goals.find(goal => goal.model === STEER_MODEL)],
    [RECONNECT_MODEL, createReconnectModelScenario, scenario.reconnect],
].filter(([, , spec]) => spec !== undefined).map(([id, create, spec]) => ({ id, spec, fixture: create(spec) }));
let questionArtifactStep = 0;

function loadScenario() {
    const path = process.env.UI_HARNESS_SCENARIO;
    if (typeof path !== "string" || path.length === 0) return { goals: [] };
    return JSON.parse(fs.readFileSync(path, "utf8"));
}

function chatChunk(delta, finishReason = null) {
    return {
        id: "harness-model",
        object: "chat.completion.chunk",
        created: 0,
        model: "harness-model",
        choices: [{ index: 0, delta, finish_reason: finishReason }],
    };
}

function contentFrame(text) {
    return `data: ${JSON.stringify(chatChunk({ content: text }))}\n\n`;
}

/**
 * 普通正文终答：正文分片之后补一个正常结束帧，整段响应不声明任何 tool_calls。
 *
 * Runtime 把无工具调用的正文响应转换为内部 `complete`，正文本身成为答复，
 * 不再向模型索取完成工具参数或证据序号；`stop` 终态仍是流式协议的必需项。
 */
function answerFrames(text) {
    return contentFrame(text)
        + `data: ${JSON.stringify(chatChunk({}, "stop"))}\n\n`
        + "data: [DONE]\n\n";
}

function toolFrames(toolId, args, callId) {
    return [
        {
            tool_calls: [{
                index: 0,
                id: callId,
                type: "function",
                function: { name: toolId, arguments: JSON.stringify(args) },
            }],
        },
        {},
    ].map((delta, index) =>
        `data: ${JSON.stringify(chatChunk(delta, index === 1 ? "tool_calls" : null))}\n\n`,
    ).join("") + "data: [DONE]\n\n";
}

/** 读取最后一条提示中列出的合法证据序号；与 sidecar 冒烟使用的规则一致。 */
function evidenceSequences(body) {
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const matches = [...JSON.stringify(messages).matchAll(/Valid committed evidence sequences: ([0-9, ]+)/g)];
    return matches.at(-1)?.[1]?.split(",").map((value) => Number(value.trim()))
        .filter(Number.isSafeInteger) ?? [];
}

function finished(goal) {
    if (typeof goal.doneMarker === "string" && goal.doneMarker.length > 0) {
        fs.writeFileSync(goal.doneMarker, "done");
    }
}

function recordModelCall(goal, body) {
    if (typeof goal.modelCallsFile === "string" && goal.modelCallsFile.length > 0) {
        fs.appendFileSync(goal.modelCallsFile, `${JSON.stringify({ model: body.model })}\n`);
    }
}

/**
 * 等待测试确认页面已订阅事件流后送出部分正文并保持流打开；
 * 释放标记出现后再送出剩余正文并正常结束响应。
 */
function heldResponse(goal) {
    const encoder = new TextEncoder();
    return new Response(new ReadableStream({
        start(controller) {
            let partialSent = false;
            if (typeof goal.waitingMarker === "string" && goal.waitingMarker.length > 0) {
                fs.writeFileSync(goal.waitingMarker, "waiting");
            }
            const keepAlive = setInterval(() => {
                try {
                    controller.enqueue(encoder.encode(": waiting for the harness\n\n"));
                } catch {
                    clearInterval(keepAlive);
                }
            }, KEEP_ALIVE_MS);
            const poll = setInterval(() => {
                if (!partialSent) {
                    if (typeof goal.startMarker === "string" && goal.startMarker.length > 0
                        && !fs.existsSync(goal.startMarker)) return;
                    partialSent = true;
                    controller.enqueue(encoder.encode(contentFrame(goal.partial)));
                    return;
                }
                if (!fs.existsSync(goal.releaseMarker)) return;
                clearInterval(poll);
                clearInterval(keepAlive);
                controller.enqueue(encoder.encode(answerFrames(goal.rest)));
                finished(goal);
                controller.close();
            }, RELEASE_POLL_MS);
        },
    }), { status: 200, headers: { "content-type": "text/event-stream" } });
}

function immediateResponse(goal) {
    finished(goal);
    return new Response(
        contentFrame(goal.partial) + answerFrames(goal.rest),
        { status: 200, headers: { "content-type": "text/event-stream" } },
    );
}

function summaryResponse(summary) {
    return new Response(
        `${contentFrame(summary)}data: [DONE]\n\n`,
        { status: 200, headers: { "content-type": "text/event-stream" } },
    );
}

function handle(body) {
    const tools = Array.isArray(body.tools) ? body.tools : [];
    const toolNames = tools.flatMap((tool) =>
        typeof tool === "object" && tool !== null && "function" in tool
            && typeof tool.function === "object" && tool.function !== null
            && "name" in tool.function && typeof tool.function.name === "string"
            ? [tool.function.name]
            : []);
    const conversation = Array.isArray(body.messages) ? body.messages : [];
    const messages = JSON.stringify(conversation);
    const composer = Object.values(scenario.composer ?? {}).find((candidate) =>
        conversation.some((message) => message.role === "user" && message.content === candidate.intent));
    if (composer !== undefined) {
        if (toolNames.length === 0) return summaryResponse(composer.reply);
        const input = conversation.find((message) => message.role === "user" && message.content === composer.intent);
        fs.appendFileSync(composer.modelInputs, `${JSON.stringify(input.content)}\n`, { mode: 0o600 });
        return new Response(answerFrames(composer.reply), { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    if (toolNames.includes("system_submit_spec")) {
        const corrected = messages.includes("SPEC_STATUS_INVALID");
        const content = corrected ? scenario.specDraft : scenario.specDraft.replace("status: proposed", "status: delivered");
        return new Response(toolFrames("system_submit_spec", {
            feature: "demo-valid", content,
        }, corrected ? "harness-spec-corrected" : "harness-spec-invalid"), {
            status: 200, headers: { "content-type": "text/event-stream" },
        });
    }
    const goal = scenario.goals.find((candidate) => !strictScenarios.some(({ spec }) => candidate === spec) && (messages.includes(candidate.intent)
        || (typeof candidate.queuedMessage === "string" && messages.includes(candidate.queuedMessage))));
    if (toolNames.length === 0) {
        if (goal !== undefined) {
            return summaryResponse(goal.summary);
        }
    }
    if (goal !== undefined) recordModelCall(goal, body);

    if (goal === undefined) {
        return new Response(
            `The UI harness has no scripted response for this request. Tools: ${toolNames.join(", ") || "(none)"}`,
            { status: 500 },
        );
    }
    if (typeof goal.blockedResumeText === "string" && !messages.includes(goal.blockedResumeText)) {
        return new Response(toolFrames("system_wait_for_input", {
            reason: "Waiting for the explicit instruction",
        }, "harness-blocked-wait"), {
            status: 200,
            headers: { "content-type": "text/event-stream" },
        });
    }
    if (typeof goal.answer === "string") {
        if (messages.includes(goal.queuedMessage)) {
            return immediateResponse({ ...goal, partial: goal.queuedResponse, rest: "", summary: goal.queuedResponse });
        }
        if (!messages.includes(goal.answer)) {
            return new Response(toolFrames("ask_user", {
                questions: [
                    {
                        header: "Next step", question: "Should I continue after this reply?",
                        options: [{ label: "Continue" }, { label: "Pause" }, { label: "Stop" }], multiSelect: false,
                    },
                    {
                        header: "Report format", question: "Which report format should I use?",
                        options: [{ label: "Summary" }, { label: "Detailed report" }], multiSelect: false,
                    },
                    {
                        header: "Report output", question: "Where should I save the report?",
                        options: [{ label: "Project root" }], multiSelect: false,
                    },
                    {
                        header: "Instructions", question: "What else should I know?",
                        options: [], multiSelect: false,
                    },
                ],
            }, "harness-ask"), { status: 200, headers: { "content-type": "text/event-stream" } });
        }
        if (typeof goal.reportPath === "string") {
            const steps = [
                ["system_start_run_stage", { target: "Write the question report", acceptanceCriteria: ["The report is saved"] }],
                ["system_find_tools", { query: "write_file" }],
                ["write_file", { path: goal.reportPath, content: goal.reportContent }],
                ["system_complete_run_stage", { summary: "Report saved", evidenceSequences: evidenceSequences(body) }],
            ];
            const step = steps[questionArtifactStep++];
            if (step !== undefined) {
                return new Response(toolFrames(step[0], step[1], `harness-artifact-${questionArtifactStep}`), {
                    status: 200, headers: { "content-type": "text/event-stream" },
                });
            }
        }
        return immediateResponse(goal);
    }
    if (typeof goal.releaseMarker === "string" && goal.releaseMarker.length > 0) {
        return heldResponse(goal);
    }
    return immediateResponse(goal);
}

function install() {
    if (globalThis.fetch?.uiHarnessScripted === true) return;
    const originalFetch = globalThis.fetch.bind(globalThis);
    const scriptedFetch = async (input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        if (url === "https://api.mistral.ai/v1/models") {
            const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
            if (headers.get("authorization") !== "Bearer harness-mistral-key") return new Response(null, { status: 401 });
            return Response.json({ data: ["mistral-harness-chat", "mistral-harness-reasoning"].map(id => ({
                id,
                max_context_length: 200_000,
                capabilities: { completion_chat: true, function_calling: true },
            })) });
        }
        if (url === "http://127.0.0.1:9/v1/models") {
            return Response.json({ data: ["harness-model", "harness-model-next", ...strictScenarios.map(({ id }) => id)].map(id => ({
                id,
                max_context_length: 200_000,
                capabilities: { completion_chat: true, function_calling: true },
            })) });
        }
        const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
        const strict = strictScenarios.find(({ fixture }) => fixture.owns(body));
        if (strict !== undefined) return strict.fixture.respond(url, init, body);
        if (typeof body?.model !== "string") return originalFetch(input, init);
        return handle(body);
    };
    scriptedFetch.uiHarnessScripted = true;
    globalThis.fetch = scriptedFetch;
}

install();
