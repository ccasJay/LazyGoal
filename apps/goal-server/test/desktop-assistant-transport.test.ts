import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { browserAssistantSnapshotBinding } from "../../../packages/web-contracts/src/index";
import { createDesktopHttpServer } from "../src/desktop-http";

test("Desktop Assistant dispatches through the configured model transport, accounts by Goal and returns the tool result after a budget decision",{timeout:30_000},async t=>{
    const base=await mkdtemp(join(tmpdir(),"lg-assistant-transport-")),home=join(base,"home"),project=join(base,"project");
    await Promise.all([home,project].map(p=>mkdir(p)));
    const witness=randomUUID(),modelId="gpt-4o-mini",requests:string[]=[];
    const firstResponse = Promise.withResolvers<void>();
    const model=createServer(async(req,res)=>{
        if(req.method==="GET"){res.writeHead(200,{"Content-Type":"application/json"});res.end(JSON.stringify({data:[{id:modelId}]}));return;}
        let raw="";for await(const chunk of req)raw+=chunk;
        const {input,tools}=JSON.parse(raw) as {input:unknown;tools:{name?:string}[]};
        const history=JSON.stringify(input),isWorker=tools.some(t=>t.name==="read_file");
        requests.push(isWorker ? (history.includes(witness)?"worker read witness":"worker without witness"):"supervisor");
        if (requests.length === 1) await firstResponse.promise;
        const output=isWorker&&!history.includes(witness)
            ? [{type:"function_call",id:"fc_read",call_id:"call_read",name:"read_file",arguments:JSON.stringify({path:"witness.txt"}),status:"completed"}]
            : [{type:"message",id:"msg_answer",role:"assistant",status:"completed",content:[{type:"output_text",text:isWorker?"Observed "+witness:"Report received."}]}];
        res.writeHead(200,{"Content-Type":"text/event-stream"});
        res.end("data: "+JSON.stringify({type:"response.completed",response:{status:"completed",output}})+"\n\n");
    });
    const token=randomUUID();const sidecar=createDesktopHttpServer({token,env:{LAZYGOAL_HOME:home,LAZYGOAL_ALLOWED_ORIGINS:"tauri://localhost"}});
    t.after(async()=>{firstResponse.resolve();try{await sidecar.close();}finally{try{await new Promise<void>(done=>model.close(()=>done()));}finally{await rm(base,{recursive:true,force:true});}}});
    model.listen(0,"127.0.0.1");await once(model,"listening");
    const address=model.address();assert.ok(address&&typeof address!=="string");
    const config={providers:{openai:{loopback:{protocol:"responses",apiKey:"synthetic",baseUrl:"http://127.0.0.1:"+address.port+"/v1",
        models:[{id:modelId,contextWindow:128_000,maxOutputTokens:4096}]}}}};
    await writeFile(join(home,"settings.json"),JSON.stringify(config),{mode:0o600});
    await writeFile(join(project,"witness.txt"),witness);
    const git=(...args:string[])=>execFileSync("git",["-C",project,...args],{stdio:"pipe"});
    git("init","-q","-b","main");git("add","witness.txt");
    git("-c","core.hooksPath=/dev/null","-c","user.name=Test","-c","user.email=test@example.invalid","commit","-qm","base");
    const {origin}=await sidecar.start();
    const http=async(path:string,body?:unknown)=>{
        const res=await fetch(origin+path,{method:body===undefined?"GET":"POST",headers:{Authorization:"Bearer "+token,Origin:"tauri://localhost","Content-Type":"application/json"},
            ...(body===undefined?{}:{body:JSON.stringify(body)})});
        assert.equal(res.status,200);return res.json();
    };
    const registered=await http("/api/project-registry",{name:"Alpha",directory:project}) as {project:{projectId:string}};
    const path="/api/projects/"+registered.project.projectId+"/assistant",goalId=randomUUID();
    const snapshot=async(body?:unknown)=>{const r=browserAssistantSnapshotBinding.read(await http(path,body),"reject");assert.ok(r.ok);return r.data.goals[0]!;};
    const first=await snapshot({kind:"delegate",requestId:goalId,model:{name:"loopback",modelId},objective:"Inspect witness.txt",acceptanceCriteria:["Reports file contents"],maxRequests:1});
    const until=async(done:(g:typeof first)=>boolean)=>{
        let latest=first;
        for(let i=0;i<120;i++){latest=await snapshot();if(done(latest))return latest;await wait(75);}
        assert.fail("Timed out: "+JSON.stringify({latest,requests}));
    };
    await until(() => requests.length === 1);
    // 一次真实巡检跨过在途请求，不得提前冻结已扣费的工具操作。
    await wait(3200);
    assert.equal((await snapshot()).blocked,false);
    firstResponse.resolve();
    const paused=await until(g=>g.decisions.some(d=>d.state==="pending"));
    assert.equal(paused.usedRequests,1);assert.equal(paused.blocked,true);assert.deepEqual(requests,["worker without witness"]);
    const decision=paused.decisions.find(d=>d.state==="pending")!;assert.equal(decision.proposal.kind,"budget");
    await snapshot({kind:"answer",goalId,decisionId:decision.decisionId,approved:true});
    const reported=await until(g=>g.workers.some(w=>w.state==="idle") && requests.includes("worker read witness"));
    assert.equal(reported.maxRequests,2);assert.equal(reported.usedRequests,2);assert.equal(reported.verdict,"unreviewed");
    assert.deepEqual(requests,["worker without witness","worker read witness"]);
    assert.equal(git("status","--porcelain").toString(),"");
});
