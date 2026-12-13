import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createBrowserRunChangeRoutes, readBrowserGoalActivity } from "../../../packages/browser/src/index";
import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION, readTrajectoryAtSnapshot, Runner, type AgentDecision, type Goal, type JsonValue,
} from "../../../packages/runtime/src/index";
import { currentProtocols, withDiscoveredProfileTools } from "../../../packages/runtime/test/current-fixtures";
import { JsonFileGoalStore, JsonFileTrajectoryStore, runFileVersionsDirectory } from "../../../packages/storage/src/index";
import { InMemoryToolRegistry } from "../../../packages/tool-core/src/index";
import { createDefaultToolRegistrations } from "../../../packages/tools/src/index";
import { browserActivityPageBinding, browserRunChangeFileBinding, browserRunChangesBinding } from "../../../packages/web-contracts/src/index";
import { createProjectArtifactSummaryReader, listProjectGoals } from "../src/project-execution";
import { readProjectGoalFileRoot } from "../src/project-file-root";
import { createRunChangeRecorder, readRunFileVersion } from "../src/run-change-recorder";

const ref = { goalId: "review-goal", runId: "review-run" };
const base = "/api/goals/review-goal/runs/review-run/changes";
type Operation = { toolId: string; input: JsonValue; intervene?: () => Promise<void> };
const write = (path: string, content: string): Operation => ({ toolId: "write_file", input: { path, content } });
const patch = (text: string): Operation => ({ toolId: "apply_patch", input: { patch: text } });

async function fixture(t: TestContext) {
    const home = await realpath(await mkdtemp(join(tmpdir(), "lg-review-")));
    t.after(() => rm(home, { recursive: true, force: true }));
    const workspace = join(home, "project");
    const goalsRoot = join(home, "goals");
    await mkdir(workspace);
    const goals = new JsonFileGoalStore(goalsRoot);
    const trajectory = new JsonFileTrajectoryStore(goalsRoot);
    let mounted = true;
    const resolveRoot = (id: string) => readProjectGoalFileRoot(id, goals, home, async path => mounted && path === workspace);
    const recorder = createRunChangeRecorder(goalsRoot, workspace, resolveRoot);
    const routes = createBrowserRunChangeRoutes(goals, trajectory, resolveRoot,
        (goalId, runId, path, digest) => readRunFileVersion(goalsRoot, goalId, runId, path, digest));
    const run = async (operations: Operation[], capture = true) => {
        const toolIds = [...new Set(operations.map(op => op.toolId))];
        const goal = withDiscoveredProfileTools(createGoal({
            ...currentProtocols, id: ref.goalId, runId: ref.runId, modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
            intent: "Review the file operations", promptBundleVersion: 1,
            profile: { id: "test", systemPrompt: "Use local files.", instructions: [], toolIds },
        }));
        const saved: Goal = { ...goal, definition: { ...goal.definition, triggerContext: {
            triggerId: "trigger", authorization: { toolIds, workspace: {
                mode: "shared", projectRoot: workspace, executionRoot: workspace,
            } },
        } } };
        await goals.save(saved);
        let index = 0;
        const runner = new Runner({
            store: goals, trajectoryStore: trajectory,
            toolRegistry: new InMemoryToolRegistry(createDefaultToolRegistrations(workspace,
                capture ? { beginFileChange: recorder } : {})),
            toolPolicy: { evaluate: () => "allow" },
            executor: {
                async decide() {
                    const next = operations[index++];
                    await next?.intervene?.();
                    const decision: AgentDecision = next ? {
                        kind: "tool_call", action: { actionId: "file-" + index, toolId: next.toolId, input: next.input },
                    } : { kind: "complete", summary: "Finished", evidenceSequences: [] };
                    return { kind: "decision", decision };
                },
                async think() { throw new Error("Unexpected think"); },
            },
        });
        const result = await runner.run(ref);
        assert.ok(result.ok);
        const current = await goals.restore(ref.goalId);
        assert.equal(current?.state.run.status, "completed");
        const through = current.state.run.committedThroughSequence;
        const list = () => routes.request(base + "?through=" + through);
        const detail = (path: string) => routes.request(base + "/file?through=" + through + "&path=" + encodeURIComponent(path));
        const file = async (path: string) => {
            const result = browserRunChangeFileBinding.read(await (await detail(path)).json(), "reject");
            assert.ok(result.ok);
            return result.data;
        };
        const response = await list();
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("Cache-Control"), "no-store");
        const review = browserRunChangesBinding.read(await response.json(), "reject");
        assert.ok(review.ok);
        const activity = async () => {
            let reads = 0;
            const result = await readBrowserGoalActivity(ref.goalId, { limit: 1 }, goals, query => {
                reads++;
                return readTrajectoryAtSnapshot(goals, trajectory, query);
            });
            assert.ok(result.ok);
            assert.equal(reads, 1);
            const page = browserActivityPageBinding.read(result.page, "reject");
            assert.ok(page.ok);
            assert.equal(page.data.runs[0]?.committedThroughSequence, through);
            return page.data.runs[0]!;
        };
        return { list, detail, file, activity, through, ...review.data };
    };
    return { workspace, run, goalsRoot, routes, goals, trajectory, unmount() { mounted = false; } };
}

