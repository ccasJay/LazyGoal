import type {
  BrowserActivityPage,
  BrowserArchitectureGraph,
  BrowserArchitectureMetricsRefreshStatus,
  BrowserArchitectureReferencePreview,
  BrowserGoalList,
  BrowserGoalSession,
  BrowserGoalSessionEnvelope,
  BrowserGoalSessionState,
  BrowserGoalSessionStateEnvelope,
  BrowserModelCatalog,
  BrowserPermissionExemptionSummary,
  BrowserPermissionProfileResult,
  BrowserSessionState,
  BrowserSettings,
  BrowserTrajectoryDetail,
  BrowserTrajectoryPage,
  BrowserTrajectoryRuns,
  BrowserTrajectoryTimeline,
  BrowserWorkspaceContext,
  SessionMetricsSnapshot,
} from "../../../../packages/web-contracts/src/index";

/** 固定 fixture 架构图默认使用的源码版本。 */
export const FIXTURE_SOURCE_REVISION = "fixture-source-1";

/** 创建符合契约的默认工作区上下文。 */
export function createDefaultWorkspaceContext(): BrowserWorkspaceContext {
  return {
    workspaceRoot: "/workspace",
    worktreeRoot: null,
    branch: "main",
  };
}

/** 创建符合契约的默认源码架构图，包含内部与跨组件文件依赖。 */
export function createDefaultArchitectureGraph(): BrowserArchitectureGraph {
  return {
    sourceRevision: FIXTURE_SOURCE_REVISION,
    components: [
      { id: "apps/goal-board", name: "goal-board", kind: "app", sourceRoot: "apps/goal-board/src", collectable: true },
      { id: "packages/web-contracts", name: "web-contracts", kind: "package", sourceRoot: "packages/web-contracts/src", collectable: true },
    ],
    files: [
      { path: "apps/goal-board/src/api.ts", componentId: "apps/goal-board" },
      { path: "apps/goal-board/src/local.ts", componentId: "apps/goal-board" },
      { path: "packages/web-contracts/src/index.ts", componentId: "packages/web-contracts" },
    ],
    dependencies: [
      { from: "apps/goal-board/src/api.ts", to: "apps/goal-board/src/local.ts" },
      { from: "apps/goal-board/src/api.ts", to: "packages/web-contracts/src/index.ts" },
    ],
  };
}

/** 创建符合契约的默认指标采集状态。 */
export function createDefaultArchitectureMetricsRefreshStatus(
  scope: string,
): BrowserArchitectureMetricsRefreshStatus {
  return { scope, state: "idle" };
}

/** 创建符合契约的默认导入片段预览；高亮行包含一个相对导入。 */
export function createDefaultArchitectureReferencePreview(): BrowserArchitectureReferencePreview {
  return {
    startLine: 12,
    referenceLine: 14,
    lines: [
      "import {",
      "  contract,",
      '} from "../../contracts";',
      "",
      "export const value = contract;",
    ],
  };
}

/** 创建符合契约的空目标列表。 */
export function createDefaultGoalList(): BrowserGoalList {
  return {
    goals: [],
    unreadableCount: 0,
  };
}

/** 创建符合契约的窄会话状态。 */
export function createDefaultSessionState(goalId: string): BrowserSessionState {
  return {
    goalId,
    runId: "run-1",
    runStatus: "waiting",
    commitRevision: 1,
    queueRevision: 1,
    queuePaused: false,
    pendingMessageCount: 0,
    pendingSteerCount: 0,
    messages: { count: 0, recent: [] },
    needsRecovery: false,
    executionOwner: true,
  };
}

/** 创建符合契约的默认 Goal 状态。 */
export function createDefaultGoalSessionState(goalId: string): BrowserGoalSessionState {
  return {
    goalId,
    intent: "Empty goal",
    currentRunId: "run-1",
    runStatus: "waiting",
    currentRunStepCount: 0,
    history: {
      messages: { included: false, source: "activity" },
      steps: { included: false, source: "activity" },
      stages: { included: false, source: "activity" },
    },
  };
}

/** 创建符合契约的完整 Goal 详情。 */
export function createDefaultGoalSession(goalId: string): BrowserGoalSession {
  return {
    goalId,
    intent: "Empty goal",
    currentRunId: "run-1",
    runStatus: "waiting",
    messages: [],
    runs: [],
    historyTruncated: false,
  };
}

