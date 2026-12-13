import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import type { LLMAdapter, LLMRequest } from "../../llm-core/src/index";
import { blockResponse, textResponse } from "../../llm-core/test/response-fixtures";
import { ExecutionAbortedError } from "../../execution-control/src/index";
import {
    createGoal, DEFAULT_GOAL_MODEL_SELECTION, GoalCoordinator, IndexedContextLookupService, InlineScheduler, Runner,
    type ContextLookupPort, type ContextLookupResult,
} from "../../runtime/src/index";
import { JsonFileGoalStore, JsonFileTrajectoryStore } from "../../storage/src/index";
import { createToolRegistration, InMemoryToolRegistry } from "../../tool-core/src/index";
import { ReadFileTool } from "../../tools/src/index";
import { TrajectoryModelContextAssembler } from "../../model-context/src/index";
import { createDefaultPromptBundleRenderer } from "../../prompt-bundle/src/index";
import { createDefaultModelContextBudgetPolicy, DropOldestContextCompactor } from "../../context-budget/src/index";
import { currentProtocols } from "../../runtime/test/current-fixtures";
import { LLMStepExecutor } from "../src/index";

const ref = { goalId: "history-goal", runId: "history-run" };
const identity = {
    provider: "openai-compatible" as const,
    endpoint: "https://fixture.invalid/v1",
    model: "offline-history-fixture",
    protocol: "openai-chat" as const,
};
const renderer = await createDefaultPromptBundleRenderer();

function tool(callId: string, toolId: string, args: object) {
    return {
        ...blockResponse({ type: "tool_call", callId, toolId, argumentsJson: JSON.stringify(args) }),
        continuation: { identity },
    };
}
function lookup(callId: string, request: object) {
    return tool(callId, "system_context_lookup", { request });
}
function resultMessage(request: LLMRequest, callId: string) {
    const message = request.messages.find(message => message.role === "tool" && message.callId === callId);
    assert.ok(message?.role === "tool", "model received its settled result");
    return JSON.parse(message.content);
}

async function fixture(t: TestContext) {
    const dir = await realpath(await mkdtemp(join(tmpdir(), "lg-history-navigation-")));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const root = join(dir, "workspace");
    await mkdir(root);
    const goals = join(dir, "goals");
    const { store } = openStores();
    const goal = createGoal({
        ...currentProtocols,
        id: ref.goalId, runId: ref.runId, modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        intent: "Inspect the requirements and report the implementation notes.",
        promptBundleVersion: 1,
        profile: { id: "test", systemPrompt: "test", instructions: [], toolIds: ["read_file"] },
        maxSteps: 16,
    });
    await store.save({ ...goal, state: { ...goal.state, run: { ...goal.state.run, exposedToolIds: ["read_file"] } } });
    function openStores() {
        return { store: new JsonFileGoalStore(goals), trajectoryStore: new JsonFileTrajectoryStore(goals) };
    }
    function newRunner(
        stores: ReturnType<typeof openStores>,
        generate: LLMAdapter["generate"],
        options: { readonly port?: ContextLookupPort; readonly shouldCompact?: () => boolean } = {},
    ) {
        return new Runner({
            ...stores,
            workspaceRoot: root,
            toolRegistry: new InMemoryToolRegistry([createToolRegistration(new ReadFileTool(root))]),
            contextLookupPort: options.port ?? new IndexedContextLookupService({ trajectoryStore: stores.trajectoryStore }),
            executor: new LLMStepExecutor({
                adapter: { nativeConversationIdentity: identity, async generate(request) {
                    try { return await generate(request); }
                    catch (error) {
                        if (!(error instanceof ExecutionAbortedError)) t.diagnostic(String((error as Error).stack ?? error));
                        throw error;
                    }
                } }, renderer,
                contextCompactor: new DropOldestContextCompactor(),
                trajectoryContextAssembler: new TrajectoryModelContextAssembler({
                    trajectoryStore: stores.trajectoryStore,
                    policy: createDefaultModelContextBudgetPolicy(),
                }),
            }),
            ...(options.shouldCompact === undefined ? {} : {
                contextCompaction: {
                    readOccupancy: async () => ({
                        occupiedTokens: options.shouldCompact!() ? 90_000 : 1,
                        capacityTokens: 100_000, thresholdPercent: 80,
                    }),
                    compact: async () => "Read the notes and preserve the committed result reference.",
                },
            }),
        });
    }
    return { root, openStores, newRunner };
}

