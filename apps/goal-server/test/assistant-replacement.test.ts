import assert from "node:assert/strict";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {product} from "./helpers/supervision-product";

test("changed objectives need an independent proposal, a bound original choice and a separate start",{timeout:90_000},async t=>{
    const before={objective:"Original report",files:["old.md"],maxTurns:4,
        checks:[{criterion:"Old report",executable:"/usr/bin/test",args:["-f","old.md"]}]};
    const after={objective:"Fresh report",files:["new.md"],maxTurns:2,
        checks:[{criterion:"New report",executable:"/usr/bin/test",args:["-f","new.md"]}]};
    const inputs:string[]=[];
    const p=await product(t,({tools,prompt,outputs})=>{
        if(!tools.includes("start_replacement") || outputs.length)return;
        const ctx=JSON.parse(prompt.split("Context: ").at(-1)!);
        if(ctx.replacementFor){inputs.push(JSON.stringify(ctx));return {name:"propose_goal",args:{brief:after}};}
        return {name:"start_replacement",args:{goalId:ctx.goal.id}};
    });
    const environmentId=p.environmentId;
    for(const choice of ["continue","cancel"] as const){
        await p.start(before);
        const original=await p.wait(g=>!!g && g.used===1);
        const ask={kind:"ask",environmentId,revision:0,goalId:original.id,messageId:"change-"+choice,message:"Change the goal: write a fresh report in new.md."};
        await p.request(ask);await p.request(ask);
        const proposals=async()=>(await p.desk()).proposals?.filter(x=>x.original?.goalId===original.id)??[];
        for(let i=0;i<120 && !(await proposals()).length;i++)await delay(50);
        const rows=await proposals();
        assert.equal(rows.length,1);
        const replacement=rows[0]!;
        assert.deepEqual(replacement.brief,after);
        assert.equal(replacement.goalId,undefined);
        const confirm={kind:"proposal",environmentId,proposalId:replacement.id,revision:replacement.revision,approve:true};
        await p.request(confirm,409);
        const decide={kind:"original",environmentId,proposalId:replacement.id,revision:replacement.revision,goalId:original.id,goalRevision:original.revision,choice};
        await p.request({...decide,goalId:"wrong"},409);
        await p.request({...decide,goalRevision:99},409);
        if(choice==="cancel"){
            // 写队列尚未提交取消时，HTTP 只能报告请求待结算。
            const hold=new DatabaseSync(join(p.home,"supervision","supervision.sqlite"));
            try{
                hold.exec("BEGIN IMMEDIATE");
                const pending=await p.request(decide,202);
                const old=pending.environments[0]!.desk.goals.find(x=>x.id===original.id)!;
                assert.notEqual(old.state,"cancelled");
                assert.match(old.reason,/Waiting for confirmation/);
                hold.exec("COMMIT");
            }finally{hold.close();}
            for(let i=0;i<120 && !(await proposals())[0]?.original?.choice;i++)await delay(50);
        }else await p.request(decide);
        const saved=(await proposals())[0]!;
        assert.equal(saved.original?.choice,choice);
        assert.equal(saved.state,"pending");
        assert.equal(saved.goalId,undefined);
        await p.request(decide);
        await p.request({...decide,choice:choice==="continue"?"cancel":"continue"},409);
        await p.request(confirm,409);
        const go={...confirm,revision:saved.revision};
        await Promise.all([p.request(go),p.request(go)]);
        const desk=await p.desk();
        const newId=(await proposals())[0]!.goalId;
        assert.ok(newId);assert.notEqual(newId,original.id);
        const originalAfter=desk.goals.find(g=>g.id===original.id)!;
        assert.deepEqual(originalAfter.brief,before);
        assert.equal(originalAfter.state,choice==="continue"?"running":"cancelled");
        const independent=desk.goals.find(g=>g.id===newId)!;
        assert.deepEqual(independent.brief,after);
        assert.equal(independent.candidate,"");assert.deepEqual(independent.evidence,[]);
        assert.deepEqual(independent.decisions,[]);
    }
    assert.equal(inputs.length,2);
    assert.ok(inputs.every(input=>!input.includes("old.md") && !input.includes("approvedFiles")));
});

