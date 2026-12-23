import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const host = fileURLToPath(new URL("./fixtures/host.mjs", import.meta.url));
const start = { kind: "start", runId: "r", task: "Append one line", model: "offline" };
const resume = { kind: "resume", runId: "r" };

function workspace(t) {
    const dir = mkdtempSync(join(tmpdir(), "execution-test-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return {
        call(input, mode, expected = 0) {
            const child = spawnSync(process.execPath, [host, dir, JSON.stringify(input), ...(mode ? [mode] : [])], {
                encoding: "utf8", cwd: dir, env: { HOME: dir },
            });
            assert.equal(child.status, expected, child.stderr);
            return expected === 0 ? JSON.parse(child.stdout) : child.stderr;
        },
        effects() {
            return existsSync(join(dir, "effects.txt")) ? readFileSync(join(dir, "effects.txt"), "utf8").trim().split("\n") : [];
        },
    };
}

test("fresh processes restore the waiting Run, read committed output, and do not execute it again", t => {
    const host = workspace(t);
    const waiting = host.call(start);
    assert.equal(waiting.position.kind, "waiting");
    assert.deepEqual(host.call(resume), waiting);
    assert.match(host.call({ ...resume, reply: { revision: waiting.revision - 1, text: "stale" } }, undefined, 1), /does not match/);
    const completed = host.call({ ...resume, reply: { revision: waiting.revision, text: "deliver" } });
    assert.deepEqual(completed.position, { kind: "completed", answer: "deliver" });
    assert.deepEqual(host.call(resume), completed);
    assert.equal(completed.runId, waiting.runId);
    assert.equal(completed.model, start.model);
    assert.equal(completed.requests, 3);
    assert.equal(completed.steps, 3);
    assert.equal(completed.history.filter(e => e.kind === "tool").length, 1);
    assert.deepEqual(host.effects(), ["r:1"]);
});

test("a crash after an external effect blocks until a matching receipt is supplied; never retries the write", t => {
    const host = workspace(t);
    host.call(start, "crash", 91);
    const unknown = host.call(resume);
    assert.equal(unknown.position.kind, "unknown");
    assert.deepEqual(host.call(resume), unknown);
    assert.equal(unknown.requests, 1);
    const waiting = host.call(resume, "verify");
    assert.equal(waiting.position.kind, "waiting");
    assert.deepEqual(waiting.history.find(e => e.kind === "tool")?.output, "appended");
    assert.deepEqual(host.effects(), ["r:1"]);
});

test("authorization belongs to the host; denial is observed without invoking the tool", t => {
    const host = workspace(t);
    const run = host.call(start, "deny");
    assert.ok(run.history.some(e => e.kind === "denied"));
    assert.deepEqual(host.effects(), []);
});

test("limits bound new decisions without dropping an admitted tool; reopening does not reset quota", t => {
    for (const [budget, reason] of [["maxSteps", "max_steps_exceeded"], ["maxRequests", "max_model_requests_exceeded"]]) {
        const host = workspace(t);
        const run = host.call({ ...start, [budget]: 1 });
        assert.deepEqual(run.position, { kind: "stopped", reason });
        assert.equal(run.requests, 1);
        assert.deepEqual(host.call(resume), run);
        assert.deepEqual(host.effects(), ["r:1"]);
    }
});

test("a failed intent commit cannot run a tool; an aborted invocation resumes the charged Run", async () => {
    const { executeSession } = await import("@lazygoal/agent-execution");
    let saved;
    let toolCalls = 0;
    let rejectClaim = true;
    const controller = new AbortController();
    const ports = {
        store: {
            exclusive: (_id, use) => use(structuredClone(saved), async value => {
                if (rejectClaim && value.position.kind === "tool" && value.position.started) throw new Error("store unavailable");
                saved = structuredClone(value);
            }),
        },
        decide: async () => saved.steps === 0 ? { kind: "tool", name: "marker", input: null } : { kind: "complete", answer: "done" },
        authorize: async () => true,
        execute: async () => { toolCalls++; controller.abort(); return "written"; },
    };
    await assert.rejects(executeSession(ports, start), /store unavailable/);
    assert.equal(toolCalls, 0);
    assert.equal(saved.position.started, false);
    rejectClaim = false;
    await assert.rejects(executeSession(ports, resume, controller.signal), { name: "AbortError" });
    assert.equal(saved.history.at(-1).kind, "tool");
    assert.equal(saved.requests, 1);
    assert.equal((await executeSession(ports, resume)).position.kind, "completed");
    assert.equal(toolCalls, 1);
});
