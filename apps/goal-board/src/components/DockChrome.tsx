import { forwardRef, useRef, type ReactNode } from "react";
import { Button, type ButtonProps } from "./ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import type { DockPanel } from "../dock-layout";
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
