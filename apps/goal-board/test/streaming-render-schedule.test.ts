import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_LIVE_PREVIEW_LENGTH,
  MAX_LIVE_PREVIEW_SOURCES,
  applyTextDelta,
  canResetLivePreviewAfterSync,
  createLivePreviewState,
  latestSource,
  needsTextSourceCheckpoint,
  openSource,
  readSource,
  releaseSources,
  settleSource,
  shouldPreserveLivePreviewOnActivityRefresh,
  takeoverCommittedSources,
  type LivePreviewState,
  type TextDeltaInput,
} from "../src/streaming-render";
import { createTextBatcher, scheduleFrameWithFallback, type FrameSchedulerHost } from "../src/live-text-batch";

test("a scope read cannot clear text that arrives before it resolves or still has a live source", async () => {
  let resolveRead!: () => void;
  const pendingRead = new Promise<void>((resolve) => { resolveRead = resolve; });
  let currentTextRevision = 2;
  const textRevisionAtReadStart = currentTextRevision;
  const resetDecision = pendingRead.then(() => canResetLivePreviewAfterSync({
    textRevisionAtReadStart,
    currentTextRevision,
    hasPendingText: false,
    hasLiveSource: false,
  }));

  currentTextRevision += 1;
  resolveRead();
  assert.equal(await resetDecision, false, "new text arrived before the asynchronous read resolved");
  assert.equal(canResetLivePreviewAfterSync({
    textRevisionAtReadStart: 3,
    currentTextRevision: 3,
    hasPendingText: true,
    hasLiveSource: false,
  }), false, "unrendered text is still queued");
  assert.equal(canResetLivePreviewAfterSync({
    textRevisionAtReadStart: 3,
    currentTextRevision: 3,
    hasPendingText: false,
    hasLiveSource: true,
  }), false, "same-Run live text still owns the display");
  assert.equal(canResetLivePreviewAfterSync({
    textRevisionAtReadStart: 3,
    currentTextRevision: 3,
    hasPendingText: false,
    hasLiveSource: false,
  }), true, "a stable empty preview can be reset after synchronization");
});

test("an Activity checkpoint preserves the same-source preview using the current Run state", () => {
  const sources = [{
    sourceKey: "model_text:call-1:0",
    runId: "run-1",
    content: "Draft",
    acceptedLength: 5,
    cursor: 2,
    truncated: false,
  }];
  const renderSnapshot = { runId: "run-1", status: "created" as const };
  const currentSnapshot = { runId: "run-1", status: "running" as const };

  assert.equal(shouldPreserveLivePreviewOnActivityRefresh({
    currentRun: renderSnapshot,
    sources,
    pendingSources: [],
    terminalRevealActive: false,
  }), false, "a stale render snapshot would incorrectly clear the active preview");
  assert.equal(shouldPreserveLivePreviewOnActivityRefresh({
    currentRun: currentSnapshot,
    sources,
    pendingSources: [],
    terminalRevealActive: false,
  }), true, "the current Run still owns its same-source streamed text");
  assert.equal(shouldPreserveLivePreviewOnActivityRefresh({
    currentRun: { runId: "run-2", status: "running" },
    sources,
    pendingSources: [],
    terminalRevealActive: false,
  }), false, "a different Run cannot keep the selected preview alive");
  assert.equal(shouldPreserveLivePreviewOnActivityRefresh({
    currentRun: currentSnapshot,
    sources: [],
    pendingSources: [{ sourceKey: "model_text:call-1:0", runId: "run-1" }],
    terminalRevealActive: false,
  }), true, "a received delta stays known while it awaits the batcher frame");
  assert.equal(shouldPreserveLivePreviewOnActivityRefresh({
    currentRun: { runId: "run-1", status: "completed" },
    sources,
    pendingSources: [],
    terminalRevealActive: true,
  }), true, "successful terminal catch-up retains its preview until handoff");
});

type ScheduledCallback = () => void;

