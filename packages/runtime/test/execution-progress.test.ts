import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCommittedEvidenceIndex } from "../src/evidence-gate";
import { allocateImmutableEvent, type TrajectoryEventDraft } from "../src/trajectory";
import { createGoal } from "../src/domain";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";
import { decisionProgress, executionProgress, latestCheckStatus } from "../src/execution-progress";

const ref = { goalId: "g", runId: "r", phase: "executing" } as const;
const success = { kind: "success", output: {}, summary: "ok" } as const;

function progress(drafts: TrajectoryEventDraft[], committedThroughSequence = drafts.length) {
    const events = drafts.map((draft, i) => allocateImmutableEvent(draft, i + 1, "e" + i));
    return executionProgress(buildCommittedEvidenceIndex({ ...ref, committedThroughSequence, events: events.reverse() }));
}

const edit: TrajectoryEventDraft = {
    ...ref, eventType: "tool_finished", readOnly: false, actionId: "edit",
    payload: { type: "tool_finished", actionId: "edit", toolId: "write_file", observation: success },
};

function shell(command: string, failed = false, stdout = "3 passed in 0.22s", exitCode = 0): TrajectoryEventDraft[] {
    const tool = { actionId: "shell", toolId: "bash" };
    return [
        { ...ref, eventType: "tool_started", actionId: tool.actionId,
            payload: { type: "tool_started", ...tool, input: { command } } },
        { ...ref, eventType: "tool_finished", actionId: tool.actionId, readOnly: false,
            payload: { type: "tool_finished", ...tool, observation: failed
                ? { kind: "failure", code: "COMMAND_FAILED", message: "failed", retryable: true }
                : { ...success, output: { exitCode, stdout } } } },
    ];
}

test("验证必须来自已提交的实际执行，再次修改会使先前结果过期", () => {
    const events = [edit, ...shell("python3 -m pytest -q"), edit];
    assert.deepEqual(progress(events, 3), {
        consecutiveReadOnlyTurns: 0, lastChangeSequence: 1, lastVerificationSequence: 3, verification: "passed",
    });
    assert.equal(progress(events).verification, "stale");
    assert.equal(progress([edit, ...shell("pytest", true)]).verification, "failed");
    assert.equal(progress([edit, ...shell("pytest")], 2).verification, "unknown");
});

test("任意命令、伪装的测试和没有测试终报的命令均不能证明验证通过", () => {
    for (const command of ["echo pytest", "pytest || true", "node --test", "npm test -- --help", "ls"]) {
        assert.equal(progress([edit, ...shell(command)]).verification, "unknown", command);
    }
});

const decide: TrajectoryEventDraft = {
    ...ref, eventType: "model_context_frame",
    payload: { type: "model_context_frame", stage: "decide", conversationPosition: 0, epochNumber: 0, sections: [] },
};
const read: TrajectoryEventDraft = {
    ...ref, eventType: "tool_finished", readOnly: true, actionId: "read",
    payload: { type: "tool_finished", actionId: "read", toolId: "read_file", observation: success },
};

test("一个决定下的混合批次不算只读，已提交的纯读取批次只计一次", () => {
    const think: TrajectoryEventDraft = {
        ...ref, eventType: "model_context_frame",
        payload: { type: "model_context_frame", stage: "think", conversationPosition: 0, epochNumber: 0, sections: [] },
    };
    const rejected: TrajectoryEventDraft = {
        ...ref, eventType: "observation_recorded", actionId: "denied",
        payload: { type: "observation_recorded", actionId: "denied", observation: { kind: "rejected", reason: "denied" } },
    };
    const events = [decide, read, read, decide, read];
    assert.equal(progress([decide, read, think, read]).consecutiveReadOnlyTurns, 1);
    assert.equal(progress([decide, read, rejected]).consecutiveReadOnlyTurns, 0);
    assert.equal(progress([decide]).consecutiveReadOnlyTurns, 0);
    assert.equal(progress([decide, decide, read]).consecutiveReadOnlyTurns, 1);
    assert.deepEqual(progress(events), { consecutiveReadOnlyTurns: 2, verification: "unknown" });
    assert.equal(progress([...events, edit, read]).consecutiveReadOnlyTurns, 0);
    assert.equal(progress([...events, ...shell("echo unknown")]).consecutiveReadOnlyTurns, 0);
    assert.equal(progress([...events, decide, read], 5).consecutiveReadOnlyTurns, 2);
});

