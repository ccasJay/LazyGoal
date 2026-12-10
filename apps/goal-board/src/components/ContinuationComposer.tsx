import type { ReactNode, RefObject } from "react";
import type { BrowserGoalSessionState, BrowserSkillSelection } from "../../../../packages/web-contracts/src/index";
import type { ComposerSkillControls } from "../composer-skills";
import type { MetricsState } from "../types";
import { workbenchReasonText, type WorkbenchAction } from "../workbench-actions";
import { ContextWindowIndicator } from "./ContextWindowIndicator";
import { CurrentModelControl, MessageComposer, SupervisorIndicator, type ComposerMode } from "./MessageComposer";

/**
 * 已结算手动 Goal 的续接输入框。
 *
 * @remarks
 * 是否显示由服务端的续接资格决定，发送可用性只来自工作台动作。连接重建、状态过期或命令在途
 * 时保留草稿并阻止提交；`busy` 只表示在途命令，负责忙碌文案。
 *
 * @example
 * ```tsx
 * <ContinuationComposer session={session} action={workbench.send_message} busy={commandBusy}
 *   draft={text} onDraftChange={setText} onSubmit={submit} permissionControls={controls} />
 * ```
 */
export function ContinuationComposer({
  session,
  action,
  busy,
  allowNewDecisions,
  sessionUnreadable,
  canSwitchModel,
  modelLabel,
  metrics,
  thinkingEffort,
  draft,
  onDraftChange,
  onDraftSent,
  onSubmit,
  permissionControls,
  supervisor,
  onOpenModelPicker,
  onReleaseSupervisor,
  allowedCommands,
  composerMode = "default",
  onComposerModeChange,
  textareaRef,
  skills,
  submitBlocked = false,
}: {
  readonly session: BrowserGoalSessionState;
  readonly action: WorkbenchAction;
  readonly busy: boolean;
  readonly allowNewDecisions: boolean;
  readonly sessionUnreadable: boolean;
  readonly canSwitchModel: boolean;
  readonly modelLabel: string;
  readonly metrics?: MetricsState;
  readonly thinkingEffort: ReactNode;
  readonly draft: string;
  readonly onDraftChange: React.Dispatch<React.SetStateAction<string>>;
  /** 按提交时的草稿版本清除已成功发送的文字。 */
  readonly onDraftSent?: (includedSkill: boolean) => void;
  readonly onSubmit: (content: string, skillSelection?: BrowserSkillSelection | null) => Promise<boolean>;
  readonly skills?: ComposerSkillControls;
  readonly permissionControls: ReactNode;
  readonly supervisor: boolean;
  readonly onOpenModelPicker: () => void;
  readonly onReleaseSupervisor: () => void;
  readonly allowedCommands?: readonly string[];
  readonly composerMode?: ComposerMode;
  readonly onComposerModeChange?: (mode: ComposerMode) => void;
  readonly textareaRef?: RefObject<HTMLTextAreaElement | null>;
  /** 会话范围之外的阻断，例如原执行目录已不再挂载到项目。 */
  readonly submitBlocked?: boolean;
}) {
  return (
    <MessageComposer
      key={`continuation-${session.currentRunId}`}
      busy={busy}
      submitBlocked={!action.available || submitBlocked}
      submitBlockedReason={action.available ? undefined : workbenchReasonText(action.reason)}
      placeholder="Continue this Goal with another message…"
      textareaLabel="Continue this Goal"
      showHint={false}
      draftValue={draft}
      onDraftChange={onDraftChange}
      onDraftSent={onDraftSent}
      allowedCommands={allowedCommands}
      composerMode={composerMode}
      onComposerModeChange={onComposerModeChange}
      textareaRef={textareaRef}
      skills={skills}
      submitLabels={{ idle: "Send message", busy: "Sending message", empty: "Type a message to send" }}
      footerControls={permissionControls}
      sendControls={
        <>
          {supervisor && <SupervisorIndicator busy={busy} runStatus={session.runStatus} onRelease={onReleaseSupervisor} />}
          <ContextWindowIndicator state={metrics} />
          {thinkingEffort}
          <CurrentModelControl
            label={modelLabel}
            enabled={canSwitchModel && !busy && allowNewDecisions && !sessionUnreadable}
            onClick={onOpenModelPicker}
          />
        </>
      }
      onSubmit={onSubmit}
    />
  );
}
