import type { DraftAttachment } from "./text-attachments";
import type { BrowserSkillSelection } from "../../../packages/web-contracts/src/index";
import { skillTaskText } from "./composer-skills";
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
  const entries = new Map<string, { readonly text: string; readonly skill?: BrowserSkillSelection | null; readonly attachments?: readonly DraftAttachment[] }>();
  const listeners = new Set<() => void>();
  const key = (projectId: string, goalId: string) => JSON.stringify([projectId, goalId]);
  const read = (projectId: string, goalId: string) => entries.get(key(projectId, goalId));
  const notify = () => { for (const listener of listeners) listener(); };
  function attach(projectId: string, goalId: string, attachments: readonly DraftAttachment[]) {
    const record = read(projectId, goalId);
    const id = key(projectId, goalId);
    if (!attachments.length && !record?.text && record?.skill === undefined) entries.delete(id);
    else entries.set(id, { text: "", ...record, attachments });
    notify();
  }

  return {
    read,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    update(projectId: string, goalId: string, update: SetStateAction<string>) {
      const record = read(projectId, goalId);
      const text = record?.text ?? "";
      const next = typeof update === "function" ? update(text) : update;
      if (next === text) return;
      const id = key(projectId, goalId);
      if (next === "" && record?.skill === undefined && !record?.attachments?.length) entries.delete(id);
      else entries.set(id, { ...record, text: next });
      notify();
    },
    selectSkill(projectId: string, goalId: string, skill: BrowserSkillSelection | null | undefined, removePrefixThrough?: number) {
      const record = read(projectId, goalId);
      const text = record?.text ?? "";
      const nextText = removePrefixThrough === undefined ? text : skillTaskText(text, removePrefixThrough);
      const id = key(projectId, goalId);
      if (nextText === "" && skill === undefined && !record?.attachments?.length) entries.delete(id);
      else entries.set(id, { text: nextText, ...(record?.attachments ? { attachments: record.attachments } : {}), ...(skill === undefined ? {} : { skill }) });
      notify();
    },
    attach,
    discard(projectId: string, goalId: string) {
      if (entries.delete(key(projectId, goalId))) notify();
    },
    clearSubmitted(projectId: string, goalId: string, submitted: ReturnType<typeof read>, includedSkill = true) {
      const current = read(projectId, goalId);
      if (submitted?.attachments?.length && current !== submitted && current?.attachments === submitted.attachments) {
        attach(projectId, goalId, []);
      }
      if (submitted !== undefined && current === submitted) {
        const id = key(projectId, goalId);
        if (!includedSkill && submitted.skill !== undefined) entries.set(id, { text: "", skill: submitted.skill });
        else entries.delete(id);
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
  const clearSubmitted = (includedSkill = true) => {
    if (goalId !== null) drafts.clearSubmitted(projectId, goalId, record, includedSkill);
  };
  const selectSkill = (skill: BrowserSkillSelection | null | undefined, removePrefixThrough?: number) => {
    if (goalId !== null) drafts.selectSkill(projectId, goalId, skill, removePrefixThrough);
  };
  const setAttachments = (attachments: readonly DraftAttachment[]) => {
    if (goalId !== null) drafts.attach(projectId, goalId, attachments);
  };
  return { text: record?.text ?? "", skill: record?.skill, attachments: record?.attachments ?? [], setAttachments, update, selectSkill, clearSubmitted };
}
