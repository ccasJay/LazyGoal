import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCommittedEvidenceIndex } from "../src/evidence-gate";
import { allocateImmutableEvent, type TrajectoryEventDraft } from "../src/trajectory";
import { executionProgress, verificationFeedback } from "../src/execution-progress";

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

test("只读完成、明确失败、缺失验证和过期验证得到不同处理", () => {
    assert.equal(verificationFeedback(progress([decide, read])), undefined);
    assert.match(verificationFeedback(progress([edit]))!, /without a confirmed/);
    assert.match(verificationFeedback(progress(shell("pytest", true)))!, /failed/);
    assert.match(verificationFeedback(progress([...shell("pytest"), edit]))!, /changed after/);
    assert.equal(verificationFeedback(progress([edit, ...shell("pytest")])), undefined);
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
