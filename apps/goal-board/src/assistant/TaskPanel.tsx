import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Download, FileText, MessageCircle, Network, Wrench, X } from "lucide-react";
import { supervisionDetailBinding, type SupervisionDetail } from "../../../../packages/web-contracts/src/index";
import { requestJson } from "../api";
import { Button } from "../components/ui/button";
import { workerStatus } from "./GoalCard";
import { Glyph, StatusIcon } from "./TaskHistory";
import type { Goal } from "./conversation";

export type Inspection = { kind: "worker"; id: string } | { kind: "results" };
type Timeline = Extract<SupervisionDetail, { kind: "timeline" }>;
type Results = Extract<SupervisionDetail, { kind: "results" }>;
type Props = {
    goal: Goal;
    environmentId: string;
    selection: Inspection;
    show: (next?: Inspection) => void;
    ask: () => void;
};

function useDetail(environmentId: string, goal: Goal, workerId?: string) {
    const [data, setData] = useState<SupervisionDetail>();
    const [failed, setFailed] = useState(false);
    const [retry, refresh] = useState(0);
    const live = Boolean(workerId) && !["accepted", "failed", "cancelled"].includes(goal.state);
    useEffect(() => {
        const query = new URLSearchParams({ environmentId, goalId: goal.id });
        if (workerId) query.set("workerId", workerId);
        const controller = new AbortController();
        let timer: number;
        async function read() {
            try {
                const detail = await requestJson("/api/supervision/detail?" + query,
                    (value): value is SupervisionDetail => supervisionDetailBinding.read(value, "reject").ok, controller.signal);
                if (controller.signal.aborted) return;
                if (workerId ? detail.kind !== "timeline" : detail.kind !== "results" || detail.candidate !== goal.candidate)
                    throw Error("Unexpected detail");
                setData(detail);
                setFailed(false);
            } catch {
                if (controller.signal.aborted) return;
                setFailed(true);
            }
            if (live) timer = window.setTimeout(read, document.hidden ? 2000 : 400);
        }
        void read();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [environmentId, goal.id, goal.candidate, workerId, live, retry]);
    return { data, failed, retry: () => refresh(value => value + 1) };
}

function time(ms: number) {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}

function History({ events, goal, index }: Timeline & { goal: Goal; index: number }) {
    const viewport = useRef<HTMLDivElement>(null);
    const [follow, setFollow] = useState(true);
    const last = events.at(-1);
    useLayoutEffect(() => {
        const node = viewport.current;
        if (node && follow) node.scrollTop = node.scrollHeight;
    }, [follow, last?.id, last?.text]);
    const self = "Worker " + (index + 1);
    return <>
        <div className="event-log" ref={viewport} onScroll={({ currentTarget: node }) =>
            setFollow(node.scrollHeight - node.scrollTop - node.clientHeight < 8)}>
            {!events.length && <p className="request-note">No activity recorded.</p>}
            {events.map(event => {
                const { kind, title, text, incoming } = event;
                const peer = goal.delegations.findIndex(d => d.id === event.peer);
                const other = peer >= 0 ? "Worker " + (peer + 1) : kind === "message" ? "Team" : "Host";
                const routed = kind === "dispatch" || kind === "message" || kind === "status";
                const name = incoming ? other : self;
                const label = kind === "dispatch" ? "Assignment" : title;
                return <details className="event" key={event.id} open={kind !== "tool" && kind !== "status"}>
                    <summary>
                        {kind === "tool" ? <Wrench /> : incoming && peer === -1 ? <Network /> : <Glyph index={incoming ? peer : index} />}
                        {kind === "tool" ? <b>{label}</b> : <b>{name}</b>}
                        {routed && <><ArrowRight /><span>{incoming ? self : other}</span></>}
                        {kind !== "tool" && <span className="truncate">{label}</span>}
                        <time title={new Date(event.at).toLocaleString()}>{time(event.at - events[0]!.at)}</time>
                        <ChevronRight className="disclose" />
                    </summary>
                    <p data-selection-content="">{text || label}</p>
                    {kind === "dispatch" && <details className="receipt">
                        <summary>A2A receipt <ChevronRight className="disclose" /></summary>
                        <small data-selection-content="">{title}</small>
                    </details>}
                </details>;
            })}
        </div>
        {!follow && <Button className="latest-event" variant="outline" size="sm" onClick={() => setFollow(true)}>
            <ArrowDown />Latest
        </Button>}
    </>;
}

function SaveResult({ name, text, label }: { name: string; text: string; label: string }) {
    const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
    async function save() {
        setState("saving");
        try {
            const { invoke } = await import("@tauri-apps/api/core");
            const saved = await invoke<boolean>("save_result", { name, text });
            setState(saved ? "saved" : "idle");
        } catch {
            setState("failed");
        }
    }
    return <Button size="sm" variant="outline" disabled={state === "saving"} onClick={save}>
        <Download />{state === "failed" ? "Save failed · Retry" : state === "saved" ? "Saved" : label}
    </Button>;
}

function ResultFiles({ files, patch, candidate }: Results) {
    const [index, select] = useState(0);
    const file = files[index];
    if (!file) return <p>No file changes.</p>;
    return <>
        <div className="result-list">
            {files.map(({ path }, i) => <Button key={path} className="worker-row" variant="ghost"
                aria-pressed={index === i} onClick={() => select(i)} title={path}>
                <FileText /><span className="truncate">{path}</span>
            </Button>)}
        </div>
        <div className="result-preview" key={file.path}>
            <h3 data-selection-content="">{file.path}</h3>
            <pre data-selection-content="">{file.text ?? "Deleted in this candidate."}</pre>
        </div>
        <footer>
            {file.text !== null && <SaveResult key={file.path} name={file.path.split("/").at(-1)!} text={file.text} label="Save file" />}
            <SaveResult name={"changes-" + candidate.slice(0, 8) + ".patch"} text={patch} label="Save all as patch" />
        </footer>
    </>;
}

export function TaskPanel({ goal, environmentId, selection, show, ask }: Props) {
    const id = selection.kind === "worker" ? selection.id : undefined;
    const index = goal.delegations.findIndex(worker => worker.id === id);
    const worker = goal.delegations[index];
    const status = worker && workerStatus(worker);
    const { data, failed, retry } = useDetail(environmentId, goal, id);
    function step(direction: number) {
        const next = goal.delegations[index + direction];
        if (next) show({kind:"worker", id:next.id});
    }
    return <aside className="task-panel" aria-label={worker ? "Worker activity" : "Results"}>
        <div className="task-bar">
            <Button variant="ghost" size="icon" onClick={() => show()} aria-label="Back to goal"><ArrowLeft /></Button>
            <strong className="truncate">{goal.brief.objective}</strong>
            {worker && <>
                <Button variant="ghost" size="icon" aria-label="Previous worker" disabled={index === 0} onClick={() => step(-1)}><ChevronLeft /></Button>
                <Button variant="ghost" size="icon" aria-label="Next worker" disabled={index === goal.delegations.length - 1} onClick={() => step(1)}><ChevronRight /></Button>
            </>}
            <Button variant="ghost" size="icon" onClick={() => show()} aria-label="Close panel"><X /></Button>
        </div>
        {worker && status && <div className="worker-heading">
            <Glyph index={index} />
            <div><h2 data-selection-content="">{worker.instruction}</h2>
                <span className="goal-status" data-tone={status.tone}><StatusIcon tone={status.tone} />Worker {index + 1} · {status.label}</span>
            </div>
        </div>}
        {failed ? <p role="alert">Could not load {worker ? "activity" : "results"}. <Button variant="ghost" onClick={retry}>Retry</Button></p>
            : !data && <p role="status">Loading…</p>}
        {data?.kind === "timeline" && <History {...data} goal={goal} index={index} />}
        {data?.kind === "results" && <ResultFiles {...data} />}
        {worker && <footer>
            <Button size="sm" variant="outline" onClick={ask}><MessageCircle />Ask Assistant</Button>
            {goal.state === "accepted" && <Button size="sm" variant="ghost" onClick={() => show({kind:"results"})}>View results</Button>}
        </footer>}
    </aside>;
}
