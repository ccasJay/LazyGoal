import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { DropOldestContextCompactor } from "../../context-budget/src/index";
import { ExecutionAbortedError } from "../../execution-control/src/index";
import type { LLMAdapter, LLMRequest } from "../../llm-core/src/index";
import { textResponse, toolCallResponse } from "../../llm-core/test/response-fixtures";
import { createModelExecutionBinding, LLMStepExecutor } from "../../model-execution/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { InMemoryGoalStore, JsonFileGoalStore, JsonFileTrajectoryStore } from "../../storage/src/index";
import { InMemoryToolRegistry } from "../../tool-core/src/index";
import { ApplyPatchTool, createDefaultToolRegistrations } from "../../tools/src/index";
import {
    assertValidTrajectoryEventDraft, createGoal, createStepExecutor, DEFAULT_GOAL_MODEL_SELECTION,
    GoalCoordinator, InlineScheduler, Runner, TrajectoryProtocolError, type JsonValue, type ToolPolicy,
} from "../src/index";
import { currentProtocols, InMemoryTrajectoryStore, withDiscoveredProfileTools } from "./current-fixtures";

const ref = { goalId: "patch-goal", runId: "patch-run" };
const path = "apps/goal-board/src/value.ts";
const before = "export function value(flag: boolean): number { return flag ? 1 : 0; }";
const after = before.replace("boolean)", "boolean = true)");
const malformed = ["*** Begin Patch", "*** Update File: " + path, "@@", "-" + before, "+" + after, "*** End Patc"].join("\n");
const corrected = ["--- a/" + path, "+++ b/" + path, "@@ -1 +1 @@", "-" + before, "+" + after].join("\n");

async function workspace(t: TestContext) {
    const dir = await realpath(await mkdtemp(join(tmpdir(), "patch-retry-")));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const root = join(dir, "workspace");
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), before + "\n");
    return { dir, root };
}

function goal() {
    return createGoal({
        ...currentProtocols, id: ref.goalId, runId: ref.runId, promptBundleVersion: 1, modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        intent: "Give value its default argument.", maxSteps: 12,
        profile: { id: "files", systemPrompt: "Update the file", instructions: [], toolIds: ["apply_patch", "edit_file", "read_file"] },
    });
}

test("new native calls after restart see the parse error, skip identical patches and can apply a corrected diff", async t => {
    const { dir, root } = await workspace(t);
    const calls = t.mock.method(ApplyPatchTool.prototype, "execute");
    const goals = join(dir, "goals");
    const history = join(dir, "trajectory");
    await new JsonFileGoalStore(goals).save(goal());
    const renderer = await createDefaultPromptBundleRenderer();
    const identity = { provider: "openai", endpoint: "https://offline.invalid/v1", model: "script", protocol: "openai-chat" } as const;
    const requests: LLMRequest[] = [];
    const replies = [
        ["system_find_tools", { query: "apply_patch" }],
        ["apply_patch", { patch: malformed.replace("= true", "= false") }],
        ["apply_patch", { patch: malformed }],
        ["apply_patch", { patch: malformed }],
        ["apply_patch", { patch: malformed }],
        ["apply_patch", { patch: corrected }],
    ] as const;
    const run = (stop: number) => {
        const trajectoryStore = new JsonFileTrajectoryStore(history);
        const adapter: LLMAdapter = {
            nativeConversationIdentity: identity,
            async generate(request) {
                if (requests.length === stop) throw new ExecutionAbortedError();
                const reply = replies[requests.length];
                requests.push(request);
                const response = reply === undefined ? textResponse("Applied.") : toolCallResponse({
                    callId: "call-" + requests.length, toolId: reply[0], argumentsJson: JSON.stringify(reply[1]),
                });
                return { ...response, continuation: { identity } };
            },
        };
        const binding = createModelExecutionBinding({
            generation: 1, selection: DEFAULT_GOAL_MODEL_SELECTION, trajectoryStore,
            decideAdapter: adapter, thinkAdapter: adapter,
        });
        return new Runner({
            workspaceRoot: root, store: new JsonFileGoalStore(goals), trajectoryStore,
            toolRegistry: new InMemoryToolRegistry(createDefaultToolRegistrations(root)),
            executor: new LLMStepExecutor({
                bindingProvider: { current: () => binding }, renderer, contextCompactor: new DropOldestContextCompactor(),
            }),
        }).runUntilBlocked(ref);
    };
    await assert.rejects(run(3), ExecutionAbortedError);
    assert.equal(calls.mock.callCount(), 2);
    assert.equal(await readFile(join(root, path), "utf8"), before + "\n");

    const result = await run(8);
    assert.equal(result.ok, true);
    assert.equal(result.state.status, "completed");
    assert.equal(calls.mock.callCount(), 3);
    assert.equal(await readFile(join(root, path), "utf8"), after + "\n");
    assert.match(JSON.stringify(requests.at(-1)), /unknown_coverage/);
    // 复核仍可看到最后的已提交结果，未重放补丁。
    const receipts = requests.slice(2, -1).map(request => {
        const message = request.messages.filter(message => message.role === "tool").at(-1);
        assert.equal(message?.toolId, "apply_patch");
        return JSON.parse(message.content);
    });
    assert.equal(new Set(receipts.map(receipt => receipt.actionId)).size, 5);
    assert.deepEqual(receipts.map(({ observation }) => observation.code ?? observation.kind), [
        "PATCH_PARSE_FAILED", "PATCH_PARSE_FAILED", "REPEATED_PATCH_BLOCKED", "REPEATED_PATCH_BLOCKED", "success",
    ]);
    for (const { observation } of receipts.slice(0, 4)) {
        assert.equal(observation.retryable, false);
        assert.match(observation.message, /unified diff.*Git diff/iu);
        assert.match(observation.message, /--- .+\n\+\+\+ .+\n@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@\n-.+\n\+.+/u);
    }
    assert.match(receipts[2].observation.message, /not executed.*PATCH_PARSE_FAILED/iu);
    const { committed } = await new JsonFileTrajectoryStore(history).readWithBoundary(ref, result.state.committedThroughSequence);
    const expected = [receipts[0].actionId, receipts[1].actionId, receipts[4].actionId];
    for (const type of ["tool_attempt_started", "tool_started", "tool_finished"]) {
        assert.deepEqual(committed.filter(event => event.eventType === type).map(event => event.actionId), expected);
    }
    const first = committed.find(event => event.eventType === "tool_finished")!;
    assert.ok(first.prewriteFailureKey);
    assert.ok(!JSON.stringify(requests).includes(first.prewriteFailureKey));
    assert.throws(() => assertValidTrajectoryEventDraft({ ...first, prewriteFailureKey: "invalid" }), TrajectoryProtocolError);
    assert.throws(() => assertValidTrajectoryEventDraft({
        ...first, payload: { ...first.payload, observation: { ...first.payload.observation, retryable: true } },
    }), TrajectoryProtocolError);
});

