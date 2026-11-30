import test from "node:test";
import assert from "node:assert/strict";
import { fork, type ChildProcess } from "node:child_process";
import { PassThrough, Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import {
    MAX_SIDECAR_LINE_LENGTH,
    SIDECAR_CLOSED_LINE,
    SIDECAR_READY_PREFIX,
    parseSidecarCommand,
    readSidecarLines,
    runDesktopSidecar,
} from "../src/desktop-sidecar";

const TOKEN = "A".repeat(43);

function collectLines(stream: NodeJS.ReadableStream) {
    const lines: string[] = [];
    const waiters: { readonly prefix: string; readonly resolve: (line: string) => void }[] = [];
    let buffer = "";
    stream.setEncoding("utf8");
    stream.on("data", (chunk: string) => {
        buffer += chunk;
        for (;;) {
            const newline = buffer.indexOf("\n");
            if (newline < 0) break;
            const line = buffer.slice(0, newline);
            buffer = buffer.slice(newline + 1);
            lines.push(line);
            for (const waiter of [...waiters]) {
                if (!line.startsWith(waiter.prefix)) continue;
                waiters.splice(waiters.indexOf(waiter), 1);
                waiter.resolve(line);
            }
        }
    });
    return {
        lines,
        waitFor(prefix: string): Promise<string> {
            const existing = lines.find((line) => line.startsWith(prefix));
            if (existing !== undefined) return Promise.resolve(existing);
            return new Promise((resolve) => { waiters.push({ prefix, resolve }); });
        },
    };
}

function collectText(stream: NodeJS.ReadableStream): () => string {
    let text = "";
    stream.setEncoding("utf8");
    stream.on("data", (chunk: string) => { text += chunk; });
    return () => text;
}

async function startSidecar(
    overrides: { readonly shutdown?: Promise<void> } = {},
) {
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const output = collectLines(stdout);
    const errors = collectText(stderr);
    const running = runDesktopSidecar({
        stdin,
        stdout,
        stderr,
        env: {},
        ...overrides,
    });
    return { stdin, stdout, stderr, output, errors, running };
}

test("sidecar protocol parser accepts start and shutdown commands", () => {
    assert.deepEqual(parseSidecarCommand(JSON.stringify({ kind: "start", protocol: 1, token: TOKEN })), {
        ok: true,
        command: { kind: "start", protocol: 1, token: TOKEN },
    });
    assert.deepEqual(parseSidecarCommand(JSON.stringify({ kind: "shutdown" })), {
        ok: true,
        command: { kind: "shutdown" },
    });
});

test("sidecar protocol parser rejects malformed commands", () => {
    assert.deepEqual(parseSidecarCommand("{"), { ok: false, reason: "invalid_json" });
    assert.deepEqual(parseSidecarCommand(JSON.stringify({ kind: "start", protocol: 2, token: TOKEN })), {
        ok: false,
        reason: "unsupported_protocol",
    });
    assert.deepEqual(parseSidecarCommand(JSON.stringify({ kind: "start", protocol: 1, token: "short" })), {
        ok: false,
        reason: "invalid_token",
    });
    assert.deepEqual(parseSidecarCommand(JSON.stringify({ kind: "resize" })), {
        ok: false,
        reason: "unknown_command",
    });
});

test("sidecar line reader handles split chunks, CRLF, and a final line", async () => {
    const lines: string[] = [];
    for await (const line of readSidecarLines(Readable.from([`{"a":1}\r`, "\nsecond\nthird"]))) {
        lines.push(line);
    }
    assert.deepEqual(lines, ['{"a":1}', "second", "third"]);
});

test("sidecar line reader rejects an unterminated oversized line", async () => {
    await assert.rejects(async () => {
        for await (const _line of readSidecarLines(Readable.from(["x".repeat(MAX_SIDECAR_LINE_LENGTH + 1)]))) {
            // Consume the generator so the bound is enforced.
        }
    }, /too long/);
});

test("sidecar reports READY and CLOSED around a real loopback service", { timeout: 15_000 }, async () => {
    const { stdin, output, errors, running } = await startSidecar();
    stdin.write(`${JSON.stringify({ kind: "start", protocol: 1, token: TOKEN })}\n`);
    const readyLine = await output.waitFor(SIDECAR_READY_PREFIX);
    const ready = JSON.parse(readyLine.slice(SIDECAR_READY_PREFIX.length)) as {
        readonly protocol: number;
        readonly port: number;
        readonly pid: number;
    };
    assert.equal(ready.protocol, 1);
    assert.equal(ready.pid, process.pid);

    const origin = `http://127.0.0.1:${ready.port}`;
    assert.equal((await fetch(`${origin}/api/projects`)).status, 401);
    assert.equal((await fetch(`${origin}/api/projects`, {
        headers: { authorization: `Bearer ${TOKEN}` },
    })).status, 200);

    stdin.write(`${JSON.stringify({ kind: "shutdown" })}\n`);
    assert.equal(await running, 0);
    assert.ok(output.lines.includes(SIDECAR_CLOSED_LINE));
    await assert.rejects(fetch(`${origin}/api/projects`));
    assert.equal(errors(), "");
});

test("sidecar closes when stdin ends", { timeout: 15_000 }, async () => {
    const { stdin, output, running } = await startSidecar();
    stdin.write(`${JSON.stringify({ kind: "start", protocol: 1, token: TOKEN })}\n`);
    await output.waitFor(SIDECAR_READY_PREFIX);
    stdin.end();
    assert.equal(await running, 0);
    assert.ok(output.lines.includes(SIDECAR_CLOSED_LINE));
});

test("sidecar refuses to start when shutdown arrives first", { timeout: 15_000 }, async () => {
    const { stdin, output, errors, running } = await startSidecar();
    stdin.write(`${JSON.stringify({ kind: "shutdown" })}\n`);
    assert.equal(await running, 1);
    assert.equal(output.lines.some((line) => line.startsWith(SIDECAR_READY_PREFIX)), false);
    assert.equal(output.lines.includes(SIDECAR_CLOSED_LINE), false);
    assert.match(errors(), /must precede/);
});

test("sidecar suppresses READY when the process shutdown arrives before startup", { timeout: 15_000 }, async () => {
    const shutdown = Promise.withResolvers<void>();
    const { output, running } = await startSidecar({ shutdown: shutdown.promise });
    shutdown.resolve();
    assert.equal(await running, 1);
    assert.equal(output.lines.some((line) => line.startsWith(SIDECAR_READY_PREFIX)), false);
    assert.equal(output.lines.includes(SIDECAR_CLOSED_LINE), false);
});

test("sidecar rejects an invalid token without writing READY or echoing it", { timeout: 15_000 }, async () => {
    const { stdin, output, errors, running } = await startSidecar();
    stdin.write(`${JSON.stringify({ kind: "start", protocol: 1, token: "short-secret" })}\n`);
    assert.equal(await running, 1);
    assert.equal(output.lines.length, 0);
    assert.match(errors(), /invalid_token/);
    assert.equal(errors().includes("short-secret"), false);
});

test("sidecar entry closes on SIGTERM and reports CLOSED", { timeout: 20_000 }, async () => {
    const entry = fileURLToPath(new URL("../src/desktop-sidecar-entry.ts", import.meta.url));
    const child = fork(entry, [], { silent: true, execArgv: process.execArgv });
    assert.ok(child.stdout !== null);
    assert.ok(child.stdin !== null);
    const output = collectLines(child.stdout);
    const exited = new Promise<number | null>((resolve, reject) => {
        child.once("exit", (code) => resolve(code));
        child.once("error", reject);
    });
    try {
        child.stdin.write(`${JSON.stringify({ kind: "start", protocol: 1, token: TOKEN })}\n`);
        await output.waitFor(SIDECAR_READY_PREFIX);
        child.kill("SIGTERM");
        assert.equal(await exited, 0);
        assert.ok(output.lines.includes(SIDECAR_CLOSED_LINE));
    } finally {
        if (child.exitCode === null) child.kill("SIGKILL");
        child.stdin.destroy();
    }
});
