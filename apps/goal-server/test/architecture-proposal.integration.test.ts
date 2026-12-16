import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { approvedArchitectureGroupingText, buildArchitectureProposal, readPublishedArchitectureProposal,
    reviewArchitectureProposal, scanWorkspaceArchitecture } from "../../../packages/browser/src/index";
import { OPENCODE_GO_BASE_URL } from "../../../packages/llm-adapters/src/index";
import { PERMISSION_PRESETS } from "../../../packages/permission/src/index";
import { SessionInputAdmission, createGoal, hasArchitectureProposalAuthorization, resolveAuthorizedToolDefinitions, trajectoryVisibility, type GoalModelSelection } from "../../../packages/runtime/src/index";
import { hasCommittedWritableToolAttempt } from "../../../packages/runtime/src/tool";
import type { TrajectoryEvent } from "../../../packages/runtime/src/index";
import { currentProtocols } from "../../../packages/runtime/test/current-fixtures";
import { validateAuthorizedTrigger } from "../../../packages/storage/src/trigger-ingress";
import { createRuntimeComposition } from "../src/runtime";

const relativeSource = "packages/alpha/src/consumer.ts";
const relativeDependency = "packages/beta/src/source.ts";
const source = 'import { realEvidence } from "../../beta/src/source"; export const fixture = realEvidence;';
const dependency = "export const realEvidence = 1;";
const layers = [{ name: "Outer", components: ["packages/beta"] }, { name: "Inner", components: ["packages/alpha"] }];
const revision = "a".repeat(64);

async function tree(t: { after: (cleanup: () => Promise<void>) => void }) {
    const directory = await realpath(await mkdtemp(join(tmpdir(), "lg-verified-architecture-proposal-")));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const project = join(directory, "project");
    await mkdir(join(project, "packages/alpha/src"), { recursive: true });
    await mkdir(join(project, "packages/beta/src"), { recursive: true });
    await writeFile(join(project, relativeSource), source);
    await writeFile(join(project, relativeDependency), dependency);
    await writeFile(join(project, "architecture-rules.json"),
        JSON.stringify({ schemaVersion: 1, packageDependencies: { alpha: [], beta: [] } }));
    return { directory, project };
}

test("virtual layers keep scanned dependencies, reject fictitious members and stale or oversized proposals, and re-scan after a real change", async t => {
    const { project } = await tree(t);
    const graph = { ...await scanWorkspaceArchitecture(project, { omitQuality: true }), contextRevision: revision };
    const build = (groups = layers, knownRevision = revision) =>
        buildArchitectureProposal(graph, { title: "Verified layers", revision: knownRevision, layers: groups });
    assert.deepEqual(build(layers, "b".repeat(64)), { ok: false, error: "architecture_proposal_stale" });
    assert.deepEqual(build([{ name: "Imaginary", components: ["packages/unknown"] }]),
        { ok: false, error: "architecture_proposal_invalid" });
    assert.equal(build([{ name: "Outer", components: ["packages/beta", "packages/beta"] }]).ok, false);
    assert.equal(build([{ name: "Outer", components: ["packages/beta"] }, { name: "Ｏｕｔｅｒ", components: ["packages/alpha"] }]).ok, false);
    assert.equal(build([{ name: " ".repeat(51), components: ["packages/beta"] }]).ok, false);
    assert.equal(build(Array.from({ length: 11 }, (_, i) => ({ name: String(i), components: ["packages/beta"] }))).ok, false);
    const emptyGraph = { ...graph, files: [], components: [], dependencies: [] };
    assert.equal(buildArchitectureProposal(emptyGraph, { title: "No components", revision, layers }).ok, false);
    const valid = build();
    assert.ok(valid.ok);
    assert.deepEqual(valid.proposal.baseline, { relationships: 1, actualViolations: 1, crossLayer: 1, outward: 1, unranked: 0, ruleStatus: "loaded" });
    assert.equal(await readFile(join(project, relativeSource), "utf8"), source);
    assert.equal(await readFile(join(project, relativeDependency), "utf8"), dependency);
    const forged = { title: "Made-up edges", revision, layers, edges: [{ from: "packages/beta", to: "packages/alpha" }] };
    const ignored = buildArchitectureProposal(graph, forged);
    assert.ok(ignored.ok);
    assert.equal(ignored.proposal.baseline.relationships, 1);
    assert.equal(ignored.proposal.baseline.outward, 1);
    assert.ok(!("edges" in ignored.proposal));

    await writeFile(join(project, relativeSource), "export const fixture = 1;");
    const changed = { ...await scanWorkspaceArchitecture(project, { omitQuality: true }), contextRevision: "b".repeat(64) };
    const review = reviewArchitectureProposal(valid.proposal, changed);
    assert.notEqual(review.currentRevision, review.baselineRevision);
    assert.equal(review.baseline.outward, 1);
    assert.equal(review.current.outward, 0);
    assert.equal(review.current.relationships, 0);
    assert.deepEqual(reviewArchitectureProposal(valid.proposal, { ...emptyGraph, contextRevision: "c".repeat(64) }).missing,
        ["packages/beta", "packages/alpha"]);
});

