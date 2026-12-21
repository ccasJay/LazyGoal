import assert from "node:assert/strict";
import { test } from "node:test";

import { computeActionRecoveryRef, createRun, transition } from "../src/index";
import type {
    RunInput,
    RunState,
    TransitionResult,
} from "../src/index";

function requireSuccessfulState(result: TransitionResult): RunState {
    if (!result.ok) {
        assert.fail(`expected a successful transition: ${result.error.message}`);
    }

    return result.state;
}

function requireFailedTransition(
    result: TransitionResult,
): Extract<TransitionResult, { readonly ok: false }> {
    if (result.ok) {
        assert.fail("expected an invalid transition");
    }

    return result;
}

function createRunningState(runId = "run-1"): RunState {
    return requireSuccessfulState(
        transition(createRun(runId), { kind: "start" }),
    );
}

function createWaitingState(runId = "run-1"): RunState {
    return requireSuccessfulState(
        transition(createRunningState(runId), {
            kind: "decision",
            decision: {
                kind: "wait",
                reason: "等待外部事件",
            },
        }),
    );
}

test("advances one transition at a time through the main lifecycle", () => {
    const created = createRun("run-1");
    assert.deepEqual(created.exposedToolIds, []);

    const running = requireSuccessfulState(
        transition(created, { kind: "start" }),
    );
    assert.equal(running.status, "running");
    assert.equal(running.stepCount, 0);
    assert.equal(running.lastStep, undefined);

    const waitDecision = {
        kind: "wait",
        reason: "等待外部事件",
    } as const;
    const waiting = requireSuccessfulState(
        transition(running, { kind: "decision", decision: waitDecision }),
    );
    assert.equal(waiting.status, "waiting");
    assert.equal(waiting.stepCount, 1);
    assert.deepEqual(waiting.lastStep, {
        kind: "decision",
        result: waitDecision,
    });

    const resumed = requireSuccessfulState(
        transition(waiting, { kind: "resume" }),
    );
    assert.equal(resumed.status, "running");
    assert.equal(resumed.stepCount, 1);
    assert.deepEqual(resumed.lastStep, {
        kind: "decision",
        result: waitDecision,
    });

    const completeDecision = {
        kind: "complete",
        evidenceSequences: [],
        summary: "目标已经完成",
    } as const;
    const completed = requireSuccessfulState(
        transition(resumed, {
            kind: "decision",
            decision: completeDecision,
        }),
    );
    assert.equal(completed.status, "completed");
    assert.equal(completed.stepCount, 2);
    assert.deepEqual(completed.lastStep, {
        kind: "decision",
        result: completeDecision,
    });
});

test("tool discovery advances one Step and cumulatively exposes matched tools", () => {
    const running = createRunningState();
    const first = requireSuccessfulState(transition(running, {
        kind: "tool_discovery",
        decision: { kind: "tool_discovery", query: "read" },
        matchedToolIds: ["read_file", "bash"],
    }));
    assert.equal(first.stepCount, 1);
    assert.deepEqual(first.exposedToolIds, ["read_file", "bash"]);
    assert.deepEqual(first.lastStep, {
        kind: "decision",
        result: { kind: "tool_discovery", query: "read" },
    });

    const second = requireSuccessfulState(transition(first, {
        kind: "tool_discovery",
        decision: { kind: "tool_discovery", query: "search" },
        matchedToolIds: ["bash", "find_files"],
    }));
    assert.equal(second.stepCount, 2);
    assert.deepEqual(second.exposedToolIds, ["read_file", "bash", "find_files"]);
});

test("stage_action persists a pending Action without consuming a Step", () => {
    const currentState = createRunningState();
    const input = {
        kind: "stage_action",
        action: {
            actionId: "action-1",
            toolId: "read_file",
            input: { path: "README.md" },
        },
    } as const satisfies RunInput;
    const stateBefore = JSON.parse(JSON.stringify(currentState));

    const nextState = requireSuccessfulState(transition(currentState, input));

    assert.notStrictEqual(nextState, currentState);
    assert.equal(nextState.status, "running");
    assert.equal(nextState.stepCount, 0);
    assert.equal(nextState.lastStep, undefined);
    assert.deepEqual(nextState.pendingAction, {
        action: input.action,
        status: "approved",
    });
    assert.deepEqual(currentState, stateBefore);
    assert.deepEqual(input.action, {
        actionId: "action-1",
        toolId: "read_file",
        input: { path: "README.md" },
    });
});