test("review binds the first and last verified file versions, not Git or the later disk", async t => {
    const { workspace, run, routes, goalsRoot, unmount } = await fixture(t);
    const prior = "manual edit\noriginal\n";
    await writeFile(join(workspace, "app.ts"), prior);
    const review = await run([
        { toolId: "edit_file", input: { path: "app.ts", oldString: "original", newString: "edited" } },
        write("app.ts", "manual edit\nnew\n"),
        write("empty.ts", ""),
    ]);
    assert.equal(review.status, "complete");
    assert.deepEqual(review.files, [{ path: "app.ts", kind: "modified" }, { path: "empty.ts", kind: "created" }]);
    await writeFile(join(workspace, "app.ts"), "unrelated later edit");
    assert.deepEqual((await review.activity()).netChanges, { status: "complete", fileCount: 2 });
    const body = await review.file("app.ts");
    assert.equal(body.before, prior);
    assert.equal(body.after, "manual edit\nnew\n");
    const empty = await review.file("empty.ts");
    assert.equal(empty.before, null);
    assert.equal(empty.after, "");
    assert.equal((await review.detail("unrelated.ts")).status, 404);
    assert.equal((await review.detail("../outside")).status, 400);
    assert.equal((await review.detail(".env")).status, 403);
    assert.equal((await routes.request(base + "?through=0")).status, 409);
    assert.equal((await routes.request(base.replace("review-run", "unknown") + "?through=0")).status, 404);
    assert.equal((await routes.request(base + "?through=0&root=/")).status, 400);
    const versions = runFileVersionsDirectory(goalsRoot, ref.goalId, ref.runId);
    await writeFile(join(versions, createHash("sha256").update(prior).digest("hex") + ".txt"), "corrupt");
    assert.equal((await review.detail("app.ts")).status, 503);
    unmount();
    assert.equal((await review.list()).status, 403);
});

test("same-content, reverted edits and idempotent replay have zero net file changes", async t => {
    const { workspace, run } = await fixture(t);
    await writeFile(join(workspace, "a"), "original");
    const edit = { toolId: "edit_file", input: { path: "a", oldString: "original", newString: "temporary" } };
    const review = await run([write("a", "original"), edit, edit, write("a", "original")]);
    assert.equal(review.status, "complete");
    assert.deepEqual(review.files, []);
    const activity = await review.activity();
    assert.deepEqual(activity.artifactPaths, ["a"]);
    assert.deepEqual(activity.netChanges, { status: "complete", fileCount: 0 });
});

test("a deleted file is counted and reviewable even when there are no artifacts to open", async t => {
    const { workspace, run } = await fixture(t);
    await writeFile(join(workspace, "gone.txt"), "old\n");
    const review = await run([
        patch("diff --git a/gone.txt b/gone.txt\ndeleted file mode 100644\n--- a/gone.txt\n+++ /dev/null\n@@ -1 +0,0 @@\n-old\n"),
    ]);
    const activity = await review.activity();
    assert.equal(activity.artifactPaths, undefined);
    assert.deepEqual(activity.netChanges, { status: "complete", fileCount: 1 });
    assert.deepEqual(review.files, [{ path: "gone.txt", kind: "deleted" }]);
    const file = await review.file("gone.txt");
    assert.equal(file.before, "old\n");
    assert.equal(file.after, null);
});

