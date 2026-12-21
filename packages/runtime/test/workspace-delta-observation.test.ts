import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildCommittedContextDocuments } from "../../context-retrieval/src/index";
import type { JsonValue } from "../../contracts/src/index";
import { TrajectoryEventProjector } from "../../model-context/src/index";
import { isSeatbeltSupported } from "../../sandbox/src/index";
import { InMemoryGoalStore } from "../../storage/src/index";
import { createToolRegistration, InMemoryToolRegistry, type ToolRegistration } from "../../tool-core/src/index";
import { createTestBinding, openObjectSchema } from "../../tool-core/test/binding-fixtures";
import { createTestToolRegistration } from "../../tool-core/test/helpers";
import {
    ApplyPatchTool,
    BashTool,
    createExecuteProgramRegistration,
    EditFileTool,
    ReadFileTool,
    WriteFileTool,
    type BeginFileChange,
} from "../../tools/src/index";
import {
    assertValidTrajectoryEventDraft,
    createGoal,
    DEFAULT_GOAL_MODEL_SELECTION,
    Runner,
    TrajectoryProtocolError,
    type AgentDecision,
    type RunnerDependencies,
    type StepExecutor,
    type TrajectoryEvent,
} from "../src/index";
import {
    BaseTestStepExecutor,
    currentProtocols,
    InMemoryTrajectoryStore,
    withDiscoveredProfileTools,
} from "./current-fixtures";

const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

async function workspace(t: { after(fn: () => Promise<void>): void }): Promise<string> {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-delta-runtime-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    return root;
}

function toolCall(actionId: string, toolId: string, input: JsonValue): AgentDecision {
    return { kind: "tool_call", action: { actionId, toolId, input } };
}

function complete(): AgentDecision {
    return { kind: "complete", summary: "Finished", evidenceSequences: [] };
}

async function runActions(input: {
    readonly root: string;
    readonly toolIds: readonly string[];
    readonly registry: NonNullable<RunnerDependencies["toolRegistry"]>;
    readonly decisions: readonly AgentDecision[];
    readonly dependencies?: {
        readonly workspaceChangeHints?: RunnerDependencies["workspaceChangeHints"];
        readonly backgroundWorkspaceActivity?: RunnerDependencies["backgroundWorkspaceActivity"];
    };
}): Promise<{
    readonly events: readonly TrajectoryEvent[];
    readonly result: Awaited<ReturnType<Runner["run"]>>;
    readonly goalId: string;
    readonly runId: string;
    readonly store: InMemoryGoalStore;
}> {
    const store = new InMemoryGoalStore();
    const trajectoryStore = new InMemoryTrajectoryStore();
    const id = randomUUID();
    const goalId = `goal-${id}`;
    const runId = `run-${id}`;
    const goal = withDiscoveredProfileTools(createGoal({
        ...currentProtocols,
        id: goalId,
        runId,
        intent: "Observe workspace delta",
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        promptBundleVersion: 1,
        maxSteps: 20,
        profile: { id: `profile-${id}`, systemPrompt: "Test", instructions: [], toolIds: [...input.toolIds] },
    }));
    await store.save(goal);
    let next = 0;
    const executor: StepExecutor = new class extends BaseTestStepExecutor {
        async execute() {
            const decision = input.decisions[next++];
            if (decision === undefined) throw new Error("Unexpected AgentDecision call");
            return decision;
        }
    }();
    const result = await new Runner({
        store,
        trajectoryStore,
        executor,
        toolRegistry: input.registry,
        toolPolicy: { evaluate: () => "allow" },
        workspaceRoot: input.root,
        ...(input.dependencies?.workspaceChangeHints === undefined
            ? {}
            : { workspaceChangeHints: input.dependencies.workspaceChangeHints }),
        ...(input.dependencies?.backgroundWorkspaceActivity === undefined
            ? {}
            : { backgroundWorkspaceActivity: input.dependencies.backgroundWorkspaceActivity }),
    }).run({ goalId, runId });
    const boundary = result.ok ? result.state.committedThroughSequence ?? 0 : 0;
    const events = trajectoryStore.events.filter((event) =>
        event.goalId === goalId && event.sequence <= boundary);
    return { events, result, goalId, runId, store };
}

function finished(events: readonly TrajectoryEvent[], actionId?: string) {
    return events.find((event) => event.eventType === "tool_finished"
        && (actionId === undefined || event.actionId === actionId));
}