function fakeScheduler() {
  const queue: ScheduledCallback[] = [];
  return {
    queue,
    schedule(callback: ScheduledCallback): () => void {
      queue.push(callback);
      return () => {
        const index = queue.indexOf(callback);
        if (index >= 0) queue.splice(index, 1);
      };
    },
    flushOnce() {
      const callback = queue.shift();
      callback?.();
    },
  };
}

function fakeFrameSchedulerHost() {
  let now = 0;
  let nextFrameId = 0;
  let nextTimerId = 0;
  const animationCallbacks = new Map<number, (timestamp: number) => void>();
  const timerCallbacks = new Map<number, () => void>();
  const cancelledFrames = new Set<number>();
  const cancelledTimers = new Set<number>();
  const host: FrameSchedulerHost = {
    requestAnimationFrame(callback) {
      const id = ++nextFrameId;
      animationCallbacks.set(id, callback);
      return id;
    },
    cancelAnimationFrame(id) { cancelledFrames.add(id); },
    setTimeout(callback) {
      const id = ++nextTimerId;
      timerCallbacks.set(id, callback);
      return id as ReturnType<typeof setTimeout>;
    },
    clearTimeout(id) { cancelledTimers.add(id as number); },
    now: () => now,
  };
  return {
    host,
    animationCallbacks,
    timerCallbacks,
    cancelledFrames,
    cancelledTimers,
    setNow(value: number) { now = value; },
  };
}

test("visible frame wins the hidden-page watchdog exactly once", () => {
  const fake = fakeFrameSchedulerHost();
  const calls: Array<{ readonly timestamp: number; readonly fallback: boolean }> = [];
  scheduleFrameWithFallback((timestamp, fallback) => calls.push({ timestamp, fallback }), fake.host);

  fake.animationCallbacks.get(1)?.(16);
  fake.timerCallbacks.get(1)?.();

  assert.deepEqual(calls, [{ timestamp: 16, fallback: false }]);
  assert.equal(fake.cancelledTimers.has(1), true, "the timer is cancelled when the visible RAF fires");
});

test("a suspended frame falls back to a timer and cancels its stale callback", () => {
  const fake = fakeFrameSchedulerHost();
  const calls: Array<{ readonly timestamp: number; readonly fallback: boolean }> = [];
  scheduleFrameWithFallback((timestamp, fallback) => calls.push({ timestamp, fallback }), fake.host);
  fake.setNow(50);

  fake.timerCallbacks.get(1)?.();
  fake.animationCallbacks.get(1)?.(64);

  assert.deepEqual(calls, [{ timestamp: 50, fallback: true }]);
  assert.equal(fake.cancelledFrames.has(1), true, "the suspended RAF is cancelled after timer takeover");
});

test("cancelling a scheduled frame suppresses both visible and fallback callbacks", () => {
  const fake = fakeFrameSchedulerHost();
  const calls: Array<{ readonly timestamp: number; readonly fallback: boolean }> = [];
  const cancel = scheduleFrameWithFallback((timestamp, fallback) => calls.push({ timestamp, fallback }), fake.host);
  cancel();
  fake.animationCallbacks.get(1)?.(16);
  fake.timerCallbacks.get(1)?.();

  assert.deepEqual(calls, []);
  assert.equal(fake.cancelledFrames.has(1), true);
  assert.equal(fake.cancelledTimers.has(1), true);
});

function delta(
  sourceKey: string,
  text: string,
  startOffset: number,
  extra: Partial<TextDeltaInput> = {},
): TextDeltaInput {
  return {
    sourceKey,
    runId: "run-1",
    text,
    startOffset,
    cursor: 0,
    truncated: false,
    ...extra,
  };
}

function accept(state: LivePreviewState, input: TextDeltaInput): LivePreviewState {
  return applyTextDelta(state, input).state;
}

