import type {
  BrowserActivityPage,
  BrowserGoalSession,
  BrowserGoalSessionEnvelope,
  BrowserGoalSessionState,
  BrowserRunStatus,
  BrowserSessionState,
} from "../../../../../packages/web-contracts/src/index";
import { createDefaultModelCatalog, createDefaultWorkspaceContext } from "../default-fixtures";
import type { FixtureScenario } from "../fixture-types";

const GOAL_ID = "goal-session-recovery";
const RUN_ID = "run-recovery-1";
const INTENT = "Restore the interrupted workspace setup";
const FIXED_TIME = "2026-01-01T12:00:00.000Z";

/** 恢复点对应的 Run 状态：`created` 尚未启动，`running` 执行中断。 */
export type RecoveryRunStatus = "created" | "running";

function goalState(runStatus: RecoveryRunStatus): BrowserGoalSessionState {
  return {
    goalId: GOAL_ID,
    intent: INTENT,
    currentRunId: RUN_ID,
    runStatus,
    currentRunStepCount: 1,
    execution: { state: "recoverable", committedThroughSequence: 2 },
    continuation: { available: false, reason: "run_not_terminal" },
    history: {
      messages: { included: false, source: "activity" },
      steps: { included: false, source: "activity" },
      stages: { included: false, source: "activity" },
    },
  };
}

function sessionState(runStatus: RecoveryRunStatus): BrowserSessionState {
  return {
    goalId: GOAL_ID,
    runId: RUN_ID,
    runStatus,
    commitRevision: 2,
    queueRevision: 1,
    queuePaused: false,
    pendingMessageCount: 0,
    pendingSteerCount: 0,
    messages: { count: 0, recent: [] },
    needsRecovery: true,
    executionOwner: false,
  };
}

function activityPage(runStatus: RecoveryRunStatus): BrowserActivityPage {
  const status: BrowserRunStatus = runStatus;
  return {
    goalId: GOAL_ID,
    limit: 50,
    items: [
      {
        type: "message",
        itemId: "item-recovery-user-1",
        messageId: "msg-recovery-user-1",
        role: "user",
        runId: RUN_ID,
        position: { runId: RUN_ID, runOrder: 0, sequence: 1, itemKind: "message", order: 0 },
        content: INTENT,
        contentLength: INTENT.length,
        truncated: false,
      },
      {
        type: "fact",
        itemId: "item-recovery-fact-1",
        eventId: "evt-recovery-1",
        runId: RUN_ID,
        position: { runId: RUN_ID, runOrder: 0, sequence: 2, itemKind: "fact", order: 0 },
        eventType: runStatus === "created" ? "run_created" : "run_started",
        title: runStatus === "created" ? "Run created" : "Run started",
      },
    ],
    runs: [
      {
        runId: RUN_ID,
        status,
        current: true,
        runOrder: 0,
        committedThroughSequence: 2,
      },
    ],
    window: [],
    gaps: [],
    range: { olderAvailable: false, newerAvailable: false },
    stages: [],
    actionGroups: [],
  };
}

function sessionEnvelope(runStatus: RecoveryRunStatus): BrowserGoalSessionEnvelope {
  const goal: BrowserGoalSession = {
    goalId: GOAL_ID,
    intent: INTENT,
    currentRunId: RUN_ID,
    runStatus,
    execution: { state: "recoverable", committedThroughSequence: 2 },
    messages: [
      {
        messageId: "msg-recovery-user-1",
        role: "user",
        runId: RUN_ID,
        position: { afterSequence: 0, order: 0 },
        content: INTENT,
      },
    ],
    runs: [
      {
        runId: RUN_ID,
        status: runStatus,
        stepCount: 1,
        steps: [],
        current: true,
      },
    ],
    historyTruncated: false,
  };
  return { goal, session: sessionState(runStatus) };
}

/**
 * 构造一个可恢复 Run 的 Session 场景。
 *
 * @remarks
 * `created` 表示 Run 已创建但尚未在当前 Worker 启动，`running` 表示 Worker 中断。
 * 两种状态都投影 `execution.state: "recoverable"`，用于验证恢复入口的两条提交路径。
 *
 * @param runStatus - 恢复点的 Run 状态。
 * @returns 指向同一个 Goal 的完整 Fixture 场景。
 * @example
 * ```ts
 * const scenario = createSessionRecoveryScenario("running");
 * ```
 */
export function createSessionRecoveryScenario(runStatus: RecoveryRunStatus): FixtureScenario {
  const session = sessionState(runStatus);
  return {
    id: `session-recovery-${runStatus}`,
    description: `Recoverable ${runStatus} Run awaiting an explicit resume`,
    workspace: {
      data: createDefaultWorkspaceContext(),
    },
    goals: {
      data: {
        goals: [
          {
            goalId: GOAL_ID,
            runId: RUN_ID,
            intent: INTENT,
            workflowPhase: runStatus === "created" ? "ready" : "executing",
            runStatus,
            updatedAt: FIXED_TIME,
            archived: false,
          },
        ],
        unreadableCount: 0,
      },
    },
    goalSessionEnvelopes: {
      [GOAL_ID]: { data: sessionEnvelope(runStatus) },
    },
    goalSessionStateEnvelopes: {
      [GOAL_ID]: { data: { goal: goalState(runStatus), session } },
    },
    activities: {
      [GOAL_ID]: { data: activityPage(runStatus) },
    },
    events: {
      [GOAL_ID]: { initialEvents: [{ type: "state_sync", goalId: GOAL_ID, state: session }] },
    },
    models: {
      data: createDefaultModelCatalog(),
    },
  };
}

/** 可恢复 Run 的稳定 Goal 标识。 */
export const SESSION_RECOVERY_GOAL_ID = GOAL_ID;