test("bash 创建、修改、删除与生成目录文件记录在已提交 tool_finished 元数据", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "modify.txt"), "before-body");
    await writeFile(join(root, "delete.txt"), "delete-body");
    const command = "printf 'created-body' > created.txt"
        + " && printf 'changed-body' > modify.txt"
        + " && rm delete.txt"
        + " && mkdir -p dist"
        + " && printf 'built-body' > dist/out.js";
    const run = await runActions({
        root,
        toolIds: ["bash"],
        registry: new InMemoryToolRegistry([createToolRegistration(new BashTool(root, { enableSeatbelt: false }))]),
        decisions: [toolCall("shell-1", "bash", { command }), complete()],
    });
    assert.equal(run.result.ok, true);
    if (!run.result.ok) return;
    assert.equal(run.result.state.status, "completed");
    const event = finished(run.events, "shell-1");
    assert.equal(event?.eventType, "tool_finished");
    if (event?.eventType !== "tool_finished") return;
    assert.equal(event.readOnly, false);
    assert.equal(event.fileChanges, undefined);
    const delta = event.workspaceDelta;
    assert.ok(delta);
    assert.equal(delta.coverage, "complete");
    assert.equal(delta.attribution, "action");
    assert.equal(delta.scope, "action");
    const entries = new Map(delta.entries.map((entry) => [entry.path, entry]));
    assert.equal(entries.get("created.txt")?.kind, "created");
    assert.equal(entries.get("modify.txt")?.kind, "modified");
    assert.equal(entries.get("delete.txt")?.kind, "deleted");
    assert.equal(entries.get("dist/out.js")?.kind, "generated");
    assert.equal(JSON.stringify(delta).includes("created-body"), false);
    assert.equal(JSON.stringify(delta).includes("changed-body"), false);
});

test("精确文件引用优先且不调用范围提示；无采集器时回退基线扫描", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "modify.txt"), "old\n");
    let hintCalls = 0;
    const hints = {
        paths: () => {
            hintCalls += 1;
            return ["modify.txt"];
        },
    };
    const beginFileChange: BeginFileChange = async (input) => {
        const file = join(root, input.path);
        const before = await readFile(file, "utf8").then(sha, () => null);
        return async () => ({
            path: input.path,
            before,
            after: await readFile(file, "utf8").then(sha, () => null),
        });
    };
    const exactRegistry = new InMemoryToolRegistry([
        createToolRegistration(new WriteFileTool(root, { beginFileChange })),
        createToolRegistration(new EditFileTool(root, { beginFileChange })),
        createToolRegistration(new ApplyPatchTool(root, { beginFileChange })),
    ]);
    assert.equal(exactRegistry.get("write_file")?.exactFileChanges, true);
    assert.equal(exactRegistry.get("edit_file")?.exactFileChanges, true);
    assert.equal(exactRegistry.get("apply_patch")?.exactFileChanges, true);
    const patch = "--- a/modify.txt\n+++ b/modify.txt\n@@ -1 +1 @@\n-old\n+patched\n".trim();
    const exactRun = await runActions({
        root,
        toolIds: ["write_file", "edit_file", "apply_patch"],
        registry: exactRegistry,
        decisions: [
            toolCall("write-1", "write_file", { path: "created.txt", content: "created-body" }),
            toolCall("patch-1", "apply_patch", { patch }),
            complete(),
        ],
        dependencies: { workspaceChangeHints: hints },
    });
    assert.equal(exactRun.result.ok, true);
    assert.equal(hintCalls, 0);
    const exactWrite = finished(exactRun.events, "write-1");
    const exactPatch = finished(exactRun.events, "patch-1");
    assert.equal(exactWrite?.eventType, "tool_finished");
    assert.equal(exactPatch?.eventType, "tool_finished");
    if (exactWrite?.eventType !== "tool_finished" || exactPatch?.eventType !== "tool_finished") return;
    assert.equal(exactWrite.workspaceDelta?.coverage, "complete");
    assert.equal(exactWrite.workspaceDelta?.attribution, "action");
    assert.deepEqual(exactWrite.workspaceDelta?.entries, [{
        path: "created.txt", kind: "created", source: "tool",
        content: { kind: "digest", before: null, after: sha("created-body") },
    }]);
    assert.deepEqual(exactPatch.workspaceDelta?.entries, [{
        path: "modify.txt", kind: "modified", source: "tool",
        content: { kind: "digest", before: sha("old\n"), after: sha("patched\n") },
    }]);

    const headlessRoot = await workspace(t);
    await writeFile(join(headlessRoot, "modify.txt"), "old\n");
    const headlessRegistry = new InMemoryToolRegistry([
        createToolRegistration(new WriteFileTool(headlessRoot)),
        createToolRegistration(new EditFileTool(headlessRoot)),
        createToolRegistration(new ApplyPatchTool(headlessRoot)),
    ]);
    assert.notEqual(headlessRegistry.get("write_file")?.exactFileChanges, true);
    const headlessRun = await runActions({
        root: headlessRoot,
        toolIds: ["write_file", "edit_file", "apply_patch"],
        registry: headlessRegistry,
        decisions: [
            toolCall("headless-write", "write_file", { path: "created.txt", content: "created-body" }),
            toolCall("headless-patch", "apply_patch", { patch }),
            complete(),
        ],
    });
    assert.equal(headlessRun.result.ok, true);
    const headlessWrite = finished(headlessRun.events, "headless-write");
    const headlessPatch = finished(headlessRun.events, "headless-patch");
    if (headlessWrite?.eventType !== "tool_finished" || headlessPatch?.eventType !== "tool_finished") {
        assert.fail("headless tool_finished missing");
    }
    assert.equal(headlessWrite.workspaceDelta?.coverage, "complete");
    assert.equal(headlessWrite.workspaceDelta?.entries.some((entry) =>
        entry.path === "created.txt" && entry.kind === "created" && entry.source === "metadata"), true);
    assert.equal(headlessPatch.workspaceDelta?.entries.some((entry) =>
        entry.path === "modify.txt" && entry.kind === "modified"), true);
});

