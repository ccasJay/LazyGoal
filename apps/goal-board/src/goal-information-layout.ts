export const GOAL_INFORMATION_MIN_WIDTH = 300;
export const GOAL_INFORMATION_MAX_WIDTH = 460;
const MIN_CONVERSATION_WIDTH = 680;
const MIN_WORKSPACE_HEIGHT = 500;
export const GOAL_INFORMATION_MIN_WORKSPACE_WIDTH = MIN_CONVERSATION_WIDTH + GOAL_INFORMATION_MIN_WIDTH;

/**
 * 工作区的宽屏 Goal 详情布局。只记录显隐和用户设定的像素宽度，不保存抽屉、Goal 或权限状态。
 * @example
 * ```ts
 * const placement: GoalInformationPreference = { open: true, width: 344 };
 * ```
 */
export interface GoalInformationPreference {
  /** 宽屏会话允许就地显示详情时，是否恢复右栏。 */
  readonly open: boolean;
  /** 用户设定的宽度；临时窗口约束不覆盖它。 */
  readonly width: number;
}

export const DEFAULT_GOAL_INFORMATION: GoalInformationPreference = { open: false, width: 344 };

/** 只在会话留得下完整阅读宽度时使用右栏；短窗和其他视图保留原抽屉。 */
export function canDockGoalInformation(width: number, height: number, isConversationCanvas: boolean): boolean {
  return isConversationCanvas && width >= GOAL_INFORMATION_MIN_WORKSPACE_WIDTH && height >= MIN_WORKSPACE_HEIGHT;
}

/** 当前分栏能应用的宽度上限，不改变上次由用户选定的宽度。 */
export function maximumGoalInformationWidth(workspaceWidth: number): number {
  return Math.max(GOAL_INFORMATION_MIN_WIDTH, Math.min(GOAL_INFORMATION_MAX_WIDTH, workspaceWidth - MIN_CONVERSATION_WIDTH));
}

export function clampGoalInformationWidth(width: number, workspaceWidth: number): number {
  return Math.min(maximumGoalInformationWidth(workspaceWidth), Math.max(GOAL_INFORMATION_MIN_WIDTH, Math.round(width)));
}
