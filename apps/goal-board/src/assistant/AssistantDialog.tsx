import React, { useEffect, useReducer, useRef, useState } from "react";
import type { BrowserAssistantCommand, BrowserAssistantProposal, BrowserAssistantSnapshot } from "../../../../packages/web-contracts/src/index";
import { useProjectRegistry } from "../hooks/useProjectRegistry";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "../components/ui/native-select";
import { AssistantModelChoice } from "./AssistantModelChoice";
import { assistantRequest } from "./assistant-api";
import type { createAssistantDrafts } from "./assistant-drafts";

type Drafts = ReturnType<typeof createAssistantDrafts>;

function proposalText(proposal: BrowserAssistantProposal) {
  if (proposal.kind === "budget") return `Add ${proposal.additionalRequests} model requests`;
  if (proposal.kind === "criteria") return "Change acceptance criteria to: " + proposal.acceptanceCriteria.join("; ");
  return `Allow ${proposal.tool} for ${proposal.scope} (operation ${proposal.operationId})`;
}

/** 只显示当前选择的环境。重新挂载时从宿主读取待决事项，从窗口取回未提交输入。 */
export function AssistantDialog({ drafts, initialEnvironment, selected, onSelect, onClose }: {
  drafts: Drafts; initialEnvironment: string | null; selected: string | null;
  onSelect(id: string): void; onClose(): void;
}) {
  const registry = useProjectRegistry();
  const projects = registry.projects ?? [];
  const preferred = selected ?? initialEnvironment;
  const environment = projects.find(p => p.projectId === preferred) ?? projects[0];
  useEffect(() => { if (environment && selected !== environment.projectId) onSelect(environment.projectId); }, [environment,selected,onSelect]);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[85vh] overflow-y-auto" aria-describedby={undefined}>
      <DialogTitle>Assistant</DialogTitle>
      {registry.error && <p role="alert">{registry.error}</p>}
      {environment ? <>
        <label>Environment
          <NativeSelect value={environment.projectId} onChange={e => onSelect(e.target.value)}>
            {projects.map(p => <NativeSelectOption key={p.projectId} value={p.projectId}>{p.name}</NativeSelectOption>)}
          </NativeSelect>
        </label>
        <EnvironmentDesk key={environment.projectId} id={environment.projectId}
          canSubmit={environment.mainFolderId !== null && environment.folders.some(f => f.folderId === environment.mainFolderId && !f.missing)}
          drafts={drafts} />
      </> : <p role="status">{registry.projects === null ? "Loading…" : "Add a project folder to delegate a goal."}</p>}
    </DialogContent>
  </Dialog>;
}

function EnvironmentDesk({id,canSubmit,drafts}: {id:string;canSubmit:boolean;drafts:Drafts}) {
  const [snapshot,setSnapshot] = useState<BrowserAssistantSnapshot>();
  const [error,setError] = useState("");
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
          if (!controller.signal.aborted && revision === sequence.current) setSnapshot(next);
        } catch (cause) {
          if (!controller.signal.aborted && revision === sequence.current) setError(String(cause));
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
  const edit = (patch: Partial<Pick<typeof draft,"objective"|"criteria"|"budget"|"name"|"modelId">>) => {drafts.edit(id,patch); redraw();};
  const criteria = draft.criteria.split("\n").map(line => line.trim()).filter(Boolean);
  const maxRequests = Number(draft.budget);
  const model=draft.name && draft.modelId ? {name:draft.name,modelId:draft.modelId}:undefined;
  return <>
    <form className="grid gap-3" onSubmit={e => {
      e.preventDefault();
      if (canSubmit && model && draft.objective.trim() && criteria.length && maxRequests > 0 && Number.isSafeInteger(maxRequests)) {
        void send({kind:"delegate",requestId:draft.requestId,objective:draft.objective.trim(),acceptanceCriteria:criteria,maxRequests,model});
      }
    }}>
      <label>Goal<Textarea aria-label="Goal" required maxLength={8192} value={draft.objective} disabled={sending} onChange={e => edit({objective:e.target.value})} /></label>
      <label>Acceptance criteria<Textarea aria-label="Acceptance criteria" required maxLength={8192} value={draft.criteria} disabled={sending} onChange={e => edit({criteria:e.target.value})} /></label>
      <label>Model request budget<Input type="number" min={1} step={1} required value={draft.budget} disabled={sending} onChange={e => edit({budget:e.target.value})} /></label>
      <AssistantModelChoice id={id} name={draft.name} modelId={draft.modelId} change={(name,modelId)=>edit({name,modelId})} />
      <Button type="submit" disabled={sending || !canSubmit || !model}>Delegate</Button>
    </form>
    {error && <p role="alert">{error}</p>}
    {snapshot && <section aria-label="Goals" className="grid gap-3">{snapshot.goals.map(goal =>
      <section key={goal.goalId} aria-label={goal.objective}>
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
        <ul>{goal.acceptanceCriteria.map((criterion,index) => <li key={index}>{criterion}</li>)}</ul>
        {goal.workers.map(w=><div key={w.delegationId} className="grid gap-1">
          <span>{w.responsibility} ({w.state})</span>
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
      </section>)}</section>}
  </>;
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
