import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION,
    rebuildWorkingMemory,
    Runner,
    transition,
    type AgentDecision,
    type AgentProfile,
    type DecideStageResult,
    type Goal,
    type RunSpecStore,
    type SpecDraftChecker,
    type SpecDraftValidation,
    type StepExecutor,
} from "../src/index";
import { InMemoryGoalStore, JsonFileGoalStore, JsonFileRunSpecStore, JsonFileTrajectoryStore } from "../../storage/src/index";
import { readBrowserGoalActivity } from "../../browser/src/index";
import { createToolRegistration, InMemoryToolRegistry } from "../../tool-core/src/index";
import { WriteFileTool } from "../../tools/src/index";
import { currentProtocols, InMemoryTrajectoryStore } from "./current-fixtures";

const FEATURE = "native-spec-mode";
const CONTENT = "---\nfeature: native-spec-mode\nstatus: proposed\nrisk: high\n---\n\n# 原生 Spec Mode\n";

function digestOf(content: string): string {
    return `sha256:${createHash("sha256").update(content, "utf8").digest("hex")}`;
}

function profileWith(toolIds: readonly string[] = []): AgentProfile {
    return { id: "spec-run-profile", systemPrompt: "Write a draft.", instructions: [], toolIds };
}

function startedGoal(options: {
    readonly goalId: string;
    readonly purpose?: "spec";
    readonly tools?: readonly string[];
    readonly pending?: boolean;
    readonly interrupted?: boolean;
}): Goal {
    const created = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        ...currentProtocols,
        promptBundleVersion: 1,
        id: options.goalId,
        intent: "整理一条需求",
        profile: profileWith(options.tools),
        runId: "run-1",
    });
    const started = transition(created.state.run, { kind: "start" });
    if (!started.ok) throw new Error(started.error.message);
    return {
        ...created,
        state: {
            ...created.state,
            run: {
                ...started.state,
                ...(options.purpose === undefined ? {} : { purpose: options.purpose }),
                ...(options.tools === undefined ? {} : { exposedToolIds: [...options.tools] }),
                ...(options.pending === true
                    ? {
                        pendingSpecSubmission: {
                            submissionId: "unit-1",
                            feature: FEATURE,
                            content: CONTENT,
                            digest: digestOf(CONTENT),
                        },
                    }
                    : {}),
                ...(options.interrupted === true
                    ? { interruption: { requestId: "interrupt-1", status: "requested" as const } }
                    : {}),
            },
        },
    };
}

function submitDecision(content = CONTENT): AgentDecision {
    return { kind: "submit_spec", feature: FEATURE, content };
}

function executorFor(decisions: readonly AgentDecision[]): StepExecutor & { readonly calls: () => number } {
    let calls = 0;
    return {
        calls: () => calls,
        async decide(): Promise<DecideStageResult> {
            const decision = decisions[Math.min(calls, decisions.length - 1)]!;
            calls += 1;
            return { kind: "decision", decision };
        },
        async think() {
            throw new Error("unexpected Think call");
        },
    };
}

function checkerFor(results: readonly SpecDraftValidation[]): SpecDraftChecker & { readonly calls: () => number } {
    let calls = 0;
    return {
        calls: () => calls,
        async assertAvailable() {},
        async validate() {
            const result = results[Math.min(calls, results.length - 1)]!;
            calls += 1;
            return result;
        },
    };
}

class FakeSpecStore implements RunSpecStore {
    readonly files = new Map<string, string>();
    readonly published: string[] = [];

    async publish(input: {
        readonly goalId: string;
        readonly runId: string;
        readonly feature: string;
        readonly content: string;
    }): Promise<{ readonly digest: string; readonly bytes: number }> {
        const existing = this.files.get(input.runId);
        if (existing !== undefined && existing !== input.content) {
            throw new Error("conflicting draft");
        }
        this.published.push(input.runId);
        this.files.set(input.runId, input.content);
        return { digest: digestOf(input.content), bytes: Buffer.byteLength(input.content, "utf8") };
    }

    async read(input: { readonly runId: string; readonly digest: string }): Promise<string> {
        const content = this.files.get(input.runId);
        if (content === undefined || digestOf(content) !== input.digest) throw new Error("draft unreadable");
        return content;
    }
}

class InMemoryTerminalFaultStore extends InMemoryGoalStore {
    failNextTerminalWrite = true;

