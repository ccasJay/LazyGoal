import assert from "node:assert/strict";
import { test } from "node:test";

import { ModelInferenceProjector } from "../src/index";
import type { WorkingMemory } from "../../working-memory/src/index";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, transition } from "../../runtime/src/index";
import {
    SPEC_WRITING_UPSTREAM_COMMIT,
    buildSpecWritingSection,
} from "../../spec-writing/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { goalSnapshotCodec } from "../../storage/src/index";

const protocols = {
    memoryProtocol: { kind: "structured" as const, version: 1 as const },
    modelContextProtocol: { kind: "trajectory-layered" as const, version: 1 as const },
    contextRetrievalProtocol: { kind: "bm25-lite" as const, version: 1 as const },
};

const workingMemory: WorkingMemory = {
    protocolVersion: 1,
    derivedThroughSequence: 0,
    facts: [],
    hypotheses: [],
    blockers: [],
};

function runningGoal(goalId: string, purpose?: "spec") {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...protocols,
        promptBundleVersion: 1,
        id: goalId,
        intent: "整理一条需求",
        profile: { id: "prompt-profile", systemPrompt: "Write.", instructions: [], toolIds: [] },
        runId: "run-1",
    });
    const started = transition(created.state.run, { kind: "start" });
    if (!started.ok) throw new Error(started.error.message);
    return {
        ...created,
        state: {
            ...created.state,
            run: { ...started.state, ...(purpose === undefined ? {} : { purpose }) },
        },
    };
}

test("the Spec Run system message carries the fixed upstream writing rules and template", async () => {
    const projector = new ModelInferenceProjector();
    const renderer = await createDefaultPromptBundleRenderer();
    const specView = projector.project(
        runningGoal("goal-spec-prompt", "spec"),
        [],
        workingMemory,
        undefined,
        undefined,
        "decide",
        false,
        buildSpecWritingSection(),
    );
    assert.equal(specView.prompt.specWriting?.upstreamCommit, SPEC_WRITING_UPSTREAM_COMMIT);
    assert.equal(specView.workingContext.execution.runPurpose, "spec");
    const system = renderer.render(specView.prompt);
    assert.match(system, /# Spec Writing Run/);
    assert.match(system, /## Structured Probing/);
    assert.match(system, /### Writing rules/);
    assert.match(system, /### Template/);
    assert.match(system, /system_submit_spec/);
    assert.match(system, new RegExp(SPEC_WRITING_UPSTREAM_COMMIT));

    const ordinaryView = projector.project(runningGoal("goal-ordinary-prompt"), [], workingMemory);
    assert.equal(ordinaryView.prompt.specWriting, undefined);
    assert.equal(ordinaryView.workingContext.execution.runPurpose, undefined);
    const ordinarySystem = renderer.render(ordinaryView.prompt);
    assert.doesNotMatch(ordinarySystem, /# Spec Writing Run/);
});

test("the Spec Run purpose and writing rules survive a snapshot restore", async () => {
    const projector = new ModelInferenceProjector();
    const renderer = await createDefaultPromptBundleRenderer();
    const restored = goalSnapshotCodec.decode(goalSnapshotCodec.encode(runningGoal("goal-spec-restore", "spec")));
    assert.equal(restored.state.run.purpose, "spec");
    const view = projector.project(
        restored,
        [],
        workingMemory,
        undefined,
        undefined,
        "decide",
        false,
        buildSpecWritingSection(),
    );
    assert.match(renderer.render(view.prompt), /## Structured Probing/);
});
