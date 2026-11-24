import { BrowserApiError } from "./api";

/**
 * 把轨迹读取失败转换成面向用户的一句话说明。
 *
 * @remarks
 * 只识别轨迹读取会出现的访问过期、详情或载荷超限、游标过期与目标缺失；其余失败统一
 * 提示重试，不向用户暴露原始错误。
 *
 * @param reason - 读取请求抛出的任意原因。
 * @returns 可直接展示的失败说明。
 * @example
 * ```ts
 * setError(errorText(reason));
 * ```
 */
export function errorText(reason: unknown): string {
  if (reason instanceof BrowserApiError) {
    if (reason.status === 401 || reason.status === 403) return "Access expired. Reopen the URL printed by lazygoal web.";
    if (reason.code === "trajectory_detail_too_large") return "This event exceeds the 256 KiB detail limit. Complete Raw is unavailable.";
    if (reason.code === "trajectory_payload_too_large") return "This payload exceeds the local payload limit.";
    if (reason.code === "invalid_trajectory_cursor") return "This trajectory view has expired. Reload the Run.";
    if (reason.status === 404) return "The requested Goal, Run, or event is unavailable.";
  }
  return "Could not read the committed trajectory. Retry the request.";
}
