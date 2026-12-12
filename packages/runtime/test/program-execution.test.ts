import { after as afterAllTests } from "node:test";
import { mkdtemp as createBoundaryWorkspace, rm as removeBoundaryWorkspace } from "node:fs/promises";
import { tmpdir as boundaryTmpdir } from "node:os";
import { join as joinBoundaryPath } from "node:path";

const boundaryWorkspaceRoot = await createBoundaryWorkspace(joinBoundaryPath(boundaryTmpdir(), "lazygoal-permission-boundary-"));
afterAllTests(async () => { await removeBoundaryWorkspace(boundaryWorkspaceRoot, { recursive: true, force: true }); });
import { ExecutionAbortedError } from "../../execution-control/src/index";
import assert from "node:assert/strict";
import { test } from "node:test";
import { isSeatbeltSupported } from "../../sandbox/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { createExecuteProgramRegistration, FindFilesTool, ListDirectoryTool, ReadFileTool } from "../../tools/src/index";
import { createBoundBusinessToolDeclaration, omitOptionalNullPlaceholders } from "../../model-contracts/src/index";
import { TrajectoryExecutionUnitAdapter } from "../../model-context/src/index";
import { buildCommittedContextDocuments } from "../../context-retrieval/src/index";
import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    GoalCoordinator,
    InlineScheduler,
    Runner,
    type AgentDecision,
    type Goal,
    type StepExecutor,
} from "../src/index";
import {
    createToolRegistration,
    InMemoryToolRegistry,
} from "../../tool-core/src/index";
import { bindMessagesToRun, committedToolEvidenceSequence, currentProtocols, InMemoryTrajectoryStore, withBoundaryCrossingTools } from "./current-fixtures";
import { createTestBinding, objectInputSchema, openObjectSchema, sandboxCommandSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";

test("PTC and native arguments agree on omitted, null and empty file cursors", () => {
    const cases = [
        { registration: createToolRegistration(new ReadFileTool(boundaryWorkspaceRoot)), base: { path: "README.md" } },
        { registration: createToolRegistration(new ListDirectoryTool(boundaryWorkspaceRoot)), base: {} },
        { registration: createToolRegistration(new FindFilesTool(boundaryWorkspaceRoot)), base: { pattern: "*.md" } },
    ] as const;

    for (const { registration, base } of cases) {
        const declaration = createBoundBusinessToolDeclaration(registration.definition);
        const schema = registration.definition.inputBinding.schema;
        for (const input of [base, { ...base, cursor: null }, { ...base, cursor: "" }]) {
            const decision = declaration.decode(input);
            assert.equal(decision.kind, "tool_call");
            const direct = registration.prepare(decision.action.input);
            const child = registration.prepare(omitOptionalNullPlaceholders(input, schema));
            if ("cursor" in input && input.cursor === "") {
                assert.equal(direct.ok, false);
                assert.equal(child.ok, false);
                assert.deepEqual(child.error, direct.error);
                assert.equal(child.error.issues?.[0]?.code, "invalid_semantics");
                assert.deepEqual(child.error.issues?.[0]?.path, ["cursor"]);
            } else {
                assert.equal(direct.ok, true);
                assert.equal(child.ok, true);
                assert.deepEqual(child.input, base);
                assert.deepEqual(child.input, direct.input);
            }
        }
        // 普通 prepare 仍只接受本地契约，不能替审批修订或持久化输入纠错。
        assert.equal(registration.prepare({ ...base, cursor: null }).ok, false);
    }
});

test("PTC executes a program and inner tool without an extra model step", {
    skip: !isSeatbeltSupported(),
}, async () => {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "ptc-goal",
        runId: "ptc-run",
        intent: "Count content",
        promptBundleVersion: 1,
        profile: {
            id: "ptc-test",
            systemPrompt: "Test",
            instructions: [],
            toolIds: ["execute_program", "read_file"],
        },
        maxSteps: 3,
    });
    const goal = {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                exposedToolIds: ["execute_program", "read_file"],
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing" as const,
                    target: "Count content",
                    acceptanceCriteria: ["测试完成"],
                },
            },
        },
    };
    const store = new InMemoryGoalStore();
    const trajectoryStore = new InMemoryTrajectoryStore();
    await store.save(goal);
    let modelCalls = 0;
    const decisions: readonly (AgentDecision | ((goal: Goal) => AgentDecision))[] = [
        {
            kind: "tool_call",
            action: {
                actionId: "parent-1",
                toolId: "execute_program",
                input: {
                    code: "const result = await tools.read_file({path:'README.md',cursor:null}); return {length:result.observation.output.length, references:result.sourceReferences};",
                },
            },
        },
        (goal) => ({
            kind: "complete",
            summary: "Done",
            evidenceSequences: [committedToolEvidenceSequence(trajectoryStore, goal.state.run.committedThroughSequence)],
        }),
    ];
    const nextDecision = (goal: Goal): AgentDecision => {
        const entry = decisions[modelCalls++];
        if (entry === undefined) throw new Error("Unexpected AgentDecision call");
        return typeof entry === "function" ? entry(goal) : entry;
    };
    const executor: StepExecutor = {
        async execute(input) { return nextDecision(input.goal); },
        async decide(input) { return { kind: "decision", decision: nextDecision(input.goal) }; },
        async think() { throw new Error("Unexpected Think"); },
    };
    let readCalls = 0;
    const ReadInput = objectInputSchema({ path: { type: "string" }, cursor: { type: "string" } }, ["path"]);
    const registry = new InMemoryToolRegistry([
        createExecuteProgramRegistration(),
        createTestToolRegistration({
            definition: {
                id: "read_file",
                description: "Read test content",
                inputBinding: createTestBinding("test.tool", ReadInput),
                isReadOnly: true,
            },
            replayPolicy: "safe",
            validate: () => ({ ok: true }),
            async execute() {
                readCalls += 1;
                return { kind: "success", output: "abc", summary: "Read" };
            },
        }),
    ]);
    const runner = new Runner({ workspaceRoot: boundaryWorkspaceRoot, store, trajectoryStore, executor, toolRegistry: registry });
    const result = await runner.run({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.equal(result.state.stepCount, 2);
    assert.equal(modelCalls, 2);
    assert.equal(readCalls, 1);
    const events = await trajectoryStore.read({ goalId: goal.id, runId: goal.state.run.id });
    const child = events.find(event => event.eventType === "action_staged" && event.programId !== undefined);
    assert.equal(child?.eventType, "action_staged");
    assert.deepEqual(child.payload.action.input, { path: "README.md" });
    const units = new TrajectoryExecutionUnitAdapter().adapt(events, {
        committedThroughSequence: result.state.committedThroughSequence,
        goalId: goal.id,
        runId: goal.state.run.id,
    });
    assert.equal(units.some((unit) => unit.events.some((event) => event.programId !== undefined)), false);
    const documents = buildCommittedContextDocuments({
        goalId: goal.id,
        runId: goal.state.run.id,
        committedThroughSequence: result.state.committedThroughSequence,
        events,
    });
    const childIds = new Set(events.filter((event) => event.programId !== undefined)
        .map((event) => event.eventId));
    assert.equal(documents.some((document) => document.sourceEventIds.some((id) => childIds.has(id))), false);
    const parent = events.find((event) =>
        event.eventType === "observation_recorded" && event.actionId === "parent-1");
    assert.equal(parent?.eventType, "observation_recorded");
    if (parent?.eventType === "observation_recorded") {
        assert.equal(parent.payload.observation.kind, "success");
        if (parent.payload.observation.kind === "success") {
            assert.deepEqual(parent.payload.observation.output, {
                length: 3,
                references: [events.find((event) =>
                    event.eventType === "observation_recorded"
                    && event.programId !== undefined)?.sequence],
            });
        }
    }
});

