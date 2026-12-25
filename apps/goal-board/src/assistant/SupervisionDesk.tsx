import {GoalBrief} from "./GoalBrief";
import {EnvironmentRoleFields, goConnectionError, roles} from "./EnvironmentRoleFields";
import React, {useCallback, useEffect, useRef, useState} from "react";
import { ChatGPTPlanSettings } from "../components/ChatGPTPlanSettings";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { NativeSelect, NativeSelectOption } from "../components/ui/native-select";
import { chooseProjectDirectory } from "../desktop-selection";
import { requestJson } from "../api";
import { OPENCODE_GO_RESPONSES_BASE_URL, supervisionSnapshotBinding } from "../../../../packages/web-contracts/src/index";
import type { SupervisionCommand, SupervisionRoles, SupervisionSnapshot } from "../../../../packages/web-contracts/src/wire";

const valid = (value:unknown): value is SupervisionSnapshot => supervisionSnapshotBinding.read(value,"reject").ok;
export function SupervisionDesk() {
    const [data,setData] = useState<SupervisionSnapshot>();
    const [error,setError] = useState("");
    const [busy,setBusy] = useState(false);
    const [selected,setSelected] = useState("");
    const [creating,setCreating] = useState(false);
    const [root,setRoot] = useState("");
    const [connectionId,setConnectionId] = useState("");
    const [connections,setConnections] = useState(false);
    const [newConnectionType,setNewConnectionType] = useState<"custom" | "go">("custom");
    const active = useRef(true);
    useEffect(() => {
        active.current = true;
        const abort = new AbortController();
        requestJson("/api/supervision",valid,abort.signal).then(next=>{if(active.current)setData(next);})
            .catch(()=>{if(active.current)setError("Cannot read supervision environments.");});
        return ()=>{active.current=false;abort.abort();};
    },[]);
    async function save(command:SupervisionCommand) {
        setBusy(true); setError("");
        try {
            const next = await requestJson("/api/supervision",valid,undefined,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(command)});
            if(active.current)setData(next);
            return next;
        } catch (error) {
            if(active.current)setError(error instanceof Error && error.message==="stale_supervision_decision"?"This decision is no longer current. Review the latest card.":goConnectionError(error) ?? "Could not complete the request. Check the current environment and try again.");
        } finally {if(active.current)setBusy(false);}
    }
    const reload=useCallback(()=>{void requestJson("/api/supervision",valid).then(next=>{if(active.current)setData(next);}).catch(()=>setError("Cannot read connections."));},[]);
    useEffect(()=>{
        if(busy || !data?.environments.length)return;
        const timer=setTimeout(reload,1500);
        return ()=>clearTimeout(timer);
    },[busy,data,reload]);
    const current = data?.environments.find(e=>e.id===selected) ?? data?.environments[0];
    const editing = data?.connections.find(c=>c.id===connectionId);
    const showEnvironment = !!data?.connections.length && (creating || !current);
    const openCodeGo = editing ? editing.endpoint === OPENCODE_GO_RESPONSES_BASE_URL : newConnectionType === "go";
    return <div className="app-frame assistant-workspace">
        <header className="windowbar"><h1>LazyGoal</h1><div className="assistant-header-actions">
            <Button variant="ghost" onClick={()=>setConnections(!connections)}>Connections</Button>
        </div></header>
        <main className="assistant-main">
            {error && <p role="alert">{error}</p>}
            {data && (connections || data.connections.length===0) && <ul><ChatGPTPlanSettings onChange={reload}/></ul>}
            {data && (connections || data.connections.length===0) && <form className="assistant-composer" key={connectionId + ":" + newConnectionType} onSubmit={async e=>{
                e.preventDefault(); const form=e.currentTarget;const f=new FormData(form);
                const result=await save({kind:"connection",protocol:"responses",label:String(f.get("name")),endpoint:String(f.get("endpoint")),secret:String(f.get("secret")),
                    ...(editing?{id:editing.id,revision:editing.revision}:{})});
                if(result){form.reset();setConnectionId("");setNewConnectionType("custom");setConnections(false);}
            }}><h2>Responses connections</h2>
                <NativeSelect aria-label="Edit connection" value={connectionId} onChange={e=>{setConnectionId(e.target.value);setNewConnectionType("custom");}}>
                    <NativeSelectOption value="">New connection</NativeSelectOption>
                    {data.connections.filter(c=>c.id!=="codex-login").map(c=><NativeSelectOption value={c.id} key={c.id}>{c.label}</NativeSelectOption>)}
                </NativeSelect>
                {!editing && <label>Provider<NativeSelect aria-label="Provider" value={newConnectionType} onChange={event =>
                    setNewConnectionType(event.target.value === "go" ? "go" : "custom")}>
                    <NativeSelectOption value="custom">Custom Responses</NativeSelectOption>
                    <NativeSelectOption value="go">OpenCode Go</NativeSelectOption>
                </NativeSelect></label>}
                <label>Name<Input name="name" required defaultValue={editing?.label ?? (openCodeGo ? "OpenCode Go" : undefined)}/></label>
                <label>Responses base URL<Input name="endpoint" required type="url" readOnly={openCodeGo}
                    defaultValue={openCodeGo ? OPENCODE_GO_RESPONSES_BASE_URL : editing?.endpoint}/></label>
                <label>API key<Input name="secret" type="password" autoComplete="off" required/></label>
                <Button disabled={busy} type="submit">Save connection</Button>
            </form>}
            {current && <section className="assistant-environment"><label>Environment<NativeSelect aria-label="Environment" value={current.id} onChange={e=>setSelected(e.target.value)}>
                {data?.environments.map(env=><NativeSelectOption key={env.id} value={env.id}>{env.name}</NativeSelectOption>)}
            </NativeSelect></label><p>{current.repository.root}</p><Button onClick={()=>setCreating(!creating)}>New environment</Button></section>}
            {current && !showEnvironment && !connections && <GoalBrief key={current.id} environment={current} busy={busy} save={save}/>}
            {showEnvironment && <form className="assistant-composer" onSubmit={async e=>{
                e.preventDefault();const f=new FormData(e.currentTarget);
                const bindings = Object.fromEntries(roles.map(role=>{
                    const c=data!.connections.find(x=>x.id===f.get(role));
                    if(!c)throw Error("Select a connection");
                    return [role,{runtimeId:"codex",profileId:role,connectionId:c.id,revision:c.revision,modelId:String(f.get(role+"Model"))}];
                })) as SupervisionRoles;
                const next=await save({kind:"environment",name:String(f.get("name")),workers:Number(f.get("workers")),root,bindings});
                if(next){setSelected(next.environments.at(-1)?.id??"");setCreating(false);}
            }}><h2>New environment</h2><label>Name<Input required name="name"/></label>
                <label>Main repository<Input required value={root} onChange={e=>setRoot(e.target.value)}/></label>
                <Button type="button" variant="outline" onClick={()=>void chooseProjectDirectory().then(dir=>{if(dir)setRoot(dir);}).catch(()=>setError("Cannot open directory picker."))}>Choose folder…</Button>
                <label>Parallel workers<Input type="number" name="workers" min={1} defaultValue={1} required/></label>
                <EnvironmentRoleFields connections={data!.connections}/>
                <Button type="submit" disabled={busy}>Create environment</Button>
            </form>}
        </main>
    </div>;
}
