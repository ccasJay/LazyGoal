import assert from "node:assert/strict";
import {
    appendFile,
    mkdir,
    mkdtemp,
    open,
    readFile,
    readdir,
    rm,
    writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { TrajectoryEventDraft } from "../../runtime/src/index";
import {
    JsonFileTrajectoryStore,
    runDirectory,
    runTrajectorySegmentPath,
} from "../src/index";
import {
    TrajectoryProtocolError,
} from "../../runtime/src/index";

function draft(
    eventType: TrajectoryEventDraft["eventType"],
    payload: TrajectoryEventDraft["payload"],
    input: Partial<Extract<TrajectoryEventDraft, { eventType: typeof eventType }>> = {},
): TrajectoryEventDraft {
    return {
        goalId: "goal-1",
        runId: "run-1",
        phase: "executing",
        eventType,
        payload,
        ...input,
    } as TrajectoryEventDraft;
}

async function withStore(
    callback: (store: JsonFileTrajectoryStore, directory: string) => Promise<void>,
): Promise<void> {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-trajectory-"));

    try {
        await callback(new JsonFileTrajectoryStore(directory), directory);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
}

test("JsonFileTrajectoryStore appends ordered JSONL events across instances", async () => {
    await withStore(async (store, directory) => {
        const started = await store.append(
            draft("run_started", { type: "run_started" }),
        );
        const toolStarted = await store.append(
            draft(
                "tool_started",
                {
                    type: "tool_started",
                    actionId: "action-1",
                    toolId: "read_file",
                    input: { path: "README.md" },
                },
                { actionId: "action-1" },
            ),
        );
        const restoredStore = new JsonFileTrajectoryStore(directory);
        const finished = await restoredStore.append(
            draft(
                "tool_finished",
                {
                    type: "tool_finished",
                    actionId: "action-1",
                    toolId: "read_file",
                    observation: {
                        kind: "success",
                        output: { content: "ok" },
                        summary: "读取成功",
                    },
                },
                { actionId: "action-1" },
            ),
        );

        assert.deepEqual(
            [started.sequence, toolStarted.sequence, finished.sequence],
            [1, 2, 3],
        );
        assert.deepEqual(
            (await restoredStore.read({ goalId: "goal-1", runId: "run-1" }))
                .map((event) => event.eventType),
            ["run_started", "tool_started", "tool_finished"],
        );

        const goalFiles = await readdir(directory);
        assert.deepEqual(goalFiles.length, 1);
        const goalDirectoryName = goalFiles[0];
        assert.ok(goalDirectoryName !== undefined);
        const encodedRun = Buffer.from("run-1", "utf8").toString("base64url");
        assert.deepEqual(await readdir(join(directory, goalDirectoryName)), ["runs"]);
        assert.deepEqual(
            await readdir(join(directory, goalDirectoryName, "runs")),
            [encodedRun],
        );
        const trajectoryPath = runTrajectorySegmentPath(directory, "goal-1", "run-1", 0);
        assert.ok(trajectoryPath.endsWith(join(goalDirectoryName, "runs", encodedRun, "trajectory.jsonl")));
        assert.equal(
            (await readFile(trajectoryPath, "utf8"))
                .trim()
                .split("\n").length,
            3,
        );
    });
});

test("JsonFileTrajectoryStore retries a temporary append error only after confirming the event is absent", async () => {
    await withStore(async (_store, directory) => {
        let attempts = 0;
        const retrying = new JsonFileTrajectoryStore(directory, {
            appendFile: async (path, data, options) => {
                attempts += 1;
                if (attempts === 1) {
                    const error = Object.assign(new Error("busy before write"), { code: "EBUSY" });
                    throw error;
                }
                await appendFile(path, data, options);
            },
        });

        const event = await retrying.append(draft("run_started", { type: "run_started" }));

        assert.equal(attempts, 2);
        assert.deepEqual(await retrying.read({ goalId: "goal-1", runId: "run-1" }), [event]);
    });
});

test("JsonFileTrajectoryStore recognizes a complete append whose call reported a temporary error", async () => {
    await withStore(async (_store, directory) => {
        let attempts = 0;
        const uncertain = new JsonFileTrajectoryStore(directory, {
            appendFile: async (path, data, options) => {
                attempts += 1;
                await appendFile(path, data, options);
                if (attempts === 1) {
                    throw Object.assign(new Error("busy after write"), { code: "EAGAIN" });
                }
            },
        });

        const event = await uncertain.append(draft("run_started", { type: "run_started" }));

        assert.equal(attempts, 1);
        assert.deepEqual(await uncertain.read({ goalId: "goal-1", runId: "run-1" }), [event]);
    });
});

test("JsonFileTrajectoryStore verifies synchronous PTC reservation writes before retrying", async () => {
    await withStore(async (_store, directory) => {
        let syncCalls = 0;
        const durable = new JsonFileTrajectoryStore(directory, {
            open: async (path, flags, mode) => {
                const handle = await open(path, flags, mode);
                if (flags === "a") {
                    const sync = handle.sync.bind(handle);
                    Object.defineProperty(handle, "sync", {
                        configurable: true,
                        value: async () => {
                            await sync();
                            syncCalls += 1;
                            if (syncCalls === 1) {
                                throw Object.assign(new Error("sync result unknown"), { code: "EBUSY" });
                            }
                        },
                    });
                }
                return handle;
            },
        });

        const event = await durable.append(draft("program_time_reserved", {
            type: "program_time_reserved",
            programId: "program-1",
            sliceIndex: 0,
            milliseconds: 1000,
        }));

        assert.equal(syncCalls, 1);
        assert.deepEqual(await durable.read({ goalId: "goal-1", runId: "run-1" }), [event]);
    });
});

test("JsonFileTrajectoryStore recovers an incomplete tail without replaying the uncertain append", async () => {
    await withStore(async (_store, directory) => {
        const partial = new JsonFileTrajectoryStore(directory, {
            appendFile: async (path, data, options) => {
                if (typeof data !== "string") throw new Error("Expected a JSONL string write");
                await appendFile(path, data.slice(0, -3), options);
                throw Object.assign(new Error("busy after partial write"), { code: "EBUSY" });
            },
        });

        await assert.rejects(
            () => partial.append(draft("run_started", { type: "run_started" })),
            (error: unknown) => error instanceof TrajectoryProtocolError,
        );
        assert.deepEqual(
            await partial.read({ goalId: "goal-1", runId: "run-1" }),
            [],
        );

        const recovered = new JsonFileTrajectoryStore(directory);
        const next = await recovered.append(
            draft("run_started", { type: "run_started" }),
        );
        assert.equal(next.sequence, 1);
        assert.deepEqual(
            (await recovered.read({ goalId: "goal-1", runId: "run-1" }))
                .map((event) => event.sequence),
            [1],
        );
    });
});

test("JsonFileTrajectoryStore does not retry a non-transient filesystem error", async () => {
    await withStore(async (_store, directory) => {
        let attempts = 0;
        const denied = new JsonFileTrajectoryStore(directory, {
            appendFile: async () => {
                attempts += 1;
                throw Object.assign(new Error("permission denied"), { code: "EACCES" });
            },
        });

        await assert.rejects(
            () => denied.append(draft("run_started", { type: "run_started" })),
            (error: unknown) => error instanceof Error && (error as NodeJS.ErrnoException).code === "EACCES",
        );
        assert.equal(attempts, 1);
    });
});

test("JsonFileTrajectoryStore caps confirmed-no-write retries at three attempts", async () => {
    await withStore(async (_store, directory) => {
        let attempts = 0;
        const unavailable = new JsonFileTrajectoryStore(directory, {
            appendFile: async () => {
                attempts += 1;
                throw Object.assign(new Error("interrupted"), { code: "EINTR" });
            },
        });

        await assert.rejects(
            () => unavailable.append(draft("run_started", { type: "run_started" })),
            (error: unknown) => error instanceof Error && (error as NodeJS.ErrnoException).code === "EINTR",
        );
        assert.equal(attempts, 3);
        assert.deepEqual(await unavailable.read({ goalId: "goal-1", runId: "run-1" }), []);
    });
});

test("JsonFileTrajectoryStore serializes concurrent appends and preserves immutable events", async () => {
    await withStore(async (store) => {
        const events = await Promise.all([
            store.append(draft("run_started", { type: "run_started" })),
            store.append(draft("run_resumed", { type: "run_resumed" })),
            store.append(draft("run_waiting", { type: "run_waiting", reason: "等待输入" })),
        ]);

        assert.deepEqual(events.map((event) => event.sequence), [1, 2, 3]);
        assert.equal(Object.isFrozen(events[0]), true);
        assert.equal(Object.isFrozen(events[0].payload), true);
        assert.throws(() => {
            (events[0] as { sequence: number }).sequence = 99;
        }, TypeError);
    });
});

test("JsonFileTrajectoryStore restarts sequence continuation via tail scan", async () => {
    await withStore(async (store, directory) => {
        await store.append(draft("run_started", { type: "run_started" }));
        await store.append(
            draft("run_waiting", { type: "run_waiting", reason: "等待输入" }),
        );

        // 新实例没有序号缓存,续接序号只能来自尾部扫描。
        const restarted = new JsonFileTrajectoryStore(directory);
        const resumed = await restarted.append(
            draft("run_resumed", { type: "run_resumed" }),
        );

        assert.equal(resumed.sequence, 3);
        assert.deepEqual(
            (await restarted.read({ goalId: "goal-1", runId: "run-1" }))
                .map((event) => event.sequence),
            [1, 2, 3],
        );
    });
});

test("JsonFileTrajectoryStore continues sequence when the last line lacks a trailing newline", async () => {
    await withStore(async (store, directory) => {
        const first = await store.append(
            draft("run_started", { type: "run_started" }),
        );
        const second = await store.append(
            draft("run_waiting", { type: "run_waiting", reason: "等待输入" }),
        );
        const filePath = runTrajectorySegmentPath(directory, "goal-1", "run-1", 0);
        const content = await readFile(filePath, "utf8");
        await writeFile(filePath, content.endsWith("\n") ? content.slice(0, -1) : content, "utf8");

        const restarted = new JsonFileTrajectoryStore(directory);
        const third = await restarted.append(
            draft("run_resumed", { type: "run_resumed" }),
        );

        assert.equal(third.sequence, 3);
        assert.deepEqual(
            (await restarted.read({ goalId: "goal-1", runId: "run-1" }))
                .map((event) => event.sequence),
            [first.sequence, second.sequence, third.sequence],
        );
    });
});

test("JsonFileTrajectoryStore rejects appends when the tail line identity mismatches", async () => {
    await withStore(async (store, directory) => {
        const first = await store.append(
            draft("run_started", { type: "run_started" }),
        );
        const filePath = runTrajectorySegmentPath(directory, "goal-1", "run-1", 0);
        await appendFile(
            filePath,
            `${JSON.stringify({ ...first, eventId: "event-2", sequence: 2, runId: "run-other" })}\n`,
            "utf8",
        );

        const restarted = new JsonFileTrajectoryStore(directory);

        await assert.rejects(
            () => restarted.append(draft("run_resumed", { type: "run_resumed" })),
            (error: unknown) => error instanceof TrajectoryProtocolError,
        );
    });
});

test("TrajectoryStore classifies the tail from the Snapshot boundary instead of marker position", async () => {
    await withStore(async (store) => {
        await store.append(draft("run_started", { type: "run_started" }));
        await store.append(
            draft(
                "state_committed",
                { type: "state_committed", committedThroughSequence: 1 },
            ),
        );
        await store.append(
            draft("run_waiting", { type: "run_waiting", reason: "等待输入" }),
        );

        const result = await store.readWithBoundary(
            { goalId: "goal-1", runId: "run-1" },
            1,
        );

        assert.deepEqual(
            result.committed.map((event) => event.sequence),
            [1],
        );
        assert.deepEqual(
            result.uncommittedTail.map((event) => event.sequence),
            [2, 3],
        );
        const firstTailEvent = result.uncommittedTail[0];
        assert.ok(firstTailEvent !== undefined);
        assert.equal(firstTailEvent.eventType, "state_committed");
    });
});

test("TrajectoryStore keeps only the latest terminal type and hides superseded facts", async () => {
    await withStore(async (store) => {
        await store.append(draft("run_completed", { type: "run_completed", summary: "done" }));
        await store.append(draft("run_cancelled", { type: "run_cancelled", reason: "user_interrupt" }));

        const result = await store.readWithBoundary(
            { goalId: "goal-1", runId: "run-1" },
            2,
        );

        assert.deepEqual(
            result.committed.map((event) => [event.eventType, event.sequence]),
            [["run_cancelled", 2]],
        );
        assert.deepEqual(result.uncommittedTail, []);
        assert.equal(
            (await store.read({ goalId: "goal-1", runId: "run-1" }))
                .filter((event) => event.eventType === "run_completed").length,
            1,
        );
    });
});

test("JsonFileTrajectoryStore keeps committed/tail classification across cache and tail-scan appends", async () => {
    await withStore(async (store, directory) => {
        await store.append(draft("run_started", { type: "run_started" }));
        await store.append(
            draft(
                "state_committed",
                { type: "state_committed", committedThroughSequence: 1 },
            ),
        );

        const restarted = new JsonFileTrajectoryStore(directory);
        await restarted.append(
            draft("run_waiting", { type: "run_waiting", reason: "等待输入" }),
        );

        const result = await restarted.readWithBoundary(
            { goalId: "goal-1", runId: "run-1" },
            1,
        );

        assert.deepEqual(
            result.committed.map((event) => event.sequence),
            [1],
        );
        assert.deepEqual(
            result.uncommittedTail.map((event) => event.sequence),
            [2, 3],
        );
    });
});

test("JsonFileTrajectoryStore returns an empty result for a missing or empty file", async () => {
    await withStore(async (store, directory) => {
        assert.deepEqual(
            await store.read({ goalId: "missing", runId: "run-1" }),
            [],
        );

        await mkdir(runDirectory(directory, "goal-1", "run-1"), { recursive: true });
        await writeFile(
            runTrajectorySegmentPath(directory, "goal-1", "run-1", 0),
            "\n",
            "utf8",
        );

        assert.deepEqual(
            await store.read({ goalId: "goal-1", runId: "run-1" }),
            [],
        );
    });
});

test("JsonFileTrajectoryStore rejects unsafe queries and malformed or non-monotonic JSONL", async () => {
    await withStore(async (store, directory) => {
        await assert.rejects(
            () => store.read({ goalId: "", runId: "run-1" }),
            (error: unknown) => error instanceof TrajectoryProtocolError,
        );
        await assert.rejects(
            () => store.read({
                goalId: "goal-1",
                runId: "run-1",
                fromSequence: 3,
                toSequence: 2,
            }),
            (error: unknown) => error instanceof TrajectoryProtocolError,
        );

        const filePath = runTrajectorySegmentPath(directory, "goal-1", "run-1", 0);
        await mkdir(runDirectory(directory, "goal-1", "run-1"), { recursive: true });
        await writeFile(filePath, "not-json\n", "utf8");

        await assert.rejects(
            () => store.read({ goalId: "goal-1", runId: "run-1" }),
            (error: unknown) => error instanceof TrajectoryProtocolError,
        );

        await rm(filePath);
        const valid = await new JsonFileTrajectoryStore(directory).append(
            draft("run_started", { type: "run_started" }),
        );
        await writeFile(
            filePath,
            `${JSON.stringify(valid)}\n${JSON.stringify({ ...valid, eventId: "event-2", sequence: 1 })}\n`,
            "utf8",
        );

        await assert.rejects(
            () => store.read({ goalId: "goal-1", runId: "run-1" }),
            (error: unknown) => error instanceof TrajectoryProtocolError,
        );
    });
});

test("memory_patch feedback survives the durable Trajectory boundary", async () => {
    await withStore(async (store, directory) => {
        const feedback = { goalId: "goal-1", runId: "run-1", executionUnitId: "unit-1", stepOrdinal: 1,
            stage: "decide" as const, origin: "memory_patch" as const, code: "INVALID_MEMORY_EVIDENCE", attempt: 1,
            issues: [{ code: "missing_evidence", path: ["result", "memoryPatch", "operations", 0, "fact", "evidenceSequences", 0], message: "Reference committed evidence." }] };
        await store.append(draft("model_repair_feedback_recorded", { type: "model_repair_feedback_recorded", stage: "decide", attempt: 1, feedback }, { executionUnitId: "unit-1", stepIndex: 1 }));
        const events = await new JsonFileTrajectoryStore(directory).read({ goalId: "goal-1", runId: "run-1" });
        assert.deepEqual(events[0]!.payload, { type: "model_repair_feedback_recorded", stage: "decide", attempt: 1, feedback });
    });
});

test("JsonFileTrajectoryStore invalidates stale sequence and segment caches after another process appends", async () => {
    await withStore(async (supervisorStore, directory) => {
        const s1 = await supervisorStore.append(draft("run_created", { type: "run_created" }));
        const s2 = await supervisorStore.append(draft("state_committed", { type: "state_committed", committedThroughSequence: 1 }));
        assert.deepEqual([s1.sequence, s2.sequence], [1, 2]);

        // 模拟独立 Worker 进程向同一个 Run 持续追加事件
        const workerStore = new JsonFileTrajectoryStore(directory);
        const w3 = await workerStore.append(draft("run_started", { type: "run_started" }));
        const w4 = await workerStore.append(draft("state_committed", { type: "state_committed", committedThroughSequence: 3 }));
        assert.deepEqual([w3.sequence, w4.sequence], [3, 4]);

        // 回到 Supervisor 进程继续追加（例如 /compact）：必须感知外部写入并分配 sequence = 5
        const s5 = await supervisorStore.append(draft("run_waiting", { type: "run_waiting", reason: "after worker" }));
        assert.equal(s5.sequence, 5);

        const all = await new JsonFileTrajectoryStore(directory).read({ goalId: "goal-1", runId: "run-1" });
        assert.deepEqual(all.map((event) => event.sequence), [1, 2, 3, 4, 5]);
    });
});
