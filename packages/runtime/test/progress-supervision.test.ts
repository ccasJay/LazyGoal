import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { InMemoryGoalStore } from "../../storage/src/index";
import { createToolRegistration } from "../../tool-core/src/index";
import { createTestBinding, openObjectSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";
import { BashTool } from "../../tools/src/index";
import {
    allocateImmutableEvent,
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    Runner,
    type AgentDecision,
    type Goal,
    type StepExecutionInput,
    type StepExecutor,
    type TrajectoryEventDraft,
} from "../src/index";
import { executionProgress } from "../src/execution-progress";
import { ExecutionLifecycleEmitter, type ExecutionLifecycleEvent } from "../src/execution-lifecycle";
import {
    assessProgress,
    assessProgressRisk,
} from "../src/progress-assessment";
import { defaultSupervisionPolicy, type SupervisionContext, type SupervisionDecision } from "../src/supervision-policy";
import { buildCommittedEvidenceIndex } from "../src/evidence-gate";
import {
    currentProtocols,
    InMemoryTrajectoryStore,
    withDiscoveredProfileTools,
} from "./current-fixtures";

function toolCall(actionId: string, toolId: string, input: Record<string, unknown>): AgentDecision {
    return { kind: "tool_call", action: { actionId, toolId, input: input as never } };
}

function complete(summary = "Done"): AgentDecision {
    return { kind: "complete", summary, evidenceSequences: [] };
}

function goalOf(input: {
    readonly id: string;
    readonly intent: string;
    readonly toolIds: readonly string[];
    readonly stage?: boolean;
}): Goal {
    const created = createGoal({
        ...currentProtocols,
        id: input.id,
        runId: `${input.id}-run`,
        promptBundleVersion: 1,
        maxSteps: 40,
        intent: input.intent,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        profile: {
            id: `${input.id}-profile`,
            systemPrompt: "Test.",
            instructions: [],
            toolIds: [...input.toolIds],
        },
    });
    if (input.stage === true) return withDiscoveredProfileTools(created);
    return {
        ...created,
        state: {
            ...created.state,
            run: { ...created.state.run, exposedToolIds: [...input.toolIds] },
        },
    };
}

function probeRegistry(output: (input: Record<string, unknown>, call: number) => string) {
    let calls = 0;
    return {
        get: (id: string) => id === "probe" ? createTestToolRegistration({
            definition: {
                id: "probe",
                description: "Progress probe",
                inputBinding: createTestBinding("test.progress.probe", openObjectSchema()),
                isReadOnly: true,
            },
            replayPolicy: "safe",
            validate: () => ({ ok: true }),
            async execute({ input }) {
                calls += 1;
                const value = (input as { n?: number }).n ?? calls;
                return { kind: "success", output: { text: output({ n: value }, calls) }, summary: "observed" };
            },
        }) : undefined,
    };
}

test("已提交批次把重复观察和干预阈值投影到监督上下文与下一步进展", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = goalOf({
        id: "progress-batch",
        intent: "Audit the repository.",
        toolIds: ["probe"],
        stage: true,
    });
    await store.save(goal);
    const inputs: StepExecutionInput[] = [];
    const assessed: { readonly event: ExecutionLifecycleEvent; readonly context: SupervisionContext; readonly decision: SupervisionDecision }[] = [];
    let modelCalls = 0;
    const executor: StepExecutor = {
        async decide(input) {
            modelCalls += 1;
            inputs.push(input);
            if (modelCalls === 1) {
                return {
                    kind: "batch",
                    decisions: [
                        toolCall("a1", "probe", { n: 1 }),
                        toolCall("a2", "probe", { n: 2 }),
                    ],
                };
            }
            return { kind: "decision", decision: complete() };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const registry = probeRegistry(() => "same-observation-secret");
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        toolRegistry: registry,
        toolPolicy: { evaluate: () => "allow" },
        supervisionPolicy: async (event, context) => {
            const decision = await defaultSupervisionPolicy(event, context);
            assessed.push({ event, context, decision });
            return decision;
        },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(modelCalls, 2, "批次不增加模型请求");
    assert.equal(inputs.length, 2);

    const finalProgress = inputs[1]?.progress;
    assert.ok(finalProgress?.assessment !== undefined);
    assert.ok(finalProgress.risk !== undefined);
    assert.equal(finalProgress.assessment.information.latestObservation, "repeated");
    assert.equal(finalProgress.assessment.information.repeatedObservationStreak, 1);
    assert.equal(finalProgress.assessment.information.status, "unchanged");
    assert.equal(finalProgress.assessment.deliverables.requirement, "not_required");
    assert.deepEqual(finalProgress.risk.signals.map((signal) => signal.code), [
        "repeated_observation",
        "no_new_evidence",
    ]);
    assert.equal(finalProgress.risk.intervention, "inform");
    const serialized = JSON.stringify(finalProgress);
    assert.equal(serialized.includes("same-observation-secret"), false);
    assert.ok(serialized.length < 4_000, "进展投影保持紧凑");
    assert.equal(JSON.stringify(finalProgress.assessment).includes("probe"), false);

    const batch = assessed.find((entry) => entry.event.kind === "AfterToolBatch");
    assert.ok(batch !== undefined);
    assert.equal(batch.context.assessment?.information.status, "unchanged");
    assert.equal(batch.context.risk?.intervention, "inform");
    assert.deepEqual(batch.decision, { kind: "Inform", guidance: "progress_risk" });
    assert.ok(assessed.some((entry) => entry.event.kind === "AfterToolExecution"
        && entry.context.assessment?.information.latestObservation === "repeated"));
    assert.ok(assessed.some((entry) => entry.event.kind === "BeforeCompletion"
        && entry.decision.kind === "Inform"));
});

test("只读审计在持续获得新观察时继续多轮探索且不产生缺失交付物或停止决定", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = goalOf({
        id: "progress-audit",
        intent: "Audit the repository and report findings.",
        toolIds: ["probe"],
        stage: true,
    });
    await store.save(goal);
    const inputs: StepExecutionInput[] = [];
    const decisions: SupervisionDecision[] = [];
    let calls = 0;
    const executor: StepExecutor = {
        async decide(input) {
            calls += 1;
            inputs.push(input);
            if (calls <= 6) {
                return { kind: "decision", decision: toolCall(`read-${calls}`, "probe", { n: calls }) };
            }
            return { kind: "decision", decision: complete() };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        toolRegistry: probeRegistry((input) => `document-${String(input.n)}`),
        toolPolicy: { evaluate: () => "allow" },
        supervisionPolicy: async (event, context) => {
            const decision = await defaultSupervisionPolicy(event, context);
            decisions.push(decision);
            return decision;
        },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(calls, 7);
    assert.equal(inputs.length, 7);
    for (const input of inputs) {
        assert.equal(input.progress?.assessment?.deliverables.requirement, "not_required");
        assert.equal(input.progress?.risk?.signals.some((signal) => signal.code === "missing_deliverable"), false);
    }
    const final = inputs.at(-1)!.progress!;
    assert.equal(typeof final.consecutiveReadOnlyTurns, "number");
    assert.equal(final.risk?.intervention, "none");
    assert.ok(decisions.every((decision) => decision.kind === "Continue"));
});

async function tempWorkspace(t: { after(fn: () => Promise<void>): void }): Promise<string> {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-progress-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    return root;
}

test("Shell 源写入产生验证债，测试通过后生成产物不会使检查过期", async (t) => {
    const root = await tempWorkspace(t);
    await mkdir(join(root, "dist"), { recursive: true });
    await writeFile(join(root, "package.json"), JSON.stringify({
        name: "progress-fixture",
        private: true,
        scripts: {
            test: "node -e \"const fs=require('node:fs'); fs.mkdirSync('dist',{recursive:true}); fs.writeFileSync('dist/out.js','generated-body'); console.log('Tests: 1 passed, 1 total');\"",
        },
    }));
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = goalOf({
        id: "progress-shell",
        intent: "Write and verify the result.",
        toolIds: ["bash"],
    });
    await store.save(goal);
    const inputs: StepExecutionInput[] = [];
    const decisions = [
        toolCall("write-src", "bash", { command: "printf 'const x = 1;' > src.js" }),
        toolCall("run-tests", "bash", { command: "npm test" }),
        complete(),
    ];
    let next = 0;
    const executor: StepExecutor = {
        async decide(input) {
            inputs.push(input);
            const decision = decisions[next++];
            if (decision === undefined) throw new Error("Unexpected decide");
            return { kind: "decision", decision };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        workspaceRoot: root,
        executor,
        toolRegistry: { get: (id) => id === "bash" ? createToolRegistration(new BashTool(root, { enableSeatbelt: false })) : undefined },
        toolPolicy: { evaluate: () => "allow" },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(next, 3);
    assert.equal((await store.restore(goal.id))?.state.run.status, "completed");

    const afterWrite = inputs[1]?.progress;
    assert.ok(afterWrite?.assessment !== undefined);
    assert.ok(afterWrite.risk !== undefined);
    assert.equal(afterWrite.assessment.verification.status, "unknown");
    assert.equal(afterWrite.assessment.verification.sourceChanged, true);
    assert.ok(afterWrite.risk.signals.some((signal) => signal.code === "verification_debt"));
    assert.equal(afterWrite.risk.intervention, "none");

    const afterTest = inputs[2]?.progress;
    assert.ok(afterTest?.assessment !== undefined);
    assert.ok(afterTest.risk !== undefined);
    assert.equal(afterTest.verification, "passed");
    assert.equal(afterTest.assessment.verification.status, "passed");
    assert.equal(afterTest.assessment.verification.sourceChanged, true);
    assert.equal(afterTest.assessment.execution.workspaceChanges, 1);
    assert.equal(afterTest.risk.signals.some((signal) => signal.code === "verification_debt"), false);
    assert.equal(afterTest.risk.signals.some((signal) => signal.code === "repeated_failure"), false);
    assert.equal(afterTest.risk.intervention, "none");
    const serialized = JSON.stringify(afterTest);
    for (const secret of ["const x = 1", "generated-body", "src.js", "dist/out.js"]) {
        assert.equal(serialized.includes(secret), false, secret);
    }
    const derived = JSON.stringify({ assessment: afterTest.assessment, risk: afterTest.risk });
    for (const text of ["npm test", "printf", "src.js", "dist/out.js"]) {
        assert.equal(derived.includes(text), false, text);
    }
});

test("后台并发活动归属的工作区变化不记作交付物", async (t) => {
    const root = await tempWorkspace(t);
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = goalOf({
        id: "progress-background",
        intent: "Write the result to marker.",
        toolIds: ["bash"],
    });
    await store.save(goal);
    const inputs: StepExecutionInput[] = [];
    let calls = 0;
    const executor: StepExecutor = {
        async decide(input) {
            calls += 1;
            inputs.push(input);
            if (calls === 1) return { kind: "decision", decision: toolCall("write-marker", "bash", { command: "printf 'done' > marker" }) };
            return { kind: "decision", decision: complete() };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const { createToolRegistration: registerTool } = await import("../../tool-core/src/index");
    const { BashTool: RealBashTool } = await import("../../tools/src/index");
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        workspaceRoot: root,
        executor,
        toolRegistry: {
            get: (id) => id === "bash" ? registerTool(new RealBashTool(root, { enableSeatbelt: false })) : undefined,
        },
        toolPolicy: { evaluate: () => "allow" },
        backgroundWorkspaceActivity: async () => true,
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(calls, 3);
    assert.equal(inputs[2]?.runtimeFeedback?.code, "COMPLETION_REVIEW");
    const progress = inputs[1]?.progress;
    assert.ok(progress?.assessment !== undefined);
    assert.ok(progress.risk !== undefined);
    assert.equal(progress.assessment.deliverables.requirement, "required");
    assert.equal(progress.assessment.deliverables.status, "missing");
    assert.equal(progress.assessment.deliverables.presentPaths, 0);
    assert.equal(progress.assessment.execution.workspaceChanges, 0);
    assert.equal(progress.assessment.information.newPaths, 0);
    assert.ok(progress.risk.signals.some((signal) => signal.code === "missing_deliverable"));
    assert.equal(progress.risk.intervention, "none");
});

test("恢复从已提交事件重建同一进展评估与风险，且不持久化派生字段", async () => {
    const resumeRef = { goalId: "progress-resume", runId: "progress-resume-run", phase: "executing" } as const;
    const drafts: TrajectoryEventDraft[] = [
        {
            ...resumeRef,
            eventType: "tool_finished",
            actionId: "r1",
            readOnly: true,
            payload: {
                type: "tool_finished",
                actionId: "r1",
                toolId: "read_file",
                observation: { kind: "success", output: { text: "same" }, summary: "Read" },
            },
        },
        {
            ...resumeRef,
            eventType: "tool_finished",
            actionId: "r2",
            readOnly: true,
            payload: {
                type: "tool_finished",
                actionId: "r2",
                toolId: "read_file",
                observation: { kind: "success", output: { text: "same" }, summary: "Read" },
            },
        },
    ];
    async function runOnce() {
        const store = new InMemoryGoalStore();
        const trajectory = new InMemoryTrajectoryStore();
        const events = drafts.map((draft, index) => allocateImmutableEvent(draft, index + 1, `resume-e${index + 1}`));
        trajectory.events.push(...events);
        const base = withDiscoveredProfileTools(createGoal({
            ...currentProtocols,
            id: "progress-resume",
            runId: "progress-resume-run",
            promptBundleVersion: 1,
            maxSteps: 40,
            intent: "Audit the repository.",
            modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
            profile: { id: "resume-profile", systemPrompt: "Test.", instructions: [], toolIds: ["read_file"] },
        }));
        const goal: Goal = {
            ...base,
            state: {
                ...base.state,
                run: { ...base.state.run, status: "running", committedThroughSequence: 2 },
            },
        };
        await store.save(goal);
        const inputs: StepExecutionInput[] = [];
        const runner = new Runner({
            store,
            trajectoryStore: trajectory,
            executor: {
                async decide(input) {
                    inputs.push(input);
                    return { kind: "decision", decision: complete() };
                },
                async think() { throw new Error("unexpected Think call"); },
            },
        });
        const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
        assert.equal(result.ok, true);
        const saved = await store.restore(goal.id);
        assert.ok(saved !== undefined);
        assert.equal(JSON.stringify(saved).includes("\"assessment\""), false);
        assert.equal(JSON.stringify(saved).includes("\"risk\""), false);
        return { goal, events, progress: inputs[0]?.progress };
    }
    const first = await runOnce();
    const second = await runOnce();
    assert.ok(first.progress?.assessment !== undefined);
    assert.deepEqual(second.progress, first.progress);
    const index = buildCommittedEvidenceIndex({
        goalId: first.goal.id,
        runId: first.goal.state.run.id,
        events: [...first.events].reverse(),
        committedThroughSequence: 2,
    });
    const baseProgress = executionProgress(index);
    const expectedAssessment = assessProgress({
        goal: first.goal,
        evidence: index,
        progress: baseProgress,
    });
    assert.deepEqual(first.progress.assessment, expectedAssessment);
    const expectedRisk = assessProgressRisk({
        assessment: expectedAssessment,
        progress: { ...baseProgress, assessment: expectedAssessment },
        budget: { prioritizeVerification: false, remainingSteps: 40 },
        requestBudget: {
            recoveryCapacity: {},
            admission: { kind: "admit" },
            prioritizeVerification: false,
        },
    });
    assert.deepEqual(first.progress.risk, expectedRisk);
    assert.equal(first.progress.risk?.intervention, "inform");
});

test("默认策略仅在多信号或显式失败风险达到阈值时返回非持久化提示", () => {
    const goal = goalOf({
        id: "policy-risk",
        intent: "Write the result to out.txt.",
        toolIds: ["read_file"],
    });
    const readDraft: TrajectoryEventDraft = {
        goalId: goal.id,
        runId: goal.state.run.id,
        phase: "executing",
        eventType: "tool_finished",
        actionId: "read-1",
        readOnly: true,
        payload: {
            type: "tool_finished",
            actionId: "read-1",
            toolId: "read_file",
            observation: { kind: "success", output: { text: "same" }, summary: "Read" },
        },
    };
    const events = [
        allocateImmutableEvent(readDraft, 1, "policy-e1"),
        allocateImmutableEvent({ ...readDraft, actionId: "read-2", payload: { ...readDraft.payload, actionId: "read-2" } }, 2, "policy-e2"),
    ];
    const index = buildCommittedEvidenceIndex({
        goalId: goal.id,
        runId: goal.state.run.id,
        committedThroughSequence: 2,
        events,
    });
    const base = executionProgress(index);
    const assessment = assessProgress({ goal, evidence: index, progress: base });
    const progress = { ...base, assessment };
    const risk = assessProgressRisk({
        assessment,
        progress,
        requestBudget: {
            recoveryCapacity: {},
            admission: { kind: "admit" },
            prioritizeVerification: false,
        },
    });
    assert.equal(risk.intervention, "recommend");
    const event = new ExecutionLifecycleEmitter().report({
        kind: "AfterToolBatch",
        goalId: goal.id,
        runId: goal.state.run.id,
        stepIndex: 1,
        batchId: "batch-1",
        toolCallCount: 2,
        outcomes: { success: 2, failure: 0, rejected: 0, unknown: 0 },
    });
    const context: SupervisionContext = {
        goalId: goal.id,
        runId: goal.state.run.id,
        stepIndex: 1,
        stepCount: 0,
        status: "running",
        budget: { prioritizeVerification: false },
        pendingSteerCount: 0,
        interruptionPending: false,
        assessment,
        risk,
    };
    assert.deepEqual(defaultSupervisionPolicy(event, context), {
        kind: "Recommend",
        guidance: "completion",
    });

    const budgetOnlyRisk = assessProgressRisk({
        assessment: { ...assessment, information: { ...assessment.information, status: "advanced", latestObservation: "new", repeatedObservationStreak: 0 }, deliverables: { ...assessment.deliverables, requirement: "unknown", status: "unknown" } },
        progress,
        requestBudget: {
            recoveryCapacity: {},
            admission: { kind: "deny", reason: "time_exhausted" },
            prioritizeVerification: false,
        },
    });
    assert.equal(budgetOnlyRisk.intervention, "none");
    assert.deepEqual(defaultSupervisionPolicy(event, {
        ...context,
        risk: budgetOnlyRisk,
    }), { kind: "Continue" });
});