const patch = (text: string) => ({ toolId: "apply_patch", input: { patch: text } });

async function replay(root: string, actions: readonly {
    toolId: string; input: JsonValue; before?: () => Promise<void>;
}[], toolPolicy?: ToolPolicy) {
    const store = new InMemoryGoalStore();
    const trajectoryStore = new InMemoryTrajectoryStore();
    await store.save(withDiscoveredProfileTools(goal()));
    let index = 0;
    const executor = createStepExecutor(async () => {
        const next = actions[index++];
        if (next === undefined) return { kind: "complete", summary: "Checked.", evidenceSequences: [] };
        await next.before?.();
        return { kind: "tool_call", action: { actionId: "step-" + index, toolId: next.toolId, input: next.input } };
    });
    const toolRegistry = new InMemoryToolRegistry(createDefaultToolRegistrations(root));
    const runner = new Runner({
        workspaceRoot: root, store, trajectoryStore, executor, toolRegistry,
        ...(toolPolicy === undefined ? {} : { toolPolicy }),
    });
    const result = await runner.runUntilBlocked(ref);
    assert.equal(result.ok, true);
    return {
        state: result.state, events: trajectoryStore.events,
        coordinator: new GoalCoordinator({ store, trajectoryStore, toolRegistry, scheduler: new InlineScheduler(runner) }),
        started: trajectoryStore.events.filter(event => event.eventType === "tool_started").map(event => event.actionId),
        receipts: trajectoryStore.events.filter(event => event.eventType === "observation_recorded").map(event => event.payload.observation),
    };
}

test("read-only work keeps the guard, external updates and edits invalidate it, and an unverified target never blocks", async t => {
    const { root } = await workspace(t);
    const invalid = patch(malformed);
    const unidentified = patch("*** Begin Patch\n@@\n-old\n+new\n*** End Patch");
    const { state, started, receipts } = await replay(root, [
        invalid,
        { toolId: "read_file", input: { path } },
        invalid,
        { ...invalid, before: () => writeFile(join(root, path), "changed\n") },
        { toolId: "edit_file", input: { path, oldString: "changed", newString: "updated" } },
        invalid,
        unidentified,
        unidentified,
    ]);
    assert.equal(state.status, "completed");
    assert.deepEqual(started, ["step-1", "step-2", "step-4", "step-5", "step-6", "step-7", "step-8"]);
    assert.deepEqual(receipts.map(o => o.kind === "failure" ? o.code : o.kind), [
        "PATCH_PARSE_FAILED", "success", "REPEATED_PATCH_BLOCKED", "PATCH_PARSE_FAILED", "success",
        "PATCH_PARSE_FAILED", "PATCH_PARSE_FAILED", "PATCH_PARSE_FAILED",
    ]);
    assert.equal(await readFile(join(root, path), "utf8"), "updated\n");
});

