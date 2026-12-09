import type { BrowserGoalFileEditor } from "../../../../packages/web-contracts/src/index";

/** 草稿持有原始已授权文本和签发版本；CodeMirror 内部使用 LF。 */
export type FileEditorDraft = {
  readonly base: string; readonly text: string; readonly separator: string;
  readonly version: string; readonly hasPrevious: boolean; readonly generation: number;
};

const editorText = (text: string) => text.replace(/\r\n?/gu, "\n");
const separatorOf = (text: string) => text.match(/\r\n|\r|\n/u)?.[0] ?? "\n";
type Source = Pick<BrowserGoalFileEditor, "text" | "version" | "hasPrevious">;
const fromSource = (source: Source): FileEditorDraft => ({ base: source.text, text: editorText(source.text),
  separator: separatorOf(source.text), version: source.version, hasPrevious: source.hasPrevious, generation: 0 });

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
  const listeners = new Set<() => void>();
  const saving = new Set<string>();
  const key = (scope: string, path: string) => JSON.stringify([scope, path]);
  const read = (scope: string, path: string) => drafts.get(key(scope, path));
  const keep = (id: string, record: FileEditorDraft) => { drafts.set(id, record); notify(); };
  const notify = () => { for (const listener of listeners) listener(); };
  return {
    read,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    start(scope: string, path: string, source: Source) {
      const id = key(scope, path);
      if (!drafts.has(id)) keep(id, fromSource(source));
    },
    change(scope: string, path: string, text: string) {
      const id = key(scope, path);
      const draft = drafts.get(id);
      if (draft !== undefined && text !== draft.text) keep(id, { ...draft, text });
    },
    isSaving: (scope: string, path: string) => saving.has(key(scope, path)),
    beginSave(scope: string, path: string) {
      const id = key(scope, path);
      if (saving.has(id)) return undefined;
      saving.add(id);
      return () => { saving.delete(id); };
    },
    acceptSave(scope: string, path: string, submitted: FileEditorDraft, source: Source) {
      const id = key(scope, path);
      const draft = drafts.get(id);
      if (draft === undefined || draft.version !== submitted.version || draft.generation !== submitted.generation) return;
      keep(id, { ...fromSource(source), text: draft.text, generation: draft.generation });
    },
    loadPrevious(scope: string, path: string, checked: FileEditorDraft, text: string) {
      const id = key(scope, path);
      const draft = drafts.get(id);
      if (draft !== checked || isDirtyFileDraft(draft)) return false;
      keep(id, { ...draft, text: editorText(text), separator: separatorOf(text), generation: draft.generation + 1 });
      return true;
    },
    discard(scope: string, path: string) {
      if (drafts.delete(key(scope, path))) notify();
    },
    hasUnsavedChanges: () => [...drafts.values()].some(isDirtyFileDraft),
  };
}
