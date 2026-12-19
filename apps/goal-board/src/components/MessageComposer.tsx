import type { BrowserReasoningEffort, BrowserRunStatus, BrowserSkillCatalog, BrowserSkillSelection } from "../../../../packages/web-contracts/src/index";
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
import { AttachmentButton, AttachmentChips } from "./ComposerAttachments";
import { TextAttachments } from "../text-attachments";
import { useContext, useEffect, useId, useRef, useState } from "react";

import { supervisorReleaseBoundary } from "../supervisor-boundary";
import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { ArrowUp, BookOpen, ChevronDown, FileText, Folder, Lightbulb, ShieldCheck, X } from "lucide-react";
import type { SlashCommandSummary } from "../../../../packages/slash-command/src/index";
import { slashCommands } from "../types";
import { resolveComposerKey } from "../session-controls";
import { createImeEnterGuard, useComposerKeyboard } from "../composer-keyboard";
import { inspectTypedSkill, matchingSkills, skillPrefix, type ComposerSkillControls, type SkillListState } from "../composer-skills";
import { RuntimeSkillChips, RuntimeSkillPicker } from "./ComposerSkills";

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
  unavailable = false,
  onClick,
}: {
  label: string;
  enabled: boolean;
  unavailable?: boolean;
  onClick?: () => void;
}) {
  const button = (
    <Button variant="ghost" size="sm"
      type="button"
      className="current-model-control"
      data-status={unavailable ? "unavailable" : undefined}
      disabled={!enabled}
      aria-label={`Current model: ${label}${enabled ? ". Change model" : ""}`}
      title={label}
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
  keepDraftEditable = false,
  draftValue,
  onDraftChange,
  onDraftSent,
  submitLabels,
  allowedCommands,
  composerMode = "default",
  draftSupergoalAvailable = false,
  onComposerModeChange,
  textareaRef,
  skills,
  activeSkills,
  attachmentMode,
}: {
  /** 仅首条和终态续聊可附加文本；其他投递模式下已选内容可移除但不可静默丢弃。 */
  attachmentMode?: "message" | "unavailable";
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
  /** 本地输入错误返回给输入框，服务端错误由提交方管理。 */
  onSubmit: (content: string, skillSelection?: BrowserSkillSelection | null) => Promise<boolean | { readonly error: string }>;
  footerControls?: ReactNode;
  /** 与发送按钮同组的控件，显示在按钮左侧。 */
  sendControls?: ReactNode;
  autoFocus?: boolean;
  /** 提交期间保留编辑与焦点，确认后只清除实际提交且未被继续编辑的草稿。 */
  keepDraftEditable?: boolean;
  draftValue: string;
  onDraftChange: React.Dispatch<React.SetStateAction<string>>;
  /** 由持有草稿的调用方按提交时的记录版本清除已成功发送的文字。 */
  onDraftSent?: (includedSkill: boolean) => void;
  submitLabels?: { readonly idle: string; readonly busy: string };
  /** 当前上下文允许展示的斜杠命令名列表；省略时展示全部注册命令。 */
  allowedCommands?: readonly string[];
  /** 新草稿可在没有可用模型时切换为 SuperGoal；不放宽创建或其他命令的提交条件。 */
  draftSupergoalAvailable?: boolean;
  /** 输入框模式；为 `"spec"` 时展示可关闭的 Spec 徽标并隐藏斜杠菜单。 */
  composerMode?: ComposerMode;
  /** 切换或退出输入模式的回调；提供时选中 `/spec` 会进入 Spec 模式而非直接提交。 */
  onComposerModeChange?: (mode: ComposerMode) => void;
  /** 可选的 textarea 引用，供调用方在状态切换后主动恢复聚焦。 */
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  /** 仅供可以创建下一个 Run 的输入使用；选择不会立刻写入 Goal。 */
  skills?: ComposerSkillControls;
  /** 服务端确认的 Goal 当前技能；不从未发送草稿或活动消息推断。 */
  activeSkills?: SkillListState;
}) {
  const internalTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inputRef = textareaRef ?? internalTextareaRef;
  const { shortcut, shortcutLabel } = useComposerKeyboard();
  const [ime] = useState(createImeEnterGuard);
  const [selectedCommand, setSelectedCommand] = useState(0);
  const [commandMenuClosed, setCommandMenuClosed] = useState(false);
  const [inputError, setInputError] = useState<{ draft: string; mode: ComposerMode; message: string }>();
  const [blockedAttempt, setBlockedAttempt] = useState(false);
  const [skillPicker, setSkillPicker] = useState<"closed" | "typing" | "button" | "required">("closed");
  const [sendSkillPrefixLiterally, setSendSkillPrefixLiterally] = useState(false);
  const [activeSkillId, setActiveSkillId] = useState<string>();
  const [attemptedTypedSkill, setAttemptedTypedSkill] = useState<{ draft: string; skill: BrowserSkillSelection }>();
  const skillPickerId = useId();
  const blockedNoticeId = useId();
  const inputErrorId = useId();
  const blocksSubmission = (text: string) => submitBlocked && !(draftSupergoalAvailable && text.trim() === "/supergoal");
  const blockedNotice = blocksSubmission(draftValue) && blockedAttempt ? submitBlockedReason : undefined;
  const draftError = inputError?.draft === draftValue && inputError.mode === composerMode ? inputError.message : undefined;
  const textareaDescription = [describedBy, blockedNotice && blockedNoticeId, draftError && inputErrorId].filter(Boolean).join(" ") || undefined;
  useEffect(() => {
    if (!submitBlocked) setBlockedAttempt(false);
  }, [submitBlocked]);
  const draft = useContext(TextAttachments);
  const attachments = attachmentMode ? draft : null;
  const hasAttachments = Boolean(attachments?.items.length);
  const canAttach = attachments?.editable && attachmentMode === "message" && composerMode !== "spec";
  const slash = draftValue.trimStart().startsWith("/") && !draftValue.trimStart().startsWith("//");
  const attachmentBlock = !hasAttachments ? undefined
    : attachmentMode === "unavailable" || composerMode === "spec" ? "Remove attachments to send in this mode."
    : slash ? "Remove attachments to run a command." : undefined;
  const menu = resolveSlashMenuState(draftValue, commandMenuClosed || hasAttachments || draftError !== undefined, composerMode, allowedCommands);
  const candidates = menu.candidates;
  const activeIndex = candidates.length > 0 ? Math.min(selectedCommand, candidates.length - 1) : 0;
  const activeCandidate = candidates[activeIndex];
  const hasDraft = draftValue.trim().length > 0;
  const specMode = composerMode === "spec";
  const skillControls = specMode ? undefined : skills;
  const skillMenuOpen = skillControls !== undefined && !busy && !menu.open && skillPicker !== "closed";
  const prefix = skillPicker === "typing" || skillPicker === "required" ? skillPrefix(draftValue) : null;
  const skillOptions = skillMenuOpen && skillControls.list.status === "ready"
    ? matchingSkills(skillControls.list.catalog.skills, prefix?.query ?? "") : [];
  const exactSkillOptions = prefix === null ? [] : skillOptions.filter(skill => skill.name === prefix.query);
  const needsSource = exactSkillOptions.length > 1;
  const highlightedSkill = skillOptions.find(skill => skill.id === activeSkillId)
    ?? (needsSource ? undefined : exactSkillOptions[0] ?? skillOptions[0]);
  const skillOptionId = (id: string) => `${skillPickerId}-${id.replace(":", "-")}`;
  const pendingSkill = skillControls?.selection;
  const selectionStale = pendingSkill != null && skillControls?.list.status === "ready"
    && !skillControls.list.catalog.skills.some(skill => skill.id === pendingSkill.id && skill.version === pendingSkill.version);
  const effectivePlaceholder = specMode ? "Spec requirement…" : placeholder;
  const submitLabel = specMode
    ? (busy ? "Starting Spec Run" : "Start Spec Run")
    : busy
      ? (submitLabels?.busy ?? "Submitting Goal")
      : (submitLabels?.idle ?? "Start Goal");

  async function submit(content = draftValue) {
    if (busy || !content.trim() || attachments?.loading || attachmentBlock) return;
    if (blocksSubmission(content)) {
      setBlockedAttempt(true);
      return;
    }
    const submittedDraft = draftValue;
    if (keepDraftEditable) inputRef.current?.focus({ preventScroll: true });
    // 斜杠命令不是催生普通 Run 的用户消息，不消费待发送技能。
    const slashCommand = content.trimStart().startsWith("/") && !content.trimStart().startsWith("//");
    let skillSelection = slashCommand ? undefined : pendingSkill;
    if (!slashCommand && skillControls !== undefined && !sendSkillPrefixLiterally) {
      const typed = inspectTypedSkill(content, skillControls.list);
      if (typed.kind === "choose") {
        setSkillPicker("required");
        setActiveSkillId(undefined);
        inputRef.current?.focus({ preventScroll: true });
        return;
      }
      if (typed.kind === "plain" && attemptedTypedSkill?.draft === submittedDraft) {
        setSkillPicker("required");
        setActiveSkillId(undefined);
        return;
      }
      if (typed.kind === "matched") {
        if (!typed.content.trim()) {
          skillControls.select(typed.selection, typed.prefixEnd);
          setSkillPicker("closed");
          inputRef.current?.focus({ preventScroll: true });
          return;
        }
        if (attemptedTypedSkill?.draft === submittedDraft
          && (attemptedTypedSkill.skill.id !== typed.selection.id || attemptedTypedSkill.skill.version !== typed.selection.version)) {
          setSkillPicker("required");
          setActiveSkillId(undefined);
          return;
        }
        content = typed.content;
        skillSelection = typed.selection;
        setAttemptedTypedSkill({ draft: submittedDraft, skill: typed.selection });
      }
    }
    if (skillSelection != null && skillSelection === pendingSkill && selectionStale) {
      setSkillPicker("button");
      return;
    }
    const result = await onSubmit(content, skillSelection);
    if (typeof result === "object") {
      setInputError({ draft: submittedDraft, mode: composerMode, message: result.error });
    } else if (result) {
      setInputError(undefined);
      if (onDraftSent !== undefined) onDraftSent(skillSelection !== undefined);
      else onDraftChange((current) => (current === submittedDraft ? "" : current));
      setCommandMenuClosed(false);
      setSelectedCommand(0);
      setSkillPicker("closed");
      setSendSkillPrefixLiterally(false);
      setAttemptedTypedSkill(undefined);
    } else if (skillSelection != null) {
      skillControls?.retry();
    }
  }

  function activateSkill(skill: BrowserSkillCatalog["skills"][number]) {
    const textarea = inputRef.current;
    skillControls?.select({ id: skill.id, version: skill.version }, prefix?.end);
    setAttemptedTypedSkill(undefined);
    setSendSkillPrefixLiterally(false);
    setSkillPicker("closed");
    textarea?.focus({ preventScroll: true });
  }

  function activateCandidate(candidate: SlashCommandSummary, trigger: "select" | "tab") {
    if (candidate.name === "spec" && onComposerModeChange !== undefined) {
      setInputError(undefined);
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
    if (outcome.kind === "suppress" || (imeState === "commit" && (outcome.kind === "submit" || skillMenuOpen))) {
      event.preventDefault();
      return;
    }
    if (skillMenuOpen) {
      if (event.key === "Escape") {
        event.preventDefault();
        setSkillPicker("closed");
        setSendSkillPrefixLiterally(true);
        return;
      }
      const unmodified = !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
      if (skillOptions.length > 0 && unmodified && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        const index = skillOptions.findIndex(skill => skill.id === highlightedSkill?.id);
        const nextIndex = index < 0 ? (event.key === "ArrowDown" ? 0 : skillOptions.length - 1)
          : (index + (event.key === "ArrowDown" ? 1 : -1) + skillOptions.length) % skillOptions.length;
        const next = skillOptions[nextIndex]!;
        setActiveSkillId(next.id);
        document.getElementById(skillOptionId(next.id))?.scrollIntoView({ block: "nearest" });
        return;
      }
      const plainAccept = unmodified && (event.key === "Enter" || event.key === "Tab");
      if (highlightedSkill !== undefined && (plainAccept || outcome.kind === "submit")) {
        event.preventDefault();
        if (!event.repeat) activateSkill(highlightedSkill);
        return;
      }
      if ((unmodified && event.key === "Enter" || outcome.kind === "submit")
        && (prefix?.query === "" || (prefix !== null && skillControls.list.status !== "ready") || skillPicker === "button")) {
        event.preventDefault();
        return;
      }
    }
    if (specMode && onComposerModeChange !== undefined) {
      if (event.key === "Escape" || (event.key === "Backspace" && draftValue.length === 0)) {
        event.preventDefault();
        setInputError(undefined);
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
      {skillMenuOpen && <RuntimeSkillPicker id={skillPickerId} skills={skillControls}
        options={skillOptions} activeId={highlightedSkill?.id} chooseSource={needsSource}
        onPick={activateSkill} idFor={skillOptionId} />}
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
              <span className="command-candidate-description">{draftSupergoalAvailable && candidate.name === "supergoal" ? "Use SuperGoal for this draft" : candidate.description}</span>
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
        <InputGroup className={`composer${specMode ? " composer-spec-mode" : ""}`}
          onDragOver={event => {
            if (event.dataTransfer.types.includes("Files")) {
              event.preventDefault();
              event.dataTransfer.dropEffect = canAttach ? "copy" : "none";
            }
          }}
          onDrop={event => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            if (canAttach && event.dataTransfer.files.length) void attachments.importFiles(Array.from(event.dataTransfer.files));
          }}>
          {attachments && <AttachmentChips controls={attachments} locked={busy || (attachmentMode === "message" && !attachments.editable)} blocked={attachmentBlock} />}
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
          <RuntimeSkillChips list={activeSkills ?? skillControls?.list} controls={skillControls} disabled={busy}
            focusComposer={() => inputRef.current?.focus({ preventScroll: true })} />
          {draftError !== undefined && <p id={inputErrorId} className="composer-input-error" role="alert">{draftError}</p>}
          <div className="composer-textarea-wrap" data-replicated-value={draftValue}>
            <InputGroupTextarea
              ref={inputRef}
              id="goal-intent-draft"
              name="intent"
              rows={1}
              aria-label={specMode ? "Spec requirement" : textareaLabel}
              aria-describedby={textareaDescription}
              aria-invalid={draftError !== undefined || undefined}
              aria-controls={skillMenuOpen ? `${skillPickerId}-list` : undefined}
              aria-activedescendant={skillMenuOpen && highlightedSkill !== undefined ? skillOptionId(highlightedSkill.id) : undefined}
              aria-keyshortcuts={shortcut === "Enter" ? "Enter Shift+Enter" : `${shortcut} Enter`}
              placeholder={effectivePlaceholder}
              autoFocus={autoFocus}
              value={draftValue}
              disabled={busy && !keepDraftEditable}
              onChange={(event) => {
                onDraftChange(event.target.value);
                setInputError(undefined);
                setActiveSkillId(undefined);
                setAttemptedTypedSkill(undefined);
                setSendSkillPrefixLiterally(false);
                setSkillPicker(skillControls !== undefined && !(event.nativeEvent as InputEvent).isComposing
                  && skillPrefix(event.target.value, event.target.selectionStart) !== null ? "typing" : "closed");
                setSelectedCommand(0);
                setCommandMenuClosed(false);
              }}
              onCompositionStart={() => { ime.start(); setSkillPicker("closed"); }}
              onCompositionEnd={event => ime.end(event.timeStamp)}
              onSelect={(event) => {
                if (skillPicker === "typing" && skillPrefix(event.currentTarget.value, event.currentTarget.selectionStart) === null) {
                  setSkillPicker("closed");
                }
              }}
              onKeyDown={handleKeyDown}
              onKeyUp={event => ime.keyUp(event.key)}
              onBlur={event => {
                ime.reset();
                if (!document.getElementById(skillPickerId)?.contains(event.relatedTarget)) setSkillPicker("closed");
              }}
            />
          </div>
          <InputGroupAddon align="block-end" className="composer-tools">
            <div className="composer-controls">
              {attachments && attachmentMode === "message" && !specMode && <AttachmentButton controls={attachments} />}
              {footerControls}
              {skillControls !== undefined && <Button variant="ghost" size="sm" type="button"
                className="composer-skill-trigger" aria-label="Choose a skill"
                aria-expanded={skillMenuOpen} aria-controls={skillMenuOpen ? skillPickerId : undefined}
                title="Choose a skill" disabled={busy}
                onMouseDown={event => event.preventDefault()} onClick={() => {
                  inputRef.current?.focus({ preventScroll: true });
                  setActiveSkillId(undefined);
                  setSkillPicker(skillMenuOpen ? "closed" : "button");
                  if (!skillMenuOpen && skillControls.list.status !== "loading") skillControls.retry();
                }}>
                <BookOpen size={14} aria-hidden="true" />
              </Button>}
            </div>
            <div className="composer-actions">
              {sendControls}
              {!hideSendButton && (
                <Button variant="ghost" size="sm"
                  type="button" onClick={() => void submit()}
                  className="send"
                  aria-label={submitLabel}
                  title={blocksSubmission(draftValue) ? submitBlockedReason ?? submitLabel : `${submitLabel} (${shortcutLabel})`}
                  disabled={busy || blocksSubmission(draftValue) || !hasDraft || attachments?.loading || Boolean(attachmentBlock)}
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
    </>
  );
}
