import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { InMemoryGoalStore } from "../../storage/src/index";
import { createToolRegistration } from "../../tool-core/src/index";
import { BashTool, WriteFileTool } from "../../tools/src/index";
import {
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    Runner,
    type Goal,
    type StepExecutionInput,
    type StepExecutor,
} from "../src/index";
import { completionReview } from "../src/completion-review";
import type { SupervisionContext } from "../src/supervision-policy";
import { decisionProgress } from "../src/execution-progress";
import { buildCommittedEvidenceIndex } from "../src/evidence-gate";
import { readGoalVerification } from "../src/verification-report";
import { allocateImmutableEvent, type TrajectoryEvent, type TrajectoryEventDraft } from "../src/trajectory";
import { VERIFICATION_REPORT_PROTOCOL } from "../src/verification-evidence";
import { currentProtocols, InMemoryTrajectoryStore, testUserMessage } from "./current-fixtures";

const ref = { goalId: "g", runId: "r", phase: "executing" } as const;

async function workspace(t: { after(fn: () => Promise<void>): void }): Promise<string> {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-evidence-integration-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    return root;
}

function event(draft: TrajectoryEventDraft, sequence: number): TrajectoryEvent {
    return allocateImmutableEvent(draft, sequence, `event-${sequence}`);
}

function goalOf(intent: string, options: {
    readonly id?: string;
    readonly runId?: string;
    readonly messages?: Goal["state"]["messages"];
    readonly maxSteps?: number;
    readonly criteria?: readonly string[];
} = {}): Goal {
    const base = createGoal({
        ...currentProtocols,
        id: options.id ?? "g",
        runId: options.runId ?? "r",
        promptBundleVersion: 1,
        maxSteps: options.maxSteps ?? 8,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        intent,
        profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: ["bash"] },
    });
    const stage = options.criteria === undefined ? undefined : {
        stageId: "stage-1", revision: 1, status: "executing" as const, target: "Verify",
        acceptanceCriteria: [...options.criteria],
    };
    const goal: Goal = {
        ...base,
        state: {
            ...base.state,
            messages: [...base.state.messages, ...(options.messages ?? [])],
            run: {
                ...base.state.run,
                exposedToolIds: ["bash"],
                ...(stage === undefined ? {} : { currentStage: stage }),
            },
        },
    };
    return goal;
}

function shellEvents(input: {
    readonly actionId?: string;
    readonly command: string;
    readonly observation: Record<string, unknown>;
    readonly startedSequence: number;
    readonly workspaceDelta?: TrajectoryEventDraft extends never ? never : NonNullable<Extract<TrajectoryEventDraft, { eventType: "tool_finished" }>["workspaceDelta"]>;
    readonly runId?: string;
    readonly goalId?: string;
}): readonly TrajectoryEvent[] {
    const actionId = input.actionId ?? "shell";
    const tool = { actionId, toolId: "bash" };
    const observation = { kind: "success" as const, summary: "ok", output: input.observation as never };
    const runId = input.runId ?? "r";
    const goalId = input.goalId ?? ref.goalId;
    return [
        event({
            ...ref, goalId, runId, eventType: "tool_started", actionId,
            payload: { type: "tool_started", ...tool, input: { command: input.command } },
        }, input.startedSequence),
        event({
            ...ref, goalId, runId, eventType: "tool_finished", actionId, readOnly: false,
            ...(input.workspaceDelta === undefined ? {} : { workspaceDelta: input.workspaceDelta }),
            payload: { type: "tool_finished", ...tool, observation },
        }, input.startedSequence + 1),
        event({
            ...ref, goalId, runId, eventType: "observation_recorded", actionId,
            payload: { type: "observation_recorded", actionId, observation },
        }, input.startedSequence + 2),
    ];
}

