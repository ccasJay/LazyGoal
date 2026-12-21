import assert from "node:assert/strict";
import { test } from "node:test";

import {
    TrajectoryProtocolError,
    allocateImmutableEvent,
    assertValidTrajectoryEventDraft,
    classifyTrajectoryEvent,
    computeContentHash,
    createNoopDiagnosticTraceSink,
    projectTrajectoryEvent,
} from "../src/index";
import type {
    TraceRecord,
    TrajectoryEventDraft,
} from "../src/index";

const startedDraft: TrajectoryEventDraft = {
    goalId: "goal-1",
    runId: "run-1",
    phase: "executing",
    executionUnitId: "unit-1",
    eventType: "run_started",
    payload: { type: "run_started" },
};

test("trajectory events retain explicit order and are immutable", () => {
    const first = allocateImmutableEvent(startedDraft, 1, "event-1");
    const second = allocateImmutableEvent({
        ...startedDraft,
        eventType: "state_committed",
        payload: { type: "state_committed", committedThroughSequence: first.sequence },
    }, 2, "event-2");

    assert.equal(first.sequence, 1);
    assert.equal(second.sequence, 2);
    assert.notEqual(first.eventId, second.eventId);
    assert.equal(Object.isFrozen(first), true);
    assert.equal(Object.isFrozen(first.payload), true);
    assert.throws(() => {
        (first.payload as { type: string }).type = "run_failed";
    }, TypeError);
});

test("draft validation rejects derived state and mismatched payload type", () => {
    assert.throws(
        () => assertValidTrajectoryEventDraft({
            ...startedDraft,
            payload: {
                type: "run_started",
                currentRunStatus: "running",
            },
        }),
        (error: unknown) => error instanceof TrajectoryProtocolError
            && error.code === "TRAJECTORY_PROTOCOL_ERROR",
    );

    assert.throws(
        () => assertValidTrajectoryEventDraft({
            ...startedDraft,
            payload: { type: "run_failed" },
        }),
        /payload\.type must match eventType/,
    );

    assert.throws(
        () => assertValidTrajectoryEventDraft({
            goalId: "goal-1",
            runId: "run-1",
            phase: "executing",
            eventType: "run_created",
            payload: { type: "run_created", todoId: "todo-1" },
        } as unknown as TrajectoryEventDraft),
        (error: unknown) => error instanceof TrajectoryProtocolError
            && error.message.includes("run_created contains unknown fields"),
    );
});

test("model repair feedback events validate identity, origin, attempt, and bounded issue fields", () => {
    const draft: TrajectoryEventDraft = {
        goalId: "goal-1",
        runId: "run-1",
        phase: "executing",
        executionUnitId: "unit-1",
        stepIndex: 1,
        eventType: "model_repair_feedback_recorded",
        payload: {
            type: "model_repair_feedback_recorded",
            stage: "decide",
            attempt: 1,
            feedback: {
                goalId: "goal-1",
                runId: "run-1",
                executionUnitId: "unit-1",
                stepOrdinal: 1,
                stage: "decide",
                origin: "tool_input",
                code: "INVALID_TOOL_INPUT",
                attempt: 1,
                issues: [{ code: "invalid_input", path: ["path"], message: "Correct the tool input." }],
            },
        },
    };
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draft));

    const recovery = { ...draft.payload.feedback, code: "MODEL_OUTPUT_TRUNCATED", recoveryAction: "reduce_scope" as const };
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft({ ...draft, payload: { ...draft.payload, feedback: recovery } }));
    const invalidFeedbacks: unknown[] = [
        { ...recovery, recoveryAction: "lower_effort" },
        { ...recovery, code: "INVALID_TOOL_INPUT" },
        { ...draft.payload.feedback, origin: "unknown" },
        { ...draft.payload.feedback, attempt: 2 },
        { ...draft.payload.feedback, issues: [{ code: "bad", path: [], message: "x".repeat(241) }] },
        { ...draft.payload.feedback, secret: "unexpected" },
    ];
    for (const feedback of invalidFeedbacks) {
        assert.throws(() => assertValidTrajectoryEventDraft({
            ...draft,
            payload: { ...draft.payload, feedback } as unknown as typeof draft.payload,
        }));
    }
});

