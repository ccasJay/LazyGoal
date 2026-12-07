import assert from "node:assert/strict";
import { request as httpRequest } from "node:http";
import { mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { allocateImmutableEvent, createGoal, DEFAULT_GOAL_MODEL_SELECTION, readTrajectoryAtSnapshot, type Goal, type TrajectoryEvent } from "../../runtime/src/index";
import { testAssistantMessage, testUserMessage } from "../../runtime/test/current-fixtures";
import { browserGoalSessionStateEnvelopeBinding, isBrowserActivityPage } from "../../web-contracts/src/index";
import { createHttpService } from "../../http/src/index";
import { JsonFileGoalStore, JsonFileTrajectoryStore } from "../../storage/src/index";
import {
    createBrowserGoalRoutes,
    createBrowserRunArtifactRoutes,
    createBrowserSessionAccess,
    readBrowserGoalActivity,
    readBrowserGoalSessionState,
    readBrowserControlSnapshot,
    type BrowserGoalApiPort,
} from "../src/index";

test("Activity preserves queued Run provenance and strips questionnaire option IDs", async () => {
    const initial = createTestGoal();
    const runId = initial.state.run.id;
    const goal: Goal = { ...initial, state: { ...initial.state,
        completedRuns: [{ runId: "prior", status: "completed", stepCount: 0, committedThroughSequence: 0, messageRange: { start: 0, end: 0 } }],
        run: { ...initial.state.run, committedThroughSequence: 2 },
        messages: [
            testUserMessage("Queued follow-up", { runId, source: { kind: "user_input", inputId: "queued-1" } }),
            testAssistantMessage("### Policy\nWhich policy?\nOptions (single choice):\n- [o-1] Continue", {
                runId, source: { kind: "runtime_notice", noticeId: "ask_user:ask-1" }, purpose: "notice",
                position: { afterSequence: 2, order: 0 },
            }),
        ],
    } };
    const queued = allocateImmutableEvent({ goalId: goal.id, runId, phase: "executing", eventType: "session_input_applied",
        payload: { type: "session_input_applied", inputId: "queued-1", runId, messageIndex: 0 } }, 1);
    const activity = await readBrowserGoalActivity(goal.id, { runId }, { restore: async () => goal }, async () => ({
        committed: [queued], uncommittedTail: [],
    }));
    assert.ok(activity.ok);
    assert.equal(activity.page.runs[0]?.queuedStart, true);
    const notice = activity.page.items.find(item => item.type === "message" && item.role === "assistant");
    assert.ok(notice?.type === "message");
    assert.equal(notice.questionnaireId, "question:ask-1");
    assert.match(notice.content, /- Continue/);
    assert.doesNotMatch(notice.content, /\[o-1\]/);
});

test("Run file actions require a committed file result and reject a replaced symlink", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lg-run-artifacts-")));
    const initial = createTestGoal();
    const { id: runId } = initial.state.run;
    const goal: Goal = { ...initial, state: { ...initial.state,
        run: { ...initial.state.run, status: "completed", committedThroughSequence: 2 },
    } };
    const wrote = (path: string, sequence: number) => allocateImmutableEvent({
        goalId: goal.id, runId, phase: "executing", eventType: "tool_finished",
        payload: { type: "tool_finished", toolId: "write_file", actionId: `write-${sequence}`,
            observation: { kind: "success", output: { path, bytes: 5 }, summary: "Wrote file" } },
    }, sequence);
    const events = [wrote("report.md", 1), wrote("replacement.md", 2), wrote("tail.md", 3)];
    const calls: string[][] = [];
    const routes = createBrowserRunArtifactRoutes({ restore: async id => id === goal.id ? goal : undefined }, {
        readWithBoundary: async (_query, watermark) => ({
            committed: events.filter(event => event.sequence <= watermark), uncommittedTail: [],
        }),
    }, root, async (action, file) => { calls.push([action, file]); });
    const invoke = (path: string, requestedRunId = runId) => routes.request(`/api/goals/${goal.id}/runs/${requestedRunId}/artifacts/reveal`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path }),
    });
    try {
        await writeFile(join(root, "report.md"), "hello");
        await writeFile(join(root, "tail.md"), "hello");
        await symlink(join(root, "report.md"), join(root, "replacement.md"));
        assert.equal((await invoke("report.md")).status, 200);
        assert.equal((await invoke("tail.md")).status, 404);
        assert.equal((await invoke("replacement.md")).status, 404);
        assert.equal((await invoke("report.md", "wrong-run")).status, 404);
        assert.deepEqual(calls, [["reveal", join(root, "report.md")]]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("Activity 路由校验双向游标并只返回受限页", async () => {
    const calls: Array<{ goalId: string; query: Record<string, unknown> }> = [];
    const api = {
        async list() { return { goals: [], unreadableCount: 0 }; },
        async read() { return undefined; },
        async readActivity(goalId: string, query: Record<string, unknown>) {
            calls.push({ goalId, query });
            return { ok: true as const, page: {
                goalId,
                limit: 2,
                items: [],
                runs: [],
                window: [],
                gaps: [{ direction: "older", itemCount: 3,
                    first: { runId: "run-2", runOrder: 0, sequence: 0, itemKind: "fact", order: 0 },
                    last: { runId: "run-2", runOrder: 0, sequence: 2, itemKind: "fact", order: 0 } }],
                range: { olderAvailable: true, newerAvailable: false },
                stages: [],
                actionGroups: [],
                beforeCursor: "older-window",
            } };
        },
        async models() { return { ok: false as const, error: "model_catalog_unavailable" as const }; },
        async setModelPreference() { return { ok: false as const, error: "model_catalog_unavailable" as const }; },
        async selectModel() { return { ok: false as const, error: "model_selection_failed" as const }; },
    } as unknown as BrowserGoalApiPort;
    const routes = createBrowserGoalRoutes(api);

    const response = await routes.request("/api/goals/goal-1/activity?runId=run-2&limit=2&before=older-window");

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        goalId: "goal-1",
        limit: 2,
        items: [],
        runs: [],
        window: [],
        gaps: [{ direction: "older", itemCount: 3,
            first: { runId: "run-2", runOrder: 0, sequence: 0, itemKind: "fact", order: 0 },
            last: { runId: "run-2", runOrder: 0, sequence: 2, itemKind: "fact", order: 0 } }],
        range: { olderAvailable: true, newerAvailable: false },
        stages: [],
        actionGroups: [],
        beforeCursor: "older-window",
    });
    assert.deepEqual(calls, [{ goalId: "goal-1", query: { runId: "run-2", limit: 2, before: "older-window" } }]);
    assert.equal((await routes.request("/api/goals/goal-1/activity?before=older&after=newer")).status, 400);
    assert.equal(calls.length, 1);

    const failingRoutes = createBrowserGoalRoutes({
        ...api,
        async readActivity() { throw new Error("private storage diagnostic"); },
    } as unknown as BrowserGoalApiPort);
    const failedRead = await failingRoutes.request("/api/goals/goal-1/activity");
    assert.equal(failedRead.status, 500);
    assert.deepEqual(await failedRead.json(), { error: "activity_read_failed" });
});

