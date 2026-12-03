import assert from "node:assert/strict";
import { test } from "node:test";

import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, type Goal } from "../../../packages/runtime/src/index";
import { canAutoResumeSupervisor } from "../src/runtime/supervisor-recovery";

function goal(): Goal {
    return createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        id: "goal-supervisor",
        intent: "supervise",
        promptBundleVersion: 1,
        profile: { id: "supervisor", systemPrompt: "s", instructions: [], toolIds: [] },
        runId: "run-1",
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    });
}

function withRun(run: Partial<Goal["state"]["run"]>): Goal {
    const base = goal();
    return { ...base, state: { ...base.state, run: { ...base.state.run, ...run } } };
}

const safe = (toolId: string) => toolId === "read_file" ? "safe" as const : "manual" as const;
const unknown = () => undefined;

test("没有在途 Action 时可以自动恢复", () => {
    assert.equal(canAutoResumeSupervisor(withRun({}), safe), true);
});

test("unknown 结果的 Action 要求人工确认", () => {
    const action = { status: "outcome_unknown", action: { toolId: "read_file" } } as never;
    assert.equal(canAutoResumeSupervisor(withRun({ pendingAction: action }), safe), false);
});

test("在途 manual Action 要求人工确认", () => {
    const action = { status: "approved", action: { toolId: "bash" } } as never;
    assert.equal(canAutoResumeSupervisor(withRun({ pendingAction: action }), safe), false);
});

test("在途 safe Action 可以自动恢复", () => {
    const action = { status: "approved", action: { toolId: "read_file" } } as never;
    assert.equal(canAutoResumeSupervisor(withRun({ pendingAction: action }), safe), true);
});

test("未注册 Tool 按保守处理", () => {
    const action = { status: "approved", action: { toolId: "missing" } } as never;
    assert.equal(canAutoResumeSupervisor(withRun({ pendingAction: action }), unknown), false);
});

test("Interrupt 与进行中的 Program 要求人工确认", () => {
    assert.equal(canAutoResumeSupervisor(withRun({ interruption: { status: "requested" } as never }), safe), false);
    assert.equal(canAutoResumeSupervisor(withRun({ pendingProgram: {} as never }), safe), false);
});