test("Proposal purpose restricts the same Agent in a Full workspace and retains only committed proof", async t => {
    const { directory, project } = await tree(t);
    await writeFile(join(directory, "settings.json"), JSON.stringify({
        providers: { "opencode-go": { "opencode-go": { apiKey: "offline-fixture", models: [] } } },
    }));
    const namesByCall: string[][] = [];
    let observedRevision: string | undefined;
    const claim = "The source-to-destination import is real; the two groups are virtual only.";
    const modelSelection: GoalModelSelection = {
        provider: "opencode-go", name: "opencode-go", modelId: "subq-savant-1.4-free", protocol: "responses",
        contextWindowTokens: 1_048_576, maxOutputTokens: 65_536, supportsRequiredToolChoice: false,
        reasoning: true, reasoningEffort: "max", reasoningEfforts: ["low", "high", "max"],
        inputEstimator: { kind: "character-v1" },
    };
    t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
        assert.equal(url, OPENCODE_GO_BASE_URL + "/responses");
        const body = JSON.parse(String(init.body));
        const names: string[] = body.tools.map((tool: { name: string }) => tool.name);
        const n = namesByCall.push(names);
        const call = (name: string, args: unknown) => ({
            type: "function_call", id: "fc-" + n, call_id: "call-" + n,
            name, arguments: JSON.stringify(args), status: "completed",
        });
        const reply = (text: string) => ({ type: "message", id: "reply-" + n, role: "assistant", status: "completed",
            content: [{ type: "output_text", text }] });
        const results = (body.input ?? []).filter((item: { type: string }) => item.type === "function_call_output")
            .map((item: { output: string }) => JSON.parse(item.output).observation).filter(Boolean)
            .map((item: { output?: { value?: unknown } }) => ({ ...item, output: item.output?.value }));
        if (n > 1) {
            assert.ok(!names.some(name => ["bash", "write_file", "web_search", "git_status", "load_skill", "execute_program",
                "system_update_goal_plan", "system_declare_run_stage", "system_start_run_stage",
                "system_complete_run_stage", "system_submit_spec"].includes(name)));
            assert.match(JSON.stringify(body.input), /Architecture Proposal-only Run/);
        }
        let output: ReturnType<typeof reply> | ReturnType<typeof call> = reply(n === 1 ? "Ready." : claim);
        const { output: facts } = results.find((item: { output?: { revision?: string } }) => item.output?.revision) ?? {};
        if (n === 2) output = call("system_find_tools", {
            query: "read_architecture propose_architecture bash write_file web_search git_status load_skill execute_program",
        });
        if (n === 3) {
            assert.ok(names.includes("read_architecture") && names.includes("propose_architecture"));
            output = call("read_architecture", { view: "edge", target: "packages/alpha", destination: "packages/beta" });
        }
        if (n === 4) {
            assert.match(String(facts?.revision), /^[0-9a-f]{64}$/);
            observedRevision = facts?.revision;
            assert.match(JSON.stringify(facts.evidence), /packages\/alpha\/src\/consumer\.ts.*packages\/beta\/src\/source\.ts/);
            assert.doesNotMatch(JSON.stringify(facts), /realEvidence|sourceAnchor/);
            output = call("propose_architecture", { title: "Verify, don't edit", revision: observedRevision, layers });
        }
        if (n === 5) assert.ok(results.some((item: { output?: { kind?: string } }) => item.output?.kind === "architecture_proposal"));
        const event = { type: "response.completed", response: { status: "completed", output: [output] } };
        return new Response("data: " + JSON.stringify(event) + "\n\n", { headers: { "Content-Type": "text/event-stream" } });
    });
    const root = await createRuntimeComposition({ allowUnconfiguredModels: true, cwd: project,
        dataDirectory: join(directory, "data"), env: { LAZYGOAL_HOME: directory } });
    try {
        await root.commands.setPermissionProfile(PERMISSION_PRESETS.full, 0);
        const goalId = "proposal-goal";
        const first = createGoal({ ...currentProtocols, id: goalId, runId: "first-run", promptBundleVersion: 1,
            intent: "Inspect this synthetic architecture", modelSelection, profile: root.agentDefinition });
        await root.checkpointStore.save({ ...first, definition: { ...first.definition, triggerContext: {
            triggerId: "fixture-approved", authorization: { toolIds: root.agentDefinition.toolIds,
                workspace: { mode: "shared", projectRoot: project, executionRoot: project } },
        } } });
        await root.alignModelBinding(modelSelection);
        assert.ok((await root.commands.advance({ goalId, runId: "first-run" })).ok);
        const staged = await root.commands.commitContinuation({ goalId, runId: "first-run" },
            "Propose static layers without modifying source.", "proposal-input", undefined, undefined, "architecture-proposal");
        assert.ok(staged.ok, JSON.stringify(staged));
        const readOnly = await root.workspaceGoalStore.restore(goalId);
        assert.ok(readOnly);
        assert.deepEqual(resolveAuthorizedToolDefinitions(readOnly, root.toolRegistry).map(tool => tool.id),
            ["read_architecture", "propose_architecture"]);
        assert.equal(await readFile(join(project, relativeSource), "utf8"), source);
        const runId = staged.runId;
        assert.ok((await root.commands.advance({ goalId, runId })).ok);
        const finished = await root.workspaceGoalStore.restore(goalId);
        assert.ok(finished);
        assert.equal(finished.state.run.status, "completed", JSON.stringify(finished.state.run.stopReason));
        assert.equal(namesByCall.length, 5);
        assert.ok(finished.state.messages.some(message => message.role === "assistant" && message.content === claim));
        const { committedThroughSequence, excludedSequences } = trajectoryVisibility(finished, runId);
        const { committed } = await root.workspaceTrajectoryStore.readWithBoundary({ goalId, runId, excludedSequences }, committedThroughSequence);
        const finishedTool = committed.find(event => event.payload.type === "tool_finished"
            && event.payload.toolId === "propose_architecture");
        const published = committed.find(event => event.payload.type === "observation_recorded" && event.actionId === finishedTool?.actionId);
        assert.ok(finishedTool && published);
        const plan = await readPublishedArchitectureProposal(root.workspaceGoalStore, root.workspaceTrajectoryStore,
            goalId, runId, published.sequence);
        assert.equal(plan?.revision, observedRevision);
        assert.equal(plan?.baseline.outward, 1);
        assert.equal(await readPublishedArchitectureProposal(root.workspaceGoalStore, root.workspaceTrajectoryStore,
            goalId, runId, committedThroughSequence + 1), undefined);
        assert.equal(await readPublishedArchitectureProposal(root.workspaceGoalStore, root.workspaceTrajectoryStore,
            "different-goal", runId, published.sequence), undefined);
        assert.equal(await readFile(join(project, relativeSource), "utf8"), source);
        assert.equal(await readFile(join(project, relativeDependency), "utf8"), dependency);
        const spec = await root.commands.commitContinuation({ goalId, runId }, "Do not bypass review", "spec-no",
            undefined, undefined, "spec");
        assert.equal(spec.ok, false);
        const followup = await root.commands.commitContinuation({ goalId, runId }, "Ordinary-looking reply", "follow-up");
        assert.ok(followup.ok);
        assert.equal((await root.workspaceGoalStore.restore(goalId))?.state.run.purpose, "architecture-proposal");
        assert.equal(namesByCall.length, 5);
        assert.equal(hasArchitectureProposalAuthorization({ ...first, definition: { ...first.definition,
            profile: { ...first.definition.profile, toolIds: ["read_architecture"] } } }), false);

        const olderProof = await readPublishedArchitectureProposal({ restore: async () => ({
            ...finished, state: { ...finished.state, run: { ...finished.state.run, status: "cancelled" } },
        }) }, root.workspaceTrajectoryStore, goalId, runId, published.sequence);
        assert.equal(olderProof?.implementationAllowed, false);
        assert.equal(olderProof?.baseline.relationships, 1);
        const failedProof = await readPublishedArchitectureProposal({ restore: async () => ({
            ...finished, state: { ...finished.state, run: { ...finished.state.run, status: "failed" } },
        }) }, root.workspaceTrajectoryStore, goalId, runId, published.sequence);
        assert.equal(failedProof?.implementationAllowed, false);
        assert.equal(failedProof?.baseline.relationships, 1);
    } finally {
        await root.lifecycle.close();
    }
});

