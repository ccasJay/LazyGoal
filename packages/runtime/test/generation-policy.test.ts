import assert from "node:assert/strict";
import { test } from "node:test";

import { ExecutionLifecycleEmitter, type ExecutionLifecycleReport } from "../src/execution-lifecycle";
import {
    classifyGenerationReplayability,
    classifyGenerationTermination,
    classifyTruncationTermination,
    createGenerationSupervisionFacts,
    planContextOverflowRecovery,
    planTruncationRecovery,
    reduceGenerationState,
    sampleGenerationSpeed,
    summarizeGenerationSpeed,
    type GenerationState,
    type GenerationTerminationKind,
} from "../src/generation-policy";

function emit(report: ExecutionLifecycleReport, clock: { now: number }) {
    const emitter = new ExecutionLifecycleEmitter({ clock: () => clock.now });
    return emitter.report(report);
}

const identity = { goalId: "goal-1", runId: "run-1", stepIndex: 1 } as const;

function before(clock: { now: number }, stage: "decide" | "think" = "decide", repair = false) {
    return emit({ kind: "BeforeModelRequest", ...identity, stage, repair }, clock);
}

function started(clock: { now: number }, modelCallId = "call-1", stage: "decide" | "think" = "decide") {
    return emit({ kind: "ModelResponseStarted", ...identity, stage, modelCallId }, clock);
}

function progress(
    clock: { now: number },
    fact: Omit<Extract<ExecutionLifecycleReport, { readonly kind: "ModelResponseProgress" }>,
        "kind" | "goalId" | "runId" | "stepIndex" | "stage" | "modelCallId">,
) {
    return emit({
        kind: "ModelResponseProgress",
        ...identity,
        stage: "decide",
        modelCallId: "call-1",
        ...fact,
    }, clock);
}

function completed(clock: { now: number }, durationMs = 0) {
    return emit({ kind: "AfterModelResponse", ...identity, stage: "decide", repair: false, durationMs }, clock);
}

test("统一终止分类覆盖完成、取消、截断类型、超窗与请求失败", () => {
    assert.equal(classifyGenerationTermination({ outcome: "completed" }), "complete");
    assert.equal(classifyGenerationTermination({ outcome: "cancelled" }), "cancelled");
    assert.equal(classifyGenerationTermination({
        outcome: "failed", failureKind: "output_truncated",
    }), "unknown_truncated");
    assert.equal(classifyGenerationTermination({
        outcome: "failed", failureKind: "output_truncated", outputKind: "reasoning_only",
    }), "reasoning_truncated");
    assert.equal(classifyGenerationTermination({
        outcome: "failed", failureKind: "output_truncated", outputKind: "tool_arguments",
    }), "tool_arguments_truncated");
    assert.equal(classifyGenerationTermination({
        outcome: "failed", failureKind: "output_truncated", outputKind: "visible_text",
    }), "text_truncated");
    assert.equal(classifyGenerationTermination({
        outcome: "failed", failureKind: "context_window",
    }), "context_overflow");
    for (const failureKind of ["transient", "request_failure", "unknown"] as const) {
        assert.equal(classifyGenerationTermination({ outcome: "failed", failureKind }), "request_failed");
    }
    assert.equal(classifyTruncationTermination("reasoning_only"), "reasoning_truncated");
    assert.equal(classifyTruncationTermination("tool_arguments"), "tool_arguments_truncated");
    assert.equal(classifyTruncationTermination("visible_text"), "text_truncated");
    assert.equal(classifyTruncationTermination(undefined), "unknown_truncated");
});

