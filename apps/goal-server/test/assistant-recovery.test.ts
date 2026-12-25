import assert from "node:assert/strict";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {product} from "./helpers/supervision-product";

const brief={objective:"Prepare report",files:["report"],maxTurns:2,checks:[{criterion:"Report exists",executable:"/usr/bin/test",args:["-f","report"]}]};
async function until<T>(read:()=>T|Promise<T>){
    for(let i=0;i<220;i++){const value=await read();if(value)return value as NonNullable<T>;await delay(50);}
    throw Error("Expected durable state did not arrive");
}

test("post-commit host loss restores the original confirmation, real dispatch and isolated environment",{timeout:60_000},async t=>{
    const p=await product(t,({tools,outputs,prompt})=>{
        if(outputs.length)return;
        if(tools.includes("propose_goal"))return {name:"propose_goal",args:{brief}};
        if(tools.includes("delegate") && prompt.includes("Goal confirmed"))return {name:"delegate",args:{instruction:"Write report",files:["report"]}};
    },undefined,true);
    const environmentId=p.environmentId;
    const other=(await p.request({kind:"environment",root:p.root,name:"Beta",workers:1,bindings:(await p.request()).environments[0]!.bindings})).environments[1]!;
    const ask=(env:string,text:string)=>p.request({kind:"ask",environmentId:env,revision:0,messageId:"same-local-id",message:text});
    await ask(environmentId,"Prepare alpha report");await ask(other.id,"Prepare beta report");
    const first=await until(async()=>(await p.desk()).proposals?.[0]);
    const beta=await until(async()=>(await p.request()).environments[1]?.desk.proposals?.[0]);
    const confirm={kind:"proposal",environmentId,proposalId:first.id,revision:first.revision,approve:true};
    const fault=await p.interruptAfter("decideProposal");
    await assert.rejects(p.request(confirm),/fetch failed/);await fault.crashed();
    await p.reopen();await p.request(confirm);
    const goal=await p.wait(g=>!!g && g.delegations.length===1 && g.used===2);
    await until(()=>p.received.find(r=>r.tools.includes("publish")));
    const db=new DatabaseSync(join(p.home,"supervision/supervision.sqlite"),{readOnly:true});
    try{
        assert.equal(db.prepare("SELECT count(*) n FROM facts WHERE goal=? AND detail='Goal confirmed'").get(goal.id)?.n,1);
        assert.equal(db.prepare("SELECT count(*) n FROM codex_runs WHERE role='worker' AND goal=?").get(goal.id)?.n,1);
        assert.equal(db.prepare("SELECT count(*) n FROM turns WHERE role='worker' AND goal=?").get(goal.id)?.n,1);
    }finally{db.close();}
    await p.reopen();await p.request(confirm);
    const [a,b]=(await p.request()).environments;
    assert.deepEqual(a!.desk.goals.map(g=>g.id),[goal.id]);assert.equal(a!.desk.proposals![0]!.goalId,goal.id);
    assert.equal(a!.desk.messages.filter(m=>m.text==="Goal started.").length,1);
    assert.equal(b!.desk.proposals![0]!.id,beta.id);assert.equal(b!.desk.proposals![0]!.state,"pending");assert.deepEqual(b!.desk.goals,[]);
    assert.ok(b!.desk.messages.every(m=>!m.text.includes("alpha report")));assert.ok(a!.desk.messages.every(m=>!m.text.includes("beta report")));
    assert.equal(p.git("rev-parse","HEAD"),p.base);
});

test("crashes at pending guidance and terminal COMMIT restore one decision, delivery and host-only offline result",{timeout:70_000},async t=>{
    const seen:string[]=[];
    const p=await product(t,({tools,prompt,outputs})=>{
        if(outputs.length)return;
        if(tools.includes("guide_goal"))return {name:"guide_goal",args:{goalId:JSON.parse(prompt.split("Context: ").at(-1)!).goal.id}};
        if(tools.includes("delegate"))for(const {detail} of JSON.parse(prompt).facts){if(detail.startsWith("{"))seen.push(JSON.parse(detail).messageId);}
    },undefined,true);
    await p.start({...brief,maxTurns:1});const environmentId=p.environmentId;
    const g=await p.wait(g=>!!g && g.used===1);
    const db=new DatabaseSync(join(p.home,"supervision/supervision.sqlite"),{readOnly:true});
    try{
        await until(()=>db.prepare("SELECT 1 FROM codex_runs WHERE goal=? AND phase='completed'").get(g.id));
        const guidance={kind:"ask",environmentId,revision:0,goalId:g.id,messageId:"guide",message:"Prioritize the existing report"};
        const cut=await p.interruptAfter("chatGuide");await p.request(guidance).catch(e=>assert.match(String(e),/fetch failed/));await cut.crashed();
        assert.equal(db.prepare("SELECT state FROM assistant_guidance WHERE message='guide'").get()?.state,"pending");
        await p.reopen();const pending=await p.wait(g=>g.decisions.some(d=>d.state==="pending"));
        const decision=pending.decisions[0]!;
        await p.reopen();await p.request(guidance);
        assert.deepEqual((await p.goal()).decisions,[decision]);assert.deepEqual(seen,[]);
        assert.equal((await p.desk()).messages.filter(m=>m.text.includes("Guidance pending")).length,1);
        const answer={kind:"answer",environmentId,goalId:g.id,decisionId:decision.id,revision:decision.revision,approve:true};
        await p.request(answer);await until(async()=>(await p.desk()).messages.find(m=>m.text.includes("received by the supervisor")));
        await until(()=>db.prepare("SELECT count(*) n FROM codex_runs WHERE goal=? AND role='supervisor' AND phase='completed'").get(g.id)?.n===2);
        const final=await p.goal();assert.equal(final.used,2);assert.deepEqual(seen,["guide"]);
        assert.equal(db.prepare("SELECT count(*) n FROM facts WHERE goal=? AND detail LIKE '%user_guidance%'").get(g.id)?.n,1);
        const cancel={kind:"control",environmentId,goalId:g.id,delegationId:null,revision:final.revision,action:"cancel"};
        const stop=await p.interruptAfter("control");await assert.rejects(p.request(cancel),/fetch failed/);await stop.crashed();
        assert.equal(db.prepare("SELECT count(*) n FROM assistant_events WHERE goal=? AND event='terminal:cancelled'").get(g.id)?.n,1);
        for(const provider of new Set(p.received.map(r=>r.provider)))await p.stopProvider(provider);
        await p.reopen();const desk=await p.desk();await p.reopen();const restored=await p.desk();
        assert.deepEqual(restored,desk);assert.equal(desk.goals[0]!.state,"cancelled");
        assert.equal(desk.messages.filter(m=>m.text.includes("received by the supervisor")).length,1);
        assert.equal(desk.messages.filter(m=>m.text.includes("Your branch was not updated")).length,1);
        assert.equal(desk.messages.filter(m=>m.id==="guide").length,1);
        assert.equal(p.git("rev-parse","HEAD"),p.base);
    }finally{db.close();}
});