    override async save(goal: Goal): Promise<void> {
        if (this.failNextTerminalWrite && goal.state.run.specArtifact !== undefined) {
            this.failNextTerminalWrite = false;
            throw new Error("injected failure before terminal save");
        }
        await super.save(goal);
    }
}

class FileTerminalFaultStore extends JsonFileGoalStore {
    failNextTerminalWrite = true;

    override async save(goal: Goal): Promise<void> {
        if (this.failNextTerminalWrite && goal.state.run.specArtifact !== undefined) {
            this.failNextTerminalWrite = false;
            throw new Error("injected failure before terminal save");
        }
        await super.save(goal);
    }
}

test("a valid draft is published and the Spec Run completes with its artifact reference", async () => {
    const initial = startedGoal({ goalId: "goal-spec-valid", purpose: "spec" });
    const store = new InMemoryGoalStore();
    await store.save(initial);
    const trajectory = new InMemoryTrajectoryStore();
    const files = new FakeSpecStore();
    const executor = executorFor([submitDecision()]);
    const result = await new Runner({
        store,
        trajectoryStore: trajectory,
        executor,
        specDraftChecker: checkerFor([{ ok: true }]),
        runSpecStore: files,
    }).run({ goalId: initial.id, runId: "run-1" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.equal(files.files.get("run-1"), CONTENT);
    assert.deepEqual(files.published, ["run-1"]);
    const saved = (await store.restore(initial.id))!;
    const artifact = saved.state.run.specArtifact;
    assert.ok(artifact);
    assert.equal(artifact.submissionId.length > 0, true);
    assert.equal(artifact.feature, FEATURE);
    assert.equal(artifact.digest, digestOf(CONTENT));
    assert.equal(artifact.bytes, Buffer.byteLength(CONTENT, "utf8"));
    assert.equal(saved.state.run.pendingSpecSubmission, undefined);
    assert.equal(saved.state.run.finalization?.status, "completed");
    assert.equal(saved.state.run.finalization?.terminationReason, "spec_completed");
    assert.equal(saved.state.run.finalization?.deliveryStatus, "unverified");
    assert.deepEqual(saved.state.run.finalization?.deliverables, [{
        path: "spec.md",
        kind: "artifact",
        digest: digestOf(CONTENT),
    }]);
    const notice = saved.state.messages.find((message) => message.role === "assistant");
    assert.equal(notice?.role === "assistant" && notice.purpose, "answer");
    assert.equal(notice?.content, `Spec draft saved: ${FEATURE}.`);
    assert.equal(trajectory.events.some((event) => event.eventType === "run_completed"), true);
    assert.equal(executor.calls(), 1);
});

test("an invalid draft is returned as bounded feedback before any file is written", async () => {
    const initial = startedGoal({ goalId: "goal-spec-invalid", purpose: "spec" });
    const store = new InMemoryGoalStore();
    await store.save(initial);
    const files = new FakeSpecStore();
    const executor = executorFor([submitDecision("---\nfeature: x\nstatus: delivered\n---\n"), submitDecision()]);
    const checker = checkerFor([
        { ok: false, issues: [{ code: "SPEC_STATUS_INVALID", message: "Frontmatter status must be proposed." }] },
        { ok: true },
    ]);
    const result = await new Runner({
        store,
        trajectoryStore: new InMemoryTrajectoryStore(),
        executor,
        specDraftChecker: checker,
        runSpecStore: files,
    }).run({ goalId: initial.id, runId: "run-1" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.equal(executor.calls(), 2);
    assert.equal(checker.calls(), 2);
    assert.deepEqual(files.published, ["run-1"]);
    assert.equal(files.files.get("run-1"), CONTENT);
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.run.specArtifact?.feature, FEATURE);
});

test("a normal Run cannot use the draft submission decision", async () => {
    const initial = startedGoal({ goalId: "goal-spec-normal" });
    const store = new InMemoryGoalStore();
    await store.save(initial);
    const files = new FakeSpecStore();
    const executor = executorFor([submitDecision()]);
    const result = await new Runner({
        store,
        trajectoryStore: new InMemoryTrajectoryStore(),
        executor,
        specDraftChecker: checkerFor([{ ok: true }]),
        runSpecStore: files,
    }).run({ goalId: initial.id, runId: "run-1" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "failed");
    assert.equal(files.published.length, 0);
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.messages.some((message) => message.role === "assistant" && message.content === `Spec draft saved: ${FEATURE}.`), false);
});

test("a Spec Run without a checker fails without publishing", async () => {
    const initial = startedGoal({ goalId: "goal-spec-no-checker", purpose: "spec" });
    const store = new InMemoryGoalStore();
    await store.save(initial);
    const files = new FakeSpecStore();
    const result = await new Runner({
        store,
        trajectoryStore: new InMemoryTrajectoryStore(),
        executor: executorFor([submitDecision()]),
        runSpecStore: files,
    }).run({ goalId: initial.id, runId: "run-1" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "failed");
    assert.equal(result.state.stopReason?.kind === "execution_error" && result.state.stopReason.code, "SPEC_WRITING_UNAVAILABLE");
    assert.equal(files.published.length, 0);
});

test("a recorded pending submission resumes without another model call", async () => {
    const initial = startedGoal({ goalId: "goal-spec-recovery", purpose: "spec", pending: true });
    const store = new InMemoryGoalStore();
    await store.save(initial);
    const files = new FakeSpecStore();
    files.files.set("run-1", CONTENT);
    const executor = executorFor([submitDecision()]);
    const result = await new Runner({
        store,
        trajectoryStore: new InMemoryTrajectoryStore(),
        executor,
        specDraftChecker: checkerFor([{ ok: true }]),
        runSpecStore: files,
    }).run({ goalId: initial.id, runId: "run-1" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.equal(executor.calls(), 0);
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.run.specArtifact?.digest, digestOf(CONTENT));
    assert.equal(saved.state.run.pendingSpecSubmission, undefined);
});

test("cancellation wins over an unpublished recorded draft and keeps it out of the artifact reference", async () => {
    const initial = startedGoal({ goalId: "goal-spec-cancel", purpose: "spec", pending: true, interrupted: true });
    const store = new InMemoryGoalStore();
    await store.save(initial);
    const files = new FakeSpecStore();
    files.files.set("run-1", CONTENT);
    const result = await new Runner({
        store,
        trajectoryStore: new InMemoryTrajectoryStore(),
        executor: executorFor([submitDecision()]),
        specDraftChecker: checkerFor([{ ok: true }]),
        runSpecStore: files,
    }).run({ goalId: initial.id, runId: "run-1" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "cancelled");
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.run.specArtifact, undefined);
    assert.equal(saved.state.run.pendingSpecSubmission, undefined);
    assert.equal(saved.state.run.status, "cancelled");
});

test("a non-read-only business tool is rejected before execution in a Spec Run", async () => {
    const initial = startedGoal({ goalId: "goal-spec-write-tool", purpose: "spec", tools: ["write_file"] });
    const profile = { ...initial.definition.profile, toolIds: ["write_file"] };
    const goal: Goal = { ...initial, definition: { ...initial.definition, profile } };
    const store = new InMemoryGoalStore();
    await store.save(goal);
    const files = new FakeSpecStore();
    const registry = new InMemoryToolRegistry([createToolRegistration(new WriteFileTool("/tmp/lazygoal-spec-write-test"))]);
    const executor = executorFor([
        {
            kind: "tool_call",
            action: { actionId: "action-1", toolId: "write_file", input: { path: "should-not-exist.txt", content: "x" } },
        },
        submitDecision(),
    ]);
    const result = await new Runner({
        store,
        trajectoryStore: new InMemoryTrajectoryStore(),
        executor,
        toolRegistry: registry,
        specDraftChecker: checkerFor([{ ok: true }]),
        runSpecStore: files,
    }).run({ goalId: goal.id, runId: "run-1" });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.state.status, "completed");
    assert.deepEqual(files.published, ["run-1"]);
});

test("cancellation accepted after a draft file is published keeps the draft hidden", async () => {
    const initial = startedGoal({ goalId: "goal-spec-cancel-after-publish", purpose: "spec" });
    const store = new InMemoryGoalStore();
    await store.save(initial);
    const trajectory = new InMemoryTrajectoryStore();
    const files = new FakeSpecStore();
    const ref = { goalId: initial.id, runId: "run-1" };
    let accepted: boolean | undefined;
    const runner: Runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor([submitDecision()]),
        specDraftChecker: checkerFor([{ ok: true }]),
        runSpecStore: {
            async publish(input) {
                const result = await files.publish(input);
                accepted = (await runner.interrupt(ref, "after-publish")).ok;
                return result;
            },
            read: input => files.read(input),
        },
    });

    await runner.run(ref);

    assert.equal(accepted, true);
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.run.status, "cancelled");
    assert.equal(saved.state.run.specArtifact, undefined);
    assert.equal(saved.state.run.pendingSpecSubmission, undefined);
    assert.equal(files.files.get(ref.runId), CONTENT);
    assert.equal(trajectory.events.filter(event => event.eventType === "run_completed").length, 0);
});

test("an interruption after the terminal commit leaves the draft visible", async () => {
    const initial = startedGoal({ goalId: "goal-spec-terminal-first", purpose: "spec" });
    const store = new InMemoryGoalStore();
    await store.save(initial);
    const trajectory = new InMemoryTrajectoryStore();
    const ref = { goalId: initial.id, runId: "run-1" };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor([submitDecision()]),
        specDraftChecker: checkerFor([{ ok: true }]),
        runSpecStore: new FakeSpecStore(),
    });

    await runner.run(ref);

    assert.deepEqual(await runner.interrupt(ref, "after-commit"), { ok: false, error: "RUN_NOT_RUNNING" });
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.run.status, "completed");
    assert.equal(saved.state.run.specArtifact?.digest, digestOf(CONTENT));
    assert.equal(trajectory.events.filter(event => event.eventType === "run_completed").length, 1);
});

