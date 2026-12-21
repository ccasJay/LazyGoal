import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { WorkspaceDelta, WorkspaceDeltaEntry } from "../../sandbox/src/index";
import { buildAcceptanceLedger, type AcceptanceStageDeclaration } from "../src/acceptance-ledger";
import type { CheckAttempt } from "../src/acceptance";
import { createGoal, type Goal } from "../src/domain";
import { allocateImmutableEvent, type TrajectoryEvent, type TrajectoryEventDraft } from "../src/trajectory";
import {
    extractVerificationEvidence,
    parseBuildDiagnostics,
    parseJUnitReport,
    parseStructuredVerificationReport,
    VERIFICATION_REPORT_PROTOCOL,
} from "../src/verification-evidence";
import { currentProtocols } from "./current-fixtures";

const ref = { goalId: "g", runId: "r", phase: "executing" } as const;
const digest = (text: string) => createHash("sha256").update(text).digest("hex");

async function workspace(t: { after(fn: () => Promise<void>): void }): Promise<string> {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-evidence-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    return root;
}

function event(draft: TrajectoryEventDraft, sequence: number): TrajectoryEvent {
    return allocateImmutableEvent(draft, sequence, `event-${sequence}`);
}

function goalOf(intent: string, criteria: readonly string[] = []): Goal {
    const base = createGoal({
        ...currentProtocols, id: "g", runId: "r", promptBundleVersion: 1, maxSteps: 8, intent,
        profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: ["bash", "write_file"] },
    });
    const stage = criteria.length === 0 ? undefined : {
        stageId: "stage-1", revision: 1, status: "executing" as const, target: "Verify",
        acceptanceCriteria: [...criteria],
    };
    return {
        ...base,
        state: {
            ...base.state,
            ...(stage === undefined ? {} : { run: { ...base.state.run, currentStage: stage } }),
        },
    };
}

function delta(entries: readonly WorkspaceDeltaEntry[], overrides: Partial<WorkspaceDelta> = {}): WorkspaceDelta {
    return {
        coverage: "complete",
        attribution: "action",
        scope: "action",
        entries,
        omitted: 0,
        reasons: [],
        ...overrides,
    };
}

function digestEntry(path: string, text: string): WorkspaceDeltaEntry {
    return {
        path, kind: "created", source: "metadata",
        content: { kind: "digest", before: null, after: digest(text) },
    };
}

function shellEvents(input: {
    readonly actionId?: string;
    readonly command: string;
    readonly observation: Record<string, unknown>;
    readonly failed?: boolean;
    readonly startedSequence: number;
    readonly workspaceDelta?: WorkspaceDelta;
    readonly fileChanges?: readonly { path: string; before: string | null; after: string | null }[];
    readonly runId?: string;
    readonly programId?: string;
    readonly callIndex?: number;
}): readonly TrajectoryEvent[] {
    const actionId = input.actionId ?? "shell";
    const tool = { actionId, toolId: "bash" };
    const observation = input.failed
        ? {
            kind: "failure" as const,
            code: "COMMAND_FAILED",
            message: "Command exited with code 1",
            retryable: true,
            details: input.observation as never,
        }
        : { kind: "success" as const, summary: "ok", output: input.observation as never };
    const meta = {
        ...ref,
        ...(input.runId === undefined ? {} : { runId: input.runId }),
        ...(input.programId === undefined ? {} : { programId: input.programId, callIndex: input.callIndex ?? 0 }),
    };
    return [
        event({
            ...meta, eventType: "tool_started", actionId,
            payload: { type: "tool_started", ...tool, input: { command: input.command } },
        }, input.startedSequence),
        event({
            ...meta, eventType: "tool_finished", actionId, readOnly: false,
            ...(input.workspaceDelta === undefined ? {} : { workspaceDelta: input.workspaceDelta }),
            ...(input.fileChanges === undefined ? {} : { fileChanges: input.fileChanges }),
            payload: { type: "tool_finished", ...tool, observation },
        }, input.startedSequence + 1),
        event({
            ...meta, eventType: "observation_recorded", actionId,
            payload: { type: "observation_recorded", actionId, observation },
        }, input.startedSequence + 2),
    ];
}

function writeEvents(input: {
    readonly actionId: string;
    readonly path: string;
    readonly text: string;
    readonly startedSequence: number;
    readonly runId?: string;
}): readonly TrajectoryEvent[] {
    const tool = { actionId: input.actionId, toolId: "write_file" };
    const observation = { kind: "success" as const, summary: "written", output: { path: input.path, bytes: input.text.length } };
    const runId = input.runId ?? "r";
    return [
        event({
            ...ref, runId, eventType: "tool_started", actionId: input.actionId,
            payload: { type: "tool_started", ...tool, input: { path: input.path, content: input.text } },
        }, input.startedSequence),
        event({
            ...ref, runId, eventType: "tool_finished", actionId: input.actionId, readOnly: false,
            fileChanges: [{ path: input.path, before: null, after: digest(input.text) }],
            payload: { type: "tool_finished", ...tool, observation },
        }, input.startedSequence + 1),
        event({
            ...ref, runId, eventType: "observation_recorded", actionId: input.actionId,
            payload: { type: "observation_recorded", actionId: input.actionId, observation },
        }, input.startedSequence + 2),
    ];
}

