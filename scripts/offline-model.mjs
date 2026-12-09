import { createServer } from "node:http";
import { setTimeout as pause } from "node:timers/promises";

const models = ["offline-reply", "offline-error"];
const parts = [
    "This is an offline demo reply.\n\n",
    "The message arrived in several parts. ",
    "No external model or tool was called.",
];

function json(response, status, body) {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
}

function reject(response, status, message) {
    json(response, status, { error: { message } });
}

async function serve(request, response) {
    if (request.headers.authorization !== "Bearer offline-only") {
        return reject(response, 401, "Use the offline-only placeholder key.");
    }
    if (request.method === "GET" && request.url === "/v1/models") {
        return json(response, 200, { object: "list", data: models.map(id => ({ id, object: "model" })) });
    }
    if (request.method !== "POST" || request.url !== "/v1/chat/completions") {
        return reject(response, 404, "Unknown offline endpoint.");
    }

    const chunks = [];
    let size = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        size += chunk.length;
        if (size > 1024 * 1024) {
            request.resume();
            return reject(response, 413, "Offline request exceeds 1 MiB.");
        }
        chunks.push(chunk);
    }
    let body;
    try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
        return reject(response, 400, "Expected a JSON request.");
    }
    if (!models.includes(body?.model)) return reject(response, 404, "Unknown offline model.");
    if (!Array.isArray(body.messages) || body.messages.length === 0) {
        return reject(response, 400, "Expected a nonempty messages array.");
    }
    if (body.model === "offline-error") return reject(response, 400, "Simulated offline model failure.");
    if ((body.tool_choice != null && !["auto", "none"].includes(body.tool_choice))
        || (body.response_format != null && body.response_format.type !== "text")) {
        return reject(response, 400, "The offline model only produces ordinary text replies.");
    }

    const meta = { id: "chatcmpl-offline", created: 0, model: body.model };
    if (body.stream !== true) {
        return json(response, 200, { ...meta, object: "chat.completion", choices: [{
            index: 0, message: { role: "assistant", content: parts.join("") }, finish_reason: "stop",
        }] });
    }
    response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
    const frame = (delta, finishReason = null) => `data: ${JSON.stringify({
        ...meta, object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason: finishReason }],
    })}\n\n`;
    response.write(frame({ role: "assistant", content: parts[0] }));
    for (const content of parts.slice(1)) {
        await pause(500);
        if (response.destroyed) return;
        response.write(frame({ content }));
    }
    response.end(frame({}, "stop") + "data: [DONE]\n\n");
}

const server = createServer((request, response) => {
    serve(request, response).catch(() => response.destroy());
});
server.listen(0, "127.0.0.1", () => {
    console.log(`http://127.0.0.1:${server.address().port}/v1`);
});
