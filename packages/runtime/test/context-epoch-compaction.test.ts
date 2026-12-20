import assert from "node:assert/strict";
import { test } from "node:test";

import {
    advanceContextEpoch,
    allocateImmutableEvent,
    assertValidTrajectoryEventDraft,
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    createInitialContextEpoch,
    inheritContextEpochForNextRun,
    inheritExposedToolIds,
    measureToolObservationCompactionCharacters,
    renderToolObservationCompactionTranscript,
    TrajectoryProtocolError,
    type TrajectoryEventDraft,
} from "../src/index";
import { goalSnapshotCodec } from "../../storage/src/index";
import { currentProtocols, testAssistantMessage, testUserMessage } from "./current-fixtures";

function goal() {
    return createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "goal-compaction",
        runId: "run-compaction",
        intent: "验证压缩指针",
        promptBundleVersion: 1,
        profile: { id: "profile", systemPrompt: "system", instructions: [], toolIds: [] },
    });
}

function epochAdvanceDraft(overrides: Record<string, unknown> = {}): TrajectoryEventDraft {
    return {
        goalId: "goal-compaction",
        runId: "run-compaction",
        phase: "executing",
        eventType: "context_epoch_advanced",
        payload: {
            type: "context_epoch_advanced",
            closedEpoch: {
                number: 0,
                conversationStartIndex: 0,
                conversationEndIndexExclusive: 4,
                closedThroughSequence: 6,
            },
            openedEpoch: {
                version: 1,
                number: 1,
                conversationStartIndex: 2,
                openedAtSequence: 7,
                compactionEventId: "event-7",
                compactionSourceRunId: "run-compaction",
            },
            reason: "threshold_compaction",
            compaction: {
                body: "已验证：改用原生 dialog；未解决：需要补充移动端回归。",
                sourceRunId: "run-compaction",
                firstSequence: 1,
                lastSequence: 6,
                eventIds: ["event-1", "event-6"],
            },
            ...overrides,
        },
    } as TrajectoryEventDraft;
}

test("advanceContextEpoch 携带压缩指针，未提供时省略该字段", () => {
    const messages = [testUserMessage("first"), testAssistantMessage("ok"), testUserMessage("second")];
    const current = createInitialContextEpoch();

    const withPointer = advanceContextEpoch(current, messages, 2, 5, {
        sourceRunId: "run-compaction",
    });
    assert.deepEqual({ ...withPointer }, {
        version: 1,
        number: 1,
        conversationStartIndex: 2,
        openedAtSequence: 5,
        originRunId: "run-compaction",
        originOpenedAtSequence: 5,
        compactionSourceRunId: "run-compaction",
    });

    const withOrigin = advanceContextEpoch(current, messages, 2, 5, {
        originRunId: "run-checkpoint",
    });
    assert.deepEqual({ ...withOrigin }, {
        version: 1,
        number: 1,
        conversationStartIndex: 2,
        openedAtSequence: 5,
        originRunId: "run-checkpoint",
        originOpenedAtSequence: 5,
    });

    const withoutPointer = advanceContextEpoch(current, messages, 2, 5);
    assert.equal("compactionSourceRunId" in withoutPointer, false);
    assert.equal("originRunId" in withoutPointer, false);
    assert.throws(
        () => advanceContextEpoch(current, messages, 2, 5, { sourceRunId: "" }),
        /compaction source run must be non-empty/,
    );
    assert.throws(
        () => advanceContextEpoch(current, messages, 2, 5, { originRunId: "" }),
        /origin run must be non-empty/,
    );
});