test("Decide recovers a paged read observation after compaction and reopens without a second lookup", async t => {
    const { root, openStores, newRunner } = await fixture(t);
    const marker = "the reference evidence is in this line";
    const text = "A".repeat(10_000) + "\n" + marker + "\n" + "B".repeat(10_000) + "\n";
    await writeFile(join(root, "notes.txt"), text);
    const stores = openStores();
    let compact = false;
    let sourceRef = "";
    let sequence = 0;
    let call = 0;
    const interrupted = new AbortController();
    const first = newRunner(stores, async request => {
        switch (++call) {
            case 1: return tool("read-notes", "read_file", { path: "./notes.txt", maxChars: 26_000 });
            case 2: {
                const result = resultMessage(request, "read-notes");
                assert.equal(result.observation.output.truncated, true);
                assert.doesNotMatch(JSON.stringify(result), new RegExp(marker));
                sequence = result.sourceSequence;
                sourceRef = result.sourceRef;
                assert.match(sourceRef, /^event:/u);
                compact = true;
                return tool("stage", "system_start_run_stage", {
                    target: "Review notes", acceptanceCriteria: ["Identify the reference evidence."],
                });
            }
            case 3: {
                const goal = await stores.store.restore(ref.goalId);
                assert.equal(goal?.state.run.contextEpoch.number, 1);
                assert.equal(request.messages.some(message => message.role === "tool" && message.callId === "read-notes"), false);
                assert.doesNotMatch(JSON.stringify(request.messages), new RegExp(marker));
                return lookup("expand-notes", {
                    operation: "source_expand", sourceRef,
                    offset: 9_990, limit: 700,
                });
            }
            case 4: {
                const result = resultMessage(request, "expand-notes").result;
                assert.equal(result.operation, "source_expand");
                assert.equal(result.expandedSource.content, text.slice(9_990, 10_690));
                assert.match(result.expandedSource.content, new RegExp(marker));
                assert.equal(result.expandedSource.nextOffset, 10_690);
                interrupted.abort();
                throw new ExecutionAbortedError();
            }
            default: throw new Error("unexpected model call before interruption");
        }
    }, { shouldCompact: () => compact });
    await assert.rejects(first.runUntilBlocked(ref, { signal: interrupted.signal }), ExecutionAbortedError);
    assert.equal(call, 4);

    const reopened = openStores();
    let retriedLookups = 0;
    const restarted = newRunner(reopened, async request => {
        const result = resultMessage(request, "expand-notes").result;
        assert.match(result.expandedSource.content, new RegExp(marker));
        assert.equal(result.expandedSource.metadata.sequence, sequence);
        return textResponse(marker);
    }, { port: { async lookup() { retriedLookups++; throw new Error("must restore committed result"); } } });
    const outcome = await restarted.runUntilBlocked(ref);
    assert.equal(outcome.ok && outcome.state.status, "completed", JSON.stringify(outcome));
    assert.equal(retriedLookups, 0);
    const history = await reopened.trajectoryStore.read({ goalId: ref.goalId, runId: ref.runId });
    assert.equal(history.filter(event => event.eventType === "context_lookup_completed").length, 1);
    assert.equal(history.filter(event => event.eventType === "tool_started").length, 1);
});

test("Decide browses the next directory page after its own lookup commit, then searches the directory", async t => {
    const { openStores, newRunner } = await fixture(t);
    const stores = openStores();
    let call = 0;
    const runner = newRunner(stores, async request => {
        switch (++call) {
            case 1: return tool("one", "system_start_run_stage", { target: "Inspect inputs", acceptanceCriteria: ["Known input"] });
            case 2: return tool("accept-one", "system_complete_run_stage", { summary: "Input noted", evidenceSequences: [] });
            case 3: return tool("two", "system_start_run_stage", { target: "Inspect outputs", acceptanceCriteria: ["Known output"] });
            case 4: return lookup("browse-one", { operation: "directory_browse", limit: 1, category: "stage" });
            case 5: {
                const page = resultMessage(request, "browse-one").result;
                assert.deepEqual(page.directoryEntries.map((entry: { title: string }) => entry.title), ["Inspect inputs"]);
                assert.equal(page.hasMore, true);
                return lookup("browse-two", { operation: "directory_browse", limit: 1, category: "stage", cursor: page.nextCursor });
            }
            case 6: {
                const page = resultMessage(request, "browse-two").result;
                assert.deepEqual(page.directoryEntries.map((entry: { title: string }) => entry.title), ["Inspect outputs"]);
                assert.equal(page.hasMore, false);
                return lookup("find-stage", { operation: "directory_search", query: "outputs", limit: 3 });
            }
            case 7: {
                const page = resultMessage(request, "find-stage").result;
                assert.deepEqual(page.directoryEntries.map((entry: { sourceRef: string }) => entry.sourceRef),
                    ["stage:history-run:stage-2"]);
                return textResponse("The directory contains both inspection stages.");
            }
            default: throw new Error("unexpected model call");
        }
    });
    const outcome = await runner.runUntilBlocked(ref);
    assert.equal(outcome.ok && outcome.state.status, "completed", JSON.stringify(outcome));
    assert.equal(call, 7);
});

