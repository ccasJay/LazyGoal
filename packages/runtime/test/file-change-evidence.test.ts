import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildCommittedContextDocuments } from "../../context-retrieval/src/index";
import { TrajectoryEventProjector } from "../../model-context/src/index";
import { InMemoryGoalStore, JsonFileTrajectoryStore } from "../../storage/src/index";
import { InMemoryToolRegistry } from "../../tool-core/src/index";
import { createDefaultToolRegistrations, type BeginFileChange, WriteFileTool } from "../../tools/src/index";
import {
    assertValidTrajectoryEventDraft, createGoal, DEFAULT_GOAL_MODEL_SELECTION, Runner,
    TrajectoryProtocolError, type AgentDecision,
} from "../src/index";
import { BaseTestStepExecutor, currentProtocols, withDiscoveredProfileTools } from "./current-fixtures";

const digest = (text: string) => createHash("sha256").update(text).digest("hex");

test("写入引用随实际工具事件持久化，保留补丁部分成功，不进入模型或检索正文", async t => {
    const dir = await mkdtemp(join(tmpdir(), "lazygoal-change-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const root = join(dir, "workspace");
    const goals = join(dir, "goals");
    await mkdir(root);
    const path = "sample.txt";
    const content = "manual\nA  \r\nend\n";
    await writeFile(join(root, path), content);
    await writeFile(join(root, "old.txt"), "remove\n");
    await writeFile(join(root, "mod.txt"), "old\n");
    const ref = { goalId: "goal-1", runId: "run-1" };
    const store = new InMemoryGoalStore();
    const trajectoryStore = new JsonFileTrajectoryStore(goals);
    const toolIds = ["write_file", "edit_file", "apply_patch", "read_file"];
    await store.save(withDiscoveredProfileTools(createGoal({
        ...currentProtocols, id: ref.goalId, runId: ref.runId, intent: "Review file changes",
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, promptBundleVersion: 1,
        profile: { id: "files", systemPrompt: "Edit files", instructions: [], toolIds },
    })));
    const calls: Parameters<BeginFileChange>[0][] = [];
    const beginFileChange: BeginFileChange = async input => {
        calls.push(input);
        const file = join(root, input.path);
        const before = await readFile(file, "utf8").then(digest, () => null);
        return async () => ({
            path: input.path, before, after: await readFile(file, "utf8").then(digest, () => null),
        });
    };
    // 最后一个目标的父目录已被前一操作创建为普通文件，真实触发逐文件落盘失败。
    const patch = [
        "--- a/mod.txt", "+++ b/mod.txt", "@@ -1 +1 @@", "-old", "+new",
        "--- a/old.txt", "+++ /dev/null", "@@ -1 +0,0 @@", "-remove",
        "--- /dev/null", "+++ b/created.txt", "@@ -0,0 +1 @@", "+created",
        "--- /dev/null", "+++ b/created.txt/blocked", "@@ -0,0 +1 @@", "+blocked",
    ].join("\n");
    const tool = (actionId: string, toolId: string, input: Record<string, string>): AgentDecision =>
        ({ kind: "tool_call", action: { actionId, toolId, input } });
    const decisions: AgentDecision[] = [
        tool("rewrite", "write_file", { path, content }),
        tool("replace", "edit_file", { path, oldString: "A", newString: "B" }),
        tool("fuzzy", "edit_file", { path, oldString: "B\nend", newString: "C\nend" }),
        tool("repeat", "edit_file", { path, oldString: "A", newString: "C" }),
        tool("patch", "apply_patch", { patch }),
        tool("read", "read_file", { path }),
        { kind: "complete", summary: "Finished", evidenceSequences: [] },
    ];
    const executor = new class extends BaseTestStepExecutor {
        async execute() { return decisions.shift()!; }
    }();
    const result = await new Runner({
        store, trajectoryStore, executor, toolPolicy: { evaluate: () => "allow" },
        toolRegistry: new InMemoryToolRegistry(createDefaultToolRegistrations(root, { beginFileChange })),
    }).run(ref);
    assert.equal(result.ok, true);
    assert.equal(result.state.status, "completed");
    const through = result.state.committedThroughSequence!;
    const { committed } = await new JsonFileTrajectoryStore(goals).readWithBoundary(ref, through);
    const results = committed.filter(event => event.eventType === "tool_finished");
    const first = digest(content);
    const second = digest(content.replace("A", "B"));
    const third = digest("manual\nC\r\nend\n");
    assert.deepEqual(results.map(event => event.fileChanges), [
        [{ path, before: first, after: first }],
        [{ path, before: first, after: second }],
        [{ path, before: second, after: third }],
        undefined,
        [
            { path: "mod.txt", before: digest("old\n"), after: digest("new\n") },
            { path: "old.txt", before: digest("remove\n"), after: null },
            { path: "created.txt", before: null, after: digest("created\n") },
        ],
        undefined,
    ]);
    assert.equal(results[4]!.payload.observation.kind, "failure");
    assert.equal(results[5]!.readOnly, true);
    assert.deepEqual(calls.map(c => c.expectedBeforeHash), [
        undefined, first, second, digest("old\n"), digest("remove\n"), null, null,
    ]);
    assert.deepEqual(calls.map(c => c.after), [
        content, content.replace("A", "B"), "manual\nC\r\nend\n", "new\n", null, "created\n", "blocked\n",
    ]);
    assert.ok(calls.every(c => c.goalId === ref.goalId && c.runId === ref.runId));
    const projector = new TrajectoryEventProjector({ previewLimit: 4096 });
    const documents = buildCommittedContextDocuments({ ...ref, committedThroughSequence: through, events: committed });
    assert.ok(documents.some(doc => doc.sourceEventIds.includes(results[0]!.eventId)));
    for (const view of [results.map(event => projector.project(event)), documents, await store.restore(ref.goalId)]) {
        assert.ok(!JSON.stringify(view).includes(first));
    }
    assert.throws(() => assertValidTrajectoryEventDraft({
        ...results[0]!, fileChanges: [{ path, before: first, after: "bad" }],
    }), TrajectoryProtocolError);
    assert.throws(() => assertValidTrajectoryEventDraft({
        ...results[5]!, fileChanges: results[0]!.fileChanges,
    }), TrajectoryProtocolError);
});

test("写入前后任一采集失败都不能让已授权的文件工具失败或重放", async t => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-unrecorded-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    for (const stage of ["before", "after"]) {
        const tool = new WriteFileTool(root, {
            beginFileChange: async () => {
                if (stage === "before") throw new Error("Cannot verify the baseline");
                return async () => { throw new Error("Cannot save the snapshot"); };
            },
        });
        let recorded = false;
        const result = await tool.execute({
            actionId: stage, input: { path: "file.txt", content: stage },
            context: { goalId: "g", runId: "r", recordFileChange: () => { recorded = true; } },
        });
        assert.equal(result.kind, "success");
        assert.equal(await readFile(join(root, "file.txt"), "utf8"), stage);
        assert.equal(recorded, false);
    }
});
