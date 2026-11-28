import type {
  BrowserActivityPage,
  BrowserGoalSession,
  BrowserGoalSessionEnvelope,
  BrowserGoalSessionState,
  BrowserModelCatalog,
  BrowserSessionState,
} from "../../../../../packages/web-contracts/src/index";
import { createDefaultModelCatalog, createDefaultWorkspaceContext } from "../default-fixtures";
import type { FixtureScenario } from "../fixture-types";

const FIXED_TIME = "2026-01-01T12:00:00.000Z";

interface GoalDescriptor {
  readonly goalId: string;
  readonly runId: string;
  readonly intent: string;
}

/** Alpha Goal：测试切换 Run 与保留模型显示的目标。 */
export const SESSION_MODEL_ALPHA: GoalDescriptor = {
  goalId: "goal-model-alpha",
  runId: "run-model-alpha-1",
  intent: "Draft the migration plan for the billing service",
};

/** Beta Goal：用于验证旧模型显示不会跟随 Goal 切换。 */
export const SESSION_MODEL_BETA: GoalDescriptor = {
  goalId: "goal-model-beta",
  runId: "run-model-beta-1",
  intent: "Audit the release checklist",
};

/** Alpha 场景覆盖参数。 */
export interface SessionModelScenarioOptions {
  /** Alpha 当前 Run；改变时模拟同一 Goal 的新 Run。 */
  readonly alphaRunId?: string;
  /** Alpha 会话状态的提交修订；必须高于旧快照才会被接纳。 */
  readonly alphaRevision?: number;
  /** Alpha 的执行状态；`recoverable` 表示 Worker 中断后等待恢复。 */
  readonly alphaExecution?: "active" | "recoverable";
  /** 两个 Goal 是否已结算；终态 Goal 可切换推理档位与续发消息。 */
  readonly terminal?: boolean;
}

/**
 * 目录中的默认连接声明 High／Low 两档推理强度。
 *
 * @returns 带推理档位的模型目录，用于驱动推理偏好身份用例。
 * @example
 * ```ts
 * const catalog = sessionModelCatalog();
 * ```
 */
export function sessionModelCatalog(): BrowserModelCatalog {
  const catalog = createDefaultModelCatalog();
  return {
    ...catalog,
    name: "primary",
    models: catalog.models.map((model) => ({
      ...model,
      reasoningEfforts: ["high", "low"],
    })),
  };
}

function sessionState(
  goal: GoalDescriptor,
  runId: string,
  revision: number,
  executionOwner: boolean,
  terminal: boolean,
): BrowserSessionState {
  return {
    goalId: goal.goalId,
    runId,
    runStatus: terminal ? "completed" : "running",
    commitRevision: revision,
    queueRevision: 1,
    queuePaused: false,
    pendingMessageCount: 0,
    pendingSteerCount: 0,
    messages: { count: 0, recent: [] },
    needsRecovery: false,
    executionOwner,
  };
}

function goalState(
  goal: GoalDescriptor,
  runId: string,
  execution: "active" | "recoverable",
  terminal: boolean,
): BrowserGoalSessionState {
  return {
    goalId: goal.goalId,
    intent: goal.intent,
    currentRunId: runId,
    runStatus: terminal ? "completed" : "running",
    currentRunStepCount: 1,
    execution: { state: terminal ? "inactive" : execution, committedThroughSequence: 2 },
    continuation: terminal ? { available: true } : { available: false, reason: "run_not_terminal" },
    history: {
      messages: { included: false, source: "activity" },
      steps: { included: false, source: "activity" },
      stages: { included: false, source: "activity" },
    },
  };
}

function sessionEnvelope(
  goal: GoalDescriptor,
  runId: string,
  execution: "active" | "recoverable",
  session: BrowserSessionState,
  terminal: boolean,
): BrowserGoalSessionEnvelope {
  const projected: BrowserGoalSession = {
    goalId: goal.goalId,
    intent: goal.intent,
    currentRunId: runId,
    runStatus: terminal ? "completed" : "running",
    execution: { state: terminal ? "inactive" : execution, committedThroughSequence: 2 },
    messages: [
      {
        messageId: `msg-${goal.goalId}`,
        role: "user",
        runId,
        position: { afterSequence: 0, order: 0 },
        content: goal.intent,
      },
    ],
    runs: [{ runId, status: terminal ? "completed" : "running", stepCount: 1, steps: [], current: true }],
    historyTruncated: false,
  };
  return { goal: projected, session };
}

