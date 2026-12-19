import type { DraftGoalMode } from "../control/draft-start";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { BrowserReasoningEffort, BrowserSkillSelection, BrowserTextAttachment } from "../../../../packages/web-contracts/src/index";
import type { ControlIntents } from "../hooks/useControlIntents";

/**
 * 当前 Goal 的输入与 Run 控制边界。
 *
 * @example
 * ```ts
 * const controls: RunControlContextValue = {
 *   commandBusy: false, commandError: null, draftGoalBusy: false, setCommandError: () => {},
 *   stoppingRunId: null, onSubmitDraftMessage: async () => true,
 *   onInterrupt: async () => {}, onSubmitResume: async () => {},
 *   onSubmitBlockedMessage: async () => true,
 *   onVerifyIntent: async () => {}, onRetryIntent: async () => true, onDiscardIntent: () => {}, control,
 * };
 * ```
 */
export interface RunControlContextValue {
  /** 统一控制状态与命令入口；所有变更命令都经由这一个 reducer。 */
  readonly control: ControlIntents;
  readonly commandBusy: boolean;
  /** 当前是否正在执行 `/compact` 上下文压缩。 */
  readonly compacting: boolean;
  /** 最近一次 `/compact` 成功后的短暂状态提示；无提示时为 `null`。 */
  readonly compactNotice: string | null;
  /** 手动关闭 `/compact` 完成提示。 */
  readonly dismissCompactNotice: () => void;
  readonly commandError: string | null;
  /** 新 Goal 的创建被正在执行的其他 Goal 阻塞。 */
  readonly draftGoalBusy: boolean;
  /** 尚未提交时可选；首次投递结果不明时显示已冻结的原模式。 */
  readonly draftGoalMode: DraftGoalMode;
  /** 只修改草稿，不创建 Goal，也不升任现有 Goal。 */
  readonly onSelectDraftGoalMode: (mode: DraftGoalMode) => void;
  /** 首次提交待核验时只开放查询；明确未创建后才允许按原载荷重试或编辑。 */
  readonly draftStartRecovery?: {
    readonly retryable: boolean; readonly allowEdit: boolean; readonly reserved: boolean; readonly modelId?: string; readonly needsOriginalText: boolean;
    readonly onAction: () => Promise<void>; readonly onEdit: () => void;
  } | null;
  readonly setCommandError: (error: string | null) => void;
  readonly stoppingRunId: string | null;
  /** 新建 Goal；技能和附件在重试时不可更换。斜杠命令的输入错误直接返回给输入框。 */
  readonly onSubmitDraftMessage: (content: string, reasoningEffort?: BrowserReasoningEffort, skillSelection?: BrowserSkillSelection | null, textAttachments?: readonly BrowserTextAttachment[]) => Promise<boolean | { readonly error: string }>;
  readonly onInterrupt: () => Promise<void>;
  /** 恢复快照可能重复外部副作用时，要求调用者明确传入确认。 */
  readonly onSubmitResume: (acknowledgeUnknownEffects?: boolean) => Promise<void>;
  /** 手动重试失败 Run 中未完成的模型阶段；沿用原 Run 身份与已提交的工作。 */
  readonly onRetryFailedRun: (runId: string) => Promise<void>;
  /** 在 blocked 等待提交显式文本，解除等待并继续同一 Run。 */
  readonly onSubmitBlockedMessage: (content: string) => Promise<boolean>;
  /** 向已结算终态的手动 Goal 提交消息、文本附件及可选的下一 Run 技能选择；返回是否已持久受理。 */
  readonly onSubmitContinuation: (content: string, reasoningEffort?: BrowserReasoningEffort, skillSelection?: BrowserSkillSelection | null, textAttachments?: readonly BrowserTextAttachment[]) => Promise<boolean>;
  /** 向已结算终态的手动 Goal 提交一条 Spec Writing 需求；返回是否已持久受理。 */
  readonly onSubmitSpec: (requirement: string) => Promise<boolean>;
  /** 向运行中的 Run 提交一条 Steer 指导消息；返回是否已持久受理。 */
  readonly onSubmitSteer: (content: string) => Promise<boolean>;
  /** 请求整理当前 Goal 的工作窗口；不写入对话、不创建业务 Run。 */
  readonly compactSession: () => Promise<boolean>;
  /** 按原身份核验收据；不改写为新的提交。 */
  readonly onVerifyIntent: (intentId: string) => Promise<void>;
  /** 以原身份重试；不生成新身份。 */
  readonly onRetryIntent: (intentId: string) => Promise<boolean>;
  /** 放弃一条结果不明的动作。 */
  readonly onDiscardIntent: (intentId: string) => void;
}

const RunControlContext = createContext<RunControlContextValue | null>(null);

export function RunControlProvider({
  value,
  children,
}: {
  value: RunControlContextValue;
  children: ReactNode;
}) {
  return <RunControlContext.Provider value={value}>{children}</RunControlContext.Provider>;
}

export function useRunControlContext(): RunControlContextValue {
  const context = useContext(RunControlContext);
  if (!context) {
    throw new Error("useRunControlContext must be used within a RunControlProvider");
  }
  return context;
}
