"use strict";

/**
 * 测试专用的模型响应 preload。
 *
 * Worker 以独立进程启动，父进程的 fetch 替身不会自动传入；测试通过
 * `NODE_OPTIONS=--require <本文件>` 让父进程与 Worker 共用同一套脚本化响应，
 * 不监听 HTTP 端口。
 */

const fs = require("node:fs");
const { setTimeout: delay } = require("node:timers/promises");

const state = { runCalls: 0, approvalCalls: 0 };

function chatChunk(delta, finishReason = null) {
    return {
        id: "scripted-model",
        object: "chat.completion.chunk",
        created: 0,
        model: "scripted-model",
        choices: [{ index: 0, delta, finish_reason: finishReason }],
    };
}

function textFrames(text) {
    return [
        `data: ${JSON.stringify(chatChunk({ content: text }))}\n\n`,
        `data: ${JSON.stringify(chatChunk({}, "stop"))}\n\n`,
        "data: [DONE]\n\n",
    ].join("");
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

function completionResponse(body) {
    const toolNames = toolNamesOf(body);
    const messagesText = JSON.stringify(body.messages ?? []);
    if (process.env.SCRIPTED_DELEGATION_INTENT && messagesText.includes(process.env.SCRIPTED_DELEGATION_INTENT)
        && toolNames.includes("declare_artifact") && !body.stream) {
        return Response.json({choices: [{index: 0, finish_reason: "stop",
            message: {role: "assistant", content: "The delegated Worker is ready."}}]});
    }
    const specDraftPath = process.env.SCRIPTED_MODEL_SPEC_DRAFT;
    if (specDraftPath && toolNames.includes("system_submit_spec")) {
        const corrected = messagesText.includes("SPEC_STATUS_INVALID");
        const valid = fs.readFileSync(specDraftPath, "utf8");
        return new Response(toolFrames("system_submit_spec", {
            feature: "demo-valid",
            content: corrected ? valid : valid.replace("status: proposed", "status: delivered"),
        }, corrected ? "spec-valid" : "spec-rejected"), {
            status: 200, headers: { "content-type": "text/event-stream" },
        });
    }
    const isDecideRequest = toolNames.length > 0;
    const steerIntent = process.env.SCRIPTED_MODEL_STEER_INTENT;
    const steerContent = process.env.SCRIPTED_MODEL_STEER_CONTENT;
    if (typeof steerIntent === "string" && messagesText.includes(steerIntent) && isDecideRequest) {
        const capturePath = process.env.SCRIPTED_MODEL_STEER_CAPTURE_PATH;
        if (typeof capturePath === "string" && capturePath.length > 0) {
            fs.appendFileSync(capturePath, `${JSON.stringify({ messages: body.messages, tools: toolNames })}\n`);
        }
        if (typeof steerContent === "string" && messagesText.includes(steerContent)) {
            return answer("The Run incorporated the pending Steer.");
        }
        return answer("This completion yields to the pending Steer.");
    }
    if (toolNames.length === 0) {
        return new Response(textFrames("Scripted goal"), {
            status: 200,
            headers: { "content-type": "text/event-stream" },
        });
    }
    if (shouldHangRun(body) && !fs.existsSync(process.env.SCRIPTED_MODEL_HANG_MARKER)) {
        fs.writeFileSync(process.env.SCRIPTED_MODEL_HANG_MARKER, "hung");
        return new Response(new ReadableStream({
            start(controller) {
                controller.enqueue(new TextEncoder().encode(": waiting for worker exit\n\n"));
            },
        }), {
            status: 200,
            headers: { "content-type": "text/event-stream" },
        });
    }
    if (messagesText.includes("Desktop queued follow-up")) {
        return answer("The queued follow-up applied.");
    }
    if (messagesText.includes("Fail this Desktop Run after the wait.") && toolNames.includes("system_fail_goal")) {
        return new Response(toolFrames("system_fail_goal", { error: "Scripted Run failure." }, "queue-pause-after-failure"), {
            status: 200, headers: { "content-type": "text/event-stream" },
        });
    }

    if (JSON.stringify(body.messages).includes("Pause until the operator supplies the next instruction.")) {
        if (!JSON.stringify(body.messages).includes("Apply the operator instruction and finish.")) {
            return new Response(toolFrames("system_wait_for_input", {
                reason: "Waiting for the explicit operator instruction",
            }, "scripted-blocked-wait"), {
                status: 200,
                headers: { "content-type": "text/event-stream" },
            });
        }
        return answer("The explicit operator instruction was applied.");
    }

    if (JSON.stringify(body.messages).includes("Run the approval fixture")) {
        state.approvalCalls += 1;
        const step = [
            ["system_start_run_stage", { target: "Write the fixture marker", acceptanceCriteria: ["The marker exists"] }],
            ["system_find_tools", { query: "bash" }],
            ["bash", {
                command: "printf approved >> approved.txt",
                sandboxAccess: process.env.SCRIPTED_MODEL_APPROVAL_REFERENCE
                    ? { files: [{ path: process.env.SCRIPTED_MODEL_APPROVAL_REFERENCE, access: "read", kind: "file", purpose: "Read the fixture reference" }] }
                    : { network: { targets: ["127.0.0.1:9"], purpose: "Request an explicit permission decision" } },
            }],
        ][state.approvalCalls - 1];
        if (step !== undefined) {
            return new Response(toolFrames(step[0], step[1], `approval-${state.approvalCalls}`), {
                status: 200, headers: { "content-type": "text/event-stream" },
            });
        }
        if (state.approvalCalls === 4) {
            // 阶段完成仍是系统工具；只有 Run 的终答改用普通正文。
            return stageComplete(body, "The marker was written.", "approval-stage-complete");
        }
        return answer("The marker was written.");
    }

    const waitIntent = process.env.SCRIPTED_MODEL_WAIT_INTENT;
    if (typeof waitIntent === "string" && waitIntent.length > 0
        && JSON.stringify(body.messages).includes(waitIntent)
        && toolNamesOf(body).includes("system_wait_for_input")) {
        return new Response(toolFrames("system_wait_for_input", {
            reason: "Waiting for the operator to authorize the next step.",
        }, "scripted-wait"), { status: 200, headers: { "content-type": "text/event-stream" } });
    }

    state.runCalls += 1;
    if (state.runCalls === 1) {
        return new Response(toolFrames("ask_user", {
            questions: [{
                header: "Choice",
                question: "Which option should I use?",
                options: [{ label: "Option A" }, { label: "Option B" }],
                multiSelect: false,
            }],
        }, "scripted-question"), { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    if (state.runCalls === 2) return answer("I will use Option A.");
    return new Response("The scripted model has no further response", { status: 500 });
}

function toolNamesOf(body) {
    const tools = Array.isArray(body.tools) ? body.tools : [];
    return tools.flatMap((tool) =>
        typeof tool === "object" && tool !== null && "function" in tool
            && typeof tool.function === "object" && tool.function !== null
            && "name" in tool.function && typeof tool.function.name === "string"
            ? [tool.function.name]
            : []);
}

function shouldHangRun(body) {
    const intent = process.env.SCRIPTED_MODEL_HANG_INTENT;
    const marker = process.env.SCRIPTED_MODEL_HANG_MARKER;
    return typeof intent === "string" && intent.length > 0
        && typeof marker === "string" && marker.length > 0
        && JSON.stringify(body.messages).includes(intent);
}

/**
 * 普通 Run 的终答：模型返回普通正文且不调用任何工具，Runtime 把它提升为答复并结束 Run。
 *
 * @remarks 旧协议的 `system_complete_task` 已移除；终答正文不再携带完成参数。可选的
 * `SCRIPTED_MODEL_STREAM_TEXT` 是同一段答复正文的流式开场，用于观察"正文先到、答复后落盘"。
 */
function answer(summary) {
    const streamText = process.env.SCRIPTED_MODEL_STREAM_TEXT;
    const text = typeof streamText === "string" && streamText.length > 0
        ? `${streamText} ${summary}`
        : summary;
    return new Response(textFrames(text), {
        status: 200, headers: { "content-type": "text/event-stream" },
    });
}

/**
 * 阶段完成仍由 `system_complete_run_stage` 表达；该工具未随完成协议改变。
 *
 * @remarks 证据序号是该工具必填字段，从提示中的可核验清单读取；没有清单时提交空数组。
 */
function stageComplete(body, summary, callId) {
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const matches = [...JSON.stringify(messages).matchAll(/Valid committed evidence sequences: ([0-9, ]+)/g)];
    const evidenceSequences = matches.at(-1)?.[1]?.split(",").map((value) => Number(value.trim()))
        .filter(Number.isSafeInteger) ?? [];
    return new Response(toolFrames("system_complete_run_stage", { summary, evidenceSequences }, callId), {
        status: 200, headers: { "content-type": "text/event-stream" },
    });
}

function install() {
    if (globalThis.fetch?.scriptedModel === true) return;
    const originalFetch = globalThis.fetch.bind(globalThis);
    const scriptedFetch = async (input, init) => {
        const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
        if (typeof body?.model !== "string") return originalFetch(input, init);
        if (Array.isArray(body.input) && new URL(String(input)).hostname === "127.0.0.1") return originalFetch(input, init);
        const steerIntent = process.env.SCRIPTED_MODEL_STEER_INTENT;
        const steerContent = process.env.SCRIPTED_MODEL_STEER_CONTENT;
        const steerRelease = process.env.SCRIPTED_MODEL_STEER_RELEASE_MARKER;
        const steerStart = process.env.SCRIPTED_MODEL_STEER_START_MARKER;
        const messages = JSON.stringify(body.messages ?? []);
        const tools = toolNamesOf(body);
        const queueGate = process.env.SCRIPTED_MODEL_QUEUE_GATE;
        if (queueGate && tools.includes("system_wait_for_input")
            && messages.includes("Pause until the operator supplies the next instruction.")
            && !fs.existsSync(queueGate)) {
            fs.writeFileSync(queueGate + ".started", "started");
            while (!fs.existsSync(queueGate)) await delay(25, undefined, { signal: init?.signal });
        }
        if (typeof steerIntent === "string" && messages.includes(steerIntent)
            && typeof steerContent === "string" && !messages.includes(steerContent)
            && typeof steerRelease === "string" && typeof steerStart === "string"
            && tools.length > 0) {
            fs.writeFileSync(steerStart, "started");
            while (!fs.existsSync(steerRelease)) await delay(25, undefined, { signal: init?.signal });
        }
        const resumeRelease = process.env.SCRIPTED_MODEL_RESUME_RELEASE;
        const resumeContent = process.env.SCRIPTED_MODEL_RESUME_CONTENT ?? "Apply the operator instruction and finish.";
        const resumeStart = process.env.SCRIPTED_MODEL_RESUME_START_MARKER;
        const capturePath = process.env.SCRIPTED_MODEL_CAPTURE_PATH;
        const captureIntent = process.env.SCRIPTED_MODEL_CAPTURE_INTENT;
        if (typeof capturePath === "string" && capturePath.length > 0
            && typeof captureIntent === "string" && messages.includes(captureIntent)
            && tools.length > 0) {
            fs.appendFileSync(capturePath, `${JSON.stringify({ model: body.model, messages, tools })}\n`);
        }
        if (resumeRelease && messages.includes(resumeContent)
            && tools.length > 0) {
            if (typeof resumeStart === "string" && resumeStart.length > 0) {
                fs.writeFileSync(resumeStart, "started");
            }
            while (!fs.existsSync(resumeRelease)) await delay(25, undefined, { signal: init?.signal });
        }
        return completionResponse(body);
    };
    scriptedFetch.scriptedModel = true;
    globalThis.fetch = scriptedFetch;
}

install();

module.exports = { install };