test("stage_action preserves its execution unit across approval", () => {
    const staged = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "stage_action",
            action: {
                actionId: "action-1",
                toolId: "read_file",
                input: { path: "README.md" },
            },
            executionUnitId: "execution-unit-1",
            status: "awaiting_approval",
            approvalKind: "sandbox",
        }),
    );

    assert.equal(staged.pendingAction?.executionUnitId, "execution-unit-1");

    const approved = requireSuccessfulState(
        transition(staged, { kind: "approve_action", actionId: "action-1" }),
    );

    assert.equal(approved.pendingAction?.executionUnitId, "execution-unit-1");
    assert.equal(approved.pendingAction?.status, "approved");
});

test("stage_action rejects an empty execution unit", () => {
    const result = transition(createRunningState(), {
        kind: "stage_action",
        action: {
            actionId: "action-1",
            toolId: "read_file",
            input: { path: "README.md" },
        },
        executionUnitId: " ",
    });

    assert.match(requireFailedTransition(result).error.message, /executionUnitId/);
});

test("observe_action records one Action Step and clears its pendingAction", () => {
    const staged = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "stage_action",
            action: {
                actionId: "action-1",
                toolId: "read_file",
                input: { path: "README.md" },
            },
        }),
    );

    const nextState = requireSuccessfulState(
        transition(staged, {
            kind: "observe_action",
            actionId: "action-1",
            observation: {
                kind: "failure",
                code: "FILE_NOT_FOUND",
                message: "README.md 不存在",
                retryable: true,
            },
        }),
    );

    assert.equal(nextState.status, "running");
    assert.equal(nextState.stepCount, 1);
    assert.equal(nextState.pendingAction, undefined);
    assert.deepEqual(nextState.lastStep, {
        kind: "action",
        action: {
            actionId: "action-1",
            toolId: "read_file",
            input: { path: "README.md" },
        },
        observation: {
            kind: "failure",
            code: "FILE_NOT_FOUND",
            message: "README.md 不存在",
            retryable: true,
        },
    });

    const repeated = transition(nextState, {
        kind: "observe_action",
        actionId: "action-1",
        observation: {
            kind: "success",
            output: "内容",
            summary: "读取成功",
        },
    });
    assert.equal(repeated.ok, false);
    assert.strictEqual(repeated.state, nextState);
});

test("stage_action can enter approval waiting without consuming a Step", () => {
    const nextState = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "stage_action",
            status: "awaiting_approval",
            action: {
                actionId: "action-approval",
                toolId: "read_file",
                input: { path: "README.md" },
            },
        }),
    );

    assert.equal(nextState.status, "waiting");
    assert.equal(nextState.stepCount, 0);
    assert.deepEqual(nextState.pendingAction, {
        action: {
            actionId: "action-approval",
            toolId: "read_file",
            input: { path: "README.md" },
        },
        status: "awaiting_approval",
    });
});

test("approve_action resumes the exact pending Action without consuming a Step", () => {
    const waiting = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "stage_action",
            status: "awaiting_approval",
            action: {
                actionId: "action-approve",
                toolId: "read_file",
                input: { path: "README.md" },
            },
        }),
    );

    const approved = requireSuccessfulState(
        transition(waiting, {
            kind: "approve_action",
            actionId: "action-approve",
        }),
    );

    assert.equal(approved.status, "running");
    assert.equal(approved.stepCount, waiting.stepCount);
    assert.deepEqual(approved.pendingAction, {
        action: waiting.pendingAction?.action,
        status: "approved",
        approvalScope: "action",
    });
    assert.equal(approved.lastStep, undefined);

    const wrongAction = transition(waiting, {
        kind: "approve_action",
        actionId: "action-other",
    });
    assert.equal(wrongAction.ok, false);
    assert.strictEqual(wrongAction.state, waiting);
});

