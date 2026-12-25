import assert from "node:assert/strict";
import {test} from "node:test";
import {setTimeout as delay} from "node:timers/promises";
import {product} from "./helpers/supervision-product";
import {DatabaseSync} from "node:sqlite";
import {join} from "node:path";

test("guidance waits for the next supervisor, is received once, or remains unused after cancellation",{timeout:70_000},async t=>{
    const release=Promise.withResolvers<void>();
    const entered=Promise.withResolvers<void>();
    const guidanceEntered=Promise.withResolvers<void>();
    const guidanceOutput=Promise.withResolvers<void>();
    const rejected=Promise.withResolvers<void>();
    const frozen=Promise.withResolvers<void>();
    const observed:Array<{id:string;text:string}>=[];
    const p=await product(t,async ({tools,prompt,outputs})=>{
        if(tools.includes("guide_goal")){
            const ctx=JSON.parse(prompt.split("Context: ").at(-1)!);
            if(outputs.length<2)return {name:"guide_goal",args:{goalId:ctx.goal.id}};
            return;
        }
        if(!tools.includes("delegate") || outputs.length)return;
        const input=JSON.parse(prompt);
        for(const fact of input.facts as Array<{detail:string}>){
            if(!fact.detail.startsWith("{"))continue;
            const row=JSON.parse(fact.detail);
            if(row.kind==="user_guidance")observed.push({id:row.messageId,text:row.text});
        }
        if(observed.length===1 && input.facts.some((f:{detail:string})=>f.detail.includes("guide-one"))){guidanceEntered.resolve();await guidanceOutput.promise;}
        if(input.facts.some((f:{detail:string})=>f.detail==="Goal confirmed")){
            if(input.goal.brief.objective==="First"){entered.resolve();await release.promise;}
            else{frozen.resolve();await rejected.promise;}
        }
    });
    const env=p.environmentId;
    const start=(objective:string)=>p.start({objective,files:["report"],maxTurns:8,
        checks:[{criterion:"report",executable:"/usr/bin/test",args:["-f","report"]}]});
    const ask=(goalId:string,messageId:string)=>p.request({kind:"ask",environmentId:env,goalId,revision:0,message:"Prioritize the existing report",messageId});
    const receipt=async(goal:string,text:string)=>{
        for(let i=0;i<180;i++){
            const found=(await p.desk()).messages.filter(m=>m.speaker==="host" && m.goalId===goal && m.text.includes(text));
            if(found.length)return found;
            await delay(40);
        }
        assert.fail("Missing receipt: "+text);
    };
    try{
        await start("First");await entered.promise;
        const first=await p.goal();
        await ask(first.id,"guide-one");await ask(first.id,"guide-one");
        assert.equal((await receipt(first.id,"pending delivery")).length,1);
        assert.deepEqual(observed,[]);
        release.resolve();
        await guidanceEntered.promise;
        assert.equal((await p.desk()).messages.filter(m=>m.goalId===first.id && m.text.includes("received by the supervisor")).length,0);
        guidanceOutput.resolve();
        assert.equal((await receipt(first.id,"received by the supervisor")).length,1);
        for(let i=0;i<100 && !observed.length;i++)await delay(20);
        assert.deepEqual(observed,[{id:"guide-one",text:"Prioritize the existing report"}]);
        await start("Second");await frozen.promise;
        const second=await p.goal();
        await ask(second.id,"guide-two");await receipt(second.id,"pending delivery");
        const stop=p.request({kind:"control",environmentId:env,goalId:second.id,delegationId:null,revision:second.revision,action:"cancel"});
        await stop;rejected.resolve();
        await receipt(second.id,"not adopted");
        assert.deepEqual(observed,[{id:"guide-one",text:"Prioritize the existing report"}]);
        assert.equal((await p.desk()).messages.filter(m=>m.goalId===second.id && m.text.includes("received by the supervisor")).length,0);
    }finally{release.resolve();rejected.resolve();guidanceOutput.resolve();}
});

