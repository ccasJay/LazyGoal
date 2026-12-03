import assert from "node:assert/strict";
import test from "node:test";

import {
    createGoal,
    computeSessionInputDigest,
    DEFAULT_GOAL_MODEL_SELECTION,
    DefaultGoalModelSelectionCoordinator,
    GoalCoordinator,
    isSafeWaitingPointForModelSwitching,
    transition,
    type AgentProfile,
    type Goal,
    type GoalModelSelection,
    type GoalStore,
} from "../src/index.js";
import { currentProtocols } from "./current-fixtures.js";

const profile: AgentProfile = {
    id: "profile-test",
    systemPrompt: "You are a test agent.",
    instructions: ["测试指令"],
    toolIds: ["read_file"],
};

function createBaseTestGoal(runId = "run-1"): Goal {
    return createGoal({
        ...currentProtocols,
        id: "goal-test-1",
        intent: "测试模型选择协调器",
        promptBundleVersion: 1,
        profile,
        runId,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    });
}

/** 创建时还没有工作模型的 Goal。 */
function createUnselectedGoal(runId = "run-created-without-model"): Goal {
    return createGoal({
        ...currentProtocols,
        id: "goal-created-without-model",
        intent: "先创建再选模",
        promptBundleVersion: 1,
        profile,
        runId,
    });
}

class FakeGoalStore implements GoalStore {
    public goal: Goal | undefined;
    public saveError: Error | undefined;
    public savedGoals: Goal[] = [];

    constructor(initialGoal?: Goal) {
        this.goal = initialGoal;
    }

    async restore(goalId: string): Promise<Goal | undefined> {
        if (this.goal?.id === goalId) {
            return structuredClone(this.goal);
        }
        return undefined;
    }

    async save(goal: Goal): Promise<void> {
        if (this.saveError) {
            throw this.saveError;
        }
        this.savedGoals.push(structuredClone(goal));
        this.goal = structuredClone(goal);
    }
}

function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => { resolve = done; });
    return { promise, resolve };
}

class GateSaveGoalStore extends FakeGoalStore {
    readonly entered = deferred();
    readonly release = deferred();
    private blockNextSave = true;

    override async save(goal: Goal): Promise<void> {
        if (this.blockNextSave) {
            this.blockNextSave = false;
            this.entered.resolve();
            await this.release.promise;
        }
        await super.save(goal);
    }
}

const targetSelection: GoalModelSelection = {
    provider: "opencode-go",
    name: "go",
    modelId: "minimax-m3.1-flash-free",
    protocol: "chat-completions",
    contextWindowTokens: 1_000_000,
    maxOutputTokens: 524_288,
    inputEstimator: { kind: "character-v1" },
};

test("仅携带 blocked 修订的选模请求要求无待答问卷", async () => {
    // 1. ask_user 等待点
    const questionGoal: Goal = {
        ...createBaseTestGoal(),
        state: {
            ...createBaseTestGoal().state,
            workflow: {
                phase: "executing",
            },
            run: {
                ...createBaseTestGoal().state.run,
                status: "waiting",
                pendingInteraction: {
                    kind: "ask_user",
                    requestId: "ask-1",
                    questions: [],
                },
            },
        },
    };
    const store1 = new FakeGoalStore(questionGoal);
    const coordinator1 = new DefaultGoalModelSelectionCoordinator({ store: store1 });
    const res1 = await coordinator1.updateModelSelection({
        ref: { goalId: questionGoal.id, runId: questionGoal.state.run.id },
        expectedRevision: questionGoal.state.commitRevision ?? 0,
        selection: targetSelection,
    });
    assert.equal(res1.ok, false);
    if (!res1.ok) {
        assert.equal(res1.error.code, "GOAL_NOT_WAITING");
    }
    assert.equal(store1.savedGoals.length, 0);
    const questionSelection = await coordinator1.updateModelSelection({
        ref: { goalId: questionGoal.id, runId: questionGoal.state.run.id },
        selection: targetSelection,
    });
    assert.equal(questionSelection.ok, true);
    assert.deepEqual(store1.goal?.state.run.pendingInteraction, questionGoal.state.run.pendingInteraction);

    // 2. executing blocked 等待点 (executing / run waiting 且无 pendingAction)
    const blockedGoal: Goal = {
        ...createBaseTestGoal(),
        state: {
            ...createBaseTestGoal().state,
            workflow: {
                phase: "executing",
            },
            run: {
                ...createBaseTestGoal().state.run,
                status: "waiting"
            },
        },
    };
    assert.equal(isSafeWaitingPointForModelSwitching(blockedGoal), true);

    const store3 = new FakeGoalStore(blockedGoal);
    const coordinator3 = new DefaultGoalModelSelectionCoordinator({ store: store3 });
    const blockedRevision = blockedGoal.state.commitRevision ?? 0;
    const res3 = await coordinator3.updateModelSelection({
        ref: { goalId: blockedGoal.id, runId: blockedGoal.state.run.id },
        expectedRevision: blockedRevision,
        selection: targetSelection,
    });
    assert.equal(res3.ok, true);
    if (res3.ok) {
        assert.deepEqual(res3.goal.state.modelSelection, targetSelection);
        assert.equal(store3.savedGoals.length, 1);
    }

    const stale = await coordinator3.updateModelSelection({
        ref: { goalId: blockedGoal.id, runId: blockedGoal.state.run.id },
        expectedRevision: blockedRevision,
        selection: DEFAULT_GOAL_MODEL_SELECTION,
    });
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.error.code, "STALE_REVISION");
    assert.equal(store3.savedGoals.length, 1);
});

