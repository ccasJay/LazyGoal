import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    GoalCoordinator,
    Runner,
    transition,
    type AgentDecision,
    type AgentProfile,
    type DecideStageResult,
    type Goal,
    type JsonValue,
    type RunScheduler,
    type StepExecutionInput,
    type StepExecutor,
    type ThinkStageResult,
} from "../src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { createToolRegistration, InMemoryToolRegistry, type ToolRegistration } from "../../tool-core/src/index";
import { createTestBinding, openObjectSchema } from "../../tool-core/test/binding-fixtures";
import { readVerificationWorkspace } from "../../sandbox/src/index";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";

const profileFor = (toolIds: readonly string[], id = "finalization-runtime-profile"): AgentProfile => ({
    id,
    systemPrompt: "Test finalization runtime paths.",
    instructions: [],
    toolIds,
});

const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

function baseGoal(id: string, options: {
    readonly intent?: string;
    readonly toolIds?: readonly string[];
    readonly maxSteps?: number;
    readonly maxModelRequests?: number;
    readonly timeoutMs?: number;
} = {}): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        promptBundleVersion: 1,
        id,
        intent: options.intent ?? "Finish the task",
        profile: profileFor(options.toolIds ?? []),
        runId: `${id}-run`,
        maxSteps: options.maxSteps ?? 8,
        ...(options.maxModelRequests === undefined ? {} : { maxModelRequests: options.maxModelRequests }),
        ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
    });
    return {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                exposedToolIds: [...(options.toolIds ?? [])],
            },
        },
    };
}

function writeRegistration(): ToolRegistration {
    return createToolRegistration({
        definition: {
            id: "write_file",
            description: "Test write tool",
            inputBinding: createTestBinding("test.finalization.write", openObjectSchema()),
            isReadOnly: false,
        },
        replayPolicy: "manual",
        exactFileChanges: true,
        validate: () => ({ ok: true }),
        async execute(request) {
            const input = request.input as { readonly path?: unknown };
            const path = typeof input.path === "string" ? input.path : "src/app.ts";
            request.context?.recordFileChange?.({ path, before: null, after: sha("written") });
            return { kind: "success", output: {}, summary: "written" };
        },
    });
}

function executorOf(
    next: (input: StepExecutionInput, call: number) => DecideStageResult | Promise<DecideStageResult>,
): StepExecutor {
    let calls = 0;
    return {
        async decide(input): Promise<DecideStageResult> {
            calls += 1;
            return await next(input, calls);
        },
        async think(): Promise<ThinkStageResult> {
            throw new Error("unexpected Think call");
        },
    };
}

function toolCall(actionId: string, toolId: string, input: JsonValue): AgentDecision {
    return { kind: "tool_call", action: { actionId, toolId, input } };
}

function completeDecision(): AgentDecision {
    return { kind: "complete", summary: "模型声称完成", evidenceSequences: [] };
}

function deferred(): { readonly promise: Promise<void>; readonly resolve: () => void } {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => { resolve = done; });
    return { promise, resolve };
}

test("normal completion commits finalization in the terminal Snapshot and derives verified from workspace evidence", async t => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-finalization-verified-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, "out.json"), "{}");
    const workspace = await readVerificationWorkspace(root);
    assert.ok(workspace);
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = baseGoal("goal-final-verified", {
        intent: "check: test -s out.json",
        toolIds: ["bash"],
    });
    await store.save(goal);
    const bash = createToolRegistration({
        definition: {
            id: "bash",
            description: "Test bash",
            inputBinding: createTestBinding("test.finalization.bash", openObjectSchema()),
            isReadOnly: false,
        },
        replayPolicy: "manual",
        validate: () => ({ ok: true }),
        async execute() {
            return {
                kind: "success",
                output: { exitCode: 0, stdout: "", verificationStamp: workspace.stamp },
                summary: "ok",
            };
        },
    });
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        workspaceRoot: root,
        toolRegistry: new InMemoryToolRegistry([bash]),
        toolPolicy: { evaluate: () => "allow" },
        executor: executorOf((_input, call) => call === 1
            ? { kind: "decision", decision: toolCall("check-1", "bash", { command: "test -s out.json" }) }
            : { kind: "decision", decision: completeDecision() }),
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(result.ok && result.state.status, "completed");
    const saved = await store.restore(goal.id);
    assert.ok(saved);
    const finalization = saved.state.run.finalization;
    assert.ok(finalization);
    assert.equal(finalization.status, "completed");
    assert.equal(finalization.terminationReason, "completed");
    assert.equal(finalization.deliveryStatus, "verified");
    assert.equal(finalization.evidence.some((item) => item.proofKind === "artifact_exists"
        && item.status === "passed" && item.freshness === "current"), true);
    assert.equal(finalization.deliverables.some((item) => item.path === "src/app.ts"), false);
    assert.equal(trajectory.events.some((event) => event.eventType.includes("final")), false);
    assert.deepEqual(result.ok && result.state.finalization, finalization);
});

