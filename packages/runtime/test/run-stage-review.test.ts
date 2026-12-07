import assert from "node:assert/strict";
import { test } from "node:test";
import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    createStepExecutor,
    Runner,
    type AgentDecision,
    type Goal,
} from "../src/index";
import { createToolRegistration, InMemoryToolRegistry } from "../../tool-core/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";

function goal(id: string): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id,
        runId: "run-1",
        intent: "Multi-stage investigation",
        promptBundleVersion: 1,
        maxSteps: 10,
        profile: {
            id: "review-test",
            systemPrompt: "Inspect the system.",
            instructions: [],
            toolIds: ["read_file"],
        },
    });
    return {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                exposedToolIds: ["read_file"],
            },
        },
    };
}

test("stage completion is recorded without a review and a repeated candidate is corrected", async () => {
    const initial = goal("three-rejections-steps");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);

    let decideCount = 0;
    let reviewCount = 0;
    const feedbackCodes: string[] = [];

    const executor = createStepExecutor(
        async (input) => {
            decideCount++;
            if (input.runtimeFeedback !== undefined) {
                feedbackCodes.push(input.runtimeFeedback.code);
            }

            // Step 1: 声明阶段 1
            if (decideCount === 1) {
                return {
                    kind: "run_stage_update",
                    target: "Analyze module architecture",
                    acceptanceCriteria: ["Identify boundaries"],
                };
            }

            // Step 2: 阶段完成候选直接记录接受，Memory Patch 同一次提交生效
            if (decideCount === 2) {
                return {
                    kind: "run_stage_complete",
                    stageId: "stage-1",
                    summary: "Attempt 1 summary",
                    memoryPatch: {
                        protocolVersion: 1,
                        operations: [{
                            type: "create_hypothesis",
                            hypothesis: {
                                statement: "claim_1",
                            },
                        }],
                    },
                };
            }

            // Step 3: 同一阶段再次提交完成候选，因为没有执行中阶段而被拒绝纠错
            if (decideCount === 3) {
                return {
                    kind: "run_stage_complete",
                    stageId: "stage-1",
                    summary: "Attempt 2 summary",
                    memoryPatch: {
                        protocolVersion: 1,
                        operations: [{
                            type: "create_hypothesis",
                            hypothesis: {
                                statement: "claim_2",
                            },
                        }],
                    },
                };
            }

            // Step 4: 前序阶段已接受，声明下一阶段
            if (decideCount === 4) {
                return {
                    kind: "run_stage_update",
                    target: "Finalize analysis",
                    acceptanceCriteria: ["Deliver recommendations"],
                };
            }

            // Step 5: 普通终态决策收尾
            return {
                kind: "complete",
                summary: "Full analysis verified with evidence and recommendations.",
                evidenceSequences: [],
            };
        },
        async () => {
            reviewCount++;
            return { kind: "reject", feedback: "review must not run for stage settlement" };
        },
    );

    const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.state.status, "completed");
    // 阶段结算不再发起模型审查：唯一被拒的是重复的完成候选，且它不消耗 Step。
    assert.equal(decideCount, 5);
    assert.equal(reviewCount, 0);
    assert.equal(result.state.stepCount, 4);
    assert.deepEqual(feedbackCodes, ["INVALID_STAGE_COMPLETION"]);

    // 首次候选的阶段接受事实与其 Memory Patch 在同一次提交生效
    const acceptedStages = trajectory.events.filter(e => e.eventType === "run_stage_accepted");
    assert.deepEqual(acceptedStages.map(e => e.eventType === "run_stage_accepted" ? e.payload.stageId : ""), ["stage-1", "stage-2"]);
    const acceptedPatches = trajectory.events.filter(e => e.eventType === "memory_patch_accepted");
    assert.equal(acceptedPatches.some(e => JSON.stringify(e.payload).includes("claim_1")), true);
    assert.equal(acceptedPatches.some(e => JSON.stringify(e.payload).includes("claim_2")), false);

    // 拒绝只发生在决策语义边界，不产生阶段审查拒绝事实
    assert.equal(trajectory.events.filter(e => e.eventType === "run_stage_rejected").length, 0);
    assert.equal(trajectory.events.filter(e => e.eventType === "run_completed").length, 1);
});