test("单任务摘要与同一提交边界的模型进展共享检查时效", () => {
    for (const events of [[decide, read], [edit], shell("pytest", true), [...shell("pytest"), edit], [edit, ...shell("pytest")]]) {
        const committed = events.map((event, index) => allocateImmutableEvent(event, index + 1));
        assert.equal(latestCheckStatus(committed), progress(events).verification);
    }
});

test("测试终报须匹配实际命令并包含已通过的测试", () => {
    assert.equal(progress(shell("pytest", false, "2 passed in 0.1s", 1)).verification, "unknown");
    const [, result] = shell("pytest");
    for (const input of [null, { command: ["pytest"] }]) {
        const started: TrajectoryEventDraft = {
            ...ref, eventType: "tool_started", actionId: "shell",
            payload: { type: "tool_started", actionId: "shell", toolId: "bash", input },
        };
        assert.equal(progress([started, result!]).verification, "unknown");
    }
    const [started] = shell("pytest");
    const denied: TrajectoryEventDraft = {
        ...ref, eventType: "tool_finished", actionId: "shell",
        payload: { type: "tool_finished", actionId: "shell", toolId: "bash",
            observation: { kind: "failure", code: "TIMEOUT", message: "timeout", retryable: true } },
    };
    assert.equal(progress([started!, denied]).verification, "unknown");
    const node = "# tests 1\n# pass 1\n# fail 0\n# skipped 0\n# cancelled 0\n# todo 0";
    for (const [command, output] of [
        ["node --test", node], ["npm test", node], ["npm run test", "Tests: 2 passed, 2 total"],
        ["cargo test", "test result: ok. 1 passed; 0 failed; 0 ignored"],
        ["go test ./...", "ok   example/app  0.2s"], ["pytest", "=== 1 passed in 0.35s ==="],
    ] as const) {
        assert.equal(progress(shell(command, false, output)).verification, "passed", command);
        assert.equal(progress(shell(command, false, "")).verification, "unknown", command);
    }
    assert.equal(progress(shell("node --test", false, node.replaceAll("1", "0"))).verification, "unknown");
    assert.equal(progress(shell("pytest", false, "0 passed in 0.11s")).verification, "unknown");
});

test("编译检查和实际测试分开，其他程序退出 0 不代表通过", () => {
    const tests = shell("pytest");
    const compile = shell("tsc --noEmit", false, "");
    const actual = progress([...tests, edit, ...compile]);
    assert.equal(actual.verification, "stale");
    assert.deepEqual(actual.build, { command: "tsc --noEmit", status: "passed", sequence: 5 });
    assert.equal(progress([...compile, edit]).build?.status, "stale");
    assert.equal(progress(shell("cargo check", true)).build?.status, "failed");
    assert.equal(progress(shell("go build ./...", false, "")).build?.status, "passed");
    assert.equal(progress(shell("tsc --noEmit || true")).build, undefined);
});

test("Shell 工作区增量中的源变更会使检查过期，生成、临时与不确定增量不会", () => {
    const delta = (
        entries: readonly { readonly path: string; readonly kind: "created" | "modified" | "generated" | "deleted"; readonly source?: "metadata" }[],
        overrides: { readonly coverage?: "complete" | "partial"; readonly attribution?: "action" | "batch" | "uncertain" } = {},
    ) => ({
        coverage: overrides.coverage ?? "complete",
        attribution: overrides.attribution ?? "action",
        scope: "action",
        entries: entries.map((entry) => ({ ...entry, source: entry.source ?? "metadata" })),
        omitted: 0,
        reasons: [],
    } as const);
    const attach = (drafts: TrajectoryEventDraft[], workspaceDelta: ReturnType<typeof delta>) =>
        drafts.map((draft) => draft.eventType === "tool_finished"
            ? { ...draft, workspaceDelta } as TrajectoryEventDraft
            : draft);
    const passed = shell("pytest");
    const source = attach(shell("sed -i s/a/b/ src.txt", false, ""), delta([{ path: "src.txt", kind: "modified" }], {}));
    assert.equal(progress([edit, ...passed, ...source]).verification, "stale");
    const generated = attach(shell("npm run build", false, ""), delta([
        { path: "dist/app.js", kind: "generated" },
        { path: "tmp/cache.tmp", kind: "created" },
    ], {}));
    const generatedProgress = progress([edit, ...passed, ...generated]);
    assert.equal(generatedProgress.verification, "passed");
    assert.equal(generatedProgress.build?.status, "passed");
    const partial = attach(shell("sed -i s/a/b/ src.txt", false, ""), delta(
        [{ path: "src.txt", kind: "modified" }],
        { coverage: "partial" },
    ));
    const batch = attach(shell("sed -i s/a/b/ src.txt", false, ""), delta(
        [{ path: "src.txt", kind: "modified" }],
        { attribution: "batch" },
    ));
    assert.equal(progress([edit, ...passed, ...partial]).verification, "passed");
    assert.equal(progress([edit, ...passed, ...batch]).verification, "passed");
});

