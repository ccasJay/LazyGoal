import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { MetricsState } from "../src/types";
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

async function renderBar(state?: MetricsState): Promise<string> {
  const { SessionMetricsBar } = await import("../src/components/SessionMetricsBar");
  return renderToStaticMarkup(React.createElement(SessionMetricsBar, { state }));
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

test("上下文和另外两组指标是独立的点击入口，初始关闭", async () => {
  const html = await renderBar({ kind: "ready", value: snapshot });
  for (const label of ["Run statistics", "Goal token usage", "Context window"]) {
    assert.match(html, new RegExp(`<button[^>]*aria-label="${label}"[^>]*aria-expanded="false"`));
  }
  assert.match(html, /context-ring/);
  assert.doesNotMatch(html, /role="tooltip"|role="dialog"/);

  const stale = await renderBar({ kind: "stale", value: snapshot });
  assert.match(stale, /context-ring/);
  assert.match(stale, /Not updated/);

  const missing = await renderBar({ kind: "ready", value: { ...snapshot, contextUsage: null } });
  assert.doesNotMatch(missing, /context-ring|aria-description="80 /);
  assert.match(missing, /aria-label="Context window"/);
});

test("首步提交前按已记录的 Run 计数，而非按完成首步的轮数计数", async () => {
  const html = await renderBar({ kind: "ready", value: { ...snapshot, roundCount: 0, stepCount: 0, runs: [{ runId: "current", stepCount: 0 }] } });
  assert.match(html, /1 run, 0 steps/);
  assert.doesNotMatch(html, /0 runs, 0 steps/);
});

async function renderDetails(metrics: SessionMetricsSnapshot, section: "run" | "tokens" | "context"): Promise<string> {
  const { SessionMetricsDetails } = await import("../src/components/SessionMetricsBar");
  const html = renderToStaticMarkup(<SessionMetricsDetails metrics={metrics} section={section} />);
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

test("底栏标明 Goal 累计并缩写，弹层分别展示精确用量和最近上下文", async () => {
  const metrics = {
    ...snapshot,
    reportedCalls: 7,
    inputTokens: 109_366,
    outputTokens: 964,
    cachedInputTokens: 68_864,
    cacheMeasuredCalls: 7,
    cacheMeasuredInputTokens: 109_366,
    cacheHitRate: 68_864 / 109_366,
  };
  const bar = await renderBar({ kind: "ready", value: metrics });
  assert.match(bar, /110\.3K tok total/);
  assert.match(bar, /110,330 tok/);
  const tokens = await renderDetails(metrics, "tokens");
  assert.match(tokens, /Input 109,366 Output 964/);
  assert.match(tokens, /7 counted, 0 not counted/);
  assert.match(tokens, /Cache hit 63% Cached \/ measured input 68,864 \/ 109,366/);
  assert.doesNotMatch(tokens, /Latest settled usage/);
  const window = await renderDetails(metrics, "context");
  assert.match(window, /Latest settled usage 40%/);
  assert.match(window, /Usage source Provider/);
  assert.match(window, /Window capacity 200 tok/);
  assert.doesNotMatch(window, /109,366|110,330/);
  const runs = await renderDetails(metrics, "run");
  assert.match(runs, /End-to-end output rate 25 tok\/s/);
  assert.match(runs, /1 measured, 0 excluded/);
});

test("上下文用量未结算时保留已知容量，不以 0% 替代占用", async () => {
  const detail = await renderDetails({ ...snapshot, contextUsage: null }, "context");
  assert.match(detail, /Latest settled usage Unavailable Window capacity 200 tok/);
  assert.match(detail, /No settled usage for this model/);
  assert.doesNotMatch(detail, /0%/);
  const estimated = await renderDetails({ ...snapshot, contextUsage: { ...snapshot.contextUsage, estimated: true } }, "context");
  assert.match(estimated, /Usage source Estimated/);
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
  assert.match(bar, /1K tok subtotal/);
  const measured = await renderDetails(partial, "tokens");
  assert.match(measured, /Partial coverage 2 counted, 1 not counted/);
  assert.match(measured, /Cache hit 0% Cached \/ measured input 0 \/ 100/);
  assert.match(measured, /1 of 2 counted calls Covers 100 of 1,000 reported input tokens/);

  const unavailable = await renderDetails({
    ...partial, cacheMeasuredCalls: 0, cachedInputTokens: null, cacheMeasuredInputTokens: null, cacheHitRate: null,
  }, "tokens");
  assert.match(unavailable, /Cache hit Unavailable/);
  assert.doesNotMatch(unavailable, /Cache hit 0%|Cached \/ measured input/);

  const old = await renderDetails(snapshot, "tokens");
  assert.match(old, /Cache hit 50%/);
  assert.match(old, /Exact cache token counts unavailable/);
  assert.doesNotMatch(old, /Cached \/ measured input/);
});
