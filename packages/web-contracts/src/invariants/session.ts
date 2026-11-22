import type {
    BrowserGoalSessionState,
} from "../session";

/**
 * 窄 Goal 状态的失败 Run 终态摘要不变量。
 *
 * @remarks
 * `currentRunTerminalDetail` 只能出现在失败 Run 上；其他状态必须省略该字段。
 *
 * @param state - 已通过结构解析的窄 Goal 状态。
 * @returns 终态摘要与 Run 状态一致时为 `true`。
 *
 * @example
 * ```ts
 * if (hasConsistentTerminalDetail(state)) console.log(state.runStatus);
 * ```
 */
export function hasConsistentTerminalDetail(state: BrowserGoalSessionState): boolean {
    return state.currentRunTerminalDetail === undefined || state.runStatus === "failed";
}
