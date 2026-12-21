import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { InMemoryGoalStore } from "../../storage/src/index";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, Runner, type Goal, type StepExecutionInput, type StepExecutor } from "../src/index";
import { buildCommittedEvidenceIndex } from "../src/evidence-gate";
import { decisionProgress } from "../src/execution-progress";
import { readGoalVerification } from "../src/verification-report";
import { completionReview } from "../src/completion-review";
import { readVerificationWorkspace } from "../../sandbox/src/index";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";
import { allocateImmutableEvent, type TrajectoryEvent, type TrajectoryEventDraft } from "../src/trajectory";
import type { RunStageState } from "../src/run-stage";
import { testUserMessage } from "./current-fixtures";

const ref = { goalId: "g", runId: "r", phase: "executing" } as const;

async function workspace(t: { after(fn: () => Promise<void>): void }) {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-ledger-integration-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    return root;
}

function event(draft: TrajectoryEventDraft, sequence: number): TrajectoryEvent {
    return allocateImmutableEvent(draft, sequence, `event-${sequence}`);
}

function shellEvents(input: {
    readonly actionId: string;
    readonly command: string;
    readonly observation: Record<string, unknown>;
    readonly startedSequence: number;
}): readonly TrajectoryEvent[] {
    const tool = { actionId: input.actionId, toolId: "bash" };
    const observation = { kind: "success" as const, summary: "ok", output: input.observation as never };
    return [
        event({
            ...ref, eventType: "tool_started", actionId: input.actionId,
            payload: { type: "tool_started", ...tool, input: { command: input.command } },
        }, input.startedSequence),
        event({
            ...ref, eventType: "tool_finished", actionId: input.actionId, readOnly: false,
            payload: { type: "tool_finished", ...tool, observation },
        }, input.startedSequence + 1),
        event({
            ...ref, eventType: "observation_recorded", actionId: input.actionId,
            payload: { type: "observation_recorded", actionId: input.actionId, observation },
        }, input.startedSequence + 2),
    ];
}

function goalOf(intent: string, options: {
    readonly currentStage?: RunStageState;
    readonly messages?: Goal["state"]["messages"];
} = {}): Goal {
    const base = createGoal({
        ...currentProtocols, id: "g", runId: "r", promptBundleVersion: 1, maxSteps: 8,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, intent,
        profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: ["bash"] },
    });
    return {
        ...base,
        state: {
            ...base.state,
            messages: [...base.state.messages, ...(options.messages ?? [])],
            run: {
                ...base.state.run,
                ...(options.currentStage === undefined ? {} : { currentStage: options.currentStage }),
            },
        },
    };
}

