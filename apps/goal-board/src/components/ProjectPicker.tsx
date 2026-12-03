import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { SettingsPage } from "./SettingsPage";
import { readConnection, selectWorkspace, selectWorkspaceForConnection } from "../api-connection";
import {
  DesktopProjectError,
  closeProject,
  listProjects,
  openProject,
  type DesktopProjectSummary,
} from "../desktop-projects";

const projectErrorMessages: Record<string, string> = {
  access_token_missing: "The desktop connection is not ready.",
  project_not_found: "That directory does not exist or is not a folder.",
  project_locked: "Another LazyGoal instance is using that project.",
  project_closing: "This project is still closing. Try again in a moment.",
  project_model_configuration_required:
    "The LazyGoal settings file has no usable provider connection. Add one in Settings, then open the project again.",
  project_settings_invalid:
    "The LazyGoal settings file is invalid. Check the JSON syntax and the provider, model, and selection entries in settings.json, then open the project again.",
  project_open_failed: "The project could not be opened.",
  project_goal_unreadable: "This project cannot be opened because saved Goal data could not be read.",
  project_close_failed:
    "The project could not be closed. Goals that are already running keep going; retry Close in a moment.",
  project_not_open: "This project is already closed. Reload the project list to see the current projects.",
  invalid_workspace_id: "This project is no longer open in this app. Reload the project list, then reopen its directory.",
  unauthorized: "This app is no longer signed in to the local service. Reopen the app to restore access.",
  invalid_project_request: "The selected path cannot be opened.",
  invalid_project_response: "The backend returned an unexpected project response.",
};

/** 关闭请求的等待期限；与 sidecar 的资源结算分开，到期后界面恢复可用。 */
const PROJECT_CLOSE_WAIT_MS = 5_000;

/** 关闭尚未完成时展示的提示；与 `project_closing` 错误码的文案一致。 */
const closePendingMessage = "This project is still closing. Try again in a moment.";

function describeProjectError(cause: unknown): string {
  if (cause instanceof DesktopProjectError) {
    if (cause.code === "project_goal_unreadable" && cause.diagnosis !== undefined) {
      return `This project cannot be opened: the saved data for Goal "${cause.diagnosis.goalId}" could not be read (${cause.diagnosis.category}). Fix or move that data, then try again.`;
    }
    return projectErrorMessages[cause.code] ?? `The project request failed (${cause.code}).`;
  }
  return "Could not reach the LazyGoal backend.";
}

function projectName(root: string): string {
  return root.split(/[\\/]/).filter(Boolean).at(-1) ?? root;
}

/**
 * 选择要打开的项目目录。
 *
 * @remarks
 * 常规构建调用原生目录选择器。UI harness 构建把选择交给测试命令，
 * 使自动化能用固定目录驱动真实打开链路。
 */
async function chooseProjectDirectory(): Promise<string | null> {
  if (import.meta.env.MODE === "ui-harness") {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string | null>("ui_harness_project_directory");
  }
  const { open } = await import("@tauri-apps/plugin-dialog");
  const directory = await open({ directory: true, multiple: false, title: "Open project" });
  return typeof directory === "string" ? directory : null;
}

/**
 * 桌面模式下的项目入口。
 *
 * @remarks
 * 列出 sidecar 当前打开的项目，并提供目录选择与关闭操作。打开目录后把连接切换到该项目，
 * 由上层重新挂载 Goal Board；关闭只影响所选项目，不停止其他项目中的 Goal。
 * 关闭请求有独立等待期限：到期后只提示仍在关闭，界面立即恢复，其他项目继续可用。
 *
 * @example
 * ```tsx
 * <ProjectPicker />
 * ```
 */
export function ProjectPicker() {
  const [projects, setProjects] = useState<readonly DesktopProjectSummary[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    listProjects(controller.signal).then(
      (value) => {
        if (controller.signal.aborted) return;
        setProjects(value);
        setListError(null);
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        setListError(describeProjectError(cause));
      },
    );
    return () => controller.abort();
  }, [reloadToken]);

  const openDirectory = async () => {
    if (opening) return;
    const connectionAtStart = readConnection();
    if (connectionAtStart === undefined) return;
    setOpening(true);
    setActionError(null);
    try {
      const directory = await chooseProjectDirectory();
      if (typeof directory !== "string") return;
      if (readConnection() !== connectionAtStart) return;
      const project = await openProject(directory);
      selectWorkspaceForConnection(connectionAtStart, project.workspaceId);
    } catch (cause) {
      if (readConnection() === connectionAtStart) setActionError(describeProjectError(cause));
    } finally {
      setOpening(false);
    }
  };

  const resume = (project: DesktopProjectSummary) => {
    setActionError(null);
    selectWorkspace(project.workspaceId);
  };

  const close = async (project: DesktopProjectSummary) => {
    if (closingId !== null) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), PROJECT_CLOSE_WAIT_MS);
    setClosingId(project.workspaceId);
    setActionError(null);
    try {
      await closeProject(project.workspaceId, controller.signal);
      setProjects((current) => current?.filter((item) => item.workspaceId !== project.workspaceId) ?? current);
    } catch (cause) {
      setActionError(controller.signal.aborted ? closePendingMessage : describeProjectError(cause));
      // 服务器可能仍在结算或已移除该项目；重新读取以反映权威列表。
      setReloadToken((value) => value + 1);
    } finally {
      window.clearTimeout(timer);
      setClosingId(null);
    }
  };

  return (
    <div className="project-picker">
      <main className="project-picker-panel" aria-labelledby="project-picker-title">
        <header className="project-picker-header">
          <h1 id="project-picker-title">Open a project</h1>
          <p>Choose a directory to run Goals in.</p>
        </header>
        <div className="project-picker-primary">
          <Button type="button" onClick={() => void openDirectory()} disabled={opening}>
            {opening ? "Opening…" : "Open directory…"}
          </Button>
          <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" type="button" disabled={opening}>Settings</Button>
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
          <h2 id="project-picker-open">Open projects</h2>
          {projects !== null && projects.length > 0 && (
            <p className="project-picker-note">
              Goals that are running keep going after you close a project.
            </p>
          )}
          {listError !== null ? (
            <p className="project-picker-error" role="alert">
              {listError}
              <Button variant="ghost" size="sm" type="button" disabled={opening} onClick={() => setReloadToken((value) => value + 1)}>
                Retry
              </Button>
            </p>
          ) : projects === null ? (
            <p className="project-picker-note">Loading projects…</p>
          ) : projects.length === 0 ? (
            <p className="project-picker-note">No project is open.</p>
          ) : (
            <ul>
              {projects.map((project) => {
                const name = projectName(project.workspaceRoot);
                const rowBusy = opening || closingId === project.workspaceId;
                return (
                  <li key={project.workspaceId}>
                    <span className="project-picker-identity">
                      <span className="project-picker-name">{name}</span>
                      <span className="project-picker-path" title={project.workspaceRoot}>{project.workspaceRoot}</span>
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
                        onClick={() => resume(project)}
                      >
                        Open
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        aria-label={`Close ${name}`}
                        disabled={rowBusy}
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