function activityPage(goal: GoalDescriptor, runId: string, terminal: boolean): BrowserActivityPage {
  return {
    goalId: goal.goalId,
    limit: 50,
    items: [
      {
        type: "message",
        itemId: `item-${goal.goalId}-user`,
        messageId: `msg-${goal.goalId}`,
        role: "user",
        runId,
        position: { runId, runOrder: 0, sequence: 1, itemKind: "message", order: 0 },
        content: goal.intent,
        contentLength: goal.intent.length,
        truncated: false,
      },
      {
        type: "fact",
        itemId: `item-${goal.goalId}-fact`,
        eventId: `evt-${goal.goalId}`,
        runId,
        position: { runId, runOrder: 0, sequence: 2, itemKind: "fact", order: 0 },
        eventType: "run_started",
        title: "Run started",
      },
    ],
    runs: [{ runId, status: terminal ? "completed" : "running", current: true, runOrder: 0, committedThroughSequence: 2 }],
    window: [],
    gaps: [],
    range: { olderAvailable: false, newerAvailable: false },
    stages: [],
    actionGroups: [],
  };
}

/**
 * 构造两个运行中 Goal 的 Session 场景。
 *
 * @remarks
 * Alpha 用于验证同一 Goal 换 Run 时保留模型显示，Beta 用于验证切换 Goal 时不沿用
 * 旧标签。两者共享同一份带推理档位的模型目录；目录端点的模式由调用方覆盖。
 *
 * @param options - Alpha 的 Run、提交修订与执行状态。
 * @returns 指向两个运行中 Goal 的 Fixture 场景。
 * @example
 * ```ts
 * const scenario = createSessionModelScenario({ alphaRunId: "run-model-alpha-2", alphaRevision: 6 });
 * ```
 */
export function createSessionModelScenario(options: SessionModelScenarioOptions = {}): FixtureScenario {
  const alphaRunId = options.alphaRunId ?? SESSION_MODEL_ALPHA.runId;
  const alphaRevision = options.alphaRevision ?? 2;
  const alphaExecution = options.alphaExecution ?? "active";
  const terminal = options.terminal ?? false;
  const alphaSession = sessionState(SESSION_MODEL_ALPHA, alphaRunId, alphaRevision, alphaExecution === "active", terminal);
  const betaSession = sessionState(SESSION_MODEL_BETA, SESSION_MODEL_BETA.runId, 2, true, terminal);
  return {
    id: "session-model",
    description: "Two running Goals for model directory display and effort identity",
    workspace: {
      data: createDefaultWorkspaceContext(),
    },
    goals: {
      data: {
        unreadableCount: 0,
        goals: [
          {
            goalId: SESSION_MODEL_ALPHA.goalId,
            runId: alphaRunId,
            intent: SESSION_MODEL_ALPHA.intent,
            workflowPhase: terminal ? "delivered" : "executing",
            runStatus: terminal ? "completed" : "running",
            updatedAt: FIXED_TIME,
            archived: false,
          },
          {
            goalId: SESSION_MODEL_BETA.goalId,
            runId: SESSION_MODEL_BETA.runId,
            intent: SESSION_MODEL_BETA.intent,
            workflowPhase: terminal ? "delivered" : "executing",
            runStatus: terminal ? "completed" : "running",
            updatedAt: FIXED_TIME,
            archived: false,
          },
        ],
      },
    },
    goalSessionEnvelopes: {
      [SESSION_MODEL_ALPHA.goalId]: { data: sessionEnvelope(SESSION_MODEL_ALPHA, alphaRunId, alphaExecution, alphaSession, terminal) },
      [SESSION_MODEL_BETA.goalId]: {
        data: sessionEnvelope(SESSION_MODEL_BETA, SESSION_MODEL_BETA.runId, "active", betaSession, terminal),
      },
    },
    goalSessionStateEnvelopes: {
      [SESSION_MODEL_ALPHA.goalId]: { data: { goal: goalState(SESSION_MODEL_ALPHA, alphaRunId, alphaExecution, terminal), session: alphaSession } },
      [SESSION_MODEL_BETA.goalId]: {
        data: { goal: goalState(SESSION_MODEL_BETA, SESSION_MODEL_BETA.runId, "active", terminal), session: betaSession },
      },
    },
    activities: {
      [SESSION_MODEL_ALPHA.goalId]: { data: activityPage(SESSION_MODEL_ALPHA, alphaRunId, terminal) },
      [SESSION_MODEL_BETA.goalId]: { data: activityPage(SESSION_MODEL_BETA, SESSION_MODEL_BETA.runId, terminal) },
    },
    events: {
      [SESSION_MODEL_ALPHA.goalId]: { initialEvents: [{ type: "state_sync", goalId: SESSION_MODEL_ALPHA.goalId, state: alphaSession }] },
      [SESSION_MODEL_BETA.goalId]: { initialEvents: [{ type: "state_sync", goalId: SESSION_MODEL_BETA.goalId, state: betaSession }] },
    },
    models: {
      data: sessionModelCatalog(),
    },
  };
}