test("model-text answer, explicit fail, and executor exception all finalize atomically", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = baseGoal("goal-final-answer");
    await store.save(goal);
    const answer = await new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorOf(() => ({
            kind: "decision",
            decision: completeDecision(),
            publicTextBlocks: [{ index: 0, text: "最终答复正文" }],
        })),
    }).runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(answer.ok && answer.state.status, "completed");
    const answered = (await store.restore(goal.id))!;
    assert.equal(answered.state.run.finalization?.terminationReason, "completed");
    assert.equal(answered.state.run.finalization?.deliveryStatus, "unverified");
    assert.equal(answered.state.messages.at(-1)?.content, "模型声称完成");
    assert.equal(trajectory.events.some((event) => event.eventType === "run_completed"), true);

    const failedGoal = baseGoal("goal-final-fail-decision");
    await store.save(failedGoal);
    const failed = await new Runner({
        store,
        trajectoryStore: new InMemoryTrajectoryStore(),
        executor: executorOf(() => ({ kind: "decision", decision: { kind: "fail", error: "cannot continue" } })),
    }).runUntilBlocked({ goalId: failedGoal.id, runId: failedGoal.state.run.id });
    assert.equal(failed.ok && failed.state.status, "failed");
    const failedSaved = (await store.restore(failedGoal.id))!;
    assert.equal(failedSaved.state.run.finalization?.terminationReason, "agent_failed");
    assert.equal(failedSaved.state.run.finalization?.stopCode, "AGENT_DECISION_FAILED");
    assert.equal(failedSaved.state.run.finalization?.failure?.summary, "cannot continue");

    const executorGoal = baseGoal("goal-final-executor-failure");
    await store.save(executorGoal);
    const crashed = await new Runner({
        store,
        trajectoryStore: new InMemoryTrajectoryStore(),
        executor: executorOf(() => { throw new Error("executor exploded"); }),
    }).runUntilBlocked({ goalId: executorGoal.id, runId: executorGoal.state.run.id });
    assert.equal(crashed.ok && crashed.state.status, "failed");
    const crashedSaved = (await store.restore(executorGoal.id))!;
    assert.equal(crashedSaved.state.run.finalization?.terminationReason, "execution_error");
    assert.equal(crashedSaved.state.run.finalization?.stopCode, "INVALID_AGENT_DECISION");
    assert.match(crashedSaved.state.run.finalization?.failure?.summary ?? "", /executor exploded/u);
});

