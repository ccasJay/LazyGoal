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