function checkAttempt(command: string, observation: Record<string, unknown>, options: {
    readonly sequence?: number;
    readonly startedAt?: number;
    readonly eventSequences?: readonly number[];
    readonly runId?: string;
    readonly runNumber?: number;
    readonly failed?: boolean;
} = {}): CheckAttempt {
    const sequence = options.sequence ?? 3;
    return {
        runId: options.runId ?? "r",
        ...(options.runNumber === undefined ? {} : { runNumber: options.runNumber }),
        sequence,
        startedAt: options.startedAt ?? sequence - 2,
        ...(options.eventSequences === undefined ? {} : { eventSequences: options.eventSequences }),
        command,
        observation: options.failed
            ? { kind: "failure", code: "COMMAND_FAILED", message: "failed", retryable: true, details: observation as never }
            : { kind: "success", summary: "ok", output: observation as never },
    };
}

test("JUnit XML parser counts suites and rejects unsafe or malformed reports", () => {
    const passed = parseJUnitReport(`<?xml version="1.0"?>
<testsuites tests="3" failures="0" errors="0" skipped="0">
  <testsuite name="unit" tests="3" failures="0" errors="0" skipped="0">
    <testcase classname="math" name="adds"/>
    <testcase classname="math" name="subtracts"/>
    <testcase classname="math" name="divides"/>
  </testsuite>
</testsuites>`);
    assert.equal(passed.ok, true);
    if (passed.ok) {
        assert.deepEqual(passed.counts, { tests: 3, failures: 0, errors: 0, skipped: 0 });
        assert.deepEqual(passed.failedNames, []);
        assert.equal(passed.testNames.length, 3);
    }
    const failed = parseJUnitReport(`<testsuite tests="2" failures="1" errors="0" skipped="0">
        <testcase name="one"/><testcase name="two"><failure message="boom"/></testcase>
    </testsuite>`);
    assert.equal(failed.ok, true);
    if (failed.ok) {
        assert.equal(failed.counts.failures, 1);
        assert.deepEqual(failed.failedNames, ["two"]);
    }
    for (const xml of [
        `<testsuite tests="1" failures="0"`,
        `<!DOCTYPE testsuite [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><testsuite tests="1"/>`,
        `<testsuite tests="1"><testcase name="a"/></testsuite><extra/>`,
        `<testsuite tests="1" failures="2" errors="1"/>`,
        `<testsuite tests="1"><testcase name="a"></testsuite>`,
        `<testsuite tests="1"><testcase name="a">${"x".repeat(300_000)}</testcase></testsuite>`,
    ]) {
        assert.equal(parseJUnitReport(xml).ok, false, xml.slice(0, 60));
    }
    const mixed = parseJUnitReport(`<testsuites>
        <testsuite tests="2" failures="0" errors="1" skipped="1">
            <testcase name="passes"/><testcase name="errors"><error/></testcase><testcase name="skips"><skipped/></testcase>
        </testsuite>
    </testsuites>`);
    assert.equal(mixed.ok, false, "testcase 数与声明的 tests 不一致时拒绝");
    const errored = parseJUnitReport(`<testsuites><testsuite tests="2" failures="0" errors="1" skipped="0">
        <testcase name="ok"/><testcase name="bad"><error/></testcase>
    </testsuite></testsuites>`);
    assert.equal(errored.ok, true);
    if (errored.ok) assert.deepEqual(errored.counts, { tests: 2, failures: 0, errors: 1, skipped: 0 });
    const skipped = parseJUnitReport(`<testsuite tests="2" failures="0" errors="0" skipped="1">
        <testcase name="ok"/><testcase name="later"><skipped/></testcase>
    </testsuite>`);
    assert.equal(skipped.ok, true);
    if (skipped.ok) assert.equal(skipped.counts.skipped, 1);
});

