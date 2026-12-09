import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import type { ImperativePanelHandle } from "react-resizable-panels";
import { X } from "lucide-react";
import {
  clampGoalInformationWidth, DEFAULT_GOAL_INFORMATION, GOAL_INFORMATION_MIN_WIDTH,
  GOAL_INFORMATION_MIN_WORKSPACE_WIDTH, maximumGoalInformationWidth,
} from "../goal-information-layout";
import { Button } from "./ui/button";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./ui/resizable";
import { Sheet, SheetContent, SheetTitle } from "./ui/sheet";

export const GOAL_INFORMATION_PANEL_ID = "goal-information-panel";

/** 同一会话的详情呈现；尺寸或显隐变化不能替换会话树。 */
export type GoalInformationSurface = {
  readonly mode: "dock" | "sheet" | null;
  readonly workspaceWidth: number;
  readonly preferredWidth: number;
  readonly onResize: (width: number) => void;
  readonly onClose: () => void;
};

/** 宽屏的常驻容器和窄屏的按需抽屉共用原有详情内容及关闭动作。 */
export function GoalInformationLayout({ surface, details, children }: {
  surface: GoalInformationSurface;
  details: ReactNode;
  children: ReactNode;
}) {
  const { mode, workspaceWidth, preferredWidth, onResize, onClose } = surface;
  const dock = useRef<ImperativePanelHandle>(null);
  const dockOpen = mode === "dock";
  const groupWidth = Math.max(workspaceWidth, GOAL_INFORMATION_MIN_WORKSPACE_WIDTH);
  const maximum = maximumGoalInformationWidth(groupWidth);
  const applied = clampGoalInformationWidth(preferredWidth, groupWidth);
  useLayoutEffect(() => {
    dock.current?.resize(dockOpen ? applied / groupWidth * 100 : 0);
  }, [dockOpen, applied, groupWidth]);

  function resize(width: number) {
    const next = clampGoalInformationWidth(width, groupWidth);
    dock.current?.resize(next / groupWidth * 100);
    onResize(next);
  }

  function handleResizeKey(event: Pick<KeyboardEvent, "key" | "shiftKey" | "preventDefault" | "stopPropagation">) {
    const step = event.shiftKey ? 40 : 16;
    const next = event.key === "ArrowLeft" ? applied + step : event.key === "ArrowRight" ? applied - step
      : event.key === "Home" ? GOAL_INFORMATION_MIN_WIDTH : event.key === "End" ? maximum : undefined;
    if (next === undefined && event.key !== "Escape" && event.key !== "Enter") return;
    event.preventDefault();
    event.stopPropagation();
    // 库会用 Enter 切换可折叠栏；这里与显隐按钮保持同一状态来源。
    if (next === undefined) onClose();
    else resize(next);
  }

  function closeButton() {
    return <Button variant="ghost" size="sm" className="icon" type="button" aria-label="Close Goal information" onClick={onClose}>
      <X size={17} aria-hidden="true" />
    </Button>;
  }

  return <>
    <ResizablePanelGroup direction="horizontal" className="goal-information-layout">
      <ResizablePanel id="goal-conversation-canvas" order={1} defaultSize={100} className="goal-information-canvas">
        {children}
      </ResizablePanel>
      <ResizableHandle aria-label="Resize Goal information" className={dockOpen ? "goal-information-resize" : "hidden"}
        disabled={!dockOpen} onKeyDownCapture={handleResizeKey} onDoubleClick={() => resize(DEFAULT_GOAL_INFORMATION.width)}
        onDragging={dragging => {
          if (!dragging && dockOpen && dock.current) onResize(clampGoalInformationWidth(dock.current.getSize() / 100 * groupWidth, groupWidth));
        }} />
      <ResizablePanel id="goal-information-dock" order={2} ref={dock} defaultSize={dockOpen ? applied / groupWidth * 100 : 0}
        minSize={dockOpen ? GOAL_INFORMATION_MIN_WIDTH / groupWidth * 100 : 0} maxSize={maximum / groupWidth * 100}>
        {dockOpen && <aside id={GOAL_INFORMATION_PANEL_ID} aria-labelledby="goal-information-heading" tabIndex={-1} className="goal-info-panel goal-info-docked"
          onKeyDown={event => {
            // 来自确认弹窗等 Portal 的 Escape 由它自己处理，不沿 React 树关闭右栏。
            if (event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }}>
          <header><h2 id="goal-information-heading">Goal information</h2>{closeButton()}</header>
          {details}
        </aside>}
      </ResizablePanel>
    </ResizablePanelGroup>
    {mode === "sheet" && <Sheet open onOpenChange={open => { if (!open) onClose(); }}>
      <SheetContent id={GOAL_INFORMATION_PANEL_ID} showCloseButton={false} className="goal-info-panel" aria-describedby={undefined}
        onCloseAutoFocus={event => event.preventDefault()}>
        <header><SheetTitle>Goal information</SheetTitle>{closeButton()}</header>
        {details}
      </SheetContent>
    </Sheet>}
  </>;
}
