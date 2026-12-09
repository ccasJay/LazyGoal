import { forwardRef, useRef, type CSSProperties, type ReactNode } from "react";
import { Button, type ButtonProps } from "./ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { dockSplitLimits, type DockPanel } from "../dock-layout";
import { DEFAULT_GOAL_INFORMATION, GOAL_INFORMATION_MIN_WIDTH } from "../goal-information-layout";

/** 永远使用无障碍名称；说明只在悬停或键盘聚焦时显示。 */
export const DockButton = forwardRef<HTMLButtonElement, Omit<ButtonProps, "size" | "variant" | "children"> & {
  label: string; children: ReactNode; dock?: DockPanel;
}>(({ label, children, dock, className, disabled, ...rest }, ref) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Button {...rest} ref={ref} type="button" variant="ghost" size="icon" className={`dock-button ${className ?? ""}`}
        disabled={disabled} data-dock-toggle={dock} aria-label={label} title={disabled ? label : undefined}>{children}</Button>
    </TooltipTrigger>
    <TooltipContent sideOffset={6}>{label}</TooltipContent>
  </Tooltip>
));
DockButton.displayName = "DockButton";

/** 用相同节点承载上下或左右分割，抓取与键盘调整均以当前中央区域为基准。 */
export function DockSplit({ axis, ratio, span, onResize }: {
  axis: "horizontal" | "vertical"; ratio: number; span: number; onResize: (value: number) => void;
}) {
  const drag = useRef<{ id: number; start: number; ratio: number } | null>(null);
  const { min, max } = dockSplitLimits(axis, span);
  const value = Math.max(min, Math.min(max, ratio));
  const horizontal = axis === "horizontal";
  const resize = (next: number) => onResize(Math.max(min, Math.min(max, next)));
  return <div className="dock-split" role="separator" aria-label="Resize Architecture and File Preview" aria-orientation={horizontal ? "vertical" : "horizontal"}
    aria-valuemin={Math.round(min)} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(value)} tabIndex={0}
    onKeyDown={event => {
      const previous = horizontal ? "ArrowLeft" : "ArrowUp", next = horizontal ? "ArrowRight" : "ArrowDown";
      if (event.key !== previous && event.key !== next && event.key !== "Home" && event.key !== "End") return;
      event.preventDefault();
      resize(event.key === "Home" ? min : event.key === "End" ? max : value + (event.key === previous ? -1 : 1) * (event.shiftKey ? 5 : 2));
    }} onPointerDown={event => {
      if (event.button !== 0 || !event.isPrimary) return;
      drag.current = { id: event.pointerId, start: horizontal ? event.clientX : event.clientY, ratio: value };
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerMove={event => {
      const d = drag.current;
      if (d?.id === event.pointerId) resize(d.ratio + ((horizontal ? event.clientX : event.clientY) - d.start) * 100 / Math.max(1, span));
    }} onLostPointerCapture={() => { drag.current = null; }} onDoubleClick={() => resize(57)} />;
}

export function dockSplitStyle(axis: "horizontal" | "vertical", ratio: number, span: number): CSSProperties {
  const { min, max } = dockSplitLimits(axis, span);
  const value = Math.max(min, Math.min(max, ratio));
  return { "--dock-first": `${value}fr`, "--dock-second": `${100 - value}fr` } as CSSProperties;
}

/** 保留 Goal information 已提供的宽度拖拽和键盘调整。 */
export function DockSideResize({ width, max, onResize }: {
  width: number; max: number; onResize: (width: number) => void;
}) {
  const drag = useRef<{ id: number; x: number; width: number } | null>(null);
  const min = GOAL_INFORMATION_MIN_WIDTH;
  const resize = (value: number) => onResize(Math.max(min, Math.min(max, Math.round(value))));
  return <div role="separator" className="dock-side-resize" tabIndex={0}
    aria-label="Resize Goal information" aria-orientation="vertical" aria-valuemin={min} aria-valuemax={max} aria-valuenow={width}
    onPointerDown={event => {
      if (event.button !== 0 || !event.isPrimary) return;
      drag.current = { id: event.pointerId, x: event.clientX, width };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      if (drag.current?.id === event.pointerId) resize(drag.current.width + drag.current.x - event.clientX);
    }}
    onLostPointerCapture={() => { drag.current = null; }}
    onDoubleClick={() => resize(DEFAULT_GOAL_INFORMATION.width)}
    onKeyDown={event => {
      const step = event.shiftKey ? 40 : 16;
      const next = event.key === "ArrowLeft" ? width + step : event.key === "ArrowRight" ? width - step
        : event.key === "Home" ? min : event.key === "End" ? max : undefined;
      if (next === undefined) return;
      event.preventDefault(); resize(next);
    }} />;
}
