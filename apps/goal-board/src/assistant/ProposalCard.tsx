import React from "react";
import {Button} from "../components/ui/button";
import type {SupervisionCommand,SupervisionDeskState} from "../../../../packages/web-contracts/src/wire";

type Proposal=NonNullable<SupervisionDeskState["proposals"]>[number];
type Props={
    proposal:Proposal;environmentId:string;busy:boolean;
    decide:(command:SupervisionCommand)=>void;
    revise:()=>void;
};
export function ProposalCard({proposal:p,environmentId,busy,decide,revise}:Props){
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
        {p.state==="pending"?<div className="assistant-folder-actions">
            <Button disabled={busy} onClick={()=>decision(true)}>Confirm and start</Button>
            <Button variant="outline" disabled={busy} onClick={revise}>Revise</Button>
            <Button variant="ghost" disabled={busy} onClick={()=>decision(false)}>Decline</Button>
        </div>:<p>{p.state}</p>}
    </article>;
}