test("Tool attempt facts reject unknown, unbounded, and out-of-order retry data", () => {
    const base = {
        goalId: "goal-1",
        runId: "run-1",
        phase: "executing" as const,
        executionUnitId: "unit-1",
        actionId: "action-1",
    };
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft({
        ...base,
        eventType: "tool_attempt_started",
        payload: { type: "tool_attempt_started", actionId: "action-1", attempt: 3 },
    }));
    for (const payload of [
        { type: "tool_attempt_started", actionId: "action-1", attempt: 4 },
        { type: "tool_attempt_failed", actionId: "action-1", attempt: 1, reason: "x".repeat(121) },
        { type: "tool_attempt_failed", actionId: "action-1", attempt: 1, reason: "network", retryAfterMs: 30_001 },
    ]) {
        assert.throws(() => assertValidTrajectoryEventDraft({
            ...base,
            eventType: payload.type,
            payload,
        } as unknown as TrajectoryEventDraft));
    }
});

test("computeContentHash 计算合法哈希，且旧 preparation_input_recorded 事件被严格拒绝", () => {
    assert.equal(
        computeContentHash("hello"),
        "sha256:2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    );

    const askUserDraft: TrajectoryEventDraft = {
        goalId: "goal-1",
        runId: "run-1",
        phase: "executing",
        eventType: "ask_user_answered",
        payload: {
            type: "ask_user_answered",
            requestId: "req-1",
            answers: [{ questionId: "q-1", optionIds: ["opt-1"] }],
        },
    };

    const event = allocateImmutableEvent(askUserDraft, 1, "event-ask-user");
    assert.deepEqual(event.payload, askUserDraft.payload);
    assert.equal(classifyTrajectoryEvent(event), "lifecycle");

    const legacyDraft = {
        goalId: "goal-1",
        runId: "run-1",
        phase: "executing",
        eventType: "preparation_input_recorded",
        payload: {
            type: "preparation_input_recorded",
            messageIndex: 0,
            contentHash: computeContentHash("hello"),
        },
    };

    assert.throws(
        () => assertValidTrajectoryEventDraft(legacyDraft),
        /eventType is invalid/,
    );
});

test("event metadata is validated and projection keeps only read-only correlation fields", () => {
    assert.throws(
        () => allocateImmutableEvent({
            ...startedDraft,
            phase: "invalid" as "executing",
        }, 1),
        /phase is invalid/,
    );

    const event = allocateImmutableEvent({
        ...startedDraft,
        actionId: "action-1",
        parentEventId: "event-0",
    }, 3, "event-3");
    assert.equal(classifyTrajectoryEvent(event), "lifecycle");
    assert.deepEqual(projectTrajectoryEvent(event), {
        eventId: "event-3",
        sequence: 3,
        eventType: "run_started",
        category: "lifecycle",
        phase: "executing",
        executionUnitId: "unit-1",
        actionId: "action-1",
        parentEventId: "event-0",
    });
    assert.equal(Object.isFrozen(projectTrajectoryEvent(event)), true);
});

test("diagnostic trace uses an independent no-op channel", async () => {
    const sink = createNoopDiagnosticTraceSink();
    const record: TraceRecord = {
        traceSchemaVersion: 1,
        traceId: "trace-1",
        goalId: "goal-1",
        runId: "run-1",
        kind: "model_request",
        occurredAt: new Date().toISOString(),
        payload: { providerRequestId: "request-1" },
    };

    await sink.append(record);
    assert.equal(record.kind, "model_request");
});

test("decision_received 保留 thought 属性且缺省时向下兼容，旧 preparation_result 被严格拒绝", () => {
    // 1. 带 thought 的 decision_received
    const decisionWithThoughtDraft: TrajectoryEventDraft = {
        goalId: "goal-1",
        runId: "run-1",
        phase: "executing",
        executionUnitId: "unit-1",
        eventType: "decision_received",
        payload: {
            type: "decision_received",
            decision: {
                kind: "wait",
                reason: "Waiting for user confirmation",
            },
            thought: "I need user input to proceed safely.",
        },
    };

    assertValidTrajectoryEventDraft(decisionWithThoughtDraft);
    const decisionEvent = allocateImmutableEvent(decisionWithThoughtDraft, 10, "evt-decision-thought");
    assert.equal((decisionEvent.payload as any).thought, "I need user input to proceed safely.");
    assert.equal(classifyTrajectoryEvent(decisionEvent), "decision");

    // 2. 缺省 thought 的 decision_received（完全兼容）
    const decisionWithoutThoughtDraft: TrajectoryEventDraft = {
        ...decisionWithThoughtDraft,
        payload: {
            type: "decision_received",
            decision: {
                kind: "wait",
                reason: "Waiting for user confirmation",
            },
        },
    };
    assertValidTrajectoryEventDraft(decisionWithoutThoughtDraft);
    const legacyDecisionEvent = allocateImmutableEvent(decisionWithoutThoughtDraft, 11, "evt-decision-legacy");
    assert.equal((legacyDecisionEvent.payload as any).thought, undefined);

    // 3. 旧 preparation_result 事件被严格拒绝
    const prepResultDraft = {
        goalId: "goal-1",
        runId: "run-1",
        phase: "executing",
        eventType: "preparation_result",
        payload: {
            type: "preparation_result",
            result: "context_ready",
            thought: "All necessary context has been discovered.",
        },
    };
    assert.throws(
        () => assertValidTrajectoryEventDraft(prepResultDraft),
        /eventType is invalid/,
    );
});

const baseDraftMeta = {
    goalId: "goal-1",
    runId: "run-1",
    phase: "executing" as const,
};

function draftOf(eventType: string, payload: Record<string, unknown>): TrajectoryEventDraft {
    return {
        ...baseDraftMeta,
        eventType,
        payload,
    } as unknown as TrajectoryEventDraft;
}

test("assertPayload: 审批与授权撤销事件校验 scope 与 grantId 约束", () => {
    const validCases: Array<[string, Record<string, unknown>]> = [
        ["action_approved", { type: "action_approved", actionId: "a1" }],
        ["action_approved", { type: "action_approved", actionId: "a1", approvalScope: "action" }],
        ["action_approved", { type: "action_approved", actionId: "a1", approvalScope: "goal", grantId: "g1" }],
        ["action_revised", {
            type: "action_revised",
            actionId: "a1",
            reviewRef: "r1",
            approvalScope: "workspace",
            grantId: "g2",
            invalidatedBatchActionIds: ["a2"],
        }],
        ["tool_grant_revoked", { type: "tool_grant_revoked", grantId: "g1", scope: "goal" }],
        ["sandbox_grant_revoked", { type: "sandbox_grant_revoked", grantId: "g2", scope: "workspace" }],
    ];
    for (const [eventType, payload] of validCases) {
        assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draftOf(eventType, payload)));
    }

    const invalidCases: Array<[string, Record<string, unknown>]> = [
        ["action_approved", { type: "action_approved", actionId: "a1", extra: 1 }],
        ["action_approved", { type: "action_approved", actionId: "a1", approvalScope: "invalid" }],
        ["action_approved", { type: "action_approved", actionId: "a1", approvalScope: "action", grantId: "g1" }],
        ["action_approved", { type: "action_approved", actionId: "a1", approvalScope: "goal" }],
        ["action_approved", { type: "action_approved", actionId: "a1", grantId: "g1" }],
        ["action_revised", { type: "action_revised", actionId: "a1", reviewRef: "r1", extra: 1 }],
        ["action_revised", { type: "action_revised", actionId: "a1", reviewRef: "r1", invalidatedBatchActionIds: [""] }],
        ["action_revised", { type: "action_revised", actionId: "a1", reviewRef: "r1", approvalScope: "bad" }],
        ["action_revised", { type: "action_revised", actionId: "a1", reviewRef: "r1", approvalScope: "action", grantId: "g1" }],
        ["tool_grant_revoked", { type: "tool_grant_revoked", grantId: "g1", scope: "action" }],
        ["sandbox_grant_revoked", { type: "sandbox_grant_revoked", grantId: "g1", scope: "goal", extra: 1 }],
    ];
    for (const [eventType, payload] of invalidCases) {
        assert.throws(() => assertValidTrajectoryEventDraft(draftOf(eventType, payload)), TrajectoryProtocolError);
    }
});