test("unconfirmed replacement stays independent through clarification and approved exploration even when the model targets the only old goal",{timeout:90_000},async t=>{
    const before={objective:"Original report",files:["old.md"],maxTurns:6,
        checks:[{criterion:"Old report",executable:"/usr/bin/test",args:["-f","old.md"]}]};
    const after={objective:"Fresh report",files:["new.md"],maxTurns:4,
        checks:[{criterion:"New report",executable:"/usr/bin/test",args:["-f","new.md"]}]};
    const contexts:Record<string,unknown>[]=[];
    let originalId="";
    const p=await product(t,({tools,prompt,outputs})=>{
        if(!tools.includes("start_replacement"))return;
        const ctx=JSON.parse(prompt.split("Context: ").at(-1)!);
        if(!outputs.length)contexts.push(ctx);
        if(ctx.messages.at(-1)==="Prioritize the existing new report"){
            if(!outputs.length)return {name:"guide_goal",args:{goalId:ctx.goal.id}};
            return;
        }
        if(ctx.approvedFiles){
            if(!outputs.length)return {name:"guide_goal",args:{goalId:originalId}};
            if(outputs.length===1)return {name:"propose_goal",args:{brief:after}};
            return;
        }
        if(ctx.messages.at(-1)==="Use new.md for the new task"){
            if(!outputs.length)return {name:"guide_goal",args:{goalId:originalId}};
            if(outputs.length===1)return {name:"start_replacement",args:{goalId:originalId}};
            if(outputs.length===2)return {name:"request_exploration",args:{paths:["new.md"],reason:"Check the proposed independent file"}};
            return;
        }
        if(ctx.replacementFor){
            if(!outputs.length)return {name:"suggest_goal",args:{text:"Which file should the new task use?"}};
            return;
        }
        if(!outputs.length)return {name:"start_replacement",args:{goalId:originalId}};
    },async root=>{await writeFile(join(root,"new.md"),"fresh baseline");});
    await p.start(before);
    const original=await p.wait(g=>!!g && g.used===1);
    originalId=original.id;
    const environmentId=p.environmentId;
    const waitDesk=async(predicate:(d:Awaited<ReturnType<typeof p.desk>>)=>boolean)=>{
        for(let i=0;i<160;i++){
            const d=await p.desk();if(predicate(d))return d;await delay(50);
        }
        assert.fail("Missing conversation evidence");
    };
    await p.request({kind:"ask",environmentId,revision:0,goalId:originalId,messageId:"replace-source",message:"Change the goal to a fresh report"});
    const discussed=await waitDesk(d=>d.messages.some(m=>m.text==="Which file should the new task use?"));
    const topicId=discussed.messages.find(m=>m.text==="Which file should the new task use?")!.topicId!;
    await p.request({kind:"ask",environmentId,revision:0,topicId,messageId:"clarify-replacement",message:"Use new.md for the new task"});
    const requested=await waitDesk(d=>!!d.explorations?.some(g=>g.topicId===topicId));
    const grant=requested.explorations!.find(g=>g.topicId===topicId)!;
    await p.request({kind:"exploration",environmentId,revision:grant.revision,grantId:grant.id,approve:true});
    const proposed=await waitDesk(d=>!!d.proposals?.some(g=>g.topicId===topicId));
    const replacement=proposed.proposals!.find(g=>g.topicId===topicId)!;
    assert.deepEqual(replacement.brief,after);assert.equal(replacement.original?.goalId,originalId);
    for(const ctx of contexts.filter(c=>c.topicId===topicId)){
        assert.equal(ctx.replacementFor,originalId);
        assert.equal((ctx.goal??null),null);
    }
    assert.equal(contexts.filter(c=>c.topicId===topicId).length,3);
    const db=new DatabaseSync(join(p.home,"supervision","supervision.sqlite"),{readOnly:true});
    try{
        assert.equal(db.prepare("SELECT goal FROM assistant_topics WHERE env=? AND id=?").get(environmentId,topicId)?.goal,null);
        assert.equal(db.prepare("SELECT count(*) AS n FROM assistant_replacements").get()?.n,1);
        assert.equal(db.prepare("SELECT count(*) AS n FROM assistant_guidance").get()?.n,0);
        assert.equal((await p.goal()).used,1);
        await p.request({kind:"original",environmentId,revision:replacement.revision,proposalId:replacement.id,goalId:originalId,goalRevision:original.revision,choice:"continue"});
        const updated=(await p.desk()).proposals!.find(g=>g.id===replacement.id)!;
        await p.request({kind:"proposal",environmentId,revision:updated.revision,proposalId:updated.id,approve:true});
        const started=(await p.desk()).proposals!.find(g=>g.id===replacement.id)!;
        assert.ok(started.goalId);assert.notEqual(started.goalId,originalId);
        await p.request({kind:"ask",environmentId,revision:0,topicId,messageId:"guide-new",message:"Prioritize the existing new report"});
        await waitDesk(d=>d.messages.some(m=>m.goalId===started.goalId && m.text.includes("pending delivery")));
        assert.equal(db.prepare("SELECT goal FROM assistant_guidance WHERE message='guide-new'").get()?.goal,started.goalId);
        const active=contexts.find(c=>c.id==="guide-new");
        assert.ok(active);assert.equal(active.replacementFor,undefined);
        assert.deepEqual((await p.desk()).goals.find(g=>g.id===originalId)?.brief,before);
    }finally{db.close();}
});