test("recover_action moves an approved Action to manual recovery without consuming a Step", () => {
    const staged = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "stage_action",
            action: {
                actionId: "action-recover",
                toolId: "manual_tool",
                input: { value: "x" },
            },
        }),
    );

    const recovered = requireSuccessfulState(
        transition(staged, {
            kind: "recover_action",
            actionId: "action-recover",
        }),
    );

    assert.equal(recovered.status, "waiting");
    assert.equal(recovered.stepCount, 0);
    assert.deepEqual(recovered.pendingAction, {
        action: staged.pendingAction?.action,
        status: "outcome_unknown",
        recoveryRef: computeActionRecoveryRef("action-recover", 1),
    });

    // 首次批准命令不再消费未知结果等待；重执行必须显式引用本次恢复身份。
    const rejected = transition(recovered, {
        kind: "approve_action",
        actionId: "action-recover",
    });
    assert.equal(rejected.ok, false);

    const reapproved = requireSuccessfulState(
        transition(recovered, {
            kind: "retry_unknown_action",
            actionId: "action-recover",
            recoveryRef: computeActionRecoveryRef("action-recover", 1),
        }),
    );
    assert.equal(reapproved.status, "running");
    assert.equal(reapproved.stepCount, 0);
    assert.deepEqual(reapproved.pendingAction, {
        action: staged.pendingAction?.action,
        status: "approved",
        approvalScope: "action",
    });
});

test("reject_action records a rejected Observation as one Step", () => {
    const waiting = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "stage_action",
            status: "awaiting_approval",
            action: {
                actionId: "action-reject",
                toolId: "read_file",
                input: { path: "secret.txt" },
            },
        }),
    );

    const nextState = requireSuccessfulState(
        transition(waiting, {
            kind: "reject_action",
            actionId: "action-reject",
            reason: "用户拒绝读取该文件",
        }),
    );

    assert.equal(nextState.status, "running");
    assert.equal(nextState.stepCount, 1);
    assert.equal(nextState.pendingAction, undefined);
    assert.deepEqual(nextState.lastStep, {
        kind: "action",
        action: {
            actionId: "action-reject",
            toolId: "read_file",
            input: { path: "secret.txt" },
        },
        observation: {
            kind: "rejected",
            reason: "用户拒绝读取该文件",
        },
    });
});

test("decision completes, waits, or fails with exactly one Step", () => {
    const cases = [
        {
            decision: {
                kind: "complete",
                evidenceSequences: [],
                summary: "文件内容已核对",
            },
            status: "completed",
        },
        {
            decision: {
                kind: "wait",
                reason: "缺少文件路径",
            },
            status: "waiting",
        },
        {
            decision: {
                kind: "fail",
                error: "缺少必要权限",
            },
            status: "failed",
        },
    ] as const;

    for (const testCase of cases) {
        const nextState = requireSuccessfulState(
            transition(createRunningState(), {
                kind: "decision",
                decision: testCase.decision,
            }),
        );

        assert.equal(nextState.status, testCase.status);
        assert.equal(nextState.stepCount, 1);
        assert.equal(nextState.pendingAction, undefined);
        assert.deepEqual(nextState.lastStep, {
            kind: "decision",
            result: testCase.decision,
        });
    }
});

test("resume returns a waiting decision to running without recounting it", () => {
    const waiting = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "decision",
            decision: {
                kind: "wait",
                reason: "缺少文件路径",
            },
        }),
    );

    const resumed = requireSuccessfulState(
        transition(waiting, { kind: "resume" }),
    );

    assert.equal(resumed.status, "running");
    assert.equal(resumed.stepCount, 1);
    assert.deepEqual(resumed.lastStep, waiting.lastStep);
    assert.equal(resumed.pendingAction, undefined);
});

test("execution_error stops without counting a Step and preserves unknown outcome", () => {
    const staged = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "stage_action",
            action: {
                actionId: "action-error",
                toolId: "read_file",
                input: { path: "README.md" },
            },
        }),
    );

    const nextState = requireSuccessfulState(
        transition(staged, {
            kind: "execution_error",
            code: "TOOL_EXECUTION_ERROR",
            message: "读取进程中断",
        }),
    );

    assert.equal(nextState.status, "failed");
    assert.equal(nextState.stepCount, 0);
    assert.equal(nextState.lastStep, undefined);
    assert.deepEqual(nextState.pendingAction, {
        action: {
            actionId: "action-error",
            toolId: "read_file",
            input: { path: "README.md" },
        },
        status: "outcome_unknown",
        recoveryRef: computeActionRecoveryRef("action-error", 1),
    });
    assert.deepEqual(nextState.stopReason, {
        kind: "execution_error",
        code: "TOOL_EXECUTION_ERROR",
        message: "读取进程中断",
    });
});

