import assert from "node:assert/strict";
import {test} from "node:test";
import {writeFile,symlink} from "node:fs/promises";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {product} from "./helpers/supervision-product";
import {readBaseline,readablePaths} from "../src/supervision/exploration";

async function until<T>(get:()=>Promise<T|undefined>){
    for(let i=0;i<200;i++){const value=await get();if(value!==undefined)return value;await delay(50);}
    throw Error("Expected conversation state was not observed");
}
test("a conventional final reply is persisted exactly once alongside the bound Assistant Turn",{timeout:60_000},async t=>{
    const p=await product(t,({prompt,outputs})=>{
        if(prompt.includes("tool reply") && outputs.length<2)
            return {name:"suggest_goal",args:{text:"A tool reply"}};
    });
    const ask=(message:string,id:string)=>p.request({kind:"ask",environmentId:p.environmentId,revision:0,message,messageId:id});
    await ask("Say ready.","ordinary");
    const ready=await until(async()=>(await p.desk()).messages.find(m=>m.speaker==="assistant" && m.text==="ready"));
    assert.equal(ready.topicId,(await p.desk()).messages.find(m=>m.id==="ordinary")!.topicId);
    await ask("Say ready.","ordinary");
    await ask("Use a tool reply.","tool");
    const tool=await until(async()=>(await p.desk()).messages.find(m=>m.speaker==="assistant" && m.text==="A tool reply"));
    assert.equal(tool.topicId,(await p.desk()).messages.find(m=>m.id==="tool")!.topicId);
    await until(async()=>p.received.length>=4?true:undefined);
    // Read the actual durable receipt, rather than relying on the provider
    // completion timestamp or a sleep.
    const {DatabaseSync}=await import("node:sqlite");
    const db=new DatabaseSync(join(p.home,"supervision","supervision.sqlite"),{readOnly:true});
    try{await until(async()=>db.prepare("SELECT phase FROM codex_runs WHERE env=? AND attempt='tool'").get(p.environmentId)?.phase==="completed"?true:undefined);}
    finally{db.close();}
    await p.reopen();
    const desk=await p.desk();
    assert.deepEqual(desk.messages.filter(m=>m.speaker==="assistant").map(m=>m.text),["ready","A tool reply"]);
    assert.equal(desk.goals.length,0);
    assert.equal(desk.explorations?.length,0);
});
test("the Desktop conversation only shares approved committed text for the selected delegation", {timeout:60_000},async t=>{
    const sent:string[]=[];
    const p=await product(t,({tools,prompt,outputs})=>{
        if(!tools.includes("request_exploration"))return;
        sent.push(JSON.stringify([prompt,outputs]));
        const context=JSON.parse(prompt.split("Context: ").at(-1)!);
        const current=JSON.stringify({...context,discussion:undefined});
        if(outputs.length)return;
        if(current.includes('"explorationState":"declined"'))return {name:"suggest_goal",args:{text:"We can continue without the repository."}};
        if(current.includes('"approvedFiles"'))return {name:"read_baseline",args:{path:"note.txt"}};
        if(current.includes("Investigate the note"))return {name:"request_exploration",args:{paths:["note.txt"],reason:"Read the note to plan a change."}};
        return {name:"suggest_goal",args:{text:"What result would you like?"}};
    }, async root=>{
        await writeFile(join(root,"note.txt"),"COMMITTED_SAMPLE");
        await writeFile(join(root,"secrets.txt"),"PRIVATE_SAMPLE");
        await symlink("note.txt",join(root,"alias.txt"));
    });
    await writeFile(join(p.root,"note.txt"),"UNCOMMITTED_SAMPLE");
    const env=p.environmentId;
    const ask=(message:string,id:string)=>p.request({kind:"ask",environmentId:env,revision:0,messageId:id,message});
    await ask("What does an assistant do?","discussion");
    await until(async()=>(await p.desk()).messages.find(m=>m.speaker==="assistant"));
    assert.deepEqual((await p.desk()).goals,[]);
    assert.deepEqual((await p.desk()).explorations,[]);
    await ask("Investigate the note","first");
    const g=await until(async()=>(await p.desk()).explorations?.[0]);
    assert.ok(!sent.join("").includes("COMMITTED_SAMPLE"));
    await p.request({kind:"exploration",environmentId:env,grantId:g.id,revision:g.revision,approve:true});
    await until(async()=>sent.some(x=>x.includes("COMMITTED_SAMPLE"))?true:undefined);
    assert.ok(!sent.join("").includes("UNCOMMITTED_SAMPLE"));
    assert.equal(readablePaths(["secrets.txt"]),false);
    await assert.rejects(readBaseline(g.repository,"alias.txt"));
    await ask("Investigate the note again","second");
    const other=await until(async()=>(await p.desk()).explorations?.[1]);
    await p.request({kind:"exploration",environmentId:env,grantId:other.id,revision:1,approve:false});
    const before=sent.length;
    await p.request({kind:"ask",environmentId:env,revision:0,messageId:"third",topicId:other.topicId,message:"Can we just discuss options?"});
    await until(async()=>sent.length>before?true:undefined);
    assert.ok(!sent.slice(before).join("").includes("COMMITTED_SAMPLE"));
    p.git("-c","user.name=Test","-c","user.email=test@example.invalid","commit","--allow-empty","-qm","new baseline");
    const afterCommit=sent.length;
    await p.request({kind:"ask",environmentId:env,revision:0,messageId:"after-commit",topicId:g.topicId,message:"Read the approved note"});
    await until(async()=>(await p.desk()).explorations?.find(x=>x.id===g.id && x.state==="expired"));
    assert.ok(!sent.slice(afterCommit).join("").includes("COMMITTED_SAMPLE"));
    assert.deepEqual((await p.desk()).goals,[]);
});