test("Decide separates same-named stages across committed Runs and verifies edited files with a fresh read", async t => {
    const { root, openStores, newRunner } = await fixture(t);
    const stores = openStores();
    const path = join(root, "notes.txt");
    const previousValue = "Initial configuration value";
    const currentValue = "Edited configuration value";
    const previousCriterion = "Read the initial configuration";
    const currentCriterion = "Read the edited configuration";
    const nextRunId = "history-next";
    const target = "Verify the configuration";
    await writeFile(path, previousValue + "\n");

    let archivedReadRef = "";
    let firstCall = 0;
    const first = newRunner(stores, async request => {
        switch (++firstCall) {
            case 1: return tool("original-stage", "system_start_run_stage", {
                target, acceptanceCriteria: [previousCriterion],
            });
            case 2: return tool("original-read", "read_file", { path: "notes.txt" });
            case 3: {
                const receipt = resultMessage(request, "original-read");
                assert.match(JSON.stringify(receipt.observation.output), new RegExp(previousValue));
                archivedReadRef = receipt.sourceRef;
                return tool("original-stage-complete", "system_complete_run_stage", {
                    summary: "Read the original value", evidenceSequences: [receipt.sourceSequence],
                });
            }
            case 4: return textResponse("The original run has a committed read.");
            default: throw new Error("unexpected model call in the original Run");
        }
    });
    const initial = await first.runUntilBlocked(ref);
    assert.equal(initial.ok && initial.state.status, "completed", JSON.stringify(initial));
    assert.equal(firstCall, 4);

    await writeFile(path, currentValue + "\n");
    let nextCall = 0;
    const next = newRunner(stores, async request => {
        switch (++nextCall) {
            case 1: return tool("current-stage", "system_start_run_stage", {
                target, acceptanceCriteria: [currentCriterion],
            });
            case 2: return lookup("stages-across-runs", { operation: "directory_browse", category: "stage" });
            case 3: {
                const entries: readonly {
                    readonly runId: string; readonly stageId: string; readonly sourceRef: string;
                    readonly title: string; readonly status: string;
                }[] = resultMessage(request, "stages-across-runs").result.directoryEntries;
                assert.equal(entries.length, 2);
                const archived = entries.find(entry => entry.runId === ref.runId);
                const current = entries.find(entry => entry.runId === nextRunId);
                assert.ok(archived && current);
                assert.equal(archived.stageId, current.stageId);
                assert.equal(archived.title, target);
                assert.equal(current.title, target);
                assert.equal(archived.status, "accepted");
                assert.equal(current.status, "executing");
                assert.notEqual(archived.sourceRef, current.sourceRef);
                return lookup("archived-stage", { operation: "source_expand", sourceRef: archived.sourceRef });
            }
            case 4: {
                const { expandedSource } = resultMessage(request, "archived-stage").result;
                assert.equal(expandedSource.runId, ref.runId);
                assert.match(expandedSource.content, new RegExp(previousCriterion));
                assert.doesNotMatch(expandedSource.content, new RegExp(currentCriterion));
                return lookup("archived-read", { operation: "source_expand", sourceRef: archivedReadRef });
            }
            case 5: {
                const { expandedSource } = resultMessage(request, "archived-read").result;
                assert.equal(expandedSource.runId, ref.runId);
                assert.equal(expandedSource.content, previousValue + "\n");
                return tool("current-read", "read_file", { path: "notes.txt" });
            }
            case 6: {
                const receipt = resultMessage(request, "current-read");
                const output = JSON.stringify(receipt.observation.output);
                assert.match(output, new RegExp(currentValue));
                assert.doesNotMatch(output, new RegExp(previousValue));
                assert.equal(receipt.sourceRef, `event:${nextRunId}:${receipt.sourceSequence}`);
                return tool("current-stage-complete", "system_complete_run_stage", {
                    summary: "Re-read the edited file", evidenceSequences: [receipt.sourceSequence],
                });
            }
            case 7: return textResponse("Verified the current value with a fresh read.");
            default: throw new Error("unexpected model call in the continued Run");
        }
    });
    const coordinator = new GoalCoordinator({
        ...stores,
        scheduler: new InlineScheduler(next),
        runIdGenerator: () => nextRunId,
    });
    const continued = await coordinator.continue(ref, "Read the configuration again after it changed.");
    assert.ok(continued.ok, JSON.stringify(continued));
    assert.equal(nextCall, 7);
    const goal = await stores.store.restore(ref.goalId);
    assert.equal(goal?.state.run.id, nextRunId);
    assert.equal(goal?.state.run.status, "completed");
    assert.deepEqual(goal?.state.completedRuns?.map(run => run.runId), [ref.runId]);
});

