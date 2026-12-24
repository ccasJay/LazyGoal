import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { browserAssistantSnapshotBinding } from "../../../packages/web-contracts/src/index";
import { isSeatbeltSupported } from "../../../packages/sandbox/src/index";
import type { Entry } from "../../../packages/agent-execution/src/index";
import { createDesktopHttpServer, type DesktopHttpServerOptions } from "../src/desktop-http";

import { AssistantChecks, validChecks } from "../src/assistant/checks";

const criterion="VERSION contains 2";
const check={criterion,executable:"/usr/bin/grep",args:["-qx","2","VERSION"]};

test("candidate grants are immutable per Goal and do not survive a change of criterion",()=>{
    const db=new DatabaseSync(":memory:");
    try {
        db.exec("CREATE TABLE assistant_mounts(goalId TEXT PRIMARY KEY) STRICT; INSERT INTO assistant_mounts VALUES('first'),('other')");
        const store=new AssistantChecks(db);
        assert.ok(validChecks([check],[criterion]));
        assert.equal(validChecks([check,check],[criterion,criterion]),false);
        assert.equal(validChecks([{...check,args:["\0"]}],[criterion]),false);
        store.bind("first",[check]);
        store.bind("first",[{...check,args:["another"]}]);
        assert.deepEqual(store.original("first"),[check]);
        assert.equal(store.grants("other","repo",[criterion]),undefined);
        assert.equal(store.grants("first","repo",["Different requirement"]),undefined);
        assert.deepEqual(store.grants("first","repo",[criterion]),[{...check,repoId:"repo",timeoutMs:60_000}]);
    } finally {db.close();}
});

function modelFixture() {
    let published=0,integrated=0,reviewed=0,decided=0;
    let reviewId="";
    const writers:string[]=[];
    const verifiers:string[]=[];
    let reworkEvidence=false;
    const violations:string[]=[];
    const trace:string[]=[];
    const tool=(name:string,args:object)=>[{type:"function_call",id:"fc_"+name,call_id:"call_"+name,
        name,arguments:JSON.stringify(args),status:"completed"}];
    const answer=(text:string)=>[{type:"message",id:"msg_answer",role:"assistant",status:"completed",
        content:[{type:"output_text",text}]}];
    const decide=(history:Entry[],names:string[])=>{
        const first=history.find(h=>h.kind==="input");
        assert.ok(first && first.kind==="input");
        const task=JSON.parse(first.text);
        const done=history.filter(h=>h.kind==="tool");
        const last=done.at(-1);
        const read=(name:string)=>done.find(h=>h.operation.name===name)?.output as any;
        if(names.includes("integrate_artifact")) {
            if(last?.operation.name==="integrate_artifact") {
                assert.equal((last.output as any).status,"integrated");
                integrated=(last.operation.input as any).version;
            }
            if(last?.operation.name==="begin_review") {
                reviewId=(last.output as any).reviewId;
                assert.ok(reviewId);
                return answer("Review delegated");
            }
            if(last?.operation.name==="decide_review") {
                decided=integrated;
                assert.equal((last.output as any).state,decided===1?"failed":"accepted");
                return answer(decided===1?"Returned failed candidate":"Accepted current candidate");
            }
            if(last?.operation.name==="read_review") {
                const evidence=(last.output as any).evidence;
                assert.equal(evidence?.[0]?.passed,integrated===2);
                return tool("decide_review",{reviewId,decision:evidence[0].passed?"accept":"return"});
            }
            if(published>integrated) return tool("integrate_artifact",{artifactId:"version",version:published});
            if(integrated>decided && !reviewId) return tool("begin_review",{required:[{artifactId:"version",version:integrated}]});
            if(reviewed>decided) return tool("read_review",{reviewId});
            return answer("Waiting for delivery");
        }
        if(task.event.kind==="delivery.review") {
            assert.ok(names.includes("verify_candidate"),"Authorized independent review needs verification");
            if(!last) {
                verifiers.push(task.event.subjectId);
                return tool("verify_candidate",{reviewId:task.event.subjectId});
            }
            assert.equal(read("verify_candidate").recorded,true);
            reviewed=integrated;
            return answer("Independent check recorded");
        }
        assert.ok(!names.includes("verify_candidate"),"Implementer must not have the verification tool");
        const rework=task.event.kind==="delivery.rework";
        if(rework) {
            reworkEvidence ||= JSON.parse(task.event.text).evidence[0].passed===false;
            if(!last) {
                writers.push(task.event.targetId);
                reviewId="";
            }
        } else if(!last) {
            writers.push(task.event.targetId);
            return tool("declare_artifact",{artifactId:"version",description:"Version file"});
        }
        if(!read("write_file")) return tool("write_file",{path:"VERSION",content:rework?"2\n":"1\n"});
        if(!read("publish_artifact")) return tool("publish_artifact",{artifactId:"version",paths:["VERSION"],dependsOn:[]});
        published=rework?2:1;
        return answer(rework?"Published repaired VERSION":"Published first VERSION");
    };
    const server=createServer(async(req,res)=>{
        if(req.method==="GET"){res.writeHead(200,{"Content-Type":"application/json"});res.end(JSON.stringify({data:[{id:"gpt-4o-mini"}]}));return;}
        try {
            let raw="";for await(const chunk of req) raw+=chunk;
            const request=JSON.parse(raw);
            const content=request.input.find((item:any)=>item.role==="user").content;
            const history=JSON.parse(content) as Entry[];
            const output=decide(history,request.tools.map((item:any)=>item.name));
            trace.push(JSON.stringify({first:history[0],last:history.at(-1),output}));
            res.writeHead(200,{"Content-Type":"text/event-stream"});
            res.end("data: "+JSON.stringify({type:"response.completed",response:{status:"completed",output}})+"\n\n");
        } catch(error) {
            violations.push(String(error));
            res.writeHead(400);res.end("scripted model assertion failed");
        }
    });
    return {server,violations,trace,writers,verifiers,receivedReworkEvidence:()=>reworkEvidence};
}

