import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { SettingsPage } from "./SettingsPage";
import {
  closeProject,
  listProjectRegistry,
  type DesktopRegisteredProject,
} from "../desktop-projects";
import {
  addAndSelectProject,
  chooseProjectDirectory,
  discardProjectIntent,
  openAndSelectProject,
} from "../desktop-selection";
import { describeProjectFailure, describeProjectState, projectName } from "../desktop-project-presentation";

/** 关闭请求的等待期限；与 sidecar 的资源结算分开，到期后界面恢复可用。 */
const PROJECT_CLOSE_WAIT_MS = 5_000;

/** 关闭尚未完成时展示的提示；与 `project_closing` 错误码的文案一致。 */
const closePendingMessage = "This project is still closing. Try again in a moment.";

/**
 * 桌面模式下的项目工作台入口。
 *
 * @remarks
 * 项目列表来自宿主的项目登记表，因此重启后仍然显示用户添加过的项目；每一行报告当前是否
 * 已打开、目录是否仍可用以及上次打开失败的原因。打开失败只影响该项目：其余项目与添加
 * 入口继续可用。关闭只释放项目实例，项目继续留在列表中。
 *
 * @example
 * ```tsx
 * <ProjectPicker />
 * ```
 */
export function ProjectPicker() {
  const [projects, setProjects] = useState<readonly DesktopRegisteredProject[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    listProjectRegistry(controller.signal).then(
      (value) => {
        if (controller.signal.aborted) return;
        setProjects(value);
        setListError(null);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setListError(describeProjectFailure(cause));
      },
    );
    return () => controller.abort();
  }, [reloadToken]);

  const addDirectory = async () => {
    if (adding) return;
    setAdding(true);
    setActionError(null);
    try {
      const directory = await chooseProjectDirectory();
      if (directory === null) return;
      await addAndSelectProject(directory);
    } catch (cause) {
      setActionError(describeProjectFailure(cause));
    } finally {
      setAdding(false);
      setReloadToken((value) => value + 1);
    }
  };

  const open = async (project: DesktopRegisteredProject) => {
    if (busyId !== null) return;
    setBusyId(project.workspaceId);
    setActionError(null);
    discardProjectIntent(project.workspaceId);
    try {
      await openAndSelectProject(project.workspaceId);
    } catch (cause) {
      setActionError(describeProjectFailure(cause));
      setReloadToken((value) => value + 1);
    } finally {
      setBusyId(null);
    }
  };

  const close = async (project: DesktopRegisteredProject) => {
    if (closingId !== null) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), PROJECT_CLOSE_WAIT_MS);
    setClosingId(project.workspaceId);
    setActionError(null);
    try {
      await closeProject(project.workspaceId, controller.signal);
    } catch (cause) {
      setActionError(controller.signal.aborted ? closePendingMessage : describeProjectFailure(cause));
    } finally {
      window.clearTimeout(timer);
      setClosingId(null);
      // 服务器可能仍在结算；重新读取以反映权威状态。
      setReloadToken((value) => value + 1);
    }
  };

  return (
    <div className="project-picker">
      <main className="project-picker-panel" aria-labelledby="project-picker-title">
        <header className="project-picker-header">
          <h1 id="project-picker-title">Projects</h1>
          <p>Add a directory to run Goals in. Projects stay in this list until you remove them.</p>
        </header>
        <div className="project-picker-primary">
          <Button type="button" onClick={() => void addDirectory()} disabled={adding}>
            {adding ? "Adding…" : "Add directory…"}
          </Button>
          <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" type="button" disabled={adding}>Settings</Button>
            </DialogTrigger>
            <DialogContent className="settings-dialog" aria-describedby={undefined}>
              <DialogTitle className="settings-dialog-title">Settings</DialogTitle>
              <SettingsPage editDefaultModel onClose={() => setSettingsOpen(false)} />
            </DialogContent>
          </Dialog>
        </div>
        {actionError !== null && (
          <p className="project-picker-error" role="alert">{actionError}</p>
        )}
        <section className="project-picker-list" aria-labelledby="project-picker-open">
          <h2 id="project-picker-open">Your projects</h2>
          {listError !== null ? (
            <p className="project-picker-error" role="alert">
              {listError}
              <Button variant="ghost" size="sm" type="button" disabled={adding} onClick={() => setReloadToken((value) => value + 1)}>
                Retry
              </Button>
            </p>
          ) : projects === null ? (
            <p className="project-picker-note">Loading projects…</p>
          ) : projects.length === 0 ? (
            <p className="project-picker-note">No projects yet.</p>
          ) : (
            <ul>
              {projects.map((project) => {
                const name = projectName(project.workspaceRoot);
                const rowBusy = adding || busyId === project.workspaceId || closingId === project.workspaceId;
                const reason = describeProjectState(project);
                return (
                  <li key={project.workspaceId}>
                    <span className="project-picker-identity">
                      <span className="project-picker-name">{name}</span>
                      <span className="project-picker-path" title={project.workspaceRoot}>{project.workspaceRoot}</span>
                      {reason !== undefined && <span className="project-picker-note" role="status">{reason}</span>}
                      {project.unreadableGoals !== undefined && project.unreadableGoals.length > 0 && (
                        <span className="project-picker-note" role="status">
                          {`${project.unreadableGoals.length} saved Goal${project.unreadableGoals.length === 1 ? "" : "s"} could not be read and will not run: `}
                          {project.unreadableGoals.map((goal) => `${goal.goalId} (${goal.category})`).join(", ")}
                        </span>
                      )}
                    </span>
                    <span className="project-picker-row-actions">
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        aria-label={`Open ${name}`}
                        disabled={rowBusy}
                        onClick={() => void open(project)}
                      >
                        {project.state === "opened" ? "Show" : "Open"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        aria-label={`Close ${name}`}
                        disabled={rowBusy || project.state !== "opened"}
                        onClick={() => void close(project)}
                      >
                        {closingId === project.workspaceId ? "Closing…" : "Close"}
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
