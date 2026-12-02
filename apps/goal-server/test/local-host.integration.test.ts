import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import type { Goal, GoalUserAction } from "../../../packages/runtime/src/index";
import {
    readSettingsSnapshot,
    resolveLazyGoalHomePaths,
    resolveWorkspaceHomePaths,
} from "../../../packages/config/src/index";
import { createBrowserSessionAccess } from "../../../packages/browser/src/index";
import { JsonFileGoalStore } from "../../../packages/storage/src/goal-store";
import { goalSnapshotPath } from "../../../packages/storage/src/goal-workspace-layout";
import { SupervisorOwnership } from "../../../packages/storage/src/supervisor-ownership";
import { TriggerStore } from "../../../packages/storage/src/trigger-store";
import { isSeatbeltSupported } from "../../../packages/sandbox/src/index";
import { createCompositionRoot } from "../src/composition-root";
import { LocalHost, ProjectClosingError } from "../src/local-host";
import {
    ProjectGoalUnreadableError,
    resolveLocalProjectIdentity,
    type ProjectInstance,
} from "../src/project-instance";
import { runServerSession } from "../src/cli";
import { DESKTOP_PROJECT_RUNTIME_ENV } from "../src/runtime";
import { resolveWorkspaceIdentityRoot } from "../src/runtime/workspace-identity";

const require = createRequire(import.meta.url);
require("./support/scripted-model-fetch.cjs");
const execFileAsync = promisify(execFile);

const GOAL_ID = "shared-goal";