test("a failed terminal snapshot write resumes without duplicate terminal facts", async () => {
    const initial = startedGoal({ goalId: "goal-spec-terminal-retry", purpose: "spec" });
    const store = new InMemoryTerminalFaultStore();
    await store.save(initial);
    const trajectory = new InMemoryTrajectoryStore();
    const files = new FakeSpecStore();
    const ref = { goalId: initial.id, runId: "run-1" };

    await assert.rejects(
        new Runner({
            store,
            trajectoryStore: trajectory,
            executor: executorFor([submitDecision()]),
            specDraftChecker: checkerFor([{ ok: true }]),
            runSpecStore: files,
        }).run(ref),
        /injected failure before terminal save/,
    );

    assert.equal(files.files.get(ref.runId), CONTENT);
    const failed = (await store.restore(initial.id))!;
    assert.equal(failed.state.run.pendingSpecSubmission?.digest, digestOf(CONTENT));
    assert.equal(
        (await trajectory.readWithBoundary(ref, failed.state.run.committedThroughSequence))
            .committed.filter(event => event.eventType === "run_completed").length,
        0,
    );

    const resumedExecutor = executorFor([submitDecision()]);
    const resumed = await new Runner({
        store,
        trajectoryStore: trajectory,
        executor: resumedExecutor,
        specDraftChecker: checkerFor([{ ok: true }]),
        runSpecStore: files,
    }).run(ref);

    assert.equal(resumed.ok, true);
    if (!resumed.ok) return;
    assert.equal(resumed.state.status, "completed");
    assert.equal(resumedExecutor.calls(), 0);
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.run.specArtifact?.digest, digestOf(CONTENT));
    assert.equal(saved.state.run.pendingSpecSubmission, undefined);
    assert.equal(saved.state.run.finalization?.terminationReason, "spec_completed");
    assert.deepEqual(saved.state.run.finalization?.deliverables, [{
        path: "spec.md",
        kind: "artifact",
        digest: digestOf(CONTENT),
    }]);
    assert.equal(
        (await trajectory.readWithBoundary(ref, saved.state.run.committedThroughSequence))
            .committed.filter(event => event.eventType === "run_completed").length,
        1,
    );
});

