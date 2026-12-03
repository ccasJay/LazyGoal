import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, type Goal } from "../../runtime/src/index";
import {
    GoalSnapshotProtocolError,
    goalCatalogSummaryPath,
    goalDirectory,
    goalSnapshotPath,
    goalSnapshotCodec,
    JsonFileGoalStore,
} from "../src/index";

function goalWithId(id: string): Goal {
    const goal = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
        id,
        runId: `run-${id}`,
        intent: `intent-${id}`,
        promptBundleVersion: 1,
        profile: { id: "profile", systemPrompt: "system", instructions: [], toolIds: [] },
    });
    return {
        ...goal,
        state: {
            ...goal.state,
            workflow: { phase: "executing" },
            run: {
                ...goal.state.run,
                status: "running",
                committedThroughSequence: 3,
            },
        },
    };
}

function summaryPath(directory: string, id: string): string {
    return goalCatalogSummaryPath(directory, id);
}

function snapshotPath(directory: string, id: string): string {
    return goalSnapshotPath(directory, id);
}

test("saving a snapshot writes a derived catalog summary with the snapshot fingerprint", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-catalog-summary-"));
    try {
        const store = new JsonFileGoalStore(directory);
        const goal = goalWithId("goal-1");
        await store.save(goal);

        const summary = JSON.parse(await readFile(summaryPath(directory, goal.id), "utf8")) as Record<string, unknown>;
        const stats = await stat(snapshotPath(directory, goal.id));

        assert.equal(summary.schemaVersion, 2);
        assert.equal(summary.goalId, goal.id);
        assert.equal(summary.runId, goal.state.run.id);
        assert.equal(summary.intent, goal.definition.intent);
        assert.equal(summary.workflowPhase, "executing");
        assert.equal(summary.runStatus, "running");
        assert.equal(summary.committedThroughSequence, 3);
        assert.equal(summary.commitRevision, goal.state.commitRevision ?? 0);
        assert.equal(summary.snapshotMtimeMs, stats.mtimeMs);
        assert.equal(summary.snapshotSize, stats.size);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});


