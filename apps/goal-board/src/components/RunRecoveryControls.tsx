import { Square } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { Button } from "./ui/button";
import { ContextWindowIndicator } from "./ContextWindowIndicator";
import { CurrentModelControl } from "./MessageComposer";
import { workbenchReasonText, type WorkbenchAction } from "../workbench-actions";
import type { MetricsState } from "../types";

/**
 * 恢复 Run 的统一按钮。
 *
 * @remarks
 * 尚未启动的 Run 直接提交 `onResume(false)`；执行中断的 Run 先打开副作用确认，确认后提交
 * `onResume(true)`。禁用状态只来自工作台动作，`busy` 只决定按钮文案。
 *
 * @example
 * ```tsx
 * <ResumeRunButton action={workbench.resume} busy={commandBusy} confirmUnknownEffects={false}
 *   availableTitle="Resume Run" onResume={onResume} />
 * ```
 */
export function ResumeRunButton({
  action,
  busy,
  confirmUnknownEffects,
  availableTitle,
  onResume,
}: {
  readonly action: WorkbenchAction;
  readonly busy: boolean;
  readonly confirmUnknownEffects: boolean;
  readonly availableTitle: string;
  readonly onResume: (acknowledgeUnknownEffects: boolean) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const button = (
    <Button variant="ghost" size="sm" type="button" className="primary"
      disabled={!action.available}
      title={action.available ? availableTitle : workbenchReasonText(action.reason)}
      onClick={() => {
        if (confirmUnknownEffects) setConfirming(true);
        else onResume(false);
      }}>
      {busy ? "Resuming…" : "Resume Run"}
    </Button>
  );
  if (!confirmUnknownEffects) return button;
  return (
    <>
      {button}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Resume this Run?</AlertDialogTitle>
            <AlertDialogDescription>
              This Run stopped unexpectedly while active. The saved checkpoint may not show whether its last action took effect. Continuing could repeat an external action.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={!action.available} onClick={() => onResume(true)}>
              Resume and accept the risk
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * 运行中 Run 的恢复或暂停入口。
 *
 * @remarks
 * 可恢复的 Run 显示恢复按钮并要求确认副作用；其余运行中 Run 显示暂停按钮。两者的可用性
 * 都来自工作台动作，本组件不重复判断在途命令。
 */
export function RunRecoveryActions({
  recoveryRequired,
  resume,
  stop,
  busy,
  stopping,
  onInterrupt,
  onResume,
}: {
  readonly recoveryRequired: boolean;
  readonly resume: WorkbenchAction;
  readonly stop: WorkbenchAction;
  readonly busy: boolean;
  readonly stopping: boolean;
  readonly onInterrupt: () => void;
  readonly onResume: (acknowledgeUnknownEffects: boolean) => void;
}) {
  if (recoveryRequired) {
    return (
      <ResumeRunButton action={resume} busy={busy} confirmUnknownEffects
        availableTitle="Review and resume this Run" onResume={onResume} />
    );
  }
  return (
    <Button variant="ghost" size="sm" type="button" className="stop-run"
      disabled={!stop.available}
      title={stop.available ? "Stop Run" : workbenchReasonText(stop.reason)}
      onClick={onInterrupt}>
      <Square data-icon fill="currentColor" aria-hidden="true" />
      <span className="sr-only">{stopping ? "Stopping…" : "Stop Run"}</span>
    </Button>
  );
}

/**
 * 已创建但尚未启动的可恢复 Run 的恢复行。
 *
 * @remarks
 * 该恢复点没有外部副作用，用户点击后直接提交续跑，不再要求确认。
 */
export function RunRecoveryRow({
  resume,
  busy,
  metrics,
  modelLabel,
  startBlocked = false,
  chooseModel,
  deleteAction,
  onResume,
}: {
  readonly resume: WorkbenchAction;
  readonly busy: boolean;
  readonly metrics?: MetricsState;
  readonly modelLabel: string;
  readonly startBlocked?: boolean;
  readonly chooseModel?: () => void;
  readonly deleteAction?: ReactNode;
  readonly onResume: (acknowledgeUnknownEffects: boolean) => void;
}) {
  return (
    <div className="composer-recover-row">
      <div className="composer-extra-controls">
        <ContextWindowIndicator state={metrics} />
        <CurrentModelControl label={modelLabel} enabled={chooseModel !== undefined && resume.available && !busy} onClick={chooseModel} />
      </div>
      <div className="composer-recover-actions">
        <span className="composer-note">{startBlocked
          ? chooseModel ? "This Goal was saved without a model. Choose a model, then retry."
            : "This Goal was saved but did not start."
          : "This Goal has not started yet."}</span>
        {startBlocked ? <Button variant="outline" size="sm" type="button"
          disabled={busy || !resume.available || chooseModel !== undefined}
          onClick={() => onResume(false)}>Retry start</Button>
          : <ResumeRunButton action={resume} busy={busy} confirmUnknownEffects={false}
            availableTitle="Resume Run" onResume={onResume} />}
        {deleteAction}
      </div>
    </div>
  );
}