test("file-backed recovery commits exactly one terminal event", async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-spec-settlement-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const initial = startedGoal({ goalId: "goal-spec-terminal-file-retry", purpose: "spec" });
    const store = new FileTerminalFaultStore(directory);
    await store.save(initial);
    const files = new JsonFileRunSpecStore(directory);
    const ref = { goalId: initial.id, runId: "run-1" };

    await assert.rejects(
        new Runner({
            store,
            trajectoryStore: new JsonFileTrajectoryStore(directory),
            executor: executorFor([submitDecision()]),
            specDraftChecker: checkerFor([{ ok: true }]),
            runSpecStore: files,
        }).run(ref),
        /injected failure before terminal save/,
    );

    assert.equal(await files.read({ ...ref, digest: digestOf(CONTENT) }), CONTENT);
    assert.equal((await store.restore(initial.id))?.state.run.pendingSpecSubmission?.digest, digestOf(CONTENT));

    const resumedExecutor = executorFor([submitDecision()]);
    await new Runner({
        store,
        trajectoryStore: new JsonFileTrajectoryStore(directory),
        executor: resumedExecutor,
        specDraftChecker: checkerFor([{ ok: true }]),
        runSpecStore: files,
    }).run(ref);

    assert.equal(resumedExecutor.calls(), 0);
    const saved = (await store.restore(initial.id))!;
    assert.equal(saved.state.run.status, "completed");
    assert.equal(saved.state.run.specArtifact?.digest, digestOf(CONTENT));
    const reopened = new JsonFileTrajectoryStore(directory);
    const { committed } = await reopened.readWithBoundary(ref, saved.state.run.committedThroughSequence);
    assert.equal(committed.filter(event => event.eventType === "run_completed").length, 1);
});

