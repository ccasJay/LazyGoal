import { SupervisionDesk } from "./assistant/SupervisionDesk";
import { AssistantWorkspace } from "./assistant/AssistantWorkspace";
import { createAssistantDrafts } from "./assistant/assistant-drafts";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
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
import { handleDesktopSelectAll } from "./desktop-text-selection";
import { readThemePreference } from "./theme-preferences";
import "./ui.css";
import "./patterns.css";
import "./style.css";
import "./workspace.css";
import "./assistant/assistant.css";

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
 * 重新就绪后重新读取连接。连接就绪后直接显示 Assistant；环境草稿由窗口持有，
 * 重新连接时读取服务端当前目标及决定。
 */
function DesktopShell() {
  const [openProjects,setOpenProjects] = useState(false);
  const [assistantDrafts] = useState(createAssistantDrafts);
  const { connection } = useSyncExternalStore(
    subscribeConnectionState,
    readConnectionState,
    readConnectionState,
  );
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
  if (!openProjects) return <SupervisionDesk key={connection.hostEpoch} openProjects={()=>setOpenProjects(true)}/>;
  return <AssistantWorkspace key={connection.hostEpoch} drafts={assistantDrafts} />;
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
  createRoot(document.getElementById("root")!).render(<DesktopShell />);
}

void bootstrap();