test("declining a supervisor turn grants nothing and undelivered guidance follows the next funded turn",{timeout:60_000},async t=>{
    const seen:string[]=[];
    const p=await product(t,({tools,prompt,outputs})=>{
        if(outputs.length)return;
        if(tools.includes("guide_goal")){
            const ctx=JSON.parse(prompt.split("Context: ").at(-1)!);
            return {name:"guide_goal",args:{goalId:ctx.goal.id}};
        }
        if(tools.includes("delegate")){
            for(const {detail} of JSON.parse(prompt).facts){
                if(detail.startsWith("{"))seen.push(JSON.parse(detail).messageId);
            }
        }
    });
    await p.start({objective:"Report",files:["report"],maxTurns:1,checks:[{criterion:"Report",executable:"/usr/bin/test",args:["-f","report"]}]});
    const original=await p.wait(g=>!!g && g.used===1);
    const env=p.environmentId;
    for(const [i,id] of ["first","second"].entries()){
        await p.request({kind:"ask",environmentId:env,goalId:original.id,message:"Prioritize the existing result",messageId:id,revision:0});
        const g=await p.wait(g=>g.decisions.length===i+1);
        const d=g.decisions[i]!;
        assert.deepEqual(seen,[]);
        await p.request({kind:"answer",environmentId:env,goalId:g.id,decisionId:d.id,revision:d.revision,approve:i===1});
    }
    for(let i=0;i<120;i++){
        if((await p.desk()).messages.filter(m=>m.text.includes("received by the supervisor")).length===2)break;
        await delay(50);
    }
    assert.deepEqual(seen,["first","second"]);
    const desk=await p.desk();
    assert.equal(desk.goals[0]!.brief.maxTurns,2);
    assert.equal(desk.messages.filter(m=>m.text.includes("received by the supervisor")).length,2);
});

test("a started supervisor whose provider cannot be reached never receives guidance in the ledger",{timeout:60_000},async t=>{
    const p=await product(t,({tools,prompt,outputs})=>{
        if(tools.includes("guide_goal") && !outputs.length){
            const ctx=JSON.parse(prompt.split("Context: ").at(-1)!);
            return {name:"guide_goal",args:{goalId:ctx.goal.id}};
        }
    });
    await p.start({objective:"Report",files:["report"],maxTurns:4,checks:[{criterion:"Report",executable:"/usr/bin/test",args:["-f","report"]}]});
    const original=await p.wait(g=>!!g && g.used===1);
    const db=new DatabaseSync(join(p.home,"supervision","supervision.sqlite"),{readOnly:true});
    try{
        for(let i=0;i<120 && !db.prepare("SELECT 1 FROM codex_runs WHERE role='supervisor' AND phase='completed'").get();i++)await delay(50);
        assert.ok(db.prepare("SELECT 1 FROM codex_runs WHERE role='supervisor' AND phase='completed'").get());
        const provider=p.received.find(r=>r.tools.includes("delegate"))!.provider;
        await p.stopProvider(provider);
        await p.request({kind:"ask",environmentId:p.environmentId,goalId:original.id,revision:0,messageId:"offline-guide",message:"Prioritize the report"});
        await p.wait(g=>g.state==="blocked");
        const turn=db.prepare("SELECT phase,turnId FROM codex_runs WHERE goal=? AND role='supervisor' ORDER BY rowid DESC LIMIT 1").get(original.id);
        assert.equal(turn?.phase,"unknown");assert.ok(turn?.turnId,"turn/start acknowledged before upstream connection failed");
        const guide=db.prepare("SELECT state,receipt FROM assistant_guidance WHERE message='offline-guide'").get();
        assert.equal(guide?.state,"pending");assert.equal(guide?.receipt,null);
        assert.equal(p.received.filter(r=>r.tools.includes("delegate")).length,1);
        const messages=(await p.desk()).messages;
        assert.equal(messages.filter(m=>m.text.includes("pending delivery")).length,1);
        assert.equal(messages.filter(m=>m.text.includes("received by the supervisor")).length,0);
    }finally{db.close();}
});
