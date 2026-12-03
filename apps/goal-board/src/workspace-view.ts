/** 主窗口当前显示的主内容区。 */
export type WorkspaceView = "project" | "conversation" | "architecture";

/** 主窗口可以显示哪些视图的当前事实。 */
export interface WorkspaceViewAvailability {
  /** 是否已有选中的 Goal 或打开的草稿会话。 */
  readonly conversation: boolean;
  /** 是否已有选中的 Goal；架构视图按 Goal 取数。 */
  readonly architecture: boolean;
}

/**
 * 把请求的视图收敛为当前可显示的视图。
 *
 * @remarks
 * 会话与架构都以选中的 Goal 为内容来源：Goal 被移除或草稿关闭后不再请求这些视图时，
 * 主内容区回到项目概览，而不是留下无法解释的空视图。收敛是展示派生，不修改选择本身，
 * 因此恢复选择后仍可回到原来的视图。
 *
 * @param requested - 用户最近一次请求的视图。
 * @param available - 当前可显示的视图。
 * @returns 实际渲染的视图。
 * @example
 * ```ts
 * const view = resolveWorkspaceView("architecture", { conversation: false, architecture: false });
 * // "project"
 * ```
 */
export function resolveWorkspaceView(
  requested: WorkspaceView,
  available: WorkspaceViewAvailability,
): WorkspaceView {
  if (requested === "architecture" && !available.architecture) return "project";
  if (requested === "conversation" && !available.conversation) return "project";
  return requested;
}

/**
 * 在侧栏选中一个 Goal 后应显示的视图。
 *
 * @remarks
 * 从 Architecture 打开另一个 Goal 时保持架构视图，因为架构视图就是当前 Goal 的展示；
 * 其余情况下选中 Goal 进入会话。该规则让侧栏切换 Goal 与顶栏切换视图互不覆盖。
 *
 * @param current - 切换前的视图。
 * @returns 切换后的视图；架构视图保持，其他视图进入会话。
 * @example
 * ```ts
 * viewAfterGoalSelected("architecture"); // "architecture"
 * viewAfterGoalSelected("project"); // "conversation"
 * ```
 */
export function viewAfterGoalSelected(current: WorkspaceView): WorkspaceView {
  return current === "architecture" ? "architecture" : "conversation";
}