test("view=state 返回显式标注历史外置的窄状态，不读取完整会话投影", async () => {
    let fullReads = 0;
    let restores = 0;
    const initial = createTestGoal();
    const first: Goal = { ...initial, state: { ...initial.state, commitRevision: 2 } };
    const second: Goal = { ...initial, state: {
        ...initial.state, commitRevision: 3, run: { ...initial.state.run, stepCount: 12 },
    } };
    const store = { restore: async () => ++restores === 1 ? first : second };
    const api = {
        async list() { return { goals: [], unreadableCount: 0 }; },
        async read() { fullReads += 1; return { goalId: "goal-1", messages: [], runs: [], historyTruncated: false }; },
        readState: (goalId: string) => readBrowserControlSnapshot(goalId, store, () => false),
        session: { readState: async () => { throw new Error("Unexpected separate session read"); } },
        async models() { return { ok: false as const, error: "model_catalog_unavailable" as const }; },
        async setModelPreference() { return { ok: false as const, error: "model_catalog_unavailable" as const }; },
        async selectModel() { return { ok: false as const, error: "model_selection_failed" as const }; },
    } as unknown as BrowserGoalApiPort;
    const routes = createBrowserGoalRoutes(api);

    const response = await routes.request("/api/goals/goal-1?view=state");

    assert.equal(response.status, 200);
    const parsed = browserGoalSessionStateEnvelopeBinding.read(await response.json(), "reject");
    assert.ok(parsed.ok);
    const state = parsed.data;
    assert.deepEqual(state.goal.history, {
        messages: { included: false, source: "activity" },
        steps: { included: false, source: "activity" },
        stages: { included: false, source: "activity" },
    });
    assert.equal(state.goal.currentRunStepCount, first.state.run.stepCount);
    assert.equal(state.session?.commitRevision, 2);
    assert.equal(restores, 1);
    assert.equal(fullReads, 0);
});

