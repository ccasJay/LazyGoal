import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const appRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const keepOpen = process.argv.includes("--keep-open");
const binaryIndex = process.argv.indexOf("--binary");
const binaryPath = binaryIndex === -1 ? null : process.argv[binaryIndex + 1];
const timeoutMs = Number(process.env.PROBE_TIMEOUT_MS ?? 15 * 60 * 1000);
const PORT_PREFIX = "PROBE_PORT=";
const REPORT_PREFIX = "PROBE_REPORT ";

function delay(ms) {
    return new Promise((resolve) => {
        const timer = setTimeout(resolve, ms);
        // Timeout guards must not keep the launcher alive after a report arrives.
        timer.unref();
    });
}

function waitForExit(child) {
    if (child.exitCode !== null || child.signalCode !== null) {
        return Promise.resolve(child.exitCode ?? child.signalCode);
    }
    return new Promise((resolve) => child.once("exit", (code, signal) => resolve(code ?? signal)));
}

function signalChild(child, signal) {
    if (child.exitCode !== null || child.signalCode !== null) return;
    if (process.platform !== "win32" && child.pid !== undefined) {
        try {
            process.kill(-child.pid, signal);
            return;
        } catch {
            // Fall back to signalling the direct child when the group is gone.
        }
    }
    child.kill(signal);
}

async function stopChild(child, signal, graceMs) {
    if (child.exitCode !== null || child.signalCode !== null) return;
    signalChild(child, signal);
    const timedOut = await Promise.race([
        waitForExit(child).then(() => false),
        delay(graceMs).then(() => true),
    ]);
    if (timedOut) {
        signalChild(child, "SIGKILL");
        await waitForExit(child);
    }
}

const probeServer = spawn(process.execPath, [join(appRoot, "scripts/probe-server.mjs")], {
    stdio: ["ignore", "pipe", "inherit"],
});

let portResolve;
let portReject;
const portReceived = new Promise((resolve, reject) => {
    portResolve = resolve;
    portReject = reject;
});

let reportResolve;
const reportReceived = new Promise((resolve) => {
    reportResolve = resolve;
});

createInterface({ input: probeServer.stdout }).on("line", (line) => {
    if (line.startsWith(PORT_PREFIX)) {
        portResolve(Number(line.slice(PORT_PREFIX.length)));
        return;
    }
    if (line.startsWith(REPORT_PREFIX)) {
        reportResolve(line.slice(REPORT_PREFIX.length));
        return;
    }
    process.stdout.write(`[probe-server] ${line}\n`);
});

probeServer.once("exit", (code) => {
    portReject(new Error(`probe server exited before reporting its port (code ${code})`));
});

let tauri = null;
let exitCode = 1;

try {
    const port = await Promise.race([
        portReceived,
        delay(15000).then(() => {
            throw new Error("timed out waiting for PROBE_PORT");
        }),
    ]);

    console.log(`[probe] echo server listening on 127.0.0.1:${port}`);

    const tauriBinary = join(appRoot, "node_modules", ".bin", "tauri");
    if (binaryPath === null && !existsSync(tauriBinary)) {
        throw new Error("the tauri CLI is not installed; run npm install in apps/desktop");
    }

    if (binaryPath !== null) {
        const appBinary = resolve(appRoot, binaryPath);
        if (!existsSync(appBinary)) {
            throw new Error(`app binary does not exist: ${appBinary}`);
        }
        tauri = spawn(appBinary, [], {
            cwd: appRoot,
            stdio: "inherit",
            detached: process.platform !== "win32",
            env: { ...process.env, LAZYGOAL_PROBE_PORT: String(port) },
        });
        console.log(`[probe] started ${appBinary}`);
    } else {
        tauri = spawn(tauriBinary, ["dev"], {
            cwd: appRoot,
            stdio: "inherit",
            detached: process.platform !== "win32",
            env: { ...process.env, LAZYGOAL_PROBE_PORT: String(port) },
        });
        console.log("[probe] started tauri dev");
    }

    const outcome = await Promise.race([
        reportReceived.then((report) => ({ kind: "report", report })),
        waitForExit(tauri).then((code) => ({ kind: "exit", code })),
        delay(timeoutMs).then(() => ({ kind: "timeout" })),
    ]);

    if (outcome.kind === "report") {
        console.log(`\nPROBE_REPORT ${outcome.report}`);
        exitCode = 0;
        if (keepOpen) {
            console.log("[probe] report received; window stays open because --keep-open is set");
            await waitForExit(tauri);
        } else {
            await stopChild(tauri, "SIGTERM", 10000);
        }
    } else if (outcome.kind === "exit") {
        console.error(`[probe] tauri dev exited before the probe reported (exit: ${outcome.code})`);
    } else {
        console.error(`[probe] timed out after ${timeoutMs}ms without a report`);
    }
} catch (error) {
    console.error(`[probe] ${error instanceof Error ? error.message : String(error)}`);
} finally {
    if (tauri !== null) {
        console.log("[probe] stopping desktop process");
        await stopChild(tauri, "SIGTERM", 10000);
    }
    console.log("[probe] stopping echo server");
    await stopChild(probeServer, "SIGTERM", 3000);
    console.log("[probe] stopped");
}

process.exitCode = exitCode;
