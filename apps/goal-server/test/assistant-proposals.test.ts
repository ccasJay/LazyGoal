import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {test} from "node:test";
import {setTimeout as delay} from "node:timers/promises";
import {fileExistsCheck} from "./helpers/supervision-responses";
import {product} from "./helpers/supervision-product";

test("new delegations bind the current baseline without rewriting earlier Goals or approvals",{timeout:60_000},async t=>{
    const brief={objective:"Write a summary",files:["summary.md"],maxTurns:6,checks:[{criterion:"Mentions host",executable:"/usr/bin/grep",args:["-Fq","host","summary.md"]}]};
    const explored:string[]=[];
    const p=await product(t,({tools,prompt,outputs})=>{
        if(tools.includes("propose_goal")){
            const current=JSON.parse(prompt.split("Context: ").at(-1)!);
            if(current.approvedFiles && !outputs.length)return {name:"read_baseline",args:{path:"note.txt"}};
            if(current.approvedFiles && outputs.length===1){explored.push(outputs[0]!);return {name:"propose_goal",args:{brief}};}
            if(current.messages.at(-1)?.includes("Explore") && !outputs.length)
                return {name:"request_exploration",args:{paths:["note.txt"],reason:"Read the current note."}};
            if(!outputs.length)return {name:"propose_goal",args:{brief}};
        }
        if(tools.includes("delegate") && prompt.includes("Goal confirmed") && !outputs.length)
            return {name:"delegate",args:{instruction:"Write the report",files:["summary.md"]}};
    },root=>writeFile(join(root,"note.txt"),"OLD_BASELINE_MARKER"));
    const env=p.environmentId;
    async function until<T>(read:()=>Promise<T|undefined>){
        for(let i=0;i<240;i++){const value=await read();if(value!==undefined)return value;await delay(50);}
        throw Error("Expected baseline state missing");
    }
    const ask=(message:string,id:string)=>p.request({kind:"ask",environmentId:env,revision:0,message,messageId:id});
    const proposal=async(id:string)=>until(async()=>{
        const d=await p.desk();const topic=d.messages.find(m=>m.id===id)?.topicId;
        return d.proposals?.find(p=>p.topicId===topic);
    });
    const grant=async(id:string)=>until(async()=>{
        const d=await p.desk();const topic=d.messages.find(m=>m.id===id)?.topicId;
        return d.explorations?.find(g=>g.topicId===topic);
    });
    const confirm=(p0:Awaited<ReturnType<typeof proposal>>)=>p.request({kind:"proposal",environmentId:env,proposalId:p0.id,revision:p0.revision,approve:true});
    const allow=(g:Awaited<ReturnType<typeof grant>>)=>p.request({kind:"exploration",environmentId:env,grantId:g.id,revision:g.revision,approve:true});
    await ask("Write first summary","first");const first=await proposal("first");assert.equal(first.repository.baseline,p.base);
    await confirm(first);const original=await p.wait(g=>!!g && g.delegations.length===1);
    await ask("Write stale summary","stale");const stale=await proposal("stale");
    await ask("Explore stale note","old-grant");const old=await grant("old-grant");
    assert.equal(stale.repository.baseline,p.base);assert.equal(old.repository.baseline,p.base);
    await writeFile(join(p.root,"note.txt"),"NEW_BASELINE_MARKER");
    p.git("add","note.txt");p.git("-c","user.name=Test","-c","user.email=test@example.invalid","commit","-qm","next baseline");
    const current=p.git("rev-parse","HEAD");
    await confirm(stale);await allow(old);
    assert.equal((await proposal("stale")).state,"expired");
    assert.equal((await grant("old-grant")).state,"expired");
    assert.equal((await p.desk()).goals.length,1);
    await ask("Explore new note","fresh");const fresh=await grant("fresh");
    assert.equal(fresh.repository.baseline,current);
    await allow(fresh);
    const next=await proposal("fresh");
    assert.equal(next.repository.baseline,current);
    assert.ok(explored.some(x=>x.includes("NEW_BASELINE_MARKER")));
    assert.ok(explored.every(x=>!x.includes("OLD_BASELINE_MARKER")));
    await confirm(next);const latest=await p.wait(g=>!!g && g.id!==original.id && g.delegations.length===1);
    const db=new DatabaseSync(join(p.home,"supervision","supervision.sqlite"),{readOnly:true});
    try {
        for(const [id,expected] of ([[original.id,p.base],[latest.id,current]] as const)){
            const body=JSON.parse(String(db.prepare("SELECT body FROM goals WHERE id=?").get(id)!.body));
            assert.equal(body.repository.baseline,expected);
            assert.equal(body.delegations[0].base,expected);
        }
    }finally{db.close();}
    assert.equal(p.git("rev-parse","HEAD"),current);
});
test("conversation proposals bind editable criteria and duplicate user confirmation to one actual dispatch",{timeout:60_000},async t=>{
    const brief={objective:"Write a summary",files:["summary.md"],maxTurns:8,
        checks:[{criterion:"Mentions the project",executable:"/usr/bin/grep",args:["-Fq","project","summary.md"]}]};
    const statusReceipts:string[]=[];
    const rejections:string[]=[];
    const p=await product(t,({tools,prompt,outputs})=>{
        if(tools.includes("propose_goal")){
            const context=JSON.parse(prompt.split("Context: ").at(-1)!);
            prompt=JSON.stringify({...context,discussion:undefined});
        }
        if(tools.includes("goal_status") && prompt.includes("status inquiry")){
            if(!outputs.length)return {name:"goal_status",args:{}};
            if(outputs.length===1){statusReceipts.push(outputs[0]!);return {name:"suggest_goal",args:{text:"Status received."}};}
            return;
        }
        if(tools.includes("propose_goal") && prompt.includes("unsupported")){
            if(!outputs.length)return {name:"propose_goal",args:{brief:{...brief,checks:[{criterion:"External",executable:"/bin/sh",args:["summary.md"]}]}}};
            if(outputs.length===1){
                rejections.push(outputs[0]!);
                return {name:"suggest_goal",args:{text:"I couldn't prepare a safe check."}};
            }
        }
        if(outputs.length)return;
        if(tools.includes("propose_goal")){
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
    await waitFor(async()=>(await p.desk()).messages.find(m=>m.speaker==="assistant"));
    assert.match(rejections[0]!,/executable/);
    assert.deepEqual((await p.desk()).messages.filter(m=>m.speaker==="assistant").map(m=>m.text),["I couldn't prepare a safe check."]);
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
    await p.start({...brief,objective:"Second task",maxTurns:1});
    await p.request({kind:"ask",environmentId:env,revision:0,message:"status inquiry",messageId:"which"});
    await waitFor(async()=>statusReceipts.length===1?true:undefined);
    assert.match(statusReceipts[0]!,/clarify/);
    await p.request({kind:"ask",environmentId:env,revision:0,message:"status inquiry",goalId:g.id,messageId:"selected"});
    await waitFor(async()=>statusReceipts.length===2?true:undefined);
    assert.ok(statusReceipts[1]!.includes(g.id));
    assert.ok(statusReceipts[1]!.includes(g.delegations[0]!.id));
});

test("the Assistant can correct a rejected check and propose two reports without asking for program paths",{timeout:60_000},async t=>{
    const files=["session-open.md","active-stream-reconnect.md"];
    const checks=files.flatMap(file=>[
        {criterion:"Report is nonempty",executable:"test",args:["-s",file]},
        {criterion:"Cites a source path",executable:"grep",args:["-Fq","benchmarks/",file]}
    ]);
    const brief={objective:"Analyze both benchmarks without running them",files,maxTurns:12,checks};
    const errors:string[]=[];
    const p=await product(t,({tools,outputs})=>{
        if(!tools.includes("propose_goal"))return;
        if(!outputs.length)return {name:"propose_goal",args:{brief:{...brief,checks:[
            {criterion:"Report exists",executable:"/tmp/test",args:["-f",files[0]]}
        ]}}};
        if(outputs.length===1)return {name:"propose_goal",args:{brief:{...brief,checks:[
            {criterion:"Report exists",executable:"test",args:["-f","unrelated.md"]}
        ]}}};
        if(outputs.length===2){
            errors.push(...outputs);
            return {name:"propose_goal",args:{brief}};
        }
    });
    const environmentId=p.environmentId;
    await p.request({kind:"ask",environmentId,revision:0,message:brief.objective,messageId:"reports"});
    let desk=await p.desk();
    for(let i=0;i<280 && desk.messages[0]?.replyState==="pending";i++){
        await delay(50);
        desk=await p.desk();
    }
    assert.match(errors[0]!,/executable/);
    assert.match(errors[1]!,/files/);
    assert.deepEqual(desk.messages.map(m=>m.text),[brief.objective,"ready"]);
    assert.equal(desk.goals.length,0);
    assert.equal(desk.proposals?.length,1);
    const proposal=desk.proposals![0]!;
    assert.equal(proposal.state,"pending");
    assert.equal(proposal.revision,1);
    const expectedChecks=files.flatMap(file=>[
        {...fileExistsCheck("Report is nonempty",file),args:["-s",file]},
        {criterion:"Cites a source path",executable:"/usr/bin/grep",args:["-Fq","benchmarks/",file]}
    ]);
    assert.deepEqual(proposal.brief,{...brief,checks:expectedChecks});
});