test("生成状态记录请求计时、阶段时长与缺失测量保持未知", () => {
    const clock = { now: 1_000 };
    let state: GenerationState | undefined;
    state = reduceGenerationState(state, before(clock, "decide", false));
    clock.now = 1_100;
    state = reduceGenerationState(state, started(clock));
    clock.now = 1_200;
    state = reduceGenerationState(state, progress(clock, { phase: "block_started", blockIndex: 0, blockType: "reasoning" }));
    clock.now = 1_300;
    state = reduceGenerationState(state, progress(clock, { phase: "block_delta", blockIndex: 0, deltaKind: "reasoning", size: 4 }));
    clock.now = 1_500;
    state = reduceGenerationState(state, progress(clock, { phase: "block_started", blockIndex: 1, blockType: "text" }));
    clock.now = 1_600;
    state = reduceGenerationState(state, progress(clock, { phase: "block_delta", blockIndex: 1, deltaKind: "text", size: 7 }));
    clock.now = 2_000;
    state = reduceGenerationState(state, completed(clock, 100));

    assert.ok(state);
    assert.equal(state.stage, "decide");
    assert.equal(state.modelCallId, "call-1");
    assert.equal(state.requestStartedAt, 1_000);
    assert.equal(state.firstResponseEventAt, 1_100);
    assert.equal(state.firstValidOutputAt, 1_500);
    assert.equal(state.endedAt, 2_000);
    assert.equal(state.firstResponseLatencyMs, 100);
    assert.equal(state.requestDurationMs, 1_000);
    assert.equal(state.generationDurationMs, 900);
    assert.equal(state.reasoningStartedAt, 1_200);
    assert.equal(state.reasoningEndedAt, 1_500);
    assert.equal(state.reasoningDurationMs, 300);
    assert.equal(state.visibleTextStartedAt, 1_500);
    assert.equal(state.visibleTextEndedAt, 2_000);
    assert.equal(state.visibleTextDurationMs, 500);
    assert.equal(state.toolArgumentsStartedAt, undefined);
    assert.equal(state.toolArgumentsEndedAt, undefined);
    assert.equal(state.toolArgumentsDurationMs, undefined);
    assert.equal(state.outputTokens, undefined);
    assert.equal(state.outputTokensSource, "unknown");
    assert.equal(state.termination, "complete");
});

test("截断失败关闭当前阶段并记录输出类型与实报输出 Token", () => {
    const clock = { now: 100 };
    let state: GenerationState | undefined;
    state = reduceGenerationState(state, before(clock));
    clock.now = 150;
    state = reduceGenerationState(state, started(clock));
    clock.now = 400;
    state = reduceGenerationState(state, progress(clock, { phase: "block_started", blockIndex: 0, blockType: "tool_call" }));
    clock.now = 450;
    state = reduceGenerationState(state, progress(clock, { phase: "block_delta", blockIndex: 0, deltaKind: "tool_arguments", size: 9 }));
    clock.now = 700;
    state = reduceGenerationState(state, emit({
        kind: "ModelRequestFailed",
        ...identity,
        stage: "decide",
        attempt: 1,
        failureKind: "output_truncated",
        outputKind: "tool_arguments",
        outputTokens: 42,
        modelCallId: "call-1",
        willRetry: true,
    }, clock));

    assert.ok(state);
    assert.equal(state.termination, "tool_arguments_truncated");
    assert.equal(state.outputKind, "tool_arguments");
    assert.equal(state.outputTokens, 42);
    assert.equal(state.outputTokensSource, "provider_reported");
    assert.equal(state.toolArgumentsStartedAt, 400);
    assert.equal(state.toolArgumentsEndedAt, 700);
    assert.equal(state.toolArgumentsDurationMs, 300);
    assert.equal(state.reasoningDurationMs, undefined);
    assert.equal(state.visibleTextDurationMs, undefined);
    assert.equal(state.firstValidOutputAt, 400);
    assert.equal(state.generationDurationMs, 550);
});

test("非流式响应只有总时长时阶段时长保持未知且可读取生成速度样本", () => {
    const clock = { now: 100 };
    let state: GenerationState | undefined;
    state = reduceGenerationState(state, before(clock));
    clock.now = 150;
    state = reduceGenerationState(state, started(clock));
    clock.now = 900;
    state = reduceGenerationState(state, progress(clock, {
        phase: "response_completed", size: 1, hasToolCalls: false, outputTokens: 30,
    }));
    clock.now = 1_000;
    state = reduceGenerationState(state, completed(clock));

    assert.ok(state);
    assert.equal(state.firstResponseLatencyMs, 50);
    assert.equal(state.generationDurationMs, 850);
    assert.equal(state.firstValidOutputAt, 900);
    assert.equal(state.reasoningDurationMs, undefined);
    assert.equal(state.visibleTextDurationMs, undefined);
    assert.equal(state.toolArgumentsDurationMs, undefined);
    assert.equal(state.outputTokens, 30);
    assert.equal(state.outputTokensSource, "provider_reported");
    const sample = sampleGenerationSpeed(state);
    assert.deepEqual(sample, { outputTokens: 30, durationMs: 850 });
    const summary = summarizeGenerationSpeed([sample!]);
    assert.equal(summary.sampleCount, 1);
    assert.ok(Math.abs(summary.averageOutputTokensPerSecond! - (30 / 0.85)) < 1e-9);
    assert.ok(Math.abs(summary.latestOutputTokensPerSecond! - (30 / 0.85)) < 1e-9);
});