test("inheritContextEpochForNextRun 保留 Epoch 原点与压缩指针并归零新 Run 局部起点", () => {
    assert.deepEqual(
        { ...inheritContextEpochForNextRun(createInitialContextEpoch(), "run-1") },
        {
            version: 1,
            number: 0,
            conversationStartIndex: 0,
            openedAtSequence: 0,
        },
    );

    const messages = [testUserMessage("first"), testAssistantMessage("ok"), testUserMessage("second")];
    const compacted = advanceContextEpoch(createInitialContextEpoch(), messages, 2, 7, {
        sourceRunId: "run-1",
    });
    const run2Epoch = inheritContextEpochForNextRun(compacted, "run-1");
    assert.deepEqual({ ...run2Epoch }, {
        version: 1,
        number: 1,
        conversationStartIndex: 2,
        openedAtSequence: 0,
        originRunId: "run-1",
        originOpenedAtSequence: 7,
        compactionSourceRunId: "run-1",
    });

    const run3Epoch = inheritContextEpochForNextRun(run2Epoch, "run-2");
    assert.deepEqual({ ...run3Epoch }, {
        version: 1,
        number: 1,
        conversationStartIndex: 2,
        openedAtSequence: 0,
        originRunId: "run-1",
        originOpenedAtSequence: 7,
        compactionSourceRunId: "run-1",
    });

    const withoutExplicitOrigin = inheritContextEpochForNextRun(
        { version: 1, number: 1, conversationStartIndex: 2, openedAtSequence: 4 },
        "run-legacy",
    );
    assert.deepEqual({ ...withoutExplicitOrigin }, {
        version: 1,
        number: 1,
        conversationStartIndex: 2,
        openedAtSequence: 0,
        originRunId: "run-legacy",
        originOpenedAtSequence: 4,
    });

    assert.throws(() => inheritContextEpochForNextRun(compacted, ""), /previous run id must be non-empty/);
    assert.throws(
        () => inheritContextEpochForNextRun(
            { version: 1, number: 1, conversationStartIndex: 0, openedAtSequence: 0, originRunId: "run-1" },
            "run-1",
        ),
        /must be paired/,
    );
    assert.throws(
        () => inheritContextEpochForNextRun(
            { version: 1, number: 1, conversationStartIndex: 0, openedAtSequence: 0, originRunId: "", originOpenedAtSequence: 0 },
            "run-1",
        ),
        /origin coordinates are invalid/,
    );
});

test("inheritExposedToolIds 保序去重并按新授权集合过滤", () => {
    assert.deepEqual(
        inheritExposedToolIds(["read_file", "edit_file", "read_file", "bash"], ["bash", "read_file"]),
        ["read_file", "bash"],
    );
});

