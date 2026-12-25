import React from "react";
import {Button} from "../components/ui/button";
import type {SupervisionCommand,SupervisionDeskState} from "../../../../packages/web-contracts/src/wire";

type Proposal=NonNullable<SupervisionDeskState["proposals"]>[number];
type Props={
    proposal:Proposal;environmentId:string;busy:boolean;original?:SupervisionDeskState["goals"][number]|undefined;
    decide:(command:SupervisionCommand)=>void;
    revise:()=>void;
};
export function ProposalCard({proposal:p,environmentId,busy,original,decide,revise}:Props){
    const decision=(approve:boolean)=>decide({kind:"proposal",environmentId,proposalId:p.id,revision:p.revision,approve});
    return <article className="assistant-goal" aria-label="Goal proposal">
        <h3>{p.brief.objective}</h3>
        <p>Up to {p.brief.maxTurns} turns</p>
        <ul>{p.brief.checks.map((c,i)=><li key={i}>{c.criterion}</li>)}</ul>
        <p>Write access: {p.brief.files.join(", ")}</p>
        <p>Data destinations: {[...new Set(p.destinations.map(d=>d.endpoint))].join(", ")}</p>
        <details><summary>Review exact permissions</summary>
            <p>{p.repository.root} at {p.repository.baseline}</p>
            {p.destinations.map(d=><p key={d.role}>{d.role}: {d.modelId} via {d.endpoint} ({d.connectionId}, revision {d.revision})</p>)}
            {p.brief.checks.map((c,i)=><pre key={i}>{JSON.stringify([c.executable,...c.args])}</pre>)}
        </details>
        {p.original && original && <section aria-label="Original goal">
            <h4>Original goal: {original.brief.objective}</h4>
            <p>{original.id} · {original.state}</p>
            {original.reason && <p>{original.reason}</p>}
            {!p.original.choice && p.state==="pending"?<div className="assistant-folder-actions">
                {(["continue","cancel"] as const).map(choice=><Button key={choice} disabled={busy || choice==="cancel" && ["stopping","accepted","cancelled","failed"].includes(original.state)}
                    variant="outline" onClick={()=>decide({kind:"original",environmentId,proposalId:p.id,revision:p.revision,
                        goalId:original.id,goalRevision:original.revision,choice})}>
                    {choice==="continue"?"Leave original unchanged":"Confirm cancellation of original goal"}</Button>)}
            </div>:p.original.choice && <p>{p.original.choice==="continue"?"Original left unchanged.":original.state==="stopping"?"Original goal is stopping.":"Cancellation requested."}</p>}
        </section>}
        {p.state==="pending"?<div className="assistant-folder-actions">
            <Button disabled={busy || Boolean(p.original && !p.original.choice)} onClick={()=>decision(true)}>Confirm and start</Button>
            <Button variant="outline" disabled={busy} onClick={revise}>Revise</Button>
            <Button variant="ghost" disabled={busy} onClick={()=>decision(false)}>Decline</Button>
        </div>:<p>{p.state}</p>}
    </article>;
}
