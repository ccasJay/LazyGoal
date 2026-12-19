import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, type Goal, type SuperGoalResult } from "../../../packages/runtime/src/domain";
import { transition } from "../../../packages/runtime/src/transition";
import { renderWorkingContextMessage } from "../../../packages/model-request/src/render";
import { GoalCoordinator } from "../../../packages/runtime/src/goal-coordinator";
import { JsonFileTrajectoryStore } from "../../../packages/storage/src/json-file-trajectory-store";
import { ModelInferenceProjector } from "../../../packages/model-context/src/model-inference-projector";
import type { Trigger } from "../../../packages/runtime/src/trigger";
import { currentProtocols } from "../../../packages/runtime/test/current-fixtures";
import { workTrigger } from "../../../packages/runtime/test/trigger-fixtures";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { SupervisorOwnership } from "../../../packages/storage/src/supervisor-ownership";
import { publishTriggerGoal } from "../../../packages/storage/src/trigger-goal-publication";
import { receiveAuthorizedTrigger } from "../../../packages/storage/src/trigger-ingress";
import { TriggerStore } from "../../../packages/storage/src/trigger-store";
import {
    processSuperGoalCollaborations, projectSuperGoalStatus, recordSuperGoalRecoveryCancellation, SuperGoalWorkspaceUnavailableError,
} from "../src/runtime/supergoal-collaboration";

const parentId = "parent";
const parentRun = "run-parent";
const nextRun = "parent-next";
const workerId = "child-worker";
const generation = "generation-2";

function ordinary(id: string, intent: string): Goal {
    return createGoal({ id, runId: `run-${id}`, intent, ...currentProtocols,
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, promptBundleVersion: 1,
        profile: { id: "test", systemPrompt: "", instructions: [], toolIds: [] } });
}

function complete(goal: Goal, answer: string): Goal {
    return { ...goal, state: { ...goal.state, run: { ...goal.state.run,
        status: "completed", stepCount: 1, lastStep: { kind: "decision",
            result: { kind: "complete", summary: answer, evidenceSequences: [] } } } } };
}

async function fixture(t: TestContext) {
    const dir = await mkdtemp(join(tmpdir(), "supergoal-replay-"));
    const open = () => ({ goals: new JsonFileGoalStore(join(dir, "goals")),
        triggers: new TriggerStore(join(dir, "triggers.db")), owner: new SupervisorOwnership(join(dir, "owner.db")) });
    let db = open();
    async function close() { db.triggers.close(); await db.owner.close(); }
    t.after(async () => { try { await close(); } finally { await rm(dir, { recursive: true, force: true }); } });
    const parent = complete(ordinary(parentId, "summarize the delegated result"), "delegated");
    const submitted = workTrigger("submit-parent", parent.definition.intent);
    db.triggers.receive(submitted);
    db.triggers.reserveGoal(submitted.id, parent.id);
    db.triggers.freezeGoal(submitted.id, { ...parent, definition: { ...parent.definition, supergoal: { workerModel: DEFAULT_GOAL_MODEL_SELECTION } },
        state: { ...parent.state, supergoalDelegation: { runId: parentRun, actionId: "delegate-1", task: "count three rows" } } });
    assert.deepEqual(await publishTriggerGoal(db.owner, db.triggers, db.goals, submitted.id), { kind: "accepted", goalId: parent.id });
    assert.equal(await db.triggers.claimNextGoal(db.owner, "parent-worker", "generation-1"), parent.id);
    await db.triggers.markWorkerGoalStatus(db.owner, "parent-worker", "generation-1", parent.id, "terminal");
    const created: string[] = [];
    const deliveries: SuperGoalResult[] = [];
    // Only the workspace allocator and Worker execution are fixtures. Continuations use the real Coordinator.
    // Simulate an interruption after the successor has committed but before the SQLite acknowledgement.
    async function route(options: { crash?: boolean; unavailable?: boolean; candidates?: readonly string[] } = {}) {
        await processSuperGoalCollaborations({ ...db,
            createChild: async (source, id, task, workId) => {
                created.push(id);
                if (options.unavailable) throw new SuperGoalWorkspaceUnavailableError("no clean root");
                assert.equal(source.id, parent.id);
                assert.equal(task, "count three rows");
                const child = ordinary(id, task);
                return { ...child, definition: { ...child.definition, parentGoalId: source.id, triggerContext: {
                    triggerId: workId, authorization: { toolIds: [], workspace: {
                        mode: "worktree", projectRoot: join(dir, "project"), executionRoot: join(dir, "worktree"),
                        branch: "lazygoal/test", baseBranch: "main", baseCommit: "a".repeat(40),
                    } },
                } } };
            },
            commitResult: async (source, result) => {
                deliveries.push(result);
                const coordinator = new GoalCoordinator({ store: db.goals,
                    trajectoryStore: new JsonFileTrajectoryStore(join(dir, "goals")), runIdGenerator: () => nextRun,
                    scheduler: { schedule: async () => { throw new Error("A commit-only operation must not run a Worker"); } } });
                const committed = await coordinator.commitContinuation({ goalId: source.id, runId: source.state.run.id },
                    "SuperGoal worker result", result.id, undefined, undefined, undefined, undefined, undefined, undefined, result);
                assert.ok(committed.ok, JSON.stringify(committed));
                if (options.crash) throw new Error("lost acknowledgement after parent snapshot commit");
                return committed.runId;
            } }, options.candidates);
    }
    async function restart() { await close(); db = open(); }
    async function claimChild() {
        const id = await db.triggers.claimNextGoal(db.owner, workerId, generation);
        assert.ok(id && id !== parent.id);
        const workId = db.triggers.queueRecord(id)?.triggerId;
        const child = await db.goals.restore(id);
        assert.ok(workId && child);
        assert.equal(child.definition.supergoal, undefined);
        return { child, workId };
    }
    function report(child: Goal, workId: string, id: string, payload: Extract<Trigger, { type: "response" }>["payload"], gen = generation) {
        const source = { role: "worker" as const, workerId, generation: gen };
        receiveAuthorizedTrigger(db.triggers, { type: "response", name: "child report", target: "supervisor",
            id, source, goalId: child.id, replyTo: workId, sentAt: new Date().toISOString(), payload },
        { ...source, goalId: child.id, mayCreateGoal: false });
    }
    return { db: () => db, parent, created, deliveries, route, restart, claimChild, report };
}