test("Activity 真实读取在多 Run 与长历史中固定水位、双向排页并过滤 tail 和敏感载荷", async () => {
    const initial = createTestGoal();
    const oldRuns = ["run-old-1", "run-old-2"].map((runId, index) => ({
        runId,
        status: "completed" as const,
        stepCount: 1,
        committedThroughSequence: 2,
        messageRange: { start: index, end: index + 1 },
    }));
    const messages = [
        testAssistantMessage("旧 Run A", { runId: "run-old-1", messageId: "msg-old-1", position: { afterSequence: 1, order: 0 } }),
        testAssistantMessage("旧 Run B", { runId: "run-old-2", messageId: "msg-old-2", position: { afterSequence: 1, order: 0 } }),
        ...Array.from({ length: 50 }, (_, index) => testAssistantMessage(
            index === 48
                ? "m".repeat(5_000)
                : index === 49
                    ? `${"x".repeat(63_999)}😀tail`
                    : `message-${index}`,
            { runId: initial.state.run.id, messageId: `msg-${index}`, position: { afterSequence: index * 2, order: 0 } },
        )),
    ];
    const goal: Goal = {
        ...initial,
        state: {
            ...initial.state,
            messages,
            completedRuns: oldRuns,
            run: { ...initial.state.run, committedThroughSequence: 105 },
        },
    };
    let currentGoal = goal;
    const fact = (runId: string, sequence: number, eventType: "run_started" | "tool_started" = "run_started"): TrajectoryEvent =>
        allocateImmutableEvent(eventType === "tool_started"
            ? { goalId: goal.id, runId, phase: "executing", actionId: "action-secret", eventType,
                payload: { type: eventType, actionId: "action-secret", toolId: "bash", input: { command: "PRIVATE_ACTIVITY_INPUT" } } }
            : { goalId: goal.id, runId, phase: "executing", eventType, payload: { type: eventType } }, sequence);
    const committedByRun = new Map<string, readonly TrajectoryEvent[]>([
        ["run-old-1", [fact("run-old-1", 1), fact("run-old-1", 2)]],
        ["run-old-2", [fact("run-old-2", 1), fact("run-old-2", 2)]],
        [goal.state.run.id, [...Array.from({ length: 105 }, (_, index) => fact(goal.state.run.id, index + 1)), fact(goal.state.run.id, 106, "tool_started")]],
    ]);
    const store = { restore: async (id: string) => id === goal.id ? currentGoal : undefined };
    const readTrajectory = async ({ runId }: { readonly runId: string }) => ({
        committed: committedByRun.get(runId) ?? [],
        uncommittedTail: [fact(runId, 107)],
    });

    const first = await readBrowserGoalActivity(goal.id, {}, store, readTrajectory);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.page.items.length, 50);
    assert.equal(first.page.range.olderAvailable, true);
    assert.ok(first.page.beforeCursor);
    const initialGap = first.page.gaps.find((gap) => gap.direction === "older");
    assert.equal(initialGap?.itemCount, 111);
    assert.ok(initialGap?.first);
    assert.ok(initialGap?.last);
    assert.deepEqual(first.page.runs.map((run) => run.runId), ["run-old-1", "run-old-2", goal.state.run.id]);
    assert.equal(JSON.stringify(first.page).includes("PRIVATE_ACTIVITY_INPUT"), false);
    const longUnclipped = first.page.items.find((item) => item.type === "message" && item.messageId === "msg-48");
    assert.equal(longUnclipped?.type, "message");
    if (longUnclipped?.type === "message") {
        assert.equal(longUnclipped.content.length, 5_000);
        assert.equal(longUnclipped.truncated, false);
    }
    const lastMessage = first.page.items.find((item) => item.type === "message" && item.messageId === "msg-49");
    assert.equal(lastMessage?.type, "message");
    if (lastMessage?.type === "message") {
        assert.equal(lastMessage.content.length, 63_999);
        assert.equal(lastMessage.truncated, true);
    }

    const maxPage = await readBrowserGoalActivity(goal.id, { limit: 100 }, store, readTrajectory);
    assert.equal(maxPage.ok, true);
    if (!maxPage.ok) return;
    assert.equal(maxPage.page.items.length, 100);
    assert.equal(maxPage.page.gaps[0]?.direction, "older");
    assert.equal(maxPage.page.gaps[0]?.itemCount, 61);

    const previousRun = currentGoal.state.run;
    const nextGoal = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        id: currentGoal.id,
        intent: currentGoal.definition.intent,
        promptBundleVersion: currentGoal.definition.promptBundleVersion,
        memoryProtocol: currentGoal.definition.memoryProtocol,
        modelContextProtocol: currentGoal.definition.modelContextProtocol,
        contextRetrievalProtocol: currentGoal.definition.contextRetrievalProtocol,
        profile: currentGoal.definition.profile,
        runId: "run-next",
    });
    const nextMessage = testAssistantMessage("later Run message", {
        runId: nextGoal.state.run.id,
        messageId: "msg-next-run",
        position: { afterSequence: 1, order: 0 },
    });
    currentGoal = {
        ...currentGoal,
        state: {
            ...currentGoal.state,
            messages: [...currentGoal.state.messages, nextMessage],
            completedRuns: [...(currentGoal.state.completedRuns ?? []), {
                runId: previousRun.id,
                status: "completed",
                stepCount: previousRun.stepCount,
                committedThroughSequence: 105,
                messageRange: { start: 2, end: currentGoal.state.messages.length },
            }],
            run: { ...nextGoal.state.run, committedThroughSequence: 1 },
        },
    };
    committedByRun.set(nextGoal.state.run.id, [fact(nextGoal.state.run.id, 1)]);

    const older = await readBrowserGoalActivity(goal.id, { before: first.page.beforeCursor, limit: 50 }, store, readTrajectory);
    assert.equal(older.ok, true);
    if (!older.ok) return;
    assert.equal(older.page.items.length, 50);
    assert.equal(older.page.range.newerAvailable, true);
    assert.equal(older.page.gaps.length, 2);
    assert.equal(older.page.gaps.find((gap) => gap.direction === "newer")?.itemCount, 50);
    assert.equal(older.page.items.some((item) => item.itemId === "message:msg-next-run"), false);
    assert.equal(older.page.items.some((item) => item.runId === nextGoal.state.run.id), false);
    const olderAfterCursor = older.page.afterCursor;
    assert.ok(olderAfterCursor);
    if (olderAfterCursor === undefined) return;
    const next = await readBrowserGoalActivity(goal.id, { after: olderAfterCursor, limit: 50 }, store, readTrajectory);
    assert.equal(next.ok, true);
    if (!next.ok) return;
    assert.deepEqual(next.page.items.map((item) => item.itemId), first.page.items.map((item) => item.itemId));

    assert.deepEqual(await readBrowserGoalActivity(goal.id, { runId: "run-missing" }, store, readTrajectory), { ok: false, error: "run_not_found" });
    assert.deepEqual(await readBrowserGoalActivity(goal.id, { runId: "run-old-1", after: first.page.beforeCursor }, store, readTrajectory), { ok: false, error: "activity_cursor_invalid" });
    assert.deepEqual(await readBrowserGoalActivity("missing-goal", {}, store, readTrajectory), { ok: false, error: "goal_not_found" });

    const runPage = await readBrowserGoalActivity(goal.id, { runId: "run-old-1", limit: 1 }, store, readTrajectory);
    assert.equal(runPage.ok, true);
    if (runPage.ok && runPage.page.beforeCursor !== undefined) {
        const cursorData = JSON.parse(Buffer.from(runPage.page.beforeCursor, "base64url").toString("utf8")) as Record<string, unknown>;
        const mismatchedRunCursor = Buffer.from(JSON.stringify({ ...cursorData, runFilter: "run-old-2" }), "utf8").toString("base64url");
        assert.deepEqual(await readBrowserGoalActivity(goal.id, { runId: "run-old-2", before: mismatchedRunCursor }, store, readTrajectory), {
            ok: false,
            error: "activity_cursor_invalid",
        });
    } else {
        assert.fail("过滤后的历史页应提供可用于读取较早内容的 cursor");
    }
});

test("Activity 事实携带最小已提交工具状态白名单，并按真实来源边界断组", async () => {
    const initial = createTestGoal();
    const goal: Goal = {
        ...initial,
        state: { ...initial.state, run: { ...initial.state.run, committedThroughSequence: 12 } },
    };
    const createCall = (firstSequence: number, unit: string, actionId: string): TrajectoryEvent[] => [
        allocateImmutableEvent({
            goalId: goal.id, runId: goal.state.run.id, phase: "executing", executionUnitId: unit, stepIndex: firstSequence,
            eventType: "decision_received",
            payload: { type: "decision_received", decision: { kind: "tool_call", action: { actionId, toolId: "read_file", input: { path: `${actionId}.ts` } } } },
        }, firstSequence),
        allocateImmutableEvent({
            goalId: goal.id, runId: goal.state.run.id, phase: "executing", executionUnitId: unit, stepIndex: firstSequence,
            eventType: "action_staged", actionId,
            payload: { type: "action_staged", action: { actionId, toolId: "read_file", input: { path: `${actionId}.ts` } }, approvalStatus: "approved" },
        }, firstSequence + 1),
        allocateImmutableEvent({
            goalId: goal.id, runId: goal.state.run.id, phase: "executing", executionUnitId: unit, stepIndex: firstSequence,
            eventType: "observation_recorded", actionId,
            payload: { type: "observation_recorded", actionId, observation: { kind: "success", output: "PRIVATE_RAW_TOOL_OUTPUT", summary: "Read file" } },
        }, firstSequence + 2),
    ];
    const answerBoundary = allocateImmutableEvent({
        goalId: goal.id, runId: goal.state.run.id, phase: "executing", executionUnitId: "assistant-unit",
        eventType: "decision_received",
        payload: { type: "decision_received", decision: { kind: "complete", summary: "A visible reply", evidenceSequences: [] } },
    }, 7);
    const committed = [...createCall(1, "unit-1", "action-1"), answerBoundary, ...createCall(8, "unit-2", "action-2")];
    const store = { restore: async (id: string) => (id === goal.id ? goal : undefined) };
    const readTrajectory = async () => ({ committed, uncommittedTail: [] });

    const result = await readBrowserGoalActivity(goal.id, {}, store, readTrajectory);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    const facts = result.page.items.filter((item) => item.type === "fact");
    const firstToolFacts = facts.filter((item) => item.type === "fact" && item.actionId === "action-1");
    assert.equal(firstToolFacts.length, 3);
    for (const fact of firstToolFacts) {
        assert.equal(fact.type, "fact");
        if (fact.type !== "fact") continue;
        assert.equal(fact.tool?.toolId, "read_file");
        assert.equal(fact.tool?.status, "completed");
        assert.equal(fact.tool?.actionStatus, "approved");
        assert.equal(fact.tool?.inputSummary, "action-1.ts");
        assert.equal(fact.tool?.summary, "Read file");
        assert.equal(fact.tool?.activityBoundaryBefore, undefined);
        assert.deepEqual(fact.tool?.lifecycle?.map((entry) => entry.title), ["Action approved", "Result saved"]);
    }
    const secondToolFacts = facts.filter((item) => item.type === "fact" && item.actionId === "action-2");
    assert.equal(secondToolFacts.length, 3);
    assert.equal(secondToolFacts.find((item) => item.type === "fact" && item.eventType === "action_staged")?.tool?.activityBoundaryBefore, true);
    assert.equal(JSON.stringify(result.page).includes("PRIVATE_RAW_TOOL_OUTPUT"), false);
});

