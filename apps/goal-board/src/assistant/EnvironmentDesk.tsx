import React, { useEffect, useReducer, useRef, useState } from "react";
import type { BrowserAssistantCommand, BrowserAssistantProposal, BrowserAssistantSnapshot } from "../../../../packages/web-contracts/src/index";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Checkbox } from "../components/ui/checkbox";
import { Textarea } from "../components/ui/textarea";
import { AssistantModelChoice } from "./AssistantModelChoice";
import { assistantRequest } from "./assistant-api";
import type { createAssistantDrafts } from "./assistant-drafts";

type Drafts = ReturnType<typeof createAssistantDrafts>;

function proposalText(proposal: BrowserAssistantProposal) {
  if (proposal.kind === "budget") return `Add ${proposal.additionalRequests} model request${proposal.additionalRequests === 1 ? "" : "s"}`;
  if (proposal.kind === "criteria") return "Change acceptance criteria to: " + proposal.acceptanceCriteria.join("; ");
  return `Allow ${proposal.tool} for ${proposal.scope} (operation ${proposal.operationId})`;
}

/** 显示一个环境的委托、执行及待决事项；环境之间的草稿由窗口独立保存。 */
export function EnvironmentDesk({id,canSubmit,drafts}: {id:string;canSubmit:boolean;drafts:Drafts}) {
  const [snapshot,setSnapshot] = useState<BrowserAssistantSnapshot>();
  const [error,setError] = useState("");
  const [loadError,setLoadError] = useState("");
  const [sending,setSending] = useState(false);
  const [,redraw] = useReducer(n => n+1,0);
  const sequence = useRef(0);
  const busy = useRef(false);
  const draft = drafts.get(id);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      if (controller.signal.aborted) return;
      const revision = sequence.current;
      if (!busy.current) {
        try {
          const next = await assistantRequest(id,undefined,controller.signal);
          if (!controller.signal.aborted && revision === sequence.current) {
            setSnapshot(next);
            setLoadError("");
          }
        } catch (cause) {
          if (!controller.signal.aborted && revision === sequence.current) setLoadError(String(cause));
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void read(), 3000);
    };
    void read();
    return () => { controller.abort(); clearTimeout(timer); sequence.current++; };
  },[id]);
  async function send(command: BrowserAssistantCommand) {
    if (busy.current) return false;
    busy.current = true;
    const revision = ++sequence.current;
    setSending(true); setError("");
    try {
      const next = await assistantRequest(id,command);
      if (command.kind === "delegate") drafts.submitted(id,command.requestId);
      if (sequence.current === revision) setSnapshot(next);
      return true;
    } catch (cause) {
      if (sequence.current === revision) setError(String(cause));
      return false;
    } finally {
      busy.current = false;
      if (sequence.current === revision) setSending(false);
    }
  }
  const edit = (patch: Partial<Pick<typeof draft,"objective"|"criteria"|"budget"|"name"|"modelId"|"authorizeChecks"|"checks">>) => {drafts.edit(id,patch); redraw();};
  const criteria = draft.criteria.split("\n").map(line => line.trim()).filter(Boolean);
  const maxRequests = Number(draft.budget);
  const model=draft.name && draft.modelId ? {name:draft.name,modelId:draft.modelId}:undefined;
  const distinctCriteria=[...new Set(criteria)];
  const checks=distinctCriteria.map(criterion => draft.checks.find(c=>c.criterion===criterion) ??
    {criterion,executable:"",argumentsText:""});
  const checksReady=!draft.authorizeChecks || (snapshot?.checksAvailable && criteria.length===distinctCriteria.length &&
    checks.length>0 && checks.every(check=>check.executable.startsWith("/")));
  function editCheck(criterion:string,field:"executable"|"argumentsText",value:string) {
    edit({checks:checks.map(check=>check.criterion===criterion?{...check,[field]:value}:check)});
  }
  return <div className="assistant-desk">
    <section className="assistant-composer">
      <h2>New Goal</h2>
      <form className="grid gap-3" onSubmit={e => {
      e.preventDefault();
      if (canSubmit && model && checksReady && draft.objective.trim() && criteria.length && maxRequests > 0 && Number.isSafeInteger(maxRequests)) {
        void send({kind:"delegate",requestId:draft.requestId,objective:draft.objective.trim(),acceptanceCriteria:criteria,maxRequests,model,
          ...(draft.authorizeChecks?{checks:checks.map(({criterion,executable,argumentsText})=>({
            criterion,executable,args:argumentsText.split("\n").filter(arg=>arg.length>0),
          }))}:{})});
      }
    }}>
      <label>Goal<Textarea aria-label="Goal" required maxLength={8192} value={draft.objective} disabled={sending} onChange={e => edit({objective:e.target.value})} /></label>
      <label>Acceptance criteria<Textarea aria-label="Acceptance criteria" required maxLength={8192} value={draft.criteria} disabled={sending} onChange={e => edit({criteria:e.target.value})} /></label>
      <label>Model request budget<Input type="number" min={1} step={1} required value={draft.budget} disabled={sending} onChange={e => edit({budget:e.target.value})} /></label>
      {canSubmit && <AssistantModelChoice id={id} name={draft.name} modelId={draft.modelId} change={(name,modelId)=>edit({name,modelId})} />}
      {(snapshot?.checksAvailable || draft.authorizeChecks) &&
        <fieldset className="grid gap-2">
          <div className="flex gap-2 items-center">
            <Checkbox id="authorize-checks" checked={draft.authorizeChecks} disabled={sending}
              onCheckedChange={checked=>edit({authorizeChecks:checked===true})} />
            <label htmlFor="authorize-checks">Authorize candidate checks</label>
          </div>
          {draft.authorizeChecks && <>
            {!snapshot?.checksAvailable ? <p role="status">Check execution unavailable</p> :
              <p className="assistant-muted">Main folder · read-only · offline · 60s per check</p>}
            {checks.map((check,index)=><fieldset className="grid gap-2" key={check.criterion}>
              <legend>{check.criterion}</legend>
              <label>Executable (absolute path)<Input required placeholder="/usr/bin/grep" value={check.executable}
                aria-label={`Check ${index+1} executable`} disabled={sending} onChange={e=>editCheck(check.criterion,"executable",e.target.value)} /></label>
              <label>Arguments (one per line)<Textarea rows={2} value={check.argumentsText}
                aria-label={`Check ${index+1} arguments`} disabled={sending} onChange={e=>editCheck(check.criterion,"argumentsText",e.target.value)} /></label>
            </fieldset>)}
          </>}
        </fieldset>}
      <Button type="submit" disabled={sending || !canSubmit || !model || !checksReady}>{draft.authorizeChecks?"Authorize and delegate":"Delegate"}</Button>
      </form>
      {error && <p className="ui-feedback" role="alert">{error}</p>}
    </section>
    <section aria-label="Goals" className="assistant-goals">
      <h2>Goals</h2>
      {loadError && <p className="ui-feedback" role="alert">{loadError}</p>}
      {!snapshot && !loadError && <p role="status">Loading…</p>}
      {snapshot?.goals.length === 0 && <p className="assistant-muted">No goals yet</p>}
      {snapshot?.goals.map(goal =>
      <section className="assistant-goal" key={goal.goalId} aria-label={goal.objective}>
        <h3>{goal.objective}</h3>
        <p className="flex flex-wrap gap-x-3">
          {goal.model && <span>{goal.model.modelId}</span>}
          <span>{goal.usedRequests}/{goal.maxRequests} requests</span>
          <span>{!goal.blocked ? goal.execution.replace("_"," ") :
            goal.decisions.some(d => d.state === "pending") ? "Awaiting decision" : "Blocked by declined decision"}</span>
          <span>{goal.verdict}</span>
        </p>
        {goal.execution === "needs_attention" && !goal.blocked && <Button size="sm" variant="outline" disabled={sending || (!goal.model && !model)} onClick={() => void send({kind:"retry",goalId:goal.goalId,...(!goal.model && model?{model}:{})})}>Retry execution</Button>}
        {goal.candidates.map(c => <code key={c.repositoryId}>{c.repositoryId}: {c.commit.slice(0,12)}</code>)}
        <ul>{goal.acceptanceCriteria.map((criterion,index) => {
          const evidence=goal.evidence.find(item=>item.criterion===criterion);
          return <li key={index}>
            {criterion} <span className="assistant-muted">{evidence?(evidence.passed?"Passed":"Failed"):"Not verified"}</span>
            {evidence && <details><summary>Evidence</summary><p>{evidence.evidence}</p></details>}
          </li>;
        })}</ul>
        {goal.checks.length>0 && <details><summary>Authorized checks</summary>
          {goal.checks.map(check=><p key={check.criterion}>{check.criterion}: <code>{JSON.stringify([check.executable,...check.args])}</code></p>)}
        </details>}
        {goal.workers.map(w=><div key={w.delegationId} className="grid gap-1">
          <span>{w.responsibility} ({w.state})</span>
          {w.report && <details>
            <summary>Latest report ({w.report.position})</summary>
            <p className="whitespace-pre-wrap">{w.report.summary}</p>
          </details>}
          {w.control && <WorkerControls key={w.control.generation} goalId={goal.goalId} worker={w}
            disabled={sending} send={send} environmentId={id} drafts={drafts} />}
        </div>)}
        {goal.decisions.map(d => <div key={d.decisionId} className="grid gap-1">
          <strong>{proposalText(d.proposal)}</strong><p>{d.impact}</p>
          {d.state !== "pending" ? <span>{d.state}</span> :
            <div className="flex gap-2">
              <Button type="button" size="sm" disabled={sending} onClick={() => void send({kind:"answer",goalId:goal.goalId,decisionId:d.decisionId,approved:true})}>Approve</Button>
              <Button type="button" variant="outline" size="sm" disabled={sending} onClick={() => void send({kind:"answer",goalId:goal.goalId,decisionId:d.decisionId,approved:false})}>Decline</Button>
            </div>}
        </div>)}
      </section>)}
    </section>
  </div>;
}

