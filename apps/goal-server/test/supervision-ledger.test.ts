import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {SupervisionDatabase} from "../src/supervision/database";
import type {WorkIdentity} from "../src/supervision/work-contract";
import type {SupervisionSnapshot} from "../../../packages/web-contracts/src/wire";

test("only one competing worker gets the last turn and a grant funds exactly the waiting attempt",async t=>{
    const path=await mkdtemp(join(await realpath(tmpdir()),"lg-budget-"));
    t.after(()=>rm(path,{recursive:true,force:true}));
    const db=new SupervisionDatabase(path);
    t.after(()=>db.close());
    const write=<T=unknown>(method:string,input:unknown={})=>db.request<T>("writer",method,input);
    const connectionId=await write<string>("connection",{label:"fixture",endpoint:"http://localhost",secret:"fake"});
    const binding={connectionId,revision:1,modelId:"local"};
    const environmentId=await write<string>("environment",{name:"fixture",repository:{},workers:2,
        bindings:{assistant:binding,worker:binding,supervisor:binding,verifier:binding}});
    const brief={objective:"Test",maxTurns:2,files:["a","b"],checks:[]};
    await write("deskCommand",{kind:"draft",environmentId,revision:0,brief});
    const goalId=await write<string>("deskCommand",{kind:"confirm",environmentId,revision:1,brief,requestId:"request"});
    const next=()=>write<{identity:WorkIdentity}|null>("nextTurn");
    const snapshot=async()=>(await db.request<SupervisionSnapshot>("reader","snapshot")).environments[0]!.desk.goals[0]!;
    const supervisor=await next();
    assert.ok(supervisor);
    const {identity}=supervisor;
    assert.equal(await next(),null);
    await write("reserveRun",{identity,...binding,cwd:path});
    const call={identity,threadId:"thread",turnId:"turn",processGeneration:"one"};
    await write("bindRun",call);
    for(const file of brief.files){
        const op={...call,name:"delegate",callId:file,args:{instruction:"Write "+file,files:[file]}};
        assert.deepEqual(await write("operation",op),await write("operation",op));
    }
    const attempts=await Promise.all([next(),next()]);
    assert.equal(attempts.filter(Boolean).length,1);
    const before=await snapshot();
    assert.deepEqual([before.used,before.reserved,before.remaining],[1,1,0]);
    const d=before.decisions[0]!;
    const answer={goalId,environmentId,decisionId:d.id,revision:d.revision,approve:true};
    await assert.rejects(write("answer",{...answer,revision:2}));
    await Promise.all([write("answer",answer),write("answer",answer)]);
    await assert.rejects(write("answer",{...answer,approve:false}));
    const resumed=await next();
    assert.ok(resumed);
    assert.notEqual(resumed.identity.delegationId,attempts[0]!.identity.delegationId);
    assert.equal(await next(),null);
    await write("dispatchFailed",{identity:resumed.identity});
    const after=await snapshot();
    assert.deepEqual([after.used,after.reserved,after.remaining],[1,1,1]);
});

test("a lost COMMIT reply freezes both lanes and retains the execution lease until close",async t=>{
    const path=await mkdtemp(join(await realpath(tmpdir()),"lg-owner-"));
    t.after(()=>rm(path,{recursive:true,force:true}));
    const first=new SupervisionDatabase(path);
    t.after(()=>first.close());
    await first.request("reader","snapshot");
    async function locked(){
        const second=new SupervisionDatabase(path);
        try{await assert.rejects(second.request("reader","snapshot"),/owner/);}
        finally{await second.close();}
    }
    await locked();
    const writer=first["writer"]!.worker;
    writer.removeAllListeners("message");
    writer.once("message",()=>void writer.terminate());
    await assert.rejects(first.request("writer","connection",{label:"one",endpoint:"http://localhost",secret:"fake"}),/reconciliation/);
    await assert.rejects(first.request("reader","snapshot"),/reconciliation/);
    await locked();
    await first.close();
    const reopened=new SupervisionDatabase(path);
    t.after(()=>reopened.close());
    const snapshot=await reopened.request<SupervisionSnapshot>("reader","snapshot");
    assert.deepEqual(snapshot.connections.map(c=>c.label),["one"]);
});