test("验证报告暴露 Goal 账本，保留过去阶段条件、用户修订与证据，并在恢复时重建相同结果", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "out.json"), "{}");
    const stamp = (await readVerificationWorkspace(root))!.stamp;
    const stageTwo: RunStageState = {
        stageId: "stage-2", revision: 1, status: "executing", target: "Second",
        acceptanceCriteria: ["check: test -s out.json"],
    };
    const goalBase = goalOf("check: ./perf => latency <= 30ms", {
        currentStage: stageTwo,
        messages: [testUserMessage("check: ./perf => latency <= 20ms", {
            runId: "r", messageId: "m-2", position: { afterSequence: 2, order: 0 },
        })],
    });
    const goal: Goal = {
        ...goalBase,
        state: { ...goalBase.state, run: { ...goalBase.state.run, committedThroughSequence: 11 } },
    };
    const events: TrajectoryEvent[] = [
        event({
            ...ref, eventType: "run_stage_declared",
            payload: { type: "run_stage_declared", stageId: "stage-1", revision: 1, target: "First",
                acceptanceCriteria: ["List interfaces"] },
        }, 1),
        event({
            ...ref, eventType: "run_stage_accepted",
            payload: { type: "run_stage_accepted", stageId: "stage-1", revision: 1, summary: "done" },
        }, 2),
        event({
            ...ref, eventType: "run_stage_declared",
            payload: { type: "run_stage_declared", stageId: "stage-2", revision: 1, target: "Second",
                acceptanceCriteria: ["check: test -s out.json"] },
        }, 5),
        ...shellEvents({
            actionId: "perf", command: "./perf", startedSequence: 6,
            observation: { exitCode: 0, stdout: "latency: 15ms\n", verificationStamp: stamp },
        }),
        ...shellEvents({
            actionId: "artifact", command: "test -s out.json", startedSequence: 9,
            observation: { exitCode: 0, stdout: "", verificationStamp: stamp },
        }),
    ];
    const trajectory = new InMemoryTrajectoryStore();
    trajectory.events.push(...events);
    const resolveRoot = async () => ({ ok: true as const, root });
    const report = await readGoalVerification(goal, trajectory, resolveRoot, new AbortController().signal);
    const metric = report.ledger.conditions.find((item) => item.source === "user" && item.kind === "metric");
    assert.equal(metric?.revision, 2);
    assert.equal(metric?.target?.target, 20);
    assert.equal(metric?.status, "passed");
    assert.equal(metric?.evidenceLinks[0]?.source, "deterministic");
    assert.equal(metric?.evidenceLinks[0]?.relation, "command_match");
    assert.equal(report.ledger.revisions.find((item) =>
        item.conditionId === metric?.id && item.revision === 1)?.label, "./perf => latency <= 30ms");
    const pastStage = report.ledger.conditions.find((item) => item.source === "stage" && item.label === "List interfaces");
    assert.equal(pastStage?.active, false);
    assert.equal(pastStage?.scope.stageId, "stage-1");
    assert.equal(pastStage?.status, "unverifiable");
    const currentStage = report.ledger.conditions.find((item) => item.source === "stage" && item.label === "test -s out.json");
    assert.equal(currentStage?.active, true);
    assert.equal(currentStage?.status, "passed");
    assert.equal(report.ledger.evidence.some((item) => item.runId === "r" && item.current), true);

    const resumed = new InMemoryTrajectoryStore();
    resumed.events.push(...events);
    const second = await readGoalVerification(goal, resumed, resolveRoot, new AbortController().signal);
    assert.deepEqual(second.ledger, report.ledger);

    const index = buildCommittedEvidenceIndex({
        goalId: "g", runId: "r", committedThroughSequence: 11, events,
    });
    const progress = await decisionProgress(goal, index, trajectory, root, new AbortController().signal);
    const acceptance = progress.acceptance ?? [];
    assert.ok(acceptance.length >= 2);
    assert.equal(acceptance.find((item) => item.kind === "metric")?.status, "passed");
    assert.equal(acceptance.every((item) => item.label.length <= 96), true);
    assert.equal(JSON.stringify(acceptance).length < 4_000, true);
});

test("Node 测试要求进入账本并关联已提交范围证据", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "ok.test.js"), "const { test } = require('node:test'); test('ok', () => {});\n");
    const stamp = (await readVerificationWorkspace(root))!.stamp;
    const goalBase = goalOf("Run node --test ok.test.js.");
    const goal: Goal = {
        ...goalBase,
        state: { ...goalBase.state, run: { ...goalBase.state.run, committedThroughSequence: 3 } },
    };
    const counts = { tests: 1, passed: 1, failed: 0, skipped: 0, cancelled: 0, todo: 0 };
    const events = shellEvents({
        actionId: "node-test", command: "node --test ok.test.js", startedSequence: 1,
        observation: {
            exitCode: 0,
            stdout: "ℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0",
            nodeTestResult: { exitCode: 0, counts, workspaceStamp: stamp },
        },
    });
    const trajectory = new InMemoryTrajectoryStore();
    trajectory.events.push(...events);
    const report = await readGoalVerification(goal, trajectory,
        async () => ({ ok: true as const, root }), new AbortController().signal);
    assert.equal(report.requirements[0]?.status, "passed");
    const condition = report.ledger.conditions.find((item) => item.source === "user" && item.scope.kind === "paths");
    assert.ok(condition);
    assert.equal(condition.status, "passed");
    assert.deepEqual(condition.scope.paths, ["ok.test.js"]);
    assert.equal(condition.evidenceLinks.some((link) =>
        link.source === "deterministic" && link.relation === "scope_match" && link.sequence === 3), true);
});

