import type { BrowserGoalFileEditor } from "../../../../packages/web-contracts/src/index";
import type { StateEffect } from "@codemirror/state";

type SaveState = { readonly kind: "saving" | "saved" }
  | { readonly kind: "failed"; readonly message: string };

/** 草稿持有原始已授权文本和签发版本；CodeMirror 内部使用 LF。 */
export type FileEditorDraft = {
  readonly base: string; readonly text: string; readonly separator: string;
  readonly version: string; readonly hasPrevious: boolean; readonly generation: number;
  readonly save?: SaveState;
};

/** 只在窗口内记住同一草稿的编辑历史、光标和滚动位置。 */
export type FileDraftView = { readonly state: unknown; readonly scroll: StateEffect<unknown> };

const editorText = (text: string) => text.replace(/\r\n?/gu, "\n");
const separatorOf = (text: string) => text.match(/\r\n|\r|\n/u)?.[0] ?? "\n";
type Source = Pick<BrowserGoalFileEditor, "text" | "version" | "hasPrevious">;
const fromSource = (source: Source, generation: number): FileEditorDraft => ({ base: source.text, text: editorText(source.text),
  separator: separatorOf(source.text), version: source.version, hasPrevious: source.hasPrevious, generation });

export function fileDraftText(draft: FileEditorDraft): string {
  return draft.separator === "\n" ? draft.text : draft.text.replaceAll("\n", draft.separator);
}

export function isDirtyFileDraft(draft: FileEditorDraft | undefined): boolean {
  return draft !== undefined && draft.base !== fileDraftText(draft);
}

/**
 * 在同一窗口跨项目保留尚未写盘的代码；读取键必须来自原宿主、项目、Goal 与授权根。
 * 版本和正文不进入标签记忆、Cookie 或磁盘。请求回执不能清除提交之后产生的编辑。
 */
export function createFileEditorDrafts() {
  const drafts = new Map<string, FileEditorDraft>();
  const views = new Map<string, { generation: number; text: string; view: FileDraftView }>();
  const listeners = new Set<() => void>();
  let generation = 0;
  const key = (scope: string, path: string) => JSON.stringify([scope, path]);
  const read = (scope: string, path: string) => drafts.get(key(scope, path));
  const keep = (id: string, record: FileEditorDraft) => { drafts.set(id, record); notify(); };
  const notify = () => { for (const listener of listeners) listener(); };
  const pendingSave = (id: string, submitted: FileEditorDraft) => {
    const draft = drafts.get(id);
    return draft?.save?.kind === "saving" && draft.version === submitted.version && draft.generation === submitted.generation ? draft : undefined;
  };
  return {
    read,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    start(scope: string, path: string, source: Source) {
      const id = key(scope, path);
      if (!drafts.has(id)) keep(id, fromSource(source, ++generation));
    },
    change(scope: string, path: string, text: string, opened?: Source) {
      const id = key(scope, path);
      const draft = drafts.get(id);
      if (draft === undefined && opened !== undefined && text !== editorText(opened.text)) {
        keep(id, { ...fromSource(opened, ++generation), text });
        return;
      }
      if (draft !== undefined && text !== draft.text) {
        keep(id, { ...draft, text, save: draft.save?.kind === "saved" ? undefined : draft.save });
      }
    },
    isSaving: (scope: string, path: string) => read(scope, path)?.save?.kind === "saving",
    beginSave(scope: string, path: string) {
      const id = key(scope, path);
      const draft = drafts.get(id);
      if (!draft || !isDirtyFileDraft(draft) || draft.save?.kind === "saving" || draft.save?.kind === "failed") return undefined;
      keep(id, { ...draft, save: { kind: "saving" } });
      return draft;
    },
    acceptSave(scope: string, path: string, submitted: FileEditorDraft, source: Source) {
      const id = key(scope, path);
      const draft = pendingSave(id, submitted);
      if (draft) keep(id, { ...fromSource(source, draft.generation), text: draft.text, save: { kind: "saved" } });
    },
    failSave(scope: string, path: string, submitted: FileEditorDraft, message: string) {
      const id = key(scope, path);
      const draft = pendingSave(id, submitted);
      if (draft) keep(id, { ...draft, save: { kind: "failed", message } });
    },
    /** 仅在没有未保存改动时接受磁盘基线，不把外部文本记成一次本地编辑。 */
    adoptCleanDisk(scope: string, path: string, source: Source | undefined) {
      const id = key(scope, path);
      const draft = drafts.get(id);
      if (!draft || isDirtyFileDraft(draft) || draft.save?.kind === "saving" || draft.save?.kind === "failed") return;
      if (source === undefined) {
        views.delete(id);
        drafts.delete(id);
        notify();
      } else if (draft.version !== source.version) {
        keep(id, fromSource(source, draft.generation));
      }
    },
    confirmDisk(scope: string, path: string, version: string, viewGeneration: number) {
      const id = key(scope, path);
      const draft = drafts.get(id);
      if (draft?.save?.kind === "failed" && draft.version === version && draft.generation === viewGeneration) {
        keep(id, { ...draft, save: undefined });
      }
    },
    readView(scope: string, path: string, expectedGeneration: number) {
      const id = key(scope, path);
      const draft = drafts.get(id);
      const saved = views.get(id);
      return draft?.generation === expectedGeneration && saved?.generation === expectedGeneration && saved.text === draft.text ? saved.view : undefined;
    },
    rememberView(scope: string, path: string, expectedGeneration: number, text: string, view: FileDraftView) {
      const id = key(scope, path);
      const draft = drafts.get(id);
      if (draft?.generation === expectedGeneration && draft.text === text) views.set(id, { generation: expectedGeneration, text, view });
    },
    loadPrevious(scope: string, path: string, checked: FileEditorDraft, text: string) {
      const id = key(scope, path);
      const draft = drafts.get(id);
      if (draft !== checked || isDirtyFileDraft(draft) || draft.save?.kind === "saving" || draft.save?.kind === "failed") return false;
      views.delete(id);
      keep(id, { ...draft, text: editorText(text), separator: separatorOf(text), generation: ++generation, save: undefined });
      return true;
    },
    discard(scope: string, path: string) {
      const id = key(scope, path);
      if (drafts.get(id)?.save?.kind === "saving") return;
      views.delete(id);
      if (drafts.delete(id)) notify();
    },
    hasUnsavedChanges: () => [...drafts.values()].some(draft => draft.save?.kind === "saving" || isDirtyFileDraft(draft)),
  };
}