/** 创建默认的 GoalSession 信封。 */
export function createDefaultGoalSessionEnvelope(goalId: string): BrowserGoalSessionEnvelope {
  return {
    goal: createDefaultGoalSession(goalId),
    session: createDefaultSessionState(goalId),
  };
}

/** 创建默认的 GoalSessionState 窄信封。 */
export function createDefaultGoalSessionStateEnvelope(goalId: string): BrowserGoalSessionStateEnvelope {
  return {
    goal: createDefaultGoalSessionState(goalId),
    session: createDefaultSessionState(goalId),
  };
}

/** 创建符合契约的空活动页。 */
export function createDefaultActivityPage(goalId: string): BrowserActivityPage {
  return {
    goalId,
    limit: 50,
    items: [],
    runs: [],
    window: [],
    gaps: [],
    range: {
      olderAvailable: false,
      newerAvailable: false,
    },
    stages: [],
    actionGroups: [],
  };
}

/** 创建符合契约的空轨迹 Run 列表。 */
export function createDefaultTrajectoryRuns(): BrowserTrajectoryRuns {
  return {
    runs: [],
    nextOffset: null,
  };
}

/** 创建符合契约的空轨迹事件分页。 */
export function createDefaultTrajectoryPage(goalId: string): BrowserTrajectoryPage {
  return {
    goalId,
    run: {
      runId: "run-1",
      status: "completed",
      current: true,
      committedThroughSequence: 0,
    },
    entries: [],
    total: 0,
    committedCount: 0,
    committedThroughSequence: 0,
    previousCursor: null,
    nextCursor: null,
    locatedSequence: null,
  };
}

/** 创建符合契约的空轨迹时间线。 */
export function createDefaultTrajectoryTimeline(goalId: string): BrowserTrajectoryTimeline {
  return {
    goalId,
    runId: "run-1",
    committedThroughSequence: 0,
    eventCount: 0,
    timeRange: null,
    buckets: [],
  };
}

/** 创建符合契约的单条轨迹详情。 */
export function createDefaultTrajectoryDetail(goalId: string, sequence: number): BrowserTrajectoryDetail {
  return {
    event: {
      goalId,
      runId: "run-1",
      eventId: `evt-${sequence}`,
      sequence,
      occurredAt: "2026-01-01T00:00:00.000Z",
      phase: "execution",
      eventType: "run_started",
      payload: { type: "run_started" },
    },
    toolDurationMs: null,
    observationConfirmed: false,
    committedThroughSequence: sequence,
    correlation: {},
    related: {},
    payloadBytes: 2,
  };
}

/** 创建符合契约的默认模型目录。 */
export function createDefaultModelCatalog(): BrowserModelCatalog {
  return {
    provider: "default",
    currentModelId: "model-1",
    models: [
      {
        id: "model-1",
        displayName: "Test Model",
        availabilitySource: "configured",
        metadataSource: "configured",
        selectable: true,
      },
    ],
  };
}

/** 创建符合契约的空设置文件投影；没有连接与诊断。 */
export function createDefaultSettings(): BrowserSettings {
  return {
    version: { mtimeMs: 0, sha256: "0".repeat(64) },
    providers: [],
    diagnostics: [],
  };
}

/** 创建符合契约的默认权限档位结果。 */
export function createDefaultPermissionProfileResult(): BrowserPermissionProfileResult {
  return {
    ok: true,
    profile: {
      sandbox: "workspace-write",
      approvals: "on-request",
      reviewer: "user",
      writableRoots: [],
    },
    revision: 1,
  };
}

/** 创建符合契约的空边界豁免列表。 */
export function createDefaultPermissionExemptions(): readonly BrowserPermissionExemptionSummary[] {
  return [];
}

/** 创建符合契约的默认指标快照。 */
export function createDefaultSessionMetricsSnapshot(goalId: string): SessionMetricsSnapshot {
  return {
    goalId,
    stepCount: 3,
    reportedCalls: 2,
    missingCalls: 0,
    inputTokens: 1200,
    outputTokens: 450,
    coverage: "complete",
    cacheMeasuredCalls: 2,
    cacheExcludedCalls: 0,
    cacheHitRate: 0.25,
    throughputMeasuredCalls: 2,
    throughputExcludedCalls: 0,
    tokensPerSecond: 35.5,
    roundCount: 1,
    contextCapacity: null,
    runs: [],
  };
}
