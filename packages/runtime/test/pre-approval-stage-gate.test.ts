import { after as afterAllTests } from "node:test";
import { mkdtemp as createBoundaryWorkspace, rm as removeBoundaryWorkspace } from "node:fs/promises";
import { tmpdir as boundaryTmpdir } from "node:os";
import { join as joinBoundaryPath } from "node:path";

const boundaryWorkspaceRoot = await createBoundaryWorkspace(joinBoundaryPath(boundaryTmpdir(), "lazygoal-permission-boundary-"));
afterAllTests(async () => { await removeBoundaryWorkspace(boundaryWorkspaceRoot, { recursive: true, force: true }); });
import assert from "node:assert/strict";
import { test } from "node:test";
import { InMemoryGoalStore } from "../../storage/src/index";
import { createToolRegistration, InMemoryToolRegistry } from "../../tool-core/src/index";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, createInitialRunStage, Runner, type StepExecutor } from "../src/index";
import { currentProtocols, trajectoryStoreFor } from "./current-fixtures";
import { createTestBinding, objectInputSchema, openObjectSchema, sandboxCommandSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";

test("Normal Run keeps its existing write Tool access behind the current RunStage", async () => {
    const store = new InMemoryGoalStore();
    const trajectory = trajectoryStoreFor(store);
    const initial = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols, id: "normal-write-stage", runId: "run-1", intent: "Change the workspace", promptBundleVersion: 1,
        profile: { id: "test", systemPrompt: "Make the change", instructions: [], toolIds: ["write"] } });
    await store.save({
        ...initial,
        state: {
            ...initial.state,
            run: {
                ...initial.state.run,
                exposedToolIds: ["write"],
                currentStage: createInitialRunStage({ target: "Apply the requested change", acceptanceCriteria: ["Write succeeds"] }, 1),
            },
        },
    });
    let writes = 0;
    const registry = new InMemoryToolRegistry([createTestToolRegistration({
        definition: { id: "write", description: "Change the workspace", isReadOnly: false, inputBinding: createTestBinding("test.fixture", objectInputSchema())}, replayPolicy: "safe", validate: () => ({ ok: true }),
        async execute() { writes += 1; return { kind: "success", output: "Changed", summary: "Changed" }; },
    })]);
    let decideCalls = 0;
    const executor: StepExecutor = {
        async decide() {
            decideCalls += 1;
            return { kind: "decision", decision: decideCalls === 1
                ? { kind: "tool_call", action: { actionId: "normal-write-1", toolId: "write", input: {} } }
                : { kind: "wait", reason: "Wait for the next request" } };
        },
        async think() { throw new Error("Unexpected think"); },
        async reviewCompletion() { throw new Error("Run is waiting, not completing"); },
    };
    const runner = new Runner({ workspaceRoot: boundaryWorkspaceRoot, store, trajectoryStore: trajectory, executor, toolRegistry: registry, toolPolicy: { evaluate: () => "allow" } });
    const result = await runner.runUntilBlocked({ goalId: initial.id, runId: initial.state.run.id });
    assert.equal(result.ok, true);
    assert.equal(writes, 1);
    const saved = await store.restore(initial.id);
    assert.equal(saved?.state.run.status, "waiting");
});
