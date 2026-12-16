import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createBrowserGoalArchitectureRoutes, createBrowserGoalFiles, type GoalFileRoot } from "../../../packages/browser/src/index";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION } from "../../../packages/runtime/src/index";
import { currentProtocols } from "../../../packages/runtime/test/current-fixtures";
import { browserArchitectureGraphBinding, browserArchitectureReferencePreviewBinding } from "../../../packages/web-contracts/src/index";
import { createArchitectureAccess } from "../src/architecture-access";

const MiB = 1024 * 1024;
const goalId = "source-budget";
const runId = "architecture-read";
const graphPath = `/goals/${goalId}/architecture`;
const main = "src/budget.ts";
const dependency = "src/value.ts";
const statement = 'import { value } from "./value";\nexport const result = value;\n\n\n\n\n';

function paddedSource(size: number, prefix = statement): string {
    return prefix + "/*" + " ".repeat(size - Buffer.byteLength(prefix) - 4) + "*/";
}

async function readGraph(response: Response) {
    assert.equal(response.status, 200);
    const decoded = browserArchitectureGraphBinding.read(await response.json(), "reject");
    if (!decoded.ok) assert.fail(JSON.stringify(decoded.issues));
    return decoded.data;
}

async function fixture(t: TestContext) {
    const temp = await realpath(await mkdtemp(join(tmpdir(), "lg-architecture-source-budget-")));
    t.after(() => rm(temp, { recursive: true, force: true }));
    const root = join(temp, "project");
    const workspaceDataDirectory = join(temp, "data");
    await mkdir(join(root, "src"), { recursive: true });
    const seed = createGoal({
        ...currentProtocols, id: goalId, runId, intent: "Read architecture", promptBundleVersion: 1,
        profile: { id: "test", systemPrompt: "", instructions: [], toolIds: ["read_architecture"] },
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
    });
    const goal = { ...seed, definition: { ...seed.definition, triggerContext: {
        triggerId: "test-trigger", authorization: {
            toolIds: ["read_architecture"],
            workspace: { mode: "shared" as const, projectRoot: root, executionRoot: root },
        },
    } } };
    const goals = { restore: async (id: string) => id === goalId ? goal : undefined };
    const boundRoot = async (): Promise<GoalFileRoot> => ({ ok: true, root });
    const routes = (goalFileRoot = boundRoot) => createBrowserGoalArchitectureRoutes(goals, { workspaceDataDirectory, goalFileRoot });
    const query = (goalFileRoot = boundRoot) => createArchitectureAccess(root, workspaceDataDirectory, goals, goalFileRoot);
    return { root, boundRoot, routes, query };
}

test("a 1 MiB source is analyzed and can cite its import; the editor limit and single-file error stay separate", async t => {
    const { root, boundRoot, routes, query } = await fixture(t);
    await writeFile(join(root, dependency), "export const value = 1;\n");
    await writeFile(join(root, main), paddedSource(MiB));
    const api = routes();
    const graph = await readGraph(await api.request(graphPath));
    assert.ok(graph.contextRevision);
    assert.ok(graph.files.some(({ path }) => path === main));
    assert.deepEqual(graph.dependencies, [{ from: main, to: dependency }]);
    const referenceUrl = graphPath + "/reference?" + new URLSearchParams({ from: main, to: dependency });
    const reference = await api.request(referenceUrl);
    assert.equal(reference.status, 200);
    const previewBody = browserArchitectureReferencePreviewBinding.read(await reference.json(), "reject");
    if (!previewBody.ok) assert.fail(JSON.stringify(previewBody.issues));
    assert.equal(previewBody.data.lines[0], 'import { value } from "./value";');

    const file = `/goals/${goalId}/files/text?path=${encodeURIComponent(main)}`;
    const editor = createBrowserGoalFiles(boundRoot).routes;
    const preview = await editor.request(file);
    assert.equal(preview.status, 413);
    assert.deepEqual(await preview.json(), { error: "file_too_large" });
    const tool = query();
    const ready = await tool({ goalId, runId }, { view: "overview" });
    assert.equal(ready.kind, "success");

    await writeFile(join(root, main), paddedSource(MiB + 1));
    for (const url of [graphPath, referenceUrl]) {
        const tooLarge = await api.request(url);
        assert.equal(tooLarge.status, 413);
        assert.deepEqual(await tooLarge.json(), { error: "architecture_source_too_large", path: main });
    }
    assert.equal((await api.request(graphPath + "/source-revision")).status, 200);
    const oversized = await tool({ goalId, runId }, { view: "overview" });
    assert.deepEqual(oversized, {
        kind: "failure", code: "ARCHITECTURE_SOURCE_TOO_LARGE", retryable: false,
        message: `Source file ${main} exceeds the 1 MiB architecture limit.`,
    });

    const editorMax = 256 * 1024;
    await writeFile(join(root, main), paddedSource(editorMax));
    assert.equal((await editor.request(file)).status, 200);
    await writeFile(join(root, main), paddedSource(editorMax + 1));
    assert.equal((await editor.request(file)).status, 413);
    assert.equal((await api.request(graphPath)).status, 200);
});

test("exactly 24 MiB is accepted; one more byte produces only the aggregate error", async t => {
    const { root, routes, query } = await fixture(t);
    // Multibyte padding makes this a byte boundary, not a JavaScript string-length boundary.
    const source = "/*" + "é".repeat((MiB - 4) / 2) + "*/";
    assert.equal(Buffer.byteLength(source), MiB);
    await Promise.all(Array.from({ length: 24 }, (_, i) => writeFile(join(root, "src", `component-${i}.ts`), source)));
    const api = routes();
    const atLimit = await readGraph(await api.request(graphPath));
    assert.equal(atLimit.files.length, 24);
    await writeFile(join(root, "src", "z-extra.ts"), " ");
    const overLimit = await api.request(graphPath);
    assert.equal(overLimit.status, 413);
    assert.deepEqual(await overLimit.json(), { error: "architecture_scan_limit" });
    assert.equal((await api.request(graphPath + "/source-revision")).status, 200);
    assert.deepEqual(await query()({ goalId, runId }, { view: "overview" }), {
        kind: "failure", code: "ARCHITECTURE_SCAN_LIMIT", retryable: false,
        message: "The execution directory exceeds the total architecture scan budget.",
    });
});

test("no oversized source path survives a changed or unavailable Goal execution folder", async t => {
    const { root, boundRoot, routes, query } = await fixture(t);
    await writeFile(join(root, main), paddedSource(MiB + 1));
    function detachedOnRecheck() {
        let count = 0;
        return async (): Promise<GoalFileRoot> => ++count === 1 ? boundRoot() : { ok: false, error: "goal_root_unmounted" };
    }
    const denied = await routes(detachedOnRecheck()).request(graphPath);
    assert.equal(denied.status, 503);
    assert.deepEqual(await denied.json(), { error: "architecture_unavailable" });
    const deniedTool = await query(detachedOnRecheck())({ goalId, runId }, { view: "overview" });
    assert.equal(deniedTool.kind, "failure");
    assert.equal(deniedTool.code, "ARCHITECTURE_UNAVAILABLE");
    assert.doesNotMatch(deniedTool.message, /budget\.ts/);
});

test("architecture still rejects non-text source within its independent budget", async t => {
    const { root, routes } = await fixture(t);
    // An accidentally saved binary placeholder must not be interpreted as TypeScript.
    await writeFile(join(root, main), Buffer.from([0x00, 0x01]));
    const response = await routes().request(graphPath);
    assert.equal(response.status, 415);
    assert.deepEqual(await response.json(), { error: "file_not_text" });
});
