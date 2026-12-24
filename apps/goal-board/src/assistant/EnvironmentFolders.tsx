import React, { useRef, useState } from "react";
import { addProjectFolder, removeProjectFolder, setMainFolder, type DesktopRegisteredProject, type DesktopProjectFolder } from "../desktop-projects";
import { chooseProjectDirectory } from "../desktop-selection";
import { readConnection } from "../api-connection";
import { describeProjectFailure } from "../desktop-project-presentation";
import { refreshProjectRegistry } from "../hooks/useProjectRegistry";
import { Button } from "../components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../components/ui/alert-dialog";

/** 目录管理使用项目登记表，移除挂载不删除仓库或 Goal 历史。 */
export function EnvironmentFolders({ project }: { project: DesktopRegisteredProject }) {
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState<string>();
  const [removing, setRemoving] = useState<DesktopProjectFolder>();
  async function change(action: () => Promise<unknown>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await action();
      refreshProjectRegistry();
    } catch (cause) {
      setError(describeProjectFailure(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <section className="grid gap-3" aria-busy={busy}>
    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void change(async () => {
      const connection = readConnection();
      const directory = await chooseProjectDirectory();
      if (directory !== null && readConnection() === connection) await addProjectFolder(project.projectId, directory);
    })}>Add folder…</Button>
    {error && <p className="ui-feedback" role="alert">{error}</p>}
    {project.folders.map(folder => <div className="assistant-folder" key={folder.folderId}>
      <code>{folder.path}</code>
      <div className="assistant-folder-actions">
        {folder.folderId === project.mainFolderId && <span>Main</span>}
        {folder.missing && <span>Missing</span>}
        {!folder.missing && folder.folderId !== project.mainFolderId &&
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void change(() => setMainFolder(project.projectId, folder.folderId))}>Set as main</Button>}
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving(folder)}>Remove</Button>
      </div>
    </div>)}
    <AlertDialog open={removing !== undefined} onOpenChange={open => { if (!open) setRemoving(undefined); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove folder?</AlertDialogTitle>
          <AlertDialogDescription>{removing?.path}<br />Goal history and repository files are retained.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => {
            const folder = removing;
            setRemoving(undefined);
            if (folder) void change(() => removeProjectFolder(project.projectId, folder.folderId));
          }}>Remove folder</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}
