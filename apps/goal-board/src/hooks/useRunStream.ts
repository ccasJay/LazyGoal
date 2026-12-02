import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { BrowserActivityPage, BrowserControlScope, BrowserGoalActivityEvent } from "../../../../packages/web-contracts/src/index";
import { browserApi } from "../api";
import { createTextBatcher } from "../live-text-batch";
import type { LiveTextBlock, OrderedGoalEvent } from "../live-timeline";
import { recordExecutionProgress, type ExecutionProgressEntry } from "../execution-progress";
import {
  EMPTY_SESSION_OUTPUT_DISPLAY,
  applySessionOutputEvent,
  reconcileCandidatePresentation,
} from "../session-output-consumer";
import { readScopesForEvent } from "../control/event-routing";
import { releaseObservation, streamRejectionReason } from "../session-stream-recovery";
import type { GoalView } from "../control/types";
import type { ControlIntents } from "./useControlIntents";
import {
  applyTextDelta,
  createLivePreviewState,
  latestSource,
  releaseSources,
  takeoverCommittedSources,
  type LivePreviewState,
  type TextDeltaInput,
} from "../streaming-render";

const retainedToolActivityKinds = new Set([
  "tool_started",
  "tool_finished",
  "tool_attempt_started",
  "tool_attempt_failed",
  "activity_boundary",
]);

/**
 * 决定一个公开活动事件是否进入实时活动列表。
 *
 * @remarks
 * 工具活动始终保留，并让后续正文保留一条边界；纯正文分片只在工具活动之后保留
 * 第一条边界，因此逐帧增长不会重算活动分组。
 *
 * @param activity - 已通过 wire 校验的活动事件。
 * @param textBoundaryPending - 当前是否等待一条正文边界。
 * @returns 需要保留的活动与更新后的边界状态。
 * @example
 * ```ts
 * const retained = retainLiveEvent(event.activity, true);
 * ```
 */
export function retainLiveEvent(
  activity: BrowserGoalActivityEvent,
  textBoundaryPending: boolean,
): { readonly activity?: BrowserGoalActivityEvent; readonly textBoundaryPending: boolean } {
  if (activity.kind === "assistant_text_delta") {
    if (!textBoundaryPending) return { textBoundaryPending: false };
    return {
      activity: {
        kind: "activity_boundary",
        sourceEventId: activity.sourceEventId,
        sourceCursor: activity.sourceCursor,
        reason: "assistant_reply",
      },
      textBoundaryPending: false,
    };
  }
  if (!retainedToolActivityKinds.has(activity.kind)) return { textBoundaryPending };
  return {
    activity,
    textBoundaryPending: activity.kind === "activity_boundary" ? textBoundaryPending : true,
  };
}

