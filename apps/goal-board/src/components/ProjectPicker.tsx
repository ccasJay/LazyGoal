import { useState } from "react";
import { Settings } from "lucide-react";
import logoOnLight from "../assets/lazygoal/logo-on-light.svg?no-inline";
import { useProjectRegistry } from "../hooks/useProjectRegistry";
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
            <Button variant="ghost" size="sm" className="workspace-settings" onClick={() => setSettingsOpen(true)}>
              <Settings size={16} aria-hidden="true" /><span>Settings</span>
            </Button>
          </footer>
        </aside>
        <main className="workspace-main project-home-main">
          <h1>Open a project</h1>
          <p>Choose a project in the sidebar, or create one to add folders and start a Goal.</p>
          <Button type="button" onClick={() => setCreating(true)}>New project…</Button>
          <NewProjectDialog open={creating} onOpenChange={setCreating} />
        </main>
      </div>
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="settings-dialog" aria-describedby={undefined}>
          <DialogTitle className="settings-dialog-title">Settings</DialogTitle>
          <SettingsPage editDefaultModel onClose={() => setSettingsOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
