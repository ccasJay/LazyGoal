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
  type ProcessTextCheckpoint,
} from "../session-output-consumer";
import { readScopesForEvent } from "../control/event-routing";
import { releaseObservation, streamRejectionReason } from "../session-stream-recovery";
import type { GoalView } from "../control/types";
import type { ControlIntents } from "./useControlIntents";
import {
  applyTextDelta,
  MAX_LIVE_PREVIEW_LENGTH,
  MAX_LIVE_PREVIEW_SOURCES,
  canResetLivePreviewAfterSync,
  createLivePreviewState,
  latestSource,
  needsTextSourceCheckpoint,
  readSource,
  releaseSources,
  resumeTextFromCheckpoint,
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
  const pendingCheckpointDeltasRef = useRef(new Map<string, TextDeltaInput>());
  const textCheckpointsRef = useRef<ReadonlyMap<string, ProcessTextCheckpoint>>(new Map());
  const retiredTextSourcesRef = useRef(new Set<string>());
  const terminalRevealRef = useRef(new Map<string, CompletedTextReveal>());
  const revealFrameRef = useRef<(() => void) | null>(null);
  const revealFrameTimeRef = useRef(0);
  const revealCreditRef = useRef(0);
  const onReadScopesRef = useRef(onReadScopes);
  const liveText = latestSource(displayPreview, session?.currentRunId ?? "")?.content ?? "";

  /** 当前累积中的来源键；由 Runtime 的正文来源决定，换源时旧来源独立保留。 */
  const sourceRef = useRef<string | null>(null);
  const receivedTextRevisionRef = useRef(0);
  const liveOrderRef = useRef(0);
  const sourceStartsRef = useRef(new Map<string, { order: number; offset: number }>());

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

  const livePreviews: readonly LiveTextBlock[] = displayPreview.sources.map((source) => {
    const active = sourceRef.current === source.sourceKey && connection.connected;
    // Held text is not replayed one frame at a time while a reader has it expanded.
    const shown = active || source.channel === "reasoning" ? source
      : readSource(livePreviewRef.current, source.sourceKey) ?? source;
    const start = sourceStartsRef.current.get(source.sourceKey);
    return { ...shown, order: start?.order ?? 0, firstObservedOffset: start?.offset ?? 0, active };
  });

  /** 结束当前来源的流式呈现；已观察正文仍可从折叠行读取。 */
  const closeSource = useCallback((): void => {
    const sourceKey = sourceRef.current;
    if (sourceKey === null) return;
    sourceRef.current = null;
    if (revealQueueRef.current.hasPending(sourceKey)) flushRevealQueue(sourceKey);
    else if (readSource(displayPreviewRef.current, sourceKey) !== undefined) {
      commitDisplayPreview({ ...displayPreviewRef.current });
    }
  }, [commitDisplayPreview, flushRevealQueue]);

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

  /** 接纳实时增量；只有实际观察到的非零偏移才向已保存正文借用前缀。 */
  const acceptDelta = useCallback((delta: TextDeltaInput): void => {
    if (retiredTextSourcesRef.current.has(delta.sourceKey)) {
      pendingTextSourceRunsRef.current.delete(delta.sourceKey);
      return;
    }
    let incoming = delta;
    if (needsTextSourceCheckpoint(livePreviewRef.current, delta, retiredTextSourcesRef.current)) {
      if (delta.channel === "reasoning") return;
      const pending = pendingCheckpointDeltasRef.current;
      const previous = pending.get(delta.sourceKey);
      if (previous !== undefined && previous !== delta) {
        const previousEnd = previous.startOffset + previous.text.length;
        if (previous.truncated || delta.startOffset + delta.text.length <= previousEnd) return;
        if (delta.startOffset === previousEnd) {
          const text = previous.text + delta.text;
          incoming = {
            ...delta, startOffset: previous.startOffset, text: text.slice(0, MAX_LIVE_PREVIEW_LENGTH),
            truncated: delta.truncated || text.length > MAX_LIVE_PREVIEW_LENGTH,
          };
        }
      }
      const checkpoint = textCheckpointsRef.current.get(delta.sourceKey);
      const displayed = readSource(displayPreviewRef.current, delta.sourceKey);
      // A reconnect may retain a longer prefix already observed by this window.
      const prefix = checkpoint !== undefined && displayed?.content.startsWith(checkpoint.content) ? displayed : checkpoint;
      const restored = prefix === undefined ? undefined : resumeTextFromCheckpoint(prefix, incoming);
      if (restored === undefined) {
        pending.set(delta.sourceKey, incoming);
        if (pending.size > MAX_LIVE_PREVIEW_SOURCES) {
          const oldest = pending.keys().next().value!;
          pending.delete(oldest);
          pendingTextSourceRunsRef.current.delete(oldest);
        }
        if (previous === undefined || previous.startOffset !== incoming.startOffset) gapHandlerRef.current?.(delta.sourceKey);
        return;
      }
      pending.delete(delta.sourceKey);
      if (displayed?.content !== restored.prefix.text) {
        const otherSources = takeoverCommittedSources(displayPreviewRef.current, new Set([delta.sourceKey]));
        commitDisplayPreview(applyTextDelta(otherSources, restored.prefix).state);
      }
      const received = applyTextDelta(livePreviewRef.current, restored.prefix).state;
      for (const source of livePreviewRef.current.sources) {
        if (readSource(received, source.sourceKey) === undefined) markTextSourceRetired(retiredTextSourcesRef.current, source.sourceKey);
      }
      commitPreview(received);
      if (restored.suffix === undefined) {
        pendingTextSourceRunsRef.current.delete(delta.sourceKey);
        return;
      }
      incoming = restored.suffix;
    }
    pendingCheckpointDeltasRef.current.delete(incoming.sourceKey);
    const { state, outcome } = applyTextDelta(livePreviewRef.current, incoming);
    if (outcome === "gap") {
      gapHandlerRef.current?.();
      return;
    }
    if (state === livePreviewRef.current) {
      pendingTextSourceRunsRef.current.delete(incoming.sourceKey);
      return;
    }
    const previous = readSource(livePreviewRef.current, incoming.sourceKey);
    const updated = readSource(state, incoming.sourceKey);
    for (const source of livePreviewRef.current.sources) {
      if (!state.sources.some((next) => next.sourceKey === source.sourceKey)) {
        markTextSourceRetired(retiredTextSourcesRef.current, source.sourceKey);
      }
    }
    commitPreview(state);
    pendingTextSourceRunsRef.current.delete(incoming.sourceKey);
    if (updated === undefined) return;
    const visibleText = updated.content.slice(previous?.content.length ?? 0);
    if (visibleText.length === 0) return;
    revealQueueRef.current.push({
      sourceKey: incoming.sourceKey,
      runId: incoming.runId,
      ...(incoming.channel === undefined ? {} : { channel: incoming.channel }),
      ...(incoming.executionUnitId === undefined ? {} : { executionUnitId: incoming.executionUnitId }),
      text: visibleText,
      truncated: updated.truncated,
    });
    scheduleReveal();
  }, [commitDisplayPreview, commitPreview, scheduleReveal]);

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
    textBatcher.dispose();
    sourceRef.current = null;
    sourceStartsRef.current.clear();
    liveOrderRef.current = 0;
    pendingCheckpointDeltasRef.current.clear();
    retiredTextSourcesRef.current.clear();
    terminalRevealRef.current.clear();
    resetPreview();
    setOutputDisplay(EMPTY_SESSION_OUTPUT_DISPLAY);
    setLiveEvents([]);
    setProgressEntries([]);
  }, [resetPreview, textBatcher, view]);

  // 新的 Run 重置实时顺序；不同 Run 的临时节点不共享排序。
  useEffect(() => {
    sourceRef.current = null;
    pendingCheckpointDeltasRef.current.clear();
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
        scheduleReveal();
      }
    } else if (currentRunId !== undefined) {
      terminalRevealRef.current.delete(currentRunId);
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
  }, [flushRevealQueue, runIsTerminal, scheduleReveal, session?.currentRunId, session?.runStatus, textBatcher]);

  const { committedMessages } = outputDisplay;
  useLayoutEffect(() => {
    const runId = session?.currentRunId;
    const checkpoints = !runIsTerminal && runId !== undefined && activityPage?.goalId === selectedGoalId
      ? processTextCheckpoints(activityPage, { liveText: "", committedMessages }, activityPage.goalId, runId)
      : [];
    textCheckpointsRef.current = new Map(checkpoints.map((item) => [item.sourceKey, item]));
    if (runIsTerminal) return;
    for (const pending of pendingCheckpointDeltasRef.current.values()) {
      if (runId === pending.runId) acceptDelta(pending);
    }
  }, [acceptDelta, activityPage, committedMessages, runIsTerminal, selectedGoalId, session?.currentRunId]);

  useLayoutEffect(() => {
    if (activityPage === null || selectedGoalId !== activityPage.goalId) return;
    setOutputDisplay((current) => reconcileCommittedMessages(current, activityPage));
    // Activity 页和已确认的 message push 都能证明正式消息已保存；实时队列排空后才接管。
    const completedRunIds = new Set(terminalRevealRef.current.keys());
    if (runIsTerminal && session?.currentRunId !== undefined) completedRunIds.add(session.currentRunId);
    const committedSources = collectCommittedTextSourceKeys(activityPage, outputDisplay, completedRunIds, (sourceKey, content) => {
      const observed = readSource(livePreviewRef.current, sourceKey) ?? readSource(displayPreviewRef.current, sourceKey);
      return observed === undefined || content.startsWith(observed.content);
    });
    const readyToTakeOver = new Set([...committedSources].filter((sourceKey) => !revealQueueRef.current.hasPending(sourceKey)));
    for (const sourceKey of readyToTakeOver) {
      pendingTextSourceRunsRef.current.delete(sourceKey);
      pendingCheckpointDeltasRef.current.delete(sourceKey);
      markTextSourceRetired(retiredTextSourcesRef.current, sourceKey);
    }
    const receivedAfterTakeover = takeoverCommittedSources(livePreviewRef.current, readyToTakeOver);
    const displayedAfterTakeover = takeoverCommittedSources(displayPreviewRef.current, readyToTakeOver);
    for (const [runId, reveal] of terminalRevealRef.current) {
      const sourceStillVisible = [...reveal.sourceKeys].some((sourceKey) =>
        revealQueueRef.current.hasPending(sourceKey)
        || displayedAfterTakeover.sources.some((source) => source.runId === runId && source.sourceKey === sourceKey));
      if (sourceStillVisible) continue;
      terminalRevealRef.current.delete(runId);
    }
    if (receivedAfterTakeover === livePreviewRef.current && displayedAfterTakeover === displayPreviewRef.current) return;
    for (const sourceKey of readyToTakeOver) revealQueueRef.current.clear(sourceKey);
    if (sourceRef.current !== null && readyToTakeOver.has(sourceRef.current)) sourceRef.current = null;
    commitPreview(receivedAfterTakeover);
    commitDisplayPreview(displayedAfterTakeover);
  }, [activityPage, commitDisplayPreview, commitPreview, displayPreview, outputDisplay, runIsTerminal, selectedGoalId, session?.currentRunId]);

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
          pendingCheckpointDeltasRef.current.clear();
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
                if (retiredTextSourcesRef.current.has(activity.sourceKey)) break;
                const received = readSource(livePreviewRef.current, activity.sourceKey);
                if (received !== undefined && (received.truncated || activity.sourceCursor <= received.cursor
                  || activity.startOffset + activity.text.length <= received.acceptedLength)) break;
                pendingTextSourceRunsRef.current.set(activity.sourceKey, event.runId);
                receivedTextRevisionRef.current += 1;
                if (!sourceStartsRef.current.has(activity.sourceKey)) {
                  sourceStartsRef.current.set(activity.sourceKey, { order, offset: activity.startOffset });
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
                if (!sourceStartsRef.current.has(activity.sourceKey)) {
                  sourceStartsRef.current.set(activity.sourceKey, { order, offset: activity.startOffset });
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
                pendingCheckpointDeltasRef.current.delete(sourceKey);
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
        textBatcher.flush();
        closeSource();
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

  return {
    liveText,
    livePreviews,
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
