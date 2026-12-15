import { Clock3, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import type { ConnectionPresentation } from "../connection-presentation";
import { isModelOutput, type ExecutionProgressEntry } from "../execution-progress";

/** 只计本次等待或已同步观察的时长，不表示服务端运行起点或 Provider 心跳。 */
function ElapsedTime({ label }: { label: string }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const since = performance.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((performance.now() - since) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const duration = seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  return <span className="run-observation-time">{label} {duration}</span>;
}

/** 临时确认已发送的原文，不创建可导航的 Goal，也不占用历史消息身份。 */
export function PendingGoalFeedback({ text }: { text: string }) {
  return <div className="draft-submit-preview">
    <p className="draft-submit-text">{text}</p>
    <div className="run-feedback">
      <span role="status"><LoaderCircle size={14} className="activity-spinner" aria-hidden="true" />Creating Goal…</span>
      <ElapsedTime label="Waiting" />
    </div>
  </div>;
}

/** 只为已确认活动的 Run 挂载；断线或状态过期时停止计时并标明读数未经更新。 */
export function RunFeedback({ connection, progress }: {
  connection: ConnectionPresentation;
  progress?: ExecutionProgressEntry | undefined;
}) {
  if (!connection.allowsNewDecisions) {
    return <div className="run-feedback text-warning" role="status">
      <Clock3 size={14} aria-hidden="true" />{connection.label}. Run status is not live.
    </div>;
  }
  return <div className="run-feedback">
    <span role="status"><LoaderCircle size={14} className="activity-spinner" aria-hidden="true" />
      {progress?.kind === "model_started" ? "Waiting for model output…"
        : progress && isModelOutput(progress.kind) ? progress.label : "Run active"}
    </span>
    <ElapsedTime label="Observed for" />
  </div>;
}