test("大量增量只更新当前来源，帧内合并为一次提交", () => {
  const scheduler = fakeScheduler();
  let state = createLivePreviewState();
  state = openSource(state, { sourceKey: "model_text:call-1:0", runId: "run-1" });
  let offset = 0;
  const batcher = createTextBatcher((item: TextDeltaInput) => {
    state = accept(state, item);
  }, scheduler.schedule);

  for (let index = 0; index < 500; index += 1) {
    batcher.push(delta("model_text:call-1:0", "x", offset));
    offset += 1;
  }
  assert.equal(readSource(state, "model_text:call-1:0")?.content, "", "帧内不提交，正文等待合并帧");

  scheduler.flushOnce();
  assert.equal(readSource(state, "model_text:call-1:0")?.content.length, 500);
  assert.equal(state.sources.length, 1, "只更新当前来源");
  assert.equal(scheduler.queue.length, 0, "一帧只提交一次");
});

test("同文异源独立累积，不按正文内容合并", () => {
  let state = createLivePreviewState();
  state = accept(state, delta("model_text:call-1:0", "相同正文", 0, { cursor: 1 }));
  state = accept(state, delta("model_text:call-1:1", "相同正文", 0, { cursor: 2 }));

  assert.equal(readSource(state, "model_text:call-1:0")?.content, "相同正文");
  assert.equal(readSource(state, "model_text:call-1:1")?.content, "相同正文");
  assert.equal(state.sources.length, 2);
});

test("同一来源按块内下一位置追加，跨帧与跨调用保持连续", () => {
  let state = createLivePreviewState();
  const first = applyTextDelta(state, delta("model_text:call-1:0", "第一", 0, { cursor: 1 }));
  assert.equal(first.outcome, "applied");
  state = first.state;
  const second = applyTextDelta(state, delta("model_text:call-1:0", "第二", 2, { cursor: 2 }));
  assert.equal(second.outcome, "applied");
  state = second.state;

  assert.equal(readSource(state, "model_text:call-1:0")?.content, "第一第二");
  assert.equal(readSource(state, "model_text:call-1:0")?.acceptedLength, 4);
  assert.equal(readSource(state, "model_text:call-1:0")?.cursor, 2);
});

test("未见来源只由位置 0 开启；丢失前缀的活跃来源应读取提交检查点", () => {
  const state = createLivePreviewState();
  const result = applyTextDelta(state, delta("model_text:call-9:0", "尾部", 3));

  assert.equal(result.outcome, "ignored", "底层不伪造未知前缀");
  assert.equal(result.state, state, "未接纳时不改变状态");
  assert.equal(readSource(state, "model_text:call-9:0"), undefined);
  assert.equal(needsTextSourceCheckpoint(state, delta("model_text:call-9:0", "尾部", 3), new Set()), true);
  assert.equal(needsTextSourceCheckpoint(state, delta("model_text:call-9:0", "起始", 0), new Set()), false);
  assert.equal(needsTextSourceCheckpoint(state, delta("model_text:call-9:0", "尾部", 3), new Set(["model_text:call-9:0"])), false);
});

test("已处理游标与完整重复区间被忽略，部分重叠与跳跃报告缺口", () => {
  let state = createLivePreviewState();
  state = accept(state, delta("model_text:call-1:0", "abcdef", 0, { cursor: 4 }));

  const staleCursor = applyTextDelta(state, delta("model_text:call-1:0", "abcdef", 0, { cursor: 4 }));
  assert.equal(staleCursor.outcome, "duplicate");
  assert.equal(staleCursor.state, state);

  const duplicateRange = applyTextDelta(state, delta("model_text:call-1:0", "cde", 2, { cursor: 9 }));
  assert.equal(duplicateRange.outcome, "duplicate");
  assert.equal(duplicateRange.state, state);

  const partialOverlap = applyTextDelta(state, delta("model_text:call-1:0", "efgh", 4, { cursor: 10 }));
  assert.equal(partialOverlap.outcome, "gap", "与已接纳区间部分重叠时报告缺口");
  assert.equal(partialOverlap.state, state, "缺口不改变已接纳正文");

  const jump = applyTextDelta(state, delta("model_text:call-1:0", "z", 12, { cursor: 11 }));
  assert.equal(jump.outcome, "gap");
  assert.equal(jump.state, state, "跳跃不改变已接纳正文");

  const next = applyTextDelta(state, delta("model_text:call-1:0", "gh", 6, { cursor: 12 }));
  assert.equal(next.outcome, "applied", "起点等于已接纳长度时正常追加");
  assert.equal(readSource(next.state, "model_text:call-1:0")?.content, "abcdefgh");
});

