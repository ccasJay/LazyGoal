import assert from "node:assert/strict";
import { test } from "node:test";
import type { Goal, GoalMessage, Observation } from "../src/domain";
import { createGoal } from "../src/domain";
import type { AcceptanceStageDeclaration, AcceptanceStageAcceptance } from "../src/acceptance-ledger";
import type { CheckAttempt } from "../src/acceptance";
import { buildAcceptanceLedger, projectAcceptanceProgress } from "../src/acceptance-ledger";
import type { ProjectAcceptanceDiscovery } from "../src/project-acceptance";
import type { RunStageState } from "../src/run-stage";
import { currentProtocols, testUserMessage } from "./current-fixtures";

const stampA = "workspace-v1:" + "a".repeat(64);
const stampB = "workspace-v1:" + "b".repeat(64);
const order = new Map([["r", 1]]);

function goalWith(
    intent: string,
    options: {
        readonly messages?: readonly GoalMessage[];
        readonly currentStage?: RunStageState;
        readonly runId?: string;
    } = {},
): Goal {
    const runId = options.runId ?? "r";
    const base = createGoal({
        ...currentProtocols,
        id: "g",
        runId,
        promptBundleVersion: 1,
        maxSteps: 8,
        intent,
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

function userMessage(
    content: string,
    options: { readonly runId?: string; readonly messageId?: string; readonly afterSequence?: number } = {},
): GoalMessage {
    return testUserMessage(content, {
        runId: options.runId ?? "r",
        ...(options.messageId === undefined ? {} : { messageId: options.messageId }),
        position: { afterSequence: options.afterSequence ?? 0, order: 0 },
    });
}

function attempt(
    command: string,
    stdout = "",
    options: {
        readonly sequence?: number;
        readonly startedAt?: number;
        readonly runId?: string;
        readonly stamp?: string | undefined;
        readonly exitCode?: number;
        readonly outputTruncation?: boolean;
    } = {},
): CheckAttempt {
    const sequence = options.sequence ?? 3;
    const output: Record<string, unknown> = {
        exitCode: options.exitCode ?? 0,
        stdout,
        ...(options.outputTruncation ? { outputTruncation: true } : {}),
    };
    if (options.stamp !== undefined) output.verificationStamp = options.stamp;
    return {
        runId: options.runId ?? "r",
        sequence,
        startedAt: options.startedAt ?? sequence - 2,
        command,
        observation: { kind: "success", summary: "ok", output } as Observation,
    };
}

function ledgerOf(
    goal: Goal,
    input: {
        readonly checks?: readonly CheckAttempt[];
        readonly workspaceStamp?: string;
        readonly runOrder?: ReadonlyMap<string, number>;
        readonly missingThroughRun?: number;
        readonly stageDeclarations?: readonly AcceptanceStageDeclaration[];
        readonly stageAcceptances?: readonly AcceptanceStageAcceptance[];
        readonly observedCriteria?: readonly {
            readonly label: string;
            readonly command?: string;
            readonly runId: string;
            readonly afterSequence: number;
        }[];
        readonly evaluatedRequirements?: readonly {
            readonly id: string;
            readonly scopes: readonly string[];
            readonly status: "passed" | "failed" | "unverified";
            readonly reason: string | null;
            readonly evidenceIds: readonly string[];
        }[];
        readonly project?: ProjectAcceptanceDiscovery;
        readonly historyPartial?: boolean;
    } = {},
) {
    return buildAcceptanceLedger({
        goal,
        checks: input.checks ?? [],
        runOrder: input.runOrder ?? order,
        ...(input.workspaceStamp === undefined ? {} : { workspaceStamp: input.workspaceStamp }),
        ...(input.missingThroughRun === undefined ? {} : { missingThroughRun: input.missingThroughRun }),
        ...(input.stageDeclarations === undefined ? {} : { stageDeclarations: input.stageDeclarations }),
        ...(input.stageAcceptances === undefined ? {} : { stageAcceptances: input.stageAcceptances }),
        ...(input.observedCriteria === undefined ? {} : { observedCriteria: input.observedCriteria }),
        ...(input.evaluatedRequirements === undefined ? {} : { evaluatedRequirements: input.evaluatedRequirements }),
        ...(input.project === undefined ? {} : { project: input.project }),
        ...(input.historyPartial === undefined ? {} : { historyPartial: input.historyPartial }),
    });
}

test("验收条件身份与修订跨重复读取稳定，用户修订保留原始要求并限定新证据范围", () => {
    const goal = goalWith("check: ./perf => latency <= 30ms", {
        messages: [userMessage("check: ./perf => latency <= 20ms", { messageId: "user-2", afterSequence: 2 })],
    });
    const first = ledgerOf(goal, { workspaceStamp: stampA });
    const second = ledgerOf(goal, { workspaceStamp: stampA });
    assert.deepEqual(second, first);
    const metric = first.conditions.find((item) => item.source === "user" && item.kind === "metric");
    assert.ok(metric);
    assert.equal(metric.id, second.conditions.find((item) => item.source === "user")?.id);
    assert.equal(metric.label, "./perf => latency <= 20ms");
    assert.equal(metric.target?.target, 20);
    assert.equal(metric.revision, 2);
    assert.equal(metric.supersedes, `${metric.id}@1`);
    assert.match(metric.lastModifiedVersion, /user-2/);
    assert.equal(metric.status, "unverified");
    const original = first.revisions.find((item) => item.conditionId === metric.id && item.revision === 1);
    assert.ok(original);
    assert.equal(original.label, "./perf => latency <= 30ms");
    assert.equal(original.supersededBy, `${metric.id}@2`);
    const assessed = ledgerOf(goal, {
        workspaceStamp: stampA,
        checks: [
            attempt("./perf", "latency: 15ms", { startedAt: 1, stamp: stampA }),
            attempt("./perf", "latency: 15ms", { startedAt: 4, stamp: stampA }),
        ],
    });
    assert.equal(assessed.conditions.find((item) => item.source === "user")?.status, "passed");
    const oldEvidenceOnly = ledgerOf(goal, {
        workspaceStamp: stampA,
        checks: [attempt("./perf", "latency: 15ms", { startedAt: 1, stamp: stampA })],
    });
    assert.equal(oldEvidenceOnly.conditions.find((item) => item.source === "user")?.status, "unverified");
});

test("用户取消只作用于匹配条件，其他条件保持生效且原修订仍可查", () => {
    const goal = goalWith(
        [
            "check: npm test",
            "check: test -s result",
            "check: identify limitations",
            "check: ./perf => latency <= 20ms",
        ].join("\n"),
        {
            messages: [userMessage("取消验收：test -s result\n跳过测试", {
                messageId: "cancel-1", afterSequence: 2,
            })],
        },
    );
    const ledger = ledgerOf(goal);
    const byLabel = new Map(ledger.conditions.map((item) => [item.label, item]));
    const artifact = byLabel.get("test -s result");
    const tests = byLabel.get("npm test");
    assert.equal(artifact?.status, "cancelled");
    assert.equal(artifact?.active, false);
    assert.equal(artifact?.revision, 2);
    assert.match(artifact?.lastModifiedVersion ?? "", /cancel-1/);
    assert.equal(tests?.status, "cancelled");
    assert.equal(tests?.active, false);
    assert.equal(byLabel.get("identify limitations")?.status, "unverified");
    assert.equal(byLabel.get("./perf => latency <= 20ms")?.status, "unverified");
    const originalArtifact = ledger.revisions.find((item) =>
        item.conditionId === artifact?.id && item.revision === 1);
    assert.equal(originalArtifact?.label, "test -s result");
    assert.equal(originalArtifact?.supersededBy, `${artifact?.id}@2`);
    const staleCancel = goalWith("check: ./perf => latency <= 30ms\ncheck: ./perf => latency <= 20ms\ncancel check: ./perf => latency <= 30ms");
    const active = ledgerOf(staleCancel).conditions.find((item) => item.source === "user");
    assert.equal(active?.label, "./perf => latency <= 20ms");
    assert.notEqual(active?.status, "cancelled");
});

test("阶段条件不能覆盖用户条件，通用模型条件保持不可验证而非通过", () => {
    const stage: RunStageState = {
        stageId: "stage-1", revision: 1, status: "executing", target: "Verify",
        acceptanceCriteria: ["check: ./perf => score >= 1", "check: pytest", "Ensure quality"],
    };
    const goal = goalWith("check: ./perf => score >= 2", { currentStage: stage });
    const ledger = ledgerOf(goal, {
        workspaceStamp: stampA,
        checks: [attempt("pytest", "3 passed in 0.2s", { stamp: stampA })],
    });
    const perf = ledger.conditions.filter((item) => item.command === "./perf");
    assert.equal(perf.length, 1);
    assert.equal(perf[0]?.source, "user");
    assert.equal(perf[0]?.target?.target, 2);
    assert.equal(perf[0]?.status, "unverified");
    const stagePytest = ledger.conditions.find((item) => item.source === "stage" && item.command === "pytest");
    assert.equal(stagePytest?.status, "passed");
    const generic = ledger.conditions.find((item) => item.source === "stage" && item.label === "Ensure quality");
    assert.equal(generic?.status, "unverifiable");
    assert.equal(generic?.assessment, "mandatory");
    const noStage = ledgerOf(goal, {
        checks: [attempt("pytest", "3 passed in 0.2s", { stamp: stampA })],
        workspaceStamp: stampA,
    });
    assert.equal(noStage.conditions.find((item) => item.source === "user")?.status, "unverified");
});

test("阶段修订保留旧条件历史并退役删除的模型条件，过去阶段条件留在 Goal 账本中", () => {
    const stageTwo: RunStageState = {
        stageId: "stage-2", revision: 1, status: "executing", target: "Second",
        acceptanceCriteria: ["check: test -s out"],
    };
    const declarations: AcceptanceStageDeclaration[] = [
        { runId: "r", runNumber: 1, sequence: 1, stageId: "stage-1", revision: 1, target: "First",
            acceptanceCriteria: ["check: ./perf => speed >= 2x", "List interfaces"] },
        { runId: "r", runNumber: 1, sequence: 5, stageId: "stage-1", revision: 2, target: "First revised",
            acceptanceCriteria: ["check: ./perf => speed >= 3x", "List interfaces"] },
        { runId: "r", runNumber: 1, sequence: 9, stageId: "stage-2", revision: 1, target: "Second",
            acceptanceCriteria: ["check: test -s out"] },
    ];
    const goal = goalWith("Deliver the result.", { currentStage: stageTwo });
    const ledger = ledgerOf(goal, { stageDeclarations: [...declarations].reverse() });
    const stageOneMetric = ledger.conditions.find((item) => item.source === "stage" && item.command === "./perf");
    assert.ok(stageOneMetric);
    assert.equal(stageOneMetric.revision, 2);
    assert.equal(stageOneMetric.target?.target, 3);
    assert.equal(stageOneMetric.active, false);
    assert.equal(stageOneMetric.scope.stageId, "stage-1");
    assert.equal(ledger.revisions.find((item) => item.conditionId === stageOneMetric.id && item.revision === 1)?.label,
        "./perf => speed >= 2x");
    const list = ledger.conditions.find((item) => item.label === "List interfaces");
    assert.equal(list?.revision, 1);
    assert.equal(list?.active, false);
    const stageTwoOut = ledger.conditions.find((item) => item.source === "stage" && item.label === "test -s out");
    assert.equal(stageTwoOut?.active, true);
    assert.equal(stageTwoOut?.scope.stageId, "stage-2");

    const retired = ledgerOf(goalWith("Deliver.", {
        currentStage: { stageId: "stage-1", revision: 2, status: "executing", target: "One", acceptanceCriteria: ["check: pytest"] },
    }), {
        stageDeclarations: [
            { runId: "r", runNumber: 1, sequence: 1, stageId: "stage-1", revision: 1, target: "One",
                acceptanceCriteria: ["check: pytest", "Earlier check"] },
            { runId: "r", runNumber: 1, sequence: 4, stageId: "stage-1", revision: 2, target: "One",
                acceptanceCriteria: ["check: pytest"] },
        ],
    });
    const earlier = retired.conditions.find((item) => item.label === "Earlier check");
    assert.equal(earlier?.status, "cancelled");
    assert.equal(earlier?.active, false);
    assert.equal(earlier?.reason, "stage_retired");
    assert.equal(earlier?.revision, 2);
    assert.equal(retired.conditions.find((item) => item.label === "pytest")?.revision, 1);
});

test("模型证据引用只记录建议来源，不能让不同命令或通用条件通过", () => {
    const stage: RunStageState = {
        stageId: "stage-1", revision: 1, status: "accepted", target: "Verify",
        acceptanceCriteria: ["check: pytest", "Ensure quality"],
    };
    const goal = goalWith("Deliver.", { currentStage: stage });
    const declarations: AcceptanceStageDeclaration[] = [{
        runId: "r", runNumber: 1, sequence: 1, stageId: "stage-1", revision: 1, target: "Verify",
        acceptanceCriteria: ["check: pytest", "Ensure quality"],
    }];
    const checks = [attempt("./other", "", { sequence: 4, stamp: stampA })];
    const ledger = ledgerOf(goal, {
        workspaceStamp: stampA,
        checks,
        stageDeclarations: declarations,
        stageAcceptances: [{
            runId: "r", runNumber: 1, sequence: 5, stageId: "stage-1", revision: 1, evidenceSequences: [4],
        }],
    });
    const pytest = ledger.conditions.find((item) => item.source === "stage" && item.command === "pytest");
    assert.equal(pytest?.status, "unverified");
    const generic = ledger.conditions.find((item) => item.source === "stage" && item.label === "Ensure quality");
    assert.equal(generic?.status, "unverifiable");
    for (const condition of [pytest, generic]) {
        assert.ok(condition);
        const modelLinks = condition.evidenceLinks.filter((link) => link.source === "model");
        assert.equal(modelLinks.length, 1);
        assert.equal(modelLinks[0]?.relation, "model_suggestion");
        assert.equal(modelLinks[0]?.runId, "r");
        assert.equal(modelLinks[0]?.sequence, 4);
        assert.equal(condition.evidenceLinks.some((link) => link.source === "deterministic"), false);
    }
    const matching = ledgerOf(goal, {
        workspaceStamp: stampA,
        checks: [attempt("pytest", "3 passed in 0.2s", { sequence: 4, stamp: stampA })],
        stageDeclarations: declarations,
        stageAcceptances: [{
            runId: "r", runNumber: 1, sequence: 5, stageId: "stage-1", revision: 1, evidenceSequences: [4],
        }],
    });
    const passed = matching.conditions.find((item) => item.source === "stage" && item.command === "pytest");
    assert.equal(passed?.status, "passed");
    const sources = passed?.evidenceLinks.map((link) => link.source).sort();
    assert.deepEqual(sources, ["deterministic", "model"]);
    assert.equal(passed?.evidenceLinks.some((link) => link.source === "deterministic"
        && link.relation === "command_match" && link.current), true);
});

test("证据链接绑定当前工作区版本，旧版本过期且缺失印记保持未验证", () => {
    const goal = goalWith("check: test -s out.json");
    const passed = ledgerOf(goal, {
        workspaceStamp: stampA,
        checks: [attempt("test -s out.json", "", { sequence: 4, stamp: stampA })],
    });
    const condition = passed.conditions.find((item) => item.source === "user");
    assert.equal(condition?.status, "passed");
    assert.equal(condition?.kind, "artifact");
    assert.deepEqual(condition?.deliverables.map((item) => item.path), ["out.json"]);
    assert.equal(condition?.evidenceLinks[0]?.workspaceVersion, stampA);
    assert.equal(condition?.evidenceLinks[0]?.current, true);
    assert.equal(condition?.evidenceLinks[0]?.status, "passed");
    assert.equal(passed.evidence[0]?.workspaceVersion, stampA);
    assert.equal(passed.evidence[0]?.current, true);

    const stale = ledgerOf(goal, {
        workspaceStamp: stampB,
        checks: [attempt("test -s out.json", "", { sequence: 4, stamp: stampA })],
    });
    assert.equal(stale.conditions.find((item) => item.source === "user")?.status, "stale");
    assert.equal(stale.conditions.find((item) => item.source === "user")?.evidenceLinks[0]?.status, "stale");
    assert.equal(stale.conditions.find((item) => item.source === "user")?.evidenceLinks[0]?.current, false);

    const unavailable = ledgerOf(goal, {
        checks: [attempt("test -s out.json", "", { sequence: 4, stamp: stampA })],
    });
    assert.equal(unavailable.conditions.find((item) => item.source === "user")?.status, "unverified");
    assert.equal(unavailable.evidence[0]?.current, false);

    const partial = ledgerOf(goal, {
        workspaceStamp: stampA,
        missingThroughRun: 1,
        checks: [attempt("test -s out.json", "", { sequence: 4, stamp: stampA })],
    });
    assert.equal(partial.conditions.find((item) => item.source === "user")?.status, "unverified");
    assert.equal(partial.historyPartial, true);

    const compileOnly = ledgerOf(goalWith("check: pytest"), {
        workspaceStamp: stampA,
        checks: [attempt("npm run build", "", { sequence: 4, stamp: stampA })],
    });
    assert.equal(compileOnly.conditions.find((item) => item.source === "user")?.status, "unverified");
    assert.equal(compileOnly.conditions.find((item) => item.source === "user")?.evidenceCount, 0);
});

test("Node 测试要求作为带路径范围的用户条件投影，观察到的项目检查单独归类", () => {
    const goal = goalWith("Run node --test test/value.test.js.");
    const requestId = `${goal.state.messages[0]!.messageId}:0`;
    const ledger = ledgerOf(goal, {
        workspaceStamp: stampA,
        checks: [attempt("node --test test/value.test.js",
            "ℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0",
            { sequence: 4, stamp: stampA })],
        evaluatedRequirements: [{
            id: requestId,
            scopes: ["test/value.test.js"],
            status: "passed",
            reason: null,
            evidenceIds: ["ev:r:4"],
        }],
        observedCriteria: [{ label: "npm run build", command: "npm run build", runId: "r", afterSequence: 0 }],
    });
    const nodeRequest = ledger.conditions.find((item) => item.source === "user" && item.kind === "command");
    assert.ok(nodeRequest);
    assert.equal(nodeRequest.status, "passed");
    assert.equal(nodeRequest.scope.kind, "paths");
    assert.deepEqual(nodeRequest.scope.paths, ["test/value.test.js"]);
    assert.equal(nodeRequest.evidenceLinks[0]?.source, "deterministic");
    assert.equal(nodeRequest.evidenceLinks[0]?.relation, "scope_match");
    assert.equal(nodeRequest.evidenceLinks[0]?.sequence, 4);
    const observed = ledger.conditions.find((item) => item.source === "observed");
    assert.equal(observed?.command, "npm run build");
    assert.equal(observed?.status, "unverified");
});

test("项目候选保持建议与未验证，不自动满足、不覆盖用户条件且限制活跃条件数量", () => {
    const project: ProjectAcceptanceDiscovery = {
        status: "available",
        fingerprint: "project-fingerprint",
        candidates: [{
            id: "project:script:test",
            kind: "command",
            label: "package.json script \"test\"",
            command: "npm run test",
            sourcePath: "package.json",
            status: "unverified",
            executionAuthorization: "not_authorized",
        }],
    };
    const goal = goalWith("check: npm run test");
    const ledger = ledgerOf(goal, {
        workspaceStamp: stampA,
        checks: [attempt("npm run test", "Tests: 3 passed, 3 total", { sequence: 4, stamp: stampA })],
        project,
    });
    const user = ledger.conditions.find((item) => item.source === "user");
    assert.equal(user?.status, "passed");
    const advisory = ledger.conditions.find((item) => item.source === "project");
    assert.equal(advisory?.status, "unverified");
    assert.equal(advisory?.assessment, "advisory");
    assert.equal(advisory?.active, true);
    assert.equal(advisory?.executionAuthorization, "not_authorized");
    assert.equal(advisory?.evidenceLinks.length, 0);
    assert.equal(ledger.projectDiscovery.status, "available");
    assert.equal(ledger.projectDiscovery.candidateCount, 1);
    assert.equal(ledger.conditions.filter((item) => item.source === "project").length, 1);

    const manyLines = Array.from({ length: 20 }, (_, index) => `check: test -s file-${index}`).join("\n");
    const bounded = ledgerOf(goalWith(manyLines), { project });
    assert.equal(bounded.conditions.filter((item) => item.active).length, 16);
    assert.equal(bounded.truncated, true);
    assert.equal(bounded.conditions.find((item) => item.source === "user")?.source, "user");
});

test("紧凑模型投影只包含有界活跃条件并保留来源、修订和证据计数", () => {
    const lines = Array.from({ length: 18 }, (_, index) =>
        `check: test -s ${"a".repeat(60)}${index}`).join("\n");
    const goal = goalWith(lines, {
        messages: [userMessage("check: ./perf => latency <= 20ms", { messageId: "m2", afterSequence: 2 })],
    });
    const ledger = ledgerOf(goal, {
        workspaceStamp: stampA,
        checks: [attempt("./perf", "latency: 10ms", { sequence: 4, startedAt: 5, stamp: stampA })],
    });
    const compact = projectAcceptanceProgress(ledger);
    assert.ok(compact.length <= 16);
    assert.ok(compact.every((item) => item.label.length <= 96));
    assert.ok(compact.every((item) => !["cancelled", "superseded"].includes(item.status)));
    const metric = compact.find((item) => item.kind === "metric");
    assert.equal(metric?.status, "passed");
    assert.equal(metric?.revision, 1);
    assert.equal(metric?.evidenceCount, 1);
    assert.equal(metric?.source, "user");
    assert.ok(JSON.stringify(compact).length < 5_000);
    const bounded = ledgerOf(goalWith(
        "check: ./perf => latency <= 12ms",
        { messages: [userMessage("check: ./perf => latency <= 10ms", { messageId: "m3", afterSequence: 3 })] },
    ));
    const id = bounded.conditions.find((item) => item.source === "user")?.id;
    assert.ok(id);
    assert.ok(bounded.revisions.length <= 8);
    assert.equal(bounded.revisions[0]?.conditionId, id);
    assert.equal(bounded.revisions[0]?.revision, 1);
});

test("跨 Run 的用户重复要求递增修订并只接受新 Run 的证据", () => {
    const goal = goalWith("Deliver.", {
        runId: "r2",
        messages: [
            userMessage("check: pytest", { runId: "r1", messageId: "m-r1", afterSequence: 5 }),
            userMessage("check: pytest", { runId: "r2", messageId: "m-r2", afterSequence: 0 }),
        ],
    });
    const runOrder = new Map([["r1", 1], ["r2", 2]]);
    const ledger = ledgerOf(goal, {
        runOrder,
        workspaceStamp: stampA,
        checks: [attempt("pytest", "3 passed in 0.2s", { runId: "r2", sequence: 3, startedAt: 1, stamp: stampA })],
    });
    const condition = ledger.conditions.find((item) => item.source === "user");
    assert.equal(condition?.revision, 2);
    assert.match(condition?.lastModifiedVersion ?? "", /m-r2/);
    assert.equal(condition?.status, "passed");
    assert.equal(ledger.revisions.find((item) => item.revision === 1)?.messageId, "m-r1");
    assert.equal(ledger.revisions.find((item) => item.revision === 1)?.runId, "r1");
});

test("用户行为约束可独立撤销，代码示例和阶段声明不能替代用户要求", () => {
    const task = "修复支付模块，确保重复请求不会扣款，并且退款恢复余额。\n```\nResults must match sample\n```";
    const initial = ledgerOf(goalWith(task));
    const required = initial.conditions.filter(item => item.active && item.source === "user");
    assert.deepEqual(required.map(item => item.label), ["修复支付模块", "确保重复请求不会扣款", "退款恢复余额"]);
    assert.ok(required.every(item => item.status === "unverified" && item.assessment === "mandatory"));
    const revised = ledgerOf(goalWith(task, { messages: [userMessage("取消验收：退款恢复余额")] }));
    assert.equal(revised.conditions.find(item => item.id === required[2]?.id)?.status, "cancelled");
    assert.equal(revised.conditions.find(item => item.id === required[1]?.id)?.status, "unverified");
});
