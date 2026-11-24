import { useEffect, useState } from "react";
import { browserApi } from "../api";
import { errorText } from "../trajectory-failure";
import type { BrowserGoalSession, BrowserTrajectoryDetail } from "../../../../packages/web-contracts/src/index";

/** 轨迹详情请求所属的选中事件身份。 */
export interface TrajectoryEventDetailSelection {
  /** 详情所属 Goal。 */
  readonly goalId: string;
  /** 详情所属 Run。 */
  readonly runId: string;
  /** 详情事件序号。 */
  readonly sequence: number;
  /** 当前完整 Session 快照；替换快照时重新读取详情。 */
  readonly session: BrowserGoalSession;
  /** 详情重新读取代次。 */
  readonly refresh: number;
}

/**
 * 当前选中轨迹事件的详情读取状态。
 *
 * @remarks
 * 每个非空状态都绑定到同一个稳定的选择描述。取消或切换事件后，旧响应不会写入或显示在新选择上。
 *
 * @example
 * ```tsx
 * if (detail.status === "loaded") renderDetail(detail.detail);
 * ```
 */
export type TrajectoryEventDetailState =
  | { readonly status: "idle" }
  | { readonly status: "loading"; readonly selection: TrajectoryEventDetailSelection }
  | { readonly status: "loaded"; readonly selection: TrajectoryEventDetailSelection; readonly detail: BrowserTrajectoryDetail }
  | { readonly status: "failed"; readonly selection: TrajectoryEventDetailSelection; readonly message: string };

/**
 * 读取所选轨迹事件详情，并在渲染边界屏蔽其他事件的旧结果。
 *
 * @remarks
 * 请求以 Goal、Run、事件序号、Session 快照、刷新代次和当前页提交水位为输入。输入身份变化会取消旧请求；
 * 新选择在 effect 发出请求前也立即呈现为加载状态，不短暂显示上一个事件的内容。
 *
 * @param selection - 当前选中的 Goal、Run、事件和读取代次；没有选中事件时传入 `null`。
 * @param committedThroughSequence - 在每次新请求开始时读取当前窗口提交边界的稳定函数。
 * @returns 与当前选中事件身份相符的加载、成功或失败状态。
 * @example
 * ```tsx
 * const selection = useMemo(() => selected === null ? null : ({ goalId, runId, sequence: selected, session, refresh }), [goalId, runId, selected, session, refresh]);
 * const detail = useTrajectoryEventDetail({ selection, committedThroughSequence: pages.committedThroughSequence });
 * ```
 */
export function useTrajectoryEventDetail({
  selection,
  committedThroughSequence,
}: {
  /** 当前选中的事件身份；没有打开事件详情时为 `null`。 */
  readonly selection: TrajectoryEventDetailSelection | null;
  /** 在请求开始时读取当前已显示窗口的提交边界。 */
  readonly committedThroughSequence: () => number | undefined;
}): TrajectoryEventDetailState {
  const [state, setState] = useState<TrajectoryEventDetailState>({ status: "idle" });

  useEffect(() => {
    if (selection === null) {
      setState({ status: "idle" });
      return;
    }
    const controller = new AbortController();
    setState({ status: "loading", selection });
    void browserApi.trajectoryDetail(selection.goalId, selection.runId, selection.sequence, committedThroughSequence(), controller.signal)
      .then(detail => {
        if (!controller.signal.aborted) setState({ status: "loaded", selection, detail });
      })
      .catch(reason => {
        if (!controller.signal.aborted) setState({ status: "failed", selection, message: errorText(reason) });
      });
    return () => controller.abort();
  }, [selection, committedThroughSequence]);

  if (selection === null) return { status: "idle" };
  if (state.status === "idle" || state.selection !== selection) {
    return { status: "loading", selection };
  }
  return state;
}