test("精确引用采集失败不改变工具结果且标记不可用，不重放动作", async t => {
    const root = await workspace(t);
    for (const stage of ["before", "after", "decline"] as const) {
        const path = `failed-${stage}.txt`;
        const tool = new WriteFileTool(root, {
            beginFileChange: async () => {
                if (stage === "before") throw new Error("baseline read failed");
                if (stage === "decline") return undefined;
                return async () => { throw new Error("after write read failed"); };
            },
        });
        const registry = new InMemoryToolRegistry([createToolRegistration(tool)]);
        assert.equal(registry.get("write_file")?.exactFileChanges, true);
        const run = await runActions({
            root,
            toolIds: ["write_file"],
            registry,
            decisions: [toolCall(`write-${stage}`, "write_file", { path, content: "saved" }), complete()],
        });
        assert.equal(run.result.ok, true);
        const event = finished(run.events, `write-${stage}`);
        assert.equal(event?.eventType, "tool_finished");
        if (event?.eventType !== "tool_finished") return;
        assert.equal(event.payload.observation.kind, "success");
        assert.equal(await readFile(join(root, path), "utf8"), "saved");
        assert.equal(run.events.filter((item) =>
            item.eventType === "tool_attempt_started" && item.actionId === `write-${stage}`).length, 1);
        assert.equal(event.workspaceDelta?.coverage, "unavailable");
        assert.equal(event.workspaceDelta?.attribution, "uncertain");
        assert.ok(event.workspaceDelta?.reasons.includes("exact-ref-unavailable"));
    }
});

test("只读工具不采集增量也不调用范围提示；无操作 Shell 产生完整空增量", async t => {
    const root = await workspace(t);
    await writeFile(join(root, "read.txt"), "content");
    let hintCalls = 0;
    const readRun = await runActions({
        root,
        toolIds: ["read_file"],
        registry: new InMemoryToolRegistry([createToolRegistration(new ReadFileTool(root))]),
        decisions: [toolCall("read-1", "read_file", { path: "read.txt" }), complete()],
        dependencies: {
            workspaceChangeHints: {
                paths: () => {
                    hintCalls += 1;
                    return ["read.txt"];
                },
            },
        },
    });
    assert.equal(readRun.result.ok, true);
    const readEvent = finished(readRun.events, "read-1");
    assert.equal(readEvent?.eventType, "tool_finished");
    if (readEvent?.eventType !== "tool_finished") return;
    assert.equal(readEvent.readOnly, true);
    assert.equal(readEvent.workspaceDelta, undefined);
    assert.equal(hintCalls, 0);

    const noopRun = await runActions({
        root,
        toolIds: ["bash"],
        registry: new InMemoryToolRegistry([createToolRegistration(new BashTool(root, { enableSeatbelt: false }))]),
        decisions: [toolCall("noop-1", "bash", { command: "true" }), complete()],
    });
    assert.equal(noopRun.result.ok, true);
    const noopEvent = finished(noopRun.events, "noop-1");
    if (noopEvent?.eventType !== "tool_finished") assert.fail("noop tool_finished missing");
    assert.deepEqual(noopEvent.workspaceDelta, {
        coverage: "complete",
        attribution: "action",
        scope: "action",
        entries: [],
        omitted: 0,
        reasons: [],
    });
});

