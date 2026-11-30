import { useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { WorkspaceShell } from "./components/WorkspaceShell";
import { Button } from "./components/ui/button";
import {
  clearConnection,
  isDesktopRuntime,
  parseBackendConnection,
  readConnection,
  setConnection,
  subscribeConnection,
} from "./api-connection";
import "./ui.css";
import "./patterns.css";
import "./style.css";
import "./workspace.css";

async function loadBackendConnection() {
  const { invoke } = await import("@tauri-apps/api/core");
  return parseBackendConnection(await invoke<unknown>("backend_connection"));
}

/** 桌面启动门控：拿到连接前不挂载 WorkspaceShell，失败时保留可重试的错误态。 */
function DesktopShell() {
  const connection = useSyncExternalStore(subscribeConnection, readConnection, readConnection);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    void loadBackendConnection().then(
      (next) => {
        if (!cancelled) setConnection(next);
      },
      (cause: unknown) => {
        if (cancelled) return;
        clearConnection();
        setError(cause instanceof Error ? cause.message : String(cause));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (error !== null) {
    return (
      <div className="ui-empty session-empty bootstrap-screen" role="alert">
        <p>Cannot connect to the LazyGoal backend.</p>
        <p className="bootstrap-detail">{error}</p>
        <Button variant="ghost" size="sm" className="secondary" onClick={() => setAttempt((value) => value + 1)}>
          Retry
        </Button>
      </div>
    );
  }
  if (connection === undefined) {
    return (
      <div className="ui-empty session-empty bootstrap-screen">
        <span className="loading-mark" />
        <p>Connecting to the LazyGoal backend…</p>
      </div>
    );
  }
  if (connection.workspaceId === null) {
    return (
      <div className="ui-empty session-empty bootstrap-screen">
        <p>No project is open.</p>
      </div>
    );
  }
  return <WorkspaceShell />;
}

createRoot(document.getElementById("root")!).render(
  isDesktopRuntime() ? <DesktopShell /> : <WorkspaceShell />,
);