test("a confirmed implementation that drifts before execution makes no model request or source change", async t => {
    const { directory, project } = await tree(t);
    await writeFile(join(directory, "settings.json"), JSON.stringify({
        providers: { "opencode-go": { "opencode-go": { apiKey: "offline-fixture", models: [] } } },
    }));
    let calls = 0;
    let proofShape: { runId: string; sequence: number; revision: string } | undefined;
    const modelSelection: GoalModelSelection = {
        provider: "opencode-go", name: "opencode-go", modelId: "subq-savant-1.4-free", protocol: "responses",
        contextWindowTokens: 1_048_576, maxOutputTokens: 65_536, supportsRequiredToolChoice: false,
        inputEstimator: { kind: "character-v1" },
    };
    t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
        assert.equal(url, OPENCODE_GO_BASE_URL + "/responses");
        const body = JSON.parse(String(init.body));
        const output = { type: "message", id: "reply-" + ++calls, role: "assistant", status: "completed",
            content: [{ type: "output_text", text: "A valid fixture run." }] };
        const call = (name: string, args: unknown) => ({ type: "function_call", id: "fc-" + calls, call_id: "call-" + calls,
            name, arguments: JSON.stringify(args), status: "completed" });
        let value: unknown = output;
        if (calls === 2) value = call("system_find_tools", { query: "read_architecture propose_architecture" });
        if (calls === 3) value = call("read_architecture", { view: "overview" });
        if (calls === 4) {
            const overview = body.input.filter((item: { type: string }) => item.type === "function_call_output")
                .map((item: { output: string }) => JSON.parse(item.output).observation?.output?.value)
                .find((item: { revision?: string } | undefined) => item?.revision !== undefined);
            assert.equal(typeof overview?.revision, "string");
            value = call("propose_architecture", { title: "Fixture approval", revision: overview.revision, layers });
        }
        return new Response("data: " + JSON.stringify({ type: "response.completed", response: { status: "completed", output: [value] } })
            + "\n\n", { headers: { "Content-Type": "text/event-stream" } });
    });
    const root = await createRuntimeComposition({ allowUnconfiguredModels: true, cwd: project,
        dataDirectory: join(directory, "data"), env: { LAZYGOAL_HOME: directory } });
    try {
        const goalId = "approval-stale-at-execution";
        const first = createGoal({ ...currentProtocols, id: goalId, runId: "first-run", promptBundleVersion: 1,
            intent: "Read synthetic sources", modelSelection, profile: root.agentDefinition });
        await root.checkpointStore.save({ ...first, definition: { ...first.definition, triggerContext: {
            triggerId: "fixture-approved", authorization: { toolIds: root.agentDefinition.toolIds,
                workspace: { mode: "shared", projectRoot: project, executionRoot: project } },
        } } });
        await root.alignModelBinding(modelSelection);
        assert.ok((await root.commands.advance({ goalId, runId: "first-run" })).ok);
        const drafted = await root.commands.commitContinuation({ goalId, runId: "first-run" }, "Propose two layers", "drafted",
            undefined, undefined, "architecture-proposal");
        assert.ok(drafted.ok);
        assert.ok((await root.commands.advance({ goalId, runId: drafted.runId })).ok);
        const finished = await root.workspaceGoalStore.restore(goalId);
        assert.ok(finished);
        const through = trajectoryVisibility(finished, drafted.runId);
        const committed = await root.workspaceTrajectoryStore.readWithBoundary({ goalId, runId: drafted.runId,
            excludedSequences: through.excludedSequences }, through.committedThroughSequence);
        const publication = committed.committed.find(event => event.payload.type === "observation_recorded"
            && JSON.stringify(event.payload).includes('"kind":"architecture_proposal"'));
        assert.ok(publication);
        const proof = await readPublishedArchitectureProposal(root.workspaceGoalStore, root.workspaceTrajectoryStore, goalId, drafted.runId, publication.sequence);
        assert.ok(proof?.implementationAllowed);
        proofShape = { runId: drafted.runId, sequence: publication.sequence, revision: proof.revision };
        const approved = await root.commands.commitContinuation({ goalId, runId: drafted.runId },
            "Explicitly authorize the synthetic change", "implementation", undefined, undefined, undefined, undefined, undefined,
            [{ name: proof.title, text: approvedArchitectureGroupingText(proof), architectureImplementation: proofShape }]);
        assert.ok(approved.ok);
        const admission = new SessionInputAdmission({ store: root.checkpointStore, committer: root.checkpointCommitter });
        const queued = await admission.admit(goalId, { kind: "message", inputId: "queued-follow-up",
            content: "Do not execute this automatically if the reviewed implementation becomes stale" });
        assert.ok(queued.ok);
        await writeFile(join(project, "architecture-rules.json"),
            JSON.stringify({ schemaVersion: 1, packageDependencies: { alpha: ["beta"], beta: [] } }));
        assert.equal(calls, 5);
        await root.commands.advance({ goalId, runId: approved.runId });
        const stopped = await root.workspaceGoalStore.restore(goalId);
        assert.equal(stopped?.state.run.status, "failed");
        assert.match(JSON.stringify(stopped?.state.run.stopReason), /approval expired/i);
        assert.equal(stopped?.state.messageQueue?.pause?.reason, "run_failed");
        assert.equal(stopped?.state.messageQueue?.items[0]?.inputId, "queued-follow-up");
        assert.equal(calls, 5);
        const clear = await admission.admit(goalId, { kind: "queue_control", action: "clear", inputId: "clear-stale-follow-up",
            queueRevision: stopped!.state.messageQueue!.revision });
        assert.ok(clear.ok);
        assert.equal(await readFile(join(project, relativeSource), "utf8"), source);

        const secondProposal = await root.commands.commitContinuation({ goalId, runId: approved.runId }, "Explore again", "second",
            undefined, undefined, "architecture-proposal");
        assert.ok(secondProposal.ok);
        assert.ok((await root.commands.advance({ goalId, runId: secondProposal.runId })).ok);
        const count = calls;
        assert.deepEqual(await root.commands.dismissArchitectureProposal({ goalId, runId: secondProposal.runId }), { ok: true });
        assert.deepEqual(await root.commands.dismissArchitectureProposal({ goalId, runId: secondProposal.runId }), { ok: true });
        assert.equal(calls, count);
        assert.equal((await root.workspaceGoalStore.restore(goalId))?.state.run.purpose, "architecture-proposal");
        assert.equal((await root.workspaceGoalStore.restore(goalId))?.state.run.architectureProposalDismissed, true);
        const returned = await root.commands.commitContinuation({ goalId, runId: secondProposal.runId }, "Continue ordinary chat", "ordinary");
        assert.ok(returned.ok);
        assert.equal((await root.workspaceGoalStore.restore(goalId))?.state.run.purpose, undefined);
        assert.equal(calls, count);
    } finally {
        await root.lifecycle.close();
    }
});