test("项目候选和模型建议不触发完成复核或额外模型调用，也不执行项目脚本", async t => {
    const root = await workspace(t);
    const marker = join(root, "should-not-run");
    await writeFile(join(root, "package.json"), JSON.stringify({
        scripts: { test: `node -e "require('node:fs').writeFileSync('should-not-run','x')"` },
    }));
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = createGoal({
        ...currentProtocols, id: "project-goal", runId: "project-run", promptBundleVersion: 1, maxSteps: 6,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, intent: "Answer this question.",
        profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: [] },
    });
    await store.save(goal);
    const inputs: StepExecutionInput[] = [];
    let modelCalls = 0;
    const executor: StepExecutor = {
        async decide(input) {
            modelCalls += 1;
            inputs.push(input);
            return { kind: "decision", decision: { kind: "complete", summary: "Done.", evidenceSequences: [] } };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({
        store, trajectoryStore: trajectory, workspaceRoot: root, executor,
        toolRegistry: { get: () => undefined },
        toolPolicy: { evaluate: () => "allow" },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(modelCalls, 1);
    const progress = inputs[0]?.progress;
    assert.ok(progress);
    assert.equal(progress.acceptance?.some((item) =>
        item.source === "project" && item.assessment === "advisory" && item.status === "unverified"), true);
    assert.equal(progress.assessment?.deliverables.requirement, "unknown");
    assert.equal(progress.assessment?.deliverables.status, "unknown");
    assert.equal(progress.risk?.signals.some((signal) => signal.code === "missing_deliverable"), false);
    const stored = await store.restore(goal.id);
    assert.ok(stored);
    assert.equal(JSON.stringify(stored).includes("acceptance"), false);
    assert.equal(await import("node:fs/promises").then(fs => fs.readFile(marker).catch(() => undefined)), undefined);
    const index = buildCommittedEvidenceIndex({
        goalId: goal.id, runId: goal.state.run.id, committedThroughSequence: 0, events: [],
    });
    assert.equal(completionReview(stored, "u", progress, index, { prioritizeVerification: false }), undefined);
    const report = await readGoalVerification(stored, trajectory,
        async () => ({ ok: true as const, root }), new AbortController().signal);
    assert.equal(report.ledger.conditions.some((item) =>
        item.source === "project" && item.assessment === "advisory" && item.executionAuthorization === "not_authorized"), true);
    assert.equal(report.ledger.projectDiscovery.status, "available");
});

test("模型阶段更新与修订写入 Goal 账本，移除自身条件只退役模型条件且不增加额外请求", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = createGoal({
        ...currentProtocols, id: "stage-ledger", runId: "stage-run", promptBundleVersion: 1, maxSteps: 8,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, intent: "Inspect the repository.",
        profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: [] },
    });
    await store.save(goal);
    let calls = 0;
    const executor: StepExecutor = {
        async decide() {
            calls += 1;
            if (calls === 1) {
                return { kind: "decision", decision: {
                    kind: "run_stage_update", target: "Verify",
                    acceptanceCriteria: ["check: pytest", "Old check"],
                } };
            }
            if (calls === 2) {
                return { kind: "decision", decision: {
                    kind: "run_stage_update", stageId: "stage-1", baseRevision: 1, reason: "focus",
                    target: "Verify", acceptanceCriteria: ["check: pytest"],
                } };
            }
            return { kind: "decision", decision: { kind: "complete", summary: "Done.", evidenceSequences: [] } };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({ store, trajectoryStore: trajectory, executor });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(calls, 3);
    const stored = await store.restore(goal.id);
    assert.ok(stored);
    assert.equal(stored.state.run.currentStage?.revision, 2);
    const report = await readGoalVerification(stored, trajectory,
        async () => ({ ok: false }), new AbortController().signal);
    const pytest = report.ledger.conditions.find((item) => item.label === "pytest");
    assert.equal(pytest?.source, "stage");
    assert.equal(pytest?.active, true);
    assert.equal(pytest?.revision, 1);
    const retired = report.ledger.conditions.find((item) => item.label === "Old check");
    assert.equal(retired?.status, "cancelled");
    assert.equal(retired?.reason, "stage_retired");
    assert.equal(retired?.active, false);
    assert.equal(retired?.revision, 2);
    assert.equal(report.criteria?.find((item) => item.label === "Old check"), undefined);
});
