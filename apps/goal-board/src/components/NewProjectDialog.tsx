import { useEffect, useRef, useState } from "react";
import { createAndSelectProject } from "../desktop-selection";
import { describeProjectFailure } from "../desktop-project-presentation";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";

/** 项目名称允许的最大字符数。 */
const MAX_PROJECT_NAME_LENGTH = 72;

/** 新建项目对话框的开关。 */
export interface NewProjectDialogProps {
  /** 是否显示对话框。 */
  readonly open: boolean;
  /** 对话框请求关闭时调用；确认创建并成功切换项目后也会调用。 */
  readonly onOpenChange: (open: boolean) => void;
}

/**
 * 让用户输入名称并创建一个尚无目录的项目。
 *
 * @remarks
 * 名称去掉首尾空白后必须为 1 到 72 个字符。创建成功后项目立即成为当前项目并显示项目
 * 概览，由用户继续添加目录与设置主目录；创建失败在对话框内报告原因并保留输入。每次打开
 * 都从空名称开始，取消不保存草稿。
 *
 * @example
 * ```tsx
 * <NewProjectDialog open={creating} onOpenChange={setCreating} />
 * ```
 */
export function NewProjectDialog({ open, onOpenChange }: NewProjectDialogProps) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const valid = name.trim().length > 0 && name.trim().length <= MAX_PROJECT_NAME_LENGTH;

  useEffect(() => {
    if (!open) return;
    setName("");
    setBusy(false);
    setError(null);
  }, [open]);

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await createAndSelectProject(name.trim());
      onOpenChange(false);
    } catch (cause) {
      setError(describeProjectFailure(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="new-project-dialog" aria-describedby={undefined} onOpenAutoFocus={event => {
        event.preventDefault();
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        input.current?.focus();
      }} onCloseAutoFocus={event => {
        event.preventDefault();
        if (opener.current?.isConnected) opener.current.focus();
      }}>
        <form onSubmit={event => { event.preventDefault(); void submit(); }}>
          <DialogTitle>New project</DialogTitle>
          <label className="new-project-field">
            <span>Project name</span>
            <Input
              ref={input}
              className="new-project-input"
              value={name}
              maxLength={MAX_PROJECT_NAME_LENGTH}
              aria-invalid={error === null ? undefined : true}
              onChange={event => setName(event.target.value)}
            />
          </label>
          {error !== null && <p className="new-project-error" role="alert">{error}</p>}
          <div className="new-project-actions">
            <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" size="sm" disabled={!valid || busy}>
              {busy ? "Creating project…" : "Create project"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