test("换模先提交时，旧修订的 blocked 恢复被拒绝", async () => {
    const created = createBaseTestGoal("run-model-switch-before-resume");
    const goal: Goal = {
        ...created,
        state: {
            ...created.state,
            workflow: { phase: "executing" },
            run: { ...created.state.run, status: "waiting" },
        },
    };
    const store = new GateSaveGoalStore(goal);
    const modelCoordinator = new DefaultGoalModelSelectionCoordinator({ store });
    const goalCoordinator = new GoalCoordinator({ store, scheduler: { async schedule() {
        return { ok: false as const, error: { code: "RUN_NOT_FOUND" as const, message: "test scheduler stop" } };
    } } });
    const ref = { goalId: goal.id, runId: goal.state.run.id };
    const revision = goal.state.commitRevision ?? 0;
    const resumeInput = { kind: "resume" as const, inputId: "resume-after-selection", runId: goal.state.run.id,
        commitRevision: revision, content: "继续" };

    const changingModel = modelCoordinator.updateModelSelection({ ref, expectedRevision: revision, selection: targetSelection });
    await store.entered.promise;
    const resuming = goalCoordinator.resumeForSession(
        { ref, action: { kind: "message", inputId: resumeInput.inputId, content: resumeInput.content! } },
        { inputId: resumeInput.inputId, kind: "resume", digest: computeSessionInputDigest(resumeInput), expectedRevision: revision },
    );
    store.release.resolve();

    assert.equal((await changingModel).ok, true);
    const resumed = await resuming;
    assert.equal(resumed.ok, false);
    if (!resumed.ok) assert.equal(resumed.error.code, "STALE_REVISION");
    const latest = await store.restore(goal.id);
    assert.deepEqual(latest?.state.modelSelection, targetSelection);
    assert.equal(latest?.state.run.status, "waiting");
    assert.equal(latest?.state.messages.length, goal.state.messages.length);
});

test("恢复先提交时，blocked 等待点换模被拒绝", async () => {
    const created = createBaseTestGoal("run-resume-before-model-switch");
    const goal: Goal = {
        ...created,
        state: {
            ...created.state,
            workflow: { phase: "executing" },
            run: { ...created.state.run, status: "waiting" },
        },
    };
    const store = new GateSaveGoalStore(goal);
    const modelCoordinator = new DefaultGoalModelSelectionCoordinator({ store });
    const goalCoordinator = new GoalCoordinator({ store, scheduler: { async schedule() {
        return { ok: false as const, error: { code: "RUN_NOT_FOUND" as const, message: "test scheduler stop" } };
    } } });
    const ref = { goalId: goal.id, runId: goal.state.run.id };
    const revision = goal.state.commitRevision ?? 0;
    const resumeInput = { kind: "resume" as const, inputId: "resume-before-selection", runId: goal.state.run.id,
        commitRevision: revision, content: "继续" };

    const resuming = goalCoordinator.resumeForSession(
        { ref, action: { kind: "message", inputId: resumeInput.inputId, content: resumeInput.content! } },
        { inputId: resumeInput.inputId, kind: "resume", digest: computeSessionInputDigest(resumeInput), expectedRevision: revision },
    );
    await store.entered.promise;
    const changingModel = modelCoordinator.updateModelSelection({ ref, expectedRevision: revision, selection: targetSelection });
    store.release.resolve();

    assert.equal((await resuming).ok, true);
    const changed = await changingModel;
    assert.equal(changed.ok, false);
    if (!changed.ok) assert.equal(changed.error.code, "GOAL_NOT_WAITING");
    const latest = await store.restore(goal.id);
    assert.deepEqual(latest?.state.modelSelection, DEFAULT_GOAL_MODEL_SELECTION);
    assert.equal(latest?.state.run.status, "running");
});

