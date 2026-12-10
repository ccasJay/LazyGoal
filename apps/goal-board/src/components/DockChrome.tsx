import { forwardRef, useRef, useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "./ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import type { DockColumn, DockColumnBoundary, DockPanel } from "../dock-layout";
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

type ResizeGesture = { resize: (width: number, commit: boolean) => void; cancel: () => void };

/**
 * 工作台分隔线：鼠标、触控和键盘都操作同一可见边界。
 * @remarks 共享边界悬在网格之上，收纳或恢复时不卸载捕获指针的元素。
 * @example
 * ```tsx
 * <DockColumnResize column="chat" label="Chat" boundary={boundary} onResize={resize}
 *   onCancel={cancel} onReset={reset} floating={{ x }} />
 * ```
 */
export function DockColumnResize({ column, label, boundary, onResize, onCancel, onReset, floating, onBegin, disabled }: {
  column: DockColumn;
  label: string;
  boundary: DockColumnBoundary;
  onResize: (width: number, commit: boolean) => void;
  onCancel: () => void;
  onReset: () => void;
  /** 共享边界相对于工作区的像素位置；完全专注后把命中范围留在窗内。 */
  floating?: { x: number; edge?: "start" | "end"; focused?: boolean };
  /** 捕获当前布局与滚动位置；后续帧和取消都由此手势处理。 */
  onBegin?: (opener: HTMLElement) => ResizeGesture;
  disabled?: boolean;
}) {
  const drag = useRef<{ id: number; startX: number; startWidth: number; resize: typeof onResize; cancel: typeof onCancel } | null>(null);
  const [dragging, setDragging] = useState(false);
  const direction = column === "tree" ? -1 : 1;
  const cancel = () => {
    const active = drag.current;
    if (active === null) return;
    drag.current = null;
    setDragging(false);
    active.cancel();
  };
  return <div role="separator" className={floating ? "dock-column-resize dock-split-resize" : "dock-column-resize"}
    data-column={column} data-dragging={dragging || undefined} data-edge={floating?.edge}
    tabIndex={0} style={floating ? { left: floating.x } : { gridArea: column }}
    aria-disabled={disabled || undefined}
    aria-controls={floating ? "dock-chat dock-main" : `dock-${column}`}
    aria-label={floating?.focused ? "Restore Chat and Main split" : `Resize ${label}`} aria-orientation="vertical"
    aria-valuemin={boundary.min} aria-valuemax={boundary.max} aria-valuenow={boundary.width}
    aria-valuetext={`${boundary.width} pixels`}
    onPointerDown={event => {
      if (disabled || event.button !== 0 || !event.isPrimary || drag.current !== null) return;
      event.preventDefault();
      const gesture = onBegin?.(event.currentTarget) ?? { resize: onResize, cancel: onCancel };
      drag.current = { id: event.pointerId, startX: event.clientX, startWidth: boundary.width, ...gesture };
      event.currentTarget.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }}
    onPointerMove={event => {
      const active = drag.current;
      if (active?.id === event.pointerId) active.resize(active.startWidth + direction * (event.clientX - active.startX), false);
    }}
    onPointerUp={event => {
      const active = drag.current;
      if (active?.id !== event.pointerId) return;
      drag.current = null;
      setDragging(false);
      active.resize(active.startWidth + direction * (event.clientX - active.startX), true);
    }}
    onPointerCancel={event => { if (drag.current?.id === event.pointerId) cancel(); }}
    onLostPointerCapture={event => { if (drag.current?.id === event.pointerId) cancel(); }}
    onDoubleClick={() => { if (!disabled) onReset(); }}
    onKeyDown={event => {
      if (drag.current !== null) {
        if (event.key === "Escape") {
          event.preventDefault(); event.stopPropagation();
          const id = drag.current.id;
          cancel();
          if (event.currentTarget.hasPointerCapture(id)) event.currentTarget.releasePointerCapture(id);
        }
        return;
      }
      if (disabled || event.altKey || event.ctrlKey || event.metaKey) return;
      if (floating?.focused) {
        if (event.key === "Enter" || event.key === (floating.edge === "end" ? "ArrowLeft" : "ArrowRight")) {
          event.preventDefault();
          onReset();
        }
        return;
      }
      const step = event.shiftKey ? 40 : 16;
      const value = event.key === "ArrowLeft" ? boundary.width - direction * step
        : event.key === "ArrowRight" ? boundary.width + direction * step
        : event.key === "Home" ? boundary.min : event.key === "End" ? boundary.max : undefined;
      if (value === undefined) return;
      event.preventDefault();
      onResize(value, true);
    }} />;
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
