import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createDesktopHttpServer } from "../src/desktop-http";
import { EnvironmentRoles } from "../src/coordination/roles";
import { DelegationWorkers } from "../src/runtime";
import type { SessionPorts } from "../../../packages/agent-execution/src/index";
import { AssistantInbox } from "../src/assistant/inbox";
import { browserAssistantSnapshotBinding } from "../../../packages/web-contracts/src/index";

test("desktop Assistant isolates three goals, enforces human decisions and reconnects to the same delegations", async t=>{
    const dir=await mkdtemp(join(tmpdir(),"lazygoal-assistant-"));

    const home=join(dir,"home"),a=join(dir,"alpha"),b=join(dir,"beta");
    await Promise.all([home,a,b].map(d=>mkdir(d)));
    const token=randomUUID(),env={LAZYGOAL_HOME:home,LAZYGOAL_ALLOWED_ORIGINS:"tauri://localhost"};
    let server=createDesktopHttpServer({token,env});
    let connection:DatabaseSync|undefined;
    t.after(async()=>{try {await server.close();} finally {try {connection?.close();} finally {await rm(dir,{recursive:true,force:true});}}});
    let origin=(await server.start()).origin;
    async function http(path:string,body?:unknown,bearer:string=token) {
        const res=await fetch(origin+path,{method:body===undefined?"GET":"POST",
            headers:{Authorization:"Bearer "+bearer,Origin:"tauri://localhost","Content-Type":"application/json"},
            ...(body===undefined?{}:{body:JSON.stringify(body)})});
        return {status:res.status,body:await res.json()};
    }
    async function snapshot(id:string,body?:unknown) {
        const r=await http("/api/projects/"+id+"/assistant",body);
        assert.equal(r.status,200,JSON.stringify(r.body));
        const parsed=browserAssistantSnapshotBinding.read(r.body,"reject");
        assert.ok(parsed.ok,JSON.stringify(r.body));
        assert.equal(parsed.data.environmentId,id); return parsed.data;
    }
    async function register(name:string,directory:string) {
        const {status,body}=await http("/api/project-registry",{name,directory});
        assert.equal(status,200);
        assert.ok(body && typeof body==="object" && "project" in body && body.project && typeof body.project==="object"
            && "projectId" in body.project && typeof body.project.projectId==="string");
        return body.project.projectId;
    }
    const alpha=await register("Alpha",a),beta=await register("Beta",b);
    const path="/api/projects/"+alpha+"/assistant";
    assert.equal((await http(path,undefined,"invalid")).status,401);
    assert.equal((await http("/api/projects/missing/assistant")).status,404);
    const objective={kind:"delegate",objective:"Summarize changes",acceptanceCriteria:["Includes an example"],maxRequests:2} as const;
    const first={...objective,requestId:randomUUID(),model:{name:"unconfigured-test",modelId:"offline"}},second={...objective,requestId:randomUUID()},third={...objective,requestId:randomUUID()};
    assert.equal((await http(path,{...first,role:"supervisor"})).status,400);
    assert.equal((await http(path,{...first,repositoryId:"other-folder"})).status,400);
    const result=await snapshot(alpha,first); assert.equal(result.goals.length,1); assert.equal(result.goals[0]?.verdict,"unreviewed");
    assert.equal((await snapshot(alpha,first)).goals.length,1);
    assert.equal((await http(path,{...first,maxRequests:3})).status,409);
    assert.equal((await http(path,{...first,model:{...first.model,name:"other"}})).status,409);
    assert.equal((await http(path,{kind:"retry",goalId:first.requestId,model:{name:"other",modelId:"offline"}})).status,409);
    await snapshot(alpha,second); await snapshot(beta,third);
    assert.deepEqual((await snapshot(alpha)).goals.map(g=>g.goalId),[first.requestId,second.requestId]);
    assert.deepEqual((await snapshot(beta)).goals.map(g=>g.goalId),[third.requestId]);
    const db=connection=new DatabaseSync(join(home,"coordination.sqlite"));
    const roles=new EnvironmentRoles(db), inbox=new AssistantInbox(db,roles);
    assert.notEqual(roles.ensureEnvironment(alpha).supervisorId,roles.ensureEnvironment(beta).supervisorId);
    const delegation=roles.listDelegations(alpha,first.requestId)[0]!;
    const supervisor=roles.beginRun({environmentId:alpha,goalId:first.requestId,role:"supervisor"});
    const proposal={decisionId:randomUUID(),delegationId:delegation.delegationId,impact:"Continue this delegation",proposal:{kind:"budget",additionalRequests:3}} as const;
    const other=roles.beginRun({environmentId:beta,goalId:third.requestId,role:"supervisor"});
    assert.throws(()=>inbox.request(other.runId,proposal));
    inbox.request(supervisor.runId,proposal); inbox.request(supervisor.runId,proposal);
    assert.equal((await snapshot(alpha)).goals[0]!.decisions.length,1);
    assert.throws(()=>roles.chargeRequest(supervisor.runId,1)); roles.chargeRequest(other.runId,1);
    const ans={kind:"answer",goalId:first.requestId,decisionId:proposal.decisionId,approved:false};
    assert.equal((await http("/api/projects/"+beta+"/assistant",ans)).status,409);
    await snapshot(alpha,ans); await snapshot(alpha,ans);
    assert.equal((await http(path,{...ans,approved:true})).status,409);
    assert.equal(roles.getGoal(alpha,first.requestId).maxRequests,2); assert.equal(roles.getGoal(alpha,first.requestId).blocked,true);
    const otherD=roles.listDelegations(beta,third.requestId)[0]!;
    const own={...proposal,decisionId:randomUUID(),delegationId:otherD.delegationId};
    inbox.request(other.runId,own);
    await server.close(); server=createDesktopHttpServer({token,env}); origin=(await server.start()).origin;
    assert.equal((await snapshot(beta)).goals[0]?.decisions[0]?.state,"pending");
    assert.deepEqual((await snapshot(alpha)).goals[0]?.model,first.model);
    const accepted={kind:"answer",goalId:third.requestId,decisionId:own.decisionId,approved:true};
    await snapshot(beta,accepted); await snapshot(beta,accepted);
    const updated=(await snapshot(beta)).goals[0]!;
    assert.equal(updated.blocked,false); assert.equal(updated.maxRequests,5); assert.equal(updated.usedRequests,1);
    assert.equal(updated.decisions[0]!.delegationId,otherD.delegationId);
    assert.equal((await snapshot(alpha)).goals[0]!.decisions[0]!.state,"declined");
});

