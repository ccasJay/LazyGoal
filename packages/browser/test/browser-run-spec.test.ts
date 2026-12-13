import assert from "node:assert/strict";
import { test } from "node:test";

import { Hono } from "hono";

import { createBrowserRunSpecRoutes } from "../src/index";
import { projectBrowserGoalSessionState } from "../src/browser-projection";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, transition, type Goal, type RunSpecArtifact } from "../../runtime/src/index";

const protocols = {
    memoryProtocol: { kind: "structured" as const, version: 1 as const },
    modelContextProtocol: { kind: "trajectory-layered" as const, version: 1 as const },
    contextRetrievalProtocol: { kind: "bm25-lite" as const, version: 1 as const },
};

const content = "---\nfeature: demo\nstatus: proposed\n---\n";

function artifact(submissionId: string, feature: string): RunSpecArtifact {
    return { submissionId, feature, digest: `sha256:${"a".repeat(64)}`, bytes: Buffer.byteLength(content, "utf8") };
}

function goalWithDrafts(): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...protocols,
        promptBundleVersion: 1,
        id: "goal-1",
        intent: "整理需求",
        profile: { id: "browser-spec", systemPrompt: "", instructions: [], toolIds: [] },
        runId: "run-2",
    });
    const started = transition(created.state.run, { kind: "start" });
    if (!started.ok) throw new Error(started.error.message);
    const completed = transition(started.state, {
        kind: "decision",
        decision: { kind: "complete", summary: "完成", evidenceSequences: [] },
    });
    if (!completed.ok) throw new Error(completed.error.message);
    return {
        ...created,
        state: {
            ...created.state,
            run: { ...completed.state, specArtifact: artifact("s2", "second") },
            completedRuns: [{
                runId: "run-1",
                status: "completed",
                stepCount: 1,
                committedThroughSequence: 0,
                messageRange: { start: 0, end: 1 },
                specArtifact: artifact("s1", "first"),
            }],
        },
    };
}

test("the narrow Goal state lists committed drafts in Run order", () => {
    const state = projectBrowserGoalSessionState(goalWithDrafts());
    assert.deepEqual(state.specDrafts, [
        { runId: "run-1", runNumber: 1, feature: "first", bytes: Buffer.byteLength(content, "utf8") },
        { runId: "run-2", runNumber: 2, feature: "second", bytes: Buffer.byteLength(content, "utf8") },
    ]);
});

test("the spec draft route serves only referenced drafts with matching bytes", async () => {
    const goal = goalWithDrafts();
    const routes = new Hono();
    routes.route("/", createBrowserRunSpecRoutes(
        { restore: async (goalId) => goalId === goal.id ? goal : undefined },
        async (goalId, runId, digest) => {
            const record = runId === "run-2"
                ? goal.state.run.specArtifact
                : goal.state.completedRuns?.find((entry) => entry.runId === runId)?.specArtifact;
            assert.equal(record?.digest, digest);
            return content;
        },
    ));

    const response = await routes.request(`http://localhost/api/goals/${goal.id}/spec-drafts/run-2`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        goalId: "goal-1",
        runId: "run-2",
        feature: "second",
        content,
        bytes: Buffer.byteLength(content, "utf8"),
    });

    const archived = await routes.request(`http://localhost/api/goals/${goal.id}/spec-drafts/run-1`);
    assert.equal(archived.status, 200);

    const missing = await routes.request(`http://localhost/api/goals/${goal.id}/spec-drafts/run-3`);
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { error: "spec_draft_not_found" });
});

test("the spec draft route reports unreadable or size-mismatched drafts", async () => {
    const goal = goalWithDrafts();
    const readFailure = new Hono();
    readFailure.route("/", createBrowserRunSpecRoutes(
        { restore: async () => goal },
        async () => { throw new Error("unreadable"); },
    ));
    assert.equal((await readFailure.request("http://localhost/api/goals/goal-1/spec-drafts/run-2")).status, 500);

    const sizeMismatch = new Hono();
    sizeMismatch.route("/", createBrowserRunSpecRoutes(
        { restore: async () => goal },
        async () => "short",
    ));
    assert.equal((await sizeMismatch.request("http://localhost/api/goals/goal-1/spec-drafts/run-2")).status, 500);
});

function goalWithoutDrafts(): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...protocols,
        promptBundleVersion: 1,
        id: "goal-empty",
        intent: "整理需求",
        profile: { id: "browser-spec", systemPrompt: "", instructions: [], toolIds: [] },
        runId: "run-2",
    });
    const started = transition(created.state.run, { kind: "start" });
    if (!started.ok) throw new Error(started.error.message);
    const { completedRuns: _completedRuns, ...state } = created.state;
    return { ...created, state: { ...state, run: started.state } };
}

test("the spec draft route rejects malformed identities and missing drafts without reading content", async () => {
    const goal = goalWithoutDrafts();
    let restoreCalls = 0;
    let readCalls = 0;
    const routes = new Hono();
    routes.route("/", createBrowserRunSpecRoutes(
        {
            restore: async () => {
                restoreCalls += 1;
                return goal;
            },
        },
        async () => {
            readCalls += 1;
            return content;
        },
    ));

    const invalidGoal = await routes.request("http://localhost/api/goals/bad.id/spec-drafts/run-2");
    assert.equal(invalidGoal.status, 400);
    assert.deepEqual(await invalidGoal.json(), { error: "invalid_spec_draft_query" });
    const invalidRun = await routes.request("http://localhost/api/goals/goal-empty/spec-drafts/bad.run");
    assert.equal(invalidRun.status, 400);
    assert.deepEqual(await invalidRun.json(), { error: "invalid_spec_draft_query" });
    assert.equal(restoreCalls, 0);
    assert.equal(readCalls, 0);

    const missing = await routes.request("http://localhost/api/goals/goal-empty/spec-drafts/run-9");
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { error: "spec_draft_not_found" });
    assert.equal(restoreCalls, 1);
    assert.equal(readCalls, 0);
});