test("a malformed source page becomes a stable failed lookup without leaking its content to Decide", async t => {
    const { openStores, newRunner } = await fixture(t);
    const stores = openStores();
    const service = new IndexedContextLookupService({ trajectoryStore: stores.trajectoryStore });
    const port: ContextLookupPort = {
        async lookup(input): Promise<ContextLookupResult> {
            const result = await service.lookup(input);
            assert.ok(result.status === "found" && result.expandedSource !== undefined);
            // A benign producer bug must not pass the authoritative result boundary.
            return {
                ...result,
                truncated: true,
                expandedSource: { ...result.expandedSource, truncated: true, nextOffset: 0 },
            };
        },
    };
    let call = 0;
    const runner = newRunner(stores, async request => {
        if (++call === 1) return lookup("broken-page", { operation: "source_expand", sourceRef: "message:0", limit: 10 });
        const toolResult = resultMessage(request, "broken-page");
        assert.equal(toolResult.result.code, "INVALID_CONTEXT_LOOKUP_RESULT");
        assert.match(toolResult.result.message, /pagination does not advance/);
        assert.equal(toolResult.result.expandedSource, undefined);
        return textResponse("The history page was unavailable.");
    }, { port });
    const outcome = await runner.runUntilBlocked(ref);
    assert.equal(outcome.ok && outcome.state.status, "completed", JSON.stringify(outcome));
    const history = await stores.trajectoryStore.read({ goalId: ref.goalId, runId: ref.runId });
    assert.equal(history.filter(e => e.eventType === "context_lookup_completed").length, 0);
    assert.equal(history.filter(e => e.eventType === "context_lookup_failed").length, 1);
});

test("a stale observation page from the lookup port is rejected before any model sees it", async t => {
    const { root, openStores, newRunner } = await fixture(t);
    const contents = "two separate notes";
    await writeFile(join(root, "notes.txt"), contents + "\n");
    const stores = openStores();
    const service = new IndexedContextLookupService({ trajectoryStore: stores.trajectoryStore });
    const port: ContextLookupPort = {
        async lookup(input): Promise<ContextLookupResult> {
            const result = await service.lookup(input);
            assert.ok(result.status === "found" && result.expandedSource !== undefined);
            const source = result.expandedSource;
            assert.ok(source.content.length > 1);
            return { ...result, expandedSource: { ...source, content: "?" + source.content.slice(1) } };
        },
    };
    let call = 0;
    const runner = newRunner(stores, async request => {
        if (++call === 1) return tool("read-notes", "read_file", { path: "notes.txt" });
        if (call === 2) {
            const observation = resultMessage(request, "read-notes");
            return lookup("stale-page", { operation: "source_expand", sourceRef: "event:" + ref.runId + ":" + observation.sourceSequence });
        }
        const result = resultMessage(request, "stale-page").result;
        assert.equal(result.code, "INVALID_CONTEXT_LOOKUP_RESULT");
        assert.equal(result.expandedSource, undefined);
        return textResponse("The history page was unavailable.");
    }, { port });
    const outcome = await runner.runUntilBlocked(ref);
    assert.equal(outcome.ok && outcome.state.status, "completed", JSON.stringify(outcome));
    const history = await stores.trajectoryStore.read({ goalId: ref.goalId, runId: ref.runId });
    assert.equal(history.filter(e => e.eventType === "context_lookup_completed").length, 0);
    assert.equal(history.filter(e => e.eventType === "context_lookup_failed").length, 1);
});

test("an empty directory and a conversation message have valid results without a source Run", async t => {
    const { openStores, newRunner } = await fixture(t);
    const stores = openStores();
    let call = 0;
    const runner = newRunner(stores, async (request) => {
        if (++call === 1) return lookup("empty", { operation: "directory_search", query: "not in this directory" });
        if (call === 2) {
            const directory = resultMessage(request, "empty").result;
            assert.equal(directory.status, "found");
            assert.deepEqual(directory.directoryEntries, []);
            assert.equal(directory.hasMore, false);
            return lookup("message", { operation: "source_expand", sourceRef: "message:0" });
        }
        const expanded = resultMessage(request, "message").result;
        assert.equal(expanded.status, "found");
        assert.equal(expanded.expandedSource.content, "Inspect the requirements and report the implementation notes.");
        return textResponse("The original request is available.");
    });
    const outcome = await runner.runUntilBlocked(ref);
    assert.equal(outcome.ok && outcome.state.status, "completed", JSON.stringify(outcome));
    assert.equal(call, 3);
});
