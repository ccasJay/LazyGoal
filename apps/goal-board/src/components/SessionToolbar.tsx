import { RunStatusIcon } from "./RunStatusIcon";
import { useGoalSessionContext } from "../context/GoalSessionContext";
import { selectConnectionPresentation } from "../connection-presentation";
import { sessionStatus, sessionStatusTone } from "../types";

/**
 * 区域标题使用的 Run 状态。连接触点移至工作台底边。
 *
 * @remarks
 * 草稿会话尚未产生 Run，只展示本地 Runtime 标识；会话未加载时不渲染，避免占位。
 * 连接文案来自 {@link selectConnectionPresentation}，与内容保留策略保持一致。
 *
 * @example
 * ```tsx
 * <SessionStatus />
 * ```
 */
export function SessionStatus() {
  const { session, draftSessionOpen, streamConnected, streamSynced, stateStale, streamRejection } = useGoalSessionContext();
  if (draftSessionOpen) {
    return (
      <div className="session-state">
        <span className="stream-state"><span className="dot" />Local Runtime</span>
      </div>
    );
  }
  if (session === null) return null;
  const connection = selectConnectionPresentation({ connected: streamConnected, synced: streamSynced, stale: stateStale,
    ...(streamRejection === null ? {} : { rejection: streamRejection }) });
  const tone = sessionStatusTone(session);
  return (
    <div className="session-state">
      <span className={`task-state ${tone}`}>
        <RunStatusIcon status={tone === "interrupted" ? "interrupted" : tone.startsWith("needs-input") ? "waiting" : session.runStatus} />
        {sessionStatus(session)}
      </span>
      <span className={`stream-state ${connection.state === "linked" ? "connected" : ""}`} title={connection.detail}>
        <span className="dot" />
        {connection.label}
      </span>
    </div>
  );
}
