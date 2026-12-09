import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Code2, X } from "lucide-react";
import type { BrowserGoalFunctionSource } from "../../../../packages/web-contracts/src";
import { Button } from "../components/ui/button";
import { fileError } from "../files/file-errors";
import { clampFunctionWindow } from "./function-float-position";
import type { GoalArchitectureApi } from "./goal-architecture";

const ReadOnlyCode = lazy(() => import("../files/ReadOnlyCode"));

export function FunctionSourceWindow({ path, anchor, title, read, onClose }: {
  path: string; anchor: string; title: string; read: GoalArchitectureApi["readFunction"]; onClose: () => void;
}) {
  const [source, setSource] = useState<BrowserGoalFunctionSource>();
  const [error, setError] = useState("");
  const [point, setPoint] = useState({ x: 40, y: 72 });
  const frame = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const clamp = (p: { x: number; y: number }) => {
    const rect = frame.current!.getBoundingClientRect();
    return clampFunctionWindow(p, rect.width, rect.height, { width: document.documentElement.clientWidth, height: window.innerHeight });
  };
  useLayoutEffect(() => {
    const rect = frame.current!.getBoundingClientRect();
    setPoint(clamp({ x: (document.documentElement.clientWidth - rect.width) / 2, y: (window.innerHeight - rect.height) / 2 }));
    closeButton.current?.focus({ preventScroll: true });
    const resize = () => setPoint(p => clamp(p));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    const ctl = new AbortController();
    void read(path, anchor, ctl.signal).then(result => {
      if (ctl.signal.aborted) return;
      if (result.path !== path || result.line < 1 || result.line > result.text.split(/\r\n|\r|\n/u).length) {
        setError("This function has no verified source location.");
      } else setSource(result);
    }).catch(e => { if (!ctl.signal.aborted) setError(fileError(e)); });
    return () => ctl.abort();
  }, [read, path, anchor]);
  const startDrag = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || !event.isPrimary || (event.target as HTMLElement).closest("button")) return;
    const rect = frame.current!.getBoundingClientRect();
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (d && d.id === event.pointerId) setPoint(clamp({ x: d.left + event.clientX - d.x, y: d.top + event.clientY - d.y }));
  };
  return createPortal(<section ref={frame} className="architecture-function-window" role="dialog"
    aria-label={`Function source: ${title}`} style={{ left: point.x, top: point.y }}
    onKeyDown={e => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
    <header className="function-window-handle" onPointerDown={startDrag} onPointerMove={move}
      onPointerUp={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}>
      <Code2 size={16} aria-hidden="true"/><strong>{title}</strong>
      <Button ref={closeButton} size="icon" variant="ghost" aria-label="Close function source" onClick={onClose}><X size={17}/></Button>
    </header>
    <p className="function-source-path">{path}{source && <span>Line {source.line}</span>}</p>
    {source ? <Suspense fallback={<p role="status">Opening code…</p>}>
      <ReadOnlyCode path={source.path} text={source.text} locate={source.line} label="Function code" />
    </Suspense> : error ? <p role="alert" className="ui-empty">{error}</p> : <p role="status" className="ui-empty">Locating declaration…</p>}
  </section>, document.body);
}
