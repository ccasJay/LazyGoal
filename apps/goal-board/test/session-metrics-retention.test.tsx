import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { SessionMetricsSnapshot } from "../../../packages/web-contracts/src/index";

(globalThis as any).React = React;

if (typeof globalThis.window === "undefined") {
  (globalThis as any).window = {
    location: { hash: "", host: "localhost", protocol: "http:" },
    setTimeout,
    clearTimeout,
  };
}

const runMetrics = {
  stepCount: 2,
  reportedCalls: 1,
  missingCalls: 0,
  inputTokens: 120,
  outputTokens: 40,
  coverage: "complete",
  cacheMeasuredCalls: 1,
  cacheExcludedCalls: 0,
  cacheHitRate: 0.5,
  throughputMeasuredCalls: 1,
  throughputExcludedCalls: 0,
  tokensPerSecond: 25,
} as const;
const snapshot = {
  ...runMetrics,
  goalId: "goal-1",
  roundCount: 1,
  contextCapacity: { capacityTokens: 200, source: "model" },
  contextUsage: { usedPercent: 0.4, capacityTokens: 200, source: "model", estimated: false },
  runs: [{ runId: "run-1", ...runMetrics }],
} satisfies SessionMetricsSnapshot;

async function renderBar(state: unknown): Promise<string> {
  const { SessionMetricsBar } = await import("../src/components/SessionMetricsBar");
  return renderToStaticMarkup(React.createElement(SessionMetricsBar, { state: state as never }));
}

async function renderContext(state: unknown): Promise<string> {
  const { ContextWindowIndicator } = await import("../src/components/ContextWindowIndicator");
  return renderToStaticMarkup(React.createElement(ContextWindowIndicator, { state: state as never }));
}

test("读取暂时失败时保留上次成功的数字并标记暂未更新", async () => {
  const html = await renderBar({ kind: "stale", value: snapshot });
  assert.match(html, /1 run, 2 steps/);
  assert.match(html, /Not updated/);
  assert.doesNotMatch(html, /Recorded metrics are temporarily unavailable/);
});

test("首次读取失败时只显示状态，不编造数字", async () => {
  const html = await renderBar({ kind: "error", reason: "unavailable" });
  assert.match(html, /Recorded metrics are temporarily unavailable/);
  assert.doesNotMatch(html, /1 run, 2 steps/);
  assert.doesNotMatch(html, /Not updated/);
});

test("目标不存在时清除数字并说明原因", async () => {
  const html = await renderBar({ kind: "error", reason: "gone" });
  assert.match(html, /no longer exists/);
  assert.doesNotMatch(html, /1 run, 2 steps/);
});

test("上下文用量在暂时失败时保留上次读数并标记时效", async () => {
  const stale = await renderContext({ kind: "stale", value: snapshot });
  assert.match(stale, /40% full/);
  assert.match(stale, /not updated/);

  const failed = await renderContext({ kind: "error", reason: "unavailable" });
  assert.match(failed, /Usage unavailable/);
  assert.doesNotMatch(failed, /40% full/);
});

test("首步提交前按已记录的 Run 计数，而非按完成首步的轮数计数", async () => {
  const html = await renderBar({ kind: "ready", value: { ...snapshot, roundCount: 0, stepCount: 0, runs: [{ runId: "current", stepCount: 0 }] } });
  assert.match(html, /1 run, 0 steps/);
  assert.doesNotMatch(html, /0 runs, 0 steps/);
});

async function renderDetails(metrics: SessionMetricsSnapshot): Promise<string> {
  const { SessionMetricsDetails } = await import("../src/components/SessionMetricsBar");
  const html = renderToStaticMarkup(<SessionMetricsDetails metrics={metrics} />);
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

test("底栏标明 Goal 累计并保留缩写，详情分开显示精确累计和最近上下文", async () => {
  const metrics = {
    ...snapshot,
    reportedCalls: 7,
    inputTokens: 109_366,
    outputTokens: 964,
    cacheMeasuredCalls: 7,
    cachedInputTokens: 68_864,
    cacheMeasuredInputTokens: 109_366,
    cacheHitRate: 68_864 / 109_366,
  };
  const bar = (await renderBar({ kind: "ready", value: metrics })).replace(/<[^>]+>/g, " ");
  assert.match(bar, /Goal total +109\.4K in \/ 964 out/);
  const detail = await renderDetails(metrics);
  assert.match(detail, /completed model calls with reported usage across this Goal’s Runs/);
  assert.match(detail, /109,366 in \/ 964 out/);
  assert.match(detail, /Calls: 7 counted, 0 not counted/);
  assert.match(detail, /68,864 \/ 109,366 measured tokens \(63%\)/);
  assert.match(detail, /Latest context +40% +200 token model window/);
});

test("详情区分部分缓存覆盖中的上报零值、不适用与旧快照缺少精确计数", async () => {
  const partial = {
    ...snapshot,
    coverage: "partial" as const,
    reportedCalls: 2,
    missingCalls: 1,
    inputTokens: 1_000,
    cacheMeasuredCalls: 1,
    cachedInputTokens: 0,
    cacheMeasuredInputTokens: 100,
    cacheHitRate: 0,
  };
  const bar = (await renderBar({ kind: "ready", value: partial })).replace(/<[^>]+>/g, " ");
  assert.match(bar, /Goal subtotal +1K in/);
  const measured = await renderDetails(partial);
  assert.match(measured, /Partial coverage +Calls: 2 counted, 1 not counted/);
  assert.match(measured, /0 \/ 100 measured tokens \(0%\)/);
  assert.match(measured, /1 of 2 counted calls measured. Covers 100 of 1,000 reported input tokens/);

  const unavailable = await renderDetails({
    ...partial, cacheMeasuredCalls: 0, cachedInputTokens: null, cacheMeasuredInputTokens: null, cacheHitRate: null,
  });
  assert.match(unavailable, /Cached input +Unavailable +No usable cache data/);
  assert.doesNotMatch(unavailable, /Cached input +0%|measured tokens/);

  const old = await renderDetails(snapshot);
  assert.match(old, /Cached input +50% of measured input/);
  assert.match(old, /Exact cache token counts unavailable/);
  assert.doesNotMatch(old, /\/ 120 measured tokens/);
});