test("结构化 JSON 验证协议只接受显式版本、字段和一致的检查结果", () => {
    const text = JSON.stringify({
        protocol: VERIFICATION_REPORT_PROTOCOL,
        checks: [
            { kind: "test", name: "unit", status: "passed", counts: { tests: 2, passed: 2, failed: 0, skipped: 0 },
                scope: { paths: ["src/a.ts"], tests: ["unit"] } },
            { kind: "build", name: "compile", status: "passed", errors: 0, warnings: 1 },
            { kind: "artifact", name: "report", status: "passed", paths: ["out/report.json"],
                digests: [{ path: "out/report.json", sha256: digest("ok") }] },
            { kind: "behavior", name: "CLI answers", status: "passed", scope: { names: ["cli.answer"] } },
            { kind: "metric", name: "latency", value: 12, unit: "ms", operator: "<=", target: 20 },
        ],
    });
    const parsed = parseStructuredVerificationReport(text);
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
        assert.equal(parsed.checks.length, 5);
        assert.equal(parsed.checks.find((item) => item.kind === "metric")?.status, "passed");
    }
    for (const invalid of [
        JSON.stringify({ protocol: "lazygoal-verification@2", checks: [] }),
        JSON.stringify({ protocol: VERIFICATION_REPORT_PROTOCOL, checks: [{ kind: "behavior", name: "x", status: "passed", raw: "no" }] }),
        JSON.stringify({ protocol: VERIFICATION_REPORT_PROTOCOL, checks: [{ kind: "test", name: "x", status: "passed", counts: { tests: 1, passed: 0, failed: 1, skipped: 0 } }] }),
        JSON.stringify({ passed: true, checks: [{ kind: "behavior", name: "x", status: "passed" }] }),
        `{"protocol":"${VERIFICATION_REPORT_PROTOCOL}","checks":[{"kind":"metric","name":"x","value":1e999,"unit":"ms","operator":"<=","target":5}]}`,
        JSON.stringify({ protocol: VERIFICATION_REPORT_PROTOCOL, checks: [{ kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }, { kind: "metric", name: "x", value: 1, unit: "ms", operator: "<=", target: 5 }] }),
        JSON.stringify({ protocol: VERIFICATION_REPORT_PROTOCOL, checks: [{ kind: "behavior", name: "x", status: "passed", scope: { paths: ["../escape"] } }] }),
        JSON.stringify({ protocol: VERIFICATION_REPORT_PROTOCOL, checks: [{ kind: "metric", name: "x", value: 2, unit: "ms", operator: "<=", target: 5, status: "failed" }] }),
        JSON.stringify({ protocol: VERIFICATION_REPORT_PROTOCOL, checks: [{ kind: "behavior", name: "x", status: "passed" }] }).padEnd(200_000, " "),
        "not json",
    ]) {
        assert.equal(parseStructuredVerificationReport(invalid).ok, false, invalid.slice(0, 80));
    }
});

test("构建诊断只保留有界错误、警告计数和诊断码", () => {
    const parsed = parseBuildDiagnostics(
        "src/a.ts(1,2): error TS2322: Type mismatch\nsrc/b.ts: warning TS6133: unused\n" + "error\n".repeat(1000),
    );
    assert.equal(parsed.errors >= 2, true);
    assert.equal(parsed.warnings, 1);
    assert.deepEqual(parsed.codes.slice(0, 2), ["TS2322", "TS6133"]);
    assert.ok(parsed.codes.length <= 8);
});

test("命令与工具收据按证明类型分离，构建与执行成功不冒充行为或测试", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "out.json"), "{}");
    const events = [
        ...shellEvents({
            actionId: "build", command: "tsc --noEmit", startedSequence: 1,
            observation: { exitCode: 0, stdout: "src/a.ts(1,2): error TS2322: hidden", verificationStamp: "workspace-v1:" + "a".repeat(64) },
        }),
        ...shellEvents({
            actionId: "perf", command: "./perf", startedSequence: 4,
            observation: { exitCode: 0, stdout: "latency: 12ms\n", verificationStamp: "workspace-v1:" + "a".repeat(64) },
        }),
    ];
    const checks = [
        checkAttempt("tsc --noEmit", { exitCode: 0, stdout: "src/a.ts(1,2): error TS2322: hidden", verificationStamp: "workspace-v1:" + "a".repeat(64) },
            { sequence: 3, eventSequences: [2, 3] }),
        checkAttempt("./perf", { exitCode: 0, stdout: "latency: 12ms\n", verificationStamp: "workspace-v1:" + "a".repeat(64) },
            { sequence: 6, eventSequences: [5, 6] }),
    ];
    const records = await extractVerificationEvidence({
        currentRunId: "r",
        checks,
        runs: [{ runId: "r", runNumber: 1, events }],
        rootPath: root,
        workspaceStamp: "workspace-v1:" + "a".repeat(64),
        modelAssociations: [{ runId: "r", runNumber: 1, sequence: 3 }],
    });
    const build = records.find((item) => item.proofKind === "build_result");
    assert.equal(build?.status, "passed");
    assert.equal(build?.adapter, "build");
    assert.equal(JSON.stringify(records).includes("hidden"), false);
    assert.equal(JSON.stringify(records).includes("src/a.ts"), false);
    const metric = records.find((item) => item.proofKind === "numeric_metric");
    assert.equal(metric?.adapter, "metric");
    assert.equal(metric?.metrics?.[0]?.name, "latency");
    assert.equal(metric?.metrics?.[0]?.value, 12);
    assert.equal(metric?.freshness, "current");
    const association = records.find((item) => item.proofKind === "model_association");
    assert.equal(association?.status, "unverified");
    assert.equal(association?.reason, "model_suggestion_only");
    assert.equal(records.some((item) => item.proofKind === "behavior_result"), false);
});

