import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type {
    TrajectoryEventDraft,
    TrajectoryQueryContext,
} from "../../runtime/src/index";
import {
    JsonFileTrajectoryStore,
    runTrajectoryIndexPath,
} from "../src/index";

const goalId = "goal-exclusion";
const runId = "run-exclusion";

function runStarted(): TrajectoryEventDraft {
    return { goalId, runId, phase: "executing", eventType: "run_started", payload: { type: "run_started" } };
}

function runResumed(): TrajectoryEventDraft {
    return { goalId, runId, phase: "executing", eventType: "run_resumed", payload: { type: "run_resumed" } };
}

function context(
    committedThroughSequence: number,
    excludedSequences?: readonly number[],
): TrajectoryQueryContext {
    return {
        goalId,
        runId,
        committedThroughSequence,
        ...(excludedSequences === undefined ? {} : { excludedSequences }),
    };
}

async function seededStore(directory: string): Promise<JsonFileTrajectoryStore> {
    const store = new JsonFileTrajectoryStore(directory);
    for (let index = 0; index < 6; index += 1) {
        await store.append(index % 2 === 0 ? runStarted() : runResumed());
    }
    return store;
}

test("trajectory list, pagination and counts exclude abandoned facts before aggregating", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-exclusion-view-"));
    try {
        const store = await seededStore(directory);
        const excluded = [2, 4];

        const first = await store.queryPage(context(6, excluded), { limit: 2 });
        assert.deepEqual(first.entries.map((entry) => entry.sequence), [1, 3]);
        assert.equal(first.total, 4);
        assert.equal(first.committedCount, 4);
        assert.notEqual(first.nextCursor, null);

        const second = await store.queryPage(context(6, excluded), {
            limit: 2,
            cursor: first.nextCursor!,
        });
        assert.deepEqual(second.entries.map((entry) => entry.sequence), [5, 6]);
        assert.equal(second.nextCursor, null);

        const timeline = await store.queryTimeline(context(6, excluded), 2);
        assert.equal(timeline.eventCount, 4);
        assert.equal(
            timeline.buckets.reduce((total, bucket) => total + bucket.eventCount, 0),
            4,
        );

        assert.equal(await store.readDetail(context(6, excluded), 2), undefined);
        assert.equal(await store.readPayload(context(6, excluded), 2), undefined);
        assert.equal((await store.readDetail(context(6), 2))?.event.sequence, 2);

        const unexcluded = await store.queryPage(context(6), { limit: 2 });
        const reused = await store.queryPage(context(6, excluded), {
            limit: 2,
            cursor: unexcluded.nextCursor!,
        });
        // 旧游标仍按原序列位置继续，排除项只影响可见结果。
        assert.deepEqual(reused.entries.map((entry) => entry.sequence), [3, 5]);

        const oldWatermark = await store.queryPage(context(3, [5]), { limit: 10 });
        assert.deepEqual(oldWatermark.entries.map((entry) => entry.sequence), [1, 2, 3]);
        assert.equal(oldWatermark.total, 3);
        assert.equal(oldWatermark.committedCount, 3);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("rebuilding the index keeps the same exclusion semantics", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-exclusion-rebuild-"));
    try {
        const store = await seededStore(directory);
        const snapshot = async (query: JsonFileTrajectoryStore) => ({
            first: await query.queryPage(context(6, [2, 4]), { limit: 2 }),
            second: await query.queryPage(context(6, [2, 4]), {
                limit: 2,
                cursor: (await query.queryPage(context(6, [2, 4]), { limit: 2 })).nextCursor!,
            }),
            detail: await query.readDetail(context(6, [2, 4]), 4),
            timeline: await query.queryTimeline(context(6, [2, 4]), 1),
        });

        const before = await snapshot(store);
        await rm(runTrajectoryIndexPath(directory, goalId, runId));
        const rebuilt = new JsonFileTrajectoryStore(directory);
        const after = await snapshot(rebuilt);

        assert.deepEqual(after, before);
        assert.deepEqual(after.first.entries.map((entry) => entry.sequence), [1, 3]);
        assert.equal(after.detail, undefined);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("boundary reads drop excluded sequences from both committed and tail", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-exclusion-boundary-"));
    try {
        const store = await seededStore(directory);
        const result = await store.readWithBoundary(
            { goalId, runId, excludedSequences: [2, 4] },
            5,
        );

        assert.deepEqual(result.committed.map((event) => event.sequence), [1, 3, 5]);
        assert.deepEqual(result.uncommittedTail.map((event) => event.sequence), [6]);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});
