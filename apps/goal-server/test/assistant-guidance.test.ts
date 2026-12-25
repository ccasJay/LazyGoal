import assert from "node:assert/strict";
import {test} from "node:test";
import {setTimeout as delay} from "node:timers/promises";
import {product} from "./helpers/supervision-product";

test("guidance waits for the next supervisor, is received once, or remains unused after cancellation",{timeout:70_000},async t=>{
    const release=Promise.withResolvers<void>();
    const entered=Promise.withResolvers<void>();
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
    }finally{release.resolve();rejected.resolve();}
});