test("只有已提交命令产生的新报告才形成 JUnit 或 JSON 证据，写入工具报告被拒绝", async t => {
    const root = await workspace(t);
    const junit = `<testsuite tests="1" failures="0" errors="0" skipped="0"><testcase name="ok"/></testsuite>`;
    await mkdir(join(root, "reports"));
    await writeFile(join(root, "reports", "junit.xml"), junit);
    const shell = shellEvents({
        actionId: "verify", command: "node scripts/verify.mjs", startedSequence: 1,
        observation: { exitCode: 0, stdout: "" },
        workspaceDelta: delta([digestEntry("reports/junit.xml", junit)]),
    });
    const written = writeEvents({ actionId: "write", path: "reports/junit.xml", text: junit, startedSequence: 4 });
    const accepted = await extractVerificationEvidence({
        currentRunId: "r",
        checks: [],
        runs: [{ runId: "r", runNumber: 1, events: shell }],
        rootPath: root,
        workspaceStamp: "workspace-v1:" + "a".repeat(64),
    });
    const junitRecord = accepted.find((item) => item.adapter === "junit");
    assert.equal(junitRecord?.status, "passed");
    assert.equal(junitRecord?.proofKind, "test_result");
    assert.equal(junitRecord?.artifact?.path, "reports/junit.xml");
    assert.equal(junitRecord?.freshness, "current");
    await rm(join(root, "reports", "junit.xml"), { force: true });
    const deleted = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [{ runId: "r", runNumber: 1, events: shell }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
    });
    const deletedRecord = deleted.find((item) => item.adapter === "junit");
    assert.equal(deletedRecord?.status, "unverified");
    assert.equal(deletedRecord?.reason, "artifact_missing");
    assert.equal(deletedRecord?.freshness, "stale");
    await mkdir(join(root, "reports"), { recursive: true });
    await writeFile(join(root, "reports", "junit.xml"), junit);
    const rejected = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [{ runId: "r", runNumber: 1, events: written }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
    });
    assert.equal(rejected.some((item) => item.adapter === "junit" || item.adapter === "json"), false);
});

test("自定义脚本写出的 JSON 报告按显式检查映射，缺失或篡改的产物不通过", async t => {
    const root = await workspace(t);
    await mkdir(join(root, "out"));
    const report = JSON.stringify({
        protocol: VERIFICATION_REPORT_PROTOCOL,
        checks: [
            { kind: "behavior", name: "CLI answers", status: "passed", scope: { paths: ["src/cli.ts"] } },
            { kind: "metric", name: "latency", value: 15, unit: "ms", operator: "<=", target: 20 },
            { kind: "test", name: "unit", status: "passed", counts: { tests: 1, passed: 1, failed: 0, skipped: 0 } },
            { kind: "build", name: "build", status: "passed", errors: 0 },
            { kind: "artifact", name: "out", status: "passed", paths: ["out/result.txt"] },
        ],
    });
    await writeFile(join(root, "out", "verify.json"), report);
    await writeFile(join(root, "out", "result.txt"), "done");
    const events = shellEvents({
        actionId: "verify", command: "node scripts/verify.mjs", startedSequence: 1,
        observation: { exitCode: 0, stdout: "" },
        workspaceDelta: delta([digestEntry("out/verify.json", report)]),
    });
    const records = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [{ runId: "r", runNumber: 1, events }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
    });
    const behavior = records.find((item) => item.proofKind === "behavior_result");
    assert.equal(behavior?.status, "passed");
    assert.deepEqual(behavior?.scope.paths, ["src/cli.ts"]);
    assert.equal(behavior?.adapter, "json");
    const metric = records.find((item) => item.proofKind === "numeric_metric" && item.adapter === "json");
    assert.equal(metric?.status, "passed");
    assert.equal(records.find((item) => item.proofKind === "test_result" && item.adapter === "json")?.status, "passed");
    assert.equal(records.find((item) => item.proofKind === "build_result" && item.adapter === "json")?.status, "passed");
    assert.equal(records.find((item) => item.proofKind === "artifact_exists" && item.adapter === "json")?.status, "passed");

    const failedCommandEvents = shellEvents({
        actionId: "verify", command: "node scripts/verify.mjs", startedSequence: 1, failed: true,
        observation: { exitCode: 1, stdout: "" },
        workspaceDelta: delta([digestEntry("out/verify.json", report)]),
    });
    const failedCommand = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [{ runId: "r", runNumber: 1, events: failedCommandEvents }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
    });
    assert.equal(failedCommand.find((item) => item.proofKind === "behavior_result")?.status, "unverified");
    assert.equal(failedCommand.find((item) => item.proofKind === "behavior_result")?.reason, "command_failed");

    await writeFile(join(root, "out", "verify.json"), JSON.stringify({ protocol: VERIFICATION_REPORT_PROTOCOL, checks: [{ kind: "behavior", name: "CLI answers", status: "passed" }] }));
    const changed = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [{ runId: "r", runNumber: 1, events }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
    });
    const stale = changed.find((item) => item.adapter === "json");
    assert.equal(stale?.status, "unverified");
    assert.equal(stale?.reason, "artifact_changed");
    assert.equal(stale?.freshness, "stale");
    assert.equal(stale?.proofKind, "artifact_content");
});