test("listHistory reads catalog summaries without opening snapshots", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-catalog-summary-"));
    try {
        const reads: string[] = [];
        const store = new JsonFileGoalStore(directory, {
            readFile: (async (path: Parameters<typeof readFile>[0], options?: Parameters<typeof readFile>[1]) => {
                reads.push(String(path));
                return options === undefined ? readFile(path) : readFile(path, options);
            }) as typeof readFile,
        });
        await store.save(goalWithId("goal-1"));
        await store.save(goalWithId("goal-2"));

        reads.length = 0;
        const scan = await store.listHistory();

        assert.deepEqual(scan.entries.map((entry) => entry.goalId).sort(), ["goal-1", "goal-2"]);
        const summaryName = join("indexes", "summary.json");
        assert.deepEqual(
            reads.filter((path) => !path.endsWith(summaryName)),
            [],
        );
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("listHistory rebuilds a missing, corrupt or fingerprint-mismatched summary", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-catalog-summary-"));
    try {
        const store = new JsonFileGoalStore(directory);
        const first = goalWithId("goal-1");
        const second = goalWithId("goal-2");
        await store.save(first);
        await store.save(second);

        await rm(summaryPath(directory, first.id));
        await writeFile(summaryPath(directory, second.id), "{");

        const rebuilt = await store.listHistory();
        assert.equal(
            rebuilt.entries.find((entry) => entry.goalId === first.id)?.intent,
            first.definition.intent,
        );
        assert.equal(
            rebuilt.entries.find((entry) => entry.goalId === second.id)?.intent,
            second.definition.intent,
        );
        assert.equal(
            (JSON.parse(await readFile(summaryPath(directory, first.id), "utf8")) as { goalId: string }).goalId,
            first.id,
        );

        const tampered = JSON.parse(await readFile(summaryPath(directory, second.id), "utf8")) as Record<string, unknown>;
        tampered.snapshotSize = 0;
        await writeFile(summaryPath(directory, second.id), JSON.stringify(tampered));

        const corrected = await store.listHistory();
        assert.equal(
            corrected.entries.find((entry) => entry.goalId === second.id)?.intent,
            second.definition.intent,
        );
        assert.notEqual(
            (JSON.parse(await readFile(summaryPath(directory, second.id), "utf8")) as { snapshotSize: number }).snapshotSize,
            0,
        );
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});


test("listHistory reconciles the snapshot directory and keeps unreadable counts", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-catalog-summary-"));
    try {
        const store = new JsonFileGoalStore(directory);
        const saved = goalWithId("goal-saved");
        const external = goalWithId("goal-external");
        await store.save(saved);
        await mkdir(goalDirectory(directory, external.id), { recursive: true });
        await writeFile(
            snapshotPath(directory, external.id),
            `${JSON.stringify(goalSnapshotCodec.encode(external))}\n`,
        );
        await mkdir(goalDirectory(directory, "goal-bad"), { recursive: true });
        await writeFile(snapshotPath(directory, "goal-bad"), "{");

        const scan = await store.listHistory();

        assert.deepEqual(scan.entries.map((entry) => entry.goalId).sort(), [external.id, saved.id]);
        assert.equal(scan.unreadableCount, 1);
        assert.equal(
            (JSON.parse(await readFile(summaryPath(directory, external.id), "utf8")) as { goalId: string }).goalId,
            external.id,
        );
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("listHistory ignores a catalog summary whose snapshot no longer exists", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-catalog-summary-"));
    try {
        const store = new JsonFileGoalStore(directory);
        const goal = goalWithId("goal-1");
        await store.save(goal);
        await rm(snapshotPath(directory, goal.id));

        const scan = await store.listHistory();

        assert.deepEqual(scan.entries, []);
        assert.equal(scan.unreadableCount, 0);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test("a catalog summary write failure does not fail the completed snapshot save", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-catalog-summary-"));
    try {
        const store = new JsonFileGoalStore(directory, {
            mkdir: (async (path: Parameters<typeof mkdir>[0], options?: Parameters<typeof mkdir>[1]) => {
                if (String(path).endsWith("indexes")) throw new Error("catalog denied");
                return mkdir(path, options);
            }) as typeof mkdir,
        });
        const goal = goalWithId("goal-1");

        await store.save(goal);

        assert.equal((await store.restore(goal.id))?.id, goal.id);
        await assert.rejects(readFile(summaryPath(directory, goal.id)), { code: "ENOENT" });
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});
test("listHistory invalidates an older catalog summary and counts a legacy Plan snapshot as unreadable", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-catalog-summary-"));
    try {
        const store = new JsonFileGoalStore(directory);
        const goal = goalWithId("goal-legacy-plan");
        await store.save(goal);

        const snapshotFile = snapshotPath(directory, goal.id);
        const snapshot = JSON.parse(await readFile(snapshotFile, "utf8")) as {
            state: { run: Record<string, unknown> };
        };
        snapshot.state.run.mode = "plan";
        await writeFile(snapshotFile, `${JSON.stringify(snapshot)}\n`);

        const stats = await stat(snapshotFile);
        const summaryFile = summaryPath(directory, goal.id);
        const summary = JSON.parse(await readFile(summaryFile, "utf8")) as Record<string, unknown>;
        summary.schemaVersion = 1;
        summary.snapshotMtimeMs = stats.mtimeMs;
        summary.snapshotSize = stats.size;
        await writeFile(summaryFile, JSON.stringify(summary));

        const scan = await store.listHistory();

        assert.deepEqual(scan.entries, []);
        assert.equal(scan.unreadableCount, 1);
        assert.equal(
            (JSON.parse(await readFile(summaryFile, "utf8")) as { schemaVersion: number }).schemaVersion,
            1,
        );
        await assert.rejects(
            () => store.listResumable(),
            (error: unknown) => error instanceof GoalSnapshotProtocolError
                && error.cause instanceof Error
                && error.cause.message.includes("Plan Mode state is no longer supported"),
        );
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});
