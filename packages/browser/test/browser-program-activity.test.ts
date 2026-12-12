import assert from "node:assert/strict";
import { test } from "node:test";
import type { Hono } from "hono";
import type { TrajectoryEvent, TrajectoryEventDraft, TrajectoryEventPayload } from "../../runtime/src/index";
import { browserProgramActivityDetailBinding } from "../../web-contracts/src/index";
import { readBrowserGoalActivity } from "../src/index";
import { fact, goal, goalId, runId, withTrajectory } from "./trajectory-fixtures";

function history() {
    const events: TrajectoryEvent[] = [];
    const record = (payload: TrajectoryEventPayload, meta?: Pick<TrajectoryEventDraft, "executionUnitId" | "actionId" | "programId" | "callIndex">) => {
        const sequence = events.length + 1;
        events.push(fact(sequence, { goalId, runId, phase: "executing", ...meta, eventType: payload.type, payload } as TrajectoryEventDraft));
        return sequence;
    };
    return { events, record };
}

const parent = { actionId: "parent-action", executionUnitId: "parent-unit" };
const programId = "program-1";
const program = (code: string) => ({ actionId: parent.actionId, toolId: "execute_program", input: { code } });
const read = (path: string) => ({ actionId: `${programId}:0`, toolId: "read_file", input: { path } });
const child = { actionId: read("fixture.txt").actionId, callIndex: 0, programId, executionUnitId: "parent-unit:call:0" };
const start = { type: "program_started", programId, parentActionId: parent.actionId, codeHash: "code-hash",
    workerHash: "worker-hash", nodeVersion: "v22" } as const;
const settle = { type: "program_settled", programId, parentActionId: parent.actionId, outcome: "success" } as const;

function previewUrl(origin: number, watermark: number) {
    return `/api/goals/${goalId}/trajectory/events/${origin}/program?runId=${runId}&watermark=${watermark}`;
}

async function preview(app: Hono, origin: number, watermark: number) {
    const response = await app.request(previewUrl(origin, watermark));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const decoded = browserProgramActivityDetailBinding.read(await response.json(), "strict");
    assert.ok(decoded.ok, JSON.stringify(decoded));
    return decoded.data;
}

