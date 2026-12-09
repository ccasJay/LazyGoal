import { lazy, Suspense, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "../components/ui/resizable";
import { fileLayoutForWidth, type FileTarget } from "./files-state";
import type { FilesScope } from "./files-context";
import "./files.css";

const FilesPane = lazy(() => import("./FilesPane"));

/** Chat 的 Panel 始终为相同节点；打开、调整或关闭 Files 只更改它的尺寸。 */
export function FilesLayout({ children, target, scope, onClose }: {
  children: ReactNode; target: FileTarget | null; scope: FilesScope | null; onClose: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<ReturnType<typeof fileLayoutForWidth>>("medium");
  useLayoutEffect(() => {
    const node = container.current;
    if (!node) return;
    const update = () => setLayout(fileLayoutForWidth(node.clientWidth));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const open = scope !== null && target !== null;
  const hideChat = open && layout === "narrow";
  return <div className="goal-files-layout" ref={container} data-layout={layout} data-open={open}>
    <ResizablePanelGroup direction="horizontal">
      <ResizablePanel id="goal-chat" order={1} defaultSize={32} minSize={open ? 26 : 0} maxSize={open ? 46 : 100} className="goal-files-chat">
        <div className="goal-files-chat-inner" inert={hideChat} aria-hidden={hideChat || undefined}>{children}</div>
      </ResizablePanel>
      {open && <ResizableHandle className="goal-files-divider" aria-label="Resize chat and files" />}
      {open && <ResizablePanel id="goal-files" order={2} defaultSize={68} minSize={54} className="goal-files-pane">
        <Suspense fallback={<p className="ui-empty" role="status">Opening Files…</p>}>
          <FilesPane key={JSON.stringify([scope.projectId, scope.goalId, scope.hostEpoch, scope.root])}
            scope={scope} target={target} layout={layout} onClose={onClose} />
        </Suspense>
      </ResizablePanel>}
    </ResizablePanelGroup>
  </div>;
}
