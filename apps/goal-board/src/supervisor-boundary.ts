import type { BrowserRunStatus } from "../../../packages/web-contracts/src/index";

/**
 * 卸任控件在当前 Run 状态下的可用性。
 *
 * @remarks
 * `allowed` 只是页面侧预判，服务端接收卸任命令时仍按当前 Run 与项目复核。
 */
export interface SupervisorReleaseBoundary {
    /** 当前状态是否允许提交卸任。 */
    readonly allowed: boolean;
    /** 控件提示：允许时为动作名，禁止时说明何时可以卸任。 */
    readonly hint: string;
}

const releaseAllowedHint = "Release supervisor";
const releaseBlockedHint = "Supervisor can be released before the Run starts or after it ends";

const boundaries: Record<BrowserRunStatus, SupervisorReleaseBoundary> = {
    created: { allowed: true, hint: releaseAllowedHint },
    running: { allowed: false, hint: releaseBlockedHint },
    waiting: { allowed: false, hint: releaseBlockedHint },
    completed: { allowed: true, hint: releaseAllowedHint },
    failed: { allowed: true, hint: releaseAllowedHint },
    cancelled: { allowed: true, hint: releaseAllowedHint },
};

/**
 * 判断 supervisor 卸任在当前 Run 状态是否可提交。
 *
 * @remarks
 * 服务端只接受 Run 尚未开始或已经结束的卸任；运行中与等待中仍保留控件位置，
 * 以禁用状态和提示表达限制。Run 进入终态不释放身份，因此终态仍可卸任。
 *
 * @param runStatus - 当前 Run 的生命周期状态。
 * @returns 该状态下的可用性与提示文案。
 * @example
 * ```ts
 * const boundary = supervisorReleaseBoundary("running"); // { allowed: false, hint: ... }
 * ```
 */
export function supervisorReleaseBoundary(runStatus: BrowserRunStatus): SupervisorReleaseBoundary {
    return boundaries[runStatus];
}