test("Activity 显式 Think 保留获准摘要与详情定位入口，不公开未提交输出", async () => {
    const initial = createTestGoal();
    const goal: Goal = {
        ...initial,
        state: { ...initial.state, run: { ...initial.state.run, committedThroughSequence: 4 } },
    };
    const thinkEvent = (sequence: number, output?: string): TrajectoryEvent => {
        const metadata = {
            goalId: goal.id, runId: goal.state.run.id, phase: "executing" as const,
            executionUnitId: "unit-think", stepIndex: 1,
        };
        const payload = { requestId: "think-1", stepOrdinal: 1, goal: "比较已提交证据" };
        return allocateImmutableEvent(output === undefined
            ? { ...metadata, eventType: "think_requested", payload: { type: "think_requested", ...payload } }
            : { ...metadata, eventType: "think_completed", payload: { type: "think_completed", ...payload, output } },
        sequence);
    };
    const committed = [
        allocateImmutableEvent({
            goalId: goal.id, runId: goal.state.run.id, phase: "executing", eventType: "run_stage_declared",
            payload: { type: "run_stage_declared", stageId: "evidence-stage", revision: 1, target: "Compare evidence", acceptanceCriteria: ["Compare saved results"] },
        }, 1),
        thinkEvent(2),
        thinkEvent(3, "已提交的分析结论"),
        allocateImmutableEvent({
            goalId: goal.id, runId: goal.state.run.id, phase: "executing", eventType: "model_response_received",
            payload: {
                type: "model_response_received", modelCallId: "call-native-think", stage: "think", form: "text_answer", conversationPosition: 1, epochNumber: 1,
                message: {
                    role: "assistant",
                    blocks: [{ index: 0, type: "reasoning", source: "thought", text: "PRIVATE_PROVIDER_THINKING" }],
                    continuation: { identity: { provider: "openai-compatible", endpoint: "https://api.mistral.ai/v1", model: "mistral-small-2603", protocol: "openai-chat" } },
                },
            },
        }, 4),
    ];
    const store = { restore: async (id: string) => (id === goal.id ? goal : undefined) };
    const readTrajectory = async () => ({
        committed,
        uncommittedTail: [thinkEvent(5, "PRIVATE_UNCOMMITTED_THINK")],
    });

    const result = await readBrowserGoalActivity(goal.id, {}, store, readTrajectory);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    const thinkItems = result.page.items.filter((item) => item.type === "think");
    assert.equal(thinkItems.length, 1);
    const think = thinkItems[0];
    assert.equal(think?.type, "think");
    if (think?.type !== "think") return;
    assert.match(think.itemId, /^think:event-/);
    assert.equal(think.stageId, "evidence-stage");
    assert.equal(think.executionUnitId, "unit-think", "Think 保留 Trajectory 详情定位引用");
    assert.equal(think.think.goal, "比较已提交证据");
    assert.equal(think.think.output, "已提交的分析结论");
    assert.equal(JSON.stringify(result.page).includes("PRIVATE_UNCOMMITTED_THINK"), false);
    assert.equal(JSON.stringify(result.page).includes("PRIVATE_PROVIDER_THINKING"), false);
    const thinkOnly = await readBrowserGoalActivity(goal.id, { limit: 1 }, store, readTrajectory);
    assert.ok(thinkOnly.ok);
    assert.ok(isBrowserActivityPage(thinkOnly.page));
    assert.equal(thinkOnly.page.stages[0]?.stageId, "evidence-stage");
    assert.equal(thinkOnly.page.stages[0]?.lastSequence, 2);
    assert.equal(thinkOnly.page.stages[0]?.completeWithinPage, false);
});

test("窄状态生产投影只恢复 Snapshot，不调用轨迹读取器", async () => {
    const initial = createTestGoal();
    const state = await readBrowserGoalSessionState(initial.id, { restore: async () => initial });
    assert.equal(state?.currentRunStepCount, initial.state.run.stepCount);
    assert.deepEqual(state?.history, {
        messages: { included: false, source: "activity" },
        steps: { included: false, source: "activity" },
        stages: { included: false, source: "activity" },
    });
});

