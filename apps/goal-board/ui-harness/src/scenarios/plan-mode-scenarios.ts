import type {
  BrowserControlIntentCommand,
  BrowserControlReceipt,
  BrowserGoalSessionState,
  BrowserGoalSessionStateEnvelope,
  BrowserSessionState,
} from "../../../../../packages/web-contracts/src/index";
import { createDefaultModelCatalog, createDefaultWorkspaceContext } from "../default-fixtures";
import type { FixtureScenario } from "../fixture-types";

/** 等待 Plan Mode 预约的 Goal。 */
export const PLAN_MODE_GOAL_ID = "goal-plan-reserve";
/** 预约未结算时可以切走的另一个终态 Goal。 */
export const PLAN_MODE_OTHER_GOAL_ID = "goal-plan-other";
/** 用于验证「其他来源先创建下一 Run」的新 Run。 */
export const PLAN_MODE_NEXT_RUN_ID = "run-plan-next";

/** 预约场景可控的权威状态。 */
export interface PlanModeScenarioState {
  /** 目标终态 Run 是否已经保存下一轮 Plan Mode。 */
  readonly nextRunMode: boolean;
  /** 当前 Run 标识；变化表示目标 Run 已过期。 */
  readonly currentRunId: string;
  readonly currentRunMode: "normal" | "plan";
  readonly runStatus: "completed" | "created";
  /** 控制快照的提交修订；变化会驱动页面重新核验。 */
  readonly revision: number;
}

/** 尚未预约、当前 Run 已完成的基线状态。 */
export const planModeBaseline: PlanModeScenarioState = {
  nextRunMode: false,
  currentRunId: "run-plan-reserve",
  currentRunMode: "normal",
  runStatus: "completed",
  revision: 3,
};

function sessionState(goalId: string, state: PlanModeScenarioState): BrowserSessionState {
  return {
    goalId,
    runId: state.currentRunId,
    runStatus: state.runStatus,
    mode: state.currentRunMode,
    commitRevision: state.revision,
    queueRevision: 0,
    queuePaused: false,
    pendingMessageCount: 0,
    pendingSteerCount: 0,
    needsRecovery: false,
    executionOwner: true,
    messages: { count: 0, recent: [] },
  };
}

function goalState(goalId: string, intent: string, state: PlanModeScenarioState): BrowserGoalSessionState {
  return {
    goalId,
    intent,
    currentRunId: state.currentRunId,
    runStatus: state.runStatus,
    currentRunMode: state.currentRunMode,
    currentRunStepCount: 1,
    history: {
      messages: { included: false, source: "activity" },
      steps: { included: false, source: "activity" },
      stages: { included: false, source: "activity" },
    },
    continuation: { available: true },
    ...(state.nextRunMode ? { nextRunMode: "plan" as const } : {}),
  };
}

function stateEnvelope(goalId: string, intent: string, state: PlanModeScenarioState): BrowserGoalSessionStateEnvelope {
  return { goal: goalState(goalId, intent, state), session: sessionState(goalId, state) };
}

function accepted(intent: BrowserControlIntentCommand): BrowserControlReceipt {
  if (intent.kind === "plan_mode") {
    return {
      intentId: intent.intentId,
      status: "accepted",
      result: { kind: "plan_mode", result: { ok: true, goalId: intent.goalId, runId: intent.runId, existing: false } },
    };
  }
  if (intent.kind === "session_input") {
    return {
      intentId: intent.intentId,
      status: "accepted",
      result: {
        kind: "session_input",
        result: {
          ok: true,
          existing: false,
          receipt: {
            goalId: intent.goalId,
            inputId: intent.input.inputId,
            kind: intent.input.kind,
            sequence: 1,
            status: "pending",
            admittedAtRevision: 1,
          },
        },
      },
    };
  }
  return { intentId: intent.intentId, status: "unknown" };
}

/**
 * 构造 Plan Mode 预约场景。
 *
 * @param state - 目标 Goal 的权威状态；其他 Goal 保持基线终态。
 * @param receipt - 可选的控制收据覆盖；省略时所有命令都被受理。
 * @returns 可直接交给 UI harness 的确定性场景。
 * @example
 * ```ts
 * const scenario = planModeScenario({ ...planModeBaseline, nextRunMode: true });
 * ```
 */
export function planModeScenario(
  state: PlanModeScenarioState,
  receipt: (intent: BrowserControlIntentCommand) => BrowserControlReceipt = accepted,
): FixtureScenario {
  const baseIntent = "Prepare the controlled plan-mode task";
  const otherIntent = "Review the settled Goal";
  return {
    id: "plan-mode-reservation",
    description: "Terminal Goal reserving Plan Mode for its next Run",
    workspace: { data: createDefaultWorkspaceContext() },
    goals: {
      data: {
        goals: [
          {
            goalId: PLAN_MODE_GOAL_ID,
            runId: state.currentRunId,
            intent: baseIntent,
            workflowPhase: "executing",
            runStatus: state.runStatus,
            updatedAt: "2026-01-01T12:00:00.000Z",
            archived: false,
          },
          {
            goalId: PLAN_MODE_OTHER_GOAL_ID,
            runId: "run-plan-other",
            intent: otherIntent,
            workflowPhase: "executing",
            runStatus: "completed",
            updatedAt: "2026-01-01T11:00:00.000Z",
            archived: false,
          },
        ],
        unreadableCount: 0,
      },
    },
    goalSessionStateEnvelopes: {
      [PLAN_MODE_GOAL_ID]: { data: stateEnvelope(PLAN_MODE_GOAL_ID, baseIntent, state) },
      [PLAN_MODE_OTHER_GOAL_ID]: {
        data: stateEnvelope(PLAN_MODE_OTHER_GOAL_ID, otherIntent, {
          ...planModeBaseline,
          currentRunId: "run-plan-other",
        }),
      },
    },
    events: {
      [PLAN_MODE_GOAL_ID]: {
        initialEvents: [{
          type: "state_sync",
          goalId: PLAN_MODE_GOAL_ID,
          state: sessionState(PLAN_MODE_GOAL_ID, state),
        }],
      },
      [PLAN_MODE_OTHER_GOAL_ID]: {
        initialEvents: [{
          type: "state_sync",
          goalId: PLAN_MODE_OTHER_GOAL_ID,
          state: sessionState(PLAN_MODE_OTHER_GOAL_ID, {
            ...planModeBaseline,
            currentRunId: "run-plan-other",
          }),
        }],
      },
    },
    models: { data: createDefaultModelCatalog() },
    controlReceipt: receipt,
  };
}