for(const native of [false,true]) {
    test(native?"Desktop entry executes user-granted native sandbox checks and reviews a repaired candidate":
        "Desktop entry binds approval to independent review, returns failed evidence, and accepts a repaired candidate",
    {timeout:60_000,skip:native&&!isSeatbeltSupported()},async t=>{
        const dir=await mkdtemp(join(tmpdir(),"lg-assistant-acceptance-")),home=join(dir,"home"),project=join(dir,"repo");
        await Promise.all([home,project].map(p=>mkdir(p)));
        const model=modelFixture();
        model.server.listen(0,"127.0.0.1");await once(model.server,"listening");
        const address=model.server.address();assert.ok(address&&typeof address!=="string");
        const token=randomUUID(),options:DesktopHttpServerOptions={token,env:{LAZYGOAL_HOME:home,LAZYGOAL_ALLOWED_ORIGINS:"tauri://localhost"},
            ...(native?{}:{candidateVerifierFactory:grants=>async(runId,dirs,criteria)=>{
                const rules=grants?.(runId);assert.equal(rules?.length,1);
                const rule=rules![0]!;
                assert.deepEqual({criterion:rule.criterion,executable:rule.executable,args:rule.args},check);
                assert.equal(rule.timeoutMs,60_000);
                assert.deepEqual(criteria,[criterion]);
                const candidate=dirs[rule.repoId]!;assert.ok(candidate);assert.notEqual(candidate,project);
                const version=await readFile(join(candidate,"VERSION"),"utf8");
                return [{criterion,passed:version==="2\n",evidence:"Fixture observed version "+version.trim()}];
            }})};
        let sidecar=createDesktopHttpServer(options);
        t.after(async()=>{try{await sidecar.close();}finally{try{await new Promise<void>(done=>model.server.close(()=>done()));}finally{await rm(dir,{recursive:true,force:true});}}});
        await writeFile(join(home,"settings.json"),JSON.stringify({providers:{openai:{loopback:{protocol:"responses",apiKey:"synthetic",
            baseUrl:"http://127.0.0.1:"+address.port+"/v1",models:[{id:"gpt-4o-mini",contextWindow:128_000,maxOutputTokens:4096}]}}}}),{mode:0o600});
        await writeFile(join(project,"README"),"Initial\n");
        const git=(...args:string[])=>execFileSync("git",["-C",project,...args],{encoding:"utf8"}).trim();
        git("init","-q","-b","main");git("add","README");
        git("-c","core.hooksPath=/dev/null","-c","user.name=Test","-c","user.email=test@example.invalid","commit","-qm","base");
        const original=git("rev-parse","HEAD");
        let origin=(await sidecar.start()).origin;
        async function http(path:string,body?:unknown) {
            const res=await fetch(origin+path,{method:body===undefined?"GET":"POST",headers:{Authorization:"Bearer "+token,Origin:"tauri://localhost","Content-Type":"application/json"},
                ...(body===undefined?{}:{body:JSON.stringify(body)})});
            return {status:res.status,data:await res.json()};
        }
        const registration=await http("/api/project-registry",{name:"Candidate",directory:project});
        assert.equal(registration.status,200);
        const path="/api/projects/"+(registration.data as {project:{projectId:string}}).project.projectId+"/assistant";
        const goalId=randomUUID(),command={kind:"delegate",requestId:goalId,objective:"Deliver VERSION",acceptanceCriteria:[criterion],
            maxRequests:80,model:{name:"loopback",modelId:"gpt-4o-mini"},checks:[check]};
        async function snapshot(body?:unknown) {
            const r=await http(path,body);assert.equal(r.status,200,JSON.stringify(r.data));
            const parsed=browserAssistantSnapshotBinding.read(r.data,"reject");assert.ok(parsed.ok);
            return parsed.data;
        }
        assert.equal((await snapshot()).checksAvailable,true);
        assert.equal((await http(path,{...command,checks:[{...check,executable:"grep"}]})).status,400);
        assert.equal((await http(path,{...command,checks:[{...check,criterion:"other"}]})).status,400);
        assert.equal((await http(path,{...command,checks:[{...check,repoId:"another"}]})).status,400);
        const first=(await snapshot(command)).goals[0]!;
        assert.deepEqual(first.checks,[check]);
        assert.deepEqual(first.evidence,[]);
        assert.equal((await http(path,{...command,checks:[{...check,args:["different"]}]})).status,409);
        let failedCommit:string|undefined, accepted, latest;
        for(let i=0;i<450;i++) {
            const [sample] = await Promise.all([snapshot(),snapshot(),snapshot()]);
            const goal=latest=sample.goals[0]!;
            assert.deepEqual(model.violations,[]);
            if(goal.verdict==="failed") {
                assert.equal(goal.evidence[0]?.passed,false);
                failedCommit=goal.candidates[0]?.commit;
            }
            if(goal.verdict==="accepted" && goal.workers.some(w=>w.report?.summary==="Independent check recorded")) {
                accepted=goal;break;
            }
            await wait(100);
        }
        assert.ok(accepted,"Desktop Goal did not reach accepted: "+JSON.stringify({latest,trace:model.trace.slice(-12)}));
        assert.ok(failedCommit,"First candidate failure was not observable");
        assert.notEqual(accepted.candidates[0]?.commit,failedCommit);
        assert.equal(accepted.evidence[0]?.passed,true);
        assert.ok(model.receivedReworkEvidence());
        assert.equal(model.writers.length,2);
        assert.equal(model.writers[0],model.writers[1]);
        assert.equal(new Set(model.verifiers).size,2);
        assert.ok(accepted.workers.some(w=>w.report?.summary==="Published repaired VERSION"));
        assert.equal(git("show",accepted.candidates[0]!.commit+":VERSION"),"2");
        assert.equal(git("rev-parse","HEAD"),original);assert.equal(git("status","--porcelain"),"");
        await sidecar.close();sidecar=createDesktopHttpServer(options);origin=(await sidecar.start()).origin;
        const restored=(await snapshot()).goals[0]!;
        assert.deepEqual(restored.checks,[check]);assert.deepEqual(restored.evidence,accepted.evidence);
        assert.equal(restored.verdict,"accepted");
        await sidecar.close();
        sidecar=createDesktopHttpServer({...options,candidateVerifierFactory:()=>undefined});
        origin=(await sidecar.start()).origin;
        assert.equal((await snapshot()).checksAvailable,false);
        assert.equal((await http(path,{...command,requestId:randomUUID()})).status,409);
        assert.equal((await snapshot()).goals.length,1);
    });
}
