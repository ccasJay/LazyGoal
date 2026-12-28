import { BookOpen, ChevronRight, Dot, FolderOpen, ShieldCheck } from "lucide-react";
import { Glyph, StatusIcon } from "./TaskHistory";
import type { Inspection } from "./TaskPanel";
import { Button } from "../components/ui/button";
import { DialogTitle } from "../components/ui/dialog";
import { Marker, MarkerContent } from "../components/ui/message";
import { ConfirmCancellation, Permissions } from "./ProposalCard";
import { canCancel, goalStatus, type Actions, type ChatMessage, type Goal, type Proposal } from "./conversation";

export function GoalList({ goals, onSelect }: { goals: Goal[]; onSelect: (id: string) => void }) {
    return <ul className="goal-list">{goals.map(goal => {
        const status = goalStatus(goal);
        return <li key={goal.id}>
            <Button className="goal-row" variant="ghost" onClick={() => onSelect(goal.id)}>
                <span className="goal-symbol" data-tone={status.tone}><StatusIcon tone={status.tone} /></span>
                <span className="goal-name">{goal.brief.objective}</span>
                <span className="goal-status" data-tone={status.tone}>{status.label}</span>
            </Button>
        </li>;
    })}</ul>;
}

function Decisions({ goal, environmentId, busy, save }: Actions & { goal: Goal }) {
    return goal.decisions.filter(d => d.state === "pending" || d.state === "unavailable").map(decision => {
        const answer = (approve: boolean) => save({ kind: "answer", environmentId, goalId: goal.id,
            decisionId: decision.id, revision: decision.revision, approve });
        return <section className="execution-decision" aria-label="Execution decision" key={decision.id}>
            <p data-selection-content="">{decision.detail}</p>
            {decision.state === "pending"
                ? <div className="studio-actions">
                    <Button disabled={busy} onClick={() => answer(true)}>Approve</Button>
                    <Button disabled={busy} variant="secondary" onClick={() => answer(false)}>Decline</Button>
                </div>
                : <p className="request-note">Unavailable until execution is reconciled.</p>}
        </section>;
    });
}

type GoalProps = Actions & { goal: Goal };
type GoalCardProps = GoalProps & {
    activity: ChatMessage[];
    focused: boolean;
    index: number;
    ask: () => void;
    details: () => void;
    evidence: () => void;
    selection: Inspection | undefined;
    show: (selection: Inspection) => void;
};

export function workerStatus(worker: Goal["delegations"][number]) {
    const state = worker.state;
    if (state === "published") return { tone: "success", label: "Published" };
    if (state === "waiting") return { tone: "warning", label: "Needs approval" };
    if (state === "waiting-version") return { tone: "warning", label: "Waiting for dependency" };
    const tone = ["running", "publishing"].includes(state) ? "live" :
        ["paused", "blocked", "stale"].includes(state) ? "warning" : "muted";
    return { tone, label: state.charAt(0).toUpperCase() + state.slice(1) };
}

export function GoalCard({ activity, focused, index, ask, details, evidence, selection, show, ...props }: GoalCardProps) {
    const { goal } = props;
    const status = goalStatus(goal);
    const accepted = goal.state === "accepted";
    const pending = goal.decisions.some(d => d.state === "pending" || d.state === "unavailable");
    const latest = activity.at(-1);
    const compact = latest && !accepted && !pending && !goal.delegations.some(d => d.version && latest.text.includes(d.version))
        && latest.text.length <= 140 && !goal.decisions.some(d => d.id === latest.id);
    const records = compact ? activity.slice(0, -1) : activity;
    const workers = goal.delegations;
    const published = workers.filter(d => d.state === "published").length;
    if (!focused) return <>
        <Button variant="ghost" className="task-link" onClick={ask} aria-label={"Open task " + goal.brief.objective}>
            <Glyph index={index} /><span className="truncate">{goal.brief.objective}</span>
            <span className="goal-status" data-tone={status.tone}>{status.label}</span><ChevronRight />
        </Button>
        <Decisions {...props} />
    </>;

    return <article className="goal-progress" aria-label="Goal progress">
        {!accepted && <p data-selection-content="" role="status">{compact ? latest.text : status.label}</p>}
        {goal.reason && !pending && <p className="goal-reason" data-selection-content="">{goal.reason}</p>}
        {accepted && <p role="status">Accepted candidate <code data-selection-content="">{goal.candidate.slice(0, 8)}</code>. Your branch was not updated.</p>}
        <Decisions {...props} />
        {workers.length > 0 && <details className="workers" open>
            <summary><ChevronRight />{workers.length} {workers.length === 1 ? "worker" : "workers"}, {published} published</summary>
            {workers.map((worker, i) => {
                const state = workerStatus(worker);
                const path = worker.files?.[0];
                const selected = selection?.kind === "worker" && selection.id === worker.id;
                return <Button key={worker.id} className="worker-row" variant="ghost" aria-pressed={selected}
                    title={worker.instruction} onClick={() => show({kind:"worker", id:worker.id})}>
                    <Glyph index={i} /><span className="truncate">{worker.instruction}</span>
                    <small className="truncate">{worker.state === "published" && path ? path : state.label}</small>
                    <span className="goal-symbol" data-tone={state.tone}><StatusIcon tone={state.tone} /></span>
                    <ChevronRight />
                </Button>;
            })}
        </details>}
        <div className="studio-actions">
            {accepted && <>
                <Button onClick={() => show({kind:"results"})}><FolderOpen />View results</Button>
                <Button variant="ghost" onClick={evidence}><ShieldCheck />View evidence</Button>
            </>}
            <Button variant="ghost" onClick={details}><BookOpen />Details</Button>
            <small className="turn-count request-note">{goal.used} of {goal.brief.maxTurns} turns{goal.reserved > 0 && `, ${goal.reserved} reserved`}</small>
        </div>
        {records.length > 0 && <details className="activity" aria-label="Goal activity">
            <summary><ChevronRight aria-hidden="true" />Activity ({records.length})</summary>
            {records.map((m, index) => <Marker key={m.id ?? index}>
                <Dot aria-hidden="true" /><MarkerContent data-selection-content="">{m.text}</MarkerContent>
            </Marker>)}
        </details>}
    </article>;
}

