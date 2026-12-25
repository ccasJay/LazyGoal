import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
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
