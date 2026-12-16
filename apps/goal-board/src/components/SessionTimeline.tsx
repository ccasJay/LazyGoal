import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "./ui/collapsible";
import { Button } from "./ui/button";
import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronRight, Circle, CircleAlert, Clock3, FileText, Globe, Lightbulb, LoaderCircle, Network, Pencil, RotateCw, Save, Search, ShieldAlert, Terminal, User, X } from "lucide-react";
import type {
  BrowserRunStatus,
} from "../../../../packages/web-contracts/src/index";
import { readLifecycle } from "../files/recorded-code";
import { RecordedReadCard } from "../files/RecordedReadCard";
import { RecordedProgramDetails } from "./RecordedProgramDetails";
import type { TrajectoryJump } from "../trajectory-page-request";
import { AssistantMarkdown } from "./AssistantMarkdown";
import { RunStatusIcon } from "./RunStatusIcon";
import { RunArtifacts } from "./RunArtifacts";
import { attachLiveTextToMessages, livePreviewEntries, textPresentationKey, type SessionTimelineEntry, type SessionTimelineProjection } from "../session-timeline";
import type { LiveTextBlock } from "../live-timeline";
import type { ActivityGroup, ActivityGroupMember, ActivityGroupStatus, ActivityMemberStatus } from "../activity-projector";
import { isActiveStatus, needsAttentionStatus, selectStageSectionPresentation, stageSectionIdentity } from "../stage-section-presentation";
import { cn } from "../ui-utils";
import { Trace, TraceLine, TraceIcon, TraceTitle, TraceDescription, TraceCollapsible, TraceCollapsibleTrigger, TraceCollapsibleContent } from "./ui/trace";

import { runStatusChip } from "../run-status-chip";
import { isTerminalRun } from "../types";
import { isModelOutput, type ExecutionProgressEntry } from "../execution-progress";

type MessageEntry = Extract<SessionTimelineEntry, { kind: "message" }>;
type LiveTextEntry = Extract<SessionTimelineEntry, { kind: "live-preview" }>;

/** Only newly observed text is announced; disclosure and saved history remain ordinary readable content. */
function StreamAnnouncement({ block, answer }: {
  readonly block: LiveTextEntry | undefined;
  readonly answer: MessageEntry | undefined;
}) {
  const region = useRef<HTMLSpanElement>(null);
  const previous = useRef({ key: "", content: "" });
  const pending = useRef("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const last = previous.current;
    const next = block?.active ? block
      : answer?.sourceKey === last.key ? answer
        : block?.sourceKey === last.key ? block : undefined;
    if (!next?.sourceKey) return;
    const same = last.key === next.sourceKey;
    if (same && !next.content.startsWith(last.content)) return;
    const alreadyRead = same ? last.content.length : next.kind === "live-preview" ? next.firstObservedOffset ?? 0 : 0;
    const delta = next.content.slice(alreadyRead);
    if (!delta) return;
    previous.current = { key: next.sourceKey, content: next.content };
    pending.current += !same && pending.current ? "\n" + delta : delta;
    if (timer.current !== undefined) return;
    timer.current = window.setTimeout(() => {
      if (region.current !== null) region.current.replaceChildren(document.createTextNode(pending.current));
      pending.current = "";
      timer.current = undefined;
    }, 1_000);
  }, [block, answer]);
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    previous.current = { key: "", content: "" };
    pending.current = "";
  }, []);
  return <span ref={region} className="sr-only" aria-live="polite" aria-atomic="true" />;
}