test("one user decision does not release a second gate or allow a different tool",()=>{
    const db=new DatabaseSync(":memory:");
    try {
        const roles=new EnvironmentRoles(db),inbox=new AssistantInbox(db,roles);
        const {goal,delegation}=roles.openGoal({environmentId:"e",objective:"Inspect",acceptanceCriteria:["Correct"],maxRequests:3});
        const {goalId}=goal; const {delegationId}=delegation;
        const owner=roles.beginRun({role:"supervisor",environmentId:"e",goalId});
        const worker=roles.beginRun({role:"worker",environmentId:"e",goalId,delegationId});
        const permission={kind:"permission",operationId:"op-1",tool:"read_file",scope:"docs/hello.txt"} as const;
        const item={decisionId:"allow-one",impact:"Read the selected document",delegationId,proposal:permission};
        assert.throws(()=>inbox.request(worker.runId,item));
        inbox.request(owner.runId,item);
        inbox.request(owner.runId,{...item,decisionId:"criteria",proposal:{kind:"criteria",acceptanceCriteria:["Includes filename"]}});
        const address={environmentId:"e",goalId,delegationId};const op={id:"op-1",name:"read_file",input:{path:"docs/hello.txt"}};
        assert.equal(inbox.permitsOperation(address,op),false);
        inbox.answer("e",goalId,item.decisionId,true);
        assert.equal(inbox.permitsOperation(address,op),true);
        assert.equal(inbox.permitsOperation(address,{...op,input:{path:"docs/other.txt"}}),false);
        assert.equal(inbox.permitsOperation(address,{...op,name:"write_file"}),false);
        assert.equal(inbox.confirmsPermission({environmentId:"e",goalId,delegationId,decisionId:item.decisionId},permission),true);
        assert.equal(inbox.confirmsPermission({environmentId:"e",goalId,delegationId,decisionId:item.decisionId},{...permission,scope:"any.md"}),false);
        const signals:string[]=[];inbox.publishResumes(a=>signals.push(a.decisionId)); assert.equal(signals.length,0);
        inbox.answer("e",goalId,"criteria",true);
        inbox.request(owner.runId,item); assert.equal(roles.getGoal("e",goalId).blocked,false);
        assert.deepEqual(roles.getGoal("e",goalId).acceptanceCriteria,["Includes filename"]);
        inbox.publishResumes(a=>signals.push(a.decisionId));inbox.publishResumes(a=>signals.push(a.decisionId));
        assert.deepEqual(signals,["allow-one","criteria"]);
    } finally{db.close();}
});