test("deletion and a partially applied failed patch remain visible", async t => {
    const { workspace, run } = await fixture(t);
    await writeFile(join(workspace, "gone.txt"), "old\n");
    const add = (path: string) => `diff --git a/${path} b/${path}\nnew file mode 100644\n--- /dev/null\n+++ b/${path}\n@@ -0,0 +1 @@\n+saved\n`;
    const review = await run([
        patch("diff --git a/gone.txt b/gone.txt\ndeleted file mode 100644\n--- a/gone.txt\n+++ /dev/null\n@@ -1 +0,0 @@\n-old\n"),
        patch(add("saved.txt") + add("saved.txt/nested.txt")),
    ]);
    assert.equal(review.status, "partial");
    assert.deepEqual((await review.activity()).netChanges, { status: "partial", fileCount: 2 });
    assert.deepEqual(review.files, [{ path: "gone.txt", kind: "deleted" }, { path: "saved.txt", kind: "created" }]);
    assert.equal((await review.file("gone.txt")).before, "old\n");
    assert.equal((await review.file("gone.txt")).after, null);
    assert.equal((await review.file("saved.txt")).after, "saved\n");
});

test("intervening writes break the chain; protected, oversized and linked files cannot yield a diff", async t => {
    const { workspace, run } = await fixture(t);
    await symlink(join(workspace, "app.ts"), join(workspace, "linked.ts"));
    const review = await run([
        write("app.ts", "first"),
        { ...write("app.ts", "second"), intervene: () => writeFile(join(workspace, "app.ts"), "external") },
        write(".env", "synthetic"), write("large", "x".repeat(262145)), write("linked.ts", "linked"),
    ]);
    assert.notEqual(review.status, "complete");
    assert.ok(review.reasons.includes("discontinuous"));
    assert.ok(review.reasons.includes("missing_evidence"));
    assert.ok(review.files.every(item => item.kind === "unavailable" && item.path !== ".env"));
    assert.equal((await review.detail("app.ts")).status, 404);
    assert.equal(await readFile(join(workspace, ".env"), "utf8"), "synthetic");
});

test("a historical receipt without captured versions never falls back to the current disk", async t => {
    const { run } = await fixture(t);
    const review = await run([write("note", "historical")], false);
    assert.equal(review.status, "unavailable");
    assert.deepEqual((await review.activity()).netChanges, { status: "unavailable" });
    assert.deepEqual(review.files, [{ path: "note", kind: "unavailable" }]);
    assert.equal((await review.detail("note")).status, 404);
});

test("a completed Run cannot claim a write whose final observation was excluded", async t => {
    const { run, goals, trajectory } = await fixture(t);
    const review = await run([write("file.ts", "const x = 1;")]);
    assert.equal(review.status, "complete");
    const saved = await goals.restore(ref.goalId);
    assert.ok(saved);
    const { committed } = await trajectory.readWithBoundary(ref, review.committedThroughSequence);
    const observed = committed.find(event => event.eventType === "observation_recorded");
    assert.ok(observed);
    await goals.save({ ...saved, state: { ...saved.state,
        run: { ...saved.state.run, excludedFactSequences: [observed.sequence] },
    } });
    const result = browserRunChangesBinding.read(await (await review.list()).json(), "reject");
    assert.ok(result.ok);
    assert.equal(result.data.status, "unavailable");
    assert.deepEqual((await review.activity()).netChanges, { status: "unavailable" });
    assert.ok(result.data.reasons.includes("unconfirmed"));
    assert.deepEqual(result.data.files, []);
    assert.equal((await review.detail("file.ts")).status, 404);
});

