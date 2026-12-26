import { ChevronRight } from "lucide-react";
import { Button, buttonVariants } from "../components/ui/button";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogTitle, AlertDialogTrigger,
} from "../components/ui/alert-dialog";
import { Marker, MarkerContent } from "../components/ui/message";
import { canCancel, goalStatus, type Actions, type Exploration, type Goal, type Proposal } from "./conversation";

export function ConfirmCancellation({ label, subject, disabled, confirm }: {
    label: string; subject: string; disabled: boolean; confirm: () => void;
}) {
    return <AlertDialog>
        <AlertDialogTrigger asChild>
            <Button className="cancel-action" variant="ghost" disabled={disabled}>{label}</Button>
        </AlertDialogTrigger>
        <AlertDialogContent className="studio-dialog">
            <AlertDialogTitle>{label}?</AlertDialogTitle>
            <AlertDialogDescription>{subject}</AlertDialogDescription>
            <div className="studio-actions">
                <AlertDialogCancel>Keep working</AlertDialogCancel>
                <AlertDialogAction disabled={disabled} className={buttonVariants({ variant: "destructive" })} onClick={confirm}>
                    {label}
                </AlertDialogAction>
            </div>
        </AlertDialogContent>
    </AlertDialog>;
}

export function ReadCard({ grant, environmentId, busy, save }: Actions & { grant: Exploration }) {
    function decide(approve: boolean) {
        void save({ kind: "exploration", environmentId, grantId: grant.id, revision: grant.revision, approve });
    }
    const scope = <dl className="studio-facts" data-selection-content="">
        <div><dt>Repository</dt><dd>{grant.repository.root}</dd></div>
        <div><dt>Baseline</dt><dd><code>{grant.repository.baseline}</code></dd></div>
        <div><dt>Read only</dt><dd>{grant.paths.map(path => <code key={path}>{path}</code>)}</dd></div>
        <div><dt>Send to</dt><dd>{grant.binding.modelId} via {grant.endpoint}
            <small>Connection revision {grant.binding.revision}</small></dd></div>
    </dl>;
    if (grant.state !== "pending") return <details className="activity read-record">
        <summary><ChevronRight aria-hidden="true" />Read request ({grant.state})</summary>
        <p data-selection-content="">{grant.reason}</p>
        {scope}
    </details>;
    return <>
        <p data-selection-content="">{grant.reason}</p>
        <article className="request" aria-label="Read repository files">
            <h2>Read repository files?</h2>
            {scope}
            <p className="request-note">Only for this request. No edits or commands.</p>
            <div className="studio-actions">
                <Button disabled={busy} onClick={() => decide(true)}>Allow read</Button>
                <Button disabled={busy} variant="secondary" onClick={() => decide(false)}>Decline read</Button>
            </div>
        </article>
    </>;
}

export function Permissions({ proposal }: { proposal: Proposal }) {
    return <details className="permissions">
        <summary><ChevronRight aria-hidden="true" />Checks and connections</summary>
        <dl className="studio-facts" data-selection-content="">
            <div><dt>Repository</dt><dd>{proposal.repository.root}</dd></div>
            <div><dt>Baseline</dt><dd><code>{proposal.repository.baseline}</code></dd></div>
            {proposal.destinations.map(d => <div key={d.role}>
                <dt>{d.role}</dt>
                <dd>{d.modelId} via {d.endpoint}<small>{d.connectionId}, revision {d.revision}</small></dd>
            </div>)}
        </dl>
        {proposal.brief.checks.map((check, index) => <div data-selection-content="" key={index}>
            <p>{check.criterion}</p>
            <code className="check-command">{JSON.stringify([check.executable, ...check.args])}</code>
        </div>)}
    </details>;
}

type ProposalProps = Actions & {
    proposal: Proposal;
    original?: Goal;
    revise: () => void;
    started: (goalId: string) => void;
};

export function ProposalCard({ proposal, environmentId, busy, original, save, revise, started }: ProposalProps) {
    const { brief, id: proposalId, revision } = proposal;
    if (proposal.state !== "pending") {
        const label = { expired: "Proposal expired", revising: "Revision requested", declined: "Proposal declined", started: "Goal started" };
        return <Marker><MarkerContent>{label[proposal.state]} — {brief.objective}</MarkerContent></Marker>;
    }
    async function decide(approve: boolean) {
        const next = await save({ kind: "proposal", environmentId, proposalId, revision, approve });
        const result = next?.environments.find(env => env.id === environmentId)?.desk.proposals?.find(p => p.id === proposalId);
        if (result?.goalId) started(result.goalId);
    }
    function choose(choice: "continue" | "cancel") {
        if (original) void save({ kind: "original", environmentId, proposalId, revision,
            goalId: original.id, goalRevision: original.revision, choice });
    }
    const endpoints = [...new Set(proposal.destinations.map(d => d.endpoint))];
    return <article className="request" aria-label="Goal proposal">
        <h2 data-selection-content="">{brief.objective}</h2>
        <dl className="studio-facts" data-selection-content="">
            <div><dt>Verify</dt><dd>{brief.checks.map((c, index) => <p key={index}>{c.criterion}</p>)}</dd></div>
            <div><dt>Write</dt><dd>{brief.files.map((path, index) => <code key={index}>{path}</code>)}</dd></div>
            <div><dt>Budget</dt><dd>Up to {brief.maxTurns} {brief.maxTurns === 1 ? "turn" : "turns"}</dd></div>
            <div><dt>Send to</dt><dd>{endpoints.map(endpoint => <p key={endpoint}>{endpoint}</p>)}</dd></div>
        </dl>
        <Permissions proposal={proposal} />
        {proposal.original && original && <section className="original-goal" aria-label="Original goal">
            <h3>Original goal</h3>
            <p>{original.brief.objective}</p>
            <small>{goalStatus(original).label}{original.reason && " — " + original.reason}</small>
            {!proposal.original.choice ? <div className="studio-actions">
                <Button variant="secondary" disabled={busy} onClick={() => choose("continue")}>Leave original unchanged</Button>
                <ConfirmCancellation label="Cancel original goal" subject={original.brief.objective}
                    disabled={busy || !canCancel(original)} confirm={() => choose("cancel")} />
            </div> : <p>{proposal.original.choice === "continue" ? "Original left unchanged." : "Cancellation requested."}</p>}
        </section>}
        <div className="studio-actions">
            <Button disabled={busy || Boolean(proposal.original && !proposal.original.choice)} onClick={() => decide(true)}>
                Confirm and start
            </Button>
            <Button variant="secondary" disabled={busy} onClick={revise}>Revise</Button>
            <Button variant="ghost" disabled={busy} onClick={() => decide(false)}>Decline</Button>
        </div>
    </article>;
}