test("同一 ask_user 等待只接受一次并发决定", async () => {
    const created = createBaseTestGoal("run-two-resume-decisions");
    const started = transition(created.state.run, { kind: "start" });
    assert.equal(started.ok, true);
    if (!started.ok) return;
    const waiting = transition(started.state, {
        kind: "stage_interaction",
        interaction: {
            kind: "ask_user",
            requestId: "ask-two-resume-decisions",
            questions: [{
                id: "continue",
                header: "继续执行",
                question: "是否继续？",
                options: [{ id: "yes", label: "是" }, { id: "no", label: "否" }],
                multiSelect: false,
            }],
        },
    });
    assert.equal(waiting.ok, true);
    if (!waiting.ok) return;
    const goal: Goal = {
        ...created,
        state: { ...created.state, run: waiting.state },
    };
    const store = new FakeGoalStore(goal);
    let schedules = 0;
    const coordinator = new GoalCoordinator({
        store,
        scheduler: {
            async schedule() {
                schedules += 1;
                return {
                    ok: false as const,
                    error: { code: "RUN_NOT_FOUND" as const, message: "test scheduler stop" },
                };
            },
        },
    });
    const ref = { goalId: goal.id, runId: goal.state.run.id };

    const results = await Promise.all([
        coordinator.resume({
            ref,
            action: { kind: "skip_question", requestId: "ask-two-resume-decisions" },
        }),
        coordinator.resume({
            ref,
            action: { kind: "skip_question", requestId: "ask-two-resume-decisions" },
        }),
    ]);

    assert.equal(schedules, 1);
    assert.equal(store.savedGoals.length, 1);
    assert.equal(store.goal?.state.run.status, "running");
    assert.equal(store.goal?.state.messages.filter((message) => message.source.kind === "interaction_response").length, 1);
    assert.equal(results.filter((result) => result.ok === false && result.error.code === "GOAL_NOT_WAITING").length, 1);
});

test("没有工作模型的 created Goal 允许首次选模，选型写入后不再是切换边界", async () => {
    const goal = createUnselectedGoal();
    const store = new FakeGoalStore(goal);
    const coordinator = new DefaultGoalModelSelectionCoordinator({ store });
    assert.equal(isSafeWaitingPointForModelSwitching(goal), true);

    const result = await coordinator.updateModelSelection({
        ref: { goalId: goal.id, runId: goal.state.run.id },
        selection: targetSelection,
    });
    assert.equal(result.ok, true);
    const saved = await store.restore(goal.id);
    assert.deepEqual(saved?.state.modelSelection, targetSelection);
    assert.equal(saved === undefined ? true : isSafeWaitingPointForModelSwitching(saved), false);
});