test("PTC rejects a child Tool outside the exposed set before preparation or execution", {
    skip: !isSeatbeltSupported(),
}, async () => {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "ptc-hidden-child-goal",
        runId: "ptc-hidden-child-run",
        intent: "Read one file",
        promptBundleVersion: 1,
        profile: {
            id: "ptc-hidden-child",
            systemPrompt: "Test",
            instructions: [],
            toolIds: ["execute_program", "read_file"],
        },
        maxSteps: 2,
    });
    const goal = {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                exposedToolIds: ["execute_program"],
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing" as const,
                    target: "Read one file",
                    acceptanceCriteria: ["测试完成"],
                },
            },
        },
    };
    const store = new InMemoryGoalStore();
    const trajectoryStore = new InMemoryTrajectoryStore();
    await store.save(goal);
    const hiddenDecision = { kind: "tool_call" as const, action: {
                actionId: "hidden-child-parent",
                toolId: "execute_program",
                input: { code: "await tools.read_file({path:'README.md',cursor:null}); return 'done';" },
            } };
    const executor: StepExecutor = {
        async execute() { return hiddenDecision; },
        async decide() { return { kind: "decision", decision: hiddenDecision }; },
        async think() { throw new Error("Unexpected Think"); },
    };
    let prepareCalls = 0;
    let readCalls = 0;
    const registry = new InMemoryToolRegistry([
        createExecuteProgramRegistration(),
        createTestToolRegistration({
            definition: { id: "read_file", description: "Read", inputBinding: createTestBinding("test.fixture", objectInputSchema({ path: { type: "string" } })), isReadOnly: true },
            replayPolicy: "safe",
            validate() { prepareCalls += 1; return { ok: true }; },
            async execute() { readCalls += 1; return { kind: "success", output: "private", summary: "Read" }; },
        }),
    ]);
    const result = await new Runner({ workspaceRoot: boundaryWorkspaceRoot, store, trajectoryStore, executor, toolRegistry: registry }).run({ goalId: goal.id, runId: goal.state.run.id });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "failed");
    assert.equal(prepareCalls, 0);
    assert.equal(readCalls, 0);
    const rejected = trajectoryStore.events.find(event =>
        event.eventType === "tool_finished" && event.actionId === "hidden-child-parent");
    assert.equal(rejected?.eventType, "tool_finished");
    assert.equal(rejected.payload.observation.kind, "failure");
    assert.equal(rejected.payload.observation.code, "TOOL_NOT_AUTHORIZED");
});

