import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createBrowserGoalVerificationRoutes } from "../../../packages/browser/src/index";
import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION, GoalCoordinator, Runner, type AgentDecision, type JsonValue,
} from "../../../packages/runtime/src/index";
import { currentProtocols, withDiscoveredProfileTools } from "../../../packages/runtime/test/current-fixtures";
import { JsonFileGoalStore, JsonFileTrajectoryStore } from "../../../packages/storage/src/index";
import { InMemoryToolRegistry } from "../../../packages/tool-core/src/index";
import { createDefaultToolRegistrations } from "../../../packages/tools/src/index";
import { browserGoalVerificationBinding } from "../../../packages/web-contracts/src/index";

const goalId = "verify-two-modules";
const board = "apps/goal-board";
const runtime = "packages/runtime";
const boardTest = `${board}/test/value.test.mjs`;
const runtimeTest = `${runtime}/test/value.test.mjs`;
const source = (value: number) => `export function value() { return ${value}; }\n`;
const testSource = "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n"
    + "import { value } from '../value.mjs';\ntest('returns one', () => assert.equal(value(), 1));\n";

test("real committed test receipts distinguish no run, partial coverage, failure, and refreshed verification", { timeout: 40_000 }, async t => {
    // The child process is an independent test invocation, not a worker of node --test.
    const testContext = process.env.NODE_TEST_CONTEXT;
    delete process.env.NODE_TEST_CONTEXT;
    t.after(() => {
        if (testContext !== undefined) process.env.NODE_TEST_CONTEXT = testContext;
    });
    const root = await realpath(await mkdtemp(join(tmpdir(), "lg-goal-verification-")));
    t.after(() => rm(root, { recursive: true, force: true }));
    const workspace = join(root, "workspace");
    const data = join(root, "goals");
    for (const scope of [board, runtime]) {
        await mkdir(join(workspace, scope, "test"), { recursive: true });
        await writeFile(join(workspace, scope, "value.mjs"), source(scope === board ? 0 : 1));
        await writeFile(join(workspace, scope, "test", "value.test.mjs"), testSource);
    }
    const goals = new JsonFileGoalStore(data);
    const trajectory = new JsonFileTrajectoryStore(data);
    const tools = ["write_file", "bash"];
    const goal = withDiscoveredProfileTools(createGoal({
        ...currentProtocols, id: goalId, runId: "run-1", modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        intent: `让 ${board} 的 value 函数支持省略参数。别动 ${runtime} 的同名函数。用 node --test 跑两个模块的测试。`,
        promptBundleVersion: 1, profile: { id: "test", systemPrompt: "Use local fixture files.", instructions: [], toolIds: tools },
    }));
    await goals.save(goal);
    let actions: AgentDecision[] = [];
    const runner = new Runner({
        store: goals, trajectoryStore: trajectory,
        toolRegistry: new InMemoryToolRegistry(createDefaultToolRegistrations(workspace)),
        toolPolicy: { evaluate: () => "allow" },
        executor: {
            async decide() {
                return {
                    kind: "decision",
                    decision: actions.shift() ?? { kind: "complete", summary: "The tests all passed.", evidenceSequences: [] },
                };
            },
            async think() { throw new Error("No Think in fixture"); },
        },
    });
    let runNumber = 1;
    const coordinator = new GoalCoordinator({
        store: goals, trajectoryStore: trajectory, scheduler: { schedule: ref => runner.run(ref) },
        runIdGenerator: () => `run-${runNumber}`,
    });
    const run = async (toolId: string, input: JsonValue) => {
        actions = [{ kind: "tool_call", action: { actionId: `call-${runNumber}`, toolId, input } }];
        const result = await runner.run({ goalId, runId: `run-${runNumber}` });
        assert.ok(result.ok, JSON.stringify(result));
        assert.equal(result.state.status, "completed", "Run lifecycle is not a positive acceptance fact");
    };
    const next = async () => {
        const earlier = runNumber++;
        const result = await coordinator.commitContinuation({ goalId, runId: `run-${earlier}` },
            "继续补验原要求。", `verify-${runNumber}`);
        assert.ok(result.ok, JSON.stringify(result));
    };
    const read = async (skip?: { runId: string; sequence?: number }) => {
        const stored = new JsonFileTrajectoryStore(data);
        const routes = createBrowserGoalVerificationRoutes(new JsonFileGoalStore(data), {
            async readWithBoundary(query, through) {
                if (skip?.runId === query.runId && skip.sequence === undefined) throw new Error("Fixture unavailable");
                const result = await stored.readWithBoundary(query, through);
                if (skip?.runId !== query.runId) return result;
                const tail = result.committed.filter(event => event.sequence === skip.sequence);
                return {
                    committed: result.committed.filter(event => event.sequence !== skip.sequence),
                    uncommittedTail: [...tail, ...result.uncommittedTail],
                };
            },
        }, async () => ({ ok: true, root: workspace }));
        const result = await routes.request(`/api/goals/${goalId}/verification`);
        assert.equal(result.status, 200);
        const decoded = browserGoalVerificationBinding.read(await result.json(), "reject");
        assert.ok(decoded.ok, JSON.stringify(decoded));
        return decoded.data;
    };
    await run("write_file", { path: `${board}/value.mjs`, content: source(1) });
    const noExecution = await read();
    assert.equal(noExecution.requirements[0]?.reason, "not_run");
    assert.equal(noExecution.requirements[0]?.status, "unverified");
    assert.deepEqual(noExecution.evidence, []);

    await next();
    await run("bash", { command: `node --test ${boardTest}` });
    const partial = await read();
    assert.equal(partial.requirements[0]?.reason, "partial_scope", JSON.stringify(partial));
    assert.deepEqual(partial.requirements[0]?.unverifiedScopes, [runtime]);
    assert.equal(partial.evidence[0]?.counts?.passed, 1);
    assert.equal(partial.evidence[0]?.runNumber, 2);

    await next();
    const command = `node --test ${boardTest} ${runtimeTest}`;
    await run("bash", { command });
    const verified = await read();
    assert.equal(verified.requirements[0]?.status, "passed");
    assert.equal(verified.evidence[0]?.runNumber, 3);
    assert.equal(verified.evidence[0]?.exitCode, 0);
    assert.equal(verified.evidence[0]?.counts?.passed, 2);
    assert.equal(verified.evidence[0]?.current, true);
    assert.deepEqual(verified.evidence.map(({ runNumber }) => runNumber), [3, 2]);
    const current = verified.evidence[0]!;
    const uncommitted = await read({ runId: current.runId, sequence: current.sequence });
    assert.equal(uncommitted.requirements[0]?.status, "unverified", "a raw tool_finished cannot replace its committed observation");
    assert.deepEqual(uncommitted.evidence.map(e => e.runNumber), [2]);
    const unreadable = await read({ runId: current.runId });
    assert.equal(unreadable.requirements[0]?.reason, "history_partial", "an unreadable later Run cannot make older coverage sufficient");
    assert.equal(unreadable.historyPartial, true);

    await writeFile(join(workspace, runtime, "value.mjs"), source(2));
    const stale = await read();
    assert.equal(stale.requirements[0]?.status, "unverified");
    assert.equal(stale.requirements[0]?.reason, "workspace_changed");
    assert.deepEqual(stale.evidence.map(e => e.current), [false, false]);
    assert.deepEqual(stale.evidence[0]?.counts, verified.evidence[0]?.counts, "historical facts do not change");

    await next();
    await run("bash", { command });
    const failed = await read();
    assert.equal(failed.requirements[0]?.status, "failed");
    assert.equal(failed.evidence[0]?.exitCode, 1);
    assert.equal(failed.evidence[0]?.counts?.failed, 1);

    await writeFile(join(workspace, runtime, "value.mjs"), source(1));
    await next();
    await run("bash", { command });
    const repaired = await read();
    assert.equal(repaired.requirements[0]?.status, "passed");
    assert.equal(repaired.evidence[0]?.runNumber, 5);
    assert.deepEqual(repaired.evidence.map(e => e.counts?.failed), [0, 1, 0, 0]);
    const provenAgain = await read({ runId: "run-4" });
    assert.equal(provenAgain.historyPartial, true);
    assert.equal(provenAgain.requirements[0]?.status, "passed", "fresh complete evidence after a history gap remains usable");
});
