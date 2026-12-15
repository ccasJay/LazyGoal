import type { RefObject } from "react";
import { ArrowLeft, ArrowRight, Copy, X } from "lucide-react";
import type { BrowserModelRepairFeedbackRecordedPayload, BrowserTrajectoryDetail, BrowserTrajectoryEntry } from "../../../packages/web-contracts/src/index";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { ReadOnlySnippet } from "./components/ReadOnlySnippet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import type { ModelInputSelection } from "./model-input-inspector";
import type { TrajectoryEventDetailState } from "./hooks/useTrajectoryEventDetail";
import { EventSummary } from "./trajectory-event-summary";
import { resolveActiveDetailTab } from "./trajectory-tab-memory";
import { skillIdentity } from "./composer-skills";
import { trajectoryStepLabel } from "./trajectory-display-step";

/**
 * 轨迹事件详情面板。
 *
 * @remarks
 * 父组件持有当前选中项与异步详情状态，本组件只渲染当前事件并发出导航、页签、关闭和复制请求。
 * 面板根节点由调用方的焦点管理 Hook 引用，切换相邻事件时保持同一节点。
 *
 * @example
 * ```tsx
 * <TrajectoryEventInspector sequence={selected} detail={detail} onNavigate={selectEvent} />
 * ```
 */
