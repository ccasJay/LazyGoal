import { ChevronDown } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "./ui/popover";
import { Button } from "./ui/button";
import { type MetricsState, metricNumber, metricPercent, metricSpeed } from "../types";
import type { SessionMetricsSnapshot } from "../../../../packages/web-contracts/src/index";

const exactTokens = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

function metricCount(value: number | null): string {
  return value === null ? "—" : exactTokens.format(value);
}

export function SessionMetricsDetails({ metrics }: { metrics: SessionMetricsSnapshot }) {
  const coverage = metrics.coverage === "complete"
    ? metrics.reportedCalls > 0 ? "Complete for recorded calls" : "No recorded usage"
    : metrics.coverage === "partial" ? "Partial coverage" : "Usage unavailable";
  const cached = metrics.cachedInputTokens ?? null;
  const measuredInput = metrics.cacheMeasuredInputTokens ?? null;
  const hasCacheCounts = cached !== null && measuredInput !== null;
  const cacheRate = metricPercent(metrics.cacheHitRate);
  const usage = metrics.contextUsage ?? null;
  const capacity = metrics.contextCapacity;

  return <>
    <p className="text-xs text-muted-foreground">
      Counts completed model calls with reported usage across this Goal’s Runs. Repeated context counts each time it is sent.
    </p>
    <dl className="metrics-details">
      <dt>Token totals</dt>
      <dd>{metricCount(metrics.inputTokens)} in / {metricCount(metrics.outputTokens)} out</dd>
      <dt>Usage coverage</dt>
      <dd>
        {coverage}
        <small>Calls: {metricCount(metrics.reportedCalls)} counted, {metricCount(metrics.missingCalls)} not counted</small>
      </dd>
      <dt>Cached input</dt>
      <dd>
        {hasCacheCounts ? <>
          {metricCount(cached)} / {metricCount(measuredInput)} measured tokens ({cacheRate})
        </> : metrics.cacheHitRate === null ? "Unavailable" : <>{cacheRate} of measured input</>}
        {metrics.cacheMeasuredCalls === 0 ? <small>No usable cache data on counted calls.</small> : <small>
          {metricCount(metrics.cacheMeasuredCalls)} of {metricCount(metrics.reportedCalls)} counted calls measured.
          {hasCacheCounts && metrics.inputTokens !== null
            ? measuredInput === metrics.inputTokens
              ? " Covers all reported input."
              : <> Covers {metricCount(measuredInput)} of {metricCount(metrics.inputTokens)} reported input tokens.</>
            : " Exact cache token counts unavailable."}
        </small>}
      </dd>
      <dt>Latest context</dt>
      <dd>
        {metricPercent(usage?.usedPercent ?? null)}
        <small>
          {capacity === null ? "Window capacity is unknown" : <>
            {metricCount(capacity.capacityTokens)} token {capacity.source === "configured" ? "configured limit" : "model window"}
            {usage === null ? "; usage unavailable" : usage.estimated ? "; estimated from the request" : "; provider-reported"}
          </>}
        </small>
      </dd>
      <dt>Output rate</dt>
      <dd>
        {metricSpeed(metrics.tokensPerSecond)} tok/s
        <small>{metrics.throughputMeasuredCalls} measured, {metrics.throughputExcludedCalls} excluded calls</small>
      </dd>
      <dt>Runs / committed steps</dt><dd>{metrics.runs.length} / {metrics.stepCount}</dd>
    </dl>
  </>;
}

/** 在输入框下方展示 Goal 累计指标；精确计数和当前 Run 状态按需打开。 */
export function SessionMetricsBar({ state, runStatus }: { state?: MetricsState; runStatus?: string }) {
  const metrics = state?.kind === "ready" || state?.kind === "stale" ? state.value : undefined;
  const runCount = metrics?.runs.length;
  const stale = state?.kind === "stale";
  const unavailableNote = state?.kind === "error"
    ? state.reason === "gone"
      ? "This Goal no longer exists, so its recorded metrics were cleared."
      : "Recorded metrics are temporarily unavailable."
    : undefined;
  return <div className="session-metrics" aria-label="Goal metrics">
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="session-metrics-details-trigger">
          Goal metrics<ChevronDown size={12} />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="center" collisionPadding={12} className="metrics-popover" aria-label="Goal metrics">
        {runStatus && <p className="text-xs text-muted-foreground">Current run: {runStatus}</p>}
        <h3 className="text-sm font-medium py-2">Goal metrics</h3>
        {metrics === undefined ? (
          <p className="text-xs text-muted-foreground">{state === undefined ? "Loading recorded metrics…" : "Recorded metrics unavailable"}</p>
        ) : <SessionMetricsDetails metrics={metrics} />}
        {stale && <p className="text-xs text-muted-foreground">Temporarily unavailable; showing the last recorded values.</p>}
      </PopoverContent>
    </Popover>
    {metrics === undefined ? (
      <span className="session-metric" role="status">
        {state?.kind === "error" ? unavailableNote : "Loading metrics…"}
      </span>
    ) : <>
      <span className="session-metric" title="Cumulative reported model tokens across this Goal’s Runs">
        <span className="font-sans">{metrics.coverage === "partial" ? "Goal subtotal" : "Goal total"}</span>
        {metricNumber(metrics.inputTokens)} in / {metricNumber(metrics.outputTokens)} out
      </span>
      <span className="session-metric">{runCount} {runCount === 1 ? "run" : "runs"}, {metrics.stepCount} {metrics.stepCount === 1 ? "step" : "steps"}</span>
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