test("program preview follows committed action and program IDs across Activity pagination", async () => {
    const { events, record } = history();
    const initial = record({ type: "action_staged", action: program("return 1;"), approvalStatus: "approved" }, parent);
    const code = "const data = await tools.read_file({ path: 'fixture.txt' });\nreturn data.kind;";
    const launched = record({ type: "tool_started", ...program(code) }, parent);
    record(start, parent);
    const call = record({ type: "action_staged", action: read("fixture.txt"), approvalStatus: "awaiting_approval" }, child);
    record({ type: "action_staged", action: { ...read("unrelated.txt"), actionId: "unrelated" }, approvalStatus: "approved" },
        { actionId: "unrelated", executionUnitId: "unrelated-unit" });
    record({ type: "action_approved", actionId: child.actionId, approvalScope: "action" },
        { actionId: child.actionId, executionUnitId: child.executionUnitId });
    record({ type: "tool_attempt_started", actionId: child.actionId, attempt: 2 }, child);
    const childLaunch = record({ type: "tool_started", ...read("fixture.txt") }, child);
    const readOutput = { kind: "success", output: { text: "SYNTHETIC_CHILD_BODY" }, summary: "Read one line" } as const;
    const finished = record({ type: "tool_finished", actionId: child.actionId, toolId: "read_file", observation: readOutput }, child);
    record({ type: "observation_recorded", actionId: child.actionId, observation: readOutput }, child);
    record(settle, parent);
    const result = { kind: "success", output: { items: 1 }, summary: "Program returned a result." } as const;
    const parentFinished = record({ type: "tool_finished", actionId: parent.actionId, toolId: "execute_program", observation: result }, parent);
    const parentObservation = record({ type: "observation_recorded", actionId: parent.actionId, observation: result }, parent);
    record({ type: "observation_recorded", actionId: parent.actionId,
        observation: { ...result, output: "UNCOMMITTED_PROGRAM_RESULT" } }, parent);

    const value = goal(parentObservation);
    await withTrajectory(value, { [runId]: events }, async ({ app, store }) => {
        const page = await readBrowserGoalActivity(goalId, { limit: 1 }, { restore: async () => value },
            q => store.readWithBoundary(q, parentObservation));
        assert.ok(page.ok);
        assert.equal(page.page.items[0]?.position.sequence, parentObservation);
        assert.equal(page.page.actionGroups[0]?.completeWithinPage, false);
        assert.doesNotMatch(JSON.stringify(page), /SYNTHETIC_CHILD_BODY|UNCOMMITTED_PROGRAM_RESULT|const data|"items":1/);

        const waiting = await preview(app, initial, call);
        assert.equal(waiting.calls?.complete, false);
        assert.equal(waiting.calls.entries[0]?.status, "waiting");
        assert.equal(waiting.result, undefined);
        const pending = await preview(app, initial, finished);
        assert.equal(pending.calls?.entries[0]?.status, "pending-result");
        assert.equal((await preview(app, initial, parentFinished)).result, undefined);

        const detail = await preview(app, parentObservation, parentObservation);
        assert.equal(detail.trajectorySequence, launched);
        assert.deepEqual(detail.code, { text: code, truncated: false });
        assert.deepEqual(detail.calls, {
            complete: true, recordedCount: 1, entries: [
                { callIndex: 0, sequence: childLaunch, toolId: "read_file", status: "completed",
                    inputSummary: "fixture.txt", summary: "Read one line", retried: true },
            ],
        });
        assert.deepEqual(detail.result, { kind: "success", preview: { text: '{\n  "items": 1\n}', truncated: false } });
        assert.doesNotMatch(JSON.stringify(detail), /SYNTHETIC_CHILD_BODY|UNCOMMITTED_PROGRAM_RESULT|unrelated.txt/);
        const openChild = await app.request(`/api/goals/${goalId}/trajectory?runId=${runId}&watermark=${parentObservation}&fromSequence=${childLaunch}&toSequence=${childLaunch}`);
        assert.equal(openChild.status, 200);
        assert.deepEqual((await openChild.json() as { entries: { callIndex?: number; parentActionId?: string }[] })
            .entries.map(entry => [entry.callIndex, entry.parentActionId]), [[0, parent.actionId]]);
        const audit = await app.request(`/api/goals/${goalId}/trajectory/events/${childLaunch}?runId=${runId}&watermark=${parentObservation}`);
        assert.equal(audit.status, 200);
        assert.match(await audit.text(), /SYNTHETIC_CHILD_BODY/);
        assert.equal((await app.request(previewUrl(childLaunch, parentObservation))).status, 404);
        assert.equal((await app.request(previewUrl(parentObservation, parentFinished))).status, 404);
        assert.equal((await app.request(previewUrl(initial, events.length))).status, 400);
        assert.equal((await app.request(previewUrl(initial, parentObservation).replace(/&watermark=\d+/u, ""))).status, 400);
        assert.equal((await app.request(previewUrl(initial, parentObservation).replace(runId, "wrong-run"))).status, 404);
    });
});

