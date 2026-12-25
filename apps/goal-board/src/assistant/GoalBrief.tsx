import {ProposalCard} from "./ProposalCard";
import React, {useRef,useState} from "react";
import {Button} from "../components/ui/button";
import {Input} from "../components/ui/input";
import {Textarea} from "../components/ui/textarea";
import type {SupervisionCommand, SupervisionSnapshot} from "../../../../packages/web-contracts/src/wire";

type Props = {
    environment: SupervisionSnapshot["environments"][number];
    busy: boolean;
    save(command: SupervisionCommand): Promise<SupervisionSnapshot | undefined>;
};

export function GoalBrief({environment, busy, save}: Props) {
    const {desk, id:environmentId} = environment;
    const {draft, revision} = desk;
    const [target,setTarget]=useState<{topicId?:string;goalId?:string;revise?:{id:string;revision:number}}>({});
    const input=useRef<HTMLTextAreaElement>(null);
    const [message,setMessage]=useState("");
    const [dirty,setDirty] = useState(false);
    const [count,setCount] = useState(draft?.checks.length ?? 1);
    const [error,setError] = useState("");
    const [requestId] = useState(()=>crypto.randomUUID());
    return <div className="assistant-desk">
        <section className="assistant-composer">
            <h2>Assistant</h2>
            {desk.messages.map((m,i)=><div key={m.id??i}><p><strong>{m.speaker==="user"?"You":m.speaker==="host"?"LazyGoal":"Assistant"} </strong>{m.text}</p>{m.topicId && <Button variant="ghost" onClick={()=>setTarget({topicId:m.topicId!,...(m.goalId?{goalId:m.goalId}:{})})}>Reply</Button>}</div>)}
            {desk.explorations?.map(grant=><article className="assistant-goal" key={grant.id}><h3>Read repository files</h3>
                <p>{grant.reason}</p><p>{grant.repository.root} at {grant.repository.baseline}</p><ul>{grant.paths.map(p=><li key={p}>{p}</li>)}</ul>
                <p>{grant.binding.modelId} via {grant.endpoint} (connection revision {grant.binding.revision})</p>
                {grant.state==="pending"?<div className="assistant-folder-actions">{[true,false].map(approve=><Button disabled={busy} key={String(approve)}
                    onClick={()=>void save({kind:"exploration",environmentId,grantId:grant.id,revision:grant.revision,approve})}>{approve?"Allow read":"Decline read"}</Button>)}</div>:<p>{grant.state}</p>}
            </article>)}
            {desk.proposals?.map(p=><ProposalCard key={p.id} proposal={p} environmentId={environmentId} busy={busy}
                decide={cmd=>void save(cmd)} revise={()=>{setTarget({topicId:p.topicId,revise:{id:p.id,revision:p.revision}});input.current?.focus();}}/>)}
            <form aria-label="Ask Assistant" className="assistant-composer" onSubmit={e=>{
                e.preventDefault();
                const sent=message;
                void save({kind:"ask",environmentId,revision,message:sent,messageId:crypto.randomUUID(),...target}).then(next=>{if(next){setMessage(current=>current===sent?"":current);if(target.revise)setTarget({topicId:target.topicId!});}});
            }}>
                <label>Message Assistant<Textarea ref={input} name="message" autoFocus value={message} onChange={e=>setMessage(e.target.value)} required maxLength={4096}/></label>
                {(target.topicId||target.goalId) && <Button type="button" variant="ghost" onClick={()=>setTarget({})}>Clear reply target</Button>}
                <Button variant="outline" disabled={busy || !message.trim()}>Send</Button>
            </form>
            <details><summary>Manual draft</summary><form aria-label="Goal draft" className="assistant-composer" onChange={()=>setDirty(true)} onSubmit={e=>{
                e.preventDefault();
                const data=new FormData(e.currentTarget);
                const field=(name:string)=>String(data.get(name)).trim();
                try{
                    const checks=Array.from({length:count},(_,i)=>{
                        const args:unknown=JSON.parse(field("args"+i));
                        if(!Array.isArray(args) || args.some(a=>typeof a!=="string"))throw Error();
                        return {criterion:field("criterion"+i),executable:field("command"+i),args};
                    });
                    setError("");
                    void save({kind:"draft",environmentId,revision,brief:{objective:field("objective"),
                        files:field("files").split(/\r?\n/).map(p=>p.trim()),maxTurns:Number(field("turns")),checks}});
                }catch{setError("Enter arguments as a JSON array of strings.");}
            }}>
                <label>Objective<Textarea name="objective" defaultValue={draft?.objective} required/></label>
                <label>Writable files, one relative path per line<Textarea name="files" defaultValue={draft?.files.join("\n")} required/></label>
                <label>Turn limit<Input name="turns" type="number" min={1} required defaultValue={draft?.maxTurns??8}/></label>
                {Array.from({length:count},(_,i)=><fieldset className="assistant-composer" key={i}>
                    <legend>Check {i+1}</legend>
                    <label>Criterion<Input name={"criterion"+i} required defaultValue={draft?.checks[i]?.criterion}/></label>
                    <label>Executable<Input name={"command"+i} required pattern="/.+" placeholder="/usr/bin/grep" defaultValue={draft?.checks[i]?.executable}/></label>
                    <label>Arguments (JSON array)<Input name={"args"+i} required defaultValue={JSON.stringify(draft?.checks[i]?.args??[])}/></label>
                </fieldset>)}
                {error && <p role="alert">{error}</p>}
                <div className="assistant-folder-actions">
                    <Button type="button" variant="outline" disabled={count>=32} onClick={()=>{setCount(count+1);setDirty(true);}}>Add check</Button>
                    {count>1 && <Button type="button" variant="ghost" onClick={()=>{setCount(count-1);setDirty(true);}}>Remove last</Button>}
                    <Button disabled={busy}>Save draft</Button>
                </div>
            </form>
            </details>{draft && <>
                <p>Confirming allows the listed checks and file changes. Task and repository content may be sent to these connections.</p>
                {Object.entries(environment.bindings).map(([role,b])=><p className="assistant-muted" key={role}>{role} · {b.modelId} · {b.connectionId}</p>)}
                <Button disabled={dirty || busy} onClick={()=>void save({kind:"confirm",environmentId,revision,requestId,brief:draft})}>Confirm and start</Button>
            </>}
        </section>
        <section className="assistant-goals"><h2>Goals</h2>
            {!desk.goals.length && <p className="assistant-muted">No confirmed goals in this environment.</p>}
            {desk.goals.map(g=><article className="assistant-goal" key={g.id}>
                <h3>{g.brief.objective}</h3><Button variant="ghost" onClick={()=>setTarget({goalId:g.id})}>Ask about this goal</Button><p>{g.id} · {g.state}</p>
                <p>Turns · {g.used} used · {g.reserved} reserved · {g.remaining} remaining · Tokens unknown</p>
                {g.reason && <p>{g.reason}</p>}
                {!["accepted","failed","cancelled","stopping"].includes(g.state) && <Button variant="outline" disabled={busy}
                    onClick={()=>void save({kind:"control",environmentId,goalId:g.id,delegationId:null,revision:g.revision,action:"cancel"})}>Cancel goal</Button>}
                {g.delegations.map(d=><div key={d.id} className="assistant-folder-actions">
                    <span>{d.instruction} · {d.state} {d.version}</span>
                    {["running","blocked"].includes(g.state) && !["published","cancelled","stopping"].includes(d.state) &&
                        ([d.state==="paused"?"resume":"pause","cancel"] as const).map(action=><Button key={action} variant="outline" disabled={busy}
                            onClick={()=>void save({kind:"control",environmentId,goalId:g.id,delegationId:d.id,revision:d.revision,action})}>
                            {action==="resume"?"Resume":action==="pause"?"Pause":"Cancel"}</Button>)}
                </div>)}
                {g.candidate && <p>Candidate {g.candidate}</p>}
                {g.evidence.map((text,i)=><p key={i}>{text}</p>)}
                {g.decisions.filter(d=>d.state==="pending").map(d=><div key={d.id} role="alert">
                    <p>{d.detail}</p>{[true,false].map(approve=><Button disabled={busy} key={String(approve)}
                        onClick={()=>void save({kind:"answer",environmentId,goalId:g.id,decisionId:d.id,revision:d.revision,approve})}>
                        {approve?"Approve":"Decline"}</Button>)}
                </div>)}
            </article>)}
        </section>
    </div>;
}