test("正式 HTTP 从重建的文件 Store 读取 Activity，并遵守 Snapshot 提交边界", async () => {
    const directory = await mkdtemp(join(tmpdir(), "lazygoal-goal-board-activity-"));
    const access = createBrowserSessionAccess();
    const service = createHttpService({ middleware: access.middleware });
    try {
        const goalStore = new JsonFileGoalStore(join(directory, "goals"));
        const trajectoryStore = new JsonFileTrajectoryStore(join(directory, "trajectory"));
        const initial = createTestGoal();
        const message = testAssistantMessage("文件持久化的正文", {
            runId: initial.state.run.id,
            messageId: "activity-file-message",
            position: { afterSequence: 1, order: 0 },
        });
        const persisted: Goal = {
            ...initial,
            state: {
                ...initial.state,
                messages: [...initial.state.messages, message],
                run: { ...initial.state.run, committedThroughSequence: 3 },
            },
        };
        await goalStore.save(persisted);
        for (let sequence = 1; sequence <= 4; sequence += 1) {
            if (sequence === 4) {
                await trajectoryStore.append({
                    goalId: persisted.id, runId: persisted.state.run.id, phase: "executing",
                    eventType: "run_completed", payload: { type: "run_completed", summary: "UNCOMMITTED_TAIL_SECRET" },
                });
            } else {
                await trajectoryStore.append({
                    goalId: persisted.id, runId: persisted.state.run.id, phase: "executing",
                    eventType: "run_started", payload: { type: "run_started" },
                });
            }
        }
        const restoredGoals = new JsonFileGoalStore(join(directory, "goals"));
        const restoredTrajectory = new JsonFileTrajectoryStore(join(directory, "trajectory"));
        let reads = 0;
        const api = {
            async list() { return { goals: [], unreadableCount: 0 }; },
            async read() { return undefined; },
            readState: async (goalId: string) => {
                const goal = await readBrowserGoalSessionState(goalId, restoredGoals);
                return goal === undefined ? undefined : { goal };
            },
            readActivity: async (goalId: string, query: Parameters<typeof readBrowserGoalActivity>[1]) => {
                reads += 1;
                return readBrowserGoalActivity(goalId, query, restoredGoals, (trajectoryQuery) =>
                    readTrajectoryAtSnapshot(restoredGoals, restoredTrajectory, trajectoryQuery));
            },
            async models() { return { ok: false as const, error: "model_catalog_unavailable" as const }; },
            async setModelPreference() { return { ok: false as const, error: "model_catalog_unavailable" as const }; },
            async selectModel() { return { ok: false as const, error: "model_selection_failed" as const }; },
        } as unknown as BrowserGoalApiPort;
        service.mount("/", createBrowserGoalRoutes(api));
        const address = await service.start(0);
        access.bindOrigin(address.origin);
        const token = new URL(access.createLaunchUrl(address.origin)).hash.slice(1);
        const response = await fetch(`${address.origin}/api/goals/${persisted.id}/activity?limit=20`, {
            headers: { authorization: `Bearer ${token}`, origin: address.origin },
        });
        assert.equal(response.status, 200);
        const page = await response.json() as { items: readonly { itemId: string; eventType?: string; title?: string }[]; window: readonly { committedThroughSequence: number }[] };
        assert.equal(page.items.some((item) => item.itemId === "message:activity-file-message"), true);
        assert.equal(page.items.some((item) => item.eventType === "run_completed"), false);
        assert.equal(JSON.stringify(page).includes("UNCOMMITTED_TAIL_SECRET"), false);
        assert.equal(page.window[0]?.committedThroughSequence, 3);
        assert.equal(reads, 1);
    } finally {
        await service.close();
        await rm(directory, { recursive: true, force: true });
    }
});

test("Activity HTTP 访问控制在 Host、Origin 或 Bearer 拒绝时先于任何读取", async () => {
    const access = createBrowserSessionAccess();
    let reads = 0;
    const api = {
        async list() { return { goals: [], unreadableCount: 0 }; },
        async read() { return undefined; },
        async readState() { reads += 1; return undefined; },
        async readActivity() { reads += 1; return { ok: false as const, error: "goal_not_found" as const }; },
        async models() { return { ok: false as const, error: "model_catalog_unavailable" as const }; },
        async setModelPreference() { return { ok: false as const, error: "model_catalog_unavailable" as const }; },
        async selectModel() { return { ok: false as const, error: "model_selection_failed" as const }; },
    } as unknown as BrowserGoalApiPort;
    const service = createHttpService({ middleware: access.middleware });
    service.mount("/", createBrowserGoalRoutes(api));
    const address = await service.start(0);
    access.bindOrigin(address.origin);
    const token = new URL(access.createLaunchUrl(address.origin)).hash.slice(1);
    const activityUrl = `${address.origin}/api/goals/goal-1/activity`;
    try {
        assert.equal((await fetch(activityUrl)).status, 401);
        assert.equal((await fetch(activityUrl, { headers: { authorization: `Bearer ${token}`, origin: "https://attacker.example" } })).status, 403);
        const wrongHost = await new Promise<number>((resolve, reject) => {
            const request = httpRequest(activityUrl, { headers: { authorization: `Bearer ${token}`, host: "localhost:1" } }, (response) => {
                response.resume();
                response.on("end", () => resolve(response.statusCode ?? 0));
            });
            request.on("error", reject);
            request.end();
        });
        assert.equal(wrongHost, 403);
        assert.equal(reads, 0);
        const authorized = await fetch(activityUrl, { headers: { authorization: `Bearer ${token}`, origin: address.origin } });
        assert.equal(authorized.status, 404);
        assert.equal(reads, 1);
    } finally {
        await service.close();
    }
});

function createTestGoal(): Goal {
    return createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        id: "activity-goal",
        intent: "读取有界历史",
        promptBundleVersion: 1,
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
        profile: { id: "profile", systemPrompt: "private", instructions: [], toolIds: [] },
        runId: "run-current",
    });
}

test("Activity 的历史失败摘要按 Run 和提交边界关联且不公开异常正文", async () => {
    const initial = createTestGoal();
    const goal: Goal = { ...initial, state: { ...initial.state,
        completedRuns: [
            { runId: "old-failed", status: "failed", stepCount: 0, committedThroughSequence: 2, messageRange: { start: 0, end: 0 } },
            { runId: "old-missing", status: "failed", stepCount: 0, committedThroughSequence: 1, messageRange: { start: 0, end: 0 } },
        ],
        run: { ...initial.state.run, status: "running", committedThroughSequence: 0 },
    } };
    const failure = (runId: string, sequence: number, code: string) => allocateImmutableEvent({
        goalId: goal.id, runId, phase: "executing", eventType: "run_failed",
        payload: { type: "run_failed", code, message: "PRIVATE_EXCEPTION_PARAMETERS" },
    }, sequence);
    const result = await readBrowserGoalActivity(goal.id, {}, { restore: async () => goal }, async ({ runId }) => ({
        committed: runId === "old-failed" ? [failure(runId, 2, "INVALID_AGENT_DECISION"), failure(runId, 3, "PRIVATE_TAIL")]
            : runId === "old-missing" ? [failure(runId, 2, "PRIVATE_TAIL")] : [],
        uncommittedTail: [],
    }));
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(isBrowserActivityPage(result.page), true);
    assert.deepEqual(result.page.runs[0]?.terminalDetail, { code: "INVALID_AGENT_DECISION", message: "The model response did not satisfy the required format." });
    assert.equal(result.page.runs[1]?.terminalDetail, undefined);
    assert.equal(result.page.runs[2]?.terminalDetail, undefined);
    assert.doesNotMatch(JSON.stringify(result.page), /PRIVATE_EXCEPTION|PRIVATE_TAIL/);
    assert.equal(isBrowserActivityPage({ ...result.page, runs: [{ ...result.page.runs[0], terminalDetail: { message: "Safe", raw: "PRIVATE" } }] }), true);
});

