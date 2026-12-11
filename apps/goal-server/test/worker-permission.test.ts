import assert from "node:assert/strict";
import test from "node:test";
import { join } from "node:path";
import { PERMISSION_PRESETS, type PermissionProfile } from "../../../packages/permission/src/index";
import type { Goal } from "../../../packages/runtime/src/domain";
import { projectInteractionView } from "../../../packages/runtime/src/interaction-view";
import { createApprovalCoordinator, createApprovalFixture, createAwaitingApprovalGoal } from "../../../packages/runtime/test/action-approval-fixtures";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { decideWorkerActionPermission } from "../src/runtime/worker-permission";

function review(goal: Goal, workspaceRoot: string, manualGoal: boolean, profile: PermissionProfile) {
    return decideWorkerActionPermission({ goal, workspaceRoot, manualGoal,
        readProfile: async () => ({ workspaceId: "fixture", revision: 0, profile }) });
}

function referenceRequest(workspace: string) {
    return createAwaitingApprovalGoal({ approvalKind: "sandbox", effectiveSandboxScope: {
        extraFiles: [{ canonicalPath: join(workspace, "..", "reference.txt"), access: "read", kind: "file" }],
        network: "none",
    } });
}

test("the same read request keeps its selected reviewer without changing unattended review", async () => {
    const root = "/fixture/workspace";
    const goal = referenceRequest(root);
    const allowed = { kind: "decided", decision: { kind: "approve" } };
    assert.deepEqual(await review(goal, root, true, PERMISSION_PRESETS.ask), { kind: "pending" });
    assert.deepEqual(await review(goal, root, true, PERMISSION_PRESETS.auto), allowed);
    assert.deepEqual(await review(goal, root, false, PERMISSION_PRESETS.ask), allowed);

    const toolPolicyWait = createAwaitingApprovalGoal();
    assert.deepEqual(await review(toolPolicyWait, root, true, PERMISSION_PRESETS.auto), { kind: "pending" });
    const denied = await review(goal, root, true, { ...PERMISSION_PRESETS.ask, approvals: "never" });
    assert.ok(denied.kind === "decided" && denied.decision.kind === "reject");
});

for (const decision of ["approve", "reject"] as const) {
    test(`a restored manual wait executes the controlled tool only on approval: ${decision}`, async () => {
        const fixture = await createApprovalFixture();
        try {
            const directory = join(fixture.workspaceRoot, "goals");
            const pending = referenceRequest(fixture.workspaceRoot);
            await new JsonFileGoalStore(directory).save(pending);
            const store = new JsonFileGoalStore(directory);
            const restored = await store.restore(pending.id);
            assert.ok(restored);
            const wait = projectInteractionView(restored);
            assert.ok(wait?.kind === "action_approval");
            assert.deepEqual(await review(restored, fixture.workspaceRoot, true, PERMISSION_PRESETS.ask), { kind: "pending" });
            assert.equal(fixture.calls.length, 0);
            const { coordinator } = createApprovalCoordinator(fixture, { store });
            const result = await coordinator.resume({
                ref: { goalId: restored.id, runId: wait.runId },
                action: decision === "approve"
                    ? { kind: "approve_action", actionId: wait.actionId, scope: "action" }
                    : { kind: "reject_action", actionId: wait.actionId, reason: "Do not use this reference." },
            });
            assert.equal(result.ok, true, JSON.stringify(result));
            assert.equal(fixture.calls.length, decision === "approve" ? 1 : 0);
            assert.equal((await store.restore(pending.id))?.state.run.pendingAction, undefined);
        } finally {
            await fixture.dispose();
        }
    });
}
