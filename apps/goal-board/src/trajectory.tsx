import { Alert } from "./components/ui/alert";
import { Button } from "./components/ui/button";
import { NativeSelect } from "./components/ui/native-select";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./components/ui/resizable";
import { outputRetrySource, requestResult, trajectoryRunOptions } from "./trajectory-presentation";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, FileText, ListTree, PanelRightClose, PanelRightOpen } from "lucide-react";
import type { ImperativePanelHandle } from "react-resizable-panels";
import type {
  BrowserGoalSession,
  BrowserModelInputSummary,
  BrowserTrajectoryEntry,
  BrowserTrajectoryRun,
  BrowserTrajectoryTimeline,
} from "../../../packages/web-contracts/src/index";
import { browserApi } from "./api";
import { runStatusChip, type CurrentRunChipState } from "./run-status-chip";
import "./trajectory.css";
import { TrajectoryRecords } from "./trajectory-records";
import { displayStepBySequence } from "./trajectory-display-step";
import { ModelInputInspector, type ModelInputSelection } from "./model-input-inspector";
import { viewedThrough } from "./trajectory-page-window";
import { errorText } from "./trajectory-failure";
import { useTrajectoryPages } from "./hooks/useTrajectoryPages";
import type { TrajectoryPageArrival, TrajectoryPageRequest, TrajectoryTarget } from "./trajectory-page-request";
import { isEventMatched } from "./trajectory-event-filter";
import { useInspectorFocus } from "./use-inspector-focus";
import { TrajectoryTimeline } from "./trajectory-timeline";
import { TrajectoryEventInspector } from "./trajectory-event-inspector";
import { useTrajectoryEventDetail } from "./hooks/useTrajectoryEventDetail";
import { primaryTimelineEntries, timelineTimesValid, type TrajectoryTimelineMode, type TrajectoryTimelineRange } from "./trajectory-timeline-model";

function mergeTrajectoryRuns(previous: readonly BrowserTrajectoryRun[], page: readonly BrowserTrajectoryRun[]): BrowserTrajectoryRun[] {
  return [...new Map([...previous, ...page].map(run => [run.runId, run])).values()];
}

