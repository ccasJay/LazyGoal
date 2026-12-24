import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { FolderOpen, Settings } from "lucide-react";
import logoOnLight from "../assets/lazygoal/logo-on-light.svg?no-inline";
import logoOnDark from "../assets/lazygoal/logo-on-dark.svg?no-inline";
import { readConnectionState, selectWorkspaceForConnection, subscribeConnectionState } from "../api-connection";
import { readThemePreference } from "../theme-preferences";
import { NewProjectDialog } from "../components/NewProjectDialog";
import { SettingsPage } from "../components/SettingsPage";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../components/ui/dialog";
import { NativeSelect, NativeSelectOption } from "../components/ui/native-select";
import { describeProjectFailure, folderSetupAction } from "../desktop-project-presentation";
import { registerAndSelectFolder, readLastProjectId, rememberLastProject } from "../desktop-selection";
import { useProjectRegistry, refreshProjectRegistry } from "../hooks/useProjectRegistry";
import type { createAssistantDrafts } from "./assistant-drafts";
import { EnvironmentDesk } from "./EnvironmentDesk";
import { EnvironmentFolders } from "./EnvironmentFolders";

/** Assistant 是已连接桌面窗口的工作入口。项目与模型设置不启动旧 Goal 会话。 */
export function AssistantWorkspace({ drafts }: { drafts: ReturnType<typeof createAssistantDrafts> }) {
  const registry = useProjectRegistry();
  const { connection, selectedWorkspaceId } = useSyncExternalStore(
    subscribeConnectionState, readConnectionState, readConnectionState,
  );
  const projects = registry.projects ?? [];
  const current = projects.find(project => project.projectId === selectedWorkspaceId);
  const [creating, setCreating] = useState(false);
  const [settings, setSettings] = useState(false);
  const [folders, setFolders] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string>();
  const busy = useRef(false);
  const autoSelected = useRef(false);

  function select(projectId: string) {
    if (connection && selectWorkspaceForConnection(connection, projectId)) rememberLastProject(projectId);
  }

  useEffect(() => {
    if (!registry.projects || autoSelected.current) return;
    autoSelected.current = true;
    if (selectedWorkspaceId !== null) return;
    const last = registry.projects.find(project => project.projectId === readLastProjectId());
    const first = last ?? registry.projects[0];
    if (first && connection && selectWorkspaceForConnection(connection, first.projectId)) {
      rememberLastProject(first.projectId);
    }
  }, [connection, registry.projects, selectedWorkspaceId]);

  async function openFolder() {
    if (busy.current || !connection || registry.projects === null) return;
    busy.current = true;
    setChoosing(true);
    setError(undefined);
    try {
      await registerAndSelectFolder(projects);
      refreshProjectRegistry();
    } catch (cause) {
      setError(describeProjectFailure(cause));
      registry.refresh();
    } finally {
      busy.current = false;
      setChoosing(false);
    }
  }

  return <div className="app-frame assistant-workspace">
    <header className="windowbar">
      <img className="windowbar-logo" src={readThemePreference() === "night" ? logoOnDark : logoOnLight} alt="LazyGoal" />
      <span className="windowbar-sep" aria-hidden="true" />
      <h1>Assistant</h1>
      <div className="assistant-header-actions">
        <Button variant="ghost" size="sm" onClick={() => setSettings(true)}>
          <Settings size={16} aria-hidden="true" />Settings
        </Button>
      </div>
    </header>
    <main className="assistant-main">
      <div className="assistant-environment">
        <label>Environment
          <NativeSelect aria-label="Environment" value={current?.projectId ?? ""} onChange={e => select(e.target.value)}>
            {!current && <NativeSelectOption value="" disabled>Select environment</NativeSelectOption>}
            {projects.map(project => <NativeSelectOption key={project.projectId} value={project.projectId}>{project.name}</NativeSelectOption>)}
          </NativeSelect>
        </label>
        <div className="assistant-environment-actions">
          <Button size="sm" variant="outline" disabled={choosing || registry.projects === null} onClick={() => void openFolder()}>
            <FolderOpen size={16} aria-hidden="true" />{choosing ? "Choosing…" : "Open folder…"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setCreating(true)}>New project…</Button>
          {current && <Button size="sm" variant="outline" onClick={() => setFolders(true)}>Folders</Button>}
        </div>
      </div>
      {(registry.error || error) && <p className="ui-feedback" role="alert">{error ?? registry.error}
        <Button variant="ghost" size="sm" onClick={registry.refresh}>Reload</Button>
      </p>}
      {current ? <>
        {folderSetupAction(current) && <p className="ui-feedback" role="status">
          Main folder required.
          <Button size="sm" variant="outline" onClick={() => setFolders(true)}>Manage folders</Button>
        </p>}
        <EnvironmentDesk key={current.projectId} id={current.projectId} canSubmit={folderSetupAction(current) === null} drafts={drafts} />
      </> : <div className="ui-empty assistant-empty" role="status">
        {registry.projects === null ? "Loading environments…" : "Open a folder or create a project"}
      </div>}
    </main>
    <NewProjectDialog open={creating} onOpenChange={open => {
      setCreating(open);
      if (!open) registry.refresh();
    }} />
    <Dialog open={settings} onOpenChange={setSettings}>
      <DialogContent className="settings-dialog" aria-describedby={undefined}>
        <DialogTitle className="settings-dialog-title">Settings</DialogTitle>
        <SettingsPage onClose={() => setSettings(false)} />
      </DialogContent>
    </Dialog>
    <Dialog open={folders && current !== undefined} onOpenChange={setFolders}>
      <DialogContent className="max-h-[85vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogTitle>Environment folders</DialogTitle>
        {current && <EnvironmentFolders key={current.projectId} project={current} />}
      </DialogContent>
    </Dialog>
  </div>;
}