test("program preview caps returned content and call count without inferring missing child identities", async () => {
    const { events, record } = history();
    const prefix = "return null;\n// ";
    const code = prefix.padEnd(2_399, "x") + "😀 content";
    const launch = record({ type: "tool_started", ...program(code) }, parent);
    record(start, parent);
    for (const index of [3, 0, 2, 1, 4, 6, 5, 7, 8, 9]) {
        const action = { actionId: `different-format-${index}`, toolId: "read_file", input: { path: `sample-${index}.txt` } };
        const association = { actionId: action.actionId, programId, callIndex: index };
        record({ type: "action_staged", action, approvalStatus: "approved" }, association);
        record({ type: "observation_recorded", actionId: action.actionId,
            observation: { kind: "rejected", reason: "PRIVATE_CHILD_REJECTION" } }, association);
    }
    record(settle, parent);
    const end = record({ type: "observation_recorded", actionId: parent.actionId,
        observation: { kind: "success", output: "x".repeat(2_000), summary: "Program returned a result." } }, parent);
    await withTrajectory(goal(end), { [runId]: events }, async ({ app }) => {
        const detail = await preview(app, launch, end);
        assert.equal(detail.code?.text, code.slice(0, 2_399));
        assert.equal(detail.code?.truncated, true);
        assert.ok(detail.result?.kind === "success");
        assert.equal(detail.result.preview.text.length, 1_200);
        assert.equal(detail.result.preview.truncated, true);
        assert.equal(detail.calls?.complete, true);
        assert.equal(detail.calls.recordedCount, 10);
        assert.deepEqual(detail.calls.entries.map(row => row.callIndex), [0, 1, 2, 3, 4, 5, 6, 7]);
        assert.ok(detail.calls.entries.every(row => row.status === "rejected"));
        assert.doesNotMatch(JSON.stringify(detail), /PRIVATE_CHILD_REJECTION/);
        assert.ok(Buffer.byteLength(JSON.stringify(detail)) < 5_000);
    });
});

test("program failure reasons are allowlisted and legacy or abandoned evidence is not guessed", async () => {
    const { events, record } = history();
    const launch = record({ type: "tool_started", ...program("return undefined;") }, parent);
    const declared = record(start, parent);
    record({ ...settle, outcome: "failure" }, parent);
    const end = record({ type: "observation_recorded", actionId: parent.actionId,
        observation: { kind: "failure", code: "PTC_INVALID_RETURN", message: "PRIVATE_EXCEPTION", retryable: false } }, parent);
    const base = goal(end);
    await withTrajectory(base, { [runId]: events }, async ({ app, store }) => {
        const activity = await readBrowserGoalActivity(goalId, {}, { restore: async () => base },
            q => store.readWithBoundary(q, end));
        assert.ok(activity.ok);
        assert.doesNotMatch(JSON.stringify(activity.page), /PRIVATE_EXCEPTION/);
        assert.match(JSON.stringify(activity.page), /did not return a JSON-safe value/);
        const detail = await preview(app, launch, end);
        assert.deepEqual(detail.result, { kind: "failure", code: "PTC_INVALID_RETURN", message: "The program did not return a JSON-safe value." });
        assert.deepEqual(detail.calls, { complete: true, recordedCount: 0, entries: [] });
        assert.doesNotMatch(JSON.stringify(detail), /PRIVATE_EXCEPTION/);
    });
    const excluded = { ...base, state: { ...base.state, run: { ...base.state.run, excludedFactSequences: [declared, end] } } };
    await withTrajectory(excluded, { [runId]: events }, async ({ app }) => {
        const detail = await preview(app, launch, end);
        assert.equal(detail.calls, undefined);
        assert.equal(detail.result, undefined);
        assert.equal((await app.request(previewUrl(declared, end))).status, 404);
    });

    const observation = { kind: "failure", code: "PRIVATE_UNKNOWN_CODE", message: "PRIVATE_UNKNOWN_MESSAGE", retryable: false } as const;
    const oldEvents = [events[0]!, fact(2, { goalId, runId, phase: "executing", ...parent,
        eventType: "observation_recorded", payload: { type: "observation_recorded", actionId: parent.actionId, observation } })];
    await withTrajectory(goal(2), { [runId]: oldEvents }, async ({ app }) => {
        const detail = await preview(app, launch, 2);
        assert.deepEqual(detail.result, { kind: "failure", message: "No specific failure reason was recorded." });
        assert.equal(detail.calls, undefined);
        assert.doesNotMatch(JSON.stringify(detail), /PRIVATE_UNKNOWN/);
    });
});
