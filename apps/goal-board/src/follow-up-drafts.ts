import { useCallback, useSyncExternalStore, type SetStateAction } from "react";

/**
 * 保存同一应用窗口内、按项目与 Goal 区分的未发送跟进消息。
 *
 * @remarks
 * 切换项目和视图不丢弃草稿；重新加载窗口或重启应用会清空。不向磁盘或后端写入。
 * 每次实质编辑生成新记录，旧发送成功不能清除其后产生的文字，即使文字改回原样。
 *
 * @example
 * ```ts
 * const drafts = createFollowUpDrafts();
 * drafts.update("project-1", "goal-1", "Next question");
 * ```
 */
export function createFollowUpDrafts() {
  const entries = new Map<string, { readonly text: string }>();
  const listeners = new Set<() => void>();
  const key = (projectId: string, goalId: string) => JSON.stringify([projectId, goalId]);
  const read = (projectId: string, goalId: string) => entries.get(key(projectId, goalId));
  const notify = () => { for (const listener of listeners) listener(); };

  return {
    read,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    update(projectId: string, goalId: string, update: SetStateAction<string>) {
      const current = read(projectId, goalId)?.text ?? "";
      const next = typeof update === "function" ? update(current) : update;
      if (next === current) return;
      const id = key(projectId, goalId);
      if (next === "") entries.delete(id);
      else entries.set(id, { text: next });
      notify();
    },
    clearSubmitted(projectId: string, goalId: string, submitted: ReturnType<typeof read>) {
      if (submitted !== undefined && read(projectId, goalId) === submitted) {
        entries.delete(key(projectId, goalId));
        notify();
      }
    },
  };
}

/** 订阅当前 Goal 草稿，提交完成时只清除发起提交的版本。 */
export function useFollowUpDraft(drafts: ReturnType<typeof createFollowUpDrafts>, projectId: string, goalId: string | null) {
  const record = useSyncExternalStore(drafts.subscribe, () => goalId === null ? undefined : drafts.read(projectId, goalId));
  const update = useCallback((next: SetStateAction<string>) => {
    if (goalId !== null) drafts.update(projectId, goalId, next);
  }, [drafts, projectId, goalId]);
  const clearSubmitted = () => {
    if (goalId !== null) drafts.clearSubmitted(projectId, goalId, record);
  };
  return { text: record?.text ?? "", update, clearSubmitted };
}