test("取消与缺失端点不伪造阶段时长或速度", () => {
    const clock = { now: 500 };
    let state: GenerationState | undefined;
    state = reduceGenerationState(state, before(clock));
    clock.now = 800;
    state = reduceGenerationState(state, emit({
        kind: "BeforeTermination", ...identity, outcome: "cancelled", reason: "user_interrupt",
    }, clock));
    assert.ok(state);
    assert.equal(state.termination, "cancelled");
    assert.equal(state.requestDurationMs, 300);
    assert.equal(state.firstResponseEventAt, undefined);
    assert.equal(state.firstResponseLatencyMs, undefined);
    assert.equal(state.generationDurationMs, undefined);
    assert.equal(state.reasoningDurationMs, undefined);
    assert.equal(sampleGenerationSpeed(state), undefined);

    const summary = summarizeGenerationSpeed([]);
    assert.equal(summary.sampleCount, 0);
    assert.equal(summary.averageOutputTokensPerSecond, undefined);
    assert.equal(summary.latestOutputTokensPerSecond, undefined);
    const two = summarizeGenerationSpeed([
        { outputTokens: 100, durationMs: 2_000 },
        { outputTokens: 50, durationMs: 500 },
    ]);
    assert.equal(two.sampleCount, 2);
    assert.equal(two.averageOutputTokensPerSecond, 60);
    assert.equal(two.latestOutputTokensPerSecond, 100);
    assert.equal(summarizeGenerationSpeed([
        { outputTokens: 10, durationMs: 0 },
        { outputTokens: -1, durationMs: 100 },
        { outputTokens: 1.5, durationMs: 100 },
    ]).sampleCount, 0);
});

test("截断恢复计划按类型选择动作，升级策略且不循环相同条件", () => {
    const reasoningFirst = planTruncationRecovery({
        termination: "reasoning_truncated",
        attemptsStarted: 1,
    });
    assert.equal(reasoningFirst.action, "reduce_scope");
    assert.equal(reasoningFirst.retryable, true);
    assert.equal(reasoningFirst.strategyChanged, true);

    const reasoningSecond = planTruncationRecovery({
        termination: "reasoning_truncated",
        previousTermination: "reasoning_truncated",
        attemptsStarted: 2,
    });
    assert.equal(reasoningSecond.action, "minimal_complete_action");
    assert.equal(reasoningSecond.retryable, true);
    assert.equal(reasoningSecond.strategyChanged, true);

    const reasoningExhausted = planTruncationRecovery({
        termination: "reasoning_truncated",
        previousTermination: "reasoning_truncated",
        attemptsStarted: 3,
    });
    assert.equal(reasoningExhausted.action, "stop");
    assert.equal(reasoningExhausted.retryable, false);
    assert.equal(reasoningExhausted.reason, "attempt_limit_exhausted");

    const toolFirst = planTruncationRecovery({
        termination: "tool_arguments_truncated",
        attemptsStarted: 1,
    });
    assert.equal(toolFirst.action, "smaller_atomic_action");
    const toolSecond = planTruncationRecovery({
        termination: "tool_arguments_truncated",
        previousTermination: "tool_arguments_truncated",
        attemptsStarted: 2,
    });
    assert.equal(toolSecond.action, "minimal_complete_action");
    assert.equal(toolSecond.retryable, true);

    const textUnsupportedFirst = planTruncationRecovery({
        termination: "text_truncated",
        attemptsStarted: 1,
    });
    assert.equal(textUnsupportedFirst.action, "discard_partial_then_minimal");
    assert.equal(textUnsupportedFirst.retryable, true);
    const textUnsupportedSecond = planTruncationRecovery({
        termination: "text_truncated",
        previousTermination: "text_truncated",
        attemptsStarted: 2,
    });
    assert.equal(textUnsupportedSecond.action, "stop");
    assert.equal(textUnsupportedSecond.reason, "strategy_exhausted");

    const textSupportedFirst = planTruncationRecovery({
        termination: "text_truncated",
        attemptsStarted: 1,
        supportsContinuation: true,
    });
    assert.equal(textSupportedFirst.action, "continue_output");
    assert.equal(textSupportedFirst.retryable, true);
    const textSupportedSecond = planTruncationRecovery({
        termination: "text_truncated",
        previousTermination: "text_truncated",
        attemptsStarted: 2,
        supportsContinuation: true,
    });
    assert.equal(textSupportedSecond.action, "minimal_complete_action");
    assert.equal(textSupportedSecond.retryable, true);

    const unknownFirst = planTruncationRecovery({
        termination: "unknown_truncated",
        attemptsStarted: 1,
    });
    assert.equal(unknownFirst.action, "minimal_complete_action");
    assert.equal(unknownFirst.retryable, true);
    assert.equal(unknownFirst.strategyChanged, true);
    const unknownSecond = planTruncationRecovery({
        termination: "unknown_truncated",
        previousTermination: "unknown_truncated",
        attemptsStarted: 2,
    });
    assert.equal(unknownSecond.action, "stop");
    assert.equal(unknownSecond.retryable, false);
    assert.equal(unknownSecond.reason, "repeated_unknown_truncation");
    assert.equal(unknownSecond.strategyChanged, false);

    assert.equal(planTruncationRecovery({
        termination: "reasoning_truncated", attemptsStarted: 1, budgetAvailable: false,
    }).reason, "budget_unavailable");
    assert.equal(planTruncationRecovery({
        termination: "reasoning_truncated", attemptsStarted: 1, requestIdentified: false,
    }).reason, "request_unidentified");
    assert.equal(planTruncationRecovery({
        termination: "tool_arguments_truncated",
        previousTermination: "reasoning_truncated",
        attemptsStarted: 2,
    }).action, "smaller_atomic_action");
});