test("真实命令写出的结构化报告按条件链接，工具批次与完成前更新不增加模型请求", async t => {
    const root = await workspace(t);
    await mkdir(join(root, "scripts"), { recursive: true });
    await mkdir(join(root, "src"), { recursive: true });
    await writeFile(join(root, "src", "app.js"), "export {};\n");
    await writeFile(join(root, "scripts", "verify.mjs"), `
import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("reports", { recursive: true });
writeFileSync("reports/result.txt", "done");
writeFileSync("reports/verify.json", JSON.stringify({
  protocol: "${VERIFICATION_REPORT_PROTOCOL}",
  checks: [
    { kind: "behavior", name: "Feature works", status: "passed", scope: { paths: ["src/app.js"] } },
    { kind: "metric", name: "latency", value: 12, unit: "ms", operator: "<=", target: 20 },
    { kind: "test", name: "unit", status: "passed", counts: { tests: 1, passed: 1, failed: 0, skipped: 0 } },
  ],
}));
`);
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = goalOf([
        "check: node scripts/verify.mjs => latency <= 20ms",
        "check: test -s reports/verify.json",
        "check: Feature works",
    ].join("\n"), { id: "custom-evidence", runId: "run-1", maxSteps: 3 });
    await store.save(goal);
    const inputs: StepExecutionInput[] = [];
    const policyEvents: { readonly kind: string; readonly progress?: SupervisionContext["progress"] }[] = [];
    let modelCalls = 0;
    const executor: StepExecutor = {
        async decide(input) {
            modelCalls += 1;
            inputs.push(input);
            if (modelCalls === 1) {
                return { kind: "decision", decision: {
                    kind: "tool_call",
                    action: { actionId: "run-verify", toolId: "bash", input: { command: "node scripts/verify.mjs" } },
                } };
            }
            assert.ok(input.progress?.acceptance?.length, "第二次决策能看到验收条件");
            return { kind: "decision", decision: { kind: "complete", summary: "Verified.", evidenceSequences: [] } };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        workspaceRoot: root,
        executor,
        toolRegistry: {
            get: (id) => id === "bash" ? createToolRegistration(new BashTool(root, { enableSeatbelt: false })) : undefined,
        },
        toolPolicy: { evaluate: () => "allow" },
        supervisionPolicy: async (lifecycle, context) => {
            policyEvents.push({ kind: lifecycle.kind, ...(context.progress === undefined ? {} : { progress: context.progress }) });
            return { kind: "Continue" };
        },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(modelCalls, 2, "验收与证据评估不增加模型请求");
    const stored = await store.restore(goal.id);
    assert.equal(stored?.state.run.status, "completed");
    assert.equal(JSON.stringify(stored).includes("verificationEvidence"), false);
    assert.equal(JSON.stringify(stored).includes("acceptance"), false);

    const report = await readGoalVerification(stored!, trajectory,
        async () => ({ ok: true as const, root }), new AbortController().signal);
    const byLabel = new Map(report.ledger.conditions.map((item) => [item.label, item]));
    assert.equal(report.ledger.conditions.find((item) => item.kind === "metric")?.status, "passed");
    assert.equal(byLabel.get("test -s reports/verify.json")?.status, "passed");
    assert.equal(byLabel.get("Feature works")?.status, "passed");
    assert.equal(report.verificationEvidence.some((item) => item.adapter === "json" && item.proofKind === "numeric_metric"), true);
    assert.equal(report.verificationEvidence.some((item) => item.adapter === "file" && item.proofKind === "artifact_content"), true);
    assert.equal(report.verificationEvidence.filter((item) => item.adapter === "json" || item.adapter === "file").every((item) => item.freshness === "current"), true);
    assert.equal(modelCalls, 2, "读取报告和账本不触发模型调用");

    const progress = inputs[1]?.progress;
    assert.ok(progress?.evidenceSummary);
    assert.equal(progress.evidenceSummary.current > 0, true);
    assert.equal(progress.evidenceSummary.total, report.verificationEvidence.length);
    const serialized = JSON.stringify(progress);
    assert.equal(serialized.includes("done"), false);
    assert.equal(serialized.includes("protocol"), false);
    assert.ok(serialized.length < 8_000);

    const completion = policyEvents.filter((item) => item.kind === "BeforeCompletion");
    assert.equal(completion.length, 1);
    assert.equal(completion[0]?.progress?.acceptanceGaps, 0);
    assert.ok((completion[0]?.progress?.evidenceCurrent ?? 0) > 0);
    assert.ok(policyEvents.some((item) => item.kind === "BudgetPressure" && (item.progress?.evidenceCurrent ?? 0) > 0));
    assert.ok(policyEvents.some((item) => item.kind === "AfterToolExecution" && item.progress?.acceptanceGaps === 0
        && (item.progress?.evidenceCurrent ?? 0) > 0));

    const again = await readGoalVerification(stored!, trajectory,
        async () => ({ ok: true as const, root }), new AbortController().signal);
    assert.deepEqual(again.ledger, report.ledger);
    assert.deepEqual(again.verificationEvidence, report.verificationEvidence);
});

test("用户自然语言测试要求无需 check 行，行为报告只满足显式同名条件", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "ok.test.js"), "const { test } = require('node:test'); test('ok', () => {});\n");
    const report = JSON.stringify({
        protocol: VERIFICATION_REPORT_PROTOCOL,
        checks: [{ kind: "behavior", name: "Feature works", status: "passed" }],
    });
    await writeFile(join(root, "verify.json"), report);
    const goal = goalOf("Run node --test ok.test.js.", { id: "natural", runId: "run-1" });
    const message = testUserMessage("Please finish Feature works.", {
        runId: "run-1", messageId: "m-stage", position: { afterSequence: 6, order: 0 },
    });
    const staged: Goal = {
        ...goal,
        state: {
            ...goal.state,
            messages: [...goal.state.messages, message],
            run: { ...goal.state.run, committedThroughSequence: 12 },
        },
    };
    const events: TrajectoryEvent[] = [
        ...shellEvents({
            actionId: "verify", command: "node scripts/verify.mjs", startedSequence: 1, goalId: "natural",
            observation: { exitCode: 0, stdout: "" },
            workspaceDelta: {
                coverage: "complete", attribution: "action", scope: "action", omitted: 0, reasons: [],
                entries: [{ path: "verify.json", kind: "created", source: "metadata" }],
            },
        }),
    ];
    const trajectory = new InMemoryTrajectoryStore();
    trajectory.events.push(...events);
    const reportResult = await readGoalVerification(staged, trajectory,
        async () => ({ ok: true as const, root }), new AbortController().signal);
    const natural = reportResult.ledger.conditions.find((item) => item.source === "user" && item.scope.kind === "paths");
    assert.ok(natural, "自然语言测试要求创建条件");
    assert.equal(natural.label, "node --test ok.test.js");
    assert.equal(natural.status, "unverified");
});

