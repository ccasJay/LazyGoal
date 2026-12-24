import { AssistantDialog } from "./assistant/AssistantDialog";
import { createAssistantDrafts } from "./assistant/assistant-drafts";
import { createQuestionDrafts } from "./question-drafts";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { createMainTabsMemory } from "./main-work-area";
import { createFollowUpDrafts } from "./follow-up-drafts";
import { createFileEditorDrafts } from "./files/file-editor-drafts";
import { ComposerKeyboardProvider } from "./composer-keyboard";
import { WorkspaceShell } from "./components/WorkspaceShell";
import { ProjectPicker } from "./components/ProjectPicker";
import { Button } from "./components/ui/button";
import {
  clearConnection,
  isDesktopRuntime,
  parseBackendConnection,
  readConnectionState,
  setConnection,
  subscribeConnectionState,
  type BackendStatus,
} from "./api-connection";
import { watchDesktopBackend } from "./desktop-backend";
import { openAndSelectProject, readLastProjectId } from "./desktop-selection";
import { handleDesktopSelectAll } from "./desktop-text-selection";
import { listProjectRegistry } from "./desktop-projects";
import { readThemePreference } from "./theme-preferences";
import "./ui.css";
import "./patterns.css";
import "./style.css";
import "./workspace.css";

async function loadBackendConnection() {
  const { invoke } = await import("@tauri-apps/api/core");
  return parseBackendConnection(await invoke<unknown>("backend_connection"));
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function BootstrapScreen({ children }: { children: ReactNode }) {
  return <div className="ui-empty session-empty bootstrap-screen">{children}</div>;
}

/**
 * 桌面启动门控。
 *
 * @remarks
 * 未取得连接时不挂载 Goal Board；sidecar 重启或失败时丢弃旧连接并展示当前状态，
 * 重新就绪后重新读取连接。连接就绪后先显示项目列表，再尝试恢复上次查看的项目。
 * 项目变化通过 `WorkspaceShell` 的 key 触发整棵界面重建，因此切换项目会取消旧订阅并按
 * 新项目重新加载。
 */
function DesktopShell() {
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantEnvironment, setAssistantEnvironment] = useState<string | null>(null);
  const [assistantDrafts] = useState(createAssistantDrafts);
  const [questionDrafts] = useState(createQuestionDrafts);
  const [followUpDrafts] = useState(createFollowUpDrafts);
  const [fileEditorDrafts] = useState(createFileEditorDrafts);
  useEffect(() => {
    const warnIfDirty = (event: BeforeUnloadEvent) => {
      if (!fileEditorDrafts.hasUnsavedChanges()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnIfDirty);
    return () => window.removeEventListener("beforeunload", warnIfDirty);
  }, [fileEditorDrafts]);
  const { connection, selectedWorkspaceId } = useSyncExternalStore(
    subscribeConnectionState,
    readConnectionState,
    readConnectionState,
  );
  // 重连到另一宿主即丢弃浏览位置，切换 Workspace 则按对应作用域取回。
  const mainTabsMemory = useMemo(createMainTabsMemory, [connection?.hostEpoch]);
  const [status, setStatus] = useState<BackendStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const backend = useRef<ReturnType<typeof watchDesktopBackend> | null>(null);

  useEffect(() => {
    const session = watchDesktopBackend({
      read: loadBackendConnection,
      async subscribe(receive) {
        const { listen } = await import("@tauri-apps/api/event");
        return listen<unknown>("backend://status", (event) => receive(event.payload));
      },
    }, {
      connection(next) {
        if (next === undefined) clearConnection();
        else setConnection(next);
      },
      status(next) {
        setStatus(next);
        if (next.state === "ready" && readConnectionState().connection?.hostEpoch !== next.hostEpoch) {
          clearConnection();
        }
      },
      error(cause) {
        setError(cause === null ? null : errorMessage(cause));
      },
    });
    backend.current = session;
    return () => {
      backend.current = null;
      session.stop();
    };
  }, []);

  useEffect(() => {
    if (connection === undefined || connection.linuxPreview === true) return;
    const lastProject = readLastProjectId();
    if (lastProject === null) return;
    // 登记表已经可以读取；恢复上次查看的项目失败时保留项目列表，由列表报告原因。
    const controller = new AbortController();
    void listProjectRegistry(controller.signal).then(projects => {
      const project = projects.find(entry => entry.projectId === lastProject);
      if (project && !controller.signal.aborted) return openAndSelectProject(project);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [connection]);

  if (connection === undefined) {
    if (status?.state === "failed") {
      return (
        <BootstrapScreen>
          <p role="alert">The LazyGoal backend stopped and could not restart. Quit and reopen LazyGoal.</p>
          {status.error !== null && <p className="bootstrap-detail">{status.error}</p>}
        </BootstrapScreen>
      );
    }
    if (status?.state === "restarting" || status?.state === "starting") {
      return (
        <BootstrapScreen>
          <span className="loading-mark" />
          <p>Reconnecting to the LazyGoal backend…</p>
        </BootstrapScreen>
      );
    }
    if (error !== null) {
      return (
        <BootstrapScreen>
          <p role="alert">Cannot connect to the LazyGoal backend.</p>
          <p className="bootstrap-detail">{error}</p>
          <Button variant="ghost" size="sm" className="secondary" onClick={() => backend.current?.refresh()}>
            Retry
          </Button>
        </BootstrapScreen>
      );
    }
    return (
      <BootstrapScreen>
        <span className="loading-mark" />
        <p>Connecting to the LazyGoal backend…</p>
      </BootstrapScreen>
    );
  }

  if (connection.linuxPreview === true) {
    return (
      <BootstrapScreen>
        <h1>LazyGoal Desktop for Linux</h1>
        <p>Startup preview. The local backend is ready.</p>
        <p>Projects, providers, and Goal execution are disabled in this build.</p>
      </BootstrapScreen>
    );
  }
  return <>
    {selectedWorkspaceId === null ? <ProjectPicker key={connection.hostEpoch} onOpenAssistant={() => setAssistantOpen(true)} /> :
      <WorkspaceShell key={`${connection.hostEpoch}:${selectedWorkspaceId}`} onOpenAssistant={() => {
        setAssistantEnvironment(selectedWorkspaceId);
        setAssistantOpen(true);
      }}
        followUpDrafts={followUpDrafts} questionDrafts={questionDrafts} mainTabsMemory={mainTabsMemory} fileEditorDrafts={fileEditorDrafts} />}
    {assistantOpen && <AssistantDialog key={connection.hostEpoch} initialEnvironment={selectedWorkspaceId}
      selected={assistantEnvironment} onSelect={setAssistantEnvironment} drafts={assistantDrafts} onClose={() => setAssistantOpen(false)} />}
  </>;
}

/**
 * 启动页面。
 *
 * @remarks
 * UI harness 构建先加载 WebdriverIO 的前端插件，让服务能读取窗口状态；
 * 常规构建不加载该插件。
 */
async function bootstrap() {
  if (import.meta.env.MODE === "ui-harness") {
    await import("@wdio/tauri-plugin");
  }
  document.documentElement.dataset.theme = readThemePreference() ?? "day";
  if (isDesktopRuntime()) {
    document.documentElement.dataset.runtime = "desktop";
    document.addEventListener("keydown", event => handleDesktopSelectAll(document, event));
  }
  createRoot(document.getElementById("root")!).render(<ComposerKeyboardProvider><DesktopShell /></ComposerKeyboardProvider>);
}

void bootstrap();
