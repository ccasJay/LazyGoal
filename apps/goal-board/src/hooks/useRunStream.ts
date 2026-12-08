import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { BrowserActivityPage, BrowserControlScope, BrowserGoalActivityEvent } from "../../../../packages/web-contracts/src/index";
import { browserApi } from "../api";
import { createTextBatcher, scheduleFrameWithFallback } from "../live-text-batch";
import { commitTextRevealFrame, createTextRevealQueue, drainTextRevealQueue, terminalRevealBudget, type TextRevealChunk } from "../live-text-reveal";
import type { LiveTextBlock, OrderedGoalEvent } from "../live-timeline";
import { recordExecutionProgress, type ExecutionProgressEntry } from "../execution-progress";
import {
  EMPTY_SESSION_OUTPUT_DISPLAY,
  applySessionOutputEvent,
  collectCommittedTextSourceKeys,
  processTextCheckpoints,
  reconcileCommittedMessages,
} from "../session-output-consumer";
import { readScopesForEvent } from "../control/event-routing";
import { releaseObservation, streamRejectionReason } from "../session-stream-recovery";
import type { GoalView } from "../control/types";
import type { ControlIntents } from "./useControlIntents";
import {
  applyTextDelta,
  canResetLivePreviewAfterSync,
  createLivePreviewState,
  latestSource,
  needsTextSourceCheckpoint,
  readSource,
  releaseSources,
  shouldPreserveLivePreviewOnActivityRefresh,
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

/** 成功结算后可用于逐帧补完已接收正文的最长时长。 */
const COMPLETED_TEXT_REVEAL_MAX_MS = 450;
const MAX_RETIRED_TEXT_SOURCES = 128;

function markTextSourceRetired(sourceKeys: Set<string>, sourceKey: string): void {
  if (sourceKeys.has(sourceKey)) return;
  sourceKeys.add(sourceKey);
  while (sourceKeys.size > MAX_RETIRED_TEXT_SOURCES) {
    const oldest = sourceKeys.values().next().value as string | undefined;
    if (oldest === undefined) return;
    sourceKeys.delete(oldest);
  }
}

interface CompletedTextReveal {
  readonly deadline: number;
  lastFrameTime: number;
  readonly sourceKeys: Set<string>;
  catchingUp: boolean;
}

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
  const [restartRequest, setRestartRequest] = useState<{ readonly view: GoalView } | null>(null);
  const reconnect = useCallback(() => {
    if (view === null || !ownsView(view)) return;
    disconnect(view);
    setRestartRequest({ view });
  }, [view, ownsView, disconnect]);
  const [outputDisplay, setOutputDisplay] = useState(EMPTY_SESSION_OUTPUT_DISPLAY);
  const [liveEvents, setLiveEvents] = useState<OrderedGoalEvent[]>([]);
  const [progressEntries, setProgressEntries] = useState<readonly ExecutionProgressEntry[]>([]);
  const livePreviewRef = useRef<LivePreviewState>(createLivePreviewState());
  const [displayPreview, setDisplayPreview] = useState<LivePreviewState>(createLivePreviewState());
  const displayPreviewRef = useRef<LivePreviewState>(displayPreview);
  const revealQueueRef = useRef(createTextRevealQueue());
  const pendingTextSourceRunsRef = useRef(new Map<string, string>());
  const missingSourceOffsetsRef = useRef(new Map<string, number>());
  const retiredTextSourcesRef = useRef(new Set<string>());
  const terminalRevealRef = useRef(new Map<string, CompletedTextReveal>());
  const [terminalRevealRunIds, setTerminalRevealRunIds] = useState<ReadonlySet<string>>(() => new Set());
  const revealFrameRef = useRef<(() => void) | null>(null);
  const revealFrameTimeRef = useRef(0);
  const revealCreditRef = useRef(0);
  const onReadScopesRef = useRef(onReadScopes);
  const liveText = latestSource(displayPreview, session?.currentRunId ?? "")?.content ?? "";

  /** 当前累积中的来源键；由 Runtime 的正文来源决定，换源时旧来源独立保留。 */
  const sourceRef = useRef<string | null>(null);
  const receivedTextRevisionRef = useRef(0);
  const liveOrderRef = useRef(0);
  const sourceOrdersRef = useRef(new Map<string, number>());

  const nextLiveOrder = useCallback((): number => {
    liveOrderRef.current += 1;
    return liveOrderRef.current;
  }, []);

  /** 唯一的状态提交入口：同步 ref 与 React 状态，避免帧回调读到旧状态。 */
  const commitPreview = useCallback((next: LivePreviewState): void => {
    livePreviewRef.current = next;
  }, []);

  const commitDisplayPreview = useCallback((next: LivePreviewState): void => {
    displayPreviewRef.current = next;
    setDisplayPreview(next);
  }, []);

  const publishTerminalRevealRunIds = useCallback((): void => {
    setTerminalRevealRunIds((current) => {
      const next = new Set(terminalRevealRef.current.keys());
      if (current.size === next.size && [...current].every((runId) => next.has(runId))) return current;
      return next;
    });
  }, []);

  const applyRevealedText = useCallback((chunks: readonly TextRevealChunk[]): void => {
    let next = displayPreviewRef.current;
    for (const chunk of chunks) {
      const current = readSource(next, chunk.sourceKey);
      const appended = applyTextDelta(next, {
        ...chunk,
        startOffset: current?.acceptedLength ?? 0,
        cursor: 0,
      });
      if (appended.outcome === "applied") next = appended.state;
    }
    if (next !== displayPreviewRef.current) commitDisplayPreview(next);
  }, [commitDisplayPreview]);

  const revealFrame = useCallback((time: number, fallback: boolean): void => {
    revealFrameRef.current = null;
    const queue = revealQueueRef.current;
    if (fallback && document.visibilityState === "hidden") {
      commitTextRevealFrame(queue, drainTextRevealQueue(queue), applyRevealedText);
      for (const reveal of terminalRevealRef.current.values()) reveal.catchingUp = false;
      revealFrameTimeRef.current = 0;
      revealCreditRef.current = 0;
      return;
    }
    const terminalChunks: TextRevealChunk[] = [];
    for (const [runId, reveal] of terminalRevealRef.current) {
      if (!reveal.catchingUp) continue;
      for (const source of livePreviewRef.current.sources) {
        if (source.runId === runId && queue.hasPending(source.sourceKey)) reveal.sourceKeys.add(source.sourceKey);
      }
      const pendingLength = [...reveal.sourceKeys].reduce((length, sourceKey) => length + queue.pendingLength(sourceKey), 0);
      if (pendingLength === 0) {
        reveal.catchingUp = false;
        continue;
      }
      const elapsed = fallback
        ? Math.max(1, time - reveal.lastFrameTime)
        : Math.min(50, Math.max(1, time - reveal.lastFrameTime));
      const budget = terminalRevealBudget(pendingLength, elapsed, reveal.deadline - time);
      terminalChunks.push(...queue.take(budget, reveal.sourceKeys));
      reveal.lastFrameTime = time;
      if (![...reveal.sourceKeys].some((sourceKey) => queue.hasPending(sourceKey))) reveal.catchingUp = false;
    }
    const hasPendingAfterTerminalFrame = commitTextRevealFrame(queue, terminalChunks, applyRevealedText);
    if (!hasPendingAfterTerminalFrame) {
      revealFrameTimeRef.current = 0;
      revealCreditRef.current = 0;
      return;
    }

    const pendingLength = queue.pendingLength();
    if (terminalChunks.length > 0) {
      revealFrameTimeRef.current = time;
      revealCreditRef.current = 0;
    } else {
      const elapsed = revealFrameTimeRef.current === 0
        ? 16
        : fallback
          ? Math.max(1, time - revealFrameTimeRef.current)
          : Math.min(50, Math.max(1, time - revealFrameTimeRef.current));
      revealFrameTimeRef.current = time;
      const charactersPerSecond = Math.min(6_000, Math.max(240, pendingLength / 1.5));
      revealCreditRef.current += elapsed * charactersPerSecond / 1_000;
      const budget = Math.max(1, Math.floor(revealCreditRef.current));
      revealCreditRef.current = Math.max(0, revealCreditRef.current - budget);
      applyRevealedText(queue.take(budget));
    }
    if (queue.hasPending()) {
      revealFrameRef.current = scheduleFrameWithFallback(revealFrame);
    } else {
      revealFrameTimeRef.current = 0;
      revealCreditRef.current = 0;
    }
  }, [applyRevealedText]);

  const scheduleReveal = useCallback((): void => {
    if (revealFrameRef.current !== null || !revealQueueRef.current.hasPending()) return;
    revealFrameRef.current = scheduleFrameWithFallback(revealFrame);
  }, [revealFrame]);

  const flushRevealQueue = useCallback((sourceKey?: string): void => {
    revealFrameRef.current?.();
    revealFrameRef.current = null;
    const queue = revealQueueRef.current;
    const chunks = sourceKey === undefined
      ? drainTextRevealQueue(queue)
      : (() => {
        const selected: TextRevealChunk[] = [];
        while (queue.hasPending(sourceKey)) selected.push(...queue.take(Number.MAX_SAFE_INTEGER, new Set([sourceKey])));
        return selected;
      })();
    applyRevealedText(chunks);
    if (queue.hasPending()) scheduleReveal();
    else {
      revealFrameTimeRef.current = 0;
      revealCreditRef.current = 0;
    }
  }, [applyRevealedText, scheduleReveal]);

  const resetPreview = useCallback((runId?: string): void => {
    textBoundaryPendingRef.current = false;
    if (runId === undefined) {
      pendingTextSourceRunsRef.current.clear();
      revealQueueRef.current.clear();
      commitPreview(createLivePreviewState());
      commitDisplayPreview(createLivePreviewState());
    } else {
      for (const [sourceKey, sourceRunId] of pendingTextSourceRunsRef.current) {
        if (sourceRunId === runId) pendingTextSourceRunsRef.current.delete(sourceKey);
      }
      const sourceKeys = new Set([
        ...livePreviewRef.current.sources.filter((source) => source.runId === runId).map((source) => source.sourceKey),
        ...displayPreviewRef.current.sources.filter((source) => source.runId === runId).map((source) => source.sourceKey),
      ]);
      for (const sourceKey of sourceKeys) revealQueueRef.current.clear(sourceKey);
      commitPreview(releaseSources(livePreviewRef.current, runId));
      commitDisplayPreview(releaseSources(displayPreviewRef.current, runId));
    }
    if (revealQueueRef.current.hasPending()) {
      scheduleReveal();
    } else {
      revealFrameRef.current?.();
      revealFrameRef.current = null;
      revealFrameTimeRef.current = 0;
      revealCreditRef.current = 0;
    }
  }, [commitDisplayPreview, commitPreview, scheduleReveal]);

  /**
   * 工具活动之后是否还需要一条正文边界。
   *
   * @remarks
   * 纯正文分片只在工具活动之后保留一条边界事实；逐帧重复边界会让活动分组随每次增量重算。
   */
  const textBoundaryPendingRef = useRef(false);

  const livePreviews: readonly LiveTextBlock[] = displayPreview.sources.map((source) => ({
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
    // Activity refresh can resolve before passive ref synchronization. Read the latest control
    // snapshot here so a stale render cannot clear the active Run's same-source stream.
    const currentSession = currentState().snapshot?.goal ?? null;
    const currentRunId = currentSession?.currentRunId;
    if (currentSession === null || currentRunId === undefined) return;
    const currentRunSources = livePreviewRef.current.sources.filter((source) => source.runId === currentRunId);
    const currentRun = { runId: currentRunId, status: currentSession.runStatus };
    const currentSources = [...livePreviewRef.current.sources, ...displayPreviewRef.current.sources];
    if (shouldPreserveLivePreviewOnActivityRefresh({
      currentRun,
      sources: currentSources,
      pendingSources: [...pendingTextSourceRunsRef.current].map(([sourceKey, runId]) => ({ sourceKey, runId })),
      terminalRevealActive: terminalRevealRef.current.has(currentRunId),
    })) return;
    for (const [sourceKey, runId] of pendingTextSourceRunsRef.current) {
      if (runId === currentRunId) pendingTextSourceRunsRef.current.delete(sourceKey);
    }
    for (const source of currentRunSources) {
      revealQueueRef.current.clear(source.sourceKey);
      markTextSourceRetired(retiredTextSourcesRef.current, source.sourceKey);
    }
    const received = releaseSources(livePreviewRef.current, currentRunId);
    const displayed = releaseSources(displayPreviewRef.current, currentRunId);
    if (sourceRef.current !== null && currentRunSources.some((source) => source.sourceKey === sourceRef.current)) sourceRef.current = null;
    commitPreview(received);
    commitDisplayPreview(displayed);
    if (!revealQueueRef.current.hasPending() && revealFrameRef.current !== null) {
      revealFrameRef.current();
      revealFrameRef.current = null;
    }
  }, [commitDisplayPreview, commitPreview, currentState]);

  /**
   * 按 Runtime 来源键接纳一段增量。
   *
   * @remarks
   * 接纳规则集中在 {@link applyTextDelta}；本回调只把已接纳的状态推向渲染，
   * 未接纳的重复不会改变页面。已接纳来源出现位置跳跃或部分重叠时结束当前观察：
   * 清除临时正文与排队帧，再从已提交状态重新同步。
   */
  const acceptDelta = useCallback((delta: TextDeltaInput): void => {
    if (retiredTextSourcesRef.current.has(delta.sourceKey)) {
      pendingTextSourceRunsRef.current.delete(delta.sourceKey);
      return;
    }
    if (needsTextSourceCheckpoint(livePreviewRef.current, delta, retiredTextSourcesRef.current)) {
      if (!missingSourceOffsetsRef.current.has(delta.sourceKey)) {
        missingSourceOffsetsRef.current.set(delta.sourceKey, delta.startOffset);
        gapHandlerRef.current?.(delta.sourceKey);
      }
      return;
    }
    const { state, outcome } = applyTextDelta(livePreviewRef.current, delta);
    if (outcome === "gap") {
      gapHandlerRef.current?.();
      return;
    }
    if (state === livePreviewRef.current) {
      pendingTextSourceRunsRef.current.delete(delta.sourceKey);
      return;
    }
    const previous = readSource(livePreviewRef.current, delta.sourceKey);
    const updated = readSource(state, delta.sourceKey);
    for (const source of livePreviewRef.current.sources) {
      if (!state.sources.some((next) => next.sourceKey === source.sourceKey)) {
        markTextSourceRetired(retiredTextSourcesRef.current, source.sourceKey);
      }
    }
    commitPreview(state);
    pendingTextSourceRunsRef.current.delete(delta.sourceKey);
    if (updated === undefined) return;
    const visibleText = updated.content.slice(previous?.content.length ?? 0);
    if (visibleText.length === 0) return;
    revealQueueRef.current.push({
      sourceKey: delta.sourceKey,
      runId: delta.runId,
      ...(delta.channel === undefined ? {} : { channel: delta.channel }),
      ...(delta.executionUnitId === undefined ? {} : { executionUnitId: delta.executionUnitId }),
      text: visibleText,
      truncated: updated.truncated,
    });
    scheduleReveal();
  }, [commitPreview, scheduleReveal]);

  /** 观察故障时的收敛入口；由当前连接的读取循环注册。 */
  const gapHandlerRef = useRef<((sourceKey?: string) => void) | null>(null);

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
    textBatcher.flush();
    sourceRef.current = null;
    pendingTextSourceRunsRef.current.clear();
    textBoundaryPendingRef.current = false;
    setOutputDisplay(EMPTY_SESSION_OUTPUT_DISPLAY);
    setLiveEvents([]);
    setProgressEntries([]);
  }, [textBatcher, view]);

  // 新的 Run 重置实时顺序；不同 Run 的临时节点不共享排序。
  useEffect(() => {
    sourceRef.current = null;
    textBoundaryPendingRef.current = false;
  }, [view, session?.currentRunId]);

  // 正常完成时短时加速显示已接收尾部；停止与失败立即 flush，正式历史随后接管同源正文。
  const runIsTerminal = session !== null
    && (session.runStatus === "completed" || session.runStatus === "failed" || session.runStatus === "cancelled");
  useLayoutEffect(() => {
    if (!runIsTerminal) return;
    textBatcher.flush();
    sourceRef.current = null;
    const currentRunId = session?.currentRunId;
    if (session?.runStatus === "completed" && currentRunId !== undefined) {
      const sourceKeys = new Set(livePreviewRef.current.sources
        .filter((source) => source.runId === currentRunId && revealQueueRef.current.hasPending(source.sourceKey))
        .map((source) => source.sourceKey));
      if (sourceKeys.size > 0) {
        const startedAt = performance.now();
        terminalRevealRef.current.set(currentRunId, {
          deadline: startedAt + COMPLETED_TEXT_REVEAL_MAX_MS,
          lastFrameTime: startedAt,
          sourceKeys,
          catchingUp: true,
        });
        publishTerminalRevealRunIds();
        scheduleReveal();
      }
    } else if (currentRunId !== undefined) {
      terminalRevealRef.current.delete(currentRunId);
      publishTerminalRevealRunIds();
      for (const [sourceKey, runId] of pendingTextSourceRunsRef.current) {
        if (runId === currentRunId) pendingTextSourceRunsRef.current.delete(sourceKey);
      }
      for (const source of livePreviewRef.current.sources) {
        if (source.runId === currentRunId) markTextSourceRetired(retiredTextSourcesRef.current, source.sourceKey);
      }
      flushRevealQueue();
    }
    setLiveEvents([]);
    setProgressEntries([]);
  }, [flushRevealQueue, publishTerminalRevealRunIds, runIsTerminal, scheduleReveal, session?.currentRunId, session?.runStatus, textBatcher]);

  useLayoutEffect(() => {
    if (activityPage === null || selectedGoalId !== activityPage.goalId) return;
    setOutputDisplay((current) => reconcileCommittedMessages(current, activityPage));
    let received = livePreviewRef.current;
    let receivedChanged = false;
    let displayed = displayPreviewRef.current;
    let displayedChanged = false;
    if (!runIsTerminal && session?.currentRunId !== undefined) {
      const processCheckpoints = processTextCheckpoints(activityPage, outputDisplay, activityPage.goalId, session.currentRunId);
      for (const item of processCheckpoints) {
        const requiredOffset = missingSourceOffsetsRef.current.get(item.sourceKey);
        if (requiredOffset !== undefined && item.content.length < requiredOffset) continue;
        const current = readSource(received, item.sourceKey);
        if (current?.truncated === true) continue;
        if (current !== undefined && !item.content.startsWith(current.content)) continue;
        const displayedSource = readSource(displayed, item.sourceKey);
        let checkpointText = item.content;
        let checkpointTruncated = item.truncated;
        if (displayedSource !== undefined && displayedSource.content.startsWith(item.content)) {
          checkpointText = displayedSource.content;
          checkpointTruncated = displayedSource.truncated;
        } else if (displayedSource !== undefined && !item.content.startsWith(displayedSource.content)) {
          displayed = takeoverCommittedSources(displayed, new Set([item.sourceKey]));
          displayedChanged = true;
        }
        const receivedLength = current?.acceptedLength ?? 0;
        if (current === undefined || checkpointText.length > receivedLength) {
          const sourceText = current === undefined ? checkpointText : item.content;
          const suffix = sourceText.slice(receivedLength);
          const updated = applyTextDelta(received, {
            sourceKey: item.sourceKey,
            runId: item.runId,
            text: suffix,
            startOffset: receivedLength,
            cursor: 0,
            truncated: checkpointTruncated,
          });
          if (updated.outcome === "applied") {
            received = updated.state;
            receivedChanged = true;
            receivedTextRevisionRef.current += 1;
          }
        }
        const seeded = readSource(received, item.sourceKey);
        if (requiredOffset !== undefined && seeded !== undefined && seeded.acceptedLength >= requiredOffset) {
          missingSourceOffsetsRef.current.delete(item.sourceKey);
        }

        const displayedNow = readSource(displayed, item.sourceKey);
        const representedLength = (displayedNow?.acceptedLength ?? 0) + revealQueueRef.current.pendingLength(item.sourceKey);
        if (checkpointText.length > representedLength
          && (displayedNow === undefined || checkpointText.startsWith(displayedNow.content))) {
          revealQueueRef.current.push({
            sourceKey: item.sourceKey,
            runId: item.runId,
            text: checkpointText.slice(representedLength),
            truncated: checkpointTruncated,
          });
          scheduleReveal();
        }
      }
    }
    if (receivedChanged) commitPreview(received);
    if (displayedChanged) commitDisplayPreview(displayed);
    // Activity 页和已确认的 message push 都能证明正式消息已保存；实时队列排空后才接管。
    const completedRunIds = new Set(terminalRevealRef.current.keys());
    if (runIsTerminal && session?.currentRunId !== undefined) completedRunIds.add(session.currentRunId);
    const committedSources = collectCommittedTextSourceKeys(activityPage, outputDisplay, completedRunIds);
    const readyToTakeOver = new Set([...committedSources].filter((sourceKey) => !revealQueueRef.current.hasPending(sourceKey)));
    for (const sourceKey of readyToTakeOver) {
      pendingTextSourceRunsRef.current.delete(sourceKey);
      missingSourceOffsetsRef.current.delete(sourceKey);
      markTextSourceRetired(retiredTextSourcesRef.current, sourceKey);
    }
    const receivedAfterTakeover = takeoverCommittedSources(livePreviewRef.current, readyToTakeOver);
    const displayedAfterTakeover = takeoverCommittedSources(displayPreviewRef.current, readyToTakeOver);
    let terminalRunsChanged = false;
    for (const [runId, reveal] of terminalRevealRef.current) {
      const sourceStillVisible = [...reveal.sourceKeys].some((sourceKey) =>
        revealQueueRef.current.hasPending(sourceKey)
        || displayedAfterTakeover.sources.some((source) => source.runId === runId && source.sourceKey === sourceKey));
      if (sourceStillVisible) continue;
      terminalRevealRef.current.delete(runId);
      terminalRunsChanged = true;
    }
    if (terminalRunsChanged) publishTerminalRevealRunIds();
    if (receivedAfterTakeover === livePreviewRef.current && displayedAfterTakeover === displayPreviewRef.current) return;
    for (const sourceKey of readyToTakeOver) revealQueueRef.current.clear(sourceKey);
    if (sourceRef.current !== null && readyToTakeOver.has(sourceRef.current)) sourceRef.current = null;
    commitPreview(receivedAfterTakeover);
    commitDisplayPreview(displayedAfterTakeover);
  }, [activityPage, commitDisplayPreview, commitPreview, displayPreview, outputDisplay, publishTerminalRevealRunIds, runIsTerminal, scheduleReveal, selectedGoalId, session?.currentRunId]);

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
      let reconnected = restartRequest?.view === view;
      while (active()) {
        const reads = new AbortController();
        connectionReads = reads;
        let awaitingSync = reconnected;
        let resetLiveContent = false;
        const resetAfterSync = (textRevisionAtReadStart: number) => {
          if (!active() || reads.signal.aborted || resetLiveContent || !currentState().connection.synced) return;
          const currentRunId = currentState().snapshot?.session.runId;
          const hasLiveSource = currentRunId !== undefined
            && (livePreviewRef.current.sources.some((source) => source.runId === currentRunId)
              || displayPreviewRef.current.sources.some((source) => source.runId === currentRunId));
          if (!canResetLivePreviewAfterSync({
            textRevisionAtReadStart,
            currentTextRevision: receivedTextRevisionRef.current,
            hasPendingText: revealQueueRef.current.hasPending(),
            hasLiveSource,
          })) return;
          resetLiveContent = true;
          setProgressEntries([]);
          sourceRef.current = null;
          resetPreview(currentRunId);
          setOutputDisplay((current) => ({ ...current, liveText: "" }));
        };
        const readScopes = (scopes: readonly BrowserControlScope[]) => {
          if (scopes.length === 0 || reads.signal.aborted) return;
          textBatcher.flush();
          const textRevisionAtReadStart = receivedTextRevisionRef.current;
          void onReadScopesRef.current(view, scopes, reads.signal).then(() => resetAfterSync(textRevisionAtReadStart));
        };
        /** 结束当前观察：丢弃排队帧与临时正文，旧观察的帧回调随即失效。 */
        const endObservation = () => {
          if (reads.signal.aborted) return;
          textBatcher.flush();
          flushRevealQueue();
          sourceRef.current = null;
          const currentRunId = currentState().snapshot?.session.runId;
          if (currentRunId !== undefined) {
            for (const [sourceKey, runId] of pendingTextSourceRunsRef.current) {
              if (runId === currentRunId) pendingTextSourceRunsRef.current.delete(sourceKey);
            }
            commitPreview(releaseSources(livePreviewRef.current, currentRunId));
            receivedTextRevisionRef.current += 1;
          }
          setLiveEvents([]);
          setProgressEntries([]);
          readScopes(["session", "activity"]);
        };
        gapHandlerRef.current = (sourceKey) => {
          if (sourceKey === undefined) {
            endObservation();
            return;
          }
          readScopes(["activity"]);
        };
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
              textBatcher.flush();
              resetAfterSync(receivedTextRevisionRef.current);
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
              if (changed || currentState().connection.staleScopes.includes("session")) readScopes(readScopesForEvent(event));
              continue;
            }
            if (event.type === "message_committed") {
              // 提交通知只触发 Activity 读取；临时正文保留到正式消息可读为止。
              textBatcher.flush();
              setOutputDisplay((current) => applySessionOutputEvent(current, event) ?? current);
              readScopes(readScopesForEvent(event));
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
                if (!retiredTextSourcesRef.current.has(activity.sourceKey)) {
                  pendingTextSourceRunsRef.current.set(activity.sourceKey, event.runId);
                }
                receivedTextRevisionRef.current += 1;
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
                break;
              }
              case "assistant_reasoning_delta": {
                const activity = event.activity;
                receivedTextRevisionRef.current += 1;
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
                break;
              }
              case "assistant_text_invalidated": {
                // 作废只释放该来源：排队帧一并丢弃，晚到的帧不能重建它。
                const sourceKey = event.activity.sourceKey;
                pendingTextSourceRunsRef.current.delete(sourceKey);
                missingSourceOffsetsRef.current.delete(sourceKey);
                markTextSourceRetired(retiredTextSourcesRef.current, sourceKey);
                textBatcher.discard((item) => item.sourceKey === sourceKey);
                const current = livePreviewRef.current;
                const sources = current.sources.filter((source) => source.sourceKey !== sourceKey);
                if (sources.length !== current.sources.length) commitPreview({ sources });
                revealQueueRef.current.clear(sourceKey);
                const displayed = displayPreviewRef.current;
                const displayedSources = displayed.sources.filter((source) => source.sourceKey !== sourceKey);
                if (displayedSources.length !== displayed.sources.length) commitDisplayPreview({ sources: displayedSources });
                if (sourceRef.current === sourceKey) sourceRef.current = null;
                break;
              }
              case "model_started":
                textBatcher.flush();
                closeSource();
                break;
              case "model_completed":
                textBatcher.flush();
                closeSource();
                break;
              case "step_started":
                textBatcher.flush();
                closeSource();
                break;
              case "tool_started":
                textBatcher.flush();
                closeSource();
                break;
              case "tool_finished":
                textBatcher.flush();
                closeSource();
                break;
            }
          }
        } catch (error) {
          if (!active()) return;
          const rejection = streamRejectionReason(error);
          if (rejection !== undefined) {
            // 明确拒绝不会再自行恢复：停止重试，保留已确认内容并标记可能过期。
            textBatcher.flush();
            flushRevealQueue();
            sourceRef.current = null;
            const currentRunId = currentState().snapshot?.session.runId;
            if (currentRunId !== undefined) {
              commitPreview(releaseSources(livePreviewRef.current, currentRunId));
              receivedTextRevisionRef.current += 1;
            }
            setLiveEvents([]);
            setProgressEntries([]);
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
    onSessionConfirmed, ownsView, reject, resetPreview, restartRequest, textBatcher, view]);

  const liveTextSourceKeys = new Set<string>();
  const currentRunId = session?.currentRunId;
  const displayCurrentRunText = session !== null
    && (session.runStatus === "running" || session.runStatus === "waiting"
      || terminalRevealRunIds.has(session.currentRunId));
  if (displayCurrentRunText && currentRunId !== undefined) {
    for (const source of livePreviewRef.current.sources) {
      if (source.runId === currentRunId && (source.channel ?? "text") === "text" && source.content.length > 0) {
        liveTextSourceKeys.add(source.sourceKey);
      }
    }
    for (const [sourceKey, runId] of pendingTextSourceRunsRef.current) {
      if (runId === currentRunId) liveTextSourceKeys.add(sourceKey);
    }
  }

  return {
    liveText,
    livePreviews,
    liveTextSourceKeys,
    terminalRevealRunIds,
    clearLiveText,
    sessionOutput: outputDisplay,
    liveEvents,
    progressEntries,
    streamConnected: connection.connected,
    stateStale: connection.stale || connection.staleScopes.includes("session"),
    streamSynced: connection.synced,
    streamRejection: connection.rejection ?? null,
    reconnect,
  };
}
