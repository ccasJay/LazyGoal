// 环回进程只桥接本次试验的管道，不接收长期凭据，也不连接互联网。
import { createServer } from "node:http";
import { createInterface } from "node:readline";

let requestIndex = 0;
let active;
const server = createServer(async (req, res) => {
    if (active || req.method !== "POST" || req.url !== "/v1/chat/completions") {
        res.writeHead(400).end();
        return;
    }
    const current = { res, delivery: undefined };
    active = current;
    res.on("close", () => {
        if (!res.writableFinished) current.delivery ??= "client_closed";
    });
    res.on("error", () => { current.delivery ??= "RELAY_HTTP_WRITE_FAILED"; });
    try {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
            size += chunk.length;
            if (size > 512 * 1024) throw new Error();
            chunks.push(chunk);
        }
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        current.requestIndex = ++requestIndex;
        const clientId = req.headers["x-client-request-id"] ?? null;
        process.stdout.write(JSON.stringify({ requestIndex, body, clientId }) + "\n");
    } catch {
        if (!res.destroyed) res.writeHead(400).end();
        active = undefined;
    }
});
server.listen(0, "127.0.0.1", () => {
    process.stdout.write(JSON.stringify({ port: server.address().port }) + "\n");
});

function write(current, data, end) {
    const { res } = current;
    if (current.delivery || res.destroyed) {
        current.delivery ??= "client_closed";
        return Promise.resolve();
    }
    return new Promise(resolve => {
        const finish = () => {
            res.off("close", finish);
            res.off("error", finish);
            resolve();
        };
        res.once("close", finish);
        res.once("error", finish);
        const settled = error => {
            if (error) current.delivery ??= "RELAY_HTTP_WRITE_FAILED";
            finish();
        };
        try {
            if (end) res.end(data, settled);
            else res.write(data, settled);
        } catch {
            current.delivery ??= "RELAY_HTTP_WRITE_FAILED";
            finish();
        }
    });
}

for await (const line of createInterface({ input: process.stdin })) {
    const reply = JSON.parse(line);
    const current = active;
    if (!current || !current.requestIndex) throw new Error("Unexpected model relay reply");
    if (reply.status && !current.delivery) {
        try {
            const headers = { "Content-Type": reply.jsonResponse ? "application/json" : "text/event-stream" };
            if (Number.isInteger(reply.retryAfter)) headers["Retry-After"] = String(reply.retryAfter);
            current.res.writeHead(reply.status, headers);
        } catch {
            current.delivery = "RELAY_HTTP_WRITE_FAILED";
        }
    }
    const data = reply.data && Buffer.from(reply.data, "base64");
    if (data || reply.end) await write(current, data, reply.end);
    if (reply.end) {
        process.stdout.write(JSON.stringify({
            requestIndex: current.requestIndex,
            delivery: current.delivery ?? "written",
        }) + "\n");
        active = undefined;
    }
}
server.close();
server.closeAllConnections();