test("an absent target is tied to its execution root and a continuation starts with fresh evidence", async t => {
    const { root } = await workspace(t);
    const { root: otherRoot } = await workspace(t);
    const store = new InMemoryGoalStore();
    const trajectoryStore = new InMemoryTrajectoryStore();
    await store.save(withDiscoveredProfileTools(goal()));
    const invalid = patch("*** Begin Patch\n*** Add File: new.txt\n+value");
    const call = (actionId: string) => ({ kind: "tool_call" as const, action: { actionId, ...invalid } });
    const complete = { kind: "complete" as const, summary: "Checked.", evidenceSequences: [] };
    const initial = new Runner({
        workspaceRoot: root, store, trajectoryStore, toolRegistry: new InMemoryToolRegistry(createDefaultToolRegistrations(root)),
        executor: createStepExecutor(({ goal }) => {
            if (goal.state.run.stepCount === 0) return call("first");
            throw new ExecutionAbortedError();
        }),
    });
    await assert.rejects(initial.runUntilBlocked(ref), ExecutionAbortedError);

    const toolRegistry = new InMemoryToolRegistry(createDefaultToolRegistrations(otherRoot));
    const runner = new Runner({
        workspaceRoot: otherRoot, store, trajectoryStore, toolRegistry,
        executor: createStepExecutor([call("new-root"), call("repeat"), complete, call("next-run"), complete]),
    });
    const resumed = await runner.runUntilBlocked(ref);
    assert.equal(resumed.ok, true);
    assert.equal(resumed.state.status, "completed");
    const coordinator = new GoalCoordinator({
        store, trajectoryStore, toolRegistry, scheduler: new InlineScheduler(runner), runIdGenerator: () => "next",
    });
    const next = await coordinator.continue(ref, "Try again in this Run.");
    assert.equal(next.ok, true);
    assert.deepEqual(trajectoryStore.events.filter(e => e.eventType === "tool_started").map(e => [e.runId, e.actionId]), [
        [ref.runId, "first"], [ref.runId, "new-root"], ["next", "next-run"],
    ]);
});

test("partial writes are not parse failures and identical retries follow ordinary patch preflight", async t => {
    const { root } = await workspace(t);
    const partial = patch([
        corrected, "--- /dev/null", "+++ b/new.txt", "@@ -0,0 +1 @@", "+created",
        "--- /dev/null", "+++ b/new.txt/blocked", "@@ -0,0 +1 @@", "+blocked",
    ].join("\n"));
    const { started, receipts } = await replay(root, [partial, partial]);
    assert.deepEqual(started, ["step-1", "step-2"]);
    assert.equal(receipts[0]?.kind, "failure");
    assert.equal(receipts[0].code, "WRITE_FAILED");
    assert.ok(receipts[0].details);
    assert.equal(receipts[1]?.kind, "failure");
    assert.equal(receipts[1].code, "HUNK_MATCH_FAILED");
    assert.equal(await readFile(join(root, path), "utf8"), after + "\n");
});

test("approval still comes first and the target is checked again when the user approves", async t => {
    const { root } = await workspace(t);
    const invalid = patch(malformed);
    const { state, started, events, coordinator } = await replay(root, [invalid, invalid, invalid], {
        evaluate: ({ action }) => action.actionId === "step-1" ? "allow" : "require_approval",
    });
    assert.equal(state.status, "waiting");
    assert.equal(state.pendingAction?.approvalKind, "tool");
    assert.deepEqual(started, ["step-1"]);
    const approve = (actionId: string) => coordinator.resume({ ref, action: { kind: "approve_action", actionId } });
    const second = await approve("step-2");
    assert.equal(second.ok, true);
    assert.equal(second.kind, "waiting");
    await writeFile(join(root, path), "changed while waiting\n");
    const third = await approve("step-3");
    assert.equal(third.ok, true);
    assert.equal(third.kind, "terminal");
    assert.deepEqual(events.filter(e => e.eventType === "tool_started").map(e => e.actionId), ["step-1", "step-3"]);
    assert.deepEqual(events.filter(e => e.eventType === "observation_recorded").map(e => {
        const o = e.payload.observation;
        return o.kind === "failure" ? o.code : o.kind;
    }), ["PATCH_PARSE_FAILED", "REPEATED_PATCH_BLOCKED", "PATCH_PARSE_FAILED"]);
});

test("a patch with unknown outcome waits for manual resolution and does not fabricate a receipt", async t => {
    const { root } = await workspace(t);
    const calls = t.mock.method(ApplyPatchTool.prototype, "execute");
    calls.mock.mockImplementationOnce(async () => { throw new Error("Outcome unavailable"); });
    const { state, started, receipts, coordinator, events } = await replay(root, [patch(malformed), patch(malformed)]);
    assert.equal(state.status, "waiting");
    assert.equal(state.pendingAction?.status, "outcome_unknown");
    assert.deepEqual(started, ["step-1"]);
    assert.deepEqual(receipts, []);
    const recoveryRef = state.pendingAction?.recoveryRef;
    assert.ok(recoveryRef);
    const resumed = await coordinator.resume({ ref, action: { kind: "retry_unknown_action", actionId: "step-1", recoveryRef } });
    assert.equal(resumed.ok, true);
    assert.equal(resumed.kind, "terminal");
    assert.equal(calls.mock.callCount(), 2);
    assert.deepEqual(events.filter(e => e.eventType === "tool_started").map(e => e.actionId), ["step-1", "step-1"]);
});