test("失败命令中的 JUnit 失败报告可作为失败证据，但全通过报告不能覆盖命令失败", async t => {
    const root = await workspace(t);
    const failing = `<testsuite tests="1" failures="1" errors="0" skipped="0"><testcase name="one"><failure/></testcase></testsuite>`;
    const passing = `<testsuite tests="1" failures="0" errors="0" skipped="0"><testcase name="one"/></testsuite>`;
    await writeFile(join(root, "failing.xml"), failing);
    await writeFile(join(root, "passing.xml"), passing);
    const failingEvents = shellEvents({
        actionId: "verify", startedSequence: 1, command: "node scripts/verify.mjs", failed: true,
        observation: { exitCode: 1, stdout: "" }, workspaceDelta: delta([digestEntry("failing.xml", failing)]),
    });
    const failed = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [{ runId: "r", runNumber: 1, events: failingEvents }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
    });
    const failedRecord = failed.find((item) => item.adapter === "junit");
    assert.equal(failedRecord?.status, "failed");
    assert.equal(failedRecord?.reason, "tests_failed");

    const passingEvents = shellEvents({
        actionId: "verify", startedSequence: 1, command: "node scripts/verify.mjs", failed: true,
        observation: { exitCode: 1, stdout: "" }, workspaceDelta: delta([digestEntry("passing.xml", passing)]),
    });
    const notPassed = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [{ runId: "r", runNumber: 1, events: passingEvents }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
    });
    const passingRecord = notPassed.find((item) => item.adapter === "junit");
    assert.equal(passingRecord?.status, "unverified");
    assert.equal(passingRecord?.reason, "command_failed");
});

test("文件存在与内容摘要只证明产物本身，保护路径、链接和超限保持未验证或仅元数据", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "out.txt"), "hello");
    await writeFile(join(root, "large.txt"), "x".repeat(200_000));
    await writeFile(join(root, "binary.bin"), Buffer.from([0, 255, 0, 1]));
    await symlink(join(root, "out.txt"), join(root, "link.txt"));
    const records = await extractVerificationEvidence({
        currentRunId: "r",
        checks: [checkAttempt("test -s out.txt", {}, { sequence: 3 })],
        runs: [],
        rootPath: root,
        workspaceStamp: "workspace-v1:" + "a".repeat(64),
        artifactPaths: ["out.txt", "large.txt", "binary.bin", "link.txt", ".git/config", "../escape", "missing.txt"],
    });
    const normal = records.find((item) => item.scope.paths?.includes("out.txt") && item.adapter === "file");
    assert.equal(normal?.status, "passed");
    assert.equal(normal?.proofKind, "artifact_content");
    assert.equal(normal?.artifact?.digest, digest("hello"));
    const large = records.find((item) => item.scope.paths?.includes("large.txt") && item.adapter === "file");
    assert.equal(large?.status, "passed");
    assert.equal(large?.proofKind, "artifact_exists");
    assert.equal(large?.reason, "exists_metadata_only");
    const binary = records.find((item) => item.scope.paths?.includes("binary.bin") && item.adapter === "file");
    assert.equal(binary?.reason, "exists_metadata_only");
    const link = records.find((item) => item.scope.paths?.includes("link.txt") && item.adapter === "file");
    assert.equal(link?.status, "unverified");
    assert.equal(link?.reason, "artifact_unreadable");
    const protectedPath = records.find((item) => item.scope.paths?.includes(".git/config") && item.adapter === "file");
    assert.equal(protectedPath?.status, "unverified");
    assert.equal(protectedPath?.reason, "protected_path");
    const invalidPath = records.find((item) => item.scope.paths?.includes("../escape") && item.adapter === "file");
    assert.equal(invalidPath?.status, "unverified");
    assert.equal(invalidPath?.reason, "invalid_path");
    const missing = records.find((item) => item.scope.paths?.includes("missing.txt") && item.adapter === "file");
    assert.equal(missing?.status, "unverified");
    assert.equal(missing?.reason, "file_missing");
    const symlinkRoot = join(root, "root-link");
    await symlink(root, symlinkRoot);
    const unavailable = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [], rootPath: symlinkRoot,
        workspaceStamp: "workspace-v1:" + "a".repeat(64), artifactPaths: ["out.txt"],
    });
    assert.equal(unavailable.find((item) => item.adapter === "file")?.status, "unverified");
});