export function useRunStream({
  control,
  activityPage,
  onSessionConfirmed,
  onReadScopes,
}: {
  control: ControlIntents;
  activityPage: BrowserActivityPage | null;
  onSessionConfirmed: () => void;
  onReadScopes: (view: GoalView, scopes: readonly BrowserControlScope[], signal: AbortSignal) => Promise<void>;
}) {
  const { currentState, ownsView, applyEvent, disconnect, reject } = control;
  const { view, snapshot, connection } = control.state;
  const selectedGoalId = view?.goalId ?? null;
  const session = snapshot?.goal ?? null;
  const hasSession = session !== null;
  const [outputDisplay, setOutputDisplay] = useState(EMPTY_SESSION_OUTPUT_DISPLAY);
  const [liveEvents, setLiveEvents] = useState<OrderedGoalEvent[]>([]);
  const [progressEntries, setProgressEntries] = useState<readonly ExecutionProgressEntry[]>([]);
  const [livePreview, setLivePreview] = useState<LivePreviewState>(createLivePreviewState());
  const livePreviewRef = useRef<LivePreviewState>(livePreview);
  const onReadScopesRef = useRef(onReadScopes);
  const liveText = latestSource(livePreview, session?.currentRunId ?? "")?.content ?? "";
  const liveActivity = outputDisplay.liveActivity || null;

  /** 当前累积中的来源键；由 Runtime 的正文来源决定，换源时旧来源独立保留。 */
  const sourceRef = useRef<string | null>(null);
  const liveOrderRef = useRef(0);
  const sourceOrdersRef = useRef(new Map<string, number>());

  const nextLiveOrder = useCallback((): number => {
    liveOrderRef.current += 1;
    return liveOrderRef.current;
  }, []);

  /** 唯一的状态提交入口：同步 ref 与 React 状态，避免帧回调读到旧状态。 */
  const commitPreview = useCallback((next: LivePreviewState): void => {
    livePreviewRef.current = next;
    setLivePreview(next);
  }, []);

  const resetPreview = useCallback((): void => {
    textBoundaryPendingRef.current = false;
    commitPreview(createLivePreviewState());
  }, [commitPreview]);

  /**
   * 工具活动之后是否还需要一条正文边界。
   *
   * @remarks
   * 纯正文分片只在工具活动之后保留一条边界事实；逐帧重复边界会让活动分组随每次增量重算。
   */
  const textBoundaryPendingRef = useRef(false);

  const livePreviews: readonly LiveTextBlock[] = livePreview.sources.map((source) => ({
    ...source,
    order: sourceOrdersRef.current.get(source.sourceKey) ?? 0,
    active: sourceRef.current === source.sourceKey,
  }));

  /** 结束当前正文块；后续增量必须由 Runtime 来源重新开启，不能回填到已显示节点。 */
  const closeSource = useCallback((): void => {
    sourceRef.current = null;
  }, []);

  /** 释放仍处于临时的正文；正式历史接管前由调用方显式清空。 */
  const clearLiveText = useCallback((): void => {
    sourceRef.current = null;
    commitPreview(releaseSources(livePreviewRef.current));
  }, [commitPreview]);

  /**
   * 按 Runtime 来源键接纳一段增量。
   *
   * @remarks
   * 接纳规则集中在 {@link applyTextDelta}；本回调只把已接纳的状态推向渲染，
   * 未接纳的重复不会改变页面。已接纳来源出现位置跳跃或部分重叠时结束当前观察：
   * 清除临时正文与排队帧，再从已提交状态重新同步。
   */
  const acceptDelta = useCallback((delta: TextDeltaInput): void => {
    const { state, outcome } = applyTextDelta(livePreviewRef.current, delta);
    if (outcome === "gap") {
      gapHandlerRef.current?.();
      return;
    }
    if (state === livePreviewRef.current) return;
    commitPreview(state);
  }, [commitPreview]);

  /** 观察故障时的收敛入口；由当前连接的读取循环注册。 */
  const gapHandlerRef = useRef<(() => void) | null>(null);

  // 展示投影与按来源的临时正文保持一致：页面只读取派生正文。
  useEffect(() => {
    setOutputDisplay((current) => (current.liveText === liveText ? current : { ...current, liveText }));
  }, [liveText]);

  /**
   * 打字机增量的按帧合并缓冲；缓冲按来源身份累积，不丢弃已经到达的正文。
   */
  const textBatcherRef = useRef<ReturnType<typeof createTextBatcher<TextDeltaInput>> | null>(null);
  if (textBatcherRef.current === null) {
    textBatcherRef.current = createTextBatcher<TextDeltaInput>((delta) => acceptDelta(delta));
  }
  const textBatcher = textBatcherRef.current;

  useLayoutEffect(() => {
    onReadScopesRef.current = onReadScopes;
  }, [onReadScopes]);

  useLayoutEffect(() => {
    textBatcher.clear();
    sourceRef.current = null;
    livePreviewRef.current = createLivePreviewState();
    setLivePreview(livePreviewRef.current);
    setOutputDisplay(EMPTY_SESSION_OUTPUT_DISPLAY);
    setLiveEvents([]);
    setProgressEntries([]);
  }, [textBatcher, view]);

  // 新的 Run 重置实时顺序；不同 Run 的临时节点不共享排序。
  useEffect(() => {
    liveOrderRef.current = 0;
    sourceOrdersRef.current.clear();
    sourceRef.current = null;
  }, [view, session?.currentRunId]);

  // Run 到达终态后，临时正文、进度与实时工具节点由已提交历史接管。
  const runIsTerminal = session !== null
    && (session.runStatus === "completed" || session.runStatus === "failed" || session.runStatus === "cancelled");
  useEffect(() => {
    if (!runIsTerminal) return;
    sourceRef.current = null;
    resetPreview();
    setLiveEvents([]);
    setProgressEntries([]);
  }, [runIsTerminal, session?.currentRunId, resetPreview]);

  useLayoutEffect(() => {
    if (activityPage === null || selectedGoalId !== activityPage.goalId) return;
    setOutputDisplay((current) => reconcileCandidatePresentation(current, activityPage));
    // 已提交的正式消息接管同来源的临时正文：两者在同一帧内交接，不先清空再补回。
    const committed = new Set<string>();
    for (const item of activityPage.items) {
      if (item.type === "message" && item.sourceKey !== undefined) committed.add(item.sourceKey);
    }
    const takenOver = takeoverCommittedSources(livePreviewRef.current, committed);
    if (takenOver === livePreviewRef.current) return;
    if (sourceRef.current !== null && committed.has(sourceRef.current)) sourceRef.current = null;
    commitPreview(takenOver);
  }, [activityPage, selectedGoalId, commitPreview]);

  // 后继 Run 开始时清除上一 Run 的未提交正文；正式消息与候选结算不受影响。
  useEffect(() => {
    resetPreview();
  }, [session?.currentRunId, resetPreview]);

  useEffect(() => {
    if (view === null || !hasSession) return;
    const controller = new AbortController();
    const active = () => ownsView(view) && !controller.signal.aborted;
    let connectionReads: AbortController | undefined;

    const delay = () =>
      new Promise<void>((resolve) => {
        const timeout = window.setTimeout(resolve, 800);
        controller.signal.addEventListener(
          "abort",
          () => {
            window.clearTimeout(timeout);
            resolve();
          },
          { once: true }
        );
      });

    const listen = async () => {
      // 重建订阅后先等新连接的 state_sync 确认权威状态，再接收后续进度。
      let reconnected = false;
      while (active()) {
        const reads = new AbortController();
        connectionReads = reads;
        let awaitingSync = reconnected;
        let resetLiveContent = false;
        const resetAfterSync = () => {
          if (!active() || reads.signal.aborted || resetLiveContent || !currentState().connection.synced) return;
          resetLiveContent = true;
          setProgressEntries([]);
          textBatcher.clear();
          sourceRef.current = null;
          liveOrderRef.current = 0;
          sourceOrdersRef.current.clear();
          resetPreview();
          setOutputDisplay((current) => ({ ...current, liveText: "" }));
        };
        const readScopes = (scopes: readonly BrowserControlScope[]) => {
          if (scopes.length === 0 || reads.signal.aborted) return;
          void onReadScopesRef.current(view, scopes, reads.signal).then(resetAfterSync);
        };
        /** 结束当前观察：丢弃排队帧与临时正文，旧观察的帧回调随即失效。 */
        const endObservation = () => {
          if (reads.signal.aborted) return;
          textBatcher.clear();
          sourceRef.current = null;
          resetPreview();
          setOutputDisplay((current) => ({ ...current, liveText: "", liveActivity: "", candidates: [], unconfirmed: false }));
          readScopes(["session", "activity"]);
        };
        gapHandlerRef.current = endObservation;
        try {
          for await (const event of browserApi.events(view.goalId, controller.signal)) {
            if (!active()) return;
            if (event.goalId !== view.goalId) continue;
            if (event.type === "state_sync") awaitingSync = false;
            else if (awaitingSync) continue;
            const before = currentState();
            const matchesRun = !("runId" in event) || event.runId === before.snapshot?.session.runId;
            const changed = applyEvent(view, event);
            if (event.type === "state_sync") {
              const after = currentState();
              if (after.snapshot !== before.snapshot) onSessionConfirmed();
              if (changed && !after.connection.synced) readScopes(["session"]);
              resetAfterSync();
              continue;
            }
            if (event.type === "input_result" || event.type === "state_committed" || event.type === "stream_fault") {
              if (event.type === "stream_fault" && (event.code === "gap" || event.code === "backpressure")) {
                endObservation();
                continue;
              }
              readScopes(readScopesForEvent(event));
              continue;
            }
            if (event.type === "closed") break;
            if (!matchesRun) continue;
            if (event.type === "run_status_changed" || event.type === "run_result"
              || event.type === "interaction_opened" || event.type === "interaction_settled" || event.type === "tool_activity") {
              if (event.type === "interaction_opened"
                && before.snapshot?.goal.interaction?.interactionId === event.interactionId) {
                setOutputDisplay((current) => ({ ...current, liveActivity: "Waiting for your answer" }));
              }
              if (changed || currentState().connection.staleScopes.includes("session")) readScopes(readScopesForEvent(event));
              continue;
            }
            if (event.type === "message_committed") {
              // 提交通知只触发 Activity 读取；临时正文保留到正式消息可读为止。
              textBatcher.flush();
              if (event.message.previewId !== undefined) {
                setOutputDisplay((current) => applySessionOutputEvent(current, event) ?? current);
              }
              readScopes(readScopesForEvent(event));
              continue;
            }
            if (event.type === "activity"
              && (event.activity.kind === "candidate_preview" || event.activity.kind === "candidate_invalidated")) {
              textBatcher.flush();
              setOutputDisplay((current) => applySessionOutputEvent(current, event) ?? current);
              continue;
            }
            const order = nextLiveOrder();
            setProgressEntries((current) => recordExecutionProgress(current, event, Date.now(), order));
            const retained = retainLiveEvent(event.activity, textBoundaryPendingRef.current);
            textBoundaryPendingRef.current = retained.textBoundaryPending;
            if (retained.activity !== undefined) {
              setLiveEvents((current) => [
                ...current,
                { event: { ...event, activity: retained.activity! }, order },
              ].slice(-256));
            }
            switch (event.activity.kind) {
              case "assistant_text_delta": {
                const activity = event.activity;
                if (!sourceOrdersRef.current.has(activity.sourceKey)) {
                  sourceOrdersRef.current.set(activity.sourceKey, order);
                }
                sourceRef.current = activity.sourceKey;
                textBatcher.push({
                  sourceKey: activity.sourceKey,
                  runId: event.runId,
                  text: activity.text,
                  startOffset: activity.startOffset,
                  cursor: activity.sourceCursor,
                  truncated: activity.truncated,
                });
                setOutputDisplay((current) => ({ ...current, liveActivity: "A response is being generated" }));
                break;
              }
              case "assistant_reasoning_delta": {
                const activity = event.activity;
                if (!sourceOrdersRef.current.has(activity.sourceKey)) {
                  sourceOrdersRef.current.set(activity.sourceKey, order);
                }
                sourceRef.current = activity.sourceKey;
                textBatcher.push({
                  sourceKey: activity.sourceKey,
                  runId: event.runId,
                  channel: "reasoning",
                  ...(activity.executionUnitId === undefined ? {} : { executionUnitId: activity.executionUnitId }),
                  text: activity.text,
                  startOffset: activity.startOffset,
                  cursor: activity.sourceCursor,
                  truncated: activity.truncated,
                });
                setOutputDisplay((current) => ({ ...current, liveActivity: "Thinking" }));
                break;
              }
              case "assistant_text_invalidated": {
                // 作废只释放该来源：排队帧一并丢弃，晚到的帧不能重建它。
                const sourceKey = event.activity.sourceKey;
                textBatcher.discard((item) => item.sourceKey === sourceKey);
                const current = livePreviewRef.current;
                const sources = current.sources.filter((source) => source.sourceKey !== sourceKey);
                if (sources.length !== current.sources.length) commitPreview({ sources });
                if (sourceRef.current === sourceKey) sourceRef.current = null;
                break;
              }
              case "model_started":
                textBatcher.flush();
                closeSource();
                setOutputDisplay((current) => ({ ...current, liveActivity: "Waiting for model response" }));
                break;
              case "model_completed":
                textBatcher.flush();
                closeSource();
                setOutputDisplay((current) => ({ ...current, liveActivity: "Waiting for the saved result" }));
                break;
              case "step_started":
                textBatcher.flush();
                closeSource();
                setOutputDisplay((current) => ({ ...current, liveActivity: "A new execution step has started" }));
                break;
              case "tool_started":
                textBatcher.flush();
                closeSource();
                setOutputDisplay((current) => ({ ...current, liveActivity: "A workspace action has started" }));
                break;
              case "tool_finished":
                textBatcher.flush();
                closeSource();
                setOutputDisplay((current) => ({ ...current, liveActivity: "Workspace action finished; waiting for saved state" }));
                break;
            }
          }
        } catch (error) {
          const rejection = streamRejectionReason(error);
          if (rejection !== undefined) {
            // 明确拒绝不会再自行恢复：停止重试，保留已确认内容并标记可能过期。
            textBatcher.clear();
            sourceRef.current = null;
            liveOrderRef.current = 0;
            sourceOrdersRef.current.clear();
            resetPreview();
            setLiveEvents([]);
            setProgressEntries([]);
            setOutputDisplay((current) => ({ ...current, liveText: "", liveActivity: "", candidates: [], unconfirmed: false }));
            reject(view, rejection);
            return;
          }
          // 读取异常与正常断开都交由同一重连路径处理。
        } finally {
          reads.abort();
        }
        if (!active()) return;
        reconnected = true;
        disconnect(view);
        await delay();
      }
    };

    void listen();
    return () => {
      const release = releaseObservation();
      if (release.abortLocalReads) {
        controller.abort();
        connectionReads?.abort();
      }
      if (release.cancelPendingFrames) textBatcher.dispose();
    };
  }, [acceptDelta, applyEvent, closeSource, commitPreview, currentState, disconnect, hasSession, nextLiveOrder,
    onSessionConfirmed, ownsView, reject, resetPreview, textBatcher, view]);

  return {
    liveText,
    livePreviews,
    clearLiveText,
    liveActivity,
    candidatePresentation: outputDisplay,
    liveEvents,
    progressEntries,
    streamConnected: connection.connected,
    stateStale: connection.stale || connection.staleScopes.includes("session"),
    streamSynced: connection.synced,
    streamRejection: connection.rejection ?? null,
  };
}