test("可见正文截断后停止追加，后续分片不扩展正文", () => {
  let state = createLivePreviewState();
  state = accept(state, delta("model_text:call-1:0", "a".repeat(MAX_LIVE_PREVIEW_LENGTH + 10), 0, { cursor: 1 }));

  const source = readSource(state, "model_text:call-1:0");
  assert.equal(source?.content.length, MAX_LIVE_PREVIEW_LENGTH);
  assert.equal(source?.truncated, true);
  assert.equal(source?.content.startsWith("aaa"), true);

  const after = applyTextDelta(state, delta(
    "model_text:call-1:0",
    "tail",
    MAX_LIVE_PREVIEW_LENGTH + 10,
    { cursor: 2 },
  ));
  assert.equal(after.outcome, "ignored");
  assert.equal(readSource(after.state, "model_text:call-1:0")?.content.length, MAX_LIVE_PREVIEW_LENGTH);
});

test("发布侧标记截断的增量同样停止可见追加", () => {
  let state = createLivePreviewState();
  state = accept(state, delta("model_text:call-1:0", "head", 0, { cursor: 1, truncated: true }));
  const after = applyTextDelta(state, delta("model_text:call-1:0", "tail", 4, { cursor: 2 }));

  assert.equal(after.outcome, "ignored");
  assert.equal(readSource(after.state, "model_text:call-1:0")?.content, "head");
});

test("同时保留的临时正文来源有界，更早的来源被释放", () => {
  let state = createLivePreviewState();
  for (let index = 0; index < MAX_LIVE_PREVIEW_SOURCES + 3; index += 1) {
    state = accept(state, delta(`model_text:call-${index}:0`, "x", 0, { cursor: index + 1 }));
  }
  assert.equal(state.sources.length, MAX_LIVE_PREVIEW_SOURCES);
  assert.equal(readSource(state, "model_text:call-0:0"), undefined);
  assert.notEqual(readSource(state, `model_text:call-${MAX_LIVE_PREVIEW_SOURCES + 2}:0`), undefined);
});

test("被淘汰来源的后续分片不会重建它", () => {
  let state = createLivePreviewState();
  for (let index = 0; index < MAX_LIVE_PREVIEW_SOURCES + 1; index += 1) {
    state = accept(state, delta(`model_text:call-${index}:0`, "x", 0, { cursor: index + 1 }));
  }
  assert.equal(readSource(state, "model_text:call-0:0"), undefined);

  const late = applyTextDelta(state, delta("model_text:call-0:0", "y", 1, { cursor: 99 }));
  assert.equal(late.outcome, "ignored", "位置 0 已发布过，迟到尾部不能重建来源");
  assert.equal(readSource(late.state, "model_text:call-0:0"), undefined);
});

test("结算边界提交待合并尾部，不丢已经到达的正文", () => {
  const scheduler = fakeScheduler();
  let state = createLivePreviewState();
  state = openSource(state, { sourceKey: "model_text:call-1:0", runId: "run-1" });
  const batcher = createTextBatcher((item: TextDeltaInput) => {
    state = accept(state, item);
  }, scheduler.schedule);

  batcher.push(delta("model_text:call-1:0", "尾部", 0));
  batcher.flush();
  assert.equal(readSource(state, "model_text:call-1:0")?.content, "尾部", "结算边界立即提交待合并增量");
  assert.equal(scheduler.queue.length, 0);
});

test("结算与释放只影响指定来源，其它来源照常保留", () => {
  let state = createLivePreviewState();
  state = accept(state, delta("model_text:call-1:0", "第一段", 0, { cursor: 1 }));
  state = accept(state, delta("model_text:call-1:1", "第二段", 0, { cursor: 2 }));

  state = settleSource(state, "model_text:call-1:0");
  assert.equal(readSource(state, "model_text:call-1:0"), undefined);
  assert.equal(readSource(state, "model_text:call-1:1")?.content, "第二段");
});

