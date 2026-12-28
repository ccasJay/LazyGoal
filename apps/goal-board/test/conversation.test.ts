import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupervisionDeskState } from "../../../packages/web-contracts/src/wire";
import { conversationEntries, goalStatus, historyGroup, pendingRequestId, type Goal, type Proposal } from "../src/assistant/conversation";

function goal(id: string): Goal {
    return {
        id, state: "running", revision: 1, used: 1, reserved: 0, remaining: 4, reason: "",
        brief: { objective: "Same title", checks: [], files: [], maxTurns: 5 },
        decisions: [], delegations: [], candidate: "", evidence: [],
    };
}

function proposal(topicId: string, task: Goal): Proposal {
    const binding = { connectionId: "connection", modelId: "model", revision: 1, runtimeId: "codex", profileId: "assistant" } as const;
    return {
        id: "proposal-" + topicId, revision: 1, state: "started", topicId, goalId: task.id,
        brief: task.brief, destinations: [],
        bindings: { assistant: binding, supervisor: binding, worker: binding, verifier: binding },
        repository: { root: "/project", device: "d", inode: "i", gitDir: ".git", gitDevice: "d", gitInode: "i", baseline: "commit" },
    };
}

test("a focused goal keeps its own request and host events across interleaved topics with equal titles", () => {
    const a = goal("a");
    const b = goal("b");
    const desk: SupervisionDeskState = {
        revision: 9, goals: [b, a], proposals: [proposal("ta", a), proposal("tb", b)],
        messages: [
            { speaker: "user", id: "1", topicId: "ta", text: "First request" },
            { speaker: "user", id: "2", topicId: "tb", text: "Second request" },
            { speaker: "host", id: "3", goalId: "a", topicId: "ta", text: "First update" },
            { speaker: "assistant", id: "4", goalId: "a", topicId: "discussion", text: "First status" },
            { speaker: "host", id: "5", goalId: "b", topicId: "tb", text: "Second update" },
        ],
    };
    const entries = conversationEntries(desk, a.id);
    assert.deepEqual(entries.map(entry => entry.key), ["1", "4", "a"]);
    const last = entries.at(-1);
    assert.ok(last?.kind === "goal");
    assert.equal(last.goal.id, a.id);
    assert.deepEqual(last.activity.map(m => m.id), ["3"]);
    assert.deepEqual(conversationEntries(desk).map(entry => entry.key), ["1", "2", "4", "a", "b"]);
});

test("a replacement awaiting authorization stays outside the original goal and remains reachable", () => {
    const original = goal("original");
    const replacement = proposal("new-topic", goal("new"));
    delete replacement.goalId;
    replacement.original = { goalId: original.id };
    replacement.state = "pending";
    const desk: SupervisionDeskState = {
        revision: 2, goals: [original], proposals: [replacement],
        messages: [{ speaker: "host", topicId: "new-topic", id: "opening", text: "Preparing a separate proposal." }],
    };
    assert.equal(pendingRequestId(desk, original.id), replacement.id);
    assert.deepEqual(conversationEntries(desk, original.id).map(e => e.key), ["original"]);
    assert.deepEqual(conversationEntries(desk).map(e => e.kind), ["message", "proposal", "goal"]);
    replacement.state = "declined";
    assert.equal(pendingRequestId(desk, original.id), undefined);
});

test("read receipts stay with the authorized topic and cannot become actionable again", () => {
    const first = goal("first");
    const second = goal("second");
    const plan = proposal("ta", first);
    const desk: SupervisionDeskState = {
        revision: 1, goals: [first, second], proposals: [plan, proposal("tb", second)],
        messages: [
            { id: "request", speaker: "user", topicId: "ta", text: "Read the introduction" },
            { id: "follow-up", speaker: "user", topicId: "ta", goalId: first.id, text: "What changed?" },
        ],
        explorations: [{
            id: "grant", topicId: "ta", state: "approved", revision: 2, paths: ["README.md"],
            repository: plan.repository, reason: "Check conventions", binding: plan.bindings.assistant, endpoint: "https://example.com",
        }],
    };
    assert.deepEqual(conversationEntries(desk, first.id).map(e => e.key), ["request", "grant", "follow-up", "first"]);
    assert.deepEqual(conversationEntries(desk, second.id).map(e => e.key), ["second"]);
    assert.equal(pendingRequestId(desk), undefined);
});

test("a returned candidate and published work cannot advance the next review or imply acceptance", () => {
    const task = goal("active");
    task.delegations.push({ id: "worker", revision: 2, state: "published", version: "v1", instruction: "Edit" });
    task.evidence = ["prior candidate"];
    assert.equal(goalStatus(task).label, "Running");
    task.state = "reviewing";
    task.evidence = [];
    assert.equal(goalStatus(task).label, "Verifying");
    task.evidence = ["exit 0"];
    assert.equal(goalStatus(task).label, "In review");
    task.state = "accepted";
    assert.equal(goalStatus(task).label, "Accepted");
});

test("only pending decisions require a response and stopping never counts as cancelled", () => {
    const task = goal("active");
    const decision = { id: "question", state: "pending", revision: 2, detail: "Allow another turn?" };
    task.decisions.push(decision);
    const desk = { goals: [task], messages: [], revision: 3 };
    assert.equal(goalStatus(task).label, "Needs approval");
    assert.equal(pendingRequestId(desk), task.id);
    assert.equal(pendingRequestId(desk, task.id), undefined);
    for (const state of ["unavailable", "expired", "declined", "approved"]) {
        decision.state = state;
        assert.equal(pendingRequestId(desk), undefined);
        assert.equal(goalStatus(task).label, state === "unavailable" ? "Decision unavailable" : "Running");
    }
    task.state = "stopping";
    assert.equal(goalStatus(task).label, "Stopping");
});

test("a declined last request with no turns left does not show a verifier running", () => {
    const task = goal("review");
    task.state = "reviewing";
    task.used = task.brief.maxTurns;
    task.remaining = 0;
    task.decisions.push({ id: "extra", revision: 1, state: "declined", detail: "Allow one extra turn?" });
    assert.equal(goalStatus(task).label, "Turn limit reached");
    task.decisions.push({ id: "next", revision: 1, state: "pending", detail: "Allow another attempt?" });
    assert.equal(goalStatus(task).label, "Needs approval");
    task.decisions[1].state = "approved";
    task.brief.maxTurns++;
    task.used++;
    assert.equal(goalStatus(task).label, "Verifying");
});

test("environment history keeps older active, unread and selected tasks visible and prioritizes requests", () => {
    const goals = Array.from({length: 10}, (_, i) => ({ ...goal(String(i)), state: "accepted" }));
    goals[6]!.state = "reviewing";
    goals[7]!.state = "blocked";
    const desk = { goals, revision: 1, messages: [] };
    const unread = new Set(["8"]);
    const history = historyGroup(desk, unread, "9");
    assert.deepEqual(history.tasks.filter(task => task.visible).map(task => task.goal.id),
        ["0", "1", "2", "3", "4", "6", "7", "8", "9"]);
    assert.equal(history.summary?.tone, "warning");
    goals[7]!.state = "failed";
    assert.equal(historyGroup(desk, unread).summary?.tone, "danger");
    goals[7]!.state = "accepted";
    assert.equal(historyGroup(desk, unread).summary?.tone, "live");
    goals[6]!.state = "accepted";
    assert.equal(historyGroup(desk, unread).summary?.tone, "unread");
    assert.equal(historyGroup(desk, new Set()).summary, undefined);
});