test("自定义脚本 JSON 报告通过条件链接，未声明的同名行为保持未验证", async t => {
    const root = await workspace(t);
    const report = JSON.stringify({
        protocol: VERIFICATION_REPORT_PROTOCOL,
        checks: [
            { kind: "behavior", name: "Feature works", status: "passed", scope: { paths: ["src/app.js"] } },
            { kind: "test", name: "unit", status: "passed", counts: { tests: 1, passed: 1, failed: 0, skipped: 0 }, scope: { paths: ["test/app.test.js"] } },
        ],
    });
    await writeFile(join(root, "verify.json"), report);
    const goalBase = goalOf("Deliver.", { id: "links", runId: "run-1", criteria: ["Feature works", "Other requirement"] });
    const goal: Goal = {
        ...goalBase,
        state: { ...goalBase.state, run: { ...goalBase.state.run, committedThroughSequence: 3 } },
    };
    const events = shellEvents({
        actionId: "verify", command: "node scripts/verify.mjs", startedSequence: 1, runId: "run-1", goalId: "links",
        observation: { exitCode: 0, stdout: "" },
        workspaceDelta: {
            coverage: "complete", attribution: "action", scope: "action", omitted: 0, reasons: [],
            entries: [{ path: "verify.json", kind: "created", source: "metadata" }],
        },
    });
    const trajectory = new InMemoryTrajectoryStore();
    trajectory.events.push(...events);
    const reportResult = await readGoalVerification(goal, trajectory,
        async () => ({ ok: true as const, root }), new AbortController().signal);
    const feature = reportResult.ledger.conditions.find((item) => item.label === "Feature works");
    assert.equal(feature?.status, "passed");
    assert.equal(feature?.evidenceLinks.some((link) => link.proofKind === "behavior_result"), true);
    const other = reportResult.ledger.conditions.find((item) => item.label === "Other requirement");
    assert.equal(other?.status, "unverifiable");
    assert.equal(other?.evidenceLinks.some((link) => link.source === "deterministic"), false);
});