test("上下文超窗规划复用既有压缩恢复，网络失败按输出与已提交效果分类可重放性", () => {
    assert.deepEqual(planContextOverflowRecovery({ contextRecoveryUsed: false }), {
        action: "context_compaction", retryable: true,
    });
    const used = planContextOverflowRecovery({ contextRecoveryUsed: true });
    assert.equal(used.action, "stop");
    assert.equal(used.retryable, false);
    assert.equal(used.reason, "context_recovery_used");
    const noBudget = planContextOverflowRecovery({ contextRecoveryUsed: false, budgetAvailable: false });
    assert.equal(noBudget.action, "stop");
    assert.equal(noBudget.reason, "budget_unavailable");

    const safe = classifyGenerationReplayability({ termination: "request_failed" });
    assert.equal(safe.replayability, "safe_replay");
    assert.equal(safe.action, "replay_request");
    const cleanup = classifyGenerationReplayability({
        termination: "request_failed", outputObserved: true,
    });
    assert.equal(cleanup.replayability, "cleanup_then_replay");
    assert.equal(cleanup.action, "cleanup_then_replay");
    const persisted = classifyGenerationReplayability({
        termination: "request_failed", partialTextPersisted: true,
    });
    assert.equal(persisted.replayability, "cleanup_then_replay");
    const committed = classifyGenerationReplayability({
        termination: "request_failed", committedToolAction: true,
    });
    assert.equal(committed.replayability, "not_replayable");
    assert.equal(committed.action, "stop");
    assert.equal(committed.reason, "committed_tool_action");
    for (const termination of ["cancelled", "context_overflow", "tool_arguments_truncated"] as const satisfies readonly GenerationTerminationKind[]) {
        const decision = classifyGenerationReplayability({ termination });
        assert.equal(decision.replayability, "not_replayable", termination);
        assert.equal(decision.action, "stop", termination);
    }
});

test("监督事实从最近历史暴露前一终止类型与已完成请求速度", () => {
    const clock = { now: 0 };
    function completedState(start: number, end: number, tokens: number): GenerationState {
        clock.now = start;
        let state = reduceGenerationState(undefined, before(clock));
        clock.now = start + 1;
        state = reduceGenerationState(state, started(clock));
        clock.now = end;
        state = reduceGenerationState(state, progress(clock, {
            phase: "response_completed", size: 1, hasToolCalls: false, outputTokens: tokens,
        }));
        state = reduceGenerationState(state, completed(clock));
        assert.ok(state);
        return state;
    }
    const first = completedState(0, 1_001, 100);
    const facts = createGenerationSupervisionFacts(undefined, [first]);
    assert.equal(facts.previousTermination, "complete");
    assert.deepEqual(facts.recentTerminations, ["complete"]);
    assert.equal(facts.speed.sampleCount, 1);
    assert.ok((facts.speed.averageOutputTokensPerSecond ?? 0) > 0);
});
