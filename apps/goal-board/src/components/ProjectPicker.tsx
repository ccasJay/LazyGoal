import { useState } from "react";
import { Settings } from "lucide-react";
import logoOnLight from "../assets/lazygoal/logo-on-light.svg?no-inline";
import { addAndSelectProject, chooseProjectDirectory } from "../desktop-selection";
import { describeProjectFailure } from "../desktop-project-presentation";
import { ProjectList } from "./ProjectList";
import { SettingsPage } from "./SettingsPage";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";

/** 在尚未选中项目时显示工作台，允许打开项目和访问设置。 */
export function ProjectPicker() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openProject = async () => {
    if (opening) return;
    setOpening(true);
    setError(null);
    try {
      const directory = await chooseProjectDirectory();
      if (directory !== null) await addAndSelectProject(directory);
    } catch (cause) {
      setError(describeProjectFailure(cause));
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="app-frame">
      <div className="windowbar">
        <img className="windowbar-logo" src={logoOnLight} alt="LazyGoal" />
        <span className="windowbar-sep" aria-hidden="true" />
        <span className="windowbar-title">Workspace</span>
      </div>
      <div className="workspace-shell project-home">
        <aside className="workspace-sidebar project-home-sidebar" aria-label="Workspace navigation">
          <div className="workspace-sidebar-content"><ProjectList selectedWorkspaceId={null} /></div>
          <footer className="workspace-sidebar-footer">
            <Button variant="ghost" size="sm" className="workspace-settings" onClick={() => setSettingsOpen(true)}>
              <Settings size={16} aria-hidden="true" /><span>Settings</span>
            </Button>
          </footer>
        </aside>
        <main className="workspace-main project-home-main">
          <h1>Open a project</h1>
          <Button type="button" onClick={() => void openProject()} disabled={opening}>
            {opening ? "Opening…" : "Open project…"}
          </Button>
          {error !== null && <p className="project-picker-error" role="alert">{error}</p>}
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