test("intermediate stage acceptance settles stage results without completing the run", async () => {
    const initial = goal("intermediate-stage-accept");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);

    let decideCount = 0;
    let reviewCount = 0;

    const executor = createStepExecutor(
        async (input) => {
            decideCount++;
            if (decideCount === 1) {
                return {
                    kind: "run_stage_update",
                    target: "Phase 1: Explore",
                    acceptanceCriteria: ["Explore completed"],
                };
            }
            if (decideCount === 2) {
                return {
                    kind: "run_stage_complete",
                    stageId: "stage-1",
                    summary: "Phase 1 explored successfully.",
                    memoryPatch: {
                        protocolVersion: 1,
                        operations: [{
                            type: "create_hypothesis",
                            hypothesis: {
                                statement: "explored",
                            },
                        }],
                    },
                };
            }
            if (decideCount === 3) {
                // 此时阶段 1 已被接受，验证状态并声明阶段 2
                assert.equal(input.goal.state.run.currentStage?.status, "accepted");
                return {
                    kind: "run_stage_update",
                    target: "Phase 2: Finalize",
                    acceptanceCriteria: ["Finalize completed"],
                };
            }
            return {
                kind: "complete",
                summary: "All phases done.",
                evidenceSequences: [],
            };
        },
        async (input) => {
            reviewCount++;
            return { kind: "accept" };
        },
    );

    const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.state.status, "completed");
    // 中间阶段的接受直接记录事实，不额外调用模型审查。
    assert.equal(reviewCount, 0);

    // 阶段 1 接受事实与 patch 均被持久化
    const stageAcceptedEvents = trajectory.events.filter(e => e.eventType === "run_stage_accepted");
    assert.ok(stageAcceptedEvents.length >= 1);
    assert.equal(stageAcceptedEvents[0]!.payload.stageId, "stage-1");

    const patchEvents = trajectory.events.filter(e => e.eventType === "memory_patch_accepted");
    assert.ok(patchEvents.some(e => JSON.stringify(e.payload).includes("explored")));
});

test("final complete acceptance atomically settles active stage and run completion", async () => {
    const initial = goal("final-stage-atomic-complete");
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);

    let decideCount = 0;

    const executor = createStepExecutor(
        async () => {
            decideCount++;
            if (decideCount === 1) {
                return {
                    kind: "run_stage_update",
                    target: "Single phase task",
                    acceptanceCriteria: ["Deliver answer"],
                };
            }
            return {
                kind: "complete",
                summary: "Final deliverable.",
                evidenceSequences: [],
            };
        },
        async () => ({ kind: "accept" }),
    );

    const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.state.status, "completed");
    // 轨迹中应同时包含阶段接受与 run 完成
    assert.ok(trajectory.events.some(e => e.eventType === "run_stage_accepted"));
    assert.ok(trajectory.events.some(e => e.eventType === "run_completed"));

    const restored = await store.restore(initial.id);
    assert.ok(restored !== undefined);
    assert.equal(restored.state.messages.at(-1)?.content, "Final deliverable.");
    assert.equal(restored.state.run.currentStage?.status, "accepted");
});


test("accepted last stage is finalized by the final complete without another review", async () => {
    const created = goal("accepted-stage-final-complete");
    const initial = { ...created, definition: { ...created.definition, executionPolicy: { ...created.definition.executionPolicy, maxSteps: 3 } } };
    const store = new InMemoryGoalStore();
    const trajectory = new InMemoryTrajectoryStore();
    await store.save(initial);
    let decisions = 0;
    let reviews = 0;
    const executor = createStepExecutor(async (input) => {
        decisions++;
        if (decisions === 1) return { kind: "run_stage_update", target: "Analyze", acceptanceCriteria: ["Deliver analysis"] };
        if (decisions === 2) return { kind: "run_stage_complete", stageId: "stage-1", summary: "Local analysis" };
        // 已接受的末阶段仍可被最终 complete 一并收尾，不再经过审核。
        assert.equal(input.goal.state.run.currentStage?.status, "accepted");
        return { kind: "complete", summary: "Analysis and recommendation", evidenceSequences: [] };
    }, async () => {
        reviews++;
        return { kind: "accept" };
    });
    const result = await new Runner({ store, trajectoryStore: trajectory, executor }).run({ goalId: initial.id, runId: "run-1" });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed", JSON.stringify(result.state));
    // 已接受的阶段与终态一并收尾，全程没有额外的完成审查调用。
    assert.equal(reviews, 0);
    assert.equal(result.state.currentStage?.stageId, "stage-1");
    assert.equal(result.state.currentStage?.status, "accepted");
    assert.equal(trajectory.events.filter(event => event.eventType === "run_stage_rejected").length, 0);
    assert.equal(trajectory.events.filter(event => event.eventType === "run_stage_accepted").length, 1);
    assert.equal(trajectory.events.filter(event => event.eventType === "run_completed").length, 1);
});