function AssistantOutputDisclosure({ content, label, truncated, expanded, onOpenChange }: {
  readonly content: string;
  readonly label: "Progress" | "Earlier output";
  readonly truncated: boolean | undefined;
  readonly expanded: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const firstLine = content.trim().split("\n", 1)[0] ?? "";
  const excerpt = firstLine.length > 120 ? firstLine.slice(0, 120) + "…" : firstLine;
  return <TraceCollapsible open={expanded} onOpenChange={onOpenChange}>
    <TraceCollapsibleTrigger className="timeline-output-heading">
      <TraceLine>
        <TraceTitle className="timeline-output-label">{label}</TraceTitle>
        {excerpt && <TraceTitle className="timeline-output-excerpt">{excerpt}</TraceTitle>}
      </TraceLine>
    </TraceCollapsibleTrigger>
    <TraceCollapsibleContent>
      <div className="message-body markdown-body" data-selection-content tabIndex={-1}>
        <AssistantMarkdown content={content} />
      </div>
      {truncated && <small className="candidate-settlement-note">Message truncated for display.</small>}
    </TraceCollapsibleContent>
  </TraceCollapsible>;
}

const SessionMessage = memo(function SessionMessage({
  entry,
  brandMark,
  supervisorAnswer = false,
  laterAnswerId,
  preview,
  outputExpanded,
  onToggleGroup,
  onOpenArchitectureReference,
  onOpenArchitectureProposal,
}: {
  readonly entry: MessageEntry | LiveTextEntry;
  readonly brandMark: string;
  readonly supervisorAnswer?: boolean;
  readonly laterAnswerId?: string;
  readonly preview?: LiveTextEntry;
  readonly outputExpanded: boolean;
  readonly onToggleGroup: (key: string, open: boolean) => void;
  readonly onOpenArchitectureReference?: (reference: string) => void;
  readonly onOpenArchitectureProposal?: (runId: string, sequence: number) => void;
}) {
  const live = entry.kind === "live-preview";
  const role = live ? "assistant" : entry.role;
  const purpose = live ? undefined : entry.purpose;
  const presentationKey = live ? textPresentationKey(entry) : entry.presentationKey;
  const hasAvatar = role === "user" || supervisorAnswer;
  const process = role === "assistant" && purpose === "process";
  const active = live ? entry.active : process && preview?.active === true;
  // The saved position is the anchor. Only a matching, longer live suffix can extend its body.
  const shown = process && preview !== undefined
    && preview.content.length > entry.content.length
    && preview.content.startsWith(entry.content) ? preview : entry;
  const output = live || process;
  const collapsed = output && !active;
  const assistantLabel = purpose === "notice" ? "Notice" : "LazyGoal";
  return (
    <article
      className={cn("message", role, hasAvatar && "with-avatar", active && "transient-message")}
      data-purpose={purpose}
      id={live ? undefined : "timeline-message-" + encodeURIComponent(entry.itemId)}
      data-item-id={entry.itemId}
      data-run-id={entry.runId}
      data-presentation-key={presentationKey}
      data-output-state={output ? active ? "generating" : "earlier" : undefined}
      aria-label={role === "assistant" && purpose === "answer" ? "Assistant reply" : active ? "Generating" : undefined}
    >
      {hasAvatar && <span className={`message-avatar ${role}`} aria-hidden="true">
        {role === "user" ? <User size={14} /> : <img src={brandMark} alt="" width={23} height={23} />}
      </span>}
      <div className="message-content">
        {collapsed ? <AssistantOutputDisclosure
          label={process && shown === entry ? "Progress" : "Earlier output"}
          content={shown.content} truncated={shown.truncated} expanded={outputExpanded}
          onOpenChange={(open) => onToggleGroup(presentationKey, open)}
        /> : <>
          <div className="message-meta">
            <strong>{role === "user" ? "You" : assistantLabel}</strong>
            {active && <><small>Generating</small><span className="cursor" aria-hidden="true" /></>}
          </div>
          <div className={"message-body " + (role === "assistant" ? "markdown-body" : "")} data-selection-content tabIndex={-1}>
            {role === "assistant" ? <AssistantMarkdown content={shown.content} /> : shown.content}
          </div>
          {shown.truncated && <small className="candidate-settlement-note">Message truncated for display.</small>}
        </>}
        {!live && onOpenArchitectureReference && entry.architectureReferences?.map(({ label, reference }, index) => (
          <Button key={index} type="button" variant="ghost" size="sm" className="message-later-answer"
            aria-label={`Show ${label} in Architecture`} onClick={() => onOpenArchitectureReference(reference)}>
            <Network aria-hidden="true" />{label}<ArrowUpRight data-icon="inline-end" aria-hidden="true" />
          </Button>
        ))}
        {!live && onOpenArchitectureProposal && entry.architectureProposals?.map(({ title, sequence }) => (
          <Button key={sequence} type="button" variant="outline" size="sm"
            aria-label={"Review architecture proposal: " + title} onClick={() => onOpenArchitectureProposal(entry.runId, sequence)}>
            <Network aria-hidden="true" />Review proposal<ArrowUpRight data-icon="inline-end" aria-hidden="true" />
          </Button>
        ))}
        {!live && laterAnswerId !== undefined && <Button variant="ghost" size="sm" type="button" className="message-later-answer"
          aria-label={`View later answer after Run ${entry.position.runOrder + 1}`}
          onClick={() => {
            const target = document.getElementById(`timeline-message-${encodeURIComponent(laterAnswerId)}`);
            target?.querySelector<HTMLElement>(".message-body")?.focus({ preventScroll: true });
            target?.scrollIntoView({ block: "start" });
          }}>
          View later answer <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
        </Button>}
      </div>
    </article>
  );
});

/**
 * Goal 会话 Activity 单列视图的展示属性。
 *
 * @remarks
 * `olderAvailable` 提示固定页之前仍有来源；调用方负责自动预取与滚动续取，`loadingEarlier` 只显示只读加载状态，两者都不恢复执行。
 *
 * @example
 * ```tsx
 * <SessionTimeline projection={projection} currentRunId={state.currentRunId} runStatus={state.runStatus}
 *   olderAvailable={page.range.olderAvailable} showExecutionFacts streamConnected
 *   brandMark={brandMark} />
 * ```
 */
export interface SessionTimelineProps {
  /** 已按稳定身份去重、位置排序的正文、事实、Run 边界与当前临时正文。 */
  readonly projection: SessionTimelineProjection;
  /** 窄状态 DTO 中的当前 Run 身份。 */
  readonly currentRunId: string;
  /** 窄状态 DTO 中的当前 Run 生命周期状态。 */
  readonly runStatus: BrowserRunStatus;
  /** 固定窗口之前是否还有可按 cursor 读取的来源。 */
  readonly olderAvailable: boolean;
  /** 是否正在自动读取更早的 Activity 页。 */
  readonly loadingEarlier?: boolean;
  /** 更早一页读取失败时在现有记录上方报告原因，并让用户手动重试。 */
  readonly earlierActivityFailed?: boolean;
  /** 是否显示技术事实；公开 Think 摘要、工具摘要、异常及 Run／阶段边界始终可见。 */
  readonly showExecutionFacts: boolean;
  /** 当前连接尚未提交的正文块；与已保存投影分开传入，逐帧增长不重算历史结构。 */
  readonly livePreviews?: readonly LiveTextBlock[];
  /** Activity 页是否包含当前 Run 的记录；省略时按存在处理。 */
  readonly currentRunPresent?: boolean;
  /** 当前连接观察到的有界执行进度；归入已保存节点详情或临时步骤，等待模型响应时仅保留状态行，不显示连接诊断，也不充当已保存历史。 */
  readonly progressEntries?: readonly ExecutionProgressEntry[];
  /** 当前 Goal SSE 是否已连接。 */
  readonly streamConnected: boolean;
  /** 当前 Run 的执行者已消失且等待恢复决定；与恢复入口同源，出现与消失保持同一生命周期。 */
  readonly currentRunInterrupted?: boolean;
  /** 由 Goal Board 装配提供的品牌图标 URL。 */
  readonly brandMark: string;
  /** Desktop 文件操作所用的 Goal，省略时只呈现会话记录。 */
  readonly artifactGoalId?: string | undefined;
  /** 当前 Goal 持有 Supervisor 身份时，仅为当前 Run 的正式回答显示品牌图标。 */
  readonly supervisor?: boolean;
  /** 手动重试失败的模型阶段；仅对可重试的当前失败 Run 提供。 */
  readonly onRetryRun?: (runId: string) => void;
  /** 正在重试的 Run 身份；按钮据此显示进行中状态。 */
  readonly retryingRunId?: string | null;
  /** 打开 Trajectory，定位到成员的真实执行单元或已验证的事件。 */
  readonly onOpenTrajectory?: (target: TrajectoryJump) => void;
  /** 用此次真实消息附带的已提交引用进入 Architecture；不解析回复 Markdown。 */
  readonly onOpenArchitectureReference?: (reference: string) => void;
  readonly onOpenArchitectureProposal?: (runId: string, sequence: number) => void;
  /** 读取更早一页；只读，不恢复执行。 */
  readonly onLoadEarlier?: () => void;
  /** 读取更新一页；只读，不恢复执行。 */
  readonly onLoadNewer?: () => void;
  /** 当前页之前尚未读取的项数。 */
  readonly olderItemCount?: number;
  /** 当前页之后尚未读取的项数。 */
  readonly newerItemCount?: number;
  /** 未跟随时累计的新增项数。 */
  readonly unreadCount?: number;
}

const technicalEventTypes = new Set([
  "action_staged",
  "action_approved",
  "action_revised",
  "tool_started",
  "tool_attempt_started",
  "tool_finished",
  "observation_recorded",
  "model_request_retry_recorded",
  "model_repair_feedback_recorded",
  "context_lookup_requested",
  "context_lookup_completed",
  "context_lookup_not_found",
]);

const failureEventTypes = new Set(["action_rejected", "tool_attempt_failed", "context_lookup_failed", "run_stage_rejected"]);
const compactStepKinds = new Set(["model_started", "model_completed", "step_started"]);
function NoResponseWarning() {
  return <p className="timeline-step-warning" role="status">No response update for 60 seconds. The Run is still waiting for the model; you can pause it below.</p>;
}

/**
 * Run 折叠的默认展开规则。
 *
 * @remarks
 * 未记录过用户选择的 Run 默认展开，避免首次进入 Activity 时只看到一堆 Run 标题。
 * 用户手动折叠后该选择在本次会话内保留，直到重新进入会话视图。
 *
 * @param expandedRuns - 用户已记录的展开状态，键为 Run 稳定标识。
 * @param runId - 目标 Run 的稳定标识。
 * @returns 该 Run 当前是否展开。
 * @example
 * ```ts
 * isRunExpanded(new Map(), "run-1"); // true
 * ```
 */
export function isRunExpanded(expandedRuns: ReadonlyMap<string, boolean>, runId: string): boolean {
  return expandedRuns.get(runId) ?? true;
}

/**
 * Run 折叠时保留的来源。
 *
 * @remarks
 * 折叠后只保留 Run 标题行；不再按来源类型保留部分内容，避免箭头指示的折叠
 * 状态与实际可见内容不一致。
 *
 * @param entries - 该 Run 已加载的全部来源。
 * @param expanded - 该 Run 当前的展开状态。
 * @returns 展开时原样返回，折叠时返回空列表。
 * @example
 * ```ts
 * runVisibleEntries(entries, false); // []
 * ```
 */
export function runVisibleEntries(entries: readonly SessionTimelineEntry[], expanded: boolean): readonly SessionTimelineEntry[] {
  return expanded ? entries : [];
}

/**
 * 按 Activity 服务端位置单列呈现会话来源。
 *
 * @remarks
 * 实时正文使用已保存的同源位置，停流的正文默认折叠；只有正式答复按回复呈现。
 * 终态只由 Run 确认，阶段事实
 * 不改变 Run 状态。所有 Run 都保留一致的可折叠标题与状态；后续 Run 以用户消息开头时隐藏重复的输入应用事实。
 * Run 默认全部展开，折叠后只保留 Run 标题行；折叠状态按 Run 身份记录，
 * 追加内容与结算不覆盖用户选择。工具活动以真实
 * 动作组呈现，普通工具默认折叠，失败与等待组默认展开。同一 Action 的授权、执行、重试
 * 与结果记录随成员详情折叠；等待审批的组仍显示明确的 `Awaiting approval`。真实阶段按服务端阶段上下文或声明的
 * 阶段关联，不从工具类别生成阶段；阶段折叠与执行事实筛选仍保留异常活动。手动开合状态按组身份保存，
 * 追加内容、结算和执行事实筛选不覆盖用户选择；重新进入会话时恢复默认值。
 * 同一历史检索只显示一条可展开活动，未命中与失败分别标注；展开内容只用安全请求摘要、
 * 固定结果说明和白名单错误码。阶段及 Action 来源未全部加载时，折叠状态仍保留完整性提示。
 * 公开进度在匹配事件或工具步骤的详情及临时步骤中显示；尚无已保存节点且正在等待模型响应时，
 * 临时步骤只保留状态行，不显示连接诊断。未提供执行身份的事件不按相邻位置归属。
 *
 * @param props - 当前固定 Activity 页的来源投影与安全实时状态。
 * @returns 按稳定来源顺序排列的可滚动 feed。
 * @example
 * ```tsx
 * <SessionTimeline projection={projection} currentRunId={state.currentRunId} runStatus={state.runStatus}
 *   olderAvailable={page.range.olderAvailable} showExecutionFacts={false}
 *   streamConnected={streamConnected} brandMark={brandMark} />
 * ```
 */
export function SessionTimeline({
  projection,
  currentRunId,
  runStatus,
  olderAvailable,
  loadingEarlier = false,
  earlierActivityFailed = false,
  showExecutionFacts,
  livePreviews = [],
  currentRunPresent = true,
  progressEntries = [],
  streamConnected,
  currentRunInterrupted = false,
  brandMark,
  artifactGoalId,
  supervisor = false,
  onRetryRun,
  retryingRunId = null,
  onOpenTrajectory,
  onOpenArchitectureReference,
  onOpenArchitectureProposal,
  onLoadEarlier,
  onLoadNewer,
  olderItemCount = 0,
  newerItemCount = 0,
  unreadCount = 0,
}: SessionTimelineProps) {
  const [expandedGroups, setExpandedGroups] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const [expandedRuns, setExpandedRuns] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const [progressNow, setProgressNow] = useState(Date.now);
  const progress = runStatus === "running" && newerItemCount === 0
    ? progressEntries.filter(entry => entry.runId === currentRunId) : [];
  const latest = progress.at(-1);
  const observingOutput = streamConnected && isModelOutput(latest?.kind);
  const outputSilent = observingOutput && latest !== undefined && progressNow - latest.lastObservedAt >= 60_000;
  useEffect(() => {
    if (!observingOutput) return;
    const timer = window.setInterval(() => setProgressNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [observingOutput]);
  const toggleGroup = useCallback((groupId: string, expanded: boolean) => {
    setExpandedGroups((current) => {
      const next = new Map(current);
      next.set(groupId, expanded);
      return next;
    });
  }, []);
  const savedContentCount = projection.items
    .filter((item) => item.kind === "message" || item.kind === "fact" || item.kind === "activity" || item.kind === "lookup")
    .length;
  const answers = projection.items.filter((item): item is Extract<SessionTimelineEntry, { kind: "message" }> =>
    item.kind === "message" && item.role === "assistant" && item.purpose === "answer");
  const laterAnswers = new Map<string, string>();
  for (const answer of answers) {
    const later = answers.find(item => item.position.runOrder > answer.position.runOrder);
    if (later !== undefined) laterAnswers.set(answer.itemId, later.itemId);
  }
  const progressByItem = new Map<string, ExecutionProgressEntry[]>();
  const pendingSteps = new Map<string, ExecutionProgressEntry[]>();
  for (const entry of progress) {
    if (entry.executionUnitId === undefined) continue;
    const activity = projection.items.find(item => item.kind === "activity" && item.runId === entry.runId
      && item.group.members.some(member => entry.actionId !== undefined
        ? member.actionId === entry.actionId : member.executionUnitId === entry.executionUnitId));
    const fact = [...projection.items].reverse().find(item => item.kind === "fact" && item.runId === entry.runId
      && item.executionUnitId === entry.executionUnitId
      && !["run_created", "run_started", "run_completed", "run_failed", "run_cancelled", "decision_received"].includes(item.eventType));
    const owner = activity ?? fact;
    const target = owner === undefined ? pendingSteps : progressByItem;
    const key = owner?.itemId ?? entry.executionUnitId;
    target.set(key, [...(target.get(key) ?? []), entry]);
  }
  const liveEntries = livePreviewEntries(livePreviews, currentRunId, runStatus, currentRunPresent);
  const { byMessageId, tail: unpositionedLive } = attachLiveTextToMessages(projection.items, liveEntries);
  const publicText = liveEntries.filter((entry): entry is LiveTextEntry =>
    entry.kind === "live-preview" && entry.channel !== "reasoning");
  const announced = publicText.find((entry) => entry.active) ?? publicText.at(-1);
  const options = {
    currentRunId, stages: projection.stages, actionGroups: projection.actionGroups, runStatus,
    streamConnected, showExecutionFacts, brandMark, supervisor, expandedGroups, progressByItem, liveTextByMessageId: byMessageId,
    latestProgressId: latest?.id,
    onToggleGroup: toggleGroup, onOpenTrajectory, onOpenArchitectureReference, onOpenArchitectureProposal, laterAnswers, onLoadEarlier, onLoadNewer,
    olderAvailable, newerItemCount,
  };
  const runs = projection.items.filter((item): item is Extract<SessionTimelineEntry, { kind: "run" }> => item.kind === "run");
  const stageProgress = projection.stages.filter(stage => stage.runId === currentRunId && stage.target !== undefined)
    .filter(stage => stage.status === "executing" || stage.status === "accepted");
  const historicalStageProgress = newerItemCount > 0;
  const renderStepGroup = (unitId: string, entries: readonly ExecutionProgressEntry[]) => {
    const latest = entries.at(-1)!;
    const compact = compactStepKinds.has(latest.kind);
    const label = compact && !streamConnected ? "Reconnecting…" : latest.label;
    if (compact) return <ExecutionStatusLine key={unitId} label={label} connected={streamConnected} runId={currentRunId} />;
    const icon = !streamConnected ? <Clock3 />
      : latest.kind === "tool_attempt_failed" ? <CircleAlert />
        : <LoaderCircle className="activity-spinner" />;
    const line = <TraceLine status="running"><TraceIcon>{icon}</TraceIcon><TraceTitle>{label}</TraceTitle></TraceLine>;
    return <TraceCollapsible key={unitId} defaultOpen className="timeline-fact" data-run-id={currentRunId} data-execution-unit-id={unitId}>
      <TraceCollapsibleTrigger className="timeline-step-trigger">{line}</TraceCollapsibleTrigger>
      <TraceCollapsibleContent><StepProgressDetails entries={entries} active={latest.id === progress.at(-1)?.id} currentInHeading streamConnected={streamConnected} onOpenTrajectory={onOpenTrajectory} /></TraceCollapsibleContent>
    </TraceCollapsible>;
  };

  const liveOrderOf = (entry: SessionTimelineEntry): number | undefined => entry.kind === "live-preview"
    ? entry.liveOrder
    : entry.kind === "activity" ? entry.liveOrder : undefined;

  /** 按真实 executionUnitId 把已归属的实时思考块从尾部拆分出来；若存在活跃执行中的 Stage，未归属的进行中思考一并归位到该 Stage 末尾，避免落盘前后左右跳位。 */
  const partitionReasoningForEntries = (
    targetEntries: readonly SessionTimelineEntry[],
    candidateLive: readonly SessionTimelineEntry[],
    runId?: string,
  ) => {
    const knownUnits = new Set<string>();
    const presentStages = new Set<string>();
    let hasTrailingAnswer = false;
    for (const entry of targetEntries) {
      for (const unit of entryUnitsOf(entry)) {
        if (unit !== undefined) knownUnits.add(unit);
      }
      const stageId = entryStageOf(entry);
      if (stageId !== undefined) presentStages.add(stageId);
      if (entry.kind === "message" && entry.role === "assistant" && entry.purpose === "answer" && entry.stageId === undefined) {
        hasTrailingAnswer = true;
      }
    }
    const executingStage = runStatus === "running" && newerItemCount === 0 && !hasTrailingAnswer
      ? [...projection.stages].reverse().find((stage) =>
        (runId === undefined || stage.runId === runId)
        && stage.status === "executing"
        && stage.target !== undefined
        && presentStages.has(stage.stageId))
      : undefined;
    const reasoningByUnit = new Map<string, Extract<SessionTimelineEntry, { kind: "live-preview" }>[]>();
    const activeStageReasoning: Extract<SessionTimelineEntry, { kind: "live-preview" }>[] = [];
    const tailLive: SessionTimelineEntry[] = [];
    for (const entry of candidateLive) {
      if (entry.kind === "live-preview" && entry.channel === "reasoning") {
        if (entry.executionUnitId !== undefined && knownUnits.has(entry.executionUnitId)) {
          const list = reasoningByUnit.get(entry.executionUnitId) ?? [];
          list.push(entry);
          reasoningByUnit.set(entry.executionUnitId, list);
        } else if (executingStage !== undefined) {
          activeStageReasoning.push(entry);
        } else {
          tailLive.push(entry);
        }
      } else {
        tailLive.push(entry);
      }
    }
    return {
      reasoningByUnit,
      activeStageId: executingStage?.stageId,
      activeStageReasoning,
      tailLive,
    };
  };

  /** 实时正文、推理、进度与工具节点按首次出现顺序追加；已有公开输出时隐藏重复的等待和生成状态行。 */
  const renderLiveTail = (
    visible: readonly SessionTimelineEntry[],
    pending: ReadonlyMap<string, readonly ExecutionProgressEntry[]>,
    live: readonly SessionTimelineEntry[] = [],
    renderOptions: TimelineRenderOptions = options,
  ) => {
    const streamingActive = streamConnected && liveEntries.some(entry => entry.kind === "live-preview" && entry.active);
    const actionProgress = selectActionProgress(visible, renderOptions.currentRunId, renderOptions.progressByItem);
    const visiblePending = [...pending.entries()]
      .filter(([, entries]) => {
        const latest = entries.at(-1);
        if (latest === undefined) return false;
        const compact = compactStepKinds.has(latest.kind);
        if (compact && actionProgress.inProgress) return false;
        const stale = compact && actionProgress.latestToolStartOrder !== undefined
          && latest.order < actionProgress.latestToolStartOrder;
        return !stale && (!streamingActive || !(compact || isModelOutput(latest.kind)));
      });
    let latestCompactUnitId: string | undefined;
    let latestCompactOrder = -1;
    for (const [unitId, entries] of visiblePending) {
      const latest = entries.at(-1);
      if (latest === undefined || !compactStepKinds.has(latest.kind)) continue;
      if (latest.order >= latestCompactOrder) {
        latestCompactOrder = latest.order;
        latestCompactUnitId = unitId;
      }
    }
    const nodes = [
      ...[...visible, ...live]
        .map((entry) => ({ entry, order: liveOrderOf(entry) }))
        .filter((item): item is { entry: SessionTimelineEntry; order: number } => item.order !== undefined)
        .map(({ entry, order }) => ({
          order,
          node: entry.kind === "live-preview" && entry.channel !== "reasoning"
            ? renderEntry(entry, renderOptions)
            : <React.Fragment key={"tail:" + entry.itemId}>{renderTimelineEntries([entry], renderOptions)}</React.Fragment>,
        })),
      ...visiblePending
        .filter(([unitId, entries]) => !compactStepKinds.has(entries.at(-1)?.kind ?? "") || unitId === latestCompactUnitId)
        .map(([unitId, entries]) => ({
          order: entries.at(-1)?.order ?? 0,
          node: renderStepGroup(unitId, entries),
        })),
    ].sort((left, right) => left.order - right.order);
    const rows = nodes.map((item) => item.node);
    // 超时提示独立于折叠块与步骤归属，避免被活跃的 Thinking 或正文行遮住。
    if (outputSilent) rows.push(<NoResponseWarning key="no-response" />);
    return rows;
  };

  return (
    <div className="session-timeline-feed" data-testid="session-timeline">
      <StreamAnnouncement key={currentRunId} block={announced}
        answer={answers.filter(entry => entry.runId === currentRunId).at(-1)} />
      {olderAvailable && (
        <div className="history-note">
          <span role="status">
            {loadingEarlier ? "Loading earlier activity…"
              : earlierActivityFailed ? "Could not load earlier activity. Already loaded records are still available."
                : olderItemCount > 0 ? `${olderItemCount} earlier items` : "Earlier activity"}
          </span>
          {onLoadEarlier !== undefined && (
            <Button variant="outline" size="sm" type="button" data-load-earlier aria-disabled={loadingEarlier}
              onClick={() => { if (!loadingEarlier) onLoadEarlier(); }}>
              {earlierActivityFailed ? "Retry earlier activity" : "Load earlier activity"}
            </Button>
          )}
        </div>
      )}
      {runStatus === "running" && stageProgress.length > 0 && <div className="history-note" aria-label="Run progress">
        <span>Stages in loaded activity:</span>
        {stageProgress.filter(stage => stage.status === "executing").map(stage => <span key={stage.stageId}>{historicalStageProgress ? "Last recorded in progress" : "In progress"}: {stage.target}</span>)}
        {stageProgress.filter(stage => stage.status === "accepted").map(stage => <span key={stage.stageId}>{historicalStageProgress ? "Recorded as accepted" : "Accepted"}: {stage.target}</span>)}
      </div>}
      {unreadCount > 0 && (
        <div className="history-note history-unread" role="status">
          {unreadCount} new {unreadCount === 1 ? "message" : "messages"}
        </div>
      )}
      {runs.map(run => {
        const expanded = isRunExpanded(expandedRuns, run.runId);
        const entries = projection.items.filter(item => item.runId === run.runId && item.kind !== "run");
        const firstMessage = entries.find((entry): entry is Extract<SessionTimelineEntry, { kind: "message" }> => entry.kind === "message");
        const hasLeadingUserMessage = run.position.runOrder > 0 && firstMessage?.role === "user";
        const visible = runVisibleEntries(entries, expanded);
        const stableVisible = visible.filter(entry => liveOrderOf(entry) === undefined);
        const runVisible = hasLeadingUserMessage
          ? stableVisible.filter(entry => entry.kind !== "fact" || entry.eventType !== "session_input_applied")
          : stableVisible;
        const terminal = entries.find(entry => entry.kind === "terminal");
        const showHeaderDetail = !expanded || terminal?.detail === undefined;
        const detail = terminal?.detail ?? run.detail;
        const runResult = detail?.message ?? (run.status === "failed" ? "Failure reason unavailable" : undefined);
        const chip = runStatusChip(run.runId, run.status, { id: currentRunId, status: runStatus, interrupted: currentRunInterrupted });
        const runLive = expanded && run.runId === currentRunId
          ? unpositionedLive.filter((entry) => entry.runId === run.runId)
          : [];
        const { reasoningByUnit, activeStageId, activeStageReasoning, tailLive } = partitionReasoningForEntries(visible, runLive, run.runId);
        const retryable = onRetryRun !== undefined
          && run.status === "failed"
          && run.runId === currentRunId
          && run.detail?.code === "MODEL_REQUEST_FAILED";
        const retrying = retryingRunId === run.runId;
        const retryDisabled = retryingRunId != null;
        const retryInTerminal = expanded && terminal?.status === "failed";
        const retryButton = retryable && <Button
          type="button"
          variant="outline"
          size="sm"
          className="timeline-run-retry aria-disabled:cursor-not-allowed aria-disabled:opacity-[var(--state-disabled-opacity)]"
          aria-disabled={retryDisabled}
          onClick={() => { if (!retryDisabled) onRetryRun(run.runId); }}
        >{retrying ? "Retrying" : "Retry run"}</Button>;
        const runOptions: TimelineRenderOptions = {
          ...options,
          terminalRetry: retryInTerminal ? retryButton : undefined,
          reasoningByUnit,
          consumedReasoningUnits: new Set<string>(),
          ...(activeStageId === undefined ? {} : { activeStageId }),
          ...(activeStageReasoning.length === 0 ? {} : { activeStageReasoning }),
        };
        const rows = renderTimelineEntries(runVisible, runOptions);
        if (expanded && run.runId === currentRunId) rows.push(...renderLiveTail(visible, pendingSteps, tailLive, runOptions));
        const content = <>
          {rows}
          {expanded && artifactGoalId !== undefined && isTerminalRun(run.status) && (
            <RunArtifacts goalId={artifactGoalId} run={run} />
          )}
        </>;
        return <div className="timeline-run-block" id={`timeline-run-${encodeURIComponent(run.runId)}`} key={run.runId} data-run-id={run.runId}>
          <Collapsible open={expanded} onOpenChange={open => setExpandedRuns(current => new Map(current).set(run.runId, open))}>
            <div className="timeline-run-header">
              <CollapsibleTrigger asChild><Button variant="ghost" className={cn("timeline-run-summary", chip.state)} data-item-id={run.itemId} aria-current={run.runId === currentRunId ? "true" : undefined}>
                <ChevronRight data-icon="inline-start" className={cn(expanded && "rotate-90")} />
                <strong>Run {run.position.runOrder + 1}</strong>
                {run.runId === currentRunId && <span className="text-muted-foreground">Current</span>}
                <span className={`timeline-run-status ui-chip ${chip.tone}`}><RunStatusIcon status={chip.state} />{chip.label}</span>
                {run.queuedStart && <span className="timeline-run-result">Started from queue</span>}
                {showHeaderDetail && runResult !== undefined && <span className="timeline-run-result">{runResult}</span>}
                {showHeaderDetail && detail?.code && <code className="timeline-run-error-code">{detail.code}</code>}
              </Button></CollapsibleTrigger>
              {!retryInTerminal && retryButton}
            </div>
            <CollapsibleContent forceMount>{content}</CollapsibleContent>
          </Collapsible>
        </div>;
      })}
      {!projection.items.some(item => item.kind === "run") && (() => {
        const { reasoningByUnit, activeStageId, activeStageReasoning, tailLive } = partitionReasoningForEntries(projection.items, unpositionedLive);
        const flatOptions: TimelineRenderOptions = {
          ...options,
          reasoningByUnit,
          consumedReasoningUnits: new Set<string>(),
          ...(activeStageId === undefined ? {} : { activeStageId }),
          ...(activeStageReasoning.length === 0 ? {} : { activeStageReasoning }),
        };
        return <>
          {[...renderTimelineEntries(projection.items.filter(item => liveOrderOf(item) === undefined), flatOptions),
            ...renderLiveTail(projection.items, pendingSteps, tailLive, flatOptions)]}
        </>;
      })()}
      {savedContentCount === 0 && (
        <div className="timeline-date"><span />No saved activity in this window<span /></div>
      )}
      {newerItemCount > 0 && onLoadNewer !== undefined && (
        <div className="history-note">
          <span>{newerItemCount} newer items</span>
          <Button variant="ghost" size="sm" type="button" onClick={onLoadNewer}>Load newer activity</Button>
        </div>
      )}
    </div>
  );
}

function selectActionProgress(
  entries: readonly SessionTimelineEntry[],
  runId: string,
  progressByItem: ReadonlyMap<string, readonly ExecutionProgressEntry[]>,
): { readonly inProgress: boolean; readonly latestToolStartOrder?: number } {
  let inProgress = false;
  let latestToolStartOrder: number | undefined;
  for (const entry of entries) {
    if (entry.kind !== "activity" || entry.runId !== runId) continue;
    const progress = progressByItem.get(entry.itemId) ?? [];
    for (const member of entry.group.members) {
      if (member.status === "running" || member.status === "retrying" || member.status === "pending-result") {
        inProgress = true;
      }
      for (const event of progress) {
        const matches = event.actionId !== undefined
          ? event.actionId === member.actionId
          : event.executionUnitId !== undefined && event.executionUnitId === member.executionUnitId;
        if (matches && event.kind === "tool_started"
          && (latestToolStartOrder === undefined || event.order > latestToolStartOrder)) {
          latestToolStartOrder = event.order;
        }
      }
    }
  }
  return { inProgress, ...(latestToolStartOrder === undefined ? {} : { latestToolStartOrder }) };
}

function ExecutionStatusLine({ label, connected, runId }: {
  readonly label: string;
  readonly connected: boolean;
  readonly runId: string;
}) {
  return <div className="timeline-fact timeline-step-summary" data-run-id={runId} role="status">
    <TraceLine status={connected ? "running" : undefined}>
      <TraceIcon>{connected ? <LoaderCircle className="activity-spinner" /> : <Clock3 />}</TraceIcon>
      <TraceTitle>{label}</TraceTitle>
    </TraceLine>
  </div>;
}

function StepProgressDetails({ entries, active, currentInHeading = false, streamConnected, onOpenTrajectory }: {
  readonly entries: readonly ExecutionProgressEntry[];
  readonly active: boolean;
  /** 当前阶段标签已作为折叠标题展示，日志不再重复该行。 */
  readonly currentInHeading?: boolean;
  readonly streamConnected: boolean;
  readonly onOpenTrajectory: SessionTimelineProps["onOpenTrajectory"];
}) {
  const current = entries.at(-1)!;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  const seconds = Math.max(0, Math.floor((now - current.startedAt) / 1000));
  const elapsed = seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const silent = active && streamConnected && current.kind === "model_started"
    && now - current.lastObservedAt >= 60_000;
  // 当前阶段标签已作为折叠标题展示时，日志不再重复该行。
  const earlier = active && currentInHeading ? entries.slice(0, -1) : entries;
  return <div className="timeline-step-progress">
    {earlier.length > 0 && <ol>{earlier.map(entry => <li key={entry.id}>
      <span>{entry.label}</span>
      <time dateTime={new Date(entry.lastObservedAt).toISOString()}>{new Date(entry.lastObservedAt).toLocaleTimeString("en-GB")}</time>
      {entry.executionUnitId !== undefined && onOpenTrajectory !== undefined && <Button variant="ghost" size="sm"
        className="timeline-step-inspect" aria-label={`Inspect ${entry.label}`}
        onClick={() => onOpenTrajectory({ runId: entry.runId, executionUnitId: entry.executionUnitId! })}>
        <ArrowUpRight size={13} aria-hidden="true" />
      </Button>}
    </li>)}</ol>}
    {active && <p>{streamConnected ? current.detail : "Reconnecting. Showing the last observed operation."}</p>}
    {active && <div className="timeline-step-meta">
      <small>{streamConnected ? "Connected" : "Disconnected"}, Last event {new Date(current.lastObservedAt).toLocaleTimeString("en-GB")}</small>
      <small title={current.hasSourceTime ? "Time since the model request started" : "Time since this event was observed"}>
        {current.hasSourceTime ? elapsed : `Observed ${elapsed}`}
      </small>
      {current.executionUnitId !== undefined && currentInHeading && onOpenTrajectory !== undefined && <Button variant="ghost" size="sm"
        className="timeline-step-inspect" aria-label={`Inspect ${current.label}`}
        onClick={() => onOpenTrajectory({ runId: current.runId, executionUnitId: current.executionUnitId! })}>
        <ArrowUpRight size={13} aria-hidden="true" />
      </Button>}
    </div>}
    {silent && <NoResponseWarning />}
  </div>;
}

type TimelineRenderOptions = {
    readonly terminalRetry?: React.ReactNode;
    readonly currentRunId: string;
    readonly stages: SessionTimelineProjection["stages"];
    readonly actionGroups: SessionTimelineProjection["actionGroups"];
    readonly runStatus: SessionTimelineProps["runStatus"];
    readonly streamConnected: boolean;
    readonly showExecutionFacts: boolean;
    readonly brandMark: string;
    readonly supervisor: boolean;
    readonly expandedGroups: ReadonlyMap<string, boolean>;
    readonly progressByItem: ReadonlyMap<string, readonly ExecutionProgressEntry[]>;
    readonly liveTextByMessageId: ReadonlyMap<string, LiveTextEntry>;
    readonly latestProgressId: number | undefined;
    readonly onToggleGroup: (groupId: string, expanded: boolean) => void;
    readonly onOpenTrajectory: SessionTimelineProps["onOpenTrajectory"];
    readonly onOpenArchitectureReference: SessionTimelineProps["onOpenArchitectureReference"];
    readonly onOpenArchitectureProposal: SessionTimelineProps["onOpenArchitectureProposal"];
    readonly laterAnswers: ReadonlyMap<string, string>;
    readonly onLoadEarlier: SessionTimelineProps["onLoadEarlier"];
    readonly onLoadNewer: SessionTimelineProps["onLoadNewer"];
    readonly olderAvailable: boolean;
    readonly newerItemCount: number;
    readonly reasoningByUnit?: ReadonlyMap<string, readonly Extract<SessionTimelineEntry, { kind: "live-preview" }>[]>;
    readonly consumedReasoningUnits?: Set<string>;
    readonly activeStageId?: string;
    readonly activeStageReasoning?: readonly Extract<SessionTimelineEntry, { kind: "live-preview" }>[];
};


function renderCorrectionGroup(entries: readonly Extract<SessionTimelineEntry, { kind: "fact" }>[], options: TimelineRenderOptions) {
  if (!options.showExecutionFacts) return null;
  const first = entries[0]!;
  return <TraceCollapsible key={`corrections:${first.itemId}`} className="timeline-fact" data-run-id={first.runId} data-item-id={first.itemId}>
    <TraceCollapsibleTrigger className="timeline-step-trigger"><TraceLine>
      <TraceIcon><span className="timeline-fact-dot" /></TraceIcon>
      <TraceTitle>Model output corrections</TraceTitle><TraceDescription>{entries.length} attempts recorded</TraceDescription>
    </TraceLine></TraceCollapsibleTrigger>
    <TraceCollapsibleContent><Trace>{entries.map(entry => renderEntry(entry, options))}</Trace></TraceCollapsibleContent>
  </TraceCollapsible>;
}

function correctionEnd(items: readonly SessionTimelineEntry[], start: number): number {
  const first = items[start];
  if (first?.kind !== "fact"
    || first.eventType !== "model_repair_feedback_recorded"
    || first.executionUnitId === undefined) return start + 1;
  let end = start + 1;
  while (end < items.length && continuesCorrection(items[end], first)) end++;
  return end;
}

function continuesCorrection(
  next: SessionTimelineEntry | undefined,
  first: Extract<SessionTimelineEntry, { kind: "fact" }>,
): boolean {
  return next?.kind === "fact"
    && next.eventType === first.eventType
    && next.runId === first.runId
    && next.executionUnitId === first.executionUnitId
    && next.stageId === first.stageId;
}

function renderEntryList(items: readonly SessionTimelineEntry[], options: TimelineRenderOptions): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  for (let index = 0; index < items.length;) {
    const end = correctionEnd(items, index);
    nodes.push(end - index > 1
      ? renderCorrectionGroup(items.slice(index, end) as Extract<SessionTimelineEntry, { kind: "fact" }>[], options)
      : renderEntry(items[index]!, options, "all"));
    index = end;
  }
  return nodes;
}

interface StageSection {
  readonly key: string;
  readonly title: string;
  readonly stageId: string;
  readonly revision?: number;
  readonly entries: SessionTimelineEntry[];
}

interface StageFacts {
  readonly stages: Map<string, { title: string; revision?: number }>;
  readonly stageOutcomes: Map<string, string>;
  readonly stageRevisions: Map<string, Set<number>>;
  readonly unitStages: Map<string, Set<string>>;
}

type StagePresentation = ReturnType<typeof selectStageSectionPresentation>;

function entryStageOf(entry: SessionTimelineEntry): string | undefined {
  if (entry.kind === "activity") return entry.group.stageId;
  if (entry.kind === "fact" || entry.kind === "lookup" || entry.kind === "message") return entry.stageId;
  return undefined;
}

function entryUnitsOf(entry: SessionTimelineEntry): readonly (string | undefined)[] {
  if (entry.kind === "activity") return entry.group.members.map((member) => member.executionUnitId);
  if (entry.kind === "fact" || entry.kind === "lookup") return [entry.executionUnitId];
  return [];
}

function recordStageFact(fact: Extract<SessionTimelineEntry, { kind: "fact" }>, facts: StageFacts): void {
  if (fact.stageId === undefined) return;
  if (fact.eventType === "run_stage_accepted" || fact.eventType === "run_stage_rejected") {
    facts.stageOutcomes.set(`${fact.runId}:${fact.stageId}:${fact.stageRevision ?? ""}`, fact.eventType);
  }
  if (fact.stageRevision === undefined) return;
  const key = `${fact.runId}:${fact.stageId}`;
  const revisions = facts.stageRevisions.get(key) ?? new Set<number>();
  revisions.add(fact.stageRevision);
  facts.stageRevisions.set(key, revisions);
}

function addUnitStage(
  unit: string | undefined,
  stageId: string,
  runId: string,
  unitStages: Map<string, Set<string>>,
): void {
  if (unit === undefined) return;
  const key = `${runId}:${unit}`;
  const owned = unitStages.get(key) ?? new Set<string>();
  owned.add(stageId);
  unitStages.set(key, owned);
}

function collectStageFacts(
  items: readonly SessionTimelineEntry[],
  stages: SessionTimelineProjection["stages"],
): StageFacts {
  const facts: StageFacts = {
    stages: new Map(),
    stageOutcomes: new Map(),
    stageRevisions: new Map(),
    unitStages: new Map(),
  };
  for (const entry of items) {
    if (entry.kind === "fact") recordStageFact(entry, facts);
    const stageId = entryStageOf(entry);
    if (stageId === undefined) continue;
    for (const unit of entryUnitsOf(entry)) addUnitStage(unit, stageId, entry.runId, facts.unitStages);
  }
  for (const stage of stages) {
    if (stage.target === undefined) continue;
    facts.stages.set(`${stage.runId}:${stage.stageId}`, {
      title: stage.target,
      ...(stage.revision === undefined ? {} : { revision: stage.revision }),
    });
  }
  return facts;
}

function repairOwnedStage(entry: SessionTimelineEntry, facts: StageFacts): string | undefined {
  if (entry.kind !== "fact"
    || entry.eventType !== "model_repair_feedback_recorded"
    || entry.executionUnitId === undefined) return undefined;
  const owned = facts.unitStages.get(`${entry.runId}:${entry.executionUnitId}`);
  if (owned === undefined || owned.size !== 1) return undefined;
  return [...owned][0];
}

function entryStageId(
  entry: SessionTimelineEntry,
  facts: StageFacts,
  section: StageSection | undefined,
): string | undefined {
  const direct = entryStageOf(entry);
  if (direct !== undefined) return direct;
  const candidate = repairOwnedStage(entry, facts);
  if (candidate === undefined) return undefined;
  if ((facts.stageRevisions.get(`${entry.runId}:${candidate}`)?.size ?? 0) > 1) return undefined;
  return stageSectionMatches(section, candidate, entry) ? candidate : undefined;
}

function stageSectionMatches(
  section: StageSection | undefined,
  stageId: string,
  entry: SessionTimelineEntry,
): boolean {
  return section?.stageId === stageId && section.entries[0]?.runId === entry.runId;
}

function stageSectionFor(
  stage: { readonly title: string; readonly revision?: number },
  stageId: string,
  entry: SessionTimelineEntry,
): StageSection {
  return {
    key: `stage:${entry.runId}:${stageId}:${stage.revision ?? ""}:${entry.itemId}`,
    title: stage.title,
    stageId,
    ...(stage.revision === undefined ? {} : { revision: stage.revision }),
    entries: [],
  };
}

function repeatedAcceptedSection(
  continued: boolean,
  incomplete: boolean,
  entries: readonly SessionTimelineEntry[],
): boolean {
  if (!continued || incomplete) return false;
  return entries.every((entry) => entry.kind === "fact" && entry.eventType === "run_stage_accepted");
}

function stageContextStatus(
  context: SessionTimelineProjection["stages"][number] | undefined,
  revision: number | undefined,
): SessionTimelineProjection["stages"][number]["status"] | undefined {
  return context !== undefined && context.revision === revision ? context.status : undefined;
}

function stageDetails(
  entries: readonly SessionTimelineEntry[],
  options: TimelineRenderOptions,
): readonly SessionTimelineEntry[] {
  return entries.filter((entry) => entry.kind !== "fact"
    || (entry.eventType !== "run_stage_declared"
      && entry.eventType !== "run_stage_accepted"
      && (options.showExecutionFacts
        || (entry.eventType !== "model_repair_feedback_recorded"
          && !(entry.eventType === "run_stage_rejected"
            && entry.detail === undefined
            && !options.progressByItem.has(entry.itemId))))));
}

function stageActivityCount(entries: readonly SessionTimelineEntry[]): number {
  let count = 0;
  for (const entry of entries) {
    if (entry.kind === "activity") count += entry.group.members.length;
  }
  return count;
}

function stageStatusLabel(status: StagePresentation["status"]): string {
  if (status === "attention") return "Needs attention";
  if (status === "completed") return "Accepted";
  if (status === "running") return "In progress";
  if (status === "rejected") return "Stage revised";
  return "Recorded";
}

function stageStatusIcon(presentation: StagePresentation): React.ReactNode {
  if (presentation.status === "attention") return <CircleAlert />;
  if (presentation.animate) return <LoaderCircle className="activity-spinner" />;
  if (presentation.status === "completed") return <Check />;
  if (presentation.status === "rejected") return <RotateCw />;
  return <Circle className="activity-state-dot" fill="currentColor" stroke="none" />;
}

function stageLineStatus(presentation: StagePresentation): "running" | "error" | undefined {
  if (presentation.animate) return "running";
  return presentation.status === "attention" ? "error" : undefined;
}

function StageHeading({
  presentation,
  title,
  continued,
  activityCount,
  incomplete,
}: {
  readonly presentation: StagePresentation;
  readonly title: string;
  readonly continued: boolean;
  readonly activityCount: number;
  readonly incomplete: boolean;
}) {
  return (
    <TraceLine className="timeline-stage-line" status={stageLineStatus(presentation)}>
      <TraceIcon>{stageStatusIcon(presentation)}</TraceIcon>
      <span className="timeline-stage-copy">
        <TraceTitle title={title}>{title}</TraceTitle>
        {continued && <TraceDescription>Continued</TraceDescription>}
        {activityCount > 0 && <TraceDescription>{activityCount} {activityCount === 1 ? "activity" : "activities"}</TraceDescription>}
        <TraceDescription>{stageStatusLabel(presentation.status)}</TraceDescription>
        {!continued && incomplete && <TraceDescription>Earlier steps not loaded</TraceDescription>}
      </span>
    </TraceLine>
  );
}

function prepareStageSection(
  section: StageSection,
  facts: StageFacts,
  options: TimelineRenderOptions,
  seenSections: Set<string>,
): StageSectionPreparation | undefined {
  const { entries, stageId, revision } = section;
  const firstEntry = entries[0];
  const identity = stageSectionIdentity(firstEntry?.runId, stageId, revision);
  const continued = seenSections.has(identity);
  seenSections.add(identity);
  const context = options.stages.find((stage) =>
    stage.runId === firstEntry?.runId && stage.stageId === stageId);
  const incomplete = context?.completeWithinPage === false;
  if (repeatedAcceptedSection(continued, incomplete, entries)) return undefined;
  return {
    firstEntry,
    identity,
    continued,
    incomplete,
    presentation: selectStageSectionPresentation({
      entries,
      currentRunId: options.currentRunId,
      runStatus: options.runStatus,
      newerItemCount: options.newerItemCount,
      contextStatus: stageContextStatus(context, revision),
      outcome: facts.stageOutcomes.get(`${firstEntry?.runId}:${stageId}:${revision ?? ""}`),
      continued,
    }),
  };
}

interface StageSectionPreparation {
  readonly firstEntry: SessionTimelineEntry | undefined;
  readonly identity: string;
  readonly continued: boolean;
  readonly incomplete: boolean;
  readonly presentation: StagePresentation;
}

function renderStageSection(
  section: StageSection,
  facts: StageFacts,
  options: TimelineRenderOptions,
  seenSections: Set<string>,
): React.ReactNode | undefined {
  const prepared = prepareStageSection(section, facts, options, seenSections);
  if (prepared === undefined) return undefined;
  const chrome = stageSectionChrome(
    section,
    prepared.presentation,
    section.entries,
    options,
  );
  return (
    <StageSectionBody
      key={section.key}
      section={section}
      prepared={prepared}
      chrome={chrome}
      options={options}
    />
  );
}

function StageSectionBody({
  section,
  prepared,
  chrome,
  options,
}: {
  readonly section: StageSection;
  readonly prepared: StageSectionPreparation;
  readonly chrome: StageSectionChrome;
  readonly options: TimelineRenderOptions;
}) {
  const { presentation, continued, incomplete, firstEntry } = prepared;
  const detailId = `stage-detail-${encodeURIComponent(section.key)}`;
  const heading = (
    <StageHeading
      presentation={presentation}
      title={section.title}
      continued={continued}
      activityCount={stageActivityCount(section.entries)}
      incomplete={incomplete}
    />
  );
  if (!chrome.hasDetails) {
    return (
      <div
        className={cn("flex w-full min-w-0 flex-col timeline-stage", presentation.status)}
        data-stage-id={section.stageId}
        data-item-id={firstEntry?.itemId}
        data-run-id={firstEntry?.runId}
      >
        {heading}
      </div>
    );
  }
  return (
    <TraceCollapsible open={chrome.expanded} onOpenChange={(open) => options.onToggleGroup(section.key, open)}
      className={cn("timeline-stage", presentation.status)} data-stage-id={section.stageId}
      data-item-id={firstEntry?.itemId} data-run-id={firstEntry?.runId}>
      <TraceCollapsibleTrigger className="timeline-stage-heading" aria-expanded={chrome.expanded} aria-controls={detailId}>
        {heading}
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <Trace className="timeline-stage-activities" id={detailId}>
          {chrome.detailNodes}
        </Trace>
      </TraceCollapsibleContent>
      {chrome.showAttention && (
        <Trace className="timeline-stage-activities">
          {chrome.attentionNodes}
        </Trace>
      )}
    </TraceCollapsible>
  );
}

interface StageSectionChrome {
  readonly expanded: boolean;
  readonly detailNodes: readonly React.ReactNode[];
  readonly attentionNodes: readonly React.ReactNode[];
  readonly hasDetails: boolean;
  readonly showAttention: boolean;
}

function isRenderableNode(node: React.ReactNode): boolean {
  return node !== null && node !== undefined && node !== false && node !== true;
}

function stageSectionChrome(
  section: StageSection,
  presentation: StagePresentation,
  entries: readonly SessionTimelineEntry[],
  options: TimelineRenderOptions,
): StageSectionChrome {
  const details = stageDetails(entries, options);
  const collapsedOptions = { ...options, onLoadEarlier: undefined, onLoadNewer: undefined };
  const trailingReasoningNodes = section.stageId === options.activeStageId
    && presentation.status === "running"
    && options.activeStageReasoning !== undefined
    ? options.activeStageReasoning.map((entry) => renderLiveReasoningBlock(entry, options))
    : [];
  const detailNodes = [
    ...renderEntryList(details, collapsedOptions),
    ...trailingReasoningNodes,
  ].filter(isRenderableNode);
  const expanded = options.expandedGroups.get(section.key) ?? (presentation.animate || presentation.attention.length > 0);
  const hasDetails = detailNodes.length > 0;
  const attentionNodes = hasDetails && !expanded
    ? presentation.attention
        .filter((entry) => options.showExecutionFacts
          || entry.kind !== "fact"
          || entry.eventType !== "run_stage_rejected"
          || entry.detail !== undefined
          || options.progressByItem.has(entry.itemId))
        .map((entry) => renderEntry(entry, collapsedOptions, "attention"))
        .filter(isRenderableNode)
    : [];
  return {
    expanded,
    detailNodes,
    attentionNodes,
    hasDetails,
    showAttention: attentionNodes.length > 0,
  };
}

function renderTimelineEntries(items: readonly SessionTimelineEntry[], options: TimelineRenderOptions) {
  const facts = collectStageFacts(items, options.stages);
  const state: SectionRenderingState = {
    rendered: [],
    seenSections: new Set<string>(),
  };
  for (let index = 0; index < items.length; index++) {
    index = advanceSection(items, index, options, facts, state);
  }
  flushSection(state, facts, options);
  return groupRenderedNodes(state.rendered);
}

interface SectionRenderingState {
  readonly rendered: React.ReactNode[];
  readonly seenSections: Set<string>;
  section?: StageSection;
}

function flushSection(state: SectionRenderingState, facts: StageFacts, options: TimelineRenderOptions): void {
  if (state.section === undefined) return;
  const node = renderStageSection(state.section, facts, options, state.seenSections);
  if (node !== undefined) state.rendered.push(node);
  state.section = undefined;
}

function advanceSection(
  items: readonly SessionTimelineEntry[],
  index: number,
  options: TimelineRenderOptions,
  facts: StageFacts,
  state: SectionRenderingState,
): number {
  const entry = items[index]!;
  if (entry.kind === "fact" && entry.eventType === "decision_received") return index;
  const stageId = entryStageId(entry, facts, state.section);
  const stageKey = stageId === undefined ? undefined : `${entry.runId}:${stageId}`;
  declareStage(entry, stageKey, facts, state, options);
  const stage = stageKey === undefined ? undefined : facts.stages.get(stageKey);
  if (stage === undefined || stageId === undefined) {
    flushSection(state, facts, options);
    const end = correctionEnd(items, index);
    state.rendered.push(end - index > 1
      ? renderCorrectionGroup(items.slice(index, end) as Extract<SessionTimelineEntry, { kind: "fact" }>[], options)
      : renderEntry(entry, options));
    return end - 1;
  }
  if (!stageSectionMatches(state.section, stageId, entry)) {
    flushSection(state, facts, options);
    state.section = stageSectionFor(stage, stageId, entry);
  }
  state.section!.entries.push(entry);
  return index;
}

function declareStage(
  entry: SessionTimelineEntry,
  stageKey: string | undefined,
  facts: StageFacts,
  state: SectionRenderingState,
  options: TimelineRenderOptions,
): void {
  if (entry.kind !== "fact" || entry.eventType !== "run_stage_declared"
    || stageKey === undefined || entry.stageTarget === undefined) return;
  flushSection(state, facts, options);
  facts.stages.set(stageKey, {
    title: entry.stageTarget,
    ...(entry.stageRevision === undefined ? {} : { revision: entry.stageRevision }),
  });
}

function isTraceNode(node: React.ReactNode): boolean {
  return React.isValidElement(node) && (node.type === TraceCollapsible || node.type === ActivityGroupRow);
}

function groupRenderedNodes(rendered: readonly React.ReactNode[]): React.ReactNode[] {
  const grouped: React.ReactNode[] = [];
  let trace: React.ReactNode[] = [];
  const flushTrace = () => {
    if (trace.length === 0) return;
    grouped.push(<Trace className="timeline-execution" key={`trace:${grouped.length}`}>{trace}</Trace>);
    trace = [];
  };
  for (const node of rendered) {
    if (isTraceNode(node)) trace.push(node);
    else if (node !== null) {
      flushTrace();
      grouped.push(node);
    }
  }
  flushTrace();
  return grouped;
}

function renderLiveReasoningBlock(
  item: Extract<SessionTimelineEntry, { kind: "live-preview" }>,
  options: TimelineRenderOptions,
): React.ReactNode {
  const expanded = options.expandedGroups.get(item.itemId) ?? false;
  const status = item.active ? "running" : "completed";
  const statusLabel = item.active ? (options.streamConnected ? "In progress" : "Reconnecting") : "Ready";
  const icon = item.active
    ? (options.streamConnected ? <LoaderCircle className="activity-spinner" /> : <Clock3 />)
    : <Lightbulb />;
  const detailId = `reasoning-detail-${item.itemId.replace(/[^A-Za-z0-9_-]/gu, "-")}`;
  return (
    <TraceCollapsible
      key={item.itemId}
      open={expanded}
      onOpenChange={(open) => options.onToggleGroup(item.itemId, open)}
      className={cn("timeline-activity", "timeline-thinking", status)}
      data-category="think"
      data-item-id={item.itemId}
      data-run-id={item.runId}
    >
      <TraceCollapsibleTrigger className="timeline-activity-heading" aria-expanded={expanded} aria-controls={detailId}>
        <TraceLine status={item.active ? "running" : undefined}>
          <TraceIcon className="timeline-activity-marker">{icon}</TraceIcon>
          <TraceTitle>Thinking</TraceTitle>
        </TraceLine>
        <span className={cn("timeline-activity-status", status)}>{statusLabel}</span>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent id={detailId}>
        <div className="message-body markdown-body timeline-activity-member-think" data-selection-content tabIndex={-1}>
          <AssistantMarkdown content={item.content} />
          {item.truncated ? <small className="candidate-settlement-note">Preview truncated</small>
            : item.active && <span className="cursor" />}
        </div>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}

function takeUnitReasoning(
  executionUnitId: string | undefined,
  options: TimelineRenderOptions,
): React.ReactNode | null {
  if (executionUnitId === undefined || options.reasoningByUnit === undefined || options.consumedReasoningUnits === undefined) {
    return null;
  }
  if (options.consumedReasoningUnits.has(executionUnitId)) return null;
  const entries = options.reasoningByUnit.get(executionUnitId);
  if (entries === undefined || entries.length === 0) return null;
  options.consumedReasoningUnits.add(executionUnitId);
  return <>{entries.map((entry) => renderLiveReasoningBlock(entry, options))}</>;
}

function renderEntry(item: SessionTimelineEntry, options: TimelineRenderOptions, stageMembers?: "all" | "attention") {
  if (item.kind === "run") return null;

  if (item.kind === "message" || (item.kind === "live-preview" && item.channel !== "reasoning")) {
    const presentationKey = item.kind === "message" ? item.presentationKey : textPresentationKey(item);
    return <SessionMessage key={presentationKey} entry={item} brandMark={options.brandMark}
      supervisorAnswer={options.supervisor && item.runId === options.currentRunId && item.kind === "message"
        && item.role === "assistant" && item.purpose === "answer"}
      laterAnswerId={options.laterAnswers.get(item.itemId)}
      onOpenArchitectureReference={options.onOpenArchitectureReference}
      onOpenArchitectureProposal={options.onOpenArchitectureProposal}
      preview={options.liveTextByMessageId.get(item.itemId)}
      outputExpanded={options.expandedGroups.get(presentationKey) ?? false} onToggleGroup={options.onToggleGroup} />;
  }

  if (item.kind === "activity") {
    const attention = item.group.members.some(member => needsAttentionStatus(member.status));
    const expanded = options.expandedGroups.get(item.group.id)
      ?? (item.group.category === "think" || (item.group.status !== "partial-failure" && attention
        && item.group.members.some(member => member.toolId !== "execute_program")));
    const effectiveStageMembers = item.group.category === "think" ? undefined : stageMembers;
    const showsMemberRows = effectiveStageMembers !== undefined || item.group.members.length > 1;
    const preceding = showsMemberRows
      ? null
      : takeUnitReasoning(item.group.members[0]?.executionUnitId, options);
    const row = (
      <ActivityGroupRow
        key={item.itemId}
        itemId={item.itemId}
        runId={item.runId}
        group={item.group}
        incomplete={item.group.members.some(member => options.actionGroups.some(context => context.runId === item.runId
          && context.actionId === member.actionId && !context.completeWithinPage))}
        expanded={expanded}
        onToggle={() => options.onToggleGroup(item.group.id, !expanded)}
        stageMembers={effectiveStageMembers}
        expandedMembers={options.expandedGroups}
        onToggleMember={options.onToggleGroup}
        onOpenTrajectory={options.onOpenTrajectory}
        renderPrecedingReasoning={showsMemberRows ? (unitId) => takeUnitReasoning(unitId, options) : undefined}
        progress={item.group.category !== "think" || options.showExecutionFacts ? options.progressByItem.get(item.itemId) : undefined}
        progressActive={options.progressByItem.get(item.itemId)?.at(-1)?.id === options.latestProgressId}
        streamConnected={options.streamConnected}
      />
    );
    return preceding === null ? row : <React.Fragment key={item.itemId}>{preceding}{row}</React.Fragment>;
  }

  if (item.kind === "interaction") {
    return (
      <article className="timeline-interaction" key={item.itemId} data-item-id={item.itemId} data-run-id={item.runId}>
        <span className="timeline-fact-marker" aria-hidden="true" />
        <div className="timeline-fact-content">
          <strong>{interactionLabel(item.interactionKind)}</strong>
        </div>
        <small>Reply below</small>
      </article>
    );
  }

  if (item.kind === "lookup") {
    const expanded = options.expandedGroups.get(item.itemId) ?? item.status === "failed";
    const status = item.status === "not_found" ? "Not found"
      : item.status === "failed" ? "Failed" : item.status === "completed" ? "Completed" : "Requested";
    const summary = item.status === "not_found" ? "No matching records"
      : item.status === "failed" ? "The lookup could not be completed"
        : item.status === "completed" ? "Matching history found" : "Result not in loaded history";
    const detailId = `lookup-detail-${encodeURIComponent(item.itemId)}`;
    return <TraceCollapsible key={item.itemId} open={expanded} onOpenChange={open => options.onToggleGroup(item.itemId, open)}
      className={cn("timeline-fact", "timeline-lookup", item.status)} data-item-id={item.itemId} data-run-id={item.runId}>
      <TraceCollapsibleTrigger className="timeline-step-trigger" aria-expanded={expanded} aria-controls={detailId}>
        <TraceLine status={item.status === "failed" ? "error" : undefined}>
          <TraceIcon><span className="timeline-fact-dot" /></TraceIcon>
          <TraceTitle>Look up history</TraceTitle>
          <TraceDescription>{summary}</TraceDescription>
          <TraceDescription>{status}</TraceDescription>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent id={detailId}>
        <div className="timeline-fact-content">
          <span>Request: {item.request ?? (item.requestDetail === undefined ? "Request is outside the loaded history" : item.requestDetail)}</span>
          <span>Result: {status}</span>
          {item.resultDetail !== undefined && <span className="timeline-fact-detail">{item.resultDetail}</span>}
          {item.errorCode !== undefined && <code>{item.errorCode}</code>}
          {options.onOpenTrajectory !== undefined && item.executionUnitId !== undefined && <Button variant="ghost" size="sm"
            type="button" onClick={() => options.onOpenTrajectory?.({ runId: item.runId, executionUnitId: item.executionUnitId! })}>
            <ArrowUpRight data-icon="inline-start" aria-hidden="true" />View trajectory
          </Button>}
        </div>
      </TraceCollapsibleContent>
    </TraceCollapsible>;
  }

  if (item.kind === "fact") {
    if (["run_created", "run_started", "run_completed", "run_failed", "run_cancelled", "decision_received"].includes(item.eventType)) return null;
    if (!options.showExecutionFacts && technicalEventTypes.has(item.eventType)) return null;
    const lastProgress = options.progressByItem.get(item.itemId)?.at(-1);
    const correcting = item.eventType === "model_repair_feedback_recorded" && lastProgress?.id === options.latestProgressId
      && lastProgress?.kind === "model_started";
    return (
      <TraceCollapsible defaultOpen={failureEventTypes.has(item.eventType)} className={cn("timeline-fact", item.eventType)} key={item.itemId} data-item-id={item.itemId} data-run-id={item.runId} title="Saved activity">
        <TraceCollapsibleTrigger className="timeline-step-trigger">
          <TraceLine><TraceIcon><span className="timeline-fact-dot" /></TraceIcon><TraceTitle>{item.eventType === "model_repair_feedback_recorded" ? correcting ? "Retrying model response" : "Model output correction recorded" : item.title}</TraceTitle></TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          {item.detail !== undefined && <span className="timeline-fact-detail">{item.detail}</span>}
          {item.eventType === "run_stage_declared" && item.stageTarget !== undefined && <span className="timeline-stage-target">{item.stageTarget}</span>}
          {options.progressByItem.has(item.itemId) && <StepProgressDetails entries={options.progressByItem.get(item.itemId)!}
            active={options.progressByItem.get(item.itemId)?.at(-1)?.id === options.latestProgressId}
            streamConnected={options.streamConnected} onOpenTrajectory={options.onOpenTrajectory} />}
        </TraceCollapsibleContent>
      </TraceCollapsible>
    );
  }

  if (item.kind === "terminal") {
    return (
      <div className={`timeline-terminal ${item.status}`} key={item.itemId} data-item-id={item.itemId} data-run-id={item.runId}>
        <RunStatusIcon status={item.status} />
        <div className="timeline-terminal-copy">
          <span>{item.status === "completed" ? "Run finished" : item.status === "failed" ? "Run failed" : "Run stopped"}</span>
          {item.detail !== undefined && <p className="timeline-terminal-detail">
            {item.detail.code !== undefined && <code>{item.detail.code}: </code>}
            {item.detail.message}
          </p>}
          {options.terminalRetry}
        </div>
      </div>
    );
  }

  return renderLiveReasoningBlock(item, options);
}

/**
 * 可展开的真实工具活动组。
 *
 * @remarks
 * 调用方可按组和调用身份保存展开状态；多调用组中的每条调用独立展开。运行图标遵循系统减少动态效果设置；重试、待保存、审批和失败各有独立图标。
 * 显式 Think 展示已提交的公开摘要，工具图标按操作区分。Activity 成员只携带安全摘要与来源身份；
 * 程序详情仅在用户展开后按固定水位读取。同一 Action 的授权、执行、重试与结果记录只在展开
 * 详情中显示；历史组保持折叠，等待审批的组保留醒目的 `Awaiting approval` 状态。
 *
 * @param props - 活动组身份、展开状态、可选的同组实时进度、连接状态与 Trajectory 定位回调。
 * @returns 可展开的活动组行，或阶段内独立呈现的调用条目。
 * @example
 * ```tsx
 * <ActivityGroupRow itemId="activity:action:run-1:a1" runId="run-1" group={group} expanded={false} onToggle={() => {}} />
 * ```
 */
export function ActivityGroupRow({
  itemId,
  runId,
  group,
  expanded,
  onToggle,
  stageMembers,
  expandedMembers,
  onToggleMember,
  onOpenTrajectory,
  renderPrecedingReasoning,
  progress,
  progressActive = false,
  streamConnected = false,
  incomplete = false,
}: {
  /** 已加载成员只覆盖 Action 的部分来源；折叠时仍提示详情不完整。 */
  readonly incomplete?: boolean;
  readonly progress?: readonly ExecutionProgressEntry[];
  readonly progressActive?: boolean;
  readonly streamConnected?: boolean;
  readonly itemId: string;
  readonly runId: string;
  readonly group: ActivityGroup;
  readonly expanded: boolean;
  readonly onToggle: () => void;
  /** 阶段提供外层折叠，只呈现调用。阶段收起时显示需要注意的调用。 */
  readonly stageMembers?: "all" | "attention";
  /** 子条目的手动开合状态，按调用身份保存。 */
  readonly expandedMembers?: ReadonlyMap<string, boolean>;
  /** 用户展开或收起某次调用时触发。 */
  readonly onToggleMember?: (key: string, expanded: boolean) => void;
  readonly onOpenTrajectory: SessionTimelineProps["onOpenTrajectory"];
  /** 在同执行单元成员之前渲染已归属的实时思考块。 */
  readonly renderPrecedingReasoning?: (executionUnitId: string | undefined) => React.ReactNode | null;
}) {
  const detailId = `activity-detail-${group.id.replace(/[^A-Za-z0-9_-]/gu, "-")}`;
  const showMemberRows = stageMembers !== undefined || group.members.length > 1;
  const visibleMembers = stageMembers === "attention"
    ? group.members.filter(member => needsAttentionStatus(member.status)) : group.members;
  const activityIcon = group.category === "think" && group.status === "running" && !streamConnected
    ? <Clock3 /> : activityIconForStatus(group.status, group.members[0]);
  const thinking = group.category === "think";
  const statusLabel = thinking
    ? group.status === "completed" ? "Summary ready" : streamConnected === false ? "Reconnecting" : "In progress"
    : group.status === "partial-failure" && group.counts.failed === 0
      ? "Partially rejected" : activityStatusLabel(group.status);
  const settledCounts = [
    group.counts.completed > 0 && `${group.counts.completed} succeeded`,
    group.counts.failed > 0 && `${group.counts.failed} failed`,
    group.counts.rejected > 0 && `${group.counts.rejected} rejected`,
  ].filter(Boolean);
  const callCount = `${group.members.length} ${group.members.length === 1 ? "call" : "calls"}`;
  const incompleteNotice = incomplete && stageMembers === undefined
    && <div className="timeline-activity-outcome"><span>Earlier steps not loaded</span></div>;
  const members = (
    <ul className={cn("timeline-activity-members", showMemberRows && "timeline-activity-members-grouped")}
      data-item-id={stageMembers === undefined ? undefined : itemId}
      data-run-id={stageMembers === undefined ? undefined : runId}>
      {visibleMembers.map((member) => {
        const memberProgress = showMemberRows ? progress?.filter(entry => entry.actionId === undefined
          ? entry.executionUnitId === member.executionUnitId : entry.actionId === member.actionId) : undefined;
        const program = member.toolId === "execute_program";
        const renderLifecycle = (verified: boolean) => {
          const entries = program ? (member.lifecycle ?? []).filter(entry => entry.detail !== undefined
            || !["Action approved", "Tool started", "Result saved"].includes(entry.title))
            : readLifecycle(member.lifecycle ?? [], verified);
          return entries.length > 0 && <ol className="timeline-activity-member-lifecycle" aria-label="Execution details">
            {entries.map((entry, index) => <li key={index} data-kind={entry.kind}>
              <span>{entry.title}</span>{entry.detail !== undefined && <small>{entry.detail}</small>}
            </li>)}
          </ol>;
        };
        const details = <>
          {memberProgress !== undefined && memberProgress.length > 0 && (
            <StepProgressDetails entries={memberProgress}
              active={progressActive && memberProgress.at(-1)?.id === progress?.at(-1)?.id}
              streamConnected={streamConnected} onOpenTrajectory={onOpenTrajectory} />
          )}
          {program && <RecordedProgramDetails member={member} onOpenTrajectory={onOpenTrajectory} />}
          {!thinking && !program && <div className="timeline-activity-member-copy" data-selection-content tabIndex={-1}>
            {member.inputSummary !== undefined && (member.toolId === "bash" || member.inputSummary !== member.label) && (
              <code className="timeline-activity-member-command">{member.inputSummary}</code>
            )}
            {member.toolId !== undefined && (member.toolId !== member.label || group.members.length === 1) && <code className="timeline-activity-member-tool">{member.toolId}</code>}
            {member.summary !== undefined && <small className="timeline-activity-member-summary">{member.summary}</small>}
          </div>}
          {member.toolId === "read_file" ? <RecordedReadCard member={member} renderLifecycle={renderLifecycle} /> : renderLifecycle(false)}
          {member.think !== undefined && (
            <div className="message-body markdown-body timeline-activity-member-think" data-selection-content tabIndex={-1}>
              {member.think.output === undefined
                ? <p>{member.think.goal}</p>
                : <AssistantMarkdown content={member.think.output} />}
            </div>
          )}
          {member.think?.truncated === true && (
            <small className="timeline-activity-member-summary">Some Think content is omitted. View the complete event in trajectory.</small>
          )}
          {member.parentActionId !== undefined && (
            <small className="timeline-activity-member-origin">Child of {member.parentActionId}</small>
          )}
          {member.revisionRef !== undefined && (
            <small className="timeline-activity-member-origin">Revised as {member.revisionRef}</small>
          )}
          {member.recoveryRef !== undefined && (
            <small className="timeline-activity-member-origin">Recovery {member.recoveryRef}</small>
          )}
          {member.lifecycle === undefined && member.attempts.map((attempt) => (
            <small className="timeline-activity-member-attempt" key={attempt}>{attempt}</small>
          ))}
          {!program && onOpenTrajectory !== undefined && member.executionUnitId !== undefined && (
            <Button variant="ghost" size="sm"
              type="button"
              className="timeline-activity-trajectory"
              aria-label={`Open trajectory for ${member.label}`}
              title={`View trajectory for ${member.label}`}
              onClick={() => onOpenTrajectory({ runId: member.runId, executionUnitId: member.executionUnitId! })}
            >
              <ArrowUpRight size={13} aria-hidden="true" />
            </Button>
          )}
        </>;
        const memberKey = `member:${member.id}`;
        const memberExpanded = expandedMembers?.get(memberKey) ?? (!program && stageMembers !== undefined && needsAttentionStatus(member.status));
        const commandPreview = member.label === "Run shell commands" ? member.inputSummary?.split("\n", 1)[0] : undefined;
        const precedingReasoning = showMemberRows ? renderPrecedingReasoning?.(member.executionUnitId) : null;
        return (
          <React.Fragment key={member.id}>
            {precedingReasoning !== null && precedingReasoning !== undefined && (
              <li className="timeline-activity-member timeline-thinking-member">{precedingReasoning}</li>
            )}
            <li className={showMemberRows ? cn("timeline-activity-member", member.status) : undefined} data-member-id={member.id} data-action-id={member.actionId ?? ""}>
              {showMemberRows ? (
                <TraceCollapsible open={expandedMembers === undefined ? undefined : memberExpanded}
                  onOpenChange={open => onToggleMember?.(memberKey, open)}>
                  <TraceCollapsibleTrigger className="timeline-activity-member-heading hover:bg-accent hover:shadow-sm">
                    <TraceLine className="timeline-activity-member-line">
                      <TraceIcon>{activityIconForStatus(member.status, member)}</TraceIcon>
                      {commandPreview
                        ? <code className="timeline-activity-member-preview">{commandPreview}</code>
                        : <TraceTitle>{member.label}</TraceTitle>}
                    </TraceLine>
                    <TraceDescription className={cn("timeline-activity-status", member.status)}>
                      {activityStatusLabel(member.status)}
                    </TraceDescription>
                  </TraceCollapsibleTrigger>
                  {!memberExpanded && stageMembers !== undefined && needsAttentionStatus(member.status) && member.summary !== undefined && (
                    <p className="timeline-activity-alert">{member.summary}</p>
                  )}
                  <TraceCollapsibleContent className="timeline-activity-member-detail">{details}</TraceCollapsibleContent>
                </TraceCollapsible>
              ) : details}
            </li>
          </React.Fragment>
        );
      })}
    </ul>
  );
  if (stageMembers !== undefined) return members;
  return (
    <TraceCollapsible open={expanded} onOpenChange={onToggle} className={cn("timeline-activity", thinking && "timeline-thinking", group.status)}
      data-category={group.category} data-item-id={itemId} data-run-id={runId} data-group-id={group.id}>
      <TraceCollapsibleTrigger className="timeline-activity-heading" aria-expanded={expanded} aria-controls={detailId}>
        <TraceLine className={!thinking && settledCounts.length > 1 ? "timeline-activity-mixed-line" : undefined}
          status={isActiveStatus(group.status) ? "running" : group.status === "failed" || group.status === "partial-failure" ? "error" : undefined}>
          <TraceIcon className="timeline-activity-marker">
            {activityIcon}
          </TraceIcon>
          <TraceTitle title={group.summary}>{thinking ? "Thinking" : group.summary}</TraceTitle>
          {!thinking && <TraceDescription className="timeline-activity-counts">{settledCounts.length > 0 ? settledCounts.join(" / ") : callCount}</TraceDescription>}
        </TraceLine>
        <span className={cn("timeline-activity-status", group.status)}>{statusLabel}</span>
        {group.live === true && <span className="sr-only">Live</span>}
      </TraceCollapsibleTrigger>
      {incompleteNotice}
      {!expanded && group.members.some(member => needsAttentionStatus(member.status)) && (
        <p className="timeline-activity-alert">{group.members.find((member) => needsAttentionStatus(member.status))?.summary ?? activityStatusLabel(group.status)}</p>
      )}
      <TraceCollapsibleContent id={detailId}>
        {!thinking && <p className="timeline-activity-outcome">
          {group.counts.completed > 0 && <span>{group.counts.completed} succeeded</span>}
          {group.counts.failed > 0 && <span className="text-destructive">{group.counts.failed} failed</span>}
          {group.counts.rejected > 0 && <span>{group.counts.rejected} rejected</span>}
          {group.counts.waiting > 0 && <span>{group.counts.waiting} awaiting approval</span>}
          {group.live === true && <span>Live</span>}
        </p>}
        {!showMemberRows && progress !== undefined && <StepProgressDetails entries={progress} active={progressActive} streamConnected={streamConnected} onOpenTrajectory={onOpenTrajectory} />}
        {!showMemberRows && group.members.some(member => member.toolId !== "read_file" && member.toolId !== "execute_program" && member.lifecycle !== undefined && member.lifecycle.length > 0) && (
          <p className="timeline-activity-details-heading">Execution details</p>
        )}
        {members}
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}

function activityIconForStatus(status: ActivityGroupStatus, member?: ActivityGroupMember): React.ReactNode {
  if (status === "failed" || status === "partial-failure") return <CircleAlert />;
  if (status === "rejected") return <X />;
  if (status === "waiting") return <ShieldAlert />;
  if (status === "retrying") return <RotateCw />;
  if (status === "pending-result") return <Save />;
  if (status === "running") return <LoaderCircle className="activity-spinner" />;
  if (member?.category === "think") return <Lightbulb />;
  if (member?.toolId === "bash" && member.category === "explore") return <Search />;
  if (member?.toolId === "bash" || member?.toolId === "execute_program") return <Terminal />;
  if (member?.toolId === "web_fetch") return <Globe />;
  if (member?.toolId === "write_file" || member?.toolId === "edit_file") return <Pencil />;
  if (member?.toolId === "read_file" || member?.toolId === "list_directory" || member?.toolId === "find_files" || member?.toolId === "web_search") return <Search />;
  return <FileText />;
}

/** 活动组的生命周期文案；重试和审批状态由 activityStatusLabel 单独处理。 */
const sharedStatusLabels: Readonly<Record<string, string | undefined>> = {
  running: "Running",
  waiting: "Waiting",
  completed: "Completed",
  failed: "Failed",
};

function activityStatusLabel(status: ActivityGroupStatus): string {
  if (status === "partial-failure") return "Partially failed";
  if (status === "waiting") return "Awaiting approval";
  if (status === "retrying") return "Retrying";
  if (status === "pending-result") return "Result pending save";
  return sharedStatusLabels[status] ?? "Rejected";
}

function interactionLabel(kind: string): string {
  if (kind === "question") return "Question awaiting your response";
  if (kind === "action_recovery") return "Action result awaiting your decision";
  return "Action awaiting your approval";
}