test("未执行的用户验收缺口只复核一次，后续相同缺口不循环触发模型", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = goalOf("check: python3 check.py", { id: "review", runId: "run-1" });
    await store.save(goal);
    let calls = 0;
    const executor: StepExecutor = {
        async decide(input) {
            calls += 1;
            if (calls === 2) {
                assert.ok(input.runtimeFeedback?.code === "COMPLETION_REVIEW");
                assert.ok(input.progress?.acceptance?.some((item) => item.label === "python3 check.py" && item.status === "unverified"));
            }
            return { kind: "decision", decision: { kind: "complete", summary: "Done.", evidenceSequences: [] } };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({ store, trajectoryStore: trajectory, executor });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(calls, 2, "相同缺口只复核一次");
    const stored = await store.restore(goal.id);
    assert.equal(stored?.state.run.status, "completed");
    const feedbacks = trajectory.events.filter((item) =>
        item.eventType === "model_repair_feedback_recorded" && item.payload.feedback.code === "COMPLETION_REVIEW");
    assert.equal(feedbacks.length, 1);
});

test("完成复核只把必需条件的失败、过期或未验证缺口当作复核对象", () => {
    const base = { consecutiveReadOnlyTurns: 0, verification: "unknown" as const };
    const goal = goalOf("Deliver.");
    const index = buildCommittedEvidenceIndex({ goalId: "g", runId: "r", committedThroughSequence: 0, events: [] });
    const budget = { prioritizeVerification: false };
    const acceptance = (items: readonly { id: string; source: "user" | "stage" | "project" | "observed"; status: "passed" | "failed" | "stale" | "unverified" | "unverifiable"; assessment: "mandatory" | "advisory" }[]) =>
        items.map((item) => ({ ...item, kind: "requirement" as const, label: item.id, revision: 1, evidenceCount: 0 }));
    const candidates = acceptance([
        { id: "project", source: "project", status: "unverified", assessment: "advisory" },
        { id: "generic", source: "stage", status: "unverifiable", assessment: "mandatory" },
    ]);
    assert.equal(completionReview(goal, "u", { ...base, acceptance: candidates }, index, budget), undefined);
    for (const status of ["failed", "stale", "unverified"] as const) {
        const gap = acceptance([{ id: "user-gap", source: "user", status, assessment: "mandatory" }]);
        assert.ok(completionReview(goal, "u", { ...base, acceptance: gap }, index, budget), status);
    }
});

test("用户修订验收要求后旧证据不再满足新修订，只有修订后的新证据通过", async t => {
    const root = await workspace(t);
    const { readVerificationWorkspace } = await import("../../sandbox/src/index");
    const stamp = (await readVerificationWorkspace(root))!.stamp;
    const goalBase = goalOf("check: ./perf => latency <= 30ms", {
        id: "revision", runId: "r",
        messages: [testUserMessage("check: ./perf => latency <= 20ms", {
            runId: "r", messageId: "m-2", position: { afterSequence: 5, order: 0 },
        })],
    });
    const goal: Goal = {
        ...goalBase,
        state: { ...goalBase.state, run: { ...goalBase.state.run, committedThroughSequence: 9 } },
    };
    const oldEvents = shellEvents({
        actionId: "perf-old", command: "./perf", startedSequence: 1, goalId: "revision",
        observation: { exitCode: 0, stdout: "latency: 15ms\n", verificationStamp: stamp },
    });
    const trajectory = new InMemoryTrajectoryStore();
    trajectory.events.push(...oldEvents);
    const before = await readGoalVerification(goal, trajectory,
        async () => ({ ok: true as const, root }), new AbortController().signal);
    const condition = before.ledger.conditions.find((item) => item.source === "user" && item.kind === "metric");
    assert.equal(condition?.revision, 2);
    assert.equal(condition?.status, "unverified");
    assert.equal(condition?.evidenceLinks.some((link) => link.source === "deterministic" && link.current), false);

    trajectory.events.push(...shellEvents({
        actionId: "perf-new", command: "./perf", startedSequence: 7, goalId: "revision",
        observation: { exitCode: 0, stdout: "latency: 15ms\n", verificationStamp: stamp },
    }));
    const latestGoal: Goal = {
        ...goal,
        state: { ...goal.state, run: { ...goal.state.run, committedThroughSequence: 9 } },
    };
    const after = await readGoalVerification(latestGoal, trajectory,
        async () => ({ ok: true as const, root }), new AbortController().signal);
    const passed = after.ledger.conditions.find((item) => item.source === "user" && item.kind === "metric");
    assert.equal(passed?.status, "passed");
    assert.equal(passed?.evidenceLinks.filter((link) => link.source === "deterministic").length >= 1, true);
});

test("恢复时 OnResume 监督上下文重建同一验收账本与证据摘要，且不增加模型请求", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "out.json"), "{}");
    const { readVerificationWorkspace } = await import("../../sandbox/src/index");
    const stamp = (await readVerificationWorkspace(root))!.stamp;
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const base = goalOf("check: test -s out.json", { id: "resume", runId: "run-1" });
    const goal: Goal = {
        ...base,
        state: { ...base.state, run: { ...base.state.run, status: "running", committedThroughSequence: 3 } },
    };
    trajectory.events.push(...shellEvents({
        actionId: "check", command: "test -s out.json", startedSequence: 1, runId: "run-1", goalId: "resume",
        observation: { exitCode: 0, stdout: "", verificationStamp: stamp },
    }));
    await store.save(goal);
    const seen: StepExecutionInput[] = [];
    let calls = 0;
    const onResume: { readonly progress?: SupervisionContext["progress"] }[] = [];
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        workspaceRoot: root,
        executor: {
            async decide(input) {
                calls += 1;
                seen.push(input);
                return { kind: "decision", decision: { kind: "complete", summary: "Done.", evidenceSequences: [] } };
            },
            async think() { throw new Error("unexpected Think call"); },
        },
        supervisionPolicy: async (lifecycle, context) => {
            if (lifecycle.kind === "OnResume") onResume.push({ ...(context.progress === undefined ? {} : { progress: context.progress }) });
            return { kind: "Continue" };
        },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(calls, 1);
    assert.equal(onResume.length, 1);
    const acceptance = seen[0]?.progress?.acceptance ?? [];
    assert.equal(acceptance.some((item) => item.label === "test -s out.json" && item.status === "passed"), true);
    assert.equal(onResume[0]?.progress?.acceptanceGaps, 0);
    assert.ok((onResume[0]?.progress?.evidenceCurrent ?? 0) > 0);
    assert.ok((seen[0]?.progress?.evidenceSummary?.current ?? 0) > 0);
    const stored = await store.restore(goal.id);
    assert.equal(stored?.state.run.status, "completed");
    assert.equal(JSON.stringify(stored).includes("verificationEvidence"), false);
});