test("工具观测提炼与体积计量覆盖 success/failure/rejected 与对象输出", () => {
    const mkObs = (seq: number, observation: Extract<TrajectoryEventDraft, { eventType: "observation_recorded" }>["payload"]["observation"]) =>
        allocateImmutableEvent({
            goalId: "goal-compaction",
            runId: "run-compaction",
            phase: "executing",
            executionUnitId: `unit-${seq}`,
            eventType: "observation_recorded",
            payload: { type: "observation_recorded", actionId: `act-${seq}`, observation },
        }, seq);
    const events = [
        mkObs(1, { kind: "success", output: { lines: 128 }, summary: "read file" }),
        mkObs(2, { kind: "success", output: "raw-text-output", summary: "" }),
        mkObs(3, { kind: "failure", code: "ERR", message: "boom", retryable: false }),
        mkObs(4, { kind: "rejected", reason: "denied" }),
    ];
    const transcript = renderToolObservationCompactionTranscript(events);
    assert.match(transcript, /tool_observation\(#1\):/);
    assert.match(transcript, /"lines":128/);
    assert.match(transcript, /event:run-compaction:1/);
    assert.match(transcript, /tool_observation\(#2\): source=event:run-compaction:2\nraw-text-output/);
    assert.match(transcript, /tool_observation\(#3\): source=event:run-compaction:3\nfailure: boom/);
    assert.match(transcript, /tool_observation\(#4\): source=event:run-compaction:4\nrejected: denied/);

    const chars = measureToolObservationCompactionCharacters(events);
    assert.equal(chars, JSON.stringify({ lines: 128 }).length + "read file".length + "raw-text-output".length + "boom".length + "denied".length);
});

test("提炼保留实际命令输出和来源，并标明截断", () => {
    const event = allocateImmutableEvent({
        goalId: "goal-compaction",
        runId: "run-compaction",
        phase: "executing",
        executionUnitId: "unit-output",
        eventType: "observation_recorded",
        payload: {
            type: "observation_recorded",
            actionId: "act-output",
            observation: {
                kind: "success",
                output: { exitCode: 0, stdout: "first finding\n" + "x".repeat(20_000) + "\nlast finding", stderr: "" },
                summary: "Command succeeded",
            },
        },
    }, 7);
    const transcript = renderToolObservationCompactionTranscript([event]);
    assert.match(transcript, /first finding/);
    assert.match(transcript, /last finding/);
    assert.match(transcript, /event:run-compaction:7/);
    assert.match(transcript, /truncated/);
    assert.ok(transcript.length < 10_000);
});

test("context_epoch_advanced 接受带压缩正文的阈值切换", () => {
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft(epochAdvanceDraft()));
});

test("context_epoch_advanced 接受超窗恢复与命令触发的压缩切换", () => {
    for (const reason of ["context_window_recovery", "command_compaction"] as const) {
        assert.doesNotThrow(() => assertValidTrajectoryEventDraft(epochAdvanceDraft({ reason })), reason);
    }
});

test("session_input_admitted 接受 compact 输入种类", () => {
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft({
        goalId: "goal-compaction",
        runId: "run-compaction",
        phase: "executing",
        eventType: "session_input_admitted",
        payload: {
            type: "session_input_admitted",
            inputId: "compact-1",
            kind: "compact",
            sequence: 1,
        },
    }));
});

test("context_epoch_advanced 拒绝压缩载荷与原因的错配", () => {
    assert.throws(
        () => assertValidTrajectoryEventDraft(epochAdvanceDraft({ reason: "input_threshold" })),
        (error: unknown) => error instanceof TrajectoryProtocolError
            && /compaction requires a compaction reason/.test(error.message),
    );
    assert.throws(
        () => assertValidTrajectoryEventDraft(epochAdvanceDraft({ reason: "threshold_compaction", compaction: undefined })),
        (error: unknown) => error instanceof TrajectoryProtocolError
            && /requires a compaction payload/.test(error.message),
    );
});

test("context_epoch_advanced 拒绝非法压缩正文、来源范围与事件身份", () => {
    const invalidPayloads = [
        { compaction: { body: "", sourceRunId: "run-compaction", firstSequence: 1, lastSequence: 6, eventIds: ["event-1"] } },
        { compaction: { body: "x", sourceRunId: "", firstSequence: 1, lastSequence: 6, eventIds: ["event-1"] } },
        { compaction: { body: "x", sourceRunId: "run-compaction", firstSequence: 6, lastSequence: 1, eventIds: ["event-1"] } },
        { compaction: { body: "x", sourceRunId: "run-compaction", firstSequence: 1, lastSequence: 6, eventIds: [] } },
        { compaction: { body: "x", sourceRunId: "run-compaction", firstSequence: 1, lastSequence: 6, eventIds: [""] } },
        { compaction: { body: "x", sourceRunId: "run-compaction", firstSequence: 1, lastSequence: 6, eventIds: ["event-1"], extra: true } },
    ];
    for (const override of invalidPayloads) {
        assert.throws(
            () => assertValidTrajectoryEventDraft(epochAdvanceDraft(override)),
            TrajectoryProtocolError,
            JSON.stringify(override),
        );
    }
});

test("压缩指针随 Goal 快照往返，正文不进入快照", () => {
    const base = goal();
    const value = {
        ...base,
        state: {
            ...base.state,
            messages: [],
            run: {
                ...base.state.run,
                contextEpoch: {
                    version: 1 as const,
                    number: 1,
                    conversationStartIndex: 0,
                    openedAtSequence: 0,
                    originRunId: "run-compaction",
                    originOpenedAtSequence: 7,
                    compactionSourceRunId: "run-compaction",
                },
            },
        },
    };

    const encoded = goalSnapshotCodec.encode(value);
    assert.deepEqual(encoded.state.run.contextEpoch, {
        version: 1,
        number: 1,
        conversationStartIndex: 0,
        openedAtSequence: 0,
        originRunId: "run-compaction",
        originOpenedAtSequence: 7,
        compactionSourceRunId: "run-compaction",
    });
    assert.equal(JSON.stringify(encoded).includes("已验证"), false);
    assert.deepEqual(goalSnapshotCodec.decode(encoded).state.run.contextEpoch, value.state.run.contextEpoch);

    const unpaired = {
        ...encoded,
        state: {
            ...encoded.state,
            run: {
                ...encoded.state.run,
                contextEpoch: {
                    version: 1 as const,
                    number: 1,
                    conversationStartIndex: 0,
                    openedAtSequence: 0,
                    originRunId: "run-compaction",
                },
            },
        },
    };
    assert.throws(() => goalSnapshotCodec.decode(unpaired), /originRunId.*originOpenedAtSequence|originOpenedAtSequence/);
});