test("重叠的写动作标记 batch 归属，不把跨动作变化归给单一动作", async t => {
    const root = await workspace(t);
    let arrived = 0;
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => { release = resolve; });
    let written = 0;
    let allWritten!: () => void;
    const writtenBarrier = new Promise<void>((resolve) => { allWritten = resolve; });
    const tool = createTestToolRegistration({
        definition: {
            id: "overlap_tool",
            description: "Write one file concurrently",
            inputBinding: createTestBinding("test.overlap", openObjectSchema()),
            isReadOnly: false,
        },
        replayPolicy: "manual",
        validate: () => ({ ok: true }),
        async execute(request) {
            arrived += 1;
            if (arrived === 2) release();
            await barrier;
            await writeFile(join(root, String((request.input as { file: string }).file)), "overlap");
            written += 1;
            if (written === 2) allWritten();
            await writtenBarrier;
            return { kind: "success", output: {}, summary: "wrote" };
        },
    });
    const makeRun = () => runActions({
        root,
        toolIds: ["overlap_tool"],
        registry: new InMemoryToolRegistry([tool]),
        decisions: [toolCall("overlap-1", "overlap_tool", { file: randomUUID() }), complete()],
    });
    const [first, second] = await Promise.all([makeRun(), makeRun()]);
    assert.equal(first.result.ok, true);
    assert.equal(second.result.ok, true);
    for (const run of [first, second]) {
        const event = finished(run.events, "overlap-1");
        if (event?.eventType !== "tool_finished") assert.fail("overlap tool_finished missing");
        assert.equal(event.workspaceDelta?.attribution, "batch");
        assert.equal(event.workspaceDelta?.scope, "batch");
        assert.ok(event.workspaceDelta?.reasons.includes("concurrent-activity"));
    }
});

test("后台活动与程序范围显式标记归属；观察端异常不改变工具结果", async t => {
    const root = await workspace(t);
    const registry = new InMemoryToolRegistry([
        createToolRegistration(new WriteFileTool(root)),
        createToolRegistration(new BashTool(root, { enableSeatbelt: false })),
    ]);
    const backgroundRun = await runActions({
        root,
        toolIds: ["write_file", "bash"],
        registry,
        decisions: [toolCall("bg-write", "write_file", { path: "bg.txt", content: "background" }), complete()],
        dependencies: { backgroundWorkspaceActivity: () => true },
    });
    assert.equal(backgroundRun.result.ok, true);
    const bgEvent = finished(backgroundRun.events, "bg-write");
    if (bgEvent?.eventType !== "tool_finished") assert.fail("bg tool_finished missing");
    assert.equal(bgEvent.workspaceDelta?.attribution, "batch");
    assert.equal(bgEvent.workspaceDelta?.scope, "batch");
    assert.equal(bgEvent.workspaceDelta?.coverage, "complete");
    assert.ok(bgEvent.workspaceDelta?.reasons.includes("background-activity"));

    const failingObservationRun = await runActions({
        root,
        toolIds: ["write_file", "bash"],
        registry,
        decisions: [toolCall("fail-hint", "write_file", { path: "observed.txt", content: "observed" }), complete()],
        dependencies: {
            workspaceChangeHints: { paths: () => { throw new Error("hint source failed"); } },
            backgroundWorkspaceActivity: () => { throw new Error("background probe failed"); },
        },
    });
    assert.equal(failingObservationRun.result.ok, true);
    const observedEvent = finished(failingObservationRun.events, "fail-hint");
    if (observedEvent?.eventType !== "tool_finished") assert.fail("observed tool_finished missing");
    assert.equal(observedEvent.payload.observation.kind, "success");
    assert.equal(await readFile(join(root, "observed.txt"), "utf8"), "observed");
    assert.equal(observedEvent.workspaceDelta?.coverage, "complete");
    assert.equal(observedEvent.workspaceDelta?.attribution, "action");

    const missingRoot = join(root, "missing-workspace");
    const sideEffectFree = createTestToolRegistration({
        definition: {
            id: "noop_writer",
            description: "Return success without filesystem access",
            inputBinding: createTestBinding("test.noopWriter", openObjectSchema()),
            isReadOnly: false,
        },
        replayPolicy: "manual",
        validate: () => ({ ok: true }),
        async execute() {
            return { kind: "success", output: { ok: true }, summary: "done" };
        },
    });
    const unavailableRun = await runActions({
        root: missingRoot,
        toolIds: ["noop_writer"],
        registry: new InMemoryToolRegistry([sideEffectFree]),
        decisions: [toolCall("noop-write", "noop_writer", {}), complete()],
    });
    assert.equal(unavailableRun.result.ok, true);
    const unavailableEvent = finished(unavailableRun.events, "noop-write");
    if (unavailableEvent?.eventType !== "tool_finished") assert.fail("unavailable tool_finished missing");
    assert.equal(unavailableEvent.payload.observation.kind, "success");
    assert.equal(unavailableEvent.workspaceDelta?.coverage, "unavailable");
    assert.equal(unavailableEvent.workspaceDelta?.attribution, "uncertain");
    assert.equal(unavailableRun.events.filter((event) =>
        event.eventType === "tool_attempt_started" && event.actionId === "noop-write").length, 1);
});

