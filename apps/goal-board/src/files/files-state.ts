/** 文件布局只依赖 Goal 内容区宽度，不以原生窗口宽度代替。 */
export function fileLayoutForWidth(width: number): "wide" | "medium" | "narrow" {
  return width >= 1050 ? "wide" : width >= 700 ? "medium" : "narrow";
}

/** 使用最后一个路径段的扩展名；无扩展名的文件和点文件不猜测语言。 */
export function fileExtension(path: string): string {
  const dot = path.lastIndexOf(".");
  return dot > path.lastIndexOf("/") + 1 ? path.slice(dot + 1).toLowerCase() : "";
}

export function isMarkdownPath(path: string): boolean {
  const extension = fileExtension(path);
  return extension === "md" || extension === "markdown";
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
