import { ChevronDown } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "./ui/popover";
import { Button } from "./ui/button";
import { type MetricsState, metricCoverage, metricNumber, metricPercent, metricSpeed } from "../types";
import type { SessionMetricsContextCapacity, SessionMetricsContextUsage } from "../../../../packages/web-contracts/src/index";

/** 已用比例与容量来源的可读说明；容量或占用不可用时说明原因。 */
function contextDetail(
  usage: SessionMetricsContextUsage | null,
  capacity: SessionMetricsContextCapacity | null,
): string {
  if (capacity === null) {
    return "Context window capacity is unknown";
  }
  if (usage === null) {
    return `Usage unavailable; window limit ${metricNumber(capacity.capacityTokens)} tokens`;
  }
  const capacitySource = capacity.source === "configured" ? "configured limit" : "model context window";
  const source = usage.estimated ? "estimated from the request" : "reported by the provider";
  return `Context used ${metricPercent(usage.usedPercent)} of ${metricNumber(capacity.capacityTokens)} tokens (${capacitySource}); ${source}`;
}

/** 在输入框下方独立一行展示 Goal 聚合指标；计量说明和当前 Run 状态按需打开。 */
export function SessionMetricsBar({ state, runStatus }: { state?: MetricsState; runStatus?: string }) {
  const metrics = state?.kind === "ready" || state?.kind === "stale" ? state.value : undefined;
  const runCount = metrics?.runs.length;
  const stale = state?.kind === "stale";
  const unavailableNote = state?.kind === "error"
    ? state.reason === "gone"
      ? "This Goal no longer exists, so its recorded metrics were cleared."
      : "Recorded metrics are temporarily unavailable."
    : undefined;
  const coverage = metrics === undefined ? null : metricCoverage(metrics);
  const contextUsage = metrics?.contextUsage ?? null;
  const contextCapacity = metrics?.contextCapacity ?? null;
  const detail = contextDetail(contextUsage, contextCapacity);
  return <div className="session-metrics" aria-label="Goal metrics">
    <Popover>
    <PopoverTrigger asChild><Button variant="ghost" size="sm" className="session-metrics-details-trigger">Goal metrics<ChevronDown size={12} /></Button></PopoverTrigger>
    <PopoverContent side="top" align="center" className="metrics-popover">
      {runStatus && <p className="text-xs text-muted-foreground">Current run: {runStatus}</p>}
      <h3 className="text-sm font-medium py-2">Goal metrics</h3>
      {metrics === undefined ? <p className="text-xs text-muted-foreground">{state === undefined ? "Loading recorded metrics…" : "Recorded metrics unavailable"}</p> : <>
        <dl className="metrics-details">
          <dt>Runs / committed steps</dt><dd>{runCount} / {metrics.stepCount}</dd>
          <dt>Input / output tokens</dt><dd>{metricNumber(metrics.inputTokens)} / {metricNumber(metrics.outputTokens)}</dd>
          <dt>Output rate</dt><dd>{metricSpeed(metrics.tokensPerSecond)} tok/s<small>{metrics.throughputMeasuredCalls} measured, {metrics.throughputExcludedCalls} excluded calls</small></dd>
          <dt>Cache hit</dt><dd>{metricPercent(metrics.cacheHitRate)}<small>{metrics.cacheMeasuredCalls} measured, {metrics.cacheExcludedCalls} excluded calls</small></dd>
          <dt>Context used</dt><dd>{metricPercent(contextUsage?.usedPercent ?? null)}<small>{detail}</small></dd>
          <dt>Usage coverage</dt><dd>{coverage ?? "Complete coverage"}</dd>
        </dl>
        {stale && <p className="text-xs text-muted-foreground">Temporarily unavailable; showing the last recorded values.</p>}
      </>}
    </PopoverContent>
    </Popover>
    {metrics === undefined ? (
      <span className="session-metric" role="status">
        {state?.kind === "error" ? unavailableNote : "Loading metrics…"}
      </span>
    ) : <>
      <span className="session-metric">{runCount} {runCount === 1 ? "run" : "runs"}, {metrics.stepCount} {metrics.stepCount === 1 ? "step" : "steps"}</span>
      <span className="session-metric" title="Input / output tokens">{metricNumber(metrics.inputTokens)} in / {metricNumber(metrics.outputTokens)} out</span>
      <span className="session-metric" title="Application-observed end-to-end provider request rate">{metricSpeed(metrics.tokensPerSecond)} tok/s</span>
      <span className="session-metric">Cache {metricPercent(metrics.cacheHitRate)}</span>
      {stale && (
        <span className="session-metric session-metric-stale" role="status" title={unavailableNote}>
          Not updated
        </span>
      )}
    </>}
  </div>;
}