test("动作结算后的延迟后台写入不归给已完成的动作", async t => {
    const root = await workspace(t);
    let finishedWrite: Promise<void> | undefined;
    const delayed = createTestToolRegistration({
        definition: {
            id: "delayed_writer",
            description: "Schedule a delayed background file write",
            inputBinding: createTestBinding("test.delayedWriter", openObjectSchema()),
            isReadOnly: false,
        },
        replayPolicy: "manual",
        validate: () => ({ ok: true }),
        async execute() {
            finishedWrite = new Promise<void>((resolve) => {
                setTimeout(() => {
                    void writeFile(join(root, "late.txt"), "late").then(() => resolve(), () => resolve());
                }, 40);
            });
            return { kind: "success", output: { scheduled: true }, summary: "scheduled" };
        },
    });
    const run = await runActions({
        root,
        toolIds: ["delayed_writer"],
        registry: new InMemoryToolRegistry([delayed]),
        decisions: [toolCall("delayed-1", "delayed_writer", {}), complete()],
    });
    assert.equal(run.result.ok, true);
    const event = finished(run.events, "delayed-1");
    if (event?.eventType !== "tool_finished") assert.fail("delayed tool_finished missing");
    assert.equal(event.workspaceDelta?.coverage, "complete");
    assert.deepEqual(event.workspaceDelta?.entries, []);
    await finishedWrite;
    assert.equal(await readFile(join(root, "late.txt"), "utf8"), "late");
});

test("精确引用动作不把同时发生的外部写入归给该动作", async t => {
    const root = await workspace(t);
    const exactTool = createToolRegistration({
        definition: {
            id: "write_file",
            description: "Report exact refs while another write occurs",
            inputBinding: createTestBinding("test.exactWriter", openObjectSchema()),
            isReadOnly: false,
        },
        replayPolicy: "manual",
        exactFileChanges: true,
        validate: () => ({ ok: true }),
        async execute(request) {
            await writeFile(join(root, "owned.txt"), "owned");
            request.context?.recordFileChange?.({ path: "owned.txt", before: null, after: sha("owned") });
            await writeFile(join(root, "external.txt"), "external");
            return { kind: "success", output: {}, summary: "done" };
        },
    });
    const run = await runActions({
        root,
        toolIds: ["write_file"],
        registry: new InMemoryToolRegistry([exactTool]),
        decisions: [toolCall("exact-1", "write_file", {}), complete()],
    });
    assert.equal(run.result.ok, true);
    const event = finished(run.events, "exact-1");
    if (event?.eventType !== "tool_finished") assert.fail("exact tool_finished missing");
    assert.equal(event.workspaceDelta?.coverage, "complete");
    assert.equal(event.workspaceDelta?.attribution, "action");
    assert.deepEqual(event.workspaceDelta?.entries.map((entry) => ({
        path: entry.path, kind: entry.kind, source: entry.source,
    })), [{ path: "owned.txt", kind: "created", source: "tool" }]);
    assert.equal(JSON.stringify(event.workspaceDelta).includes("external.txt"), false);
});