test("reconciliation expires bound grants/proposals and flags an interrupted reply without replay",{timeout:60_000},async t=>{
    const p=await product(t,({tools,outputs,prompt})=>{
        if(outputs.length || !tools.includes("propose_goal"))return;
        const ctx=JSON.parse(prompt.split("Context: ").at(-1)!);
        if(ctx.messages.at(-1).includes("Explore"))return {name:"request_exploration",args:{paths:["report"],reason:"Need baseline text"}};
        return {name:"propose_goal",args:{brief}};
    },undefined,true);
    const environmentId=p.environmentId;
    const ask=(messageId:string,message:string)=>p.request({kind:"ask",environmentId,revision:0,messageId,message});
    await ask("explore","Explore the report");const grant=await until(async()=>(await p.desk()).explorations?.[0]);
    await ask("propose","Propose report");const proposal=await until(async()=>(await p.desk()).proposals?.[0]);
    const fault=await p.interruptAfter("chatMessage");await assert.rejects(ask("incomplete","A separate question"),/fetch failed/);await fault.crashed();
    const calls=p.received.length;
    await p.reopen(()=>{p.git("-c","user.name=Test","-c","user.email=test@example.invalid","commit","--allow-empty","-qm","new baseline");});
    const desk=await p.desk();assert.equal(desk.explorations![0]!.state,"expired");assert.equal(desk.proposals![0]!.state,"expired");
    assert.equal(desk.messages.filter(m=>m.text.includes("response interrupted") && m.topicId===desk.messages.find(m=>m.id==="incomplete")!.topicId).length,1);
    await p.request({kind:"proposal",environmentId,proposalId:proposal.id,revision:proposal.revision,approve:true},409);
    await p.request({kind:"exploration",environmentId,grantId:grant.id,revision:grant.revision,approve:true},409);
    await ask("incomplete","A separate question");await p.reopen();
    assert.deepEqual(await p.desk(),desk);assert.equal(desk.goals.length,0);assert.equal(p.received.length,calls);
});

test("a committed exploration approval is restored but never replayed into a model call",{timeout:50_000},async t=>{
    const p=await product(t,({tools,outputs})=>tools.includes("request_exploration") && outputs.length===0?
        {name:"request_exploration",args:{paths:["report"],reason:"Inspect report"}}:undefined,undefined,true);
    const environmentId=p.environmentId;
    await p.request({kind:"ask",environmentId,revision:0,messageId:"ask-permission",message:"Explore the report"});
    const grant=await until(async()=>(await p.desk()).explorations?.[0]);
    // Wait for the original request turn to settle before cutting the new grant's COMMIT.
    const db=new DatabaseSync(join(p.home,"supervision/supervision.sqlite"),{readOnly:true});
    try{
        await until(()=>db.prepare("SELECT 1 FROM codex_runs WHERE attempt='ask-permission' AND phase='completed'").get());
        const cmd={kind:"exploration",environmentId,grantId:grant.id,revision:grant.revision,approve:true};
        const cut=await p.interruptAfter("decideGrant");await assert.rejects(p.request(cmd),/fetch failed/);await cut.crashed();
        const before=p.received.length;
        await p.reopen();await p.request(cmd,409);
        const restored=await p.desk();assert.equal(restored.explorations![0]!.state,"approved");
        assert.equal(restored.messages.filter(m=>m.text==="Exploration allowed.").length,1);
        assert.equal(restored.messages.filter(m=>m.text.startsWith("Assistant response interrupted.")).length,1);
        await p.reopen();assert.deepEqual(await p.desk(),restored);assert.equal(p.received.length,before);
        assert.equal(db.prepare("SELECT count(*) n FROM assistant_reads").get()?.n,0);
        assert.equal(restored.goals.length,0);
    }finally{db.close();}
});
