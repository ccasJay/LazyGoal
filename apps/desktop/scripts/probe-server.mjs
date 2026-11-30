import { createServer } from "node:http";

const ALLOW_HEADERS = "authorization, content-type, accept";
const ALLOW_METHODS = "GET, POST, DELETE, OPTIONS";
const MAX_BODY_BYTES = 1_000_000;
const MAX_PREFLIGHTS = 20;
const PORT_PREFIX = "PROBE_PORT=";
const REPORT_PREFIX = "PROBE_REPORT ";

const preflights = [];

function corsHeaders(request) {
    return {
        "access-control-allow-origin": request.headers.origin ?? "*",
        "access-control-allow-headers": ALLOW_HEADERS,
        "access-control-allow-methods": ALLOW_METHODS,
        "access-control-expose-headers": "access-control-allow-origin, access-control-allow-headers, access-control-allow-methods, vary",
        vary: "Origin",
    };
}

function sendJson(request, response, status, payload) {
    const body = JSON.stringify(payload);
    response.writeHead(status, {
        ...corsHeaders(request),
        "content-type": "application/json; charset=utf-8",
        "content-length": Buffer.byteLength(body),
    });
    response.end(body);
}

async function readBody(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) throw new Error("request body is too large");
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
}

function handlePreflight(request, response) {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const observation = {
        path: url.pathname,
        origin: request.headers.origin ?? null,
        requestedMethod: request.headers["access-control-request-method"] ?? null,
        requestedHeaders: request.headers["access-control-request-headers"] ?? null,
        privateNetwork: request.headers["access-control-request-private-network"] ?? null,
        receivedAt: Date.now(),
    };
    preflights.push(observation);
    if (preflights.length > MAX_PREFLIGHTS) preflights.shift();

    const headers = {
        ...corsHeaders(request),
        "access-control-max-age": "600",
    };
    if (observation.privateNetwork === "true") {
        headers["access-control-allow-private-network"] = "true";
    }
    response.writeHead(204, headers);
    response.end();
}

async function handleEcho(request, response) {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const rawBody = await readBody(request);
    let clientBody = rawBody;
    try {
        clientBody = rawBody === "" ? null : JSON.parse(rawBody);
    } catch {
        // Keep the raw text so the probe can show malformed input.
    }

    sendJson(request, response, 200, {
        method: request.method,
        path: url.pathname,
        origin: request.headers.origin ?? null,
        authorizationPresent: typeof request.headers.authorization === "string",
        authorizationScheme: request.headers.authorization?.split(" ")[0] ?? null,
        secFetchSite: request.headers["sec-fetch-site"] ?? null,
        secFetchMode: request.headers["sec-fetch-mode"] ?? null,
        contentType: request.headers["content-type"] ?? null,
        clientBody,
        responseCors: corsHeaders(request),
        preflights: [...preflights],
        receivedAt: Date.now(),
    });
}

function handleStream(request, response) {
    response.writeHead(200, {
        ...corsHeaders(request),
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
        "x-accel-buffering": "no",
    });
    response.flushHeaders();

    let sequence = 0;
    let closed = false;

    const finish = () => {
        if (closed) return;
        closed = true;
        clearInterval(timer);
        response.end();
    };

    const timer = setInterval(() => {
        if (closed) return;
        sequence += 1;
        const event = { seq: sequence, sentAt: Date.now(), preflights: [...preflights] };
        response.write(`data: ${JSON.stringify(event)}\n\n`);
        if (sequence >= 3) finish();
    }, 100);

    request.on("close", () => {
        closed = true;
        clearInterval(timer);
    });
}

async function handleReport(request, response) {
    const rawBody = await readBody(request);
    let report;
    try {
        report = rawBody === "" ? {} : JSON.parse(rawBody);
    } catch {
        sendJson(request, response, 400, { error: "invalid_json" });
        return;
    }
    process.stdout.write(`${REPORT_PREFIX}${JSON.stringify(report)}\n`);
    response.writeHead(204, corsHeaders(request));
    response.end();
}

const server = createServer(async (request, response) => {
    try {
        if (request.method === "OPTIONS") {
            handlePreflight(request, response);
            return;
        }

        const url = new URL(request.url ?? "/", "http://127.0.0.1");
        if (request.method === "POST" && url.pathname === "/echo") {
            await handleEcho(request, response);
            return;
        }
        if (request.method === "GET" && url.pathname === "/stream") {
            handleStream(request, response);
            return;
        }
        if (request.method === "POST" && url.pathname === "/report") {
            await handleReport(request, response);
            return;
        }
        if (request.method === "GET" && url.pathname === "/") {
            sendJson(request, response, 200, {
                endpoints: ["POST /echo", "GET /stream", "POST /report"],
                preflights,
            });
            return;
        }
        sendJson(request, response, 404, { error: "not_found" });
    } catch (error) {
        console.error(`[probe-server] ${error instanceof Error ? error.message : String(error)}`);
        if (!response.headersSent) {
            sendJson(request, response, 500, { error: "internal_error" });
        } else {
            response.destroy();
        }
    }
});

server.on("error", (error) => {
    console.error(`[probe-server] ${error.message}`);
    process.exit(1);
});

server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    if (address === null || typeof address === "string") {
        console.error("[probe-server] failed to resolve the listening port");
        process.exit(1);
    }
    process.stdout.write(`${PORT_PREFIX}${address.port}\n`);
});

function shutdown() {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
