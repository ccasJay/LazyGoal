import type { BrowserReasoningEffort, BrowserRunStatus } from "../../../../packages/web-contracts/src/index";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Command, CommandList, CommandItem } from "./ui/command";
import { Button } from "./ui/button";
import { InputGroup, InputGroupAddon, InputGroupTextarea } from "./ui/input-group";
import { PopoverTrigger } from "./ui/popover";
import { useEffect, useId, useRef, useState } from "react";

import { supervisorReleaseBoundary } from "../supervisor-boundary";
import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { ArrowUp, ChevronDown, FileText, Folder, Lightbulb, ShieldCheck, X } from "lucide-react";
import type { SlashCommandSummary } from "../../../../packages/slash-command/src/index";
import { slashCommands } from "../types";
import { resolveComposerKey } from "../session-controls";
import { createImeEnterGuard, useComposerKeyboard } from "../composer-keyboard";

/** 输入框模式：普通会话输入或 Spec Writing 需求输入。 */
export type ComposerMode = "default" | "spec";

/**
 * 解析当前草稿下的斜杠命令菜单状态。
 *
 * @remarks
 * 在 Spec 模式、用户主动关闭菜单或当前上下文不允许任何命令（`allowedCommands` 为空数组）时不展开候选列表；
 * 提供非空 `allowedCommands` 时仅保留当前上下文可用的命令；用户输入 `/` 前缀却无匹配命令时返回 `empty: true`。
 *
 * @param draftValue - 输入框当前原始草稿文本。
 * @param commandMenuClosed - 用户是否已通过 Escape 暂时关闭菜单。
 * @param composerMode - 当前输入框模式。
 * @param allowedCommands - 当前上下文允许的命令名称白名单；省略时展示全部已注册命令。
 * @returns 菜单展开状态、过滤后的候选列表与空态标记。
 * @example
 * ```ts
 * const menu = resolveSlashMenuState("/", false, "default", ["model"]);
 * ```
 */
export function resolveSlashMenuState(
  draftValue: string,
  commandMenuClosed: boolean,
  composerMode: ComposerMode = "default",
  allowedCommands?: readonly string[],
): { readonly open: boolean; readonly candidates: readonly SlashCommandSummary[]; readonly empty: boolean } {
  if (composerMode === "spec" || commandMenuClosed || (allowedCommands !== undefined && allowedCommands.length === 0)) {
    return { open: false, candidates: [], empty: false };
  }
  const inspection = slashCommands.inspect(draftValue);
  if (inspection.kind !== "candidates") {
    return { open: false, candidates: [], empty: false };
  }
  const allowed = allowedCommands === undefined ? null : new Set(allowedCommands);
  const candidates = allowed === null
    ? inspection.candidates
    : inspection.candidates.filter((item) => allowed.has(item.name));
  const empty = candidates.length === 0 && draftValue.trim().startsWith("/");
  return { open: candidates.length > 0 || empty, candidates, empty };
}

export function InboxIcon() {
  return (
    <div className="empty-icon">
      <Folder size={26} />
    </div>
  );
}

/**
 * 会话输入框内的 supervisor 身份标识与卸任控件。
 *
 * @remarks 关闭控件在悬停或键盘聚焦时显现，始终保留在可聚焦树中，避免只能用鼠标操作。
 * Run 运行或等待时按钮保留位置但禁用，提示说明何时可以卸任；最终裁决仍在服务端。
 */
export function SupervisorIndicator({
  busy,
  runStatus,
  compact = false,
  onRelease,
}: {
  busy: boolean;
  /** 当前 Run 的生命周期状态，决定卸任是否可提交。 */
  runStatus: BrowserRunStatus;
  /** 紧凑工具栏只展示身份图标，名称仍可由辅助技术读取。 */
  compact?: boolean;
  onRelease: () => void;
}) {
  const boundary = supervisorReleaseBoundary(runStatus);
  return (
    <span className="supervisor-indicator">
      <span className="supervisor-indicator-label" title={compact ? "Supervisor" : undefined}>
        <ShieldCheck size={13} aria-hidden="true" />
        <span className={compact ? "sr-only" : undefined}>Supervisor</span>
      </span>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className="supervisor-release"
        aria-label="Release supervisor"
        title={boundary.hint}
        disabled={busy || !boundary.allowed}
        onClick={onRelease}
      >
        <X size={12} aria-hidden="true" />
      </Button>
    </span>
  );
}