test("cancel clears a staged Action without consuming a Step", () => {
    const staged = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "stage_action",
            action: {
                actionId: "action-cancel",
                toolId: "read_file",
                input: { path: "README.md" },
            },
        }),
    );

    const nextState = requireSuccessfulState(
        transition(staged, { kind: "cancel" }),
    );

    assert.equal(nextState.status, "cancelled");
    assert.equal(nextState.stepCount, 0);
    assert.equal(nextState.pendingAction, undefined);
});

test("rejects illegal Action/Observation combinations without changing state", () => {
    const staged = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "stage_action",
            action: {
                actionId: "action-illegal",
                toolId: "read_file",
                input: { path: "README.md" },
            },
        }),
    );

    const cases: readonly RunInput[] = [
        {
            kind: "stage_action",
            action: {
                actionId: "action-other",
                toolId: "read_file",
                input: { path: "other.md" },
            },
        },
        {
            kind: "observe_action",
            actionId: "wrong-action",
            observation: {
                kind: "success",
                output: "内容",
                summary: "读取成功",
            },
        },
        {
            kind: "decision",
            decision: {
                kind: "complete",
                evidenceSequences: [],
                summary: "仍有 Action 未完成",
            },
        },
    ];

    for (const input of cases) {
        const result = transition(staged, input);

        assert.equal(result.ok, false, input.kind);
        assert.strictEqual(result.state, staged, input.kind);
        assert.equal(result.error.code, "INVALID_TRANSITION");
    }

    const emptyActionId = transition(createRunningState(), {
        kind: "stage_action",
        action: {
            actionId: "",
            toolId: "read_file",
            input: { path: "README.md" },
        },
    });
    assert.equal(emptyActionId.ok, false);
});

const cancellationCases: ReadonlyArray<{
    readonly status: "created" | "running" | "waiting";
    readonly createState: () => RunState;
}> = [
    {
        status: "created",
        createState: () => createRun("run-created"),
    },
    {
        status: "running",
        createState: () => createRunningState("run-running"),
    },
    {
        status: "waiting",
        createState: () => createWaitingState("run-waiting"),
    },
];

for (const cancellationCase of cancellationCases) {
    test(`cancel moves ${cancellationCase.status} to cancelled without counting a step`, () => {
        const currentState = cancellationCase.createState();

        const nextState = requireSuccessfulState(
            transition(currentState, { kind: "cancel" }),
        );

        assert.notStrictEqual(nextState, currentState);
        assert.equal(nextState.status, "cancelled");
        assert.equal(nextState.stepCount, currentState.stepCount);
        assert.deepEqual(nextState.lastStep, currentState.lastStep);
    });
}

test("an invalid non-terminal transition returns the original state and error", () => {
    const currentState = createRunningState();
    const input = { kind: "resume" } as const satisfies RunInput;
    const stateBefore = JSON.parse(JSON.stringify(currentState));
    const inputBefore = JSON.parse(JSON.stringify(input));

    const result = requireFailedTransition(transition(currentState, input));

    assert.equal(result.error.code, "INVALID_TRANSITION");
    assert.ok(result.error.message.length > 0);
    assert.strictEqual(result.state, currentState);
    assert.deepEqual(currentState, stateBefore);
    assert.deepEqual(input, inputBefore);
});

const terminalStates: readonly RunState[] = [
    {
        ...createRun("run-completed"),
        status: "completed",
        stepCount: 1,
        lastStep: {
            kind: "decision",
            result: {
                kind: "complete",
                evidenceSequences: [],
                summary: "已完成",
            },
        },
    },
    {
        ...createRun("run-failed"),
        status: "failed",
        stepCount: 1,
        lastStep: {
            kind: "decision",
            result: {
                kind: "fail",
                error: "执行失败",
            },
        },
    },
    {
        ...createRun("run-cancelled"),
        status: "cancelled",
    },
];

for (const terminalState of terminalStates) {
    test(`${terminalState.status} rejects further input`, () => {
        const result = requireFailedTransition(
            transition(terminalState, { kind: "start" }),
        );

        assert.equal(result.error.code, "INVALID_TRANSITION");
        assert.strictEqual(result.state, terminalState);
    });
}