test("工作区版本与后续源变更决定时效，生成与临时变化不会使证据过期", async t => {
    const root = await workspace(t);
    const stampA = "workspace-v1:" + "a".repeat(64);
    const stampB = "workspace-v1:" + "b".repeat(64);
    const sourceChange = shellEvents({
        actionId: "edit", command: "sed -i s/a/b/ src.js", startedSequence: 4,
        observation: { exitCode: 0, stdout: "" },
        workspaceDelta: delta([{ path: "src.js", kind: "modified", source: "metadata" }]),
    });
    const generatedChange = shellEvents({
        actionId: "gen", command: "npm run build", startedSequence: 4,
        observation: { exitCode: 0, stdout: "" },
        workspaceDelta: delta([
            { path: "dist/app.js", kind: "generated", source: "metadata" },
            { path: "tmp/cache.tmp", kind: "created", source: "metadata" },
        ]),
    });
    const check = checkAttempt("python3 -m pytest -q", { exitCode: 0, stdout: "1 passed in 0.1s", verificationStamp: stampA },
        { sequence: 3, eventSequences: [2, 3] });
    const withSource = await extractVerificationEvidence({
        currentRunId: "r", checks: [check],
        runs: [{ runId: "r", runNumber: 1, events: [...shellEvents({
            actionId: "check", command: "python3 -m pytest -q", startedSequence: 1,
            observation: { exitCode: 0, stdout: "1 passed in 0.1s", verificationStamp: stampA },
        }), ...sourceChange] }],
        rootPath: root, workspaceStamp: stampB,
    });
    const stale = withSource.find((item) => item.proofKind === "test_result");
    assert.equal(stale?.freshness, "stale");
    assert.equal(stale?.freshnessReason, "later_source_change");
    const staleLedger = buildAcceptanceLedger({
        goal: goalOf("check: python3 -m pytest -q"),
        checks: [check],
        runOrder: new Map([["r", 1]]),
        workspaceStamp: stampB,
        verificationEvidence: withSource,
    });
    const condition = staleLedger.conditions.find((item) => item.source === "user");
    assert.equal(condition?.status, "stale");
    assert.equal(condition?.evidenceLinks.some((link) => link.status === "stale" && link.current === false), true);
    assert.equal(staleLedger.verificationEvidence?.some((item) => item.freshness === "stale"), true);

    const generatedEvents = [...shellEvents({
        actionId: "check", command: "python3 -m pytest -q", startedSequence: 1,
        observation: { exitCode: 0, stdout: "1 passed in 0.1s", verificationStamp: stampA },
    }), ...generatedChange];
    const generated = await extractVerificationEvidence({
        currentRunId: "r", checks: [check],
        runs: [{ runId: "r", runNumber: 1, events: generatedEvents }],
        rootPath: root, workspaceStamp: stampB,
    });
    const retained = generated.find((item) => item.proofKind === "test_result");
    assert.equal(retained?.freshness, "current");
    assert.equal(retained?.freshnessReason, "generated_change_ignored");
    const generatedLedger = buildAcceptanceLedger({
        goal: goalOf("check: python3 -m pytest -q"),
        checks: [check],
        runOrder: new Map([["r", 1]]),
        workspaceStamp: stampB,
        verificationEvidence: generated,
    });
    assert.equal(generatedLedger.conditions.find((item) => item.source === "user")?.status, "passed");
});

test("声明作用域的 JSON 证据在无关变化后仍当前，目标文件摘要匹配时存在证据保持当前", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "out.txt"), "fixed");
    const report = JSON.stringify({
        protocol: VERIFICATION_REPORT_PROTOCOL,
        checks: [
            { kind: "behavior", name: "scope", status: "passed", scope: { paths: ["src/a.ts"] } },
            { kind: "behavior", name: "unscoped", status: "passed" },
        ],
    });
    await writeFile(join(root, "verify.json"), report);
    const events = [
        ...writeEvents({ actionId: "write", path: "out.txt", text: "fixed", startedSequence: 1 }),
        ...shellEvents({
            actionId: "verify", command: "node scripts/verify.mjs", startedSequence: 4,
            observation: { exitCode: 0, stdout: "" }, workspaceDelta: delta([digestEntry("verify.json", report)]),
        }),
        ...shellEvents({
            actionId: "other", command: "touch src/b.ts", startedSequence: 7,
            observation: { exitCode: 0, stdout: "" },
            workspaceDelta: delta([{ path: "src/b.ts", kind: "created", source: "metadata" }]),
        }),
    ];
    const records = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [{ runId: "r", runNumber: 1, events }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "b".repeat(64), artifactPaths: ["out.txt"],
    });
    const scoped = records.find((item) => item.scope.names?.includes("scope"));
    assert.equal(scoped?.freshness, "current");
    assert.equal(scoped?.freshnessReason, "scope_disjoint");
    const unscoped = records.find((item) => item.scope.names?.includes("unscoped"));
    assert.equal(unscoped?.freshness, "stale");
    assert.equal(unscoped?.freshnessReason, "later_source_change");
    const file = records.find((item) => item.adapter === "file" && item.scope.paths?.includes("out.txt"));
    assert.equal(file?.freshness, "current");
    assert.equal(file?.status, "passed");
});