function WorkerControls({environmentId,drafts,goalId,worker,disabled,send}:{environmentId:string;drafts:Drafts;goalId:string;
  worker:BrowserAssistantSnapshot["goals"][number]["workers"][number];disabled:boolean;send:(command:BrowserAssistantCommand)=>Promise<boolean>}) {
  const [,redraw]=useReducer(n=>n+1,0);
  const current=worker.control;
  if(!current) return null;
  const target={goalId,delegationId:worker.delegationId,runId:current.runId,generation:current.generation};
  const observation=current.unknown?drafts.observation(environmentId,goalId,current.runId,current.generation,current.unknown.operationId):undefined;
  const observed=observation?.read()??"";
  const action=worker.state==="paused"?"resume":"pause";
  return <div className="grid gap-2">
    <div className="flex gap-2">
      <Button variant="outline" size="sm" disabled={disabled} onClick={()=>void send({kind:"control",...target,requestId:crypto.randomUUID(),action})}>{action==="pause"?"Pause":"Resume"}</Button>
      <Button variant="ghost" size="sm" disabled={disabled} onClick={()=>void send({kind:"control",...target,requestId:crypto.randomUUID(),action:"cancel"})}>Cancel run</Button>
    </div>
    {current.unknown && <form onSubmit={e=>{
      e.preventDefault();
      if(observation && current.unknown && observed.trim()) void send({kind:"confirm_effect",...target,operationId:current.unknown.operationId,revision:current.unknown.revision,observed:observed.trim()})
        .then(ok=>{if(ok){observation.submitted(observed);redraw();}});
    }}>
      <label>Observed result for {current.unknown.targetHint ?? current.unknown.tool}<Input required maxLength={2048} value={observed} onChange={e=>{observation?.edit(e.target.value);redraw();}} /></label>
      <Button size="sm" type="submit" disabled={disabled || !observed.trim()}>Confirm observed effect</Button>
    </form>}
  </div>;
}