test("only a matching terminal child response (not progress, old generation, wrong Run or wrong replyTo) wakes a SuperGoal", async t => {
    const f = await fixture(t);
    await f.route();
    await f.restart();
    await f.route();
    assert.equal(f.created.length, 1);
    const { child, workId } = await f.claimChild();
    assert.deepEqual(projectSuperGoalStatus((await f.db().goals.restore(parentId))!, f.db().triggers), { status: "waiting", childGoalId: child.id });
    f.report(child, workId, "progress", { action: "progress", runId: child.state.run.id, status: "running" });
    await f.route();
    assert.equal(f.deliveries.length, 0);
    const terminal = { action: "completed" as const, runId: child.state.run.id, answer: "three rows" };
    await f.db().goals.save(complete(child, terminal.answer));
    await f.db().triggers.markWorkerGoalStatus(f.db().owner, workerId, generation, child.id, "terminal");
    f.report(child, workId, "stale-generation", terminal, "generation-1");
    f.report(child, "other-work", "wrong-work", terminal);
    f.report(child, workId, "wrong-run", { ...terminal, runId: "other-run" });
    await f.route();
    assert.equal(f.deliveries.length, 0);
    f.report(child, workId, "terminal", terminal);
    await f.route();
    await f.restart();
    await f.route();
    assert.equal(f.deliveries.length, 1);
    const [result] = f.deliveries;
    assert.ok(result);
    assert.deepEqual(result, { id: result.id, status: "completed", answer: terminal.answer, childGoalId: child.id });
    assert.equal(f.db().triggers.continuationRecord(parentId, parentRun)?.appliedRunId, nextRun);
    assert.deepEqual(f.db().triggers.queuedGoalIds(), [parentId]);
    const events = f.db().triggers.listGoalTriggers(parentId).filter(e => e.type === "collaboration");
    assert.deepEqual(events.map(e => e.payload.action), ["requested", "result"]);
    const returned = events.find(e => e.payload.action === "result");
    assert.ok(returned?.payload.action === "result" && returned.payload.responseId === "terminal");
    const parent = await f.db().goals.restore(parentId);
    assert.ok(parent);
    assert.deepEqual(parent.state.run.supergoalResult, result);
    assert.deepEqual(parent.state.messages, f.parent.state.messages, "a system-delivered result is not a user message");
    assert.deepEqual(parent.state.completedRuns?.map(run => run.runId), [parentRun]);
    const started = transition(parent.state.run, { kind: "start" });
    assert.ok(started.ok);
    const running = { ...parent, state: { ...parent.state, run: started.state } };
    const view = new ModelInferenceProjector().project(running, [], { protocolVersion: 1, derivedThroughSequence: 0,
        facts: [], hypotheses: [], blockers: [] });
    assert.deepEqual(view.workingContext.supergoalResult, result);
    const wireContent = renderWorkingContextMessage(view.workingContext).content;
    assert.equal(typeof wireContent, "string");
    assert.deepEqual(JSON.parse(String(wireContent)).supergoalResult, result);
    assert.deepEqual(projectSuperGoalStatus(parent, f.db().triggers), { status: "settled", childGoalId: child.id });
});