test("切换 Run 时释放该 Run 的临时正文，正式消息不受影响", () => {
  let state = createLivePreviewState();
  state = accept(state, delta("model_text:call-1:0", "旧 Run", 0, { cursor: 1, runId: "run-1" }));
  state = accept(state, delta("model_text:call-2:0", "新 Run", 0, { cursor: 2, runId: "run-2" }));

  state = releaseSources(state, "run-1");
  assert.equal(readSource(state, "model_text:call-1:0"), undefined);
  assert.equal(latestSource(state, "run-2")?.content, "新 Run");
});

test("已提交的正式消息接管同来源临时正文，无关 Activity 保留临时正文", () => {
  let state = createLivePreviewState();
  state = accept(state, delta("model_text:call-1:0", "临时正文", 0, { cursor: 1 }));
  state = accept(state, delta("model_text:call-1:1", "另一段", 0, { cursor: 2 }));

  const unaffected = takeoverCommittedSources(state, new Set(["model_text:call-9:0"]));
  assert.equal(unaffected, state, "读到无关 Activity 时保持原状态");
  assert.equal(readSource(state, "model_text:call-1:0")?.content, "临时正文");

  const takenOver = takeoverCommittedSources(state, new Set(["model_text:call-1:0"]));
  assert.equal(readSource(takenOver, "model_text:call-1:0"), undefined);
  assert.equal(readSource(takenOver, "model_text:call-1:1")?.content, "另一段", "其它来源不受影响");
});

test("接管后迟到的分片与重复作废不重建该来源", () => {
  let state = createLivePreviewState();
  state = accept(state, delta("model_text:call-1:0", "临时正文", 0, { cursor: 1 }));
  state = takeoverCommittedSources(state, new Set(["model_text:call-1:0"]));

  const late = applyTextDelta(state, delta("model_text:call-1:0", "迟到", 4, { cursor: 2 }));
  assert.equal(late.outcome, "ignored");
  assert.equal(readSource(late.state, "model_text:call-1:0"), undefined);

  const repeated = takeoverCommittedSources(late.state, new Set(["model_text:call-1:0"]));
  assert.equal(repeated, late.state, "重复接管保持原状态");
});

test("作废丢弃该来源的排队帧，晚到的增量不会重建正文", () => {
  const scheduled: Array<() => void> = [];
  const schedule = (callback: () => void): (() => void) => {
    scheduled.push(callback);
    return () => {
      const index = scheduled.indexOf(callback);
      if (index >= 0) scheduled.splice(index, 1);
    };
  };
  let state = createLivePreviewState();
  const batcher = createTextBatcher((item: TextDeltaInput) => {
    state = accept(state, item);
  }, schedule);

  batcher.push(delta("model_text:call-1:0", "排队", 0, { cursor: 1 }));
  batcher.discard((item) => item.sourceKey === "model_text:call-1:0");
  scheduled.shift()?.();
  assert.equal(readSource(state, "model_text:call-1:0"), undefined, "排队帧不得重建已作废来源");

  const late = applyTextDelta(state, delta("model_text:call-1:0", "迟到尾部", 4, { cursor: 2 }));
  assert.equal(late.outcome, "ignored", "作废后迟到分片位置非零，不能重建来源");
  assert.equal(readSource(late.state, "model_text:call-1:0"), undefined);
});

test("重复开启只保留一个来源，并为新来源分配初始接纳位置", () => {
  let state = createLivePreviewState();
  state = openSource(state, { sourceKey: "model_text:call-1:0", runId: "run-1" });
  state = openSource(state, { sourceKey: "model_text:call-1:1", runId: "run-1" });
  assert.deepEqual(state.sources.map((source) => source.sourceKey), [
    "model_text:call-1:0",
    "model_text:call-1:1",
  ], "新来源在已有来源旁边开启");
  state = openSource(state, { sourceKey: "model_text:call-1:0", runId: "run-2" });
  assert.equal(state.sources.length, 2, "重复开启不新增来源");
  assert.equal(readSource(state, "model_text:call-1:0")?.runId, "run-2");
  const applied = applyTextDelta(state, delta("model_text:call-1:0", "hi", 0, { cursor: 1 }));
  assert.equal(applied.outcome, "applied");
  assert.equal(readSource(applied.state, "model_text:call-1:0")?.content, "hi");
});

