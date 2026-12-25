import assert from "node:assert/strict";
import {test} from "node:test";
import {setTimeout as delay} from "node:timers/promises";
import {product} from "./helpers/supervision-product";

test("conversation proposals bind editable criteria and duplicate user confirmation to one actual dispatch",{timeout:60_000},async t=>{
    const brief={objective:"Write a summary",files:["summary.md"],maxTurns:8,
        checks:[{criterion:"Mentions the project",executable:"/usr/bin/grep",args:["-Fq","project","summary.md"]}]};
    const p=await product(t,({tools,prompt,outputs})=>{
        if(outputs.length)return;
        if(tools.includes("propose_goal")){
            if(prompt.includes("unsupported"))return {name:"propose_goal",args:{brief:{...brief,checks:[{criterion:"External",executable:"/bin/sh",args:["summary.md"]}]}}};
            if(prompt.includes("Discuss the weather"))return {name:"suggest_goal",args:{text:"What location?"}};
            const next=prompt.includes("Change the topic")?{...brief,checks:[{...brief.checks[0]!,criterion:"Mentions the host",args:["-Fq","host","summary.md"]}]}:brief;
            return {name:"propose_goal",args:{brief:next}};
        }
        if(tools.includes("delegate") && prompt.includes("Goal confirmed"))return {name:"delegate",args:{instruction:"Write the report",files:["summary.md"]}};
        return;
    });
    const env=p.environmentId;
    async function waitFor<T>(read:()=>Promise<T|undefined>){
        for(let i=0;i<280;i++){const value=await read();if(value!==undefined)return value;await delay(50);}
        throw Error("Missing proposal state");
    }
    await p.request({kind:"ask",environmentId:env,revision:0,message:"unsupported check",messageId:"bad"});
    await waitFor(async()=>(await p.desk()).messages.find(m=>m.text.startsWith("No executable proposal")));
    assert.equal((await p.desk()).proposals?.length,0);
    await p.request({kind:"ask",environmentId:env,revision:0,message:"Write a summary",messageId:"submit"});
    const original=await waitFor(async()=>(await p.desk()).proposals?.[0]);
    const decision={kind:"proposal",environmentId:env,proposalId:original.id,revision:original.revision,approve:true};
    assert.deepEqual(original.brief,brief);
    await p.request({kind:"ask",environmentId:env,revision:0,message:"Discuss the weather",messageId:"separate"});
    assert.equal((await p.desk()).proposals?.[0]?.state,"pending");
    await p.request({kind:"ask",environmentId:env,revision:0,message:"Change the topic to host",messageId:"revise",topicId:original.topicId,revise:{id:original.id,revision:original.revision}});
    await p.request(decision,409);
    const next=await waitFor(async()=>(await p.desk()).proposals?.find(row=>row.revision>original.revision));
    assert.equal(next.brief.checks[0]?.criterion,"Mentions the host");
    assert.equal((await p.desk()).goals.length,0);
    const confirmed={...decision,revision:next.revision};
    await Promise.all([p.request(confirmed),p.request(confirmed)]);
    await p.request(confirmed);
    const g=await p.wait(goal=>!!goal && goal.delegations.length===1);
    assert.equal((await p.desk()).goals.length,1);
    assert.equal((await p.desk()).proposals?.[0]?.goalId,g.id);
    assert.equal(g.delegations[0]?.instruction,"Write the report");
});