test("历史不完整、工作区不可用与缺失印记使证据保持未验证", async t => {
    const root = await workspace(t);
    const stamp = "workspace-v1:" + "a".repeat(64);
    const events = [...shellEvents({
        actionId: "check", command: "python3 -m pytest -q", startedSequence: 1,
        observation: { exitCode: 0, stdout: "1 passed in 0.1s", verificationStamp: stamp },
    })];
    const check = checkAttempt("python3 -m pytest -q", { exitCode: 0, stdout: "1 passed in 0.1s", verificationStamp: stamp },
        { sequence: 3, eventSequences: [2, 3] });
    const partial = await extractVerificationEvidence({
        currentRunId: "r", checks: [check], runs: [{ runId: "r", runNumber: 1, events }],
        rootPath: root, workspaceStamp: stamp, missingThroughRun: 1,
    });
    assert.equal(partial.find((item) => item.proofKind === "test_result")?.freshness, "unknown");
    assert.equal(partial.find((item) => item.proofKind === "test_result")?.freshnessReason, "history_partial");

    const noWorkspace = await extractVerificationEvidence({
        currentRunId: "r", checks: [check], runs: [{ runId: "r", runNumber: 1, events }],
    });
    assert.equal(noWorkspace.find((item) => item.proofKind === "test_result")?.freshness, "unknown");

    const missing = await extractVerificationEvidence({
        currentRunId: "r", checks: [checkAttempt("pytest", { exitCode: 0, stdout: "1 passed in 0.1s" }, { sequence: 3 })],
        runs: [], rootPath: root, workspaceStamp: stamp,
    });
    assert.equal(missing.find((item) => item.proofKind === "test_result")?.freshness, "unknown");
    assert.equal(missing.find((item) => item.proofKind === "test_result")?.freshnessReason, "missing_stamp");

    const unavailableLedger = buildAcceptanceLedger({
        goal: goalOf("check: python3 -m pytest -q"),
        checks: [check],
        runOrder: new Map([["r", 1]]),
        workspaceStamp: stamp,
        verificationEvidence: partial,
    });
    assert.notEqual(unavailableLedger.conditions.find((item) => item.source === "user")?.status, "passed");
});

test("账本将行为证据仅绑定显式名称条件，构建与测试证据不满足通用功能条件", async t => {
    const root = await workspace(t);
    const report = JSON.stringify({
        protocol: VERIFICATION_REPORT_PROTOCOL,
        checks: [{ kind: "behavior", name: "Feature works", status: "passed", scope: { names: ["feature.works"] } }],
    });
    await writeFile(join(root, "verify.json"), report);
    const events = shellEvents({
        actionId: "verify", command: "node scripts/verify.mjs", startedSequence: 1,
        observation: { exitCode: 0, stdout: "" }, workspaceDelta: delta([digestEntry("verify.json", report)]),
    });
    const records = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [{ runId: "r", runNumber: 1, events }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
    });
    const declarations: AcceptanceStageDeclaration[] = [{
        runId: "r", runNumber: 1, sequence: 0, stageId: "stage-1", revision: 1, target: "Verify",
        acceptanceCriteria: ["check: Feature works", "check: Unrelated behavior"],
    }];
    const ledger = buildAcceptanceLedger({
        goal: goalOf("Deliver."), checks: [], runOrder: new Map([["r", 1]]),
        workspaceStamp: "workspace-v1:" + "a".repeat(64),
        stageDeclarations: declarations,
        verificationEvidence: records,
    });
    const feature = ledger.conditions.find((item) => item.label === "Feature works");
    assert.equal(feature?.status, "passed");
    const unrelated = ledger.conditions.find((item) => item.label === "Unrelated behavior");
    assert.equal(unrelated?.status, "unverifiable");
    const behaviorLink = feature?.evidenceLinks.find((link) => link.proofKind === "behavior_result");
    assert.equal(behaviorLink?.relation, "behavior_match");

    const buildEvents = shellEvents({
        actionId: "build", command: "tsc --noEmit", startedSequence: 1,
        observation: { exitCode: 0, stdout: "" },
    });
    const buildRecords = await extractVerificationEvidence({
        currentRunId: "r",
        checks: [checkAttempt("tsc --noEmit", { exitCode: 0, stdout: "" }, { sequence: 3, eventSequences: [2, 3] })],
        runs: [{ runId: "r", runNumber: 1, events: buildEvents }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
    });
    const buildLedger = buildAcceptanceLedger({
        goal: goalOf("Deliver."), checks: [], runOrder: new Map([["r", 1]]),
        workspaceStamp: "workspace-v1:" + "a".repeat(64),
        stageDeclarations: [{
            runId: "r", runNumber: 1, sequence: 0, stageId: "stage-1", revision: 1, target: "Verify",
            acceptanceCriteria: ["check: Feature works"],
        }],
        verificationEvidence: buildRecords,
    });
    assert.equal(buildLedger.conditions.find((item) => item.label === "Feature works")?.status, "unverifiable");
    assert.equal(buildLedger.verificationEvidence?.some((item) => item.proofKind === "build_result" && item.status === "passed"), true);
});


