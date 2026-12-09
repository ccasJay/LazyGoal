import assert from "node:assert/strict";
import { test } from "node:test";

import { fact, goal, goalId, runId, withTrajectory } from "./trajectory-fixtures";

test("trajectory routes exclude abandoned facts from pages, counts, timeline and detail", async () => {
    const base = goal(6);
    const value = {
        ...base,
        state: {
            ...base.state,
            run: { ...base.state.run, excludedFactSequences: [2, 4] },
        },
    };

    await withTrajectory(
        value,
        { [runId]: [1, 2, 3, 4, 5, 6].map((sequence) => fact(sequence)) },
        async ({ app }) => {
            const page = await app.request(`/api/goals/${goalId}/trajectory?runId=${runId}`);
            assert.equal(page.status, 200);
            const pageBody = await page.json() as {
                entries: readonly { readonly sequence: number }[];
                total: number;
                committedCount: number;
            };
            assert.deepEqual(pageBody.entries.map((entry) => entry.sequence), [1, 3, 5, 6]);
            assert.equal(pageBody.total, 4);
            assert.equal(pageBody.committedCount, 4);

            const detail = await app.request(`/api/goals/${goalId}/trajectory/events/2?runId=${runId}`);
            assert.equal(detail.status, 404);

            const payload = await app.request(
                `/api/goals/${goalId}/trajectory/events/2/payload?runId=${runId}`,
            );
            assert.equal(payload.status, 404);

            const visible = await app.request(`/api/goals/${goalId}/trajectory/events/3?runId=${runId}`);
            assert.equal(visible.status, 200);

            const timeline = await app.request(
                `/api/goals/${goalId}/trajectory/timeline?runId=${runId}&bucketSize=2`,
            );
            assert.equal(timeline.status, 200);
            const timelineBody = await timeline.json() as { readonly eventCount: number };
            assert.equal(timelineBody.eventCount, 4);
        },
    );
});

test("related action detail returns only records visible at the Goal's commit boundary", async () => {
    const base = goal(3);
    const actionId = "read-file", toolId = "read_file";
    const observation = { kind: "success" as const, summary: "Read fixture", output: { text: "synthetic-record" } };
    const events = [
        fact(1, { goalId, runId, phase: "executing", eventType: "tool_started", payload: { type: "tool_started", actionId, toolId, input: { path: "a.ts" } } }),
        fact(2, { goalId, runId, phase: "executing", eventType: "tool_finished", payload: { type: "tool_finished", actionId, toolId, observation } }),
        fact(3, { goalId, runId, phase: "executing", eventType: "observation_recorded", payload: { type: "observation_recorded", actionId, observation } }),
    ];
    await withTrajectory(base, { [runId]: events }, async ({ app }) => {
        const full = await app.request(`/api/goals/${goalId}/trajectory/events/1?runId=${runId}`);
        assert.equal(full.status, 200);
        assert.match(await full.text(), /synthetic-record/);
    });
    const value = { ...base, state: { ...base.state, run: { ...base.state.run, excludedFactSequences: [2, 3] } } };
    await withTrajectory(value, { [runId]: events }, async ({ app }) => {
        const detail = await app.request(`/api/goals/${goalId}/trajectory/events/1?runId=${runId}`);
        assert.equal(detail.status, 200);
        const body = await detail.json() as { related: Record<string, unknown>; result?: unknown };
        assert.equal(body.result, undefined);
        assert.equal(body.related.toolFinished, undefined);
        assert.equal(body.related.observation, undefined);
        assert.equal((await app.request(`/api/goals/${goalId}/trajectory/events/3?runId=${runId}`)).status, 404);
    });
});
