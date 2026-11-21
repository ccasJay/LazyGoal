import type { BrowserReasoningEffort } from "../../../../packages/web-contracts/src/index";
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
import { useState } from "react";
import type { ReactNode } from "react";
import { ArrowUp, ChevronDown, Folder, Lightbulb, ShieldCheck, X } from "lucide-react";
import { slashCommands } from "../types";
import { resolveComposerKey } from "../session-controls";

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
 */
export function SupervisorIndicator({
  busy,
  onRelease,
}: {
  busy: boolean;
  onRelease: () => void;
}) {
  return (
    <span className="supervisor-indicator">
      <span className="supervisor-indicator-label">
        <ShieldCheck size={13} aria-hidden="true" />
        Supervisor
      </span>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className="supervisor-release"
        aria-label="Release supervisor"
        title="Release supervisor"
        disabled={busy}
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
  sendDisabled = false,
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
  draftValue,
  onDraftChange,
  submitLabels,
}: {
  busy: boolean;
  sendDisabled?: boolean;
  /** 阻止按钮、Enter 与直接提交入口，但保留草稿编辑；用于等待核验的既有意图。 */
  submitBlocked?: boolean;
  /** `submitBlocked` 期间展示在按钮上的原因。 */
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
  draftValue: string;
  onDraftChange: React.Dispatch<React.SetStateAction<string>>;
  submitLabels?: { readonly idle: string; readonly busy: string; readonly empty?: string };
}) {
  const [selectedCommand, setSelectedCommand] = useState(0);
  const [commandMenuClosed, setCommandMenuClosed] = useState(false);
  const inspection = slashCommands.inspect(draftValue);
  const candidates = inspection.kind === "candidates" && !commandMenuClosed ? inspection.candidates : [];
  const activeCandidate = candidates[Math.min(selectedCommand, candidates.length - 1)];
  const hasDraft = draftValue.trim().length > 0;
  const submitLabel = busy
    ? (submitLabels?.busy ?? "Submitting Goal")
    : hasDraft ? (submitLabels?.idle ?? "Start Goal") : (submitLabels?.empty ?? submitLabels?.idle ?? "Start Goal");

  async function submit(content = draftValue) {
    if (busy || submitBlocked || !content.trim()) return;
    const submittedDraft = draftValue;
    if (await onSubmit(content)) {
      onDraftChange((current) => (current === submittedDraft ? "" : current));
      setCommandMenuClosed(false);
      setSelectedCommand(0);
    }
  }

  return (
    <>
      {candidates.length > 0 && (
        <Command shouldFilter={false} value={activeCandidate?.name ?? ""} className="command-candidates"><CommandList aria-label="Available commands">
          {candidates.map((candidate, index) => (
            <CommandItem value={candidate.name}
              aria-selected={index === Math.min(selectedCommand, candidates.length - 1)}
              className={`command-candidate ${index === Math.min(selectedCommand, candidates.length - 1) ? "active" : ""}`}
              key={candidate.name}
              disabled={busy}
              onMouseDown={(event) => event.preventDefault()}
              onSelect={() => void submit(candidate.usage)}
            >
              <span className="command-candidate-name">{candidate.usage}</span>
              <span className="command-candidate-description">{candidate.description}</span>
            </CommandItem>
          ))}
        </CommandList></Command>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <InputGroup className="composer">
          <InputGroupTextarea
            id="goal-intent-draft"
            name="intent"
            rows={1}
            aria-label={textareaLabel}
            aria-describedby={describedBy}
            aria-keyshortcuts="Enter Shift+Enter"
            title="Enter to send, Shift + Enter for a new line"
            placeholder={placeholder}
            autoFocus={autoFocus}
            value={draftValue}
            disabled={busy}
            onChange={(event) => {
              onDraftChange(event.target.value);
              setSelectedCommand(0);
              setCommandMenuClosed(false);
            }}
            onKeyDown={(event) => {
              if (candidates.length > 0 && !event.nativeEvent.isComposing) {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  setSelectedCommand((current) => (current + (event.key === "ArrowDown" ? 1 : -1) + candidates.length) % candidates.length);
                  return;
                }
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  if (activeCandidate !== undefined) void submit(activeCandidate.usage);
                  return;
                }
              }
              if (event.key === "Escape" && candidates.length > 0) {
                event.preventDefault();
                setCommandMenuClosed(true);
                return;
              }
              const outcome = resolveComposerKey({
                key: event.key,
                shiftKey: event.shiftKey,
                isComposing: event.nativeEvent.isComposing,
              });
              if (outcome.kind === "submit") {
                event.preventDefault();
                void submit();
              }
            }}
          />
          <InputGroupAddon align="block-end" className="composer-tools">
            <div className="composer-controls">{footerControls}</div>
            <div className="composer-actions">
              {sendControls}
              <Button variant="ghost" size="sm"
                type="submit"
                className="send"
                aria-label={submitLabel}
                title={submitBlocked ? submitBlockedReason ?? submitLabel : submitLabel}
                disabled={busy || submitBlocked || sendDisabled || !hasDraft}
              >
                {busy ? <span className="loading-mark small" /> : <ArrowUp size={16} />}
              </Button>
            </div>
          </InputGroupAddon>
        </InputGroup>
      </form>
      {showHint && <div className="composer-hint">Enter to submit, Shift + Enter for a new line</div>}
    </>
  );
}
