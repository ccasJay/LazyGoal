import type { CSSProperties } from "react";
import { CircleSlash } from "lucide-react";
import { Button } from "./ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";
import { metricNumber, type MetricsState } from "../types";

const contextPercent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 2 });

/** 在模型控件旁显示工作窗口；采用纯悬浮或键盘聚焦显隐，向上定位避免遮挡底部指标行。 */
export function ContextWindowIndicator({ state }: { state?: MetricsState }) {
  const snapshot = state?.kind === "ready" || state?.kind === "stale" ? state.value : undefined;
  const usage = snapshot?.contextUsage ?? null;
  const capacity = snapshot?.contextCapacity ?? null;
  const loading = state === undefined;
  const stale = state?.kind === "stale";
  const label = loading ? "Loading usage…" : usage === null ? "Usage unavailable" : `${contextPercent.format(usage.usedPercent)} full`;
  const tokens = usage === null ? null
    : `${usage.usedPercent === 1 ? "≥" : ""}${metricNumber(Math.round(usage.usedPercent * usage.capacityTokens))} / ${metricNumber(usage.capacityTokens)} tokens used`;
  const windowSize = capacity === null ? null : `${metricNumber(capacity.capacityTokens)} token window`;
  const detail = tokens ?? windowSize;
  const unavailableNote = usage === null && !loading && state?.kind !== "error"
    ? (capacity === null ? "Window capacity is unknown" : "No settled usage for this model")
    : null;
  const notes = [
    usage?.estimated ? "Estimated from the request" : null,
    capacity?.source === "configured" ? "Configured limit" : null,
    stale ? "Temporarily unavailable; showing the last recorded usage" : null,
  ].filter(Boolean).join(", ");

  return (
    <TooltipProvider delayDuration={180}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="context-window-trigger"
            aria-label={`Context window: ${label}${stale ? " (not updated)" : ""}`}
            data-context-state={loading ? "loading" : usage === null ? capacity === null ? "unavailable" : "capacity-only" : usage.estimated ? "estimated" : "reported"}
          >
            {usage === null
              ? <CircleSlash data-icon aria-hidden="true" />
              : (
                <span
                  aria-hidden="true"
                  className="context-ring"
                  data-has-usage={usage.usedPercent > 0}
                  style={{ "--context-used": `${usage.usedPercent * 100}%` } as CSSProperties}
                />
              )}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" align="end" sideOffset={6} collisionPadding={12} className="context-window-tooltip">
          <span className="context-window-summary">
            <span className="context-window-label">Context window</span>
            <span>{label}</span>
          </span>
          {detail && <strong>{detail}</strong>}
          {unavailableNote && <span>{unavailableNote}</span>}
          {notes && <span className="context-window-label">{notes}</span>}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