test("cold recovery settles an active turn from its A2A task receipt instead of marking it unknown",async t=>{
    const path=await mkdtemp(join(await realpath(tmpdir()),"lg-recover-"));
    t.after(()=>rm(path,{recursive:true,force:true}));
    const db=new SupervisionDatabase(path);
    t.after(()=>db.close());
    const write=<T=unknown>(method:string,input:unknown={})=>db.request<T>("writer",method,input);
    const connectionId=await write<string>("connection",{label:"fixture",endpoint:"http://localhost",secret:"fake"});
    const binding={connectionId,revision:1,modelId:"local"};
    const environmentId=await write<string>("environment",{name:"fixture",repository:{},workers:1,
        bindings:{assistant:binding,worker:binding,supervisor:binding,verifier:binding}});
    const brief={objective:"Recover",maxTurns:3,files:["a"],checks:[]};
    await write("deskCommand",{kind:"draft",environmentId,revision:0,brief});
    const goalId=await write<string>("deskCommand",{kind:"confirm",environmentId,revision:1,brief,requestId:"request"});
    const turn=await write<{key:string;prompt:string;identity:WorkIdentity}>("nextTurn");
    assert.ok(turn);
    await write("reserveRun",{identity:turn.identity,...binding,cwd:path});
    await write("bindRun",{identity:turn.identity,threadId:"thread",turnId:"turn",processGeneration:"one"});
    const owner="lazygoal-host:supervisor",messageId="message",contextId="context";
    await write("intent",{env:environmentId,owner,key:turn.key,digest:"digest",work:JSON.stringify({prompt:turn.prompt}),messageId,contextId});
    const claim=await write<{created:boolean;row:{taskId:string}}>("claimTask",{env:environmentId,owner,key:turn.key,prompt:turn.prompt,id:messageId,contextId});
    assert.equal(claim.created,true);
    await write("taskUpdate",{env:environmentId,owner,id:claim.row.taskId,state:3,
        wire:JSON.stringify({id:claim.row.taskId,contextId,status:{state:"TASK_STATE_COMPLETED"}})});
    await write("recover");
    const snapshot=await db.request<SupervisionSnapshot>("reader","snapshot");
    const goal=snapshot.environments[0]!.desk.goals.find(g=>g.id===goalId)!;
    assert.equal(goal.state,"running");
    assert.equal(goal.used,1);
    assert.equal(goal.reserved,0);
});

async function setupUnknownWorker(t:import("node:test").TestContext,options:{unresolved?:boolean,taskState?:"working"|"canceled"}={}){
    const path=await mkdtemp(join(await realpath(tmpdir()),"lg-late-stop-"));
    t.after(()=>rm(path,{recursive:true,force:true}));
    const db=new SupervisionDatabase(path);
    t.after(()=>db.close());
    const write=<T=unknown>(method:string,input:unknown={})=>db.request<T>("writer",method,input);
    const connectionId=await write<string>("connection",{label:"fixture",endpoint:"http://localhost",secret:"fake"});
    const binding={connectionId,revision:1,modelId:"local"};
    const environmentId=await write<string>("environment",{name:"fixture",repository:{},workers:1,
        bindings:{assistant:binding,worker:binding,supervisor:binding,verifier:binding}});
    const brief={objective:"Late stop",maxTurns:3,files:["a"],checks:[]};
    await write("deskCommand",{kind:"draft",environmentId,revision:0,brief});
    const goalId=await write<string>("deskCommand",{kind:"confirm",environmentId,revision:1,brief,requestId:"request"});
    const supervisor=await write<{identity:WorkIdentity}>("nextTurn");
    await write("reserveRun",{identity:supervisor.identity,...binding,cwd:path});
    const supervisorBinding={threadId:"supervisor-thread",turnId:"supervisor-turn",processGeneration:"supervisor-process"};
    await write("bindRun",{identity:supervisor.identity,...supervisorBinding});
    const delegated=await write<{id:string}>("operation",{identity:supervisor.identity,...supervisorBinding,name:"delegate",
        callId:"delegate",args:{instruction:"Write a",files:["a"]}});
    await write("finishRun",{identity:supervisor.identity,phase:"completed",...supervisorBinding});
    const worker=await write<{key:string;prompt:string;identity:WorkIdentity}>("nextTurn");
    assert.ok(worker);
    await write("prepared",{identity:worker.identity,receipt:{device:"device",inode:"inode"}});
    await write("reserveRun",{identity:worker.identity,...binding,cwd:path});
    const workerBinding={threadId:"worker-thread",turnId:"worker-turn",processGeneration:"worker-process"};
    await write("bindRun",{identity:worker.identity,...workerBinding});
    const owner="lazygoal-host:worker",messageId="message",contextId="context";
    await write("intent",{env:environmentId,owner,key:worker.key,digest:"digest",work:JSON.stringify({prompt:worker.prompt}),messageId,contextId});
    const claim=await write<{row:{taskId:string}}>("claimTask",{env:environmentId,owner,key:worker.key,prompt:worker.prompt,id:messageId,contextId});
    const taskId=claim.row.taskId;
    if(options.unresolved){
        await write("operation",{identity:worker.identity,threadId:workerBinding.threadId,turnId:workerBinding.turnId,
            callId:"native-call",name:"edit_files",args:{patch:"pending"}});
    }
    await write("recover");
    const snapshot=async()=>(await db.request<SupervisionSnapshot>("reader","snapshot")).environments[0]!.desk.goals.find(g=>g.id===goalId)!;
    const blocked=await snapshot();
    const tasks=await write<Array<{attempt:string;task:string|null}>>("control",{environmentId,goalId:goalId,
        delegationId:null,action:"cancel",revision:blocked.revision});
    assert.equal(tasks.length,1);
    assert.equal(tasks[0]!.attempt,worker.identity.attemptId);
    if(options.taskState==="canceled"){
        await write("taskUpdate",{env:environmentId,owner,id:taskId,state:5,
            wire:JSON.stringify({id:taskId,contextId,status:{state:"TASK_STATE_CANCELED"}})});
    }
    return {path,databasePath:join(path,"supervision.sqlite"),db,write,environmentId,goalId,delegationId:delegated.id,worker,workerBinding,taskId,snapshot};
}

