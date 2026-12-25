import {ProposalCard} from "./ProposalCard";
import React, {useRef,useState} from "react";
import {Button} from "../components/ui/button";
import {Textarea} from "../components/ui/textarea";
import type {SupervisionCommand, SupervisionSnapshot} from "../../../../packages/web-contracts/src/wire";

type Props = {
    environment: SupervisionSnapshot["environments"][number];
    busy: boolean;
    save(command: SupervisionCommand): Promise<SupervisionSnapshot | undefined>;
};

export function GoalBrief({environment, busy, save}: Props) {
    const {desk, id:environmentId} = environment;
    const {revision} = desk;
    const [target,setTarget]=useState<{topicId?:string;goalId?:string;revise?:{id:string;revision:number}}>({});
    const input=useRef<HTMLTextAreaElement>(null);
    const [message,setMessage]=useState("");
    const pendingMessage=useRef<{content:string;id:string}|null>(null);
    const targetLabel=desk.goals.find(g=>g.id===target.goalId)?.brief.objective ?? desk.messages.find(m=>m.topicId===target.topicId && m.speaker==="user")?.text;
    return <div className="assistant-desk">
        <section className="assistant-composer">
            <h2>Assistant</h2>
            {desk.messages.map((m,i)=>{
                const goal=m.speaker==="host" && desk.goals.find(g=>g.id===m.goalId);
                const decision=goal && goal.decisions.find(d=>d.id===m.id);
                return <div key={m.id??i}><p><strong>{m.speaker==="user"?"You":m.speaker==="host"?"LazyGoal":"Assistant"} </strong>{m.text}</p>{m.goalId && <small>Goal {m.goalId}</small>}{m.topicId && <Button variant="ghost" onClick={()=>setTarget(m.goalId?{goalId:m.goalId}:{topicId:m.topicId!})}>Reply</Button>}
                    {goal && decision && <div aria-label="Execution decision" className="assistant-folder-actions">
                        <strong>{goal.brief.objective}</strong>
                        {decision.state==="pending"?[true,false].map(approve=><Button key={String(approve)} disabled={busy}
                            onClick={()=>void save({kind:"answer",environmentId,goalId:goal.id,decisionId:decision.id,revision:decision.revision,approve})}>
                            {approve?"Approve":"Decline"}</Button>):<span>{decision.state==="unavailable"?"Unavailable until execution is reconciled.":decision.state}</span>}
                    </div>}
                </div>;})}
            {desk.explorations?.map(grant=><article className="assistant-goal" key={grant.id}><h3>Read repository files</h3>
                <p>{grant.reason}</p><p>{grant.repository.root} at {grant.repository.baseline}</p><ul>{grant.paths.map(p=><li key={p}>{p}</li>)}</ul>
                <p>{grant.binding.modelId} via {grant.endpoint} (connection revision {grant.binding.revision})</p>
                {grant.state==="pending"?<div className="assistant-folder-actions">{[true,false].map(approve=><Button disabled={busy} key={String(approve)}
                    onClick={()=>void save({kind:"exploration",environmentId,grantId:grant.id,revision:grant.revision,approve})}>{approve?"Allow read":"Decline read"}</Button>)}</div>:<p>{grant.state}</p>}
            </article>)}
            {desk.proposals?.map(p=><ProposalCard key={p.id} proposal={p} original={desk.goals.find(g=>g.id===p.original?.goalId)} environmentId={environmentId} busy={busy}
                decide={cmd=>void save(cmd)} revise={()=>{setTarget({topicId:p.topicId,revise:{id:p.id,revision:p.revision}});input.current?.focus();}}/>)}
            <form aria-label="Ask Assistant" className="assistant-composer" onSubmit={e=>{
                e.preventDefault();
                const sent=message;
                const content=JSON.stringify([sent,target]);
                if(pendingMessage.current?.content!==content)pendingMessage.current={content,id:crypto.randomUUID()};
                void save({kind:"ask",environmentId,revision,message:sent,messageId:pendingMessage.current.id,...target}).then(next=>{
                    if(next){pendingMessage.current=null;setMessage(current=>current===sent?"":current);setTarget({});}
                });
            }}>
                <label>Message Assistant<Textarea ref={input} name="message" autoFocus value={message} onChange={e=>setMessage(e.target.value)} required maxLength={4096}/></label>
                {(target.topicId||target.goalId) && <div className="assistant-folder-actions"><span>{target.revise?"Revising":"Replying to"}: {targetLabel??target.goalId??target.topicId}</span>
                    <Button type="button" variant="ghost" onClick={()=>setTarget({})}>Clear reply target</Button></div>}
                <Button variant="outline" disabled={busy || !message.trim()}>Send</Button>
            </form>
        </section>
        <section className="assistant-goals"><h2>Goals</h2>
            {!desk.goals.length && <p className="assistant-muted">No confirmed goals in this environment.</p>}
            {desk.goals.map(g=><article className="assistant-goal" key={g.id}>
                <h3>{g.brief.objective}</h3><Button variant="ghost" onClick={()=>{setTarget({goalId:g.id});input.current?.focus();}}>Ask about this goal</Button><p>{g.id} · {g.state}</p>
                <p>Turns · {g.used} used · {g.reserved} reserved · {g.remaining} remaining · Tokens unknown</p>
                {g.reason && <p>{g.reason}</p>}
                {!["accepted","failed","cancelled","stopping"].includes(g.state) && <Button variant="outline" disabled={busy}
                    onClick={()=>void save({kind:"control",environmentId,goalId:g.id,delegationId:null,revision:g.revision,action:"cancel"})}>Cancel goal</Button>}
                <details><summary>Workers and evidence ({g.delegations.length})</summary>
                {g.delegations.map(d=><div key={d.id} className="assistant-folder-actions">
                    <span>{d.instruction} · {d.state} {d.version}</span>
                    {["running","blocked"].includes(g.state) && !["published","cancelled","stopping"].includes(d.state) &&
                        ([d.state==="paused"?"resume":"pause","cancel"] as const).map(action=><Button key={action} variant="outline" disabled={busy}
                            onClick={()=>void save({kind:"control",environmentId,goalId:g.id,delegationId:d.id,revision:d.revision,action})}>
                            {action==="resume"?"Resume":action==="pause"?"Pause":"Cancel"}</Button>)}
                </div>)}
                {g.candidate && <p>Candidate {g.candidate}</p>}
                {g.evidence.map((text,i)=><p key={i}>{text}</p>)}
                {g.state==="accepted" && <p>Your branch was not updated.</p>}</details>
            </article>)}
        </section>
    </div>;
}