test("after a crash between parent snapshot and SQLite settlement, replay reuses the Run and never allocates or delivers twice", async t => {
    const f = await fixture(t);
    await f.route();
    const { child, workId } = await f.claimChild();
    await f.db().goals.save({ ...child, state: { ...child.state, run: { ...child.state.run, status: "cancelled" } } });
    await f.db().triggers.markWorkerGoalStatus(f.db().owner, workerId, generation, child.id, "terminal");
    f.report(child, workId, "cancelled", { action: "cancelled", runId: child.state.run.id });
    await assert.rejects(f.route({ crash: true }), /lost acknowledgement/);
    const [result] = f.deliveries;
    assert.ok(result);
    assert.equal(result.status, "cancelled");
    assert.equal(f.db().triggers.routeStatus(result.id), "unrouted");
    assert.equal(f.db().triggers.continuationRecord(parentId, parentRun)?.appliedRunId, undefined);
    await f.restart();
    assert.equal((await f.db().goals.restore(parentId))?.state.run.id, nextRun);
    await f.route();
    await f.route();
    assert.equal(f.db().triggers.routeStatus(result.id), "routed");
    assert.equal(f.db().triggers.continuationRecord(parentId, parentRun)?.appliedRunId, nextRun);
    assert.deepEqual(f.db().triggers.queuedGoalIds(), [parentId]);
    assert.equal(f.created.length, 1);
    assert.equal(f.deliveries.length, 1);
});

test("a workspace allocation refusal never creates a Worker or falls back to the parent workspace", async t => {
    const f = await fixture(t);
    await f.route({ unavailable: true });
    await f.restart();
    await f.route();
    assert.equal(f.created.length, 1);
    assert.equal(f.deliveries.length, 1);
    const [result] = f.deliveries, [childId] = f.created;
    assert.ok(result && childId);
    assert.equal(result.status, "dispatch_failed");
    assert.equal(result.childGoalId, undefined);
    assert.equal(await f.db().goals.restore(childId), undefined);
    assert.deepEqual(f.db().triggers.goalQueueRecords().map(row => [row.goalId, row.status]), [[parentId, "queued"]]);
});

test("a confirmed offline Worker cancellation wakes the parent only after durable child settlement, without a Worker response", async t => {
    const f = await fixture(t);
    await f.route({ candidates: [parentId] });
    const { child } = await f.claimChild();
    const { owner, triggers, goals } = f.db();
    const exit = receiveAuthorizedTrigger(triggers, {
        id: "worker-exited", name: "Worker exited", type: "lifecycle", source: { role: "supervisor" },
        target: "supervisor", sentAt: new Date().toISOString(),
        payload: { action: "exited", outcome: "unexpected", processExit: { workerId, generation } },
    }, { role: "supervisor", goalIds: [], mayCreateGoal: false });
    triggers.markRouted(exit.id);
    const recovery = await triggers.recordWorkerRecovery(owner, { goalId: child.id, workerId, generation, lifecycleTriggerId: exit.id });
    const cancelled: Goal = { ...child, state: { ...child.state, run: { ...child.state.run, status: "cancelled" } } };
    await goals.save(cancelled);
    assert.equal(await triggers.settleCancelledRecovery(owner, recovery, async () => {
        await recordSuperGoalRecoveryCancellation(cancelled, goals, triggers);
        await recordSuperGoalRecoveryCancellation(cancelled, goals, triggers);
        const result = triggers.unroutedTriggers().find(event => event.type === "collaboration" && event.payload.action === "result");
        assert.ok(result);
        assert.equal(triggers.queueRecord(child.id)?.status, "claimed");
        await f.route({ candidates: [] });
        assert.equal(f.deliveries.length, 0);
        assert.equal(triggers.continuationRecord(parentId, parentRun), undefined);
        return true;
    }), true);
    assert.equal(triggers.queueRecord(child.id)?.status, "terminal");
    assert.equal(triggers.workerRecovery(child.id), undefined);
    assert.ok(!triggers.listGoalTriggers(child.id).some(event => event.type === "response"));
    await f.restart();
    await f.route({ candidates: [] });
    await f.route({ candidates: [] });
    assert.equal(f.deliveries.length, 1);
    const [result] = f.deliveries;
    assert.ok(result);
    assert.deepEqual(result, { id: result.id, status: "cancelled", childGoalId: child.id });
    assert.equal(f.db().triggers.continuationRecord(parentId, parentRun)?.appliedRunId, nextRun);
    assert.equal(f.db().triggers.routeStatus(result.id), "routed");
});
