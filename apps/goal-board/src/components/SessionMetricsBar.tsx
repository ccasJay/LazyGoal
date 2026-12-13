import { CircleSlash, Clock3, Database, Gauge } from "lucide-react";
import { useCallback, useId, useState, type CSSProperties, type ReactNode } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "./ui/popover";
import { Button } from "./ui/button";
import { type MetricsState, metricNumber, metricPercent, metricSpeed } from "../types";
import type { SessionMetricsSnapshot } from "../../../../packages/web-contracts/src/index";

const exactNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const compactNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 2 });

type Section = "run" | "tokens" | "context";

function contextPercent(value: number): string {
  return value > 0 && value < 0.0001 ? "<0.01%" : percent.format(value);
}

function totalTokens({ inputTokens, outputTokens }: SessionMetricsSnapshot): bigint | null {
  return inputTokens === null || outputTokens === null ? null : BigInt(inputTokens) + BigInt(outputTokens);
}

function count(value: number | null): string {
  return value === null ? "—" : exactNumber.format(value);
}

function runSummary(metrics: SessionMetricsSnapshot): string {
  const runs = metrics.runs.length;
  return `${count(runs)} ${runs === 1 ? "run" : "runs"}, ${count(metrics.stepCount)} ${metrics.stepCount === 1 ? "step" : "steps"}`;
}

export function SessionMetricsDetails({ metrics, section, runStatus }: {
  metrics: SessionMetricsSnapshot;
  section: Section;
  runStatus?: string;
}) {
  if (section === "run") {
    return <>
      <dl className="metrics-details">
        {runStatus && <><dt>Current run</dt><dd>{runStatus}</dd></>}
        <dt>End-to-end output rate</dt>
        <dd>{metrics.tokensPerSecond === null ? "Unavailable" : `${metricSpeed(metrics.tokensPerSecond)} tok/s`}</dd>
        <dt>Calls measured for rate</dt>
        <dd>{count(metrics.throughputMeasuredCalls)} measured, {count(metrics.throughputExcludedCalls)} excluded</dd>
      </dl>
      <p className="metrics-note">Rate includes request waiting time, not just generation.</p>
    </>;
  }

  if (section === "context") {
    const usage = metrics.contextUsage;
    const capacity = metrics.contextCapacity;
    return <>
      {usage && <div className="metrics-context-track" aria-hidden="true">
        <span style={{ inlineSize: `${usage.usedPercent * 100}%` }} />
      </div>}
      <dl className="metrics-details">
        <dt>Latest settled usage</dt>
        <dd>{usage ? contextPercent(usage.usedPercent) : "Unavailable"}</dd>
        <dt>Window capacity</dt>
        <dd>{capacity ? `${count(capacity.capacityTokens)} tok` : "Unknown"}</dd>
        {capacity && <><dt>Limit source</dt><dd>{capacity.source === "configured" ? "Configured limit" : "Model capacity"}</dd></>}
      </dl>
      {usage
        ? <p className="metrics-note">{usage.estimated ? "Estimated from the request." : "Based on provider-reported usage."} Not accumulated across runs.</p>
        : capacity && <p className="metrics-note">No settled usage for this model.</p>}
    </>;
  }

  const coverage = metrics.coverage === "complete"
    ? metrics.reportedCalls > 0 ? "Complete for recorded calls" : "No recorded usage"
    : metrics.coverage === "partial" ? "Partial coverage" : "Usage unavailable";
  const cached = metrics.cachedInputTokens ?? null;
  const measuredInput = metrics.cacheMeasuredInputTokens ?? null;
  const hasCacheCounts = cached !== null && measuredInput !== null;
  const cacheRate = metricPercent(metrics.cacheHitRate);
  return <>
    <dl className="metrics-details">
      <dt>Input</dt><dd>{count(metrics.inputTokens)}</dd>
      <dt>Output</dt><dd>{count(metrics.outputTokens)}</dd>
      <dt>Cache hit</dt><dd>{metrics.cacheHitRate === null ? "Unavailable" : cacheRate}</dd>
      {hasCacheCounts && <>
        <dt>Cached / measured input</dt><dd>{count(cached)} / {count(measuredInput)}</dd>
      </>}
      <dt>Usage coverage</dt>
      <dd>{coverage}<small>{count(metrics.reportedCalls)} counted, {count(metrics.missingCalls)} not counted</small></dd>
      {metrics.cacheMeasuredCalls > 0 && <>
        <dt>Cache coverage</dt>
        <dd>
          {count(metrics.cacheMeasuredCalls)} of {count(metrics.reportedCalls)} counted calls
          {hasCacheCounts && measuredInput !== metrics.inputTokens &&
            <small>Covers {count(measuredInput)} of {count(metrics.inputTokens)} reported input tokens.</small>}
          {!hasCacheCounts && <small>Exact cache token counts unavailable.</small>}
        </dd>
      </>}
    </dl>
    <p className="metrics-note">Cumulative across this Goal’s recorded runs. Cache hit rate uses only measured input.</p>
  </>;
}

