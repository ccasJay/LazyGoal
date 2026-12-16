import { createContext, useLayoutEffect, useRef, useState } from "react";
import { decodeArchitectureCitation, type BrowserTextAttachment } from "../../../packages/web-contracts/src/index";
import { draftTextDigest } from "./control/draft-start";
import type { FilesScope } from "./files/files-context";

export type DraftAttachment = {
  readonly input: BrowserTextAttachment;
  /** 项目文件预览只保存在内存，不随控制命令重复传输。 */
  readonly preview: string;
  /** 图引用的显示标签；真正的名称和事实在发送时由服务端重建。 */
  readonly label?: string;
};

export type SelectedCode = Pick<Extract<BrowserTextAttachment, { kind: "selection" }>, "text" | "startLine" | "endLine">;
const maxBytes = 32 * 1024;
const countError = "Use up to four attachments per message.";
const sizeError = "Attachments exceed 32 KiB in total. Select a smaller excerpt.";
const formatError = "Only UTF-8 text files are supported.";
const encoder = new TextEncoder();

function validateText(name: string, text: string) {
  if (!name.trim() || encoder.encode(name).length > 255 || /[\\/:\p{Cc}]/u.test(name)) {
    throw new Error("Use a shorter, plain file name.");
  }
  if (!text.trim()) throw new Error("This attachment has no text.");
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/u.test(text) || /^(?:%PDF-|GIF8[79]a)/u.test(text) || /\.(?:png|jpe?g|gif|webp|pdf|docx?|xlsx?|pptx?|zip|gz|tar|mp[34])$/iu.test(name)) {
    throw new Error(formatError);
  }
  if (/^\.env(?:[.-]|$)/iu.test(name) || /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/u.test(text)) {
    throw new Error("Protected files and private keys cannot be attached.");
  }
}

/** 读取前先检查本地字节上限；多选中的任一文件失败则整批不加入草稿。 */
export async function importTextFiles(files: File[]): Promise<DraftAttachment[]> {
  if (files.length > 4) throw new Error(countError);
  if (files.reduce((bytes, file) => bytes + file.size, 0) > maxBytes) throw new Error(sizeError);
  return Promise.all(files.map(async file => {
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
    } catch {
      throw new Error("Could not read this file as UTF-8 text.");
    }
    return { input: { kind: "upload" as const, name: file.name, text }, preview: text };
  }));
}

export function addAttachments(current: readonly DraftAttachment[], added: readonly DraftAttachment[]) {
  if (current.length + added.length > 4) throw new Error(countError);
  if (current.length + added.length !== 1 && [...current, ...added].some(item => item.input.kind === "architecture-implementation")) {
    throw new Error("Send the implementation confirmation by itself.");
  }
  for (const { input, preview } of added) {
    if (input.kind === "architecture-implementation") continue;
    if (input.kind === "architecture") {
      if (!decodeArchitectureCitation(input.reference)) throw new Error("This architecture reference is unavailable.");
      continue;
    }
    if (input.kind !== "upload" && input.path.length > 1024) throw new Error("The file path is too long.");
    validateText(input.kind === "workspace-file" ? input.path.split("/").pop()! : input.name, preview);
  }
  const next = [...current, ...added];
  if (next.reduce((bytes, file) => bytes + encoder.encode(file.preview).length, 0) > maxBytes) throw new Error(sizeError);
  return next;
}

/** 工作区共用一次导入操作；切换 Goal 或失去续接资格后忽略迟到的文件内容。 */
export function useTextAttachments(
  key: string | null,
  scope: FilesScope | null,
  editable: boolean,
  items: readonly DraftAttachment[],
  setItems: (attachments: readonly DraftAttachment[]) => void,
  revealChat: () => void,
) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    setError(undefined);
    setLoading(false);
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [key, editable]);
  const add = async (read: (signal: AbortSignal) => Promise<DraftAttachment[]>) => {
    if (!editable || pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setLoading(true);
    setError(undefined);
    try {
      const added = await read(request.signal);
      if (!request.signal.aborted) setItems(addAttachments(items, added));
    } catch (cause) {
      if (!request.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not attach the file.");
    } finally {
      if (!request.signal.aborted) {
        pending.current = null;
        setLoading(false);
      }
    }
  };
  return {
    items, editable, loading, error, scope,
    remove(item: DraftAttachment) {
      if (!pending.current) setItems(items.filter(other => other !== item));
      setError(undefined);
    },
    clearError: () => setError(undefined),
    importFiles: (files: File[]) => add(() => importTextFiles(files)),
    attachProjectFile(path: string) {
      if (!scope) return;
      revealChat();
      void add(async signal => {
        const { browserApi } = await import("./api");
        const { fileError } = await import("./files/file-errors");
        const result = await browserApi.goalFileText(scope.projectId, scope.goalId, path, signal)
          .catch(cause => { throw new Error(fileError(cause)); });
        if (result.path !== path) throw new Error("Could not confirm the selected file.");
        const digest = await draftTextDigest(result.text);
        return [{ input: { kind: "workspace-file", path, digest }, preview: result.text }];
      });
    },
    attachArchitecture(reference: string, label: string, preview: string, propose?: true) {
      if (!scope) return;
      if (propose && items.some(item => item.input.kind !== "architecture")) {
        setError("Remove non-architecture attachments before drafting a proposal.");
        return;
      }
      revealChat();
      void add(async () => [{ input: { kind: "architecture", reference, ...(propose === true ? { propose } : {}) }, label, preview }]);
    },
    attachArchitectureImplementation(runId: string, sequence: number, title: string, preview: string) {
      if (!scope) return;
      revealChat();
      void add(async () => [{ input: { kind: "architecture-implementation", runId, sequence }, label: title, preview }]);
    },
    attachSelection(path: string, selection?: SelectedCode) {
      if (!scope) return;
      revealChat();
      void add(async () => {
        if (!selection) throw new Error("Select code in the editor first.");
        const name = path.split("/").pop()!;
        return [{ input: { kind: "selection", name, path, ...selection }, preview: selection.text }];
      });
    },
  };
}

export const TextAttachments = createContext<ReturnType<typeof useTextAttachments> | null>(null);