test("assertPayload: 简单标量事件校验白名单、字符串、整数与枚举约束", () => {
    const validCases: Array<[string, Record<string, unknown>]> = [
        ["action_reexecution_authorized", { type: "action_reexecution_authorized", actionId: "a1", recoveryRef: "rec1" }],
        ["action_reexecution_declined", { type: "action_reexecution_declined", actionId: "a1", recoveryRef: "rec1", reason: "unsafe" }],
        ["think_requested", { type: "think_requested", requestId: "req1", stepOrdinal: 1, goal: "plan" }],
        ["think_completed", { type: "think_completed", requestId: "req1", stepOrdinal: 1, goal: "plan", output: "done" }],
        ["program_started", {
            type: "program_started",
            programId: "p1",
            parentActionId: "a1",
            codeHash: "h1",
            workerHash: "w1",
            nodeVersion: "v22",
        }],
        ["program_settled", { type: "program_settled", programId: "p1", parentActionId: "a1", outcome: "success" }],
        ["supervisor_promoted", { type: "supervisor_promoted", supervisorProfileId: "sup", baseProfileId: "base" }],
        ["supervisor_released", { type: "supervisor_released", profileId: "base" }],
        ["ask_user_replied", { type: "ask_user_replied", requestId: "req1", content: "yes" }],
        ["ask_user_skipped", { type: "ask_user_skipped", requestId: "req1" }],
        ["session_input_admitted", { type: "session_input_admitted", inputId: "in1", kind: "message", sequence: 1 }],
        ["session_input_applied", { type: "session_input_applied", inputId: "in1", runId: "run-1", messageIndex: 0 }],
        ["session_input_cleared", { type: "session_input_cleared", inputId: "in1", queueRevision: 0 }],
        ["steer_input_received", { type: "steer_input_received", messageId: "m1" }],
        ["steer_input_applied", { type: "steer_input_applied", messageId: "m1", messageIndex: 0 }],
        ["run_interrupt_requested", { type: "run_interrupt_requested", requestId: "req1" }],
        ["run_interrupted_action_unknown", { type: "run_interrupted_action_unknown", requestId: "req1", actionId: "a1", toolId: "bash" }],
        ["run_stage_rejected", { type: "run_stage_rejected", stageId: "s1", revision: 1, feedback: "missing test" }],
    ];
    for (const [eventType, payload] of validCases) {
        assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draftOf(eventType, payload)));
    }

    const invalidCases: Array<[string, Record<string, unknown>]> = [
        ["think_requested", { type: "think_requested", requestId: "req1", stepOrdinal: 0, goal: "plan" }],
        ["think_requested", { type: "think_requested", requestId: "req1", stepOrdinal: 1, goal: "   " }],
        ["program_settled", { type: "program_settled", programId: "p1", parentActionId: "a1", outcome: "other" }],
        ["supervisor_promoted", { type: "supervisor_promoted", supervisorProfileId: "", baseProfileId: "base" }],
        ["supervisor_released", { type: "supervisor_released", profileId: "" }],
        ["session_input_admitted", { type: "session_input_admitted", inputId: "in1", kind: "bad", sequence: 1 }],
        ["session_input_admitted", { type: "session_input_admitted", inputId: "in1", kind: "message", sequence: 0 }],
        ["session_input_applied", { type: "session_input_applied", inputId: "in1", runId: "run-1", messageIndex: -1 }],
        ["steer_input_received", { type: "steer_input_received", messageId: "m1", extra: true }],
    ];
    for (const [eventType, payload] of invalidCases) {
        assert.throws(() => assertValidTrajectoryEventDraft(draftOf(eventType, payload)), TrajectoryProtocolError);
    }
});

