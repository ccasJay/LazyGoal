import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as any).React = React;

if (typeof globalThis.window === "undefined") {
  (globalThis as any).window = {
    location: { hash: "", host: "localhost", protocol: "http:" },
    setTimeout,
    clearTimeout,
  };
}

const snapshot = {
  goalId: "goal-1",
  roundCount: 1,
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
  contextCapacity: { capacityTokens: 200, source: "model" },
  contextUsage: { usedPercent: 0.4, capacityTokens: 200, source: "model", estimated: false },
  runs: [{ runId: "run-1", stepCount: 2 }],
} as const;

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
