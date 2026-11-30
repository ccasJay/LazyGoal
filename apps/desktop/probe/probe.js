const statusElement = document.querySelector("#status");
const tableBody = document.querySelector("#results tbody");
const reportElement = document.querySelector("#report");

const cspViolations = [];
const pageErrors = [];

document.addEventListener("securitypolicyviolation", (event) => {
    cspViolations.push({
        directive: event.effectiveDirective,
        blockedURI: event.blockedURI,
        sourceFile: event.sourceFile,
        lineNumber: event.lineNumber,
    });
});

window.addEventListener("error", (event) => {
    pageErrors.push({
        kind: "error",
        message: event.message,
        source: event.filename,
        line: event.lineno,
    });
});

window.addEventListener("unhandledrejection", (event) => {
    pageErrors.push({ kind: "unhandledrejection", message: String(event.reason) });
});

function setStatus(text, tone = "pending") {
    statusElement.textContent = text;
    statusElement.className = `status ${tone === "pending" ? "" : tone}`;
}

function addRow(label, value) {
    const row = document.createElement("tr");
    const labelCell = document.createElement("th");
    labelCell.textContent = label;
    const valueCell = document.createElement("td");
    valueCell.textContent = String(value);
    row.append(labelCell, valueCell);
    tableBody.append(row);
}

function round(value) {
    return Math.round(value * 10) / 10;
}

function describeError(error) {
    if (error instanceof Error) return `${error.name}: ${error.message}`;
    return String(error);
}

function readHeaders(response) {
    const names = [
        "access-control-allow-origin",
        "access-control-allow-headers",
        "access-control-allow-methods",
        "vary",
    ];
    const snapshot = {};
    for (const name of names) snapshot[name] = response.headers.get(name);
    return snapshot;
}

async function fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

async function invokeProbeConfig() {
    const tauri = window.__TAURI__;
    if (!tauri || !tauri.core || typeof tauri.core.invoke !== "function") {
        throw new Error("window.__TAURI__.core.invoke is unavailable");
    }
    return tauri.core.invoke("probe_config");
}

async function runEcho(baseUrl) {
    const startedAt = performance.now();
    const response = await fetchWithTimeout(`${baseUrl}/echo`, {
        method: "POST",
        headers: {
            authorization: "Bearer probe-token",
            "content-type": "application/json",
        },
        body: JSON.stringify({ probe: "echo" }),
    }, 10000);
    const body = await response.json();
    return {
        status: response.status,
        ok: response.ok,
        durationMs: round(performance.now() - startedAt),
        readableHeaders: readHeaders(response),
        body,
    };
}

async function runStream(baseUrl) {
    const requestStartedAt = performance.now();
    const response = await fetchWithTimeout(`${baseUrl}/stream`, {
        headers: {
            authorization: "Bearer probe-token",
            accept: "text/event-stream",
        },
    }, 15000);
    const responseMs = round(performance.now() - requestStartedAt);
    if (!response.body) throw new Error("stream response has no body");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const startedAt = requestStartedAt;
    const chunks = [];
    const events = [];
    let firstChunkMs = null;
    let firstEventMs = null;
    let eventCount = 0;
    let bytes = 0;
    let buffer = "";
    let lastEvent = null;

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const atMs = round(performance.now() - startedAt);
        if (firstChunkMs === null) firstChunkMs = atMs;
        bytes += value.byteLength;
        chunks.push({ atMs, bytes: value.byteLength });

        buffer += decoder.decode(value, { stream: true });
        let boundary;
        while ((boundary = buffer.indexOf("\n\n")) !== -1) {
            const block = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            if (!block.startsWith("data:")) continue;

            eventCount += 1;
            if (firstEventMs === null) firstEventMs = atMs;
            try {
                lastEvent = JSON.parse(block.slice("data:".length).trim());
            } catch {
                lastEvent = null;
            }
            events.push({ atMs, seq: lastEvent ? lastEvent.seq : null });
        }
    }

    return {
        status: response.status,
        ok: response.ok,
        responseMs,
        firstChunkMs,
        firstEventMs,
        totalMs: round(performance.now() - startedAt),
        bytes,
        chunkCount: chunks.length,
        eventCount,
        chunks,
        events,
        readableHeaders: readHeaders(response),
        preflightsAtLastEvent: lastEvent ? lastEvent.preflights : null,
    };
}

function preflightSummary(preflights) {
    if (!Array.isArray(preflights) || preflights.length === 0) return "none observed";
    return preflights
        .map((entry) => `${entry.path}: origin=${entry.origin}, method=${entry.requestedMethod}, headers=${entry.requestedHeaders}`)
        .join(" | ");
}

async function deliverReport(baseUrl, report) {
    try {
        const response = await fetchWithTimeout(`${baseUrl}/report`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(report),
        }, 10000);
        addRow("report delivery", `HTTP ${response.status}`);
        return response.ok;
    } catch (error) {
        addRow("report delivery", `failed: ${describeError(error)}`);
        return false;
    }
}

async function run() {
    const report = {
        startedAt: new Date().toISOString(),
        page: {
            href: window.location.href,
            origin: window.location.origin,
            protocol: window.location.protocol,
            isSecureContext: window.isSecureContext,
            userAgent: navigator.userAgent,
        },
        config: null,
        echo: null,
        stream: null,
        cspViolations,
        pageErrors,
    };

    addRow("location.origin", report.page.origin);
    addRow("location.protocol", report.page.protocol);
    addRow("isSecureContext", report.page.isSecureContext);

    let baseUrl = null;
    try {
        const config = await invokeProbeConfig();
        report.config = config;
        addRow("probe_config.port", config.port);
        baseUrl = `http://127.0.0.1:${config.port}`;

        setStatus("Calling POST /echo with Authorization…");
        const echo = await runEcho(baseUrl);
        report.echo = echo;
        addRow("echo status", `HTTP ${echo.status} (${echo.ok ? "ok" : "not ok"})`);
        addRow("server observed Origin", echo.body.origin === null ? "null" : echo.body.origin);
        addRow("Authorization seen by server", echo.body.authorizationPresent);
        addRow("echo readable CORS headers", JSON.stringify(echo.readableHeaders));
        addRow("echo preflights", preflightSummary(echo.body.preflights));

        setStatus("Reading GET /stream…");
        const stream = await runStream(baseUrl);
        report.stream = stream;
        addRow("stream status", `HTTP ${stream.status} (${stream.ok ? "ok" : "not ok"})`);
        addRow("first chunk", `${stream.firstChunkMs} ms`);
        addRow("first SSE event", `${stream.firstEventMs} ms`);
        addRow("stream total", `${stream.totalMs} ms`);
        addRow("chunk count", stream.chunkCount);
        addRow("SSE event count", stream.eventCount);
        addRow("stream readable CORS headers", JSON.stringify(stream.readableHeaders));
        addRow("stream preflights", preflightSummary(stream.preflightsAtLastEvent));

        setStatus("Probe completed", "ok");
    } catch (error) {
        report.failure = describeError(error);
        setStatus(`Probe failed: ${report.failure}`, "error");
    }

    addRow("CSP violations", cspViolations.length);
    addRow("page errors", pageErrors.length);
    report.finishedAt = new Date().toISOString();
    reportElement.textContent = JSON.stringify(report, null, 2);

    if (baseUrl !== null) {
        await deliverReport(baseUrl, report);
    }
}

run();
