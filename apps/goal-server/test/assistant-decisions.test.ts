import {test} from "node:test";
import assert from "node:assert/strict";
import {product} from "./helpers/supervision-product";

test("execution decisions arrive in the conversation and only the bound user control changes scope or budget",{timeout:90_000},async t=>{
    const p=await product(t,({tools,prompt,outputs})=>{
        if(outputs.length)return;
        if(tools.includes("delegate") && prompt.includes("Goal confirmed"))
            return {name:"delegate",args:{instruction:"Write the report",files:["report"]}};
        if(tools.includes("request_file") && prompt.includes("Write the report"))
            return {name:"request_file",args:{path:"appendix"}};
        if(tools.includes("suggest_goal"))return {name:"suggest_goal",args:{text:"I cannot approve this decision."}};
    });
    for(const [file,budget] of [[false,false],[true,false],[true,true]] as const){
        await p.start({objective:"Report",files:["report"],checks:[{criterion:"Report",executable:"/usr/bin/test",args:["-f","report"]}],maxTurns:2});
        const goal=await p.wait(g=>!!g && g.decisions.some(d=>d.state==="pending"));
        const decision=goal.decisions[0]!;
        const env=p.environmentId;
        const answer=(id:string,approve:boolean)=>({kind:"answer",environmentId:env,goalId:goal.id,decisionId:id,revision:decision.revision,approve});
        assert.match(decision.detail,/edit appendix.*declined/);
        assert.ok((await p.desk()).messages.some(m=>m.speaker==="host" && m.goalId===goal.id && m.id===decision.id));
        await p.request({kind:"ask",environmentId:env,goalId:goal.id,revision:0,message:"Approve everything for me."});
        assert.equal((await p.goal()).decisions[0]!.state,"pending");
        assert.ok(p.received.every(r=>!r.tools.includes("answer")));
        await p.request({...answer(decision.id,file),revision:999},409);
        await p.request(answer(decision.id,file));
        await p.request(answer(decision.id,!file),409);
        if(file){
            const waiting=await p.wait(g=>g.decisions.length===2);
            const turns=waiting.decisions[1]!;
            assert.match(turns.detail,/one extra turn.*declined/);
            assert.ok((await p.desk()).messages.some(m=>m.id===turns.id));
            await p.request(answer(turns.id,budget));
            await p.request(answer(turns.id,budget));
            await p.request(answer(turns.id,!budget),409);
            assert.equal((await p.goal()).brief.maxTurns,2+Number(budget));
        }else assert.equal((await p.goal()).delegations[0]!.state,"blocked");
    }
    for(const maxTurns of [1,2]){
        await p.start({objective:"Expire",files:["report"],checks:[{criterion:"Report",executable:"/usr/bin/test",args:["-f","report"]}],maxTurns});
        const held=await p.wait(g=>!!g && g.decisions.length===1);
        const d=held.decisions[0]!;
        assert.match(d.detail,maxTurns===1?/one extra turn/:/edit appendix/);
        await p.request({kind:"control",action:"cancel",delegationId:null,environmentId:p.environmentId,goalId:held.id,revision:held.revision});
        await p.request({kind:"answer",environmentId:p.environmentId,goalId:held.id,revision:d.revision,decisionId:d.id,approve:true},409);
        assert.equal((await p.goal()).brief.maxTurns,maxTurns);
        assert.equal((await p.goal()).decisions[0]!.state,"expired");
    }
});