test("模型核对当前 Run 的验收范围时复用同一提交边界，不再从磁盘重读历史", async () => {
    const initial = createGoal({
        ...currentProtocols, id: "g", runId: "r", promptBundleVersion: 1, maxSteps: 4,
        intent: "Run node --test ok.test.js.",
        profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: ["write_file"] },
    });
    const run = { ...initial.state.run, committedThroughSequence: 1 };
    const goal = { ...initial, state: { ...initial.state, run } };
    const index = buildCommittedEvidenceIndex({ ...ref, committedThroughSequence: 1, events: [allocateImmutableEvent(edit, 1)] });
    const trajectory = new InMemoryTrajectoryStore();
    let reads = 0;
    const read = trajectory.readWithBoundary.bind(trajectory);
    trajectory.readWithBoundary = async (...args) => { reads++; return read(...args); };
    const result = await decisionProgress(goal, index, trajectory, undefined, undefined);
    assert.equal(result.requestedChecks?.[0]?.reason, "not_run");
    assert.equal(result.lastChangeSequence, 1);
    assert.equal(reads, 0);

    const newer = { ...run, committedThroughSequence: 2 };
    const changed = await decisionProgress({ ...goal, state: { ...goal.state, run: newer } }, index, trajectory, undefined, undefined);
    assert.equal(changed.requestedChecks?.[0]?.reason, "history_partial");
    assert.equal(reads, 1);
});

test("用户要求的产物核验必须绑定已提交观察，只有当前版本能通过", async t => {
    const { mkdtemp, realpath, rm, writeFile } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { readVerificationWorkspace } = await import("../../sandbox/src/index");
    const root = await realpath(await mkdtemp(join(tmpdir(), "goal-check-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, "out.json"), "{}");
    const initial = createGoal({
        ...currentProtocols, id: "g", runId: "r", promptBundleVersion: 1, maxSteps: 4,
        intent: "check: test -s out.json",
        profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: ["bash"] },
    });
    const tool = { actionId: "shell", toolId: "bash" };
    const workspace = await readVerificationWorkspace(root);
    assert.ok(workspace);
    const observation = { ...success, output: { exitCode: 0, verificationStamp: workspace.stamp } };
    const drafts: TrajectoryEventDraft[] = [shell("test -s out.json")[0]!,
        { ...ref, ...tool, eventType: "tool_finished", payload: { type: "tool_finished", ...tool, observation } },
        { ...ref, actionId: "shell", eventType: "observation_recorded",
            payload: { type: "observation_recorded", actionId: "shell", observation } },
    ];
    const events = drafts.map((draft, index) => allocateImmutableEvent(draft, index + 1));
    async function status(committedThroughSequence: number) {
        const run = { ...initial.state.run, committedThroughSequence };
        const goal = { ...initial, state: { ...initial.state, run } };
        const index = buildCommittedEvidenceIndex({ ...ref, committedThroughSequence, events });
        const progress = await decisionProgress(goal, index, new InMemoryTrajectoryStore(), root, undefined);
        return progress.criteria?.[0]?.status;
    }
    assert.equal(await status(2), "unverified");
    assert.equal(await status(3), "passed");
    await writeFile(join(root, "out.json"), "");
    assert.equal(await status(3), "stale");
});