test("assertPayload: 轻量自定义事件校验范围与条件约束", () => {
    const validHash = `sha256:${"a".repeat(64)}`;
    const validCases: Array<[string, Record<string, unknown>]> = [
        ["program_time_reserved", { type: "program_time_reserved", programId: "p1", sliceIndex: 0, milliseconds: 1000 }],
        ["model_repair_attempt_started", {
            type: "model_repair_attempt_started",
            stage: "think",
            attempt: 1,
            inputBoundary: validHash,
            thinkRequestId: "tr-1",
        }],
        ["model_request_retry_recorded", {
            type: "model_request_retry_recorded",
            stage: "decide",
            attempt: 2,
            reason: "rate_limited",
            status: 429,
        }],
        ["model_request_retry_recorded", { type: "model_request_retry_recorded", stage: "decide", attempt: 6, reason: "timeout" }],
        ["run_retry_requested", { type: "run_retry_requested", inputId: "retry-1" }],
        ["goal_plan_updated", { type: "goal_plan_updated", revision: 1, operations: [] }],
        ["run_waiting", { type: "run_waiting", reason: "ask_user", requestId: "req1" }],
        ["run_waiting", { type: "run_waiting", reason: "approval" }],
        ["context_epoch_closed", {
            type: "context_epoch_closed",
            reason: "run_completed",
            epoch: { number: 0, conversationStartIndex: 0, conversationEndIndexExclusive: 1, closedThroughSequence: 1 },
        }],
        ["run_stage_accepted", {
            type: "run_stage_accepted",
            stageId: "s1",
            revision: 1,
            summary: "ok",
            evidenceSequences: [0, 2],
        }],
    ];
    for (const [eventType, payload] of validCases) {
        assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draftOf(eventType, payload)));
    }

    const invalidCases: Array<[string, Record<string, unknown>]> = [
        ["decision_received", { type: "decision_received", thought: 123 }],
        ["program_time_reserved", { type: "program_time_reserved", programId: "p1", sliceIndex: -1, milliseconds: 1000 }],
        ["program_time_reserved", { type: "program_time_reserved", programId: "p1", sliceIndex: 0, milliseconds: 500 }],
        ["model_repair_attempt_started", { type: "model_repair_attempt_started", stage: "other", attempt: 1, inputBoundary: validHash }],
        ["model_repair_attempt_started", { type: "model_repair_attempt_started", stage: "decide", attempt: 1, inputBoundary: "bad" }],
        ["model_repair_attempt_started", {
            type: "model_repair_attempt_started", stage: "decide", attempt: 1, inputBoundary: validHash,
            outputRetry: { feedbackEventId: "event-1", code: "INVALID_JSON" },
        }],
        ["model_repair_attempt_started", {
            type: "model_repair_attempt_started", stage: "decide", attempt: 2, inputBoundary: validHash,
            outputRetry: { feedbackEventId: "event-1", code: "NO_USABLE_RESULT" },
        }],
        ["model_repair_attempt_started", {
            type: "model_repair_attempt_started", stage: "decide", attempt: 2, inputBoundary: validHash,
            outputRetry: { feedbackEventId: " ", code: "INVALID_JSON" },
        }],
        ["model_request_retry_recorded", { type: "model_request_retry_recorded", stage: "decide", attempt: 1, reason: "other" }],
        ["model_request_retry_recorded", { type: "model_request_retry_recorded", stage: "decide", attempt: 7, reason: "timeout" }],
        ["run_retry_requested", { type: "run_retry_requested", inputId: "" }],
        ["model_request_retry_recorded", { type: "model_request_retry_recorded", stage: "decide", attempt: 1, reason: "timeout", status: 99 }],
        ["goal_plan_updated", { type: "goal_plan_updated", revision: 0, operations: [] }],
        ["goal_plan_updated", { type: "goal_plan_updated", revision: 1, operations: "not-array" }],
        ["run_waiting", { type: "run_waiting", reason: "approval", requestId: "req1" }],
        ["context_epoch_closed", { type: "context_epoch_closed", reason: "invalid", epoch: { number: 0, conversationStartIndex: 0, conversationEndIndexExclusive: 1, closedThroughSequence: 1 } }],
        ["run_stage_accepted", { type: "run_stage_accepted", stageId: "s1", revision: 1, evidenceSequences: "bad" }],
        ["run_stage_accepted", { type: "run_stage_accepted", stageId: "s1", revision: 1, evidenceSequences: [-1] }],
    ];
    for (const [eventType, payload] of invalidCases) {
        assert.throws(() => assertValidTrajectoryEventDraft(draftOf(eventType, payload)), TrajectoryProtocolError);
    }
});

