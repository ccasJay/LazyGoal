/**
 * 当前订阅被明确拒绝、必须停止自动重试的稳定原因。
 *
 * @remarks
 * 这些拒绝需要用户重新建立身份或处理目标，而不是等待服务恢复；暂时断线与
 * 服务不可用不在此列。
 *
 * @example
 * ```ts
 * const reason: StreamRejectionReason = "goal_unreadable";
 * ```
 */
export type StreamRejectionReason =
  | "unauthorized"
  | "project_not_open"
  | "goal_not_found"
  | "goal_unreadable";

const streamRejections: ReadonlySet<string> = new Set([
  "unauthorized",
  "project_not_open",
  "goal_not_found",
  "goal_unreadable",
]);

/**
 * 识别必须停止当前订阅自动重试的稳定拒绝。
 *
 * @remarks
 * 按错误携带的稳定错误码判定，不依赖状态码或消息文本；网络错误与暂时不可用没有
 * 这些错误码，仍按自动重连处理。
 *
 * @param cause - SSE 读取抛出的错误。
 * @returns 明确拒绝原因；应按自动重连处理的错误返回 `undefined`。
 * @example
 * ```ts
 * if (streamRejectionReason(error) !== undefined) stopRetrying();
 * ```
 */
export function streamRejectionReason(cause: unknown): StreamRejectionReason | undefined {
  if (cause === null || typeof cause !== "object" || !("code" in cause)) return undefined;
  const code = (cause as { readonly code?: unknown }).code;
  return typeof code === "string" && streamRejections.has(code)
    ? code as StreamRejectionReason
    : undefined;
}

/**
 * 释放一次观察时必须回收的本地资源。
 *
 * @remarks
 * 释放只覆盖浏览器本地的订阅、请求、合并帧与观察资源；它不发送 Interrupt，不撤销
 * 已受理输入，也不关闭宿主 Runtime。
 */
export interface ObservationRelease {
  /** 中止本视图尚未完成的本地读取。 */
  readonly abortLocalReads: true;
  /** 取消尚未提交的合并帧。 */
  readonly cancelPendingFrames: true;
  /** 断开本视图的 Goal 范围订阅。 */
  readonly detachSubscription: true;
  /** 不发送 Interrupt。 */
  readonly sendInterrupt: false;
  /** 不撤销已受理输入。 */
  readonly revokeAcceptedInputs: false;
  /** 不关闭宿主 Runtime。 */
  readonly closeHostRuntime: false;
}

/**
 * 生成一次观察释放应当执行的动作集合。
 *
 * @remarks
 * 该集合是纯声明：调用方按此释放浏览器本地资源，不得据此中断 Runtime 执行。
 *
 * @returns 释放动作集合。
 * @example
 * ```ts
 * releaseObservation().sendInterrupt; // false
 * ```
 */
export function releaseObservation(): ObservationRelease {
  return {
    abortLocalReads: true,
    cancelPendingFrames: true,
    detachSubscription: true,
    sendInterrupt: false,
    revokeAcceptedInputs: false,
    closeHostRuntime: false,
  };
}