export function TrajectoryEventInspector({
  narrow,
  focusRef,
  sequence,
  selectedEntry,
  selectedIndex,
  entryCount,
  displaySteps,
  outsideFilter,
  detailState,
  selectedModelCallId,
  preferredTab,
  copyStatus,
  onTabChange,
  onPrevious,
  onNext,
  onInspectInput,
  onViewRejection,
  onClose,
  onCopy,
}: {
  readonly narrow: boolean;
  readonly focusRef: RefObject<HTMLElement | null>;
  readonly sequence: number;
  readonly selectedEntry: BrowserTrajectoryEntry | undefined;
  readonly selectedIndex: number;
  readonly entryCount: number;
  readonly displaySteps: ReadonlyMap<number, number>;
  readonly outsideFilter: boolean;
  readonly detailState: TrajectoryEventDetailState;
  readonly selectedModelCallId: string | undefined;
  readonly preferredTab: string | null;
  readonly copyStatus: string;
  readonly onTabChange: (tab: string) => void;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
  readonly onInspectInput: (input: ModelInputSelection) => void;
  readonly onViewRejection?: () => void;
  readonly onClose: () => void;
  readonly onCopy: () => void;
}) {
  const detail = detailState.status === "loaded" ? detailState.detail : null;
  const detailTabs = availableDetailTabs(detail);
  const activeTab = resolveActiveDetailTab(detailTabs, preferredTab);

  return (
    <section
      ref={focusRef}
      tabIndex={narrow ? -1 : undefined}
      role={narrow ? "dialog" : undefined}
      aria-modal={narrow ? true : undefined}
      className="tr-inspector"
      aria-label="Trajectory event details"
    >
      <header>
        <span>Event #{sequence}</span>
        <InspectorNavigation
          selectedIndex={selectedIndex}
          entryCount={entryCount}
          onPrevious={onPrevious}
          onNext={onNext}
          onClose={onClose}
        />
      </header>
      <EventContext
        selectedEntry={selectedEntry}
        detail={detail}
        displaySteps={displaySteps}
        outsideFilter={outsideFilter}
        onViewRejection={onViewRejection}
      />
      <Tabs className="tr-detail-tabs-region" value={activeTab} onValueChange={onTabChange}>
        <TabsList className="tr-detail-tabs" aria-label="Event detail tabs">
          {detailTabs.map(tab => (
            <TabsTrigger key={tab} value={tab} onClick={() => onTabChange(tab)} className={activeTab === tab ? "active" : ""}>
              {tab}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={activeTab} forceMount className="tr-detail-panel">
          <DetailStateContent
            state={detailState}
            activeTab={activeTab}
            selectedEntry={selectedEntry}
            selectedModelCallId={selectedModelCallId}
            onInspectInput={onInspectInput}
          />
        </TabsContent>
      </Tabs>
      <InspectorFooter
        selectedIndex={selectedIndex}
        entryCount={entryCount}
        hasDetail={detail !== null}
        copyStatus={copyStatus}
        onCopy={onCopy}
      />
    </section>
  );
}

function InspectorNavigation({ selectedIndex, entryCount, onPrevious, onNext, onClose }: {
  readonly selectedIndex: number;
  readonly entryCount: number;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
  readonly onClose: () => void;
}) {
  return (
    <div className="tr-detail-nav">
      <Button variant="ghost" size="icon" aria-label="Previous trajectory event" disabled={selectedIndex <= 0} onClick={onPrevious}>
        <ArrowLeft size={14} />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Next trajectory event" disabled={selectedIndex < 0 || selectedIndex >= entryCount - 1} onClick={onNext}>
        <ArrowRight size={14} />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Close trajectory details" onClick={onClose}>
        <X size={15} />
      </Button>
    </div>
  );
}

function EventContext({ selectedEntry, detail, displaySteps, outsideFilter, onViewRejection }: {
  readonly onViewRejection?: () => void;
  readonly selectedEntry: BrowserTrajectoryEntry | undefined;
  readonly detail: BrowserTrajectoryDetail | null;
  readonly displaySteps: ReadonlyMap<number, number>;
  readonly outsideFilter: boolean;
}) {
  return (
    <>
      <div className="tr-detail-title">
        <h3>{inspectionTitle(selectedEntry, detail)}</h3>
        <p>{selectedEntry?.preview ?? "Recorded trajectory event"}</p>
        <code>{detail?.event.eventId}</code>
      </div>
      <div className="tr-detail-context">
        {outsideFilter && <div className="tr-outside-badge-wrap"><Badge variant="outline" className="tr-outside-badge">Event outside active filter</Badge></div>}
        <div><span>Step</span><strong>{trajectoryStepLabel(selectedEntry, displaySteps)}</strong></div>
        <div><span>Kind</span><strong>{selectedEntry?.category ?? "Event"}</strong></div>
        <div><span>Status</span><strong>{eventStatus(detail, selectedEntry)}</strong></div>
        {onViewRejection && <div><span>Feedback</span><Button variant="link" size="sm" className="h-auto p-0" onClick={onViewRejection}>View rejection</Button></div>}
      </div>
    </>
  );
}

function InspectorFooter({ selectedIndex, entryCount, hasDetail, copyStatus, onCopy }: {
  readonly selectedIndex: number;
  readonly entryCount: number;
  readonly hasDetail: boolean;
  readonly copyStatus: string;
  readonly onCopy: () => void;
}) {
  return (
    <footer>
      <Button variant="ghost" size="sm" disabled={!hasDetail} onClick={onCopy}><Copy size={12} />{copyStatus}</Button>
      <span>{selectedIndex >= 0 ? `#${selectedIndex + 1} of ${entryCount} loaded` : "Event outside loaded window"}</span>
    </footer>
  );
}

function availableDetailTabs(detail: BrowserTrajectoryDetail | null): readonly string[] {
  return [
    "Summary",
    ...(detail?.input !== undefined ? ["Input"] : []),
    ...(detail?.result !== undefined || detail?.toolFinished !== undefined ? ["Result"] : []),
    "Timing",
    "Raw",
  ];
}

const failedTrajectoryEventTypes = new Set([
  "execution_error",
  "run_failed",
]);

const eventStatusLabels = new Map([
  ["tool_started", "Started"],
  ["model_repair_attempt_started", "Started"],
  ["run_completed", "Finished"],
]);

function isContinuationFeedback(event: BrowserTrajectoryDetail["event"]) {
  return (event.payload as unknown as BrowserModelRepairFeedbackRecordedPayload).feedback.code === "NO_USABLE_RESULT";
}

function eventStatus(detail: BrowserTrajectoryDetail | null, entry: BrowserTrajectoryEntry | undefined): string {
  const eventType = detail?.event.eventType;
  if (detail?.event.eventType === "model_repair_feedback_recorded") {
    return isContinuationFeedback(detail.event) ? "Recorded" : "Failed";
  }
  if (eventType !== undefined && failedTrajectoryEventTypes.has(eventType)) return "Failed";
  if (detail?.observationConfirmed) return "Observation committed";
  return eventStatusLabels.get(entry?.eventType ?? "") ?? "Recorded";
}

function inspectionTitle(entry: BrowserTrajectoryEntry | undefined, detail: BrowserTrajectoryDetail | null): string {
  if (entry?.eventType === "tool_started") return entry.title.replace(/^tool_started: /, "");
  if (detail !== null) return detailTitle(detail.event);
  return entry?.title ?? "Event details";
}

const detailTitleLabels = new Map([
  ["think_requested", "Think requested"],
  ["think_completed", "Think completed"],
  ["model_response_received", "Model response"],
  ["execution_error", "Execution stopped"],
  ["run_completed", "Run finished"],
]);

function detailTitle(event: BrowserTrajectoryDetail["event"]): string {
  if (event.eventType === "model_repair_feedback_recorded") {
    return isContinuationFeedback(event) ? "Continuation needed" : "Output rejected";
  }
  if (event.eventType === "model_repair_attempt_started") {
    return event.payload.outputRetry === undefined ? "Model request" : "Output retry";
  }
  return detailTitleLabels.get(event.eventType) ?? event.eventType;
}

function DetailStateContent({ state, activeTab, selectedEntry, selectedModelCallId, onInspectInput }: {
  readonly state: TrajectoryEventDetailState;
  readonly activeTab: string;
  readonly selectedEntry: BrowserTrajectoryEntry | undefined;
  readonly selectedModelCallId: string | undefined;
  readonly onInspectInput: (input: ModelInputSelection) => void;
}) {
  if (state.status === "loading") return <div className="tr-detail-body"><p role="status">Loading recorded details…</p></div>;
  if (state.status === "failed") return <div className="tr-detail-body"><p role="alert">{state.message}</p></div>;
  if (state.status === "loaded") {
    return (
      <div className="tr-detail-body">
        <DetailTabContent
          activeTab={activeTab}
          detail={state.detail}
          selectedEntry={selectedEntry}
          selectedModelCallId={selectedModelCallId}
          onInspectInput={onInspectInput}
        />
      </div>
    );
  }
  return <div className="tr-detail-body" />;
}

function DetailTabContent({ activeTab, detail, selectedEntry, selectedModelCallId, onInspectInput }: {
  readonly activeTab: string;
  readonly detail: BrowserTrajectoryDetail;
  readonly selectedEntry: BrowserTrajectoryEntry | undefined;
  readonly selectedModelCallId: string | undefined;
  readonly onInspectInput: (input: ModelInputSelection) => void;
}) {
  switch (activeTab) {
    case "Raw": return <ReadOnlySnippet label="Raw event" text={json(detail.event)} syntaxPath="event.json" />;
    case "Input": return <><h4>Recorded input</h4><ReadOnlySnippet label="Recorded input" text={json(detail.input)} syntaxPath="input.json" /></>;
    case "Result": return <ResultTabContent detail={detail} />;
    case "Timing": return <TimingTabContent detail={detail} />;
    default: return <SummaryTabContent
      detail={detail}
      selectedEntry={selectedEntry}
      selectedModelCallId={selectedModelCallId}
      onInspectInput={onInspectInput}
    />;
  }
}

function ResultTabContent({ detail }: { readonly detail: BrowserTrajectoryDetail }) {
  const title = detail.observationConfirmed ? "Committed observation" : "Tool finished, Observation not confirmed";
  return <><h4>{title}</h4><ReadOnlySnippet label={title} text={json(detail.result) ?? ""} syntaxPath="result.json" /></>;
}

function TimingTabContent({ detail }: { readonly detail: BrowserTrajectoryDetail }) {
  return (
    <>
      <h4>Recorded timing</h4>
      <dl className="ui-fields">
        <div><dt>Event time</dt><dd>{detail.event.occurredAt}</dd></div>
        <div><dt>Tool started</dt><dd>{detail.toolStartedAt ?? "Unavailable"}</dd></div>
        <div><dt>Tool finished</dt><dd>{detail.toolFinishedAt ?? "Unavailable"}</dd></div>
        <div><dt>Tool duration</dt><dd>{detail.toolDurationMs === null ? "Unavailable" : `${detail.toolDurationMs} ms`}</dd></div>
        <div><dt>Model duration</dt><dd>Unavailable</dd></div>
      </dl>
    </>
  );
}

function SummaryTabContent({ detail, selectedEntry, selectedModelCallId, onInspectInput }: {
  readonly detail: BrowserTrajectoryDetail;
  readonly selectedEntry: BrowserTrajectoryEntry | undefined;
  readonly selectedModelCallId: string | undefined;
  readonly onInspectInput: (input: ModelInputSelection) => void;
}) {
  return (
    <>
      {summaryVisible(detail.event.eventType) && <p>{detail.event.eventType.replaceAll("_", " ")}</p>}
      <ModelPromptControl callId={selectedModelCallId} eventType={detail.event.eventType} onInspectInput={onInspectInput} />
      <RecordedSkillCall detail={detail} />
      <EventSummary event={detail.event} />
      <ObservationStatus detail={detail} />
      <ParentActionRelationship entry={selectedEntry} />
      <dl>
        <div><dt>Sequence</dt><dd>{detail.event.sequence}</dd></div>
        <div><dt>Phase</dt><dd>{detail.event.phase}</dd></div>
        <div><dt>Action</dt><dd>{selectedEntry?.actionId ?? detail.event.actionId ?? "Unavailable"}</dd></div>
      </dl>
    </>
  );
}

function RecordedSkillCall({ detail }: { readonly detail: BrowserTrajectoryDetail }) {
  const payload = detail.event.payload as Readonly<Record<string, unknown>>;
  const toolId = payload.toolId ?? detail.toolFinished?.payload.toolId;
  if (toolId !== "load_skill") return null;
  const input = detail.input ?? payload.input;
  const id = typeof input === "object" && input !== null && "id" in input ? input.id : undefined;
  const skill = typeof id === "string" ? skillIdentity(id) : undefined;
  if (skill === undefined) return null;
  return <dl className="ui-fields">
    <div><dt>Skill</dt><dd>{skill.name}</dd></div>
    <div><dt>Location</dt><dd>{skill.location}</dd></div>
    <div><dt>Invocation</dt><dd>Agent tool call</dd></div>
  </dl>;
}

function ModelPromptControl({ callId, eventType, onInspectInput }: {
  readonly callId: string | undefined;
  readonly eventType: string;
  readonly onInspectInput: (input: ModelInputSelection) => void;
}) {
  if (!canInspectModelInput(callId, eventType)) return null;
  return (
    <Button variant="ghost" size="sm" className="mi-open"
      onClick={() => onInspectInput({ callId: callId ?? null, tab: "Messages" })}>
      View model prompt
    </Button>
  );
}

function ObservationStatus({ detail }: { readonly detail: BrowserTrajectoryDetail }) {
  if (detail.input === undefined && detail.result === undefined) return null;
  return <p>{detail.observationConfirmed ? "Observation committed" : "Observation not confirmed"}</p>;
}

function ParentActionRelationship({ entry }: { readonly entry: BrowserTrajectoryEntry | undefined }) {
  if (entry?.parentActionId === undefined || entry.callIndex === undefined) return null;
  return (
    <div className="relationship">
      <h4>Execution relationship</h4>
      <p>This tool call ran inside <strong>execute_program</strong> (call {entry.callIndex + 1}). Parent action: <code>{entry.parentActionId}</code></p>
    </div>
  );
}

function canInspectModelInput(selectedModelCallId: string | undefined, eventType: string): boolean {
  return selectedModelCallId !== undefined
    || eventType === "decision_received"
    || eventType === "think_completed"
    || eventType === "model_context_frame";
}

function summaryVisible(eventType: string): boolean {
  return eventType !== "model_response_received"
    && eventType !== "model_repair_feedback_recorded"
    && eventType !== "model_repair_attempt_started"
    && eventType !== "execution_error";
}

function json(value: unknown): string {
  return JSON.stringify(value, null, 2);
}