test("结构化指标回归、阈值失败与单位不匹配保持可见且不越权通过", async t => {
    const root = await workspace(t);
    await mkdir(join(root, "reports"));
    const metricReport = (value: number, unit: string) => JSON.stringify({
        protocol: VERIFICATION_REPORT_PROTOCOL,
        checks: [{ kind: "metric", name: "latency", value, unit, operator: "<=", target: 20, status: value <= 20 ? "passed" : "failed", scope: { paths: ["src/app.ts"] } }],
    });
    const first = metricReport(12, "ms");
    const second = metricReport(25, "ms");
    const mismatch = metricReport(1, "s");
    await writeFile(join(root, "reports", "first.json"), first);
    await writeFile(join(root, "reports", "second.json"), second);
    await writeFile(join(root, "reports", "mismatch.json"), mismatch);
    const events = [
        ...shellEvents({
            actionId: "verify-one", command: "node scripts/verify.mjs", startedSequence: 1,
            observation: { exitCode: 0, stdout: "" },
            workspaceDelta: delta([digestEntry("reports/first.json", first)]),
        }),
        ...shellEvents({
            actionId: "verify-two", command: "node scripts/verify.mjs", startedSequence: 4,
            observation: { exitCode: 0, stdout: "" },
            workspaceDelta: delta([digestEntry("reports/second.json", second)]),
        }),
        ...shellEvents({
            actionId: "verify-three", command: "node scripts/verify.mjs", startedSequence: 7,
            observation: { exitCode: 0, stdout: "" },
            workspaceDelta: delta([digestEntry("reports/mismatch.json", mismatch)]),
        }),
    ];
    const records = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [{ runId: "r", runNumber: 1, events }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
    });
    const metrics = records.filter((item) => item.adapter === "json" && item.proofKind === "numeric_metric");
    assert.equal(metrics.length, 3);
    assert.equal(metrics.some((item) => item.status === "failed" && item.reason === "metric_threshold_failed"), true);
    const regressionRecords = records.filter((item) => item.metrics?.[0]?.unit === "ms");
    assert.equal(regressionRecords.length, 2);
    const ledger = buildAcceptanceLedger({
        goal: goalOf("check: node scripts/verify.mjs => latency <= 20ms"),
        checks: [], runOrder: new Map([["r", 1]]),
        workspaceStamp: "workspace-v1:" + "a".repeat(64),
        verificationEvidence: regressionRecords,
    });
    const condition = ledger.conditions.find((item) => item.source === "user" && item.kind === "metric");
    assert.equal(condition?.status, "failed");
    assert.equal(condition?.metric?.trend, "regressed");
    assert.equal(condition?.metric?.best, 12);
    assert.equal(condition?.metric?.current, 25);

    const unitLedger = buildAcceptanceLedger({
        goal: goalOf("check: node scripts/verify.mjs => latency <= 20ms"),
        checks: [], runOrder: new Map([["r", 1]]),
        workspaceStamp: "workspace-v1:" + "a".repeat(64),
        verificationEvidence: records.filter((item) => item.metrics?.[0]?.unit === "s"),
    });
    assert.equal(unitLedger.conditions.find((item) => item.source === "user" && item.kind === "metric")?.status, "unverified");
});

test("模型关联记录始终未验证，不能形成条件的确定性通过链接", async t => {
    const root = await workspace(t);
    const records = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [{ runId: "r", runNumber: 1, events: [] }],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
        modelAssociations: [{ runId: "r", runNumber: 1, sequence: 4 }],
    });
    const association = records.find((item) => item.proofKind === "model_association");
    assert.equal(association?.status, "unverified");
    assert.equal(association?.freshness, "unknown");
    const ledger = buildAcceptanceLedger({
        goal: goalOf("check: Feature works"),
        checks: [], runOrder: new Map([["r", 1]]),
        workspaceStamp: "workspace-v1:" + "a".repeat(64),
        verificationEvidence: records,
        modelEvidenceSuggestions: [{ runId: "r", stageId: "stage-1", sequences: [4] }],
    });
    const condition = ledger.conditions.find((item) => item.label === "Feature works");
    assert.equal(condition?.status, "unverified");
    assert.equal(condition?.evidenceLinks.some((link) => link.source === "deterministic"), false);
});

test("缺失文件、历史不完整与不可用根不会让文件证据通过", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "out.txt"), "present");
    const partial = await extractVerificationEvidence({
        currentRunId: "r", checks: [], runs: [],
        rootPath: root, workspaceStamp: "workspace-v1:" + "a".repeat(64),
        artifactPaths: ["out.txt"], missingThroughRun: 1,
    });
    const record = partial.find((item) => item.adapter === "file" && item.scope.paths?.includes("out.txt"));
    assert.equal(record?.status, "unverified");
    assert.equal(record?.freshness, "unknown");
    assert.equal(record?.reason, "history_partial");
});