test("step, request, and time limits finalize as partial when committed deliverables exist", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const registry = new InMemoryToolRegistry([writeRegistration()]);

    const stepGoal = baseGoal("goal-final-steps", { toolIds: ["write_file"], maxSteps: 1 });
    await store.save(stepGoal);
    const stepResult = await new Runner({
        store,
        trajectoryStore: trajectory,
        toolRegistry: registry,
        toolPolicy: { evaluate: () => "allow" },
        executor: executorOf((_input, call) => call === 1
            ? { kind: "decision", decision: toolCall("write-1", "write_file", { path: "src/step.ts" }) }
            : { kind: "decision", decision: completeDecision() }),
    }).runUntilBlocked({ goalId: stepGoal.id, runId: stepGoal.state.run.id });
    assert.equal(stepResult.ok && stepResult.state.status, "failed");
    const stepSaved = (await store.restore(stepGoal.id))!;
    assert.equal(stepSaved.state.run.stopReason?.kind, "max_steps_exceeded");
    assert.equal(stepSaved.state.run.finalization?.terminationReason, "max_steps_exceeded");
    assert.equal(stepSaved.state.run.finalization?.stopCode, "MAX_STEPS_EXCEEDED");
    assert.equal(stepSaved.state.run.finalization?.deliveryStatus, "partial");
    assert.equal(stepSaved.state.run.finalization?.deliverables[0]?.path, "src/step.ts");

    const requestGoal = baseGoal("goal-final-requests", { toolIds: ["write_file"], maxModelRequests: 1 });
    await store.save(requestGoal);
    const requestResult = await new Runner({
        store,
        trajectoryStore: trajectory,
        toolRegistry: registry,
        toolPolicy: { evaluate: () => "allow" },
        executor: executorOf(async (input, call) => {
            await input.modelRequestMeter?.admit();
            return call === 1
                ? { kind: "decision", decision: toolCall("write-2", "write_file", { path: "src/request.ts" }) }
                : { kind: "decision", decision: completeDecision() };
        }),
    }).runUntilBlocked({ goalId: requestGoal.id, runId: requestGoal.state.run.id });
    assert.equal(requestResult.ok && requestResult.state.status, "failed");
    const requestSaved = (await store.restore(requestGoal.id))!;
    assert.equal(requestSaved.state.run.finalization?.terminationReason, "max_model_requests_exceeded");
    assert.equal(requestSaved.state.run.finalization?.deliveryStatus, "partial");

    const timeGoal = baseGoal("goal-final-time", { toolIds: ["write_file"], timeoutMs: 120 });
    await store.save(timeGoal);
    const timeResult = await new Runner({
        store,
        trajectoryStore: trajectory,
        toolRegistry: registry,
        toolPolicy: { evaluate: () => "allow" },
        executor: executorOf((input, call): Promise<DecideStageResult> | DecideStageResult => {
            if (call === 1) {
                return { kind: "decision", decision: toolCall("write-3", "write_file", { path: "src/time.ts" }) };
            }
            return new Promise<DecideStageResult>((_resolve, reject) => {
                const signal = input.control?.signal;
                if (signal?.aborted) { reject(new Error("aborted")); return; }
                signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
            });
        }),
    }).runUntilBlocked({ goalId: timeGoal.id, runId: timeGoal.state.run.id });
    assert.equal(timeResult.ok && timeResult.state.status, "failed");
    const timeSaved = (await store.restore(timeGoal.id))!;
    assert.equal(timeSaved.state.run.finalization?.terminationReason, "time_limit_exceeded");
    assert.equal(timeSaved.state.run.finalization?.deliveryStatus, "partial");
});

test("execution failure and tool failure finalize without evidence masking the terminal transition", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const failingToolGoal = baseGoal("goal-final-tool-error", { toolIds: ["write_file"] });
    await store.save(failingToolGoal);
    const failing = createToolRegistration({
        definition: {
            id: "write_file",
            description: "Fail",
            inputBinding: createTestBinding("test.finalization.fail", openObjectSchema()),
            isReadOnly: false,
        },
        replayPolicy: "safe",
        validate: () => ({ ok: true }),
        async execute() {
            throw new Error("tool exploded");
        },
    });
    const result = await new Runner({
        store,
        trajectoryStore: trajectory,
        toolRegistry: new InMemoryToolRegistry([failing]),
        toolPolicy: { evaluate: () => "allow" },
        executor: executorOf(() => ({ kind: "decision", decision: toolCall("fail-1", "write_file", {}) })),
    }).runUntilBlocked({ goalId: failingToolGoal.id, runId: failingToolGoal.state.run.id });
    assert.equal(result.ok && result.state.status, "failed");
    const saved = (await store.restore(failingToolGoal.id))!;
    assert.equal(saved.state.run.finalization?.terminationReason, "execution_error");
    assert.equal(saved.state.run.finalization?.stopCode, "TOOL_EXECUTION_ERROR");
    assert.equal(saved.state.run.finalization?.deliveryStatus, "unknown");
    assert.match(saved.state.run.finalization?.failure?.summary ?? "", /tool exploded/u);

    const unavailableGoal = baseGoal("goal-final-unavailable-workspace", { intent: "check: npm test" });
    await store.save(unavailableGoal);
    const unavailable = await new Runner({
        store,
        trajectoryStore: trajectory,
        workspaceRoot: join(tmpdir(), "lazygoal-missing-workspace-finalization"),
        executor: executorOf(() => ({ kind: "decision", decision: completeDecision() })),
    }).runUntilBlocked({ goalId: unavailableGoal.id, runId: unavailableGoal.state.run.id });
    assert.equal(unavailable.ok && unavailable.state.status, "completed");
    const unavailableSaved = (await store.restore(unavailableGoal.id))!;
    assert.equal(unavailableSaved.state.run.finalization?.status, "completed");
    assert.equal(unavailableSaved.state.run.finalization?.deliveryStatus, "unverified");
});