test("Activity 终态摘要区分完成审查拒绝与格式失败，不泄漏反馈正文", async () => {
    const initial = createTestGoal();
    const goal: Goal = { ...initial, state: { ...initial.state,
        run: { ...initial.state.run, status: "failed", committedThroughSequence: 2 },
    } };
    const committed: TrajectoryEvent[] = [
        allocateImmutableEvent({
            goalId: goal.id, runId: goal.state.run.id, phase: "executing",
            executionUnitId: "unit-2", stepIndex: 2, eventType: "model_repair_feedback_recorded",
            payload: {
                type: "model_repair_feedback_recorded", stage: "decide", attempt: 3,
                feedback: {
                    goalId: goal.id, runId: goal.state.run.id, executionUnitId: "unit-2", stepOrdinal: 2,
                    stage: "decide", origin: "completion_review", code: "INCOMPLETE_COMPLETION", attempt: 3,
                    issues: [{ code: "incomplete_completion", path: ["summary"], message: "PRIVATE_MODEL_FEEDBACK" }],
                    constraints: ["PRIVATE_CONSTRAINT"],
                },
            },
        }, 1),
        allocateImmutableEvent({
            goalId: goal.id, runId: goal.state.run.id, phase: "executing", eventType: "run_failed",
            payload: { type: "run_failed", code: "INVALID_AGENT_DECISION", message: "PRIVATE_EXCEPTION_PARAMETERS" },
        }, 2),
    ];
    const result = await readBrowserGoalActivity(goal.id, {}, { restore: async () => goal }, async () => ({
        committed,
        uncommittedTail: [],
    }));
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.page.runs[0]?.terminalDetail, {
        code: "INVALID_AGENT_DECISION",
        message: "The model's answer was rejected by completion review after 3 correction attempts.",
    });
    const repair = result.page.items.find((item) => item.type === "fact" && item.eventType === "model_repair_feedback_recorded");
    assert.ok(repair?.type === "fact");
    assert.equal(repair.title, "Completion review rejected the answer (step 2)");
    assert.equal(repair.detail, "Completion review rejected the answer. Correction 3 of 3 (step 2).");
    assert.doesNotMatch(JSON.stringify(result.page), /PRIVATE_/);
});

test("Activity 将控制调用批量拒绝归为格式失败而不是完成审查", async () => {
    const initial = createTestGoal();
    const goal: Goal = { ...initial, state: { ...initial.state,
        run: { ...initial.state.run, status: "failed", committedThroughSequence: 2 },
    } };
    const committed: TrajectoryEvent[] = [
        allocateImmutableEvent({
            goalId: goal.id, runId: goal.state.run.id, phase: "executing",
            executionUnitId: "unit-2", stepIndex: 2, eventType: "model_repair_feedback_recorded",
            payload: {
                type: "model_repair_feedback_recorded", stage: "decide", attempt: 2,
                feedback: {
                    goalId: goal.id, runId: goal.state.run.id, executionUnitId: "unit-2", stepOrdinal: 2,
                    stage: "decide", origin: "output_contract", code: "INVALID_AGENT_DECISION", attempt: 2,
                    issues: [{ code: "multiple_tool_calls", path: ["toolCalls"], message: "PRIVATE_MODEL_FEEDBACK" }],
                },
            },
        }, 1),
        allocateImmutableEvent({
            goalId: goal.id, runId: goal.state.run.id, phase: "executing", eventType: "run_failed",
            payload: { type: "run_failed", code: "INVALID_AGENT_DECISION", message: "PRIVATE_EXCEPTION_PARAMETERS" },
        }, 2),
    ];
    const result = await readBrowserGoalActivity(goal.id, {}, { restore: async () => goal }, async () => ({
        committed,
        uncommittedTail: [],
    }));
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.page.runs[0]?.terminalDetail, {
        code: "INVALID_AGENT_DECISION",
        message: "The model output did not satisfy the required format after 2 correction attempts.",
    });
    const repair = result.page.items.find((item) => item.type === "fact" && item.eventType === "model_repair_feedback_recorded");
    assert.ok(repair?.type === "fact");
    assert.equal(repair.title, "Model output rejected (step 2)");
    assert.equal(repair.detail, "System control calls cannot be batched. Correction 2 of 3 (step 2).");
    assert.doesNotMatch(JSON.stringify(result.page), /PRIVATE_/);
});

test("Activity 从已提交轨迹恢复纠错、请求故障、检索失败与审批，不泄漏内部反馈", async () => {
    const initial = createTestGoal();
    const goal: Goal = { ...initial, state: { ...initial.state, run: { ...initial.state.run, status: "failed", committedThroughSequence: 4 } } };
    const committed: TrajectoryEvent[] = [
        allocateImmutableEvent({ goalId: goal.id, runId: goal.state.run.id, phase: "executing", executionUnitId: "unit-1",
            eventType: "model_repair_feedback_recorded", payload: { type: "model_repair_feedback_recorded", stage: "decide", attempt: 2,
                feedback: { goalId: goal.id, runId: goal.state.run.id, executionUnitId: "unit-1", stepOrdinal: 1, stage: "decide", origin: "tool_input", code: "INVALID_TOOL_INPUT", attempt: 2,
                    issues: [{ code: "invalid_semantics", path: [], message: "PRIVATE_MODEL_FEEDBACK" }], constraints: ["PRIVATE_CONSTRAINT"] } } }, 1),
        allocateImmutableEvent({ goalId: goal.id, runId: goal.state.run.id, phase: "executing", eventType: "model_request_retry_recorded",
            payload: { type: "model_request_retry_recorded", stage: "decide", attempt: 1, reason: "rate_limited", status: 429 } }, 2),
        allocateImmutableEvent({ goalId: goal.id, runId: goal.state.run.id, phase: "executing", eventType: "context_lookup_failed",
            payload: { type: "context_lookup_failed", lookupId: "lookup-1", code: "INVALID_CONTEXT_LOOKUP_RESULT", message: "PRIVATE_LOOKUP_RESULT" } }, 3),
        allocateImmutableEvent({ goalId: goal.id, runId: goal.state.run.id, phase: "executing", actionId: "action-1", eventType: "action_approved",
            payload: { type: "action_approved", actionId: "action-1", approvalScope: "action" } }, 4),
    ];
    const read = () => readBrowserGoalActivity(goal.id, {}, { restore: async () => goal }, async () => ({ committed, uncommittedTail: [] }));
    const result = await read();
    assert.ok(result.ok);
    assert.equal(isBrowserActivityPage(result.page), true);
    assert.equal(result.page.items.filter((item) => item.type === "fact").length, 4);
    const wire = JSON.stringify(result.page);
    assert.match(wire, /Correction 2 of 3/);
    assert.match(wire, /HTTP 429/);
    assert.match(wire, /History lookup failed/);
    assert.match(wire, /Permission granted/);
    assert.doesNotMatch(wire, /PRIVATE_/);
    const approved = result.page.items.at(-1);
    assert.ok(approved?.type === "fact");
    assert.equal(approved.tool, undefined);
    assert.deepEqual(await read(), result);
    const fact = result.page.items.find((item) => item.type === "fact");
    assert.ok(fact !== undefined);
    assert.equal(isBrowserActivityPage({ ...result.page, items: [{ ...fact, detail: "x".repeat(501) }] }), false);
});

