import assert from "node:assert/strict";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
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
