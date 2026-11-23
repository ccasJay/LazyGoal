import assert from "node:assert/strict";
import { test } from "node:test";
import type { ModelInferenceView } from "../../model-view/src/index";
import { createDefaultDynamicSectionRegistry } from "../src/index";

const view: ModelInferenceView = {
    prompt: {
        promptBundleVersion: 1,
        phase: "executing",
        stage: "decide",
        profile: { id: "profile-1", systemPrompt: "system", instructions: [] },
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    },
    dynamicContext: { authorizedTools: [] },
    conversation: [],
    workingContext: { phase: "executing", intent: "完成目标", execution: { stepCount: 0 } },
    workingMemory: {
        protocolVersion: 1,
        derivedThroughSequence: 0,
        facts: [],
        hypotheses: [],
        blockers: [],
    },
    contextEpoch: {
        protocolVersion: 1,
        epochNumber: 0,
        conversationStartIndex: 0,
        openedAtSequence: 0,
        control: { status: "active" },
    },
};

test("默认注册表稳定输出首版 section 的身份、来源、角色和顺序", () => {
    const registry = createDefaultDynamicSectionRegistry();
    const first = registry.project(view);
    const second = registry.project(view);

    assert.deepEqual(first, second);
    assert.deepEqual(first.map(({ sectionId, source, role, order }) => ({ sectionId, source, role, order })), [
        { sectionId: "run_mode", source: "Goal.intent + RunState.currentStage", role: "user", order: 10 },
        { sectionId: "goal_plan", source: "GoalState.goalPlan", role: "user", order: 30 },
        { sectionId: "authorized_tools", source: "Runtime.authorizedTools", role: "user", order: 40 },
        { sectionId: "working_memory", source: "WorkingMemory", role: "user", order: 50 },
    ]);
    const runMode = first.find((section) => section.sectionId === "run_mode");
    assert.ok(runMode);
});

test("默认注册表身份与当前 Manifest 模板引用保持一致", () => {
    const registry = createDefaultDynamicSectionRegistry();

    assert.deepEqual(registry.templateIds(), [
        "run-mode@1",
        "goal-plan@1",
        "authorized-tools@1",
        "working-memory@1",
        "goal-context-navigation@1",
    ]);
});

test("run_mode projects the writing purpose only for Spec Runs", () => {
    const registry = createDefaultDynamicSectionRegistry();
    const ordinary = registry.project(view).find((section) => section.sectionId === "run_mode");
    assert.ok(ordinary);
    assert.equal("runPurpose" in (ordinary.projection as Record<string, unknown>), false);

    const specView: ModelInferenceView = {
        ...view,
        workingContext: {
            ...view.workingContext,
            execution: { ...view.workingContext.execution, runPurpose: "spec" },
        },
    };
    const spec = registry.project(specView).find((section) => section.sectionId === "run_mode");
    assert.ok(spec);
    assert.deepEqual(spec.projection, {
        intent: "完成目标",
        checkpointRequired: false,
        allowedSystemTools: [
            "system_submit_spec",
            "system_fail_goal",
            "system_context_lookup",
            "ask_user",
            "system_find_tools",
        ],
        stageStatus: "none",
        runPurpose: "spec",
    });
});