test("approve_action_revision freezes the final execution version and rejects mismatched identities", () => {
    const staged = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "stage_action",
            status: "awaiting_approval",
            action: {
                actionId: "action-revise",
                toolId: "write_file",
                input: { path: "a.txt" },
            },
        }),
    );

    const executionVersion = {
        original: { actionId: "action-revise", toolId: "write_file", input: { path: "a.txt" } },
        input: { path: "b.txt" },
        reviewRef: "review:0123456789abcdef0123456789abcdef",
        scope: "action" as const,
        revision: { source: "user" as const },
    };

    const approved = requireSuccessfulState(
        transition(staged, {
            kind: "approve_action_revision",
            actionId: "action-revise",
            executionVersion,
        }),
    );
    assert.equal(approved.status, "running");
    assert.equal(approved.stepCount, 0);
    assert.deepEqual(approved.pendingAction?.executionVersion, executionVersion);
    // 原请求不被覆盖。
    assert.deepEqual(approved.pendingAction?.action.input, { path: "a.txt" });

    const wrongTool = transition(staged, {
        kind: "approve_action_revision",
        actionId: "action-revise",
        executionVersion: {
            ...executionVersion,
            original: { ...executionVersion.original, toolId: "other_tool" },
        },
    });
    assert.equal(wrongTool.ok, false);

    const wrongAction = transition(staged, {
        kind: "approve_action_revision",
        actionId: "action-other",
        executionVersion,
    });
    assert.equal(wrongAction.ok, false);
});

test("approve_action_revision does not consume an unknown-outcome wait", () => {
    const staged = requireSuccessfulState(
        transition(createRunningState(), {
            kind: "stage_action",
            status: "awaiting_approval",
            action: {
                actionId: "action-revise",
                toolId: "write_file",
                input: { path: "a.txt" },
            },
        }),
    );
    const approved = requireSuccessfulState(
        transition(staged, { kind: "approve_action", actionId: "action-revise" }),
    );
    const unknown = requireSuccessfulState(
        transition(approved, { kind: "recover_action", actionId: "action-revise" }),
    );

    const rejected = transition(unknown, {
        kind: "approve_action_revision",
        actionId: "action-revise",
        executionVersion: {
            original: { actionId: "action-revise", toolId: "write_file", input: { path: "a.txt" } },
            input: { path: "b.txt" },
            reviewRef: "review:0123456789abcdef0123456789abcdef",
            scope: "action",
        },
    });
    assert.equal(rejected.ok, false);
});

test("retry_model_stage resumes the same failed Run only for an exhausted model request", () => {
    const running = createRunningState("run-retry");
    const failedWithFinalization = {
        ...running,
        status: "failed" as const,
        stopReason: {
            kind: "execution_error" as const,
            code: "MODEL_REQUEST_FAILED" as const,
            message: "Model request failed after 6 attempts: the connection to the provider timed out",
        },
        finalization: {
            status: "failed" as const,
            terminationReason: "execution_error" as const,
            stopCode: "MODEL_REQUEST_FAILED",
            deliveryStatus: "unverified" as const,
            deliverables: [],
            evidence: [],
            unmetConditions: [],
            recovery: { modelStageRetryable: true, unknownActionOutcome: false },
        },
    };
    const failed = requireSuccessfulState(transition(running, {
        kind: "execution_error",
        code: "MODEL_REQUEST_FAILED",
        message: "Model request failed after 6 attempts: the connection to the provider timed out",
    }));
    assert.equal(failed.status, "failed");
    assert.equal(failed.stepCount, 0);

    const retried = requireSuccessfulState(transition(failedWithFinalization, { kind: "retry_model_stage" }));
    assert.equal(retried.status, "running");
    assert.equal(retried.id, failed.id);
    assert.equal(retried.stepCount, failed.stepCount);
    assert.equal(retried.stopReason, undefined);
    assert.equal(retried.finalization, undefined);

    const otherFailure = requireSuccessfulState(transition(running, {
        kind: "execution_error",
        code: "INVALID_AGENT_DECISION",
        message: "The model response did not satisfy the required format.",
    }));
    assert.equal(requireFailedTransition(transition(otherFailure, { kind: "retry_model_stage" })).error.code, "INVALID_TRANSITION");

    const unsettledAction = {
        ...failed,
        pendingAction: {
            action: { actionId: "action-1", toolId: "probe", input: {} },
            status: "outcome_unknown" as const,
            recoveryRef: computeActionRecoveryRef("action-1", 1),
        },
    };
    assert.equal(requireFailedTransition(transition(unsettledAction, { kind: "retry_model_stage" })).error.code, "INVALID_TRANSITION");
    assert.equal(requireFailedTransition(transition(running, { kind: "retry_model_stage" })).error.code, "INVALID_TRANSITION");
});