type Inspection = { kind: "event"; sequence: number } | { kind: "input"; input: ModelInputSelection; nonce: number };
const categoryLabels = ["All events", "lifecycle", "decision", "memory", "action", "tool", "observation", "terminal", "commit"];
const json = (value: unknown) => JSON.stringify(value, null, 2);
export function Trajectory({ session, target, currentRun }: { session: BrowserGoalSession; target: TrajectoryTarget | null; currentRun: CurrentRunChipState }) {
  const [inputCalls, setInputCalls] = useState<BrowserModelInputSummary[]>([]);
  const [showSteps, setShowSteps] = useState(true);
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const inputNonce = useRef(0);
  const selected = inspection?.kind === "event" ? inspection.sequence : null;
  const selectedInput = inspection?.kind === "input" ? inspection.input : null;
  const [runId, setRunId] = useState(target?.runId ?? currentRun.id);
  const [runs, setRuns] = useState<BrowserTrajectoryRun[]>([]);
  const [nextRunOffset, setNextRunOffset] = useState<number | null>(null);
  const catalogCursor = useRef<number | null>(null);
  const inFlightCatalogPage = useRef<AbortController | null>(null);
  const [loadingMoreRuns, setLoadingMoreRuns] = useState(false);
  const [moreRunsFailed, setMoreRunsFailed] = useState(false);
  const [overview, setOverview] = useState<BrowserTrajectoryTimeline | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [category, setCategory] = useState("All events");
  const eventTarget = target !== null && "sequence" in target ? target : undefined;
  const [executionUnitId, setExecutionUnitId] = useState(target !== null && "executionUnitId" in target ? target.executionUnitId : undefined);
  const [request, setRequest] = useState<TrajectoryPageRequest>({ kind: "replace" });
  const [range, setRange] = useState<[number, number] | null>(() => eventTarget === undefined ? null : [eventTarget.sequence, eventTarget.sequence]);
  const fixedWatermark = eventTarget?.runId === runId ? eventTarget.watermark : undefined;
  const focusedSequence = eventTarget?.runId === runId && range?.[0] === eventTarget.sequence && range[1] === eventTarget.sequence
    ? eventTarget.sequence : undefined;
  const [timelineMode, setTimelineMode] = useState<TrajectoryTimelineMode>("sequence");
  const [timelineCompact, setTimelineCompact] = useState(false);
  const [timelineZoom, setTimelineZoom] = useState(1);
  const [allCollapsed, setAllCollapsed] = useState(false);
  const [recordsRevealVersion, setRecordsRevealVersion] = useState(0);
  const [preferredDetailTab, setPreferredDetailTab] = useState<string | null>("Summary");
  const [refresh, setRefresh] = useState(0);
  const [copyStatus, setCopyStatus] = useState("Copy JSON");
  const [viewWidth, setViewWidth] = useState(0);
  const narrow = viewWidth > 0 && viewWidth <= 900;
  const [detailsCollapsed, setDetailsCollapsed] = useState(false);
  const detailsRegionId = useId();
  const detailsPanel = useRef<ImperativePanelHandle>(null);
  const detailsSizeInitialized = useRef(false);
  const splitWidth = Math.max(900, viewWidth);
  const minDetailsSize = 290 / splitWidth * 100;
  const collapsedDetailsSize = 32 / splitWidth * 100;
  const hideDetails = detailsCollapsed && !narrow;
  const ledger = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const follow = useRef(target === null);
  const inspectionRef = useRef<Inspection | null>(null);
  const savedScroll = useRef(0);
  const focusTarget = useRef<number | null>(null);
  const pageFocusCandidates = useRef<number[] | null>(null);
  inspectionRef.current = inspection;
  const pages = useTrajectoryPages({
    scope: { goalId: session.goalId, runId, category, range, executionUnitId, watermark: fixedWatermark, refresh },
    request,
    onReset: clearPageFocus,
    onArrive: applyPageArrival,
  });
  const { page, pageWindow, loading, error } = pages;
  const loadedPages = pageWindow.pages;
  const viewPageIndex = pageWindow.viewIndex;
  const detailSelection = useMemo(() => selected === null ? null : ({
    goalId: session.goalId,
    runId,
    sequence: selected,
    session,
    refresh,
  }), [session, runId, selected, refresh]);
  const detailState = useTrajectoryEventDetail({
    selection: detailSelection,
    committedThroughSequence: pages.committedThroughSequence,
  });
  useEffect(() => {
    setCopyStatus("Copy JSON");
  }, [session, runId, selected, refresh]);
  useLayoutEffect(() => {
    const controller = new AbortController();
    catalogCursor.current = null;
    setNextRunOffset(null);
    setLoadingMoreRuns(false);
    setMoreRunsFailed(false);
    setCatalogError(null);
    void browserApi.trajectoryRuns(session.goalId, 0, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setRuns(mergeTrajectoryRuns([], result.runs));
      catalogCursor.current = result.nextOffset;
      setNextRunOffset(result.nextOffset);
    }).catch(reason => { if (!controller.signal.aborted) setCatalogError(errorText(reason)); });
    return () => {
      controller.abort();
      inFlightCatalogPage.current?.abort();
      inFlightCatalogPage.current = null;
    };
  }, [session.goalId, currentRun.id, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    void browserApi.trajectoryTimeline(session.goalId, runId, page?.committedThroughSequence, 100, controller.signal)
      .then(next => { if (!controller.signal.aborted) setOverview(next); })
      .catch(() => { if (!controller.signal.aborted) setOverview(null); });
    return () => controller.abort();
  }, [session, runId, page?.committedThroughSequence, refresh]);

  useEffect(() => {
    if (!ledger.current) return;
    const targetSequence = focusTarget.current ?? pageFocusCandidates.current?.find(sequence =>
      document.getElementById(`trajectory-event-${sequence}`) !== null,
    ) ?? null;
    if (targetSequence !== null) {
      const record = document.getElementById(`trajectory-event-${targetSequence}`);
      const container = ledger.current;
      if (record && container) {
        const offset = record.getBoundingClientRect().top - container.getBoundingClientRect().top;
        container.scrollTop = Math.max(0, Math.min(container.scrollHeight - container.clientHeight, container.scrollTop + offset));
        savedScroll.current = container.scrollTop;
        record.focus({ preventScroll: true });
        focusTarget.current = null;
        pageFocusCandidates.current = null;
      }
    } else if (follow.current && !range && category === "All events" && page?.nextCursor === null) ledger.current.scrollTop = ledger.current.scrollHeight;
    else ledger.current.scrollTop = savedScroll.current;
  }, [page, selected, allCollapsed, pageWindow, recordsRevealVersion]);

  const inspectorFocus = useInspectorFocus({
    open: inspection?.kind === "event" && !allCollapsed,
    modal: narrow,
    onClose: () => setInspection(null),
  });

  useEffect(() => {
    const element = root.current;
    if (element === null) return;
    const observer = new ResizeObserver(entries => {
      const width = entries[0]?.contentRect.width ?? element.getBoundingClientRect().width;
      setViewWidth(width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (viewWidth <= 900 || detailsSizeInitialized.current) return;
    detailsPanel.current?.resize(minDetailsSize);
    detailsSizeInitialized.current = true;
  }, [minDetailsSize, viewWidth]);

  const entries = page?.run.runId === runId
    ? [...new Map(loadedPages
      .filter(loaded => loaded.run.runId === runId)
      .flatMap(loaded => loaded.entries)
      .map(entry => [entry.sequence, entry] as const))
      .values()]
      .sort((left, right) => left.sequence - right.sequence)
    : [];
  const unverifiedPageBoundarySequences = loadedPages.slice(1).flatMap((loaded, index) => {
    const first = loaded.entries[0];
    return first !== undefined && pageWindow.verifiedAdjacentPages[index] !== true ? [first.sequence] : [];
  });
  useEffect(() => {
    if (loading || page?.run.runId !== runId || inspection?.kind !== "event" || entries.length === 0) return;
    if (!entries.some(entry => entry.sequence === inspection.sequence)) setInspection(null);
  }, [loading, pageWindow, page, runId, inspection, entries.length]);
  const displaySteps = displayStepBySequence(entries, { infer: category === "All events" && range === null && executionUnitId === undefined, boundaries: unverifiedPageBoundarySequences });
  const canPage = executionUnitId === undefined;
  const earlierCursor = canPage ? loadedPages[0]?.previousCursor ?? null : null;
  const laterCursor = canPage ? loadedPages.at(-1)?.nextCursor ?? null : null;
  const canMoveEarlier = canPage && (viewPageIndex > 0 || earlierCursor !== null);
  const canMoveLater = canPage && (viewPageIndex < loadedPages.length - 1 || laterCursor !== null);
  const currentPosition = viewedThrough(pageWindow);
  const selectedIndex = selected === null ? -1 : entries.findIndex(entry => entry.sequence === selected);
  const selectedEntry = selectedIndex < 0 ? undefined : entries[selectedIndex];
  const retrySource = detailState.status === "loaded" ? outputRetrySource(detailState.detail.event, entries) : undefined;
  const inspectedCall = inputCalls.find(call => call.callId === selectedInput?.callId);
  const inspectedResult = inspectedCall ? requestResult(inspectedCall, inputCalls, entries, category === "All events") : undefined;
  const selectedModelCallId = selectedEntry?.modelCallId ?? inputCalls.find(call => requestResult(call, inputCalls, entries, category === "All events").entry?.sequence === selectedEntry?.sequence)?.callId;
  const validTimes = timelineTimesValid(primaryTimelineEntries(entries));
  const timelineSelection = selected ?? (selectedInput === null
    ? null
    : entries.find(entry => entry.modelCallId === selectedInput.callId)?.sequence ?? null);
  const timelineRange: TrajectoryTimelineRange | null = range === null
    ? null
    : { fromSequence: range[0], toSequence: range[1] };
  useEffect(() => {
    if (timelineMode === "time" && !validTimes) setTimelineMode("sequence");
  }, [timelineMode, validTimes]);
  const selectedRun = runs.find(run => run.runId === runId) ?? (page?.run.runId === runId ? page.run : undefined);
  const chip = runStatusChip(runId, selectedRun?.status, currentRun);
  const eventMatched = (entry: BrowserTrajectoryEntry) => category === "All events" || isEventMatched(entry, category);

  function select(entry: BrowserTrajectoryEntry) {
    detailsPanel.current?.expand();
    follow.current = false;
    focusTarget.current = null;
    pageFocusCandidates.current = null;
    if (ledger.current !== null) savedScroll.current = ledger.current.scrollTop;
    document.getElementById(`trajectory-event-${entry.sequence}`)?.focus({ preventScroll: true });
    setInspection({ kind: "event", sequence: entry.sequence });
    setPreferredDetailTab("Summary");
  }
  function selectTimeline(entry: BrowserTrajectoryEntry) {
    detailsPanel.current?.expand();
    follow.current = false; focusTarget.current = entry.sequence; pageFocusCandidates.current = null;
    setInspection({ kind: "event", sequence: entry.sequence });
  }
  function navigateAdjacent(entry: BrowserTrajectoryEntry) {
    follow.current = false; focusTarget.current = null; pageFocusCandidates.current = null;
    setInspection({ kind: "event", sequence: entry.sequence });
  }
  function inspectInput(input: ModelInputSelection) {
    detailsPanel.current?.expand();
    follow.current = false;
    setInspection({ kind: "input", input, nonce: ++inputNonce.current });
  }
  function changeTimelineRange(next: TrajectoryTimelineRange | null) {
    follow.current = false;
    setInspection(null);
    if (next === null) setRange(null);
    else {
      setRange([next.fromSequence, next.toSequence]);
      savedScroll.current = 0;
    }
    clearPaging();
  }
  function switchRun(id: string) {
    setInputCalls([]); setRunId(id); setInspection(null); setRange(null); setCategory("All events"); setAllCollapsed(false); setOverview(null);
    setTimelineMode("sequence"); setTimelineCompact(false); setTimelineZoom(1);
    clearPaging();
    follow.current = true; savedScroll.current = 0;
  }
  function clearPaging() {
    setExecutionUnitId(undefined);
    setRequest({ kind: "replace" });
  }
  function resetWindow() { follow.current = false; savedScroll.current = 0; clearPaging(); }
  function clearPageFocus() {
    focusTarget.current = null;
    pageFocusCandidates.current = null;
  }
  function applyPageArrival({ page: next, navigation }: TrajectoryPageArrival) {
    if (navigation !== "replace") pageFocusCandidates.current = next.entries.map(entry => entry.sequence);
    const sequence = next.locatedSequence ?? focusedSequence;
    if (sequence === undefined || inspectionRef.current !== null || !next.entries.some(entry => entry.sequence === sequence)) return;
    focusTarget.current = sequence;
    detailsPanel.current?.expand();
    setInspection({ kind: "event", sequence });
  }
  async function loadMoreRuns() {
    const offset = catalogCursor.current;
    if (offset === null || inFlightCatalogPage.current !== null) return;
    const controller = new AbortController();
    inFlightCatalogPage.current = controller;
    setLoadingMoreRuns(true);
    setMoreRunsFailed(false);
    try {
      const result = await browserApi.trajectoryRuns(session.goalId, offset, controller.signal);
      if (controller.signal.aborted) return;
      setRuns(current => mergeTrajectoryRuns(current, result.runs));
      catalogCursor.current = result.nextOffset;
      setNextRunOffset(result.nextOffset);
    } catch {
      if (!controller.signal.aborted) setMoreRunsFailed(true);
    } finally {
      if (inFlightCatalogPage.current === controller) {
        inFlightCatalogPage.current = null;
        setLoadingMoreRuns(false);
      }
    }
  }
  function loadEarlier() {
    clearPageFocus();
    follow.current = false;
    if (viewPageIndex > 0) {
      pageFocusCandidates.current = loadedPages[viewPageIndex - 1].entries.map(entry => entry.sequence);
      pages.showPage(viewPageIndex - 1);
      return;
    }
    if (earlierCursor !== null) setRequest({ kind: "prepend", cursor: earlierCursor });
  }
  function loadLater() {
    clearPageFocus();
    follow.current = false;
    if (viewPageIndex < loadedPages.length - 1) {
      pageFocusCandidates.current = loadedPages[viewPageIndex + 1].entries.map(entry => entry.sequence);
      pages.showPage(viewPageIndex + 1);
      return;
    }
    if (laterCursor !== null) setRequest({ kind: "append", cursor: laterCursor });
  }
  async function copy() {
    if (detailState.status !== "loaded") return;
    try { await navigator.clipboard.writeText(json(detailState.detail.event)); setCopyStatus("Copied"); }
    catch { setCopyStatus("Copy failed"); }
  }
  const firstEntry = entries[0];
  const lastEntry = entries.at(-1);
  const coverage = loading
    ? "Loading committed trajectory…"
    : `${firstEntry ? `#${firstEntry.sequence}–#${lastEntry!.sequence}` : "no events"}, ${entries.length} of ${page?.total ?? 0} matches`;
  const hasInspector = inspection !== null || (allCollapsed && entries.length > 0);
  const detailsToggleLabel = hideDetails ? "Expand trajectory details" : "Collapse trajectory details";
  return <div ref={root} className="trajectory-view compact-real trace-workbench" aria-label="Run trajectory" aria-busy={loading}>
    <div className="tr-runbar"><div className="tr-page-title"><h2>Execution trajectory</h2><span>Inspect what the agent saw and called</span></div><NativeSelect id="trajectory-run-select" name="runId" aria-label="Select trajectory run" value={runId} onChange={event => switchRun(event.target.value)}>
      {trajectoryRunOptions(runs, runId, page?.run, currentRun.id).map(option => (
        <option key={option.runId} value={option.runId} title={option.runId}>{option.label}</option>
      ))}
    </NativeSelect><span className={`tr-status ui-chip ${chip.tone}`}>{chip.label}</span>{nextRunOffset !== null && (
      <Button variant="ghost" size="sm" type="button" disabled={loadingMoreRuns} onClick={() => void loadMoreRuns()}>
        {loadingMoreRuns ? "Loading more runs…" : moreRunsFailed ? "Retry more runs" : "More runs"}
      </Button>
    )}<span className="tr-event-count">{overview?.eventCount ?? page?.committedCount ?? "—"} committed events</span></div>
    {moreRunsFailed && <p className="tr-feedback" role="alert">Could not load more runs. The runs already shown are still available.</p>}
    {(error || catalogError) && <Alert variant="destructive" className="tr-feedback rounded-none border-x-0 border-t-0">{error ?? catalogError}{page && " Displayed data has not been updated."}<Button variant="ghost" size="sm" onClick={() => setRefresh(value => value + 1)}>Retry</Button></Alert>}
    {focusedSequence !== undefined && !loading && page?.entries.length === 0
      && <p className="tr-feedback" role="status">This recorded event is unavailable.</p>}
    <TrajectoryTimeline
      entries={entries}
      mode={timelineMode}
      compact={timelineCompact}
      zoom={timelineZoom}
      selectedSequence={timelineSelection}
      range={timelineRange}
      isMatched={eventMatched}
      onSelect={selectTimeline}
      onRangeChange={changeTimelineRange}
      onZoomChange={value => setTimelineZoom(Math.max(1, Math.min(4, value)))}
    />
      <div className="ui-toolbar tr-toolbar">
      <NativeSelect id="trajectory-category-select" name="category" aria-label="Filter trajectory events" value={category} onChange={event => { setCategory(event.target.value); setInspection(null); resetWindow(); }}>{categoryLabels.map(label => <option key={label}>{label}</option>)}</NativeSelect>
      {focusedSequence !== undefined && <Button variant="ghost" size="sm" type="button"
        onClick={() => { setRange(null); resetWindow(); }}>Show full Run</Button>}
      <Button variant="ghost" size="sm" className="tr-steps-toggle" aria-pressed={showSteps} onClick={() => setShowSteps(!showSteps)}><ListTree size={14} aria-hidden="true"/>Steps</Button>
      <div className="tr-timeline-controls" role="group" aria-label="Timeline projection">
        <div className="ui-segmented tr-segmented">
          <button aria-pressed={timelineMode === "time"} disabled={!validTimes} title={validTimes ? "Use recorded time" : "Recorded timing unavailable"} onClick={() => { setTimelineMode("time"); setTimelineCompact(false); setTimelineZoom(1); }}>Time</button>
          <button aria-pressed={timelineMode === "sequence"} onClick={() => { setTimelineMode("sequence"); setTimelineCompact(false); setTimelineZoom(1); }}>Sequence</button>
        </div>
        {timelineMode === "sequence" && <button className="tr-compact-toggle" aria-pressed={timelineCompact} onClick={() => setTimelineCompact(value => !value)}>Compact</button>}
        {timelineMode === "sequence" && timelineZoom > 1.001 && <button className="tr-fit" aria-label="Reset timeline zoom" onClick={() => setTimelineZoom(1)}>Fit</button>}
        {timelineMode === "sequence" && <span className="tr-zoom-level" aria-live="polite">{`${Number(timelineZoom.toFixed(1))}×`}</span>}
      </div>
      <span className="tr-coverage" role="status">{coverage}</span>
    </div>
    <div className={`tr-ledger-layout ${hasInspector ? "has-inspector" : ""}`}>
    <ResizablePanelGroup direction="horizontal" keyboardResizeBy={2} className="tr-ledger-panels">
    <ResizablePanel order={1} className="tr-ledger-panel"><section className="tr-ledger" aria-label="Trajectory events">
      <div className="tr-records" ref={ledger} onScroll={event => { savedScroll.current = event.currentTarget.scrollTop; follow.current = inspection === null && category === "All events" && !range && event.currentTarget.scrollHeight - event.currentTarget.scrollTop - event.currentTarget.clientHeight < 30; }}>
      <TrajectoryRecords goalId={session.goalId} runId={runId} entries={entries} displaySteps={displaySteps} unverifiedPageBoundarySequences={unverifiedPageBoundarySequences} refresh={session} selectEvent={select} selectedInput={selectedInput} selectInput={inspectInput} showSteps={showSteps} showRequests={false} onCalls={setInputCalls} onRevealSelection={() => setRecordsRevealVersion(version => version + 1)} selectedSequence={selected} category={category} onAllStepsCollapsedChange={setAllCollapsed}/>
      {!loading && !error && entries.length === 0 && <div className="tr-empty">{page?.committedCount === 0 ? "No committed trajectory yet." : "No events match this view."}<Button variant="ghost" size="sm" onClick={() => { setCategory("All events"); setRange(null); resetWindow(); setRefresh(value => value + 1); }}>{page?.committedCount === 0 ? "Refresh" : "Clear filters"}</Button></div>}
    </div><footer className="tr-ledger-foot">
      <div className="tr-page-control" role="group" aria-label="Trajectory pagination">
        <Button variant="ghost" size="icon" className="tr-page-arrow" aria-label="Earlier events" title="Earlier events" disabled={loading || !canMoveEarlier} onClick={loadEarlier}><ArrowLeft size={14}/></Button>
        <span className="tr-page-count" aria-live="polite" aria-label={`Viewing through ${currentPosition} of ${page?.total ?? "unknown"} events`}>{currentPosition} / {page?.total ?? "—"}</span>
        <Button variant="ghost" size="icon" className="tr-page-arrow" aria-label="Later events" title="Later events" disabled={loading || !canMoveLater} onClick={loadLater}><ArrowRight size={14}/></Button>
      </div>
      {range && <Button variant="ghost" size="sm" onClick={() => { setRange(null); resetWindow(); setInspection(null); }}>Clear range</Button>}
      <Button variant="ghost" size="sm" className="tr-latest" disabled={loading} onClick={() => { clearPageFocus(); follow.current = true; setCategory("All events"); setRange(null); setInspection(null); setTimelineZoom(1); setTimelineCompact(false); clearPaging(); }}><ArrowDown size={12}/>Latest</Button>
    </footer></section></ResizablePanel>
    <ResizableHandle className="tr-inspector-resize" aria-label="Resize trajectory details" disabled={narrow || !hasInspector} withHandle />
    <ResizablePanel
      order={2}
      ref={detailsPanel}
      className="tr-inspector-panel"
      data-collapsed={hideDetails}
      minSize={minDetailsSize}
      maxSize={60}
      defaultSize={minDetailsSize}
      collapsible
      collapsedSize={collapsedDetailsSize}
      onResize={size => setDetailsCollapsed(size < minDetailsSize - 0.01)}
    >
    {hasInspector && <>
    <Button variant="ghost" size="icon" className="tr-inspector-toggle"
      aria-label={detailsToggleLabel} title={detailsToggleLabel}
      aria-expanded={!hideDetails} aria-controls={detailsRegionId}
      onClick={() => hideDetails ? detailsPanel.current?.expand() : detailsPanel.current?.collapse()}>
      {hideDetails ? <PanelRightOpen aria-hidden="true" /> : <PanelRightClose aria-hidden="true" />}
    </Button>
    <div id={detailsRegionId} className="tr-inspector-content" hidden={hideDetails}>
    {inspection?.kind === "input" ? <ModelInputInspector key={inspection.input.callId} goalId={session.goalId} runId={runId} selection={inspection.input} selectionVersion={inspection.nonce} result={inspectedResult} onViewResult={selectTimeline} narrow={narrow} onClose={() => setInspection(null)}/> : allCollapsed && entries.length > 0 ? (
      <section className="tr-inspector tr-inspector-empty" aria-label="Trajectory event details"><div className="tr-empty-guidance"><p>All steps are collapsed. Expand a step to see its events.</p></div></section>
    ) : selected !== null ? (
      <TrajectoryEventInspector
        narrow={narrow}
        focusRef={inspectorFocus}
        sequence={selected}
        selectedEntry={selectedEntry}
        selectedIndex={selectedIndex}
        entryCount={entries.length}
        displaySteps={displaySteps}
        outsideFilter={selectedEntry !== undefined && category !== "All events" && !isEventMatched(selectedEntry, category)}
        detailState={detailState}
        selectedModelCallId={selectedModelCallId}
        preferredTab={preferredDetailTab}
        copyStatus={copyStatus}
        onTabChange={value => setPreferredDetailTab(value)}
        onPrevious={() => navigateAdjacent(entries[selectedIndex - 1]!)}
        onNext={() => navigateAdjacent(entries[selectedIndex + 1]!)}
        onInspectInput={inspectInput}
        onViewRejection={retrySource && (() => select(retrySource))}
        onClose={() => setInspection(null)}
        onCopy={() => void copy()}
      />
    ) : null}
    </div>
    </>}
    </ResizablePanel>
    </ResizablePanelGroup>
    {inspection !== null && <div className="tr-scrim" aria-hidden="true" onClick={() => setInspection(null)}/>}
    </div><footer className="tr-source"><FileText size={12}/><span title={`${session.goalId}/${runId}.jsonl`}>{runId.slice(0,8)}…jsonl</span><span>Snapshot committed boundary #{page?.run.committedThroughSequence ?? "—"}</span></footer>
  </div>;
}