test("a general external actor cannot submit a proposal or an implementation attachment", () => {
    const goalId = "goal", runId = "finished";
    const external = { role: "external" as const, externalId: "fixture", mayCreateGoal: false, goalIds: [goalId] };
    const trigger = { id: "input", name: "Continue", type: "instruction", target: "supervisor",
        source: { role: "external", externalId: "fixture" }, goalId, replyTo: "terminal", sentAt: "2026-01-01T00:00:00.000Z" };
    const input = { action: "continue", runId, content: "The user did not confirm changes" };
    assert.throws(() => validateAuthorizedTrigger({ ...trigger, payload: { ...input, purpose: "architecture-proposal" } }, external),
        /authenticated user/);
    const payload = { ...input, textAttachmentsDigest: revision, textAttachments: [{
        name: "Only the authenticated desktop can confirm", text: "plan", architectureImplementation: { runId, sequence: 3, revision },
    }] };
    assert.throws(() => validateAuthorizedTrigger({ ...trigger, payload }, external), /authenticated user/);
});

test("recovery distinguishes a durable writable attempt from a program parent's start", () => {
    type Fact = Pick<TrajectoryEvent, "payload">;
    const staged = (actionId: string, toolId: string): Fact => ({ payload: {
        type: "action_staged", action: { actionId, toolId, input: {} }, approvalStatus: "approved",
    } });
    const attempted = (actionId: string): Fact => ({ payload: { type: "tool_attempt_started", actionId, attempt: 1 } });
    const registry = {
        get(id: string) {
            return id === "execute_program" ? { kind: "program" as const, definition: { isReadOnly: false } }
                : id === "write_file" ? { kind: "tool" as const, definition: { isReadOnly: false } }
                    : id === "read_architecture" ? { kind: "tool" as const, definition: { isReadOnly: true } } : undefined;
        },
    };
    const parent = staged("program", "execute_program");
    const started = { payload: { type: "tool_started", actionId: "program", toolId: "execute_program", input: {} } } as const;
    const pendingChild = staged("child", "write_file");
    assert.equal(hasCommittedWritableToolAttempt([parent, started, pendingChild], registry), false);
    assert.equal(hasCommittedWritableToolAttempt([parent, started, attempted("program"), pendingChild], registry), false);
    assert.equal(hasCommittedWritableToolAttempt([staged("query", "read_architecture"), attempted("query")], registry), false);
    assert.equal(hasCommittedWritableToolAttempt([attempted("unbound")], registry), false);
    // A worker may exit after writing, but before tool_started or Observation advances the snapshot waterline.
    assert.equal(hasCommittedWritableToolAttempt([parent, started, pendingChild, attempted("child")], registry), true);
    assert.equal(hasCommittedWritableToolAttempt([staged("direct", "write_file"), attempted("direct")], registry), true);
});