test("assertPayload: 复杂嵌套事件校验结构与跨字段不变量", () => {
    const validSection = {
        sectionId: "goal_brief",
        order: 0,
        source: "goal",
        role: "user",
        templateId: "tpl-1",
        status: "active",
        projection: { summary: "ok" },
        content: "hello",
    };
    const validFrame = {
        type: "model_context_frame",
        stage: "think",
        epochNumber: 0,
        conversationPosition: 0,
        modelCallId: "call-1",
        nativeIdentity: null,
        sections: [
            validSection,
            { ...validSection, sectionId: "prior_step", order: 1, status: "invalidated", projection: null },
        ],
    };
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draftOf("model_context_frame", validFrame)));

    for (const badFrame of [
        { ...validFrame, nativeIdentity: { protocol: "invalid" } },
        { ...validFrame, extra: 1 },
        { ...validFrame, stage: "bad" },
        { ...validFrame, epochNumber: -1 },
        { ...validFrame, conversationPosition: -1 },
        { ...validFrame, sections: "bad" },
        { ...validFrame, sections: [null] },
        { ...validFrame, sections: [{ ...validSection, sectionId: "BadId" }] },
        { ...validFrame, sections: [validSection, { ...validSection, order: 1 }] },
        { ...validFrame, sections: [validSection, { ...validSection, sectionId: "b", order: 0 }] },
        { ...validFrame, sections: [{ ...validSection, role: "assistant" }] },
        { ...validFrame, sections: [{ ...validSection, status: "other" }] },
        { ...validFrame, sections: [{ ...validSection, status: "active", projection: null }] },
        { ...validFrame, sections: [{ ...validSection, extra: 1 }] },
    ]) {
        assert.throws(() => assertValidTrajectoryEventDraft(draftOf("model_context_frame", badFrame)), TrajectoryProtocolError);
    }

    const validDecideResponse = {
        type: "model_response_received",
        modelCallId: "call-1",
        stage: "decide",
        form: "tool_calls",
        conversationPosition: 0,
        epochNumber: 0,
        message: {
            role: "assistant",
            content: "Checking",
            toolCalls: [{ callId: "c1", toolId: "read", argumentsJson: '{"path":"a.ts"}' }],
            continuation: {
                identity: {
                    protocol: "openai-chat",
                    provider: "openai",
                    endpoint: "https://api.openai.com/v1",
                    model: "gpt-4o",
                },
            },
        },
    };
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draftOf("model_response_received", validDecideResponse)));
    const validTextAnswer = {
        ...validDecideResponse,
        form: "text_answer",
        message: { ...validDecideResponse.message, content: "**Answer", toolCalls: [] },
    };
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draftOf("model_response_received", validTextAnswer)));

    for (const badResponse of [
        { ...validDecideResponse, stage: "think" },
        { ...validTextAnswer, form: "final_answer" },
        { ...validTextAnswer, form: "tool_calls" },
        { ...validDecideResponse, form: "text_answer" },
        {
            ...validDecideResponse,
            message: {
                ...validDecideResponse.message,
                toolCalls: [{ callId: "c1", toolId: "read", argumentsJson: "{bad" }],
            },
        },
        {
            ...validDecideResponse,
            message: {
                ...validDecideResponse.message,
                toolCalls: [{ callId: "c1", toolId: "read", argumentsJson: "[]" }],
            },
        },
    ]) {
        assert.throws(() => assertValidTrajectoryEventDraft(draftOf("model_response_received", badResponse)), TrajectoryProtocolError);
    }

    const validEpochBase = {
        type: "context_epoch_advanced",
        closedEpoch: { number: 0, conversationStartIndex: 0, conversationEndIndexExclusive: 2, closedThroughSequence: 2 },
        openedEpoch: { version: 1, number: 1, conversationStartIndex: 2, openedAtSequence: 3 },
        reason: "input_threshold",
        memoryRevisionEventId: "evt-1",
    };
    const validCompaction = {
        body: "summary",
        sourceRunId: "run-1",
        firstSequence: 1,
        lastSequence: 2,
        eventIds: ["evt-1"],
    };
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draftOf("context_epoch_advanced", validEpochBase)));
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draftOf("context_epoch_advanced", {
        ...validEpochBase,
        reason: "threshold_compaction",
        compaction: validCompaction,
    })));
    for (const badEpoch of [
        { ...validEpochBase, reason: "bad" },
        { ...validEpochBase, compaction: validCompaction },
        { ...validEpochBase, reason: "threshold_compaction" },
    ]) {
        assert.throws(() => assertValidTrajectoryEventDraft(draftOf("context_epoch_advanced", badEpoch)), TrajectoryProtocolError);
    }

    const validNote = {
        type: "context_note_declared",
        noteId: "n1",
        revision: 1,
        category: "decision",
        content: "use table",
        source: { kind: "agent_decision", summary: "decided" },
    };
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draftOf("context_note_declared", validNote)));
    for (const badNote of [
        { ...validNote, category: "other" },
        { ...validNote, source: "bad" },
        { ...validNote, source: { kind: "agent_decision", extra: 1 } },
        { ...validNote, source: { kind: "unknown" } },
    ]) {
        assert.throws(() => assertValidTrajectoryEventDraft(draftOf("context_note_declared", badNote)), TrajectoryProtocolError);
    }

    const validStage = {
        type: "run_stage_declared",
        stageId: "s1",
        revision: 1,
        target: "refactor",
        acceptanceCriteria: ["crap < 10"],
        previousStageResultRef: { stageId: "s0", sequence: 0 },
    };
    assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draftOf("run_stage_declared", validStage)));
    for (const badStage of [
        { ...validStage, acceptanceCriteria: [] },
        { ...validStage, previousStageResultRef: "bad" },
        { ...validStage, previousStageResultRef: { stageId: "s0", sequence: -1 } },
    ]) {
        assert.throws(() => assertValidTrajectoryEventDraft(draftOf("run_stage_declared", badStage)), TrajectoryProtocolError);
    }

    assert.doesNotThrow(() => assertValidTrajectoryEventDraft(draftOf("ask_user_answered", {
        type: "ask_user_answered",
        requestId: "req-1",
        answers: [{ questionId: "q1", optionIds: ["o1"], otherText: "note" }],
    })));
    for (const badAnswer of [
        { type: "ask_user_answered", requestId: "", answers: [] },
        { type: "ask_user_answered", requestId: "req-1", answers: "bad" },
        { type: "ask_user_answered", requestId: "req-1", answers: [{ questionId: "q1", optionIds: [""] }] },
        { type: "ask_user_answered", requestId: "req-1", answers: [{ questionId: "q1", optionIds: ["o1"], otherText: 123 }] },
    ]) {
        assert.throws(() => assertValidTrajectoryEventDraft(draftOf("ask_user_answered", badAnswer)), TrajectoryProtocolError);
    }
});