test("user interruption and blocked settlement preserve cancellation priority and idempotency", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = baseGoal("goal-final-interrupt", { toolIds: ["write_file"] });
    await store.save(goal);
    const entered = deferred();
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        toolRegistry: new InMemoryToolRegistry([writeRegistration()]),
        toolPolicy: { evaluate: () => "allow" },
        executor: executorOf((input, call) => {
            if (call === 1) return { kind: "decision", decision: toolCall("write-int", "write_file", { path: "src/interrupted.ts" }) };
            entered.resolve();
            return new Promise<DecideStageResult>((_resolve, reject) => {
                const signal = input.control?.signal;
                signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
            });
        }),
    });
    const execution = runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    await entered.promise;
    const intercepted = await runner.interrupt({ goalId: goal.id, runId: goal.state.run.id }, "interrupt-final-1");
    assert.equal(intercepted.ok, true);
    const result = await execution;
    assert.equal(result.ok && result.state.status, "cancelled");
    const cancelled = (await store.restore(goal.id))!;
    assert.equal(cancelled.state.run.finalization?.terminationReason, "user_interrupt");
    assert.equal(cancelled.state.run.finalization?.deliveryStatus, "partial");
    assert.equal(cancelled.state.run.finalization?.deliverables.some((item) => item.path === "src/interrupted.ts"), true);
    assert.equal(cancelled.state.messageQueue?.pause?.reason, "user_interrupt");

    const waitingGoal = baseGoal("goal-final-blocked");
    await store.save(waitingGoal);
    const waitingRunner = new Runner({
        store,
        trajectoryStore: new InMemoryTrajectoryStore(),
        executor: executorOf(() => ({ kind: "decision", decision: { kind: "wait", reason: "blocked" } })),
    });
    const waitingResult = await waitingRunner.runUntilBlocked({ goalId: waitingGoal.id, runId: waitingGoal.state.run.id });
    assert.equal(waitingResult.ok && waitingResult.state.status, "waiting");
    const waitingSaved = (await store.restore(waitingGoal.id))!;
    assert.equal(waitingSaved.state.run.finalization, undefined);

    const waitingInterruptGoal = baseGoal("goal-final-waiting-interrupt");
    await store.save(waitingInterruptGoal);
    const waitingInterruptRunner = new Runner({
        store,
        trajectoryStore: new InMemoryTrajectoryStore(),
        executor: executorOf(() => ({ kind: "decision", decision: { kind: "wait", reason: "blocked" } })),
    });
    const waitingInterruptResult = await waitingInterruptRunner.runUntilBlocked({
        goalId: waitingInterruptGoal.id,
        runId: waitingInterruptGoal.state.run.id,
    });
    assert.equal(waitingInterruptResult.ok && waitingInterruptResult.state.status, "waiting");
    const interruptedWaiting = await waitingInterruptRunner.interrupt(
        { goalId: waitingInterruptGoal.id, runId: waitingInterruptGoal.state.run.id },
        "interrupt-waiting-1",
    );
    assert.equal(interruptedWaiting.ok, true);
    const waitingInterruptedSaved = (await store.restore(waitingInterruptGoal.id))!;
    assert.equal(waitingInterruptedSaved.state.run.status, "cancelled");
    assert.equal(waitingInterruptedSaved.state.run.finalization?.terminationReason, "user_interrupt");
    assert.equal(waitingInterruptedSaved.state.run.finalization?.status, "cancelled");
    assert.equal(waitingInterruptedSaved.state.messageQueue?.pause?.reason, "user_interrupt");

    const settled = await waitingRunner.settleExitedBlockedRun(
        { goalId: waitingGoal.id, runId: waitingGoal.state.run.id },
        "execution_owner_exited",
    );
    assert.deepEqual(settled, { ok: true, goalId: waitingGoal.id, runId: waitingGoal.state.run.id, alreadySettled: false });
    const settledSaved = (await store.restore(waitingGoal.id))!;
    assert.equal(settledSaved.state.run.status, "cancelled");
    assert.equal(settledSaved.state.run.finalization?.terminationReason, "blocked_run_settled");
    assert.equal(settledSaved.state.run.finalization?.stopCode, "BLOCKED_RUN_SETTLED");
    assert.equal(settledSaved.state.run.finalization?.deliveryStatus, "unknown");
    assert.deepEqual(settledSaved.state.messageQueue?.pause, { reason: "user_interrupt", runId: waitingGoal.state.run.id });
    const repeat = await waitingRunner.settleExitedBlockedRun(
        { goalId: waitingGoal.id, runId: waitingGoal.state.run.id },
        "execution_owner_exited",
    );
    assert.equal(repeat.ok && repeat.alreadySettled, true);
    assert.deepEqual((await store.restore(waitingGoal.id))?.state.run.finalization, settledSaved.state.run.finalization);
});