test("编译和测试通过不会把通用功能条件标为通过", async t => {
    const root = await workspace(t);
    const stamp = "workspace-v1:" + "a".repeat(64);
    const goalBase = goalOf("check: Feature works", { id: "functional", runId: "r", criteria: ["Feature works"] });
    const goal: Goal = {
        ...goalBase,
        state: { ...goalBase.state, run: { ...goalBase.state.run, committedThroughSequence: 6 } },
    };
    const events = [
        ...shellEvents({
            actionId: "build", command: "tsc --noEmit", startedSequence: 1, goalId: "functional",
            observation: { exitCode: 0, stdout: "", verificationStamp: stamp },
        }),
        ...shellEvents({
            actionId: "test", command: "python3 -m pytest -q", startedSequence: 4, goalId: "functional",
            observation: { exitCode: 0, stdout: "1 passed in 0.1s", verificationStamp: stamp },
        }),
    ];
    const trajectory = new InMemoryTrajectoryStore();
    trajectory.events.push(...events);
    const report = await readGoalVerification(goal, trajectory,
        async () => ({ ok: true as const, root }), new AbortController().signal);
    const condition = report.ledger.conditions.find((item) => item.label === "Feature works" && item.source === "user");
    assert.equal(condition?.status, "unverified");
    assert.equal(condition?.evidenceLinks.some((link) => link.proofKind === "build_result" || link.proofKind === "test_result"), false);
    assert.equal(report.verificationEvidence.some((item) => item.proofKind === "build_result" && item.status === "passed"), true);
    assert.equal(report.verificationEvidence.some((item) => item.proofKind === "test_result" && item.status === "passed"), true);
});