test("a missing range or an earlier Activity cursor cannot prove an empty completed Run", async t => {
    const { run, goals, trajectory } = await fixture(t);
    const review = await run([write("note", "recorded")]);
    const saved = await goals.restore(ref.goalId);
    assert.ok(saved);
    const { committed } = await readTrajectoryAtSnapshot(goals, trajectory, ref);
    const terminalOnly = await readBrowserGoalActivity(ref.goalId, {}, goals, async () => ({
        committed: committed.filter(event => event.eventType === "run_completed"), uncommittedTail: [],
    }));
    assert.ok(terminalOnly.ok);
    assert.deepEqual(terminalOnly.page.runs[0]?.netChanges, { status: "unavailable" });

    const earlier: Goal = { ...saved, state: { ...saved.state, messages: [],
        run: { ...saved.state.run, status: "running", committedThroughSequence: review.through - 1 },
    } };
    const active = await readBrowserGoalActivity(ref.goalId, { limit: 1 }, { restore: async () => earlier },
        async () => ({ committed: committed.slice(0, -1), uncommittedTail: [] }));
    assert.ok(active.ok && active.page.beforeCursor);
    assert.equal(active.page.runs[0]?.netChanges, undefined);
    const older = await readBrowserGoalActivity(ref.goalId, { before: active.page.beforeCursor, limit: 1 }, goals,
        query => readTrajectoryAtSnapshot(goals, trajectory, query));
    assert.ok(older.ok);
    assert.equal(older.page.runs[0]?.status, "completed");
    assert.equal(older.page.runs[0]?.netChanges, undefined);
});

test("the project overview summarizes committed file operations without presenting a complete diff", async t => {
    const { run, goals, trajectory } = await fixture(t);
    await run([write("one.md", "one"), write("two.md", "two"), write("three.md", "three"), write("four.md", "four")]);
    let reads = 0;
    const recentArtifacts = createProjectArtifactSummaryReader({
        readWithBoundary: (query, through) => {
            reads++;
            return trajectory.readWithBoundary(query, through);
        },
    });
    const triggers = { workerRecovery: () => undefined, queueRecord: () => undefined };
    const scheduler = { assignments: () => [] };
    const read = () => listProjectGoals(goals, triggers, scheduler, recentArtifacts);
    const [first, concurrent] = await Promise.all([read(), read()]);
    assert.deepEqual(first, concurrent);
    assert.equal(reads, 1, "concurrent lists share the committed Run's projection");
    const [summary] = first.goals;
    assert.ok(summary);
    assert.equal(summary.runId, ref.runId);
    assert.equal(summary.runStatus, "completed");
    assert.deepEqual(summary.recentArtifactPaths, ["two.md", "three.md", "four.md"]);
    assert.equal(summary.waitingFor, undefined);
    assert.ok(Number.isFinite(Date.parse(summary.updatedAt)));
    const saved = await goals.restore(ref.goalId);
    assert.ok(saved);
    const committed = await trajectory.read(ref);
    const lastFileResult = committed.find(event => event.payload.type === "tool_finished"
        && event.payload.observation.kind === "success"
        && JSON.stringify(event.payload.observation.output).includes("four.md"));
    assert.ok(lastFileResult);
    const nextRun = {
        ...saved.state.run, id: "verification-only", committedThroughSequence: 0, excludedFactSequences: [],
    };
    const newer = { ...saved, state: {
        ...saved.state,
        run: nextRun,
        completedRuns: [{
            runId: ref.runId,
            status: "completed" as const,
            stepCount: saved.state.run.stepCount,
            committedThroughSequence: saved.state.run.committedThroughSequence ?? 0,
            excludedFactSequences: [lastFileResult.sequence],
            messageRange: { start: 0, end: saved.state.messages.length },
        }],
    } };
    assert.deepEqual(await recentArtifacts(newer), ["one.md", "two.md", "three.md"]);
    assert.equal(reads, 2, "an unmodified committed watermark with a new exclusion is not cached as the prior projection");
    await goals.setArchived(ref.goalId, true);
    const [archived] = (await read()).goals;
    assert.ok(archived);
    assert.equal(archived.recentArtifactPaths, undefined);
});