test("审批等待与批准保留在实际执行之前，不提前投影最终工具结果", async () => {
    const initial = createTestGoal();
    const goal: Goal = { ...initial, state: { ...initial.state, run: { ...initial.state.run, committedThroughSequence: 5 } } };
    const action = { actionId: "approved-action", toolId: "bash", input: { command: "pwd" } };
    const committed: TrajectoryEvent[] = [
        allocateImmutableEvent({ goalId: goal.id, runId: goal.state.run.id, phase: "executing", executionUnitId: "stage-unit",
            eventType: "run_stage_declared", payload: { type: "run_stage_declared", stageId: "read-stage", revision: 1, target: "Read the workspace", acceptanceCriteria: ["Read workspace facts"] } }, 1),
        allocateImmutableEvent({ goalId: goal.id, runId: goal.state.run.id, phase: "executing", executionUnitId: "unit-1", actionId: action.actionId,
            eventType: "decision_received", payload: { type: "decision_received", decision: { kind: "tool_call", action } } }, 2),
        allocateImmutableEvent({ goalId: goal.id, runId: goal.state.run.id, phase: "executing", executionUnitId: "unit-1", actionId: action.actionId,
            eventType: "action_staged", payload: { type: "action_staged", action, approvalStatus: "awaiting_approval" } }, 3),
        allocateImmutableEvent({ goalId: goal.id, runId: goal.state.run.id, phase: "executing", actionId: action.actionId,
            eventType: "action_approved", payload: { type: "action_approved", actionId: action.actionId, approvalScope: "action" } }, 4),
        allocateImmutableEvent({ goalId: goal.id, runId: goal.state.run.id, phase: "executing", executionUnitId: "unit-2", actionId: action.actionId,
            eventType: "tool_started", payload: { type: "tool_started", actionId: action.actionId, toolId: "bash", input: action.input } }, 5),
    ];
    const result = await readBrowserGoalActivity(goal.id, {}, { restore: async () => goal }, async () => ({ committed, uncommittedTail: [] }));
    assert.ok(result.ok);
    assert.equal(isBrowserActivityPage(result.page), true);
    const facts = result.page.items.filter((item) => item.type === "fact").filter((item) => item.actionId === action.actionId);
    assert.deepEqual(facts.map((item) => item.title), ["Decision received", "Waiting for permission", "Permission granted", "Tool started"]);
    for (const fact of facts) {
        assert.equal(fact.type, "fact");
        if (fact.type !== "fact") continue;
        assert.equal(fact.tool?.toolId, "bash");
        assert.equal(fact.tool?.status, "recorded");
        assert.equal(fact.tool?.actionStatus, "approved");
        assert.equal(fact.tool?.inputSummary, "pwd");
        assert.deepEqual(fact.tool?.lifecycle?.map((item) => item.title), [
            "Permission requested", "Permission granted", "Tool started",
        ]);
        assert.equal(fact.tool?.lifecycle?.[0]?.detail, "Execution is paused until permission is granted.");
        assert.equal(fact.stageId, "read-stage");
    }
    assert.deepEqual(facts.map((item) => item.stageId), ["read-stage", "read-stage", "read-stage", "read-stage"]);
});

test("tool decision without a committed lifecycle stays a fact instead of a running activity", async () => {
    const initial = createTestGoal();
    const goal: Goal = {
        ...initial,
        state: { ...initial.state, run: { ...initial.state.run, committedThroughSequence: 1 } },
    };
    const action = { actionId: "unfinished-action", toolId: "bash", input: { command: "pwd" } };
    const committed = [allocateImmutableEvent({
        goalId: goal.id, runId: goal.state.run.id, phase: "executing", executionUnitId: "unit-1", actionId: action.actionId,
        eventType: "decision_received",
        payload: { type: "decision_received", decision: { kind: "tool_call", action } },
    }, 1)];
    const result = await readBrowserGoalActivity(goal.id, {}, { restore: async () => goal }, async () => ({ committed, uncommittedTail: [] }));
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const facts = result.page.items.filter((item) => item.type === "fact");
    assert.equal(facts.length, 1);
    assert.equal(facts[0]?.type === "fact" ? facts[0].title : undefined, "Decision received");
    assert.equal(facts[0]?.type === "fact" ? facts[0].tool : undefined, undefined);
});

test("跨页阶段上下文保留有界目标而不复制验收条件", async () => {
    const initial = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION, id: "stage-context", intent: "Verify", promptBundleVersion: 1,
        memoryProtocol: { kind: "structured", version: 1 }, modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
        profile: { id: "p", systemPrompt: "", instructions: [], toolIds: [] }, runId: "run-1" });
    const goal = { ...initial, state: { ...initial.state, run: { ...initial.state.run, committedThroughSequence: 2 } } };
    const committed = [
        allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", eventType: "run_stage_declared",
            payload: { type: "run_stage_declared", stageId: "stage-1", revision: 1, target: "x".repeat(1_100), acceptanceCriteria: ["PRIVATE_CRITERION"] } }, 1),
        allocateImmutableEvent({ goalId: goal.id, runId: "run-1", phase: "executing", eventType: "run_stage_accepted",
            payload: { type: "run_stage_accepted", stageId: "stage-1", revision: 1 } }, 2),
    ];
    const result = await readBrowserGoalActivity(goal.id, { limit: 1 }, { restore: async () => goal },
        async () => ({ committed, uncommittedTail: [] }));
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.page.stages[0]?.target?.length, 1_000);
    assert.equal(result.page.stages[0]?.completeWithinPage, false);
    assert.equal(isBrowserActivityPage(result.page), true);
    assert.equal(JSON.stringify(result.page).includes("PRIVATE_CRITERION"), false);
});

