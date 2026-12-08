import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { createFollowUpDrafts } from "./follow-up-drafts";
import { ComposerKeyboardProvider } from "./composer-keyboard";
import { WorkspaceShell } from "./components/WorkspaceShell";
import { ProjectPicker } from "./components/ProjectPicker";
import { Button } from "./components/ui/button";
import {
  clearConnection,
  parseBackendConnection,
  parseBackendStatus,
  readConnectionState,
  setConnection,
  setConnectionForHostEpoch,
  subscribeConnectionState,
  type BackendStatus,
} from "./api-connection";
import { openAndSelectProject, readLastProjectId } from "./desktop-selection";
import { listProjectRegistry } from "./desktop-projects";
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
  const [followUpDrafts] = useState(createFollowUpDrafts);
  const { connection, selectedWorkspaceId } = useSyncExternalStore(
    subscribeConnectionState,
    readConnectionState,
    readConnectionState,
  );
  const [status, setStatus] = useState<BackendStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const expectedHostEpoch = useRef<string | null | undefined>(undefined);
  const connectionRequest = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const requestId = ++connectionRequest.current;
    setError(null);
    void loadBackendConnection().then(
      (next) => {
        if (cancelled || requestId !== connectionRequest.current) return;
        const expected = expectedHostEpoch.current;
        if (expected === null) return;
        if (expected === undefined) setConnection(next);
        else setConnectionForHostEpoch(next, expected);
      },
      (cause: unknown) => {
        if (cancelled || requestId !== connectionRequest.current || expectedHostEpoch.current === null) return;
        clearConnection();
        setError(errorMessage(cause));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    void import("@tauri-apps/api/event").then(async ({ listen }) => {
      const stop = await listen<unknown>("backend://status", (event) => {
        let next: BackendStatus;
        try {
          next = parseBackendStatus(event.payload);
        } catch {
          return;
        }
        setStatus(next);
        if (next.state === "ready") {
          const hostEpoch = next.hostEpoch;
          if (hostEpoch === null) return;
          expectedHostEpoch.current = hostEpoch;
          if (readConnectionState().connection?.hostEpoch !== hostEpoch) clearConnection();
          const requestId = ++connectionRequest.current;
          void loadBackendConnection().then(
            (value) => {
              if (cancelled || requestId !== connectionRequest.current
                || expectedHostEpoch.current !== hostEpoch) return;
              if (setConnectionForHostEpoch(value, hostEpoch)) setError(null);
            },
            (cause: unknown) => {
              if (cancelled || requestId !== connectionRequest.current
                || expectedHostEpoch.current !== hostEpoch) return;
              clearConnection();
              setError(errorMessage(cause));
            },
          );
          return;
        }
        expectedHostEpoch.current = null;
        connectionRequest.current += 1;
        clearConnection();
      });
      if (cancelled) stop();
      else unlisten = stop;
    });
    return () => {
      cancelled = true;
      unlisten?.();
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
          <Button variant="ghost" size="sm" className="secondary" onClick={() => setAttempt((value) => value + 1)}>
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
  if (selectedWorkspaceId === null) return <ProjectPicker key={connection.hostEpoch} />;
  return <WorkspaceShell key={`${connection.hostEpoch}:${selectedWorkspaceId}`} followUpDrafts={followUpDrafts} />;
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
  createRoot(document.getElementById("root")!).render(<ComposerKeyboardProvider><DesktopShell /></ComposerKeyboardProvider>);
}

void bootstrap();