function ReadyMetrics({ metrics, stale, runStatus, boundary }: {
  metrics: SessionMetricsSnapshot;
  stale: boolean;
  runStatus?: string;
  boundary?: Element;
}) {
  const panelId = useId();
  const [active, setActive] = useState<{ section: Section; button: HTMLButtonElement } | null>(null);

  const total = totalTokens(metrics);
  const spendLabel = metrics.coverage === "partial" ? "subtotal" : "total";
  const latest = metrics.contextUsage;
  const occupied = latest
    ? `${latest.usedPercent === 1 ? "≥" : latest.estimated ? "~" : ""}${compactNumber.format(Math.round(latest.usedPercent * latest.capacityTokens))} / ${compactNumber.format(latest.capacityTokens)} tok`
    : undefined;
  const shortOccupancy = latest ? (latest.usedPercent > 0 && latest.usedPercent < 0.01 ? "<1%" : metricPercent(latest.usedPercent)) : "—";
  const sections = {
    run: { label: "Run statistics", icon: <Gauge aria-hidden="true" />, detail: runSummary(metrics) },
    tokens: { label: "Goal token usage", icon: <Database aria-hidden="true" />, detail: total === null ? undefined : `${exactNumber.format(total)} tok` },
    context: { label: "Context window", icon: null, detail: occupied },
  };
  const displayed = active && sections[active.section];

  function control(section: Section, summary: ReactNode) {
    const { label, icon, detail } = sections[section];
    const expanded = active?.section === section;
    return <Button variant="ghost" size="sm" type="button" className="session-metric-trigger"
      aria-label={label} aria-description={detail} aria-haspopup="dialog"
      aria-expanded={expanded} aria-controls={expanded ? panelId : undefined}
      onClick={({ currentTarget: button }) => setActive(expanded ? null : { section, button })}>
      {icon}{summary}
    </Button>;
  }

  return <Popover open={active !== null} onOpenChange={open => { if (!open) setActive(null); }}>
    <div className="session-metrics-row">
      {control("run", <>
        <span className="session-metric-wide">{sections.run.detail}</span>
        <span className="session-metric-short">{metricNumber(metrics.stepCount)} {metrics.stepCount === 1 ? "step" : "steps"}</span>
        {metrics.tokensPerSecond !== null && <span className="session-metric-wide session-metric-secondary">{metricSpeed(metrics.tokensPerSecond)} tok/s</span>}
      </>)}
      {control("tokens", <>
        <span>{total === null ? "— tok" : `${compactNumber.format(total)} tok ${spendLabel}`}</span>
        {metrics.cacheHitRate !== null && <span className="session-metric-wide session-metric-secondary">{metricPercent(metrics.cacheHitRate)} cached</span>}
      </>)}
      {control("context", <>
        {latest
          ? <span aria-hidden="true" className="context-ring" data-has-usage={latest.usedPercent > 0}
            style={{ "--context-used": `${latest.usedPercent * 100}%` } as CSSProperties} />
          : <CircleSlash aria-hidden="true" />}
        <span>{shortOccupancy}</span>
      </>)}
      {stale && <span className="session-metrics-stale" role="img" aria-label="Not updated">
        <Clock3 aria-hidden="true" size={13} /><span className="session-metric-wide">Not updated</span>
      </span>}
    </div>
    {active && displayed && <>
      <PopoverAnchor virtualRef={{ current: active.button }} />
      <PopoverContent id={panelId} side="top" align="start" sideOffset={6} collisionBoundary={boundary} collisionPadding={8}
        className="metrics-popover" aria-label={displayed.label}
        onOpenAutoFocus={event => event.preventDefault()}
        onCloseAutoFocus={event => event.preventDefault()}
        onEscapeKeyDown={() => active.button.focus({ preventScroll: true })}
        onInteractOutside={event => {
          // 同一行的入口由点击切换；旧内容的外部点击不应再关闭刚切换的内容。
          if (event.target instanceof Element && event.target.closest(".session-metric-trigger")) event.preventDefault();
        }}>
        <div className="metrics-popover-header">
          <h3>{displayed.icon}{displayed.label}</h3>
          {displayed.detail && <span>{displayed.detail}</span>}
        </div>
        <SessionMetricsDetails metrics={metrics} section={active.section} runStatus={runStatus} />
        {stale && <p className="metrics-note">Temporarily unavailable; showing the last recorded values.</p>}
      </PopoverContent>
    </>}
  </Popover>;
}

/** 在输入框外分开展示已记录运行统计、Goal 累计用量和最近上下文占用。 */
export function SessionMetricsBar({ state, runStatus }: { state?: MetricsState; runStatus?: string }) {
  const [boundary, setBoundary] = useState<Element | undefined>(undefined);
  const attachBoundary = useCallback((row: HTMLDivElement | null) => {
    if (row) setBoundary(row.closest(".session") ?? undefined);
  }, []);
  const metrics = state?.kind === "ready" || state?.kind === "stale" ? state.value : undefined;
  const unavailable = state?.kind !== "error" ? "Loading metrics…"
    : state.reason === "gone" ? "This Goal no longer exists, so its recorded metrics were cleared."
      : "Recorded metrics are temporarily unavailable.";

  return <div className="session-metrics" role="group" aria-label="Goal metrics" ref={attachBoundary}>
    {metrics
      ? <ReadyMetrics metrics={metrics} stale={state?.kind === "stale"} runStatus={runStatus} boundary={boundary} />
      : <div className="session-metrics-row"><span className="session-metrics-status" role="status">{unavailable}</span></div>}
  </div>;
}