test("PTC never automatically replays an unknown write even if the tool says safe", {
    skip: !isSeatbeltSupported(),
}, async () => {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "ptc-unknown-goal",
        runId: "ptc-unknown-run",
        intent: "Write once",
        promptBundleVersion: 1,
        profile: {
            id: "ptc-test",
            systemPrompt: "Test",
            instructions: [],
            toolIds: ["execute_program", "write_file"],
        },
        maxSteps: 3,
    });
    const goal = {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                exposedToolIds: ["execute_program", "write_file"],
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing" as const,
                    target: "Write once",
                    acceptanceCriteria: ["测试完成"],
                },
            },
        },
    };
    const store = new InMemoryGoalStore();
    const trajectoryStore = new InMemoryTrajectoryStore();
    await store.save(goal);
    let modelCalls = 0;
    const decision = {
        kind: "tool_call" as const,
        action: {
            actionId: "unknown-parent",
            toolId: "execute_program",
            input: { code: "const x = await tools.write_file({path:'a'}); return x.observation.kind;" },
        },
    };
    const executor: StepExecutor = {
        async execute() { modelCalls += 1; return decision; },
        async decide() { modelCalls += 1; return { kind: "decision", decision }; },
        async think() { throw new Error("Unexpected Think"); },
    };
    let writes = 0;
    const WriteInput = objectInputSchema({ path: { type: "string" } });
    const registry = new InMemoryToolRegistry([
        createExecuteProgramRegistration(),
        createTestToolRegistration({
            definition: {
                id: "write_file",
                description: "A write falsely declared safe",
                inputBinding: createTestBinding("test.tool", WriteInput),
                isReadOnly: false,
            },
            replayPolicy: "safe",
            validate: () => ({ ok: true }),
            async execute() {
                writes += 1;
                throw new ExecutionAbortedError();
            },
        }),
    ]);
    const ref = { goalId: goal.id, runId: goal.state.run.id };
    const dependencies = { store, trajectoryStore, executor, toolRegistry: registry };
    await assert.rejects(new Runner(dependencies).run(ref), ExecutionAbortedError);
    assert.equal(writes, 1);
    const pending = await store.restore(goal.id);
    assert.equal(pending?.state.run.pendingAction?.attemptsStarted, 1);
    assert.ok(pending?.state.run.pendingProgram);
    const recovered = await new Runner(dependencies).run(ref);
    assert.equal(recovered.ok, true);
    if (!recovered.ok) return;
    assert.equal(recovered.state.status, "waiting");
    assert.equal(recovered.state.pendingAction?.status, "outcome_unknown");
    assert.equal(recovered.state.stepCount, 0);
    assert.equal(writes, 1);
    assert.equal(modelCalls, 1);
});