function turnPhase(path:string,attemptId:string){
    const db=new DatabaseSync(path,{readOnly:true});
    try{return (db.prepare("SELECT phase FROM turns WHERE id=?").get(attemptId) as {phase:string}|undefined)?.phase;}
    finally{db.close();}
}

test("a verified late interrupted terminal settles an unknown stopping turn and cancels the goal",async t=>{
    const f=await setupUnknownWorker(t,{taskState:"canceled"});
    await f.write("finishRun",{identity:f.worker.identity,phase:"interrupted",...f.workerBinding});
    const goal=await f.snapshot();
    assert.equal(goal.state,"cancelled");
    assert.equal(goal.delegations.find(d=>d.id===f.delegationId)!.state,"cancelled");
    assert.equal(turnPhase(f.databasePath,f.worker.identity.attemptId),"interrupted");
    const db=new DatabaseSync(f.databasePath,{readOnly:true});
    try{
        assert.equal((db.prepare("SELECT phase FROM codex_runs WHERE attempt=?").get(f.worker.identity.attemptId) as {phase:string}).phase,"interrupted");
        assert.equal(db.prepare("SELECT count(*) AS n FROM turns WHERE delegation=? AND phase IN ('queued','admitted')").get(f.delegationId)?.n,0);
    }finally{db.close();}
});

test("verified late recovery settles an unknown canceled task but stale generation or missing native proof stays unknown",async t=>{
    const stale=await setupUnknownWorker(t,{taskState:"working"});
    await assert.rejects(stale.write("finishRun",{identity:stale.worker.identity,phase:"interrupted",
        ...stale.workerBinding,processGeneration:"other-process"}),/Database command failed/);
    await assert.rejects(stale.write("finishRun",{identity:{...stale.worker.identity,generation:"wrong-generation"},phase:"interrupted",
        ...stale.workerBinding}),/Database command failed/);
    await stale.write("recover");
    assert.equal(turnPhase(stale.databasePath,stale.worker.identity.attemptId),"unknown");
    const stopping=await stale.snapshot();
    assert.equal(stopping.state,"stopping");
    assert.equal(stopping.delegations.find(d=>d.id===stale.delegationId)!.state,"stopping");

    const missing=await setupUnknownWorker(t,{unresolved:true,taskState:"canceled"});
    await missing.write("finishRun",{identity:missing.worker.identity,phase:"interrupted",...missing.workerBinding});
    await missing.write("recover");
    assert.equal(turnPhase(missing.databasePath,missing.worker.identity.attemptId),"unknown");
    const blocked=await missing.snapshot();
    assert.equal(blocked.state,"stopping");
    assert.equal(blocked.delegations.find(d=>d.id===missing.delegationId)!.state,"stopping");

    const recovered=await setupUnknownWorker(t,{taskState:"canceled"});
    await recovered.write("recover");
    assert.equal(turnPhase(recovered.databasePath,recovered.worker.identity.attemptId),"interrupted");
    const cancelled=await recovered.snapshot();
    assert.equal(cancelled.state,"cancelled");
    assert.equal(cancelled.delegations.find(d=>d.id===recovered.delegationId)!.state,"cancelled");
});