export function CurrentModelControl({
  label,
  enabled,
  onClick,
}: {
  label: string;
  enabled: boolean;
  onClick?: () => void;
}) {
  const button = (
    <Button variant="ghost" size="sm"
      type="button"
      className="current-model-control"
      disabled={!enabled}
      aria-label={`Current model: ${label}${enabled ? ". Change model" : ""}`}
      title={enabled ? label : `${label}. Change model after the current action settles or the Run finishes.`}
      onClick={onClick}
    >
      <span>Model</span>
      <strong>{label}</strong>
      <ChevronDown size={11} aria-hidden="true" className={enabled ? undefined : "invisible"} />
    </Button>
  );
  return onClick === undefined ? button : <PopoverTrigger asChild>{button}</PopoverTrigger>;
}

const reasoningEffortLabels: Record<BrowserReasoningEffort, string> = {
  none: "Off",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
};

export function ThinkingEffortControl({
  options,
  value,
  onChange,
  disabled,
}: {
  options: readonly BrowserReasoningEffort[];
  value: BrowserReasoningEffort | undefined;
  onChange: (value: BrowserReasoningEffort | undefined) => void;
  disabled: boolean;
}) {
  if (options.length === 0) return null;
  const label = value === undefined ? "Default" : reasoningEffortLabels[value];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className="current-model-control shrink-0"
          aria-label={`Thinking effort: ${label}`}
          title={`Thinking effort: ${label}`}
          disabled={disabled}
        >
          <Lightbulb size={14} aria-hidden="true" />
          <strong>{label}</strong>
          <ChevronDown size={11} aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" aria-label="Thinking effort">
        <DropdownMenuRadioGroup
          value={value ?? "default"}
          onValueChange={(selected) => onChange(options.find((option) => option === selected))}
        >
          <DropdownMenuRadioItem value="default">Default</DropdownMenuRadioItem>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {reasoningEffortLabels[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * 文本输入框，用于新 Goal 首个意图或手动 Goal 的终态续接。
 *
 * @remarks 成功提交后仅清理与本次提交一致的草稿；是否允许提交由调用方按后端续接资格
 * 与连接状态决定，本组件不自行推断来源或结算状态。
 */
export function MessageComposer({
  busy,
  hideSendButton = false,
  submitBlocked = false,
  submitBlockedReason,
  placeholder,
  textareaLabel = "Goal intent",
  describedBy,
  footerControls,
  sendControls,
  onSubmit,
  autoFocus = false,
  showHint = true,
  keepDraftEditable = false,
  draftValue,
  onDraftChange,
  onDraftSent,
  submitLabels,
  allowedCommands,
  composerMode = "default",
  onComposerModeChange,
  textareaRef,
}: {
  busy: boolean;
  /** 为 `true` 时隐藏提交按钮，供运行态空输入时由 Stop 按钮原地承接主动作槽位，避免工具栏横向位移。 */
  hideSendButton?: boolean;
  /** 阻止按钮、Enter 与直接提交入口，但保留草稿编辑；用于等待核验的既有意图。 */
  submitBlocked?: boolean;
  /** 阻止提交的原因。尝试提交后在输入框旁显示，解除阻止时清除。 */
  submitBlockedReason?: string;
  placeholder: string;
  textareaLabel?: string;
  describedBy?: string;
  onSubmit: (content: string) => Promise<boolean>;
  footerControls?: ReactNode;
  /** 与发送按钮同组的控件，显示在按钮左侧。 */
  sendControls?: ReactNode;
  autoFocus?: boolean;
  showHint?: boolean;
  /** 提交期间保留编辑与焦点，确认后只清除实际提交且未被继续编辑的草稿。 */
  keepDraftEditable?: boolean;
  draftValue: string;
  onDraftChange: React.Dispatch<React.SetStateAction<string>>;
  /** 由持有草稿的调用方按提交时的记录版本清除已成功发送的文字。 */
  onDraftSent?: () => void;
  submitLabels?: { readonly idle: string; readonly busy: string; readonly empty?: string };
  /** 当前上下文允许展示的斜杠命令名列表；省略时展示全部注册命令。 */
  allowedCommands?: readonly string[];
  /** 输入框模式；为 `"spec"` 时展示可关闭的 Spec 徽标并隐藏斜杠菜单。 */
  composerMode?: ComposerMode;
  /** 切换或退出输入模式的回调；提供时选中 `/spec` 会进入 Spec 模式而非直接提交。 */
  onComposerModeChange?: (mode: ComposerMode) => void;
  /** 可选的 textarea 引用，供调用方在状态切换后主动恢复聚焦。 */
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
}) {
  const internalTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inputRef = textareaRef ?? internalTextareaRef;
  const { shortcut, shortcutLabel } = useComposerKeyboard();
  const [ime] = useState(createImeEnterGuard);
  const sendHelp = shortcut === "Enter" ? "Enter to send, Shift+Enter for a new line" : `${shortcutLabel} to send, Enter for a new line`;
  const [selectedCommand, setSelectedCommand] = useState(0);
  const [commandMenuClosed, setCommandMenuClosed] = useState(false);
  const [blockedAttempt, setBlockedAttempt] = useState(false);
  const blockedNoticeId = useId();
  const blockedNotice = submitBlocked && blockedAttempt ? submitBlockedReason : undefined;
  const textareaDescription = blockedNotice === undefined ? describedBy
    : describedBy === undefined ? blockedNoticeId : `${describedBy} ${blockedNoticeId}`;
  useEffect(() => {
    if (!submitBlocked) setBlockedAttempt(false);
  }, [submitBlocked]);
  const menu = resolveSlashMenuState(draftValue, commandMenuClosed, composerMode, allowedCommands);
  const candidates = menu.candidates;
  const activeIndex = candidates.length > 0 ? Math.min(selectedCommand, candidates.length - 1) : 0;
  const activeCandidate = candidates[activeIndex];
  const hasDraft = draftValue.trim().length > 0;
  const specMode = composerMode === "spec";
  const effectivePlaceholder = specMode ? "Describe the requirement for this Spec…" : placeholder;
  const submitLabel = specMode
    ? (busy ? "Starting Spec Run" : "Start Spec Run")
    : busy
      ? (submitLabels?.busy ?? "Submitting Goal")
      : hasDraft ? (submitLabels?.idle ?? "Start Goal") : (submitLabels?.empty ?? submitLabels?.idle ?? "Start Goal");

  async function submit(content = draftValue) {
    if (busy || !content.trim()) return;
    if (submitBlocked) {
      setBlockedAttempt(true);
      return;
    }
    const submittedDraft = draftValue;
    if (keepDraftEditable) inputRef.current?.focus({ preventScroll: true });
    if (await onSubmit(content)) {
      if (onDraftSent !== undefined) onDraftSent();
      else onDraftChange((current) => (current === submittedDraft ? "" : current));
      setCommandMenuClosed(false);
      setSelectedCommand(0);
    }
  }

  function activateCandidate(candidate: SlashCommandSummary, trigger: "select" | "tab") {
    if (candidate.name === "spec" && onComposerModeChange !== undefined) {
      onComposerModeChange("spec");
      onDraftChange("");
      setCommandMenuClosed(false);
      setSelectedCommand(0);
      inputRef.current?.focus();
      return;
    }
    if (trigger === "tab") {
      onDraftChange(candidate.usage);
      setSelectedCommand(0);
      setCommandMenuClosed(false);
      return;
    }
    void submit(candidate.usage);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const input = event.nativeEvent;
    const imeState = ime.keyDown(input);
    if (imeState === "composing") return;
    const outcome = resolveComposerKey({
      key: event.key, shiftKey: event.shiftKey, altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey,
      isComposing: input.isComposing, keyCode: input.keyCode, repeat: event.repeat, shortcut,
    });
    if (outcome.kind === "suppress" || (imeState === "commit" && outcome.kind === "submit")) {
      event.preventDefault();
      return;
    }
    if (specMode && onComposerModeChange !== undefined) {
      if (event.key === "Escape" || (event.key === "Backspace" && draftValue.length === 0)) {
        event.preventDefault();
        onComposerModeChange("default");
        return;
      }
    }
    if (candidates.length > 0) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedCommand((current) => (current + (event.key === "ArrowDown" ? 1 : -1) + candidates.length) % candidates.length);
        return;
      }
      if (event.key === "Tab" && activeCandidate !== undefined) {
        event.preventDefault();
        activateCandidate(activeCandidate, "tab");
        return;
      }
      if (outcome.kind === "submit" && activeCandidate !== undefined) {
        event.preventDefault();
        activateCandidate(activeCandidate, "select");
        return;
      }
    }
    if (event.key === "Escape" && menu.open) {
      event.preventDefault();
      setCommandMenuClosed(true);
      return;
    }
    if (outcome.kind === "submit") {
      event.preventDefault();
      void submit();
    }
  }

  return (
    <>
      {menu.open && (
        <Command shouldFilter={false} value={activeCandidate?.name ?? ""} className="command-candidates"><CommandList aria-label="Available commands">
          {candidates.map((candidate, index) => (
            <CommandItem value={candidate.name}
              aria-selected={index === activeIndex}
              className={`command-candidate ${index === activeIndex ? "active" : ""}`}
              key={candidate.name}
              disabled={busy}
              onMouseDown={(event) => event.preventDefault()}
              onSelect={() => activateCandidate(candidate, "select")}
            >
              <span className="command-candidate-name">{candidate.usage}</span>
              <span className="command-candidate-description">{candidate.description}</span>
            </CommandItem>
          ))}
          {menu.empty && (
            <div className="command-candidate-empty" role="status">No matching commands</div>
          )}
        </CommandList></Command>
      )}
      <form
        method="post"
        onSubmit={event => event.preventDefault()}
      >
        <InputGroup className={`composer${specMode ? " composer-spec-mode" : ""}`}>
          {specMode && (
            <div className="composer-mode-bar" role="status" aria-label="Spec Writing mode">
              <span className="composer-mode-chip">
                <FileText size={12} aria-hidden="true" />
                <span>Spec</span>
                {onComposerModeChange !== undefined && (
                  <button
                    type="button"
                    className="composer-mode-exit"
                    aria-label="Exit Spec mode"
                    title="Exit Spec mode (Esc)"
                    disabled={busy}
                    onClick={() => {
                      onComposerModeChange("default");
                      inputRef.current?.focus();
                    }}
                  >
                    <X size={11} aria-hidden="true" />
                  </button>
                )}
              </span>
            </div>
          )}
          <div className="composer-textarea-wrap" data-replicated-value={draftValue}>
            <InputGroupTextarea
              ref={inputRef}
              id="goal-intent-draft"
              name="intent"
              rows={1}
              aria-label={specMode ? "Spec requirement" : textareaLabel}
              aria-describedby={textareaDescription}
              aria-keyshortcuts={shortcut === "Enter" ? "Enter Shift+Enter" : `${shortcut} Enter`}
              title={sendHelp}
              placeholder={effectivePlaceholder}
              autoFocus={autoFocus}
              value={draftValue}
              disabled={busy && !keepDraftEditable}
              onChange={(event) => {
                onDraftChange(event.target.value);
                setSelectedCommand(0);
                setCommandMenuClosed(false);
              }}
              onCompositionStart={() => ime.start()}
              onCompositionEnd={event => ime.end(event.timeStamp)}
              onKeyDown={handleKeyDown}
              onKeyUp={event => ime.keyUp(event.key)}
              onBlur={() => ime.reset()}
            />
          </div>
          <InputGroupAddon align="block-end" className="composer-tools">
            <div className="composer-controls">{footerControls}</div>
            <div className="composer-actions">
              {sendControls}
              {!hideSendButton && (
                <Button variant="ghost" size="sm"
                  type="button" onClick={() => void submit()}
                  className="send"
                  aria-label={submitLabel}
                  title={submitBlocked ? submitBlockedReason ?? submitLabel : `${submitLabel} (${shortcutLabel})`}
                  disabled={busy || submitBlocked || !hasDraft}
                >
                  {busy ? <span className="loading-mark small" /> : <ArrowUp size={16} />}
                </Button>
              )}
            </div>
          </InputGroupAddon>
        </InputGroup>
      </form>
      <div id={blockedNoticeId} role="status" className={blockedNotice === undefined ? undefined : "composer-hint"}>
        {blockedNotice}
      </div>
      {(showHint || shortcut !== "Enter") && blockedNotice === undefined && <div className="composer-hint">{sendHelp}</div>}
    </>
  );
}