test("cancellation after a failed terminal write stays visible and supersedes the stale terminal fact", async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-spec-cancel-boundary-"));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const initial = startedGoal({ goalId: "goal-spec-cancel-after-terminal-failure", purpose: "spec" });
    const store = new FileTerminalFaultStore(directory);
    await store.save(initial);
    const trajectory = new JsonFileTrajectoryStore(directory);
    const files = new JsonFileRunSpecStore(directory);
    const ref = { goalId: initial.id, runId: "run-1" };
    const runner = new Runner({
        store,
        trajectoryStore: trajectory,
        executor: executorFor([submitDecision()]),
        specDraftChecker: checkerFor([{ ok: true }]),
        runSpecStore: files,
    });

    await assert.rejects(runner.run(ref), /injected failure before terminal save/);
    assert.equal(await files.read({ ...ref, digest: digestOf(CONTENT) }), CONTENT);
    assert.equal((await runner.interrupt(ref, "cancel-after-failed-terminal")).ok, true);

    const saved = (await new JsonFileGoalStore(directory).restore(initial.id))!;
    assert.equal(saved.state.run.status, "cancelled");
    assert.equal(saved.state.run.specArtifact, undefined);
    assert.equal(saved.state.run.pendingSpecSubmission, undefined);
    assert.equal(saved.state.run.finalization?.terminationReason, "user_interrupt");
    assert.equal(saved.state.run.finalization?.deliverables.some((item) => item.path === "spec.md"), false);
    assert.equal(await files.read({ ...ref, digest: digestOf(CONTENT) }), CONTENT);

    const boundary = await new JsonFileTrajectoryStore(directory)
        .readWithBoundary(ref, saved.state.run.committedThroughSequence);
    const cancellationTypes = ["run_interrupt_requested", "run_cancelled"];
    assert.deepEqual(
        boundary.committed
            .filter(event => cancellationTypes.includes(event.eventType))
            .map(event => event.eventType),
        cancellationTypes,
    );
    assert.equal(boundary.committed.filter(event => event.eventType === "run_completed").length, 0);
    assert.deepEqual(
        boundary.committed
            .filter(event => ["run_completed", "run_failed", "run_cancelled", "execution_error"].includes(event.eventType))
            .map(event => event.eventType),
        ["run_cancelled"],
    );
    assert.equal(boundary.uncommittedTail.filter(event => event.eventType === "run_completed").length, 0);
    assert.equal(
        boundary.uncommittedTail.every(event => event.sequence > saved.state.run.committedThroughSequence),
        true,
    );
    assert.equal(
        (await new JsonFileTrajectoryStore(directory).read(ref))
            .filter(event => event.eventType === "run_completed").length,
        1,
    );
    const memory = await rebuildWorkingMemory(saved, {
        trajectoryStore: new JsonFileTrajectoryStore(directory),
    });
    assert.equal(memory.committedThroughSequence, saved.state.run.committedThroughSequence);

    const activity = await readBrowserGoalActivity(
        ref.goalId,
        {},
        new JsonFileGoalStore(directory),
        (query) => new JsonFileTrajectoryStore(directory)
            .readWithBoundary(query, saved.state.run.committedThroughSequence),
    );
    assert.equal(activity.ok, true);
    assert.equal(JSON.stringify(activity).includes('"run_cancelled"'), true);
});