test("dismissing an architecture proposal disables retry in the preserved finalization", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        promptBundleVersion: 1,
        id: "goal-final-proposal",
        intent: "propose architecture",
        profile: profileFor([]),
        runId: "run-proposal",
    });
    const started = created.state.run;
    const running = { ...started, status: "running" as const };
    const failed = transition(running, {
        kind: "execution_error",
        code: "MODEL_REQUEST_FAILED",
        message: "timeout",
    });
    assert.equal(failed.ok, true);
    if (!failed.ok) return;
    const goal: Goal = {
        ...created,
        state: {
            ...created.state,
            run: {
                ...failed.state,
                purpose: "architecture-proposal",
                finalization: {
                    status: "failed",
                    terminationReason: "execution_error",
                    stopCode: "MODEL_REQUEST_FAILED",
                    deliveryStatus: "unknown",
                    deliverables: [],
                    evidence: [],
                    unmetConditions: [],
                    recovery: { modelStageRetryable: true, unknownActionOutcome: false },
                },
            },
        },
    };
    await store.save(goal);
    const coordinator = new GoalCoordinator({
        store,
        scheduler: { async schedule(ref) { return { ok: true, state: (await store.restore(ref.goalId))!.state.run }; } },
        trajectoryStore: trajectory,
    });
    const dismissed = await coordinator.dismissArchitectureProposal({ goalId: goal.id, runId: goal.state.run.id });
    assert.deepEqual(dismissed, { ok: true });
    const saved = (await store.restore(goal.id))!;
    assert.equal(saved.state.run.architectureProposalDismissed, true);
    assert.equal(saved.state.run.finalization?.recovery.modelStageRetryable, false);
    assert.equal(saved.state.run.finalization?.recovery.unknownActionOutcome, false);
});

test("continue archives finalization into completedRuns and starts a clean Run", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = baseGoal("goal-final-archive");
    await store.save(goal);
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorOf(() => ({ kind: "decision", decision: completeDecision() })),
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok && result.state.status, "completed");
    const before = (await store.restore(goal.id))!;
    const archivedFinalization = before.state.run.finalization;
    assert.ok(archivedFinalization);
    const scheduler: RunScheduler = {
        async schedule(ref) {
            const saved = await store.restore(ref.goalId);
            assert.ok(saved);
            return { ok: true, state: saved.state.run };
        },
    };
    const coordinator = new GoalCoordinator({
        store,
        scheduler,
        trajectoryStore: trajectory,
        runIdGenerator: () => "run-continued",
    });
    const continued = await coordinator.commitContinuation(
        { goalId: goal.id, runId: goal.state.run.id },
        "继续处理",
        "continue-input-1",
    );
    assert.equal(continued.ok, true);
    const after = (await store.restore(goal.id))!;
    assert.equal(after.state.run.id, "run-continued");
    assert.equal(after.state.run.status, "created");
    assert.equal(after.state.run.finalization, undefined);
    assert.equal(after.state.completedRuns?.length, 1);
    assert.deepEqual(after.state.completedRuns?.[0]?.finalization, archivedFinalization);
});