test("desktop controls address the observed generation; a human file-effect observation never reruns a write",async t=>{
    const dir=await mkdtemp(join(tmpdir(),"lazygoal-assistant-control-"));
    const home=join(dir,"home"),project=join(dir,"repo");await mkdir(home);await mkdir(project);
    const git=(...args:string[])=>execFileSync("git",["-C",project,...args],{stdio:"pipe"});
    git("init","-q","-b","main");git("-c","core.hooksPath=/dev/null","-c","user.name=Test","-c","user.email=test@example.invalid","commit","--allow-empty","-qm","base");
    const token=randomUUID(),server=createDesktopHttpServer({token,env:{LAZYGOAL_HOME:home,LAZYGOAL_ALLOWED_ORIGINS:"tauri://localhost"}});
    let connection:DatabaseSync|undefined;
    t.after(async()=>{try{await server.close();}finally{try{connection?.close();}finally{await rm(dir,{recursive:true,force:true});}}});
    const {origin}=await server.start();
    const post=async(path:string,body?:unknown)=>fetch(origin+path,{method:body===undefined?"GET":"POST",
        headers:{Authorization:"Bearer "+token,Origin:"tauri://localhost","Content-Type":"application/json"},...(body!==undefined?{body:JSON.stringify(body)}:{})});
    const registered=await (await post("/api/project-registry",{name:"Alpha",directory:project})).json() as {project:{projectId:string;mainFolderId:string}};
    const {projectId:environmentId,mainFolderId:repositoryId}=registered.project;
    const path="/api/projects/"+environmentId+"/assistant",goalId=randomUUID();
    assert.equal((await post(path,{kind:"delegate",requestId:goalId,objective:"Edit a file",acceptanceCriteria:["Content is correct"],maxRequests:3})).status,200);
    const db=connection=new DatabaseSync(join(home,"coordination.sqlite"));
    const roles=new EnvironmentRoles(db),workers=new DelegationWorkers(db,home);
    const {delegationId}=roles.listDelegations(environmentId,goalId)[0]!;
    const run=roles.beginRun({environmentId,goalId,delegationId,role:"worker"});
    const workspace=await workers.prepare(run,{repositoryId,projectRoot:project});
    const start={kind:"start" as const,runId:run.runId,model:"offline",task:"Write once"};
    let writes=0;
    const scripted:Omit<SessionPorts,"store">={async decide(){return {kind:"tool",name:"write_file",input:{path:"observed.txt",content:"never returned"}};},
        async authorize(){return true;},async execute(){writes++;throw new Error("No durable receipt");}};
    await assert.rejects(workers.advance(run,workspace,start,scripted,"lost-write"),/No durable receipt/);
    const checkpoint=await workers.advance(run,workspace,start,scripted,"lost-write");assert.equal(checkpoint.position.kind,"unknown");
    const snapshot=async()=>{const res=await post(path);assert.equal(res.status,200);const result=browserAssistantSnapshotBinding.read(await res.json(),"reject");
        assert.ok(result.ok);return result.data.goals[0]!;};
    const control=(await snapshot()).workers[0]!.control;assert.ok(control?.unknown);
    assert.equal(control.unknown.tool,"write_file");assert.equal(control.unknown.targetHint,"observed.txt");
    assert.equal(JSON.stringify(control.unknown).includes("never returned"),false);
    const target={goalId,delegationId,runId:run.runId,generation:control.generation};
    const observation={...target,kind:"confirm_effect",revision:control.unknown.revision,operationId:control.unknown.operationId,observed:"I found the new content in the file"};
    assert.equal((await post(path,{...observation,generation:"older"})).status,409);
    assert.equal((await post(path,{...observation,delegationId:"other"})).status,409);
    assert.equal((await post(path,{...observation,revision:observation.revision+1})).status,409);
    assert.equal((await post(path,observation)).status,200);
    assert.equal((await post(path,observation)).status,200);
    assert.equal((await post(path,{...observation,observed:"Different observation"})).status,409);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assistant_effect_receipts").get()?.n,1);
    assert.equal((await snapshot()).verdict,"unreviewed");
    const pause={...target,kind:"control",action:"pause",requestId:randomUUID()};
    assert.equal((await post(path,{...pause,generation:"older"})).status,409);
    assert.equal((await post(path,pause)).status,200);assert.equal((await post(path,pause)).status,200);
    assert.equal((await snapshot()).workers[0]!.state,"paused");
    assert.equal((await post(path,{...pause,action:"resume"})).status,409);
    assert.equal((await post(path,{...pause,requestId:randomUUID(),action:"resume"})).status,200);
    assert.equal((await post(path,{...pause,requestId:randomUUID(),action:"cancel"})).status,200);
    assert.equal((await snapshot()).workers[0]!.control,null);
    assert.equal(writes,1);
});