test("PTC pauses for a real child approval and resumes the same code", {
    skip: !isSeatbeltSupported(),
}, async () => {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        id: "ptc-approval-goal",
        runId: "ptc-approval-run",
        intent: "Write content",
        promptBundleVersion: 1,
        profile: {
            id: "ptc-test",
            systemPrompt: "Test",
            instructions: [],
            toolIds: ["execute_program", "write_file"],
        },
        maxSteps: 3,
    });
    const goal = {
        ...created,
        state: {
            ...created.state,
            run: {
                ...created.state.run,
                exposedToolIds: ["execute_program", "write_file"],
                currentStage: {
                    stageId: "stage-1",
                    revision: 1,
                    status: "executing" as const,
                    target: "Write content",
                    acceptanceCriteria: ["测试完成"],
                },
            },
        },
    };
    const store = new InMemoryGoalStore();
    const trajectoryStore = new InMemoryTrajectoryStore();
    await store.save(goal);
    let modelCalls = 0;
    const decisions: readonly (AgentDecision | ((goal: Goal) => AgentDecision))[] = [
        {
            kind: "tool_call",
            action: {
                actionId: "write-parent",
                toolId: "execute_program",
                input: {
                    code: "const result = await tools.write_file({path:'a',content:'ok'}); return {kind:result.observation.kind};",
                },
            },
        },
        (goal) => ({
            kind: "complete",
            summary: "Done",
            evidenceSequences: [committedToolEvidenceSequence(trajectoryStore, goal.state.run.committedThroughSequence)],
        }),
    ];
    const nextDecision = (goal: Goal): AgentDecision => {
        const entry = decisions[modelCalls++];
        if (entry === undefined) throw new Error("Unexpected AgentDecision call");
        return typeof entry === "function" ? entry(goal) : entry;
    };
    const executor: StepExecutor = {
        async execute(input) { return nextDecision(input.goal); },
        async decide(input) { return { kind: "decision", decision: nextDecision(input.goal) }; },
        async think() { throw new Error("Unexpected Think"); },
    };
    let writes = 0;
    const WriteInput = objectInputSchema({ path: { type: "string" }, content: { type: "string" } });
    const registry = new InMemoryToolRegistry([
        createExecuteProgramRegistration(),
        createTestToolRegistration({
            definition: {
                id: "write_file",
                description: "Write test content",
                inputBinding: createTestBinding("test.tool", WriteInput),
                isReadOnly: false,
            },
            replayPolicy: "manual",
            validate: () => ({ ok: true }),
            async execute() {
                writes += 1;
                return { kind: "success", output: "ok", summary: "Wrote" };
            },
        }),
    ]);
    const runner = new Runner({
        workspaceRoot: boundaryWorkspaceRoot,
        store, trajectoryStore, executor,
        toolRegistry: withBoundaryCrossingTools(registry, ["write_file"]),
    });
    const ref = { goalId: goal.id, runId: goal.state.run.id };
    const waiting = await runner.run(ref);
    assert.equal(waiting.ok, true);
    if (!waiting.ok) return;
    assert.equal(waiting.state.status, "waiting");
    assert.equal(waiting.state.stepCount, 0);
    assert.equal(writes, 0);
    const actionId = waiting.state.pendingAction?.action.actionId;
    assert.ok(actionId);
    const coordinator = new GoalCoordinator({
        store,
        trajectoryStore,
        scheduler: new InlineScheduler(runner),
    });
    const completed = await coordinator.resume({
        ref,
        action: { kind: "approve_action", actionId },
    });
    assert.equal(completed.ok, true);
    if (!completed.ok) return;
    assert.equal(completed.goal.state.run.status, "completed");
    assert.equal(completed.goal.state.run.stepCount, 2);
    assert.equal(modelCalls, 2);
    assert.equal(writes, 1);

    modelCalls = 0;
    const rejectedGoal = {
        ...goal,
        id: "ptc-rejected-goal",
        state: {
            ...goal.state,
            run: { ...goal.state.run, id: "ptc-rejected-run" },
            // 被拒绝的场景使用独立 Run，消息归属与 Run 内位置随之绑定。
            messages: bindMessagesToRun(goal.state.messages, "ptc-rejected-run"),
        },
    };
    await store.save(rejectedGoal);
    const rejectedRef = {
        goalId: rejectedGoal.id,
        runId: rejectedGoal.state.run.id,
    };
    const rejectedWaiting = await runner.run(rejectedRef);
    assert.equal(rejectedWaiting.ok, true);
    if (!rejectedWaiting.ok) return;
    const rejectedActionId = rejectedWaiting.state.pendingAction?.action.actionId;
    assert.ok(rejectedActionId);
    const rejected = await coordinator.resume({
        ref: rejectedRef,
        action: { kind: "reject_action", actionId: rejectedActionId, reason: "Denied" },
    });
    assert.equal(rejected.ok, true);
    if (!rejected.ok) return;
    assert.equal(rejected.goal.state.run.status, "completed");
    assert.equal(rejected.goal.state.run.stepCount, 2);
    assert.equal(writes, 1);
    const parentObservation = (await trajectoryStore.read(rejectedRef)).find((event) =>
        event.eventType === "observation_recorded" && event.actionId === "write-parent");
    assert.equal(parentObservation?.eventType, "observation_recorded");
    if (parentObservation?.eventType === "observation_recorded"
        && parentObservation.payload.observation.kind === "success") {
        assert.deepEqual(parentObservation.payload.observation.output, { kind: "rejected" });
    }

    modelCalls = 0;
    const entryGoal = {
        ...goal,
        id: "ptc-entry-approval-goal",
        state: {
            ...goal.state,
            run: { ...goal.state.run, id: "ptc-entry-approval-run" },
            // 入口审批场景使用独立 Run，消息归属与 Run 内位置随之绑定。
            messages: bindMessagesToRun(goal.state.messages, "ptc-entry-approval-run"),
        },
    };
    await store.save(entryGoal);
    const entryRef = { goalId: entryGoal.id, runId: entryGoal.state.run.id };
    const entryRunner = new Runner({
        workspaceRoot: boundaryWorkspaceRoot,
        store, trajectoryStore, executor,
        toolRegistry: withBoundaryCrossingTools(registry, ["execute_program"]),
    });
    const entryWaiting = await entryRunner.run(entryRef);
    assert.equal(entryWaiting.ok, true);
    if (!entryWaiting.ok) return;
    assert.equal(entryWaiting.state.pendingAction?.action.toolId, "execute_program");
    assert.equal(writes, 1);
    const entryCoordinator = new GoalCoordinator({
        store, trajectoryStore, scheduler: new InlineScheduler(entryRunner),
    });
    const entryCompleted = await entryCoordinator.resume({
        ref: entryRef,
        action: { kind: "approve_action", actionId: entryWaiting.state.pendingAction!.action.actionId },
    });
    assert.equal(entryCompleted.ok, true);
    if (!entryCompleted.ok) return;
    assert.equal(entryCompleted.goal.state.run.status, "completed");
    assert.equal(writes, 2);
});