test("自定义脚本的 JSON 与 JUnit 产物通过限定条件，源文件修改使证据过期并阻止已验证完成", async t => {
    const root = await workspace(t);
    await mkdir(join(root, "scripts"), { recursive: true });
    await mkdir(join(root, "src"), { recursive: true });
    await writeFile(join(root, "src", "app.js"), "export const value = 1;\n");
    await writeFile(join(root, "scripts", "verify.mjs"), `
import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("reports", { recursive: true });
writeFileSync("reports/verify.json", JSON.stringify({
  protocol: "${VERIFICATION_REPORT_PROTOCOL}",
  checks: [
    { kind: "behavior", name: "Feature works", status: "passed", scope: { paths: ["src/app.js"] } },
    { kind: "metric", name: "latency", value: 12, unit: "ms", operator: "<=", target: 20, scope: { paths: ["src/app.js"] } },
  ],
}));
writeFileSync("reports/junit.xml",
  '<testsuite tests="1" failures="0" errors="0" skipped="0"><testcase name="unit works"/></testsuite>');
`);
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const goal = goalOf("check: node scripts/verify.mjs\ncheck: Feature works", {
        id: "script-evidence",
        runId: "run-script",
        maxSteps: 6,
    });
    await store.save(goal);
    const inputs: StepExecutionInput[] = [];
    let afterVerify: Goal | undefined;
    let calls = 0;
    const executor: StepExecutor = {
        async decide(input) {
            calls += 1;
            inputs.push(input);
            if (calls === 1) {
                return { kind: "decision", decision: {
                    kind: "tool_call",
                    action: { actionId: "verify", toolId: "bash", input: { command: "node scripts/verify.mjs" } },
                } };
            }
            if (calls === 2) {
                afterVerify = await store.restore(goal.id);
                return { kind: "decision", decision: {
                    kind: "tool_call",
                    action: {
                        actionId: "edit-source", toolId: "bash",
                        input: { command: "printf 'export const value = 2;\\n' > src/app.js" },
                    },
                } };
            }
            return { kind: "decision", decision: { kind: "complete", summary: "Done", evidenceSequences: [] } };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        workspaceRoot: root,
        executor,
        toolRegistry: {
            get: (id) => id === "bash"
                ? createToolRegistration(new BashTool(root, { enableSeatbelt: false })) : undefined,
        },
        toolPolicy: { evaluate: () => "allow" },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok && result.state.status, "completed", JSON.stringify(result));
    assert.equal(calls, 4, "源变更后的完成缺口只追加一次复核请求");
    assert.ok(afterVerify);

    const resolveRoot = async () => ({ ok: true as const, root });
    const before = await readGoalVerification(afterVerify, trajectory, resolveRoot, new AbortController().signal);
    for (const label of ["node scripts/verify.mjs", "Feature works"] as const) {
        assert.equal(before.ledger.conditions.find((item) => item.label === label)?.status, "passed", label);
    }
    assert.equal(before.verificationEvidence.some((item) =>
        item.adapter === "json" && item.proofKind === "behavior_result" && item.status === "passed" && item.freshness === "current"), true);
    assert.equal(before.verificationEvidence.some((item) =>
        item.adapter === "junit" && item.proofKind === "test_result" && item.status === "passed" && item.freshness === "current"), true);
    assert.equal(inputs[1]?.progress?.acceptance?.every((item) => item.status === "passed"), true);
    assert.ok((inputs[1]?.progress?.evidenceSummary?.current ?? 0) >= 2);

    const stored = await store.restore(goal.id);
    assert.ok(stored);
    const after = await readGoalVerification(stored, trajectory, resolveRoot, new AbortController().signal);
    for (const label of ["node scripts/verify.mjs", "Feature works"] as const) {
        const condition = after.ledger.conditions.find((item) => item.label === label);
        assert.equal(condition?.status, "stale", label);
        assert.equal(condition?.evidenceLinks.every((link) => !link.current), true, label);
    }
    assert.equal(after.verificationEvidence.some((item) =>
        item.adapter === "json" && item.proofKind === "behavior_result" && item.freshness === "stale"), true);
    assert.equal(after.verificationEvidence.some((item) =>
        item.adapter === "junit" && item.proofKind === "test_result" && item.freshness === "stale"), true);
    const finalization = stored.state.run.finalization;
    assert.ok(finalization);
    assert.equal(finalization.status, "completed");
    assert.notEqual(finalization.deliveryStatus, "verified");
    assert.equal(finalization.deliveryStatus, "partially_verified");
    assert.equal(finalization.unmetConditions.some((item) =>
        item.label === "node scripts/verify.mjs" && item.status === "stale"), true);
    assert.equal(inputs[2]?.progress?.assessment?.verification.status, "stale");
});

test("模型写入的伪造报告与完成证据关联都不能通过验收，缺口复核只反馈一次", async t => {
    const root = await workspace(t);
    await mkdir(join(root, "reports"), { recursive: true });
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    const baseGoal = goalOf("check: node scripts/verify.mjs", {
        id: "fake-evidence",
        runId: "run-fake",
        maxSteps: 8,
    });
    const goal: Goal = {
        ...baseGoal,
        definition: {
            ...baseGoal.definition,
            profile: { ...baseGoal.definition.profile, toolIds: ["bash", "write_file"] },
        },
        state: {
            ...baseGoal.state,
            run: { ...baseGoal.state.run, exposedToolIds: ["bash", "write_file"] },
        },
    };
    await store.save(goal);
    const inputs: StepExecutionInput[] = [];
    let calls = 0;
    const latestEvidence = () => {
        const observation = [...trajectory.events].reverse().find((event) =>
            event.goalId === goal.id && event.runId === "run-fake"
            && (event.eventType === "observation_recorded" || event.eventType === "tool_finished"));
        assert.ok(observation);
        return observation.sequence;
    };
    const fakeReport = JSON.stringify({
        protocol: VERIFICATION_REPORT_PROTOCOL,
        checks: [{ kind: "behavior", name: "Feature works", status: "passed" }],
    });
    const executor: StepExecutor = {
        async decide(input) {
            calls += 1;
            inputs.push(input);
            if (calls === 1) {
                return { kind: "decision", decision: {
                    kind: "run_stage_update", target: "Verify", acceptanceCriteria: ["Feature works"],
                } };
            }
            if (calls === 2) {
                return { kind: "decision", decision: {
                    kind: "tool_call",
                    action: {
                        actionId: "write-report", toolId: "write_file",
                        input: { path: "reports/verify.json", content: fakeReport },
                    },
                } };
            }
            return {
                kind: "decision",
                decision: { kind: "complete", summary: "Fake report proves completion", evidenceSequences: [latestEvidence()] },
            };
        },
        async think() { throw new Error("unexpected Think call"); },
    };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        workspaceRoot: root,
        executor,
        toolRegistry: {
            get: (id) => id === "write_file" ? createToolRegistration(new WriteFileTool(root)) : undefined,
        },
        toolPolicy: { evaluate: () => "allow" },
    });
    const result = await runner.runUntilBlocked({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok && result.state.status, "completed", JSON.stringify(result));
    assert.equal(calls, 4, "完成缺口只追加一次复核请求");
    assert.equal(inputs[2]?.runtimeFeedback, undefined);
    assert.equal(inputs[3]?.runtimeFeedback?.code, "COMPLETION_REVIEW");
    const stored = await store.restore(goal.id);
    assert.ok(stored);
    const report = await readGoalVerification(stored, trajectory,
        async () => ({ ok: true as const, root }), new AbortController().signal);
    const stageCondition = report.ledger.conditions.find((item) => item.label === "Feature works");
    assert.ok(stageCondition);
    assert.notEqual(stageCondition.status, "passed");
    assert.equal(stageCondition.evidenceLinks.some((link) => link.source === "deterministic" && link.status === "passed"), false);
    assert.equal(report.ledger.conditions.some((item) => item.status === "passed"), false);
    assert.equal(report.verificationEvidence.some((item) =>
        item.proofKind === "artifact_exists" || item.proofKind === "artifact_content"), false,
    "write_file 产生的报告不能冒充命令验证产物");
    assert.equal(report.verificationEvidence.some((item) =>
        item.proofKind === "model_association" && item.status === "unverified"), true);
    const feedbacks = trajectory.events.filter((event) =>
        event.eventType === "model_repair_feedback_recorded" && event.payload.feedback.code === "COMPLETION_REVIEW");
    assert.equal(feedbacks.length, 1);
    const finalization = stored.state.run.finalization;
    assert.ok(finalization);
    assert.equal(finalization.status, "completed");
    assert.equal(finalization.deliveryStatus, "unverified");
    assert.equal(finalization.unmetConditions.some((item) => item.label === "Feature works"), true);
});