test("已处理游标与完整重复区间不改变正文", () => {
  let state = createLivePreviewState();
  state = accept(state, delta("model_text:call-1:0", "abcdef", 0, { cursor: 5 }));
  const fullRange = applyTextDelta(state, delta("model_text:call-1:0", "def", 3, { cursor: 6 }));
  assert.equal(fullRange.outcome, "duplicate", "末端恰好等于已接纳长度时视为重复");
  const sameCursor = applyTextDelta(state, delta("model_text:call-1:0", "g", 6, { cursor: 5 }));
  assert.equal(sameCursor.outcome, "duplicate", "相同游标不接纳新正文");
  const unknownCursor = applyTextDelta(state, delta("model_text:call-1:0", "g", 6, { cursor: 0 }));
  assert.equal(unknownCursor.outcome, "applied", "游标未知时仍按块内位置继续");
  let cursorOne = createLivePreviewState();
  cursorOne = accept(cursorOne, delta("model_text:call-1:0", "abc", 0, { cursor: 1 }));
  const cursorOneSame = applyTextDelta(cursorOne, delta("model_text:call-1:0", "d", 3, { cursor: 1 }));
  assert.equal(cursorOneSame.outcome, "duplicate", "相同游标 1 的下一片段仍视为重复");
});

test("正文增至长度上限不截断，超过时保留开头", () => {
  const opened = applyTextDelta(createLivePreviewState(), delta(
    "model_text:call-open-limit:0", "B" + "x".repeat(MAX_LIVE_PREVIEW_LENGTH - 1), 0, { cursor: 1 },
  ));
  assert.equal(opened.outcome, "applied");
  assert.equal(readSource(opened.state, "model_text:call-open-limit:0")?.truncated, false, "开启时恰好等于上限不截断");
  assert.equal(readSource(opened.state, "model_text:call-open-limit:0")?.content.length, MAX_LIVE_PREVIEW_LENGTH);
  const prefix = "A" + "x".repeat(MAX_LIVE_PREVIEW_LENGTH - 2);
  let state = createLivePreviewState();
  state = accept(state, delta("model_text:call-1:0", prefix, 0, { cursor: 1 }));
  const exact = applyTextDelta(state, delta("model_text:call-1:0", "y", MAX_LIVE_PREVIEW_LENGTH - 1, { cursor: 2 }));
  assert.equal(exact.outcome, "applied");
  const exactSource = readSource(exact.state, "model_text:call-1:0");
  assert.equal(exactSource?.truncated, false, "恰好等于上限不截断");
  assert.equal(exactSource?.content.length, MAX_LIVE_PREVIEW_LENGTH);
  const beyond = applyTextDelta(exact.state, delta("model_text:call-1:0", "z", MAX_LIVE_PREVIEW_LENGTH, { cursor: 3 }));
  const beyondSource = readSource(beyond.state, "model_text:call-1:0");
  assert.equal(beyondSource?.truncated, true);
  assert.equal(beyondSource?.content.length, MAX_LIVE_PREVIEW_LENGTH);
  assert.equal(beyondSource?.content.startsWith("A"), true, "截断保留开头");
  assert.equal(beyondSource?.content.at(-1), "y");
});

test("发布侧标记截断的分片不再追加", () => {
  let state = createLivePreviewState();
  state = accept(state, delta("model_text:call-1:0", "abc", 0, { cursor: 1 }));
  const truncated = applyTextDelta(state, delta("model_text:call-1:0", "d", 3, { cursor: 2, truncated: true }));
  const source = readSource(truncated.state, "model_text:call-1:0");
  assert.equal(source?.truncated, true, "发布侧截断立即生效");
  assert.equal(source?.content, "abcd");
  const late = applyTextDelta(truncated.state, delta("model_text:call-1:0", "e", 4, { cursor: 3 }));
  assert.equal(late.outcome, "ignored");
  assert.equal(readSource(late.state, "model_text:call-1:0")?.content, "abcd");
});
