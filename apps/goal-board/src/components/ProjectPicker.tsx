import { useEffect, useRef, useState } from "react";
import { FolderOpen, Settings } from "lucide-react";
import logoOnLight from "../assets/lazygoal/logo-on-light.svg?no-inline";
import { useProjectRegistry } from "../hooks/useProjectRegistry";
import { browserApi } from "../api";
import { startProjectFromFolder } from "../desktop-selection";
import { describeProjectFailure } from "../desktop-project-presentation";
import { PROVIDER_PRESETS } from "../provider-presets";
import { ProjectList } from "./ProjectList";
import { NewProjectDialog } from "./NewProjectDialog";
import { SettingsPage } from "./SettingsPage";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";

/** 在尚未选中项目时显示工作台，允许创建或打开登记的项目和访问设置。 */
export function ProjectPicker() {
  const registry = useProjectRegistry();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [initialPreset, setInitialPreset] = useState<string>();
  const [folderError, setFolderError] = useState<string>();
  const [choosing, setChoosing] = useState(false);
  const pending = useRef(false);
  const chooseFolder = async () => {
    if (pending.current || registry.projects === null) return;
    pending.current = true;
    setChoosing(true);
    setFolderError(undefined);
    try { await startProjectFromFolder(registry.projects); }
    catch (cause) { setFolderError(describeProjectFailure(cause)); registry.refresh(); }
    finally { pending.current = false; setChoosing(false); }
  };
  const showSettings = (preset?: string) => {
    setInitialPreset(preset);
    setSettingsOpen(true);
  };
  const firstVisit = registry.projects?.length === 0;
  const [configured, setConfigured] = useState(false);
  useEffect(() => {
    if (!firstVisit || settingsOpen) return;
    const controller = new AbortController();
    void browserApi.getSettings(controller.signal).then(settings => {
      if (!controller.signal.aborted) setConfigured(settings.providers.length > 0);
    }).catch(() => { /* 状态未知时保留所有入口，不把失败解释为已有连接。 */ });
    return () => controller.abort();
  }, [firstVisit, settingsOpen]);

  return (
    <div className="app-frame">
      <div className="windowbar">
        <img className="windowbar-logo" src={logoOnLight} alt="LazyGoal" />
        <span className="windowbar-sep" aria-hidden="true" />
        <span className="windowbar-title">Workspace</span>
      </div>
      <div className="workspace-shell project-home">
        <aside className="workspace-sidebar project-home-sidebar" aria-label="Workspace navigation">
          <div className="workspace-sidebar-content">
            <ProjectList
              selectedProjectId={null}
              projects={registry.projects}
              registryError={registry.error}
              onRefreshRegistry={registry.refresh}
              currentView="project"
            />
          </div>
          <footer className="workspace-sidebar-footer">
            <Button variant="ghost" size="sm" className="workspace-settings" onClick={() => showSettings()}>
              <Settings size={16} aria-hidden="true" /><span>Settings</span>
            </Button>
          </footer>
        </aside>
        <main className="workspace-main project-home-main">
          <section className="project-start" aria-labelledby="project-start-title">
            <h1 id="project-start-title">{firstVisit ? "Give your agent a goal" : "Open a project"}</h1>
            <p>{firstVisit
              ? "Work with an AI agent in your local repository. Give it one task, inspect its changes, and return to the same Goal later."
              : "Continue from the sidebar, or choose a folder to start a new Goal."}</p>
            {firstVisit && <ol className="project-start-steps" aria-label="Your first Goal">
              <li aria-current={configured ? undefined : "step"}>Connect a model</li>
              <li aria-current={configured ? "step" : undefined}>Open a folder</li>
              <li>Send your first Goal</li>
            </ol>}
            {firstVisit && !configured && <div className="project-start-setup">
              <label htmlFor="project-start-provider">First time here? Connect a model</label>
              <select id="project-start-provider" value="" onChange={event => {
                const value = event.target.value;
                if (value) showSettings(value === "settings" ? undefined : value);
              }}>
                <option value="">Choose a connection…</option>
                {PROVIDER_PRESETS.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
                <option value="settings">ChatGPT plan or other connection…</option>
              </select>
              <small>Already connected? Go straight to your folder.</small>
            </div>}
            <div className="project-start-actions">
              <Button type="button" disabled={choosing || registry.projects === null} onClick={() => void chooseFolder()}>
                <FolderOpen size={16} aria-hidden="true" />{choosing ? "Opening…" : "Open project folder…"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setCreating(true)}>New project…</Button>
            </div>
            {firstVisit && <p className="project-start-example">Try: “Find the command that runs this project’s tests. Don’t change any files.”</p>}
            {folderError && <p role="alert" className="project-picker-error">{folderError}</p>}
          </section>
          <NewProjectDialog open={creating} onOpenChange={setCreating} />
        </main>
      </div>
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="settings-dialog" aria-describedby={undefined}>
          <DialogTitle className="settings-dialog-title">Settings</DialogTitle>
          <SettingsPage onClose={() => setSettingsOpen(false)} initialPresetId={initialPreset}
            onFirstConnectionSaved={initialPreset === undefined ? undefined : () => {
              setSettingsOpen(false);
              void chooseFolder();
            }} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