test("Activity associates process messages with committed stages across pages", async () => {
    const initial = createTestGoal();
    const runId = initial.state.run.id;
    const messages = [
        testAssistantMessage("Before declaration", { runId, messageId: "before", position: { afterSequence: 0, order: 0 } }),
        testAssistantMessage("Checking evidence", { runId, messageId: "checking", position: { afterSequence: 1, order: 0 } }),
        testAssistantMessage("Gathering missing evidence", { runId, messageId: "retrying", position: { afterSequence: 2, order: 0 } }),
        testAssistantMessage("Verified result", { runId, messageId: "answer", purpose: "answer", position: { afterSequence: 3, order: 0 } }),
        testAssistantMessage("After acceptance", { runId, messageId: "after", position: { afterSequence: 3, order: 1 } }),
    ];
    const goal = { ...initial, state: { ...initial.state, messages, run: { ...initial.state.run, committedThroughSequence: 3 } } };
    const meta = { goalId: goal.id, runId, phase: "executing" as const };
    const committed = [
        allocateImmutableEvent({ ...meta, eventType: "run_stage_declared",
            payload: { type: "run_stage_declared", stageId: "stage-1", revision: 1, target: "Verify", acceptanceCriteria: ["Evidence"] } }, 1),
        allocateImmutableEvent({ ...meta, eventType: "run_stage_rejected",
            payload: { type: "run_stage_rejected", stageId: "stage-1", revision: 1, feedback: "Gather direct evidence" } }, 2),
        allocateImmutableEvent({ ...meta, eventType: "run_stage_accepted",
            payload: { type: "run_stage_accepted", stageId: "stage-1", revision: 1 } }, 3),
    ];
    const store = { restore: async () => goal };
    const read = async () => ({ committed, uncommittedTail: [] });
    const full = await readBrowserGoalActivity(goal.id, {}, store, read);
    assert.ok(full.ok);
    assert.ok(isBrowserActivityPage(full.page));
    assert.deepEqual(full.page.items.flatMap(item => item.type === "message" ? [[item.messageId, item.stageId]] : []), [
        ["before", undefined], ["checking", "stage-1"], ["retrying", "stage-1"], ["answer", undefined], ["after", undefined],
    ]);
    const newest = await readBrowserGoalActivity(goal.id, { limit: 3 }, store, read);
    assert.ok(newest.ok && newest.page.beforeCursor);
    const older = await readBrowserGoalActivity(goal.id, { before: newest.page.beforeCursor, limit: 1 }, store, read);
    assert.ok(older.ok);
    assert.equal(older.page.items[0]?.itemId, "message:retrying");
    assert.equal(older.page.stages[0]?.target, "Verify");
    assert.equal(older.page.stages[0]?.status, "accepted");
    assert.equal(older.page.stages[0]?.completeWithinPage, false);

    const running = { ...goal, state: {
        ...goal.state, messages: messages.slice(0, 3), run: { ...goal.state.run, committedThroughSequence: 2 },
    } };
    const runningPage = await readBrowserGoalActivity(goal.id, { limit: 1 }, { restore: async () => running },
        async () => ({ committed: committed.slice(0, 2), uncommittedTail: [] }));
    assert.ok(runningPage.ok);
    assert.ok(isBrowserActivityPage(runningPage.page));
    assert.equal(runningPage.page.items[0]?.itemId, "message:retrying");
    assert.deepEqual(runningPage.page.stages[0]?.lastMessagePosition, runningPage.page.items[0]?.position);
    assert.equal(runningPage.page.stages[0]?.completeWithinPage, false);
});

test("Activity 中的模型正文携带 Runtime 来源键，其它来源不带", async () => {
    const initial = createGoal({
        modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
        id: "goal-source-key",
        intent: "观察已提交正文来源",
        promptBundleVersion: 1,
        profile: { id: "default", systemPrompt: "test", instructions: [], toolIds: [] },
        runId: "run-1",
        memoryProtocol: { kind: "structured", version: 1 },
        modelContextProtocol: { kind: "trajectory-layered", version: 1 },
        contextRetrievalProtocol: { kind: "bm25-lite", version: 1 },
    });
    const goal: Goal = {
        ...initial,
        state: {
            ...initial.state,
            messages: [
                {
                    role: "assistant",
                    assistant: { profileId: "default" },
                    content: "公开正文",
                    messageId: "msg-model",
                    runId: "run-1",
                    position: { afterSequence: 1, order: 0 },
                    purpose: "process",
                    source: { kind: "model_text", modelCallId: "call-1", blockIndex: 0 },
                },
                {
                    role: "assistant",
                    assistant: { profileId: "default" },
                    content: "阶段正文",
                    messageId: "msg-stage",
                    runId: "run-1",
                    position: { afterSequence: 1, order: 1 },
                    purpose: "process",
                    source: { kind: "stage_output", executionUnitId: "unit-1", blockIndex: 2 },
                },
                {
                    role: "user",
                    content: "用户输入",
                    messageId: "msg-user",
                    runId: "run-1",
                    position: { afterSequence: 1, order: 2 },
                    source: { kind: "user_input", inputId: "input-1" },
                },
            ],
            run: { ...initial.state.run, committedThroughSequence: 1 },
        },
    };
    const result = await readBrowserGoalActivity(goal.id, {},
        { restore: async (id: string) => id === goal.id ? goal : undefined },
        async () => ({ committed: [], uncommittedTail: [] }));
    assert.ok(result.ok);
    assert.ok(isBrowserActivityPage(result.page));

    const byId = new Map(result.page.items
        .filter((item) => item.type === "message")
        .map((item) => [item.messageId, item.type === "message" ? item.sourceKey : undefined]));
    assert.equal(byId.get("msg-model"), "model_text:call-1:0");
    assert.equal(byId.get("msg-stage"), "stage_output:unit-1:2");
    assert.equal(byId.get("msg-user"), undefined, "用户输入不携带正文来源键");
});