function Worker({ goal, worker, busy, environmentId, save }: GoalProps & { worker: Goal["delegations"][number] }) {
    const control = (action: "pause" | "resume" | "cancel") => save({ kind: "control", environmentId,
        goalId: goal.id, delegationId: worker.id, revision: worker.revision, action });
    const canControl = ["running", "blocked"].includes(goal.state) && !["published", "cancelled", "stopping"].includes(worker.state);
    const paused = worker.state === "paused";
    return <li>
        <p data-selection-content="">{worker.instruction}</p>
        <small data-selection-content="">{worker.state} {worker.version}</small>
        {canControl && <div className="studio-actions">
            <Button disabled={busy} variant="secondary" onClick={() => control(paused ? "resume" : "pause")}>
                {paused ? "Resume" : "Pause"}
            </Button>
            <ConfirmCancellation label="Cancel assignment" disabled={busy} subject={worker.instruction} confirm={() => control("cancel")} />
        </div>}
    </li>;
}

export function GoalDetails({ proposal, verification, ...props }: GoalProps & { proposal?: Proposal; verification: boolean }) {
    const { goal, busy, save, environmentId } = props;
    const status = goalStatus(goal);
    const accepted = goal.state === "accepted";
    return <>
        <DialogTitle>{verification ? "Verification" : goal.brief.objective}</DialogTitle>
        <span className="goal-status" data-tone={status.tone}><StatusIcon tone={status.tone} />{status.label}</span>
        {goal.reason && <p data-selection-content="">{goal.reason}</p>}
        <dl className="studio-facts" data-selection-content="">
            {verification && <div><dt>Goal</dt><dd>{goal.brief.objective}</dd></div>}
            {goal.candidate && <div><dt>Candidate</dt><dd><code>{goal.candidate}</code></dd></div>}
            {accepted && <div><dt>Supervisor</dt><dd>Accepted</dd></div>}
            {!verification && <>
                <div><dt>Turns</dt><dd>{goal.used} used, {goal.reserved} reserved, {goal.remaining} remaining</dd></div>
                <div><dt>Initial files</dt><dd>{goal.brief.files.map((file, i) => <code key={i}>{file}</code>)}</dd></div>
                <div><dt>Goal ID</dt><dd><code>{goal.id}</code></dd></div>
            </>}
        </dl>
        {!verification && <details>
            <summary><ChevronRight aria-hidden="true" />Workers ({goal.delegations.length})</summary>
            <ul className="worker-list">{goal.delegations.map(worker => <Worker key={worker.id} worker={worker} {...props} />)}</ul>
        </details>}
        {goal.evidence.length > 0 && <section className="evidence">
            <h3>{goal.state === "running" ? "Previous check results" : "Check results"}</h3>
            {goal.evidence.map((line, i) => <code className="check-command" data-selection-content="" key={i}>{line}</code>)}
        </section>}
        {accepted && <p>Your branch was not updated.</p>}
        {proposal && <Permissions proposal={proposal} />}
        {canCancel(goal) && <div className="studio-actions">
            <ConfirmCancellation label="Cancel goal" subject={goal.brief.objective} disabled={busy} confirm={() =>
                void save({ kind: "control", environmentId, goalId: goal.id, delegationId: null, revision: goal.revision, action: "cancel" })} />
        </div>}
    </>;
}
