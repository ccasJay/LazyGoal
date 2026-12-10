import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";

import type {
  BrowserArchitectureDependency,
  BrowserArchitectureReferencePreview,
} from "../../../../packages/web-contracts/src/index";
import { BrowserApiError } from "../api";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../components/ui/dialog";

type ReferenceState =
  | { readonly kind: "idle" }
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly preview: BrowserArchitectureReferencePreview }
  | { readonly kind: "error"; readonly code: string };

/** 一条文件依赖；导入方路径可打开只读源码预览。 */
export interface ArchitectureFilePairProps {
  /** 原始文件依赖对。 */
  readonly file: BrowserArchitectureDependency;
  /** 读取当前 Goal 执行目录中该依赖的源码预览。 */
  readonly readReference: (
    from: string,
    to: string,
    signal?: AbortSignal,
    kind?: BrowserArchitectureDependency["kind"],
  ) => Promise<BrowserArchitectureReferencePreview>;
}

/**
 * 显示一条文件依赖，并允许从导入方、调用方或声明方打开只读源码片段。
 *
 * @remarks
 * 预览只在打开时读取一次，关闭或卸载会中止尚未完成的请求。标题按边类型区分：
 * Tauri 调用为 **Call source**，Rust 模块声明为 **Module source**，Rust `use` 为
 * **Use source**，trait 实现为 **Implementation source**，其余为 **Import source**。
 * 对话框关闭后焦点回到导入方按钮；画布层级、选择与缩放不受影响。
 *
 * @example
 * ```tsx
 * <ArchitectureFilePair file={dependency} readReference={api.readReference} />
 * ```
 */
export function ArchitectureFilePair({ file, readReference }: ArchitectureFilePairProps) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ReferenceState>({ kind: "idle" });
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setState({ kind: "loading" });
    readReference(
      file.from,
      file.to,
      controller.signal,
      file.kind,
    ).then(
      (preview) => {
        if (controller.signal.aborted) return;
        setState({ kind: "ready", preview });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: "error",
          code: error instanceof BrowserApiError ? error.code : "request_failed",
        });
      },
    );
    return () => controller.abort();
  }, [file.from, file.to, file.kind, open, readReference]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="architecture-detail-file"
        title={`Preview ${file.from}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <code>{file.from}</code>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="architecture-reference-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{referenceTitle(file.kind)}</DialogTitle>
            <DialogDescription className="architecture-reference-paths">
              <code>{file.from}</code>
              <ArrowRight size={12} aria-hidden="true" />
              <code>{file.to}</code>
            </DialogDescription>
          </DialogHeader>

          {state.kind === "loading" && (
            <p className="architecture-reference-status" role="status">Reading source.</p>
          )}
          {state.kind === "error" && (
            <p className="architecture-reference-status architecture-reference-error" role="alert">
              {referenceErrorMessage(state.code)}
            </p>
          )}
          {state.kind === "ready" && (
            <>
              <p className="architecture-reference-line">Line {state.preview.referenceLine}</p>
              <pre className="architecture-reference-code" data-selection-content tabIndex={-1}>
                <code>
                  {state.preview.lines.map((line, index) => {
                    const lineNumber = state.preview.startLine + index;
                    const highlighted = lineNumber === state.preview.referenceLine;
                    return (
                      <span
                        key={lineNumber}
                        className="architecture-reference-code-line"
                        data-highlighted={highlighted ? "true" : undefined}
                        aria-current={highlighted ? "true" : undefined}
                      >
                        <span className="architecture-reference-code-number" aria-hidden="true">
                          {lineNumber}
                        </span>
                        <span className="architecture-reference-code-text">{line}</span>
                      </span>
                    );
                  })}
                </code>
              </pre>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function referenceTitle(kind: BrowserArchitectureDependency["kind"]): string {
  if (kind === "tauri-command") return "Call source";
  if (kind === "rust-module") return "Module source";
  if (kind === "rust-use") return "Use source";
  if (kind === "rust-implements") return "Implementation source";
  return "Import source";
}

function referenceErrorMessage(code: string): string {
  return code === "reference_not_found"
    ? "This reference is no longer in the source file. Refresh the architecture and select the connection again."
    : "The source preview is unavailable.";
}