test("execute_program 子调用与程序汇总区分归属，不重复归属单一动作", {
    skip: !isSeatbeltSupported(),
}, async t => {
    const root = await workspace(t);
    const run = await runActions({
        root,
        toolIds: ["execute_program", "write_file"],
        registry: new InMemoryToolRegistry([
            createExecuteProgramRegistration(),
            createToolRegistration(new WriteFileTool(root)),
        ]),
        decisions: [
            toolCall("program-1", "execute_program", {
                code: "await tools.write_file({path:'program.txt', content:'program-body'}); return 'ok';",
            }),
            complete(),
        ],
    });
    assert.equal(run.result.ok, true);
    const child = run.events.find((event) =>
        event.eventType === "tool_finished" && event.programId !== undefined);
    const parent = finished(run.events, "program-1");
    assert.equal(child?.eventType, "tool_finished");
    assert.equal(parent?.eventType, "tool_finished");
    if (child?.eventType !== "tool_finished" || parent?.eventType !== "tool_finished") return;
    assert.equal(child.workspaceDelta?.scope, "program");
    assert.equal(child.workspaceDelta?.attribution, "batch");
    assert.ok(child.workspaceDelta?.reasons.includes("program-scope"));
    assert.equal(child.workspaceDelta?.entries.some((entry) => entry.path === "program.txt"), true);
    assert.equal(parent.workspaceDelta?.scope, "program");
    assert.equal(parent.workspaceDelta?.attribution, "aggregate");
    assert.equal(parent.workspaceDelta?.entries.some((entry) => entry.path === "program.txt"), true);
    assert.equal(JSON.stringify(parent.workspaceDelta).includes("program-body"), false);
});

test("轨迹协议严格校验工作区增量且不泄漏到模型、检索或 Goal 快照", async t => {
    const root = await workspace(t);
    const run = await runActions({
        root,
        toolIds: ["write_file"],
        registry: new InMemoryToolRegistry([createToolRegistration(new WriteFileTool(root))]),
        decisions: [toolCall("write-1", "write_file", { path: "secret.txt", content: "secret-body" }), complete()],
    });
    assert.equal(run.result.ok, true);
    const event = finished(run.events, "write-1");
    if (event?.eventType !== "tool_finished") assert.fail("write tool_finished missing");
    const delta = event.workspaceDelta;
    assert.ok(delta);
    const digest = sha("secret-body");
    assert.throws(() => assertValidTrajectoryEventDraft({
        ...event, workspaceDelta: { ...delta, coverage: "bad" },
    }), TrajectoryProtocolError);
    assert.throws(() => assertValidTrajectoryEventDraft({
        ...event, workspaceDelta: { ...delta, unknown: true },
    }), TrajectoryProtocolError);
    assert.throws(() => assertValidTrajectoryEventDraft({
        ...event, readOnly: true, workspaceDelta: delta,
    }), TrajectoryProtocolError);
    assert.throws(() => assertValidTrajectoryEventDraft({
        ...event, workspaceDelta: { ...delta, entries: [{ path: "../escape.txt", kind: "created", source: "tool" }] },
    }), TrajectoryProtocolError);
    assert.throws(() => assertValidTrajectoryEventDraft({
        ...event, workspaceDelta: { ...delta, reasons: ["not-a-reason"] },
    }), TrajectoryProtocolError);

    const projector = new TrajectoryEventProjector({ previewLimit: 4096 });
    const documents = buildCommittedContextDocuments({
        goalId: run.goalId,
        runId: run.runId,
        committedThroughSequence: run.result.ok ? run.result.state.committedThroughSequence ?? 0 : 0,
        events: run.events,
    });
    const goal = await run.store.restore(run.goalId);
    assert.ok(goal);
    for (const view of [projector.project(event), documents]) {
        const serialized = JSON.stringify(view);
        assert.equal(serialized.includes("workspaceDelta"), false);
        assert.equal(serialized.includes(digest), false);
    }
    const serializedGoal = JSON.stringify(goal);
    assert.equal(serializedGoal.includes("workspaceDelta"), false);
    assert.equal(serializedGoal.includes("secret-body"), false);
    assert.deepEqual(goal.state.run.finalization?.deliverables, [{
        path: "secret.txt",
        kind: "created",
        digest,
        sequence: event.sequence,
    }]);
});