test("an idle environment switches models in place and expires the old proposal and access request",{timeout:60_000},async t=>{
    const brief={objective:"Write a report",files:["report.md"],maxTurns:8,
        checks:[{criterion:"Contains a title",executable:"grep",args:["-Fq","#","report.md"]}]};
    const p=await product(t,({prompt,outputs})=>{
        if(outputs.length)return;
        const message=JSON.parse(prompt.split("Context: ").at(-1)!).messages.at(-1);
        if(message==="Draft")return {name:"propose_goal",args:{brief}};
        if(message==="Explore")return {name:"request_exploration",args:{paths:["note.txt"],reason:"Inspect note"}};
    });
    const first=(await p.request()).environments[0]!;
    const bindings={...first.bindings,assistant:{...first.bindings.assistant,modelId:"switched-model"}};
    const change={kind:"models",id:first.id,previous:first.bindings,bindings};
    const ask=(message:string)=>p.request({kind:"ask",message,messageId:message,environmentId:first.id,revision:0});
    const settled=()=>until(async()=>{
        const desk=await p.desk();
        return desk.messages.some(m=>m.replyState==="pending")?undefined:desk;
    });
    await ask("Draft");
    await p.request(change,409);
    await settled();
    await ask("Explore");
    const before=await settled();
    assert.equal(before.proposals?.[0]?.state,"pending");
    assert.equal(before.explorations?.[0]?.state,"pending");
    const updated=(await p.request(change)).environments[0]!;
    assert.equal(updated.id,first.id);
    assert.deepEqual(updated.desk.messages,before.messages);
    assert.equal(updated.desk.proposals?.[0]?.state,"expired");
    assert.equal(updated.desk.explorations?.[0]?.state,"expired");
    await p.request(change,409);
    await ask("Hello");
    await settled();
    assert.equal(p.received.at(-1)?.model,"switched-model");
    await p.reopen();
    assert.deepEqual((await p.request()).environments[0]?.bindings,bindings);
});
