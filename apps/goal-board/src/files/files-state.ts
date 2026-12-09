/** 文件布局只依赖 Goal 内容区宽度，不以原生窗口宽度代替。 */
export function fileLayoutForWidth(width: number): "wide" | "medium" | "narrow" {
  return width >= 1050 ? "wide" : width >= 700 ? "medium" : "narrow";
}

/** 历史是指定 Run 的已提交读取结果；它从不因磁盘变化而替换。 */
export type RecordedCode = {
  path: string; text: string; startLine: number; endLine: number; requestedStart?: number; requestedEnd?: number;
  continuation: boolean; eof: boolean; truncated: boolean; goalId: string; runId: string; actionId: string;
  eventId: string; sequence: number; watermark: number;
};

export type FileTarget =
  | { kind: "browse" }
  | { kind: "current"; path: string; line?: number; record?: RecordedCode }
  | { kind: "function"; path: string; anchor: string; title: string }
  | { kind: "record"; record: RecordedCode };

/** 根据冻结执行根解析记录路径；未知或根外绝对路径不提供当前文件跳转。 */
export function currentRelativePath(path: string, root: string | undefined): string | undefined {
  if (!root || !path || path.includes("\\") || path.includes("\0")) return undefined;
  const prefix = root.endsWith("/") ? root : root + "/";
  const relative = path.startsWith("/") ? path.startsWith(prefix) ? path.slice(prefix.length) : undefined : path;
  if (!relative || relative.split("/").some(part => !part || part === "." || part === "..")) return undefined;
  return relative;
}

/** 行尾换行属于记录正文；编辑器产生的最后一个空行不能冒充下一行已提交的源码。 */
export function sourceLineNumber(editorLine: number, firstLine: number, lastRecordedLine?: number): string {
  const original = firstLine + editorLine - 1;
  return lastRecordedLine !== undefined && original > lastRecordedLine ? "" : String(original);
}

type CurrentFileChoice = Pick<Extract<FileTarget, { kind: "current" }>, "kind" | "path" | "line">;

/**
 * 在同一次宿主连接中保留用户主动打开的文件位置，不缓存正文、审计记录或函数签名。
 *
 * @example
 * ```ts
 * const memory = createDockFileMemory();
 * memory.remember("host+project+goal+root", { kind: "current", path: "src/index.ts", line: 2 });
 * ```
 */
export function createDockFileMemory() {
  const byScope = new Map<string, CurrentFileChoice>();
  return {
    read: (scope: string): CurrentFileChoice | undefined => byScope.get(scope),
    remember(scope: string, target: FileTarget): void {
      byScope.delete(scope);
      if (target.kind !== "current" || currentRelativePath(target.path, "/") !== target.path) return;
      byScope.set(scope, { kind: "current", path: target.path, ...(target.line === undefined ? {} : { line: target.line }) });
      if (byScope.size > 24) {
        const oldest = byScope.keys().next();
        if (!oldest.done) byScope.delete(oldest.value);
      }
    },
  };
}