test("GoalModelSelectionCoordinator: 运行中、Action 审批点与取消态严格拒绝换模", async () => {
    // 1. active executing 阶段
    const activeGoal: Goal = {
        ...createBaseTestGoal(),
        state: {
            ...createBaseTestGoal().state,
            workflow: {
                phase: "executing",
            },
        },
    };
    assert.equal(isSafeWaitingPointForModelSwitching(activeGoal), false);

    const store = new FakeGoalStore(activeGoal);
    const coordinator = new DefaultGoalModelSelectionCoordinator({ store });
    const resActive = await coordinator.updateModelSelection({
        ref: { goalId: activeGoal.id, runId: activeGoal.state.run.id },
        selection: targetSelection,
    });
    assert.equal(resActive.ok, false);
    if (!resActive.ok) {
        assert.equal(resActive.error.code, "GOAL_NOT_WAITING");
    }

    // 2. Action 审批等待点（非普通文本等待）
    const actionApprovalGoal: Goal = {
        ...createBaseTestGoal(),
        state: {
            ...createBaseTestGoal().state,
            workflow: {
                phase: "executing",
            },
            run: {
                ...createBaseTestGoal().state.run,
                status: "waiting",
                pendingAction: {
                    action: { actionId: "a1", toolId: "read_file", input: {} },
                    status: "awaiting_approval",
                },
            },
        },
    };
    assert.equal(isSafeWaitingPointForModelSwitching(actionApprovalGoal), false);
    store.goal = actionApprovalGoal;
    const resApproval = await coordinator.updateModelSelection({
        ref: { goalId: actionApprovalGoal.id, runId: actionApprovalGoal.state.run.id },
        selection: targetSelection,
    });
    assert.equal(resApproval.ok, false);
    if (!resApproval.ok) {
        assert.equal(resApproval.error.code, "GOAL_NOT_WAITING");
    }

    // 3. 终态允许预选下一 Run，未结算的中断拒绝。
    for (const status of ["completed", "failed", "cancelled"] as const) {
        const terminalGoal: Goal = {
            ...createBaseTestGoal(),
            state: {
                ...createBaseTestGoal().state,
                run: {
                    ...createBaseTestGoal().state.run,
                    status,
                },
            },
        };
        assert.equal(isSafeWaitingPointForModelSwitching(terminalGoal), true);
        store.goal = terminalGoal;
        const res = await coordinator.updateModelSelection({
            ref: { goalId: terminalGoal.id, runId: terminalGoal.state.run.id },
            selection: targetSelection,
        });
        assert.equal(res.ok, true);
        if (res.ok) assert.deepEqual(res.goal.state.modelSelection, targetSelection);
    }
    const goal = store.goal!;
    const stopping = { ...goal, state: { ...goal.state, run: { ...goal.state.run,
        interruption: { requestId: "interrupt-1", status: "requested" as const },
    } } };
    assert.equal(isSafeWaitingPointForModelSwitching(stopping), false);
});

test("GoalModelSelectionCoordinator: Goal 不存在与 Run 不匹配明确失败且无副作用", async () => {
    const store = new FakeGoalStore(undefined);
    const coordinator = new DefaultGoalModelSelectionCoordinator({ store });

    // 1. GOAL_NOT_FOUND
    const res1 = await coordinator.updateModelSelection({
        ref: { goalId: "missing-goal", runId: "run-1" },
        selection: targetSelection,
    });
    assert.equal(res1.ok, false);
    if (!res1.ok) {
        assert.equal(res1.error.code, "GOAL_NOT_FOUND");
        assert.equal(res1.goal, undefined);
    }

    // 2. RUN_MISMATCH
    const questionGoal: Goal = {
        ...createBaseTestGoal("active-run-99"),
        state: {
            ...createBaseTestGoal("active-run-99").state,
            workflow: {
                phase: "executing",
            },
            run: {
                ...createBaseTestGoal("active-run-99").state.run,
                status: "waiting",
                pendingInteraction: {
                    kind: "ask_user",
                    requestId: "ask-1",
                    questions: [],
                },
            },
        },
    };
    store.goal = questionGoal;
    const res2 = await coordinator.updateModelSelection({
        ref: { goalId: questionGoal.id, runId: "wrong-run-id" },
        selection: targetSelection,
    });
    assert.equal(res2.ok, false);
    if (!res2.ok) {
        assert.equal(res2.error.code, "RUN_MISMATCH");
        assert.deepEqual(res2.goal, questionGoal);
    }
    assert.equal(store.savedGoals.length, 0);
});

test("GoalModelSelectionCoordinator: Store 保存失败返回旧 Goal，状态与字段保持不变", async () => {
    const blockedGoal: Goal = {
        ...createBaseTestGoal(),
        state: {
            ...createBaseTestGoal().state,
            workflow: {
                phase: "executing",
            },
            run: {
                ...createBaseTestGoal().state.run,
                status: "waiting",
            },
        },
    };

    const store = new FakeGoalStore(blockedGoal);
    store.saveError = new Error("Disk write failed: ENOSPC");

    const coordinator = new DefaultGoalModelSelectionCoordinator({ store });
    const res = await coordinator.updateModelSelection({
        ref: { goalId: blockedGoal.id, runId: blockedGoal.state.run.id },
        selection: targetSelection,
    });

    assert.equal(res.ok, false);
    if (!res.ok) {
        assert.equal(res.error.code, "SAVE_FAILED");
        assert.match(res.error.message, /ENOSPC/);
        // 返回旧 Goal
        assert.ok(res.goal);
        assert.deepEqual(res.goal.state.modelSelection, DEFAULT_GOAL_MODEL_SELECTION);
        assert.deepEqual(res.goal.state.messages, blockedGoal.state.messages);
        assert.deepEqual(res.goal.state.run, blockedGoal.state.run);
    }
});