test("a local host runs two projects and resumes a detached run after reopening", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    const host = new LocalHost({ env: environment.env, externalId: "local-host-test" });
    try {
        const [a, aAgain, b] = await Promise.all([
            host.openProject(environment.projectA),
            host.openProject(environment.projectA),
            host.openProject(environment.projectB),
        ]);
        assert.equal(aAgain, a, "concurrent opens of the same project share one instance");
        assert.notEqual(a.workspaceId, b.workspaceId);

        const aCreated = await a.createGoal({
            goalId: GOAL_ID,
            inputId: "a-create",
            intent: "Ask the user one question, then wait for input.",
        });
        const bCreated = await b.createGoal({
            goalId: GOAL_ID,
            inputId: "b-create",
            intent: "Ask the user one question, then wait for input.",
        });
        assert.notEqual(aCreated.state.run.id, bCreated.state.run.id, "projects keep separate runs for the same Goal ID");

        const [aWaiting, bWaiting] = await Promise.all([
            waitForGoal(a, GOAL_ID, (goal) => goal.state.run.status === "waiting"),
            waitForGoal(b, GOAL_ID, (goal) => goal.state.run.status === "waiting"),
        ]);
        const aAnswer = answerFor(aWaiting);
        const bAnswer = answerFor(bWaiting);

        await host.closeProject(a.workspaceId);
        await assert.rejects(a.readGoalState(GOAL_ID), /closed/i);
        await b.respond({
            goalId: GOAL_ID,
            runId: bWaiting.state.run.id,
            requestId: bAnswer.requestId,
            inputId: "b-answer",
            action: bAnswer.action,
        });
        const bCompleted = await waitForGoal(b, GOAL_ID, (goal) => goal.state.run.status === "completed");
        assert.equal(bCompleted.state.run.id, bWaiting.state.run.id);

        const reopened = await host.openProject(environment.projectA);
        assert.notEqual(reopened, a);
        const restored = await reopened.readGoalState(GOAL_ID);
        assert.ok(restored !== undefined);
        assert.equal(restored.state.run.id, aWaiting.state.run.id);
        assert.equal(restored.state.run.status, "waiting");
        assert.equal(restored.state.run.pendingInteraction?.requestId, aWaiting.state.run.pendingInteraction?.requestId);

        await reopened.respond({
            goalId: GOAL_ID,
            runId: aWaiting.state.run.id,
            requestId: aAnswer.requestId,
            inputId: "a-answer",
            action: aAnswer.action,
        });
        const aCompleted = await waitForGoal(reopened, GOAL_ID, (goal) => goal.state.run.status === "completed");
        assert.equal(aCompleted.state.run.id, aWaiting.state.run.id);
        assert.equal(aCompleted.state.run.pendingInteraction, undefined);
        assert.ok(
            aCompleted.state.messages.some((message) => message.role === "assistant"
                && message.runId === aWaiting.state.run.id
                && message.source.kind === "completion_candidate"),
            "the reopened run writes a committed completion answer",
        );

        await reopened.close();
        const reopenedAgain = await host.openProject(environment.projectA);
        assert.notEqual(reopenedAgain, reopened);
        assert.equal((await reopenedAgain.readGoalState(GOAL_ID))?.state.run.id, aWaiting.state.run.id);
    } finally {
        await host.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("the project interface restores a waiting Goal and its committed answer after reopening", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    const host = new LocalHost({ env: environment.env, externalId: "local-host-test" });
    const goalId = "interface-goal";
    try {
        let project = await host.openProject(environment.projectA);
        await project.createGoal({
            goalId,
            inputId: "interface-create",
            intent: "Ask the user one question, then wait for input.",
        });
        const waiting = await waitForGoal(project, goalId, (goal) => goal.state.run.status === "waiting");

        const listed = (await project.listGoals()).entries.find((entry) => entry.goalId === goalId);
        assert.equal(listed?.runStatus, "waiting");
        const createdReceipt = await project.readInput(goalId, "interface-create");
        assert.equal(createdReceipt.ok, true);
        if (!createdReceipt.ok || !createdReceipt.found) assert.fail("Expected the creation input receipt");
        assert.equal(createdReceipt.receipt.kind, "message");
        assert.equal(createdReceipt.receipt.status, "applied");
        assert.equal(createdReceipt.receipt.appliedRunId, waiting.state.run.id);
        const unknownReceipt = await project.readInput(goalId, "missing-input");
        assert.deepEqual(unknownReceipt, { ok: true, found: false });
        const state = await project.readState(goalId);
        assert.equal(state?.runStatus, "waiting");
        assert.equal(state?.interaction?.kind, "question");
        const interaction = await project.readInteraction(goalId);
        assert.equal(interaction?.view.kind, "question");
        assert.equal(interaction?.detail.kind, "question");
        if (interaction?.detail.kind !== "question") assert.fail("Expected a question interaction");
        const question = interaction.detail.questions[0];
        const option = question?.options[0];
        assert.ok(question !== undefined && option !== undefined);
        const firstSubscription = await project.subscribeGoal(goalId);
        assert.ok(firstSubscription !== undefined);
        const firstIterator = firstSubscription.events[Symbol.asyncIterator]();
        const firstEvent = await withTimeout(firstIterator.next(), 10_000, "No initial subscription sync");
        assert.equal(firstEvent.done, false);
        if (firstEvent.done) assert.fail("Expected an initial subscription sync");
        assert.equal(firstEvent.value.type, "state_sync");
        if (firstEvent.value.type !== "state_sync") assert.fail("Expected a state sync");
        assert.equal(firstEvent.value.state.runStatus, "waiting");
        firstSubscription.close();

        await host.closeProject(project.workspaceId);
        project = await host.openProject(environment.projectA);
        const restoredState = await project.readState(goalId);
        assert.equal(restoredState?.runId, waiting.state.run.id);
        assert.equal(restoredState?.runStatus, "waiting");
        const restoredInteraction = await project.readInteraction(goalId);
        assert.equal(restoredInteraction?.view.kind, "question");
        if (restoredInteraction?.view.kind !== "question") assert.fail("Expected the original question");

        const subscription = await project.subscribeGoal(goalId);
        assert.ok(subscription !== undefined);
        const iterator = subscription.events[Symbol.asyncIterator]();
        const sync = await withTimeout(iterator.next(), 10_000, "No reopened subscription sync");
        assert.equal(sync.done, false);
        if (sync.done) assert.fail("Expected a reopened subscription sync");
        assert.equal(sync.value.type, "state_sync");
        if (sync.value.type !== "state_sync") assert.fail("Expected a state sync");
        assert.equal(sync.value.state.interaction?.interactionId, restoredInteraction.view.interactionId);
        await iterator.return?.();

        await project.respond({
            goalId,
            runId: waiting.state.run.id,
            requestId: restoredInteraction.view.requestId,
            inputId: "interface-answer",
            action: {
                kind: "answer_ask_user",
                requestId: restoredInteraction.view.requestId,
                answers: [{ questionId: question.id, optionIds: [option.id] }],
            },
        });
        const completed = await waitForGoal(project, goalId, (goal) => goal.state.run.status === "completed");
        assert.equal(completed.state.run.id, waiting.state.run.id);

        const resubscription = await project.subscribeGoal(goalId);
        assert.ok(resubscription !== undefined);
        const resyncIterator = resubscription.events[Symbol.asyncIterator]();
        const resync = await withTimeout(resyncIterator.next(), 10_000, "No committed resubscription sync");
        assert.equal(resync.done, false);
        if (resync.done) assert.fail("Expected a committed resubscription sync");
        assert.equal(resync.value.type, "state_sync");
        if (resync.value.type !== "state_sync") assert.fail("Expected a state sync");
        assert.equal(resync.value.state.runStatus, "completed");
        resubscription.close();

        const messages = await project.readMessages(goalId, { limit: 50 });
        assert.equal(messages.ok, true);
        if (!messages.ok) assert.fail("Expected committed messages");
        assert.ok(messages.messages.some((message) => message.role === "assistant"
            && message.runId === waiting.state.run.id));
        const answeredReceipt = await project.readInput(goalId, "interface-answer");
        assert.equal(answeredReceipt.ok, true);
        if (!answeredReceipt.ok || !answeredReceipt.found) assert.fail("Expected the answer receipt");
        assert.equal(answeredReceipt.receipt.kind, "respond");
        assert.equal(answeredReceipt.receipt.status, "applied");
        const staleDetail = await project.readInteractionDetail(goalId, {
            runId: restoredInteraction.view.runId,
            interactionId: restoredInteraction.view.interactionId,
        });
        assert.equal(staleDetail.ok, false);
        if (staleDetail.ok) assert.fail("Expected the answered interaction to be stale");
        assert.equal(staleDetail.code, "INTERACTION_NOT_WAITING");
    } finally {
        await host.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("a project subscription receives Worker generation and its committed answer", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    environment.env.SCRIPTED_MODEL_STREAM_TEXT = "Drafting the answer";
    const host = new LocalHost({ env: environment.env, externalId: "local-host-test" });
    const goalId = "interface-live-output";
    try {
        const project = await host.openProject(environment.projectA);
        await project.createGoal({
            goalId,
            inputId: "interface-live-output-create",
            intent: "Ask the user one question, then wait for input.",
        });
        const waiting = await waitForGoal(project, goalId, (goal) => goal.state.run.status === "waiting");
        const interaction = await project.readInteraction(goalId);
        if (interaction?.view.kind !== "question" || interaction.detail.kind !== "question") {
            assert.fail("Expected the scripted question");
        }
        const question = interaction.detail.questions[0];
        const option = question?.options[0];
        assert.ok(question !== undefined && option !== undefined);

        const subscription = await project.subscribeGoal(goalId);
        assert.ok(subscription !== undefined);
        const iterator = subscription.events[Symbol.asyncIterator]();
        const initial = await withTimeout(iterator.next(), 10_000, "No initial project subscription state");
        assert.equal(initial.done, false);
        if (initial.done) assert.fail("Expected the initial project subscription state");
        assert.equal(initial.value.type, "state_sync");

        await project.respond({
            goalId,
            runId: waiting.state.run.id,
            requestId: interaction.view.requestId,
            inputId: "interface-live-output-answer",
            action: {
                kind: "answer_ask_user",
                requestId: interaction.view.requestId,
                answers: [{ questionId: question.id, optionIds: [option.id] }],
            },
        });

        let sawGeneration = false;
        let sawCommittedAnswer = false;
        const deadline = Date.now() + 30_000;
        while (!sawCommittedAnswer && Date.now() < deadline) {
            const next = await withTimeout(iterator.next(), 10_000, "No project subscription event");
            if (next.done) assert.fail("Project subscription closed before the committed answer");
            const event = next.value;
            if (event.type === "worker" && event.event.activity.kind === "assistant_text_delta") {
                if (event.event.activity.text.includes("Drafting the answer")) sawGeneration = true;
            }
            if (event.type === "committed_answer" && event.push.runId === waiting.state.run.id) {
                assert.equal(sawGeneration, true, "The committed answer arrived without a prior generation fragment");
                assert.match(event.push.message.content, /Option A/);
                sawCommittedAnswer = true;
            }
        }
        assert.equal(sawCommittedAnswer, true, "The open subscription did not receive the committed answer");
        subscription.close();
        const completed = await waitForGoal(project, goalId, (goal) => goal.state.run.status === "completed");
        assert.equal(completed.state.run.id, waiting.state.run.id);
    } finally {
        await host.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("host settings writes validate versions with every project closed", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    const host = new LocalHost({ env: environment.env, externalId: "local-host-test" });
    try {
        const project = await host.openProject(environment.projectA);
        await host.closeProject(project.workspaceId);
        const settingsFile = resolveLazyGoalHomePaths(environment.env).settingsFile;
        await writeFile(settingsFile, '{\n  "providers": {}\n}\n', { mode: 0o600 });
        const snapshot = await readSettingsSnapshot(settingsFile);
        assert.ok(snapshot !== undefined);
        const written = await host.writeSettings({
            expected: snapshot.version,
            edits: [{
                path: ["providers", "openai"],
                value: { main: { apiKey: "sk-test", models: [{ id: "model", contextWindow: 1024 }] } },
            }],
        });
        assert.equal(written.ok, true);
        if (!written.ok) assert.fail("Expected the settings write to succeed");
        assert.match(await readFile(settingsFile, "utf8"), /sk-test/);
        const conflict = await host.writeSettings({
            expected: snapshot.version,
            edits: [{ path: ["providers", "openai"], value: {} }],
        });
        assert.deepEqual(conflict, { ok: false, error: "settings_conflict" });
        assert.match(await readFile(settingsFile, "utf8"), /sk-test/);

        const pending = host.writeSettings({
            expected: written.version,
            edits: [{ path: ["providers", "openai", "main", "apiKey"], value: "sk-final" }],
        });
        await host.close();
        assert.match(await readFile(settingsFile, "utf8"), /sk-final/);
        assert.equal((await pending).ok, true);
        await assert.rejects(host.writeSettings({ expected: written.version, edits: [] }), /closed/i);
    } finally {
        await host.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("the project interface reviews and resumes an approval after reopening", { timeout: 120_000, skip: !isSeatbeltSupported() }, async () => {
    const environment = await createEnvironment();
    const host = new LocalHost({ env: environment.env, externalId: "local-host-test" });
    const goalId = "interface-approval";
    try {
        let project = await host.openProject(environment.projectA);
        await project.createGoal({
            goalId,
            inputId: "interface-approval-create",
            intent: "Run the approval fixture",
        });
        const waiting = await waitForGoal(project, goalId, (goal) =>
            goal.state.run.pendingAction?.status === "awaiting_approval");
        const actionId = waiting.state.run.pendingAction?.action.actionId;
        assert.ok(actionId !== undefined);

        await host.closeProject(project.workspaceId);
        project = await host.openProject(environment.projectA);
        const interaction = await project.readInteraction(goalId);
        assert.equal(interaction?.view.kind, "action_approval");
        assert.equal(interaction?.detail.kind, "action_approval");
        if (interaction?.view.kind !== "action_approval" || interaction.detail.kind !== "action_approval") {
            assert.fail("Expected the original approval wait");
        }
        assert.equal(interaction.view.actionId, actionId);
        assert.equal(interaction.detail.actionId, actionId);

        const review = await project.reviewActionApproval(goalId, {
            runId: waiting.state.run.id,
            actionId,
            input: interaction.detail.input,
            scope: "action",
        });
        assert.equal(review.ok, true, JSON.stringify(review));
        if (!review.ok) assert.fail("Expected an approval review");

        await assert.rejects(project.respond({
            goalId,
            runId: waiting.state.run.id,
            requestId: actionId,
            inputId: "interface-approval-stale",
            action: {
                kind: "approve_action_revision",
                actionId,
                input: review.review.finalInput,
                reviewRef: "stale-review",
                approvalInputId: "interface-approval-stale",
            },
        }), /not applied/i);
        assert.equal(
            (await project.readGoalState(goalId))?.state.run.pendingAction?.status,
            "awaiting_approval",
        );

        await project.respond({
            goalId,
            runId: waiting.state.run.id,
            requestId: actionId,
            inputId: "interface-approval-answer",
            action: {
                kind: "approve_action_revision",
                actionId,
                input: review.review.finalInput,
                reviewRef: review.review.reviewRef,
                approvalInputId: "interface-approval-answer",
            },
        });
        const completed = await waitForGoal(project, goalId, (goal) =>
            goal.state.run.status === "completed" || goal.state.run.status === "failed");
        assert.equal(completed.state.run.status, "completed", JSON.stringify(completed.state.run));
        assert.equal(completed.state.run.id, waiting.state.run.id);
        assert.equal(await readFile(join(environment.projectA, "approved.txt"), "utf8"), "approved");
    } finally {
        await host.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("the project interface resumes a confirmed Worker exit with explicit acknowledgement", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    environment.env.SCRIPTED_MODEL_HANG_INTENT = "Hang while running";
    environment.env.SCRIPTED_MODEL_HANG_MARKER = join(environment.root, "hang.marker");
    const host = new LocalHost({ env: environment.env, externalId: "local-host-test" });
    const goalId = "interface-recovery";
    try {
        const project = await host.openProject(environment.projectA);
        await project.createGoal({
            goalId,
            inputId: "interface-recovery-create",
            intent: "Hang while running",
        });
        const running = await waitForGoal(project, goalId, (goal) => goal.state.run.status === "running");
        const subscription = await project.subscribeGoal(goalId);
        assert.ok(subscription !== undefined);
        const iterator = subscription.events[Symbol.asyncIterator]();
        await waitForFile(environment.env.SCRIPTED_MODEL_HANG_MARKER ?? "", "The scripted model call did not start");
        await killWorkerProcesses();

        let recoveryStateObserved = false;
        const recoveryDeadline = Date.now() + 15_000;
        while (!recoveryStateObserved && Date.now() < recoveryDeadline) {
            const next = await withTimeout(iterator.next(), 10_000, "No project subscription recovery state");
            if (next.done) assert.fail("Project subscription closed before reporting recovery");
            if (next.value.type === "state_sync" && next.value.state.needsRecovery) recoveryStateObserved = true;
        }
        assert.equal(recoveryStateObserved, true, "The open subscription did not report Worker recovery");
        subscription.close();

        let acknowledgementError: unknown;
        let lastResumeError: unknown;
        const deadline = Date.now() + 30_000;
        for (let attempt = 0; Date.now() < deadline && acknowledgementError === undefined; attempt += 1) {
            const checkpoint = await project.readGoalState(goalId);
            assert.ok(checkpoint !== undefined);
            try {
                await project.resume({
                    goalId,
                    runId: running.state.run.id,
                    commitRevision: checkpoint.state.commitRevision ?? 0,
                    inputId: `interface-recovery-probe-${attempt}`,
                });
                assert.fail("An unacknowledged running Goal must not resume");
            } catch (error) {
                lastResumeError = error;
                if (/acknowledg/i.test(String(error))) acknowledgementError = error;
                else await new Promise((resolve) => setTimeout(resolve, 25));
            }
        }
        assert.ok(
            acknowledgementError !== undefined,
            `Expected the Worker exit to become recoverable; last error ${String(lastResumeError)}`,
        );

        const checkpoint = await project.readGoalState(goalId);
        assert.ok(checkpoint !== undefined);
        const checkpointRevision = checkpoint.state.commitRevision ?? 0;
        await assert.rejects(project.resume({
            goalId,
            runId: running.state.run.id,
            commitRevision: checkpointRevision + 1,
            inputId: "interface-recovery-stale-revision",
            acknowledgeUnknownEffects: true,
        }), /current checkpoint/i);

        const resumed = await project.resume({
            goalId,
            runId: running.state.run.id,
            commitRevision: checkpointRevision,
            inputId: "interface-recovery-valid",
            acknowledgeUnknownEffects: true,
        });
        assert.equal(resumed.runId, running.state.run.id);
        const question = await waitForGoal(project, goalId, (goal) => goal.state.run.status === "waiting");
        assert.equal(question.state.run.id, running.state.run.id);
        const interaction = await project.readInteraction(goalId);
        assert.equal(interaction?.view.kind, "question");
        if (interaction?.detail.kind !== "question") assert.fail("Expected a question after recovery");
        const firstQuestion = interaction.detail.questions[0];
        const firstOption = firstQuestion?.options[0];
        assert.ok(firstQuestion !== undefined && firstOption !== undefined);
        if (interaction.view.kind !== "question") assert.fail("Expected a question interaction");
        await project.respond({
            goalId,
            runId: running.state.run.id,
            requestId: interaction.view.requestId,
            inputId: "interface-recovery-answer",
            action: {
                kind: "answer_ask_user",
                requestId: interaction.view.requestId,
                answers: [{ questionId: firstQuestion.id, optionIds: [firstOption.id] }],
            },
        });
        const completed = await waitForGoal(project, goalId, (goal) => goal.state.run.status === "completed");
        assert.equal(completed.state.run.id, running.state.run.id);
    } finally {
        await host.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("project subscriptions isolate two projects that share a Goal ID", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    const host = new LocalHost({ env: environment.env, externalId: "local-host-test" });
    const goalId = "shared-interface-goal";
    try {
        const [a, b] = await Promise.all([
            host.openProject(environment.projectA),
            host.openProject(environment.projectB),
        ]);
        await a.createGoal({ goalId, inputId: "a-interface-create", intent: "Ask the user one question, then wait for input." });
        await b.createGoal({ goalId, inputId: "b-interface-create", intent: "Ask the user one question, then wait for input." });
        const [aWaiting, bWaiting] = await Promise.all([
            waitForGoal(a, goalId, (goal) => goal.state.run.status === "waiting"),
            waitForGoal(b, goalId, (goal) => goal.state.run.status === "waiting"),
        ]);
        assert.notEqual(aWaiting.state.run.id, bWaiting.state.run.id);

        const aSubscription = await a.subscribeGoal(goalId);
        const bSubscription = await b.subscribeGoal(goalId);
        assert.ok(aSubscription !== undefined && bSubscription !== undefined);
        const [aSync, bSync] = await Promise.all([
            withTimeout(aSubscription.events[Symbol.asyncIterator]().next(), 10_000, "Project A subscription did not sync"),
            withTimeout(bSubscription.events[Symbol.asyncIterator]().next(), 10_000, "Project B subscription did not sync"),
        ]);
        assert.equal(aSync.done, false);
        assert.equal(bSync.done, false);
        if (aSync.done || bSync.done) assert.fail("Expected both subscriptions to sync");
        assert.equal(aSync.value.type, "state_sync");
        assert.equal(bSync.value.type, "state_sync");
        if (aSync.value.type !== "state_sync" || bSync.value.type !== "state_sync") {
            assert.fail("Expected state syncs");
        }
        assert.equal(aSync.value.state.runId, aWaiting.state.run.id);
        assert.equal(bSync.value.state.runId, bWaiting.state.run.id);

        const aInteraction = await a.readInteraction(goalId);
        if (aInteraction?.view.kind !== "question" || aInteraction.detail.kind !== "question") {
            assert.fail("Expected project A's question");
        }
        const aQuestion = aInteraction.detail.questions[0];
        const aOption = aQuestion?.options[0];
        assert.ok(aQuestion !== undefined && aOption !== undefined);
        await a.respond({
            goalId,
            runId: aWaiting.state.run.id,
            requestId: aInteraction.view.requestId,
            inputId: "a-interface-answer",
            action: {
                kind: "answer_ask_user",
                requestId: aInteraction.view.requestId,
                answers: [{ questionId: aQuestion.id, optionIds: [aOption.id] }],
            },
        });
        const aCompleted = await waitForGoal(a, goalId, (goal) => goal.state.run.status === "completed");
        assert.equal(aCompleted.state.run.id, aWaiting.state.run.id);
        assert.equal((await b.readState(goalId))?.runStatus, "waiting");
        assert.equal((await b.readInteraction(goalId))?.view.runId, bWaiting.state.run.id);
        aSubscription.close();
        bSubscription.close();
    } finally {
        await host.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("a failed project startup releases its lock and leaves other projects usable", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    const host = new LocalHost({ env: environment.env, externalId: "local-host-test" });
    try {
        const homePaths = resolveLazyGoalHomePaths(environment.env);
        const workspacePaths = await resolveWorkspaceHomePaths(
            homePaths,
            await resolveWorkspaceIdentityRoot(environment.projectA),
        );
        const blockedTriggerPath = join(workspacePaths.workspaceDirectory, "triggers.db");
        await mkdir(blockedTriggerPath, { recursive: true });

        await assert.rejects(host.openProject(environment.projectA), /EISDIR|directory|illegal operation/i);

        const b = await host.openProject(environment.projectB);
        const bCreated = await b.createGoal({
            goalId: "project-b-goal",
            inputId: "b-create",
            intent: "Ask the user one question, then wait for input.",
        });
        const bWaiting = await waitForGoal(b, bCreated.id, (goal) => goal.state.run.status === "waiting");

        await rm(blockedTriggerPath, { recursive: true, force: true });
        const a = await host.openProject(environment.projectA);
        const aCreated = await a.createGoal({
            goalId: "project-a-goal",
            inputId: "a-create",
            intent: "Ask the user one question, then wait for input.",
        });
        const aWaiting = await waitForGoal(a, aCreated.id, (goal) => goal.state.run.status === "waiting");

        assert.equal(bWaiting.state.run.status, "waiting");
        assert.equal(aWaiting.state.run.status, "waiting");
        assert.notEqual(a.workspaceId, b.workspaceId);
    } finally {
        await host.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("the host reports incomplete project startup cleanup", async (context) => {
    const environment = await createEnvironment();
    const host = new LocalHost({ env: environment.env });
    try {
        const workspacePaths = await resolveWorkspaceHomePaths(
            resolveLazyGoalHomePaths(environment.env), await resolveWorkspaceIdentityRoot(environment.projectA),
        );
        await mkdir(join(workspacePaths.workspaceDirectory, "triggers.db"), { recursive: true });

        const release = SupervisorOwnership.prototype.close;
        context.mock.method(SupervisorOwnership.prototype, "close", async function (this: SupervisorOwnership) {
            await release.call(this);
            throw new Error("Lock cleanup failed");
        }, { times: 1 });

        let startupFailure: unknown;
        await assert.rejects(host.openProject(environment.projectA), (error: unknown) => {
            startupFailure = error;
            return error instanceof AggregateError && /cleanup was incomplete/.test(error.message);
        });
        await assert.rejects(host.close(), (error: unknown) => error instanceof AggregateError
            && error.errors.includes(startupFailure));
    } finally {
        await host.close().catch(() => undefined);
        await environment.cleanup();
    }
});

test("project close reports an unsettled operation and retains ownership until it settles", { timeout: 15_000 }, async (context) => {
    const environment = await createEnvironment();
    const host = new LocalHost({ env: environment.env });
    const otherHost = new LocalHost({ env: environment.env });
    const releaseRead = Promise.withResolvers<undefined>();
    const releasedLock = Promise.withResolvers<void>();
    try {
        const project = await host.openProject(environment.projectA);
        const restore = JsonFileGoalStore.prototype.restore;
        context.mock.method(JsonFileGoalStore.prototype, "restore", function (this: JsonFileGoalStore, goalId: string) {
            return goalId === "blocked-read" ? releaseRead.promise : restore.call(this, goalId);
        });
        const close = SupervisorOwnership.prototype.close;
        context.mock.method(SupervisorOwnership.prototype, "close", async function (this: SupervisorOwnership) {
            await close.call(this);
            releasedLock.resolve();
        });
        const read = project.readGoalState("blocked-read");
        await assert.rejects(host.closeProject(project.workspaceId), /did not settle within the grace period/);
        await assert.rejects(otherHost.openProject(environment.projectA), /locked/i);
        releaseRead.resolve(undefined);
        await read;
        await releasedLock.promise;
        await otherHost.openProject(environment.projectA);
    } finally {
        releaseRead.resolve(undefined);
        await host.close().catch(() => undefined);
        await otherHost.close();
        await environment.cleanup();
    }
});

test("reopening a project that is still closing fails fast and succeeds after settlement", { timeout: 20_000 }, async (context) => {
    const environment = await createEnvironment();
    const host = new LocalHost({ env: environment.env });
    const releaseRead = Promise.withResolvers<undefined>();
    const releasedLock = Promise.withResolvers<void>();
    try {
        const projectA = await host.openProject(environment.projectA);
        const projectB = await host.openProject(environment.projectB);
        const restore = JsonFileGoalStore.prototype.restore;
        context.mock.method(JsonFileGoalStore.prototype, "restore", function (this: JsonFileGoalStore, goalId: string) {
            return goalId === "blocked-read" ? releaseRead.promise : restore.call(this, goalId);
        });
        const closeOwnership = SupervisorOwnership.prototype.close;
        context.mock.method(SupervisorOwnership.prototype, "close", async function (this: SupervisorOwnership) {
            await closeOwnership.call(this);
            releasedLock.resolve();
        });
        const read = projectA.readGoalState("blocked-read");
        await assert.rejects(host.closeProject(projectA.workspaceId), /did not settle within the grace period/);

        // 关闭请求已超时，但资源仍在结算：同一宿主重开立即报告仍在关闭。
        await assert.rejects(host.openProject(environment.projectA), (error: unknown) => error instanceof ProjectClosingError);
        assert.deepEqual(host.listProjects().map((item) => item.workspaceId), [projectB.workspaceId]);
        // 其他项目在 A 结算期间仍可受理请求。
        assert.equal(await projectB.readGoalState("missing-goal"), undefined);

        releaseRead.resolve(undefined);
        await read;
        await releasedLock.promise;
        const reopened = await waitForProjectOpen(host, environment.projectA);
        assert.equal(reopened.workspaceId, projectA.workspaceId, "settlement releases the lock for the same workspace identity");
    } finally {
        releaseRead.resolve(undefined);
        await host.close().catch(() => undefined);
        await environment.cleanup();
    }
});

test("a blocked Run is cancelled after its execution owner exits", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    environment.env[DESKTOP_PROJECT_RUNTIME_ENV] = "1";
    environment.env.SCRIPTED_MODEL_WAIT_INTENT = "Wait until the operator authorizes.";
    const goalId = "blocked-owner-exit-goal";
    const host = new LocalHost({ env: environment.env });
    const restartedHost = new LocalHost({ env: environment.env });
    try {
        const project = await host.openProject(environment.projectA);
        await project.createGoal({
            goalId,
            inputId: "blocked-create",
            intent: "Wait until the operator authorizes.",
        });
        const waiting = await waitForGoal(project, goalId, (goal) => goal.state.run.status === "waiting");
        const state = await project.readState(goalId);
        assert.equal(state?.waitingFor, "blocked");
        assert.equal(state?.executionOwner, true);
        const runId = waiting.state.run.id;
        const messageIds = waiting.state.messages.map((message) => message.messageId);

        await killWorkerProcesses();

        const cancelled = await waitForGoal(project, goalId, (goal) => goal.state.run.status === "cancelled");
        assert.equal(cancelled.state.run.id, runId);
        assert.deepEqual(cancelled.state.messages.map((message) => message.messageId), messageIds,
            "committed history is preserved");
        const settled = await project.readState(goalId);
        assert.equal(settled?.queuePaused, true, "the next queue round stays paused");
        assert.equal(settled?.needsRecovery, false);

        const port = project.createGoalApiPort();
        assert.ok(port.readActivity !== undefined);
        const activity = await port.readActivity(goalId, {});
        assert.equal(activity.ok, true);
        if (!activity.ok) assert.fail("expected an activity page");
        const run = activity.page.runs.find((item) => item.runId === runId);
        assert.equal(run?.status, "cancelled");
        assert.match(run?.terminalDetail?.message ?? "", /execution process exited/);

        // 重复观察与重启都不会重新派发原 Run。
        await project.listGoals();
        await new Promise((resolve) => setTimeout(resolve, 250));
        assert.equal((await project.readGoalState(goalId))?.state.run.status, "cancelled");
        await host.close().catch(() => undefined);
        const reopened = await restartedHost.openProject(environment.projectA);
        assert.equal((await reopened.readGoalState(goalId))?.state.run.id, runId);
        assert.equal((await reopened.readGoalState(goalId))?.state.run.status, "cancelled");
    } finally {
        await host.close().catch(() => undefined);
        await restartedHost.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("a settled unreadable Goal is isolated while the project opens normally", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    const isolatedGoalId = "isolated-goal";
    const readableGoalId = "readable-goal";
    const firstHost = new LocalHost({ env: environment.env });
    const secondHost = new LocalHost({ env: environment.env });
    try {
        const project = await firstHost.openProject(environment.projectA);
        await project.createGoal({
            goalId: readableGoalId,
            inputId: "readable-create",
            intent: "Ask the user one question, then wait for input.",
        });
        await waitForGoal(project, readableGoalId, (goal) => goal.state.run.status === "waiting");
        await project.createGoal({
            goalId: isolatedGoalId,
            inputId: "isolated-create",
            intent: "Ask the user one question, then wait for input.",
        });
        const waiting = await waitForGoal(project, isolatedGoalId, (goal) => goal.state.run.status === "waiting");
        const answer = answerFor(waiting);
        await project.respond({
            goalId: isolatedGoalId,
            runId: waiting.state.run.id,
            requestId: answer.requestId,
            inputId: "isolated-answer",
            action: answer.action,
        });
        await waitForGoal(project, isolatedGoalId, (goal) => goal.state.run.status === "completed");
        await firstHost.close();

        const identity = await resolveLocalProjectIdentity(environment.projectA, environment.env);
        const snapshotPath = goalSnapshotPath(join(identity.dataDirectory, "goals"), isolatedGoalId);
        const corrupted = "{\"metadata\":{\"schemaVersion\":1}}";
        await writeFile(snapshotPath, corrupted);

        const reopened = await secondHost.openProject(environment.projectA);
        assert.deepEqual(reopened.unreadableGoals(), [{ goalId: isolatedGoalId, category: "invalid_snapshot" }]);
        assert.equal(await readFile(snapshotPath, "utf8"), corrupted, "the isolated snapshot keeps its original bytes");
        assert.equal((await reopened.readGoalState(readableGoalId))?.state.run.status, "waiting");
        const catalog = await reopened.listGoals();
        assert.equal(catalog.entries.some((entry) => entry.goalId === isolatedGoalId), false);
        assert.equal(catalog.unreadableCount, 1);
    } finally {
        await firstHost.close().catch(() => undefined);
        await secondHost.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("opening refuses a project whose pending-recovery Goal snapshot is unreadable", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    const goalId = "unreadable-recovery-goal";
    const firstHost = new LocalHost({ env: environment.env });
    const secondHost = new LocalHost({ env: environment.env });
    try {
        const project = await firstHost.openProject(environment.projectA);
        await project.createGoal({
            goalId,
            inputId: "unreadable-create",
            intent: "Ask the user one question, then wait for input.",
        });
        await waitForGoal(project, goalId, (goal) => goal.state.run.status === "waiting");
        await firstHost.close();

        const identity = await resolveLocalProjectIdentity(environment.projectA, environment.env);
        const snapshotPath = goalSnapshotPath(join(identity.dataDirectory, "goals"), goalId);
        const original = await readFile(snapshotPath, "utf8");
        const corrupted = original.slice(0, Math.floor(original.length / 2));
        await writeFile(snapshotPath, corrupted);

        await assert.rejects(secondHost.openProject(environment.projectA), (error: unknown) => {
            assert.ok(error instanceof ProjectGoalUnreadableError);
            assert.equal(error.diagnosis.goalId, goalId);
            assert.equal(error.diagnosis.category, "invalid_snapshot");
            return true;
        });
        assert.equal(await readFile(snapshotPath, "utf8"), corrupted, "the refused snapshot keeps its original bytes");
        const triggers = new TriggerStore(join(identity.dataDirectory, "triggers.db"));
        try {
            assert.equal(triggers.workerRecovery(goalId)?.status, "pending", "recovery evidence is preserved");
        } finally {
            triggers.close();
        }
    } finally {
        await firstHost.close().catch(() => undefined);
        await secondHost.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("the Web entry shares project creation and interaction routing", { timeout: 90_000 }, async (context) => {
    const environment = await createEnvironment();
    const access = createBrowserSessionAccess();
    let root: Awaited<ReturnType<typeof createCompositionRoot>> | undefined;
    try {
        root = await createCompositionRoot({
            cwd: environment.projectA,
            env: environment.env,
            httpMiddleware: access.middleware,
            exitPort: { exit() {} },
        });
        const launchReady = Promise.withResolvers<string>();
        void runServerSession(root, access, (url) => launchReady.resolve(url)).catch(() => undefined);
        const launchUrl = new URL(await withTimeout(launchReady.promise, 10_000, "Web server did not start"));
        const origin = launchUrl.origin;
        const token = launchUrl.hash.slice(1);
        const request = async (path: string, method: string, body?: unknown) => {
            const response = await fetch(`${origin}${path}`, {
                method,
                headers: {
                    authorization: `Bearer ${token}`,
                    origin,
                    ...(body === undefined ? {} : { "content-type": "application/json" }),
                },
                ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            });
            const text = await response.text();
            return {
                status: response.status,
                body: text.length === 0 || !text.startsWith("{") ? {} : JSON.parse(text) as Record<string, unknown>,
            };
        };

        const settingsFile = resolveLazyGoalHomePaths(environment.env).settingsFile;
        await writeFile(settingsFile, '{\n  "providers": {}\n}\n', { mode: 0o600 });
        const settingsRead = await request("/api/settings", "GET");
        assert.equal(settingsRead.status, 200, JSON.stringify(settingsRead.body));
        const settingsVersion = (settingsRead.body.settings as { readonly version?: unknown } | undefined)?.version;
        assert.ok(settingsVersion !== undefined);
        const settingsWrite = await request("/api/settings", "PATCH", {
            expected: settingsVersion,
            edits: [{
                path: ["providers", "openai", "web-test"],
                value: { apiKey: "sk-web-test", models: [{ id: "text-model", contextWindow: 1024 }] },
            }],
        });
        assert.equal(settingsWrite.status, 200, JSON.stringify(settingsWrite.body));
        assert.match(await readFile(settingsFile, "utf8"), /sk-web-test/);

        const created = await request("/api/control", "POST", {
            kind: "create_session",
            intentId: "web-work",
            goalId: "web-goal",
            inputId: "web-work",
            intent: "Ask the user one question, then wait for input.",
            modelId: "test-model",
        });
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const createdReceipt = await request("/api/goals/web-goal/inputs/web-work", "GET");
        assert.equal(createdReceipt.status, 200, JSON.stringify(createdReceipt.body));
        const createdReceiptBody = createdReceipt.body.receipt as { readonly kind?: unknown; readonly status?: unknown } | undefined;
        assert.equal(createdReceiptBody?.kind, "message");
        assert.equal(createdReceiptBody?.status, "applied");

        const goals = new JsonFileGoalStore(root.goalsDirectory);
        const waiting = await waitForStoredGoal(goals, "web-goal", (goal) => goal.state.run.status === "waiting");
        const answer = answerFor(waiting);
        const rejected = await request("/api/goals/web-goal/inputs", "POST", {
            kind: "respond",
            inputId: "web-invalid-answer",
            runId: waiting.state.run.id,
            requestId: answer.requestId,
            response: {
                kind: "answer_ask_user",
                answers: answer.action.answers.map((item) => ({ ...item, optionIds: ["invalid-option"] })),
            },
        });
        assert.equal(rejected.status, 409, JSON.stringify(rejected.body));
        assert.equal(rejected.body.error, "INTERACTION_MISMATCH");
        assert.equal((await goals.restore("web-goal"))?.state.run.pendingInteraction?.requestId, answer.requestId);
        const response = await request("/api/goals/web-goal/inputs", "POST", {
            kind: "respond",
            inputId: "web-answer",
            runId: waiting.state.run.id,
            requestId: answer.requestId,
            response: {
                kind: "answer_ask_user",
                answers: answer.action.answers,
            },
        });
        assert.equal(response.status, 202, JSON.stringify(response.body));
        const completed = await waitForStoredGoal(goals, "web-goal", (goal) => goal.state.run.status === "completed");
        assert.equal(completed.state.run.id, waiting.state.run.id);

        await context.test("responds to a real Worker approval", { skip: !isSeatbeltSupported() }, async () => {
            const approvalGoalId = "web-approval";
            const created = await request("/api/control", "POST", {
                kind: "create_session",
                intentId: "web-approval-create",
                inputId: "web-approval-create",
                goalId: approvalGoalId,
                intent: "Run the approval fixture",
                modelId: "test-model",
            });
            assert.equal(created.status, 202, JSON.stringify(created.body));
            const waiting = await waitForStoredGoal(goals, approvalGoalId, (goal) =>
                goal.state.run.pendingAction?.status === "awaiting_approval");
            const actionId = waiting.state.run.pendingAction?.action.actionId;
            assert.ok(actionId !== undefined);
            const input = { kind: "respond", runId: waiting.state.run.id, requestId: actionId };
            const inputsUrl = `/api/goals/${approvalGoalId}/inputs`;
            const stale = await request(inputsUrl, "POST", {
                ...input, inputId: "web-stale-approval",
                response: { kind: "approve_action_revision", actionId, input: { command: "true" }, reviewRef: "stale-review" },
            });
            assert.equal(stale.status, 409, JSON.stringify(stale.body));
            const approved = await request(inputsUrl, "POST", {
                ...input, inputId: "web-approve", response: { kind: "approve_action", actionId },
            });
            assert.equal(approved.status, 202, JSON.stringify(approved.body));
            assert.equal(await readFile(join(environment.projectA, "approved.txt"), "utf8"), "approved");
            const completed = await waitForStoredGoal(goals, approvalGoalId, (goal) =>
                goal.state.run.status === "completed" || goal.state.run.status === "failed");
            assert.equal(completed.state.run.status, "completed", JSON.stringify(completed.state.run));
            assert.equal(completed.state.run.id, waiting.state.run.id);
        });

        const { project } = await root.openProject(access.externalId);
        await root.shutdownCoordinator.shutdown();
        await assert.rejects(project.readGoalState("web-goal"), /closed/i);
    } finally {
        await root?.shutdownCoordinator.shutdown().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

async function killWorkerProcesses(): Promise<void> {
    if (process.platform === "win32") return;
    try {
        const { stdout } = await execFileAsync("ps", ["-axo", "pid=,ppid=,command="]);
        for (const line of stdout.split("\n")) {
            const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
            if (match === null || Number(match[2]) !== process.pid
                || !match[3]?.includes("worker-process-entry")) continue;
            try { process.kill(Number(match[1]), "SIGKILL"); } catch { /* Worker already exited. */ }
        }
    } catch {
        // 清理只用于避免测试进程遗留 Worker；失败不覆盖测试结果。
    }
}
interface TestEnvironment {
    readonly root: string;
    readonly projectA: string;
    readonly projectB: string;
    readonly env: NodeJS.ProcessEnv;
    readonly cleanup: () => Promise<void>;
}

test("host exit terminates the Worker while project close keeps it adoptable", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    const firstHost = new LocalHost({ env: environment.env, externalId: "local-host-test" });
    const secondHost = new LocalHost({ env: environment.env, externalId: "local-host-test" });
    const goalId = "host-exit-goal";
    try {
        const project = await firstHost.openProject(environment.projectA);
        await project.createGoal({
            goalId,
            inputId: "host-exit-create",
            intent: "Ask the user one question, then wait for input.",
        });
        const waiting = await waitForGoal(project, goalId, (goal) => goal.state.run.status === "waiting");

        await firstHost.closeProject(project.workspaceId);
        const adopted = await firstHost.openProject(environment.projectA);
        assert.equal((await adopted.readState(goalId))?.needsRecovery, false);
        assert.equal((await adopted.readGoalState(goalId))?.state.run.status, "waiting");

        await firstHost.close();

        const restarted = await secondHost.openProject(environment.projectA);
        const recovered = await restarted.readState(goalId);
        assert.equal(recovered?.runStatus, "waiting");
        assert.equal(recovered?.needsRecovery, true);

        const checkpoint = await restarted.readGoalState(goalId);
        assert.ok(checkpoint !== undefined);
        await restarted.resume({
            goalId,
            runId: waiting.state.run.id,
            commitRevision: checkpoint.state.commitRevision ?? 0,
            inputId: "host-exit-resume",
        });

        let resumedState = await restarted.readState(goalId);
        const deadline = Date.now() + 10_000;
        while (resumedState?.executionOwner !== true && Date.now() < deadline) {
            await new Promise((resolve) => setTimeout(resolve, 25));
            resumedState = await restarted.readState(goalId);
        }
        assert.equal(resumedState?.runStatus, "waiting");
        assert.equal(resumedState?.executionOwner, true);
        assert.equal(resumedState?.needsRecovery, false);
        const interaction = await restarted.readInteraction(goalId);
        assert.equal(interaction?.view.kind, "question");
        assert.equal(interaction?.view.requestId, waiting.state.run.pendingInteraction?.requestId);
        assert.equal((await restarted.readGoalState(goalId))?.state.run.id, waiting.state.run.id);
    } finally {
        await firstHost.close().catch(() => undefined);
        await secondHost.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

test("the next host recovers a Goal after the previous host exit", { timeout: 120_000 }, async () => {
    const environment = await createEnvironment();
    let firstHost: LocalHost | undefined;
    let secondHost: LocalHost | undefined;
    const goalId = "cli-exit-goal";
    try {
        firstHost = new LocalHost({ env: environment.env });
        const project = await firstHost.openProject(environment.projectA);
        await project.createGoal({
            goalId,
            inputId: "cli-exit-create",
            intent: "Ask the user one question, then wait for input.",
        });
        const waiting = await waitForGoal(project, goalId, (goal) => goal.state.run.status === "waiting");

        await firstHost.close();

        secondHost = new LocalHost({ env: environment.env });
        const reopened = await secondHost.openProject(environment.projectA);
        const recovered = await reopened.readState(goalId);
        assert.equal(recovered?.runStatus, "waiting");
        assert.equal(recovered?.needsRecovery, true);
        const checkpoint = await reopened.readGoalState(goalId);
        assert.ok(checkpoint !== undefined);
        await reopened.resume({
            goalId,
            runId: waiting.state.run.id,
            commitRevision: checkpoint.state.commitRevision ?? 0,
            inputId: "cli-exit-resume",
        });
        let resumedState = await reopened.readState(goalId);
        const deadline = Date.now() + 10_000;
        while (resumedState?.executionOwner !== true && Date.now() < deadline) {
            await new Promise((resolve) => setTimeout(resolve, 25));
            resumedState = await reopened.readState(goalId);
        }
        assert.equal(resumedState?.runStatus, "waiting");
        assert.equal(resumedState?.executionOwner, true);
        assert.equal(resumedState?.needsRecovery, false);
        assert.equal((await reopened.readGoalState(goalId))?.state.run.id, waiting.state.run.id);
    } finally {
        await secondHost?.close().catch(() => undefined);
        await firstHost?.close().catch(() => undefined);
        await killWorkerProcesses();
        await environment.cleanup();
    }
});

async function createEnvironment(): Promise<TestEnvironment> {
    const root = await mkdtemp(join(tmpdir(), "lg-local-host-"));
    const projectA = join(root, "project-a");
    const projectB = join(root, "project-b");
    const home = join(root, "home");
    const profileDirectory = join(home, "agent-profiles");
    await Promise.all([
        mkdir(projectA, { recursive: true }),
        mkdir(projectB, { recursive: true }),
        mkdir(profileDirectory, { recursive: true }),
    ]);
    await writeFile(join(profileDirectory, "default.json"), JSON.stringify({
        schemaVersion: 1,
        id: "default",
        name: "Test",
        description: "Test",
        systemPrompt: "Ask the user one question, then wait for input.",
        instructions: ["Follow the requested interaction."],
        toolIds: ["bash"],
    }));
    const preload = fileURLToPath(new URL("./support/scripted-model-fetch.cjs", import.meta.url));
    const nodeOptions = [process.env.NODE_OPTIONS, `--require ${preload}`].filter(
        (value): value is string => typeof value === "string" && value.length > 0,
    ).join(" ");
    const env: NodeJS.ProcessEnv = {
        ...process.env,
        LAZYGOAL_HOME: home,
        LLM_PROVIDER: "openai-compatible",
        LLM_MODEL: "test-model",
        LLM_API_KEY: "test-key",
        LLM_BASE_URL: "http://127.0.0.1:9/v1",
        LLM_CONTEXT_WINDOW_TOKENS: "16000",
        LLM_MAX_OUTPUT_TOKENS: "4096",
        LLM_TOKENIZER_ENCODING: "cl100k_base",
        NODE_OPTIONS: nodeOptions,
    };
    return {
        root,
        projectA,
        projectB,
        env,
        cleanup: async () => { await rm(root, { recursive: true, force: true }); },
    };
}

async function waitForFile(path: string, message: string, timeoutMs = 15_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            await readFile(path);
            return;
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 25));
        }
    }
    throw new Error(message);
}

async function waitForStoredGoal(
    goals: JsonFileGoalStore,
    goalId: string,
    predicate: (goal: Goal) => boolean,
    timeoutMs = 45_000,
): Promise<Goal> {
    const deadline = Date.now() + timeoutMs;
    let lastStatus = "missing";
    while (Date.now() < deadline) {
        const goal = await goals.restore(goalId);
        if (goal !== undefined) {
            lastStatus = `${goal.state.run.status}:${goal.state.run.pendingInteraction?.kind ?? "none"}`;
            if (predicate(goal)) return goal;
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`Timed out waiting for stored Goal ${goalId}; last state ${lastStatus}`);
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            promise,
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error(message)), timeoutMs);
            }),
        ]);
    } finally {
        if (timer !== undefined) clearTimeout(timer);
    }
}

async function waitForGoal(
    project: ProjectInstance,
    goalId: string,
    predicate: (goal: Goal) => boolean,
    timeoutMs = 45_000,
): Promise<Goal> {
    const deadline = Date.now() + timeoutMs;
    let lastStatus = "missing";
    while (Date.now() < deadline) {
        const goal = await project.readGoalState(goalId);
        if (goal !== undefined) {
            lastStatus = `${goal.state.run.status}:${goal.state.run.pendingInteraction?.kind ?? "none"}`;
            if (predicate(goal)) return goal;
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`Timed out waiting for Goal ${goalId}; last state ${lastStatus}`);
}

/** 等待项目结算完成并成功打开；仍在关闭时按固定间隔重试。 */
async function waitForProjectOpen(host: LocalHost, directory: string, timeoutMs = 15_000): Promise<ProjectInstance> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
        try {
            return await host.openProject(directory);
        } catch (error) {
            if (!(error instanceof ProjectClosingError) || Date.now() >= deadline) throw error;
            await new Promise((resolve) => setTimeout(resolve, 25));
        }
    }
}

interface AskUserAnswer {
    readonly requestId: string;
    readonly action: Extract<GoalUserAction, { readonly kind: "answer_ask_user" }>;
}

function answerFor(goal: Goal): AskUserAnswer {
    const pending = goal.state.run.pendingInteraction;
    assert.equal(pending?.kind, "ask_user");
    const question = pending.questions[0];
    assert.ok(question !== undefined);
    const option = question.options[0];
    assert.ok(option !== undefined);
    return {
        requestId: pending.requestId,
        action: {
            kind: "answer_ask_user",
            requestId: pending.requestId,
            answers: [{ questionId: question.id, optionIds: [option.id] }],
        },
    };
}
