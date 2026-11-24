import type { BrowserActivityPage } from "../../../../../packages/web-contracts/src/index";
import type { FixtureScenario } from "../fixture-types";
import { sessionCommandScenario } from "./session-command-scenario";

/** 分页 Activity 场景使用的 Goal。 */
export const SESSION_PAGED_GOAL_ID = "goal-session-command";
/** 更早一页插入的稳定项身份。 */
export const OLDER_ACTIVITY_ITEM_ID = "item-older-1";

/** 首屏页额外声明更早方向仍有记录，使滚动触发条件成立。 */
function firstScreenPage(): BrowserActivityPage {
  const data = sessionCommandScenario.activities?.[SESSION_PAGED_GOAL_ID]?.data;
  if (data === undefined) throw new Error("paged_activity_source_missing");
  return { ...data, beforeCursor: "cursor-older", range: { ...data.range, olderAvailable: true } };
}

/**
 * 更早一页：只含一条排在首屏记录之前的消息，并保持更早方向仍可读。
 *
 * @remarks
 * 保持更早方向状态不变，避免提示行高度变化干扰阅读位置测量。
 */
function olderPage(): BrowserActivityPage {
  const base = firstScreenPage();
  const first = base.items[0];
  if (first === undefined) throw new Error("paged_activity_source_missing");
  const position = { ...first.position, sequence: 0, itemKind: "message" as const, order: 0 };
  return {
    goalId: base.goalId,
    limit: base.limit,
    items: [
      {
        type: "message",
        itemId: OLDER_ACTIVITY_ITEM_ID,
        messageId: "msg-older-1",
        role: "user",
        runId: first.runId,
        position,
        content: "Earlier request loaded from the older page",
        contentLength: 40,
        truncated: false,
      },
      ...base.items,
    ],
    runs: base.runs,
    window: base.window,
    gaps: [],
    range: { first: position, last: base.range.last, olderAvailable: true, newerAvailable: false },
    stages: base.stages,
    actionGroups: base.actionGroups,
  };
}

/**
 * 首屏之后仍有更早记录可读的 Activity 场景。
 *
 * @remarks
 * 读取 `before` 游标时仍返回同一页，因此本地滚动触发的读取不会改变可见记录；可用于
 * 覆盖滚动续读路径。
 *
 * @example
 * ```ts
 * await launchEnvironment({ view: "session", goalId: SESSION_PAGED_GOAL_ID, scenario: sessionPagedActivityScenario });
 * ```
 */
export const sessionPagedActivityScenario: FixtureScenario = {
  ...sessionCommandScenario,
  id: "session-paged-activity",
  description: "Session whose first activity page still offers earlier records",
  activities: { [SESSION_PAGED_GOAL_ID]: { data: firstScreenPage() } },
};

/**
 * 读取更早游标时返回一条插入到首屏记录之前的消息。
 *
 * @remarks
 * 只改变 `before` 之后可读到的内容，用于验证插入顺序与阅读锚点恢复。
 *
 * @example
 * ```ts
 * server.updateScenario(sessionOlderActivityScenario);
 * ```
 */
export const sessionOlderActivityScenario: FixtureScenario = {
  ...sessionPagedActivityScenario,
  id: "session-older-activity",
  description: "Session whose earlier page contains one additional record",
  activities: { [SESSION_PAGED_GOAL_ID]: { data: olderPage() } },
};
