import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { EnvironmentRoles } from "../src/coordination/roles.js";
import { GoalCatalog } from "../src/coordination/catalog.js";
import { DelegationWorkspaces } from "../src/runtime/delegation-workspace.js";
import { createDeliveryTools } from "../src/runtime/delivery-tools.js";
import { createCandidateVerifier } from "../src/runtime/candidate-verifier.js";
import { CoordinationMessages } from "../src/runtime/coordination-messages.js";
import { GoalDelivery } from "../src/runtime/delivery-integration.js";

function git(cwd:string,...args:string[]) {
    return execFileSync("git",["-C",cwd,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
}
function commit(dir:string,file:string,value:string) {
    writeFileSync(join(dir,file),value);
    git(dir,"add","--",file); git(dir,"commit","-qm","Change "+file);
    return git(dir,"rev-parse","HEAD");
}
function newRepo(dir:string) {
    mkdirSync(dir); git(dir,"init","--quiet","-b","main");
    git(dir,"config","user.name","Fixture"); git(dir,"config","user.email","fixture@localhost");
    return commit(dir,"README","baseline\n");
}

test("authorized macOS checks read the candidate but cannot modify it", {skip: process.platform !== "darwin"}, async t => {
    const root = mkdtempSync(join(tmpdir(),"lg-checks-"));
    t.after(() => rmSync(root, {recursive:true,force:true}));
    newRepo(join(root,"repo"));
    const dirs = {repo:join(root,"repo")};
    const check = {repoId:"repo",timeoutMs:5000};
    const verify = createCandidateVerifier(id => id === "review" ? [
        {...check,criterion:"baseline",executable:"/usr/bin/grep",args:["-q","baseline","README"]},
        {...check,criterion:"write",executable:"/usr/bin/touch",args:["unapproved"]},
    ] : undefined);
    assert.ok(verify);
    await assert.rejects(verify("other",dirs,["baseline","write"]), /not been authorized/);
    const evidence = await verify("review",dirs,["baseline","write"]);
    assert.deepEqual(evidence.map(item => item.passed), [true,false]);
    assert.equal(git(dirs.repo,"status","--porcelain"),"");
});

test("version-bound integration, restart and independent review across two mounted repositories",async t=>{
    const dir=mkdtempSync(join(tmpdir(),"delivery-chain-"));
    const path=join(dir,"state.sqlite");
    let db=new DatabaseSync(path);
    t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
    const roots={backend:join(dir,"backend"),web:join(dir,"frontend")};
    const base={backend:newRepo(roots.backend),web:newRepo(roots.web)};
    const criteria=["Client uses the published API","Web reports ready"];
    const notices:{id:string;targetId:string;kind:string;subjectId:string}[]=[];
    let interruptReceipt = false;
    const reopen=()=>{
        const roles=new EnvironmentRoles(db),catalog=new GoalCatalog(db),messages=new CoordinationMessages(db,roles);
        const delivery=new GoalDelivery(db,{roles,catalog,repository:(env,goal,id)=>{
            assert.equal(env,"primary");assert.equal(goal,"login");
            if (id!=="backend" && id!=="web") throw new Error("Unauthorized mount");
            return {root:roots[id],baseCommit:base[id]};
        },emit:n=>{if(interruptReceipt && n.kind === "delivery.rework") { interruptReceipt = false; throw new Error("Simulated host interruption after advancing Git ref"); } messages.publishDelivery(n); if (!notices.some(e=>e.id===n.id))notices.push(n);}});
        return {roles,catalog,delivery,messages,workspaces:new DelegationWorkspaces(db,dir)};
    };
    let {roles,catalog,delivery,messages,workspaces}=reopen();
    const main={environmentId:"primary",goalId:"login"},other={...main,goalId:"docs"},third={environmentId:"secondary",goalId:"notes"};
    const open=(s:typeof main,budget:number)=>roles.openGoal({...s,objective:"Verify delivery",acceptanceCriteria:criteria,maxRequests:budget});
    const a=open(main,8), g2=open(other,1), g3=open(third,2);
    assert.equal(a.supervisor.supervisorId,g2.supervisor.supervisorId);
    assert.notEqual(a.supervisor.supervisorId,g3.supervisor.supervisorId);
    const supervisor=roles.beginRun({...main,role:"supervisor"}).runId;
    const delegate=(goal:typeof main,responsibility:string)=>roles.createDelegation({...goal,
        supervisorId:roles.ensureEnvironment(goal.environmentId).supervisorId,responsibility});
    const b=delegate(main,"Implement caller"),auditor=delegate(main,"Verify integrated code independently");
    const run=(goal:typeof main,d:{delegationId:string})=>roles.beginRun({...goal,role:"worker",delegationId:d.delegationId}).runId;
    const aRun=run(main,a.delegation),bRun=run(main,b),otherRun=run(other,g2.delegation),otherTwo=run(other,delegate(other,"Review docs"));
    roles.chargeRequest(otherRun,1);
    assert.throws(()=>roles.chargeRequest(otherTwo,1));
    roles.chargeRequest(aRun,1);
    const request=catalog.request(b,"contract","Publish the caller API");
    assert.equal(catalog.claim(a.delegation,request.requestId,request.revision).ownerId,a.delegation.workerId);
    assert.throws(()=>catalog.claim(b,request.requestId,request.revision));
    const mount=(id:keyof typeof roots)=>({repositoryId:id,projectRoot:roots[id]});
    const aw=workspaces.prepare(a.delegation,mount("backend")),bw=workspaces.prepare(b,mount("backend")),webw=workspaces.prepare(a.delegation,mount("web"));
    assert.notEqual(aw.executionRoot,bw.executionRoot);
    catalog.declare(a.delegation,"api","Published API"); catalog.declare(b,"client","API client"); catalog.declare(a.delegation,"web","Web status");
    const api1=commit(aw.executionRoot,"api.cjs","module.exports=()=>1;\n");
    const v1=catalog.publish(a.delegation,"api",{repoId:"backend",baseCommit:base.backend,headCommit:api1,dependsOn:[]});
    git(bw.executionRoot,"merge","--ff-only",api1);
    const caller1=commit(bw.executionRoot,"client.cjs","if(require('./api.cjs')()!==1)process.exit(1);\n");
    const client=catalog.publish(b,"client",{repoId:"backend",baseCommit:api1,headCommit:caller1,dependsOn:[v1]});
    const web=catalog.publish(a.delegation,"web",{repoId:"web",baseCommit:base.web,
        headCommit:commit(webw.executionRoot,"status","ready"),dependsOn:[]});
    assert.equal(delivery.integrate(supervisor,client).status,"waiting");
    assert.equal(git(roots.backend,"rev-parse",aw.integrationBranch),base.backend);
    assert.equal(delivery.integrate(supervisor,v1).status,"integrated");
    // The queued caller is drained automatically; no second model decision is needed.
    assert.equal(git(roots.backend,"show",aw.integrationBranch+":client.cjs"),"if(require('./api.cjs')()!==1)process.exit(1);");
    assert.equal(delivery.integrate(supervisor,client).status,"integrated");
    assert.equal(delivery.integrate(supervisor,web).status,"integrated");
    assert.deepEqual(delivery.getStatus(main.environmentId,main.goalId),{
        state:"unreviewed", candidates:{backend:git(roots.backend,"rev-parse",aw.integrationBranch),
            web:git(roots.web,"rev-parse",webw.integrationBranch)},
    });
    const verifyRun=run(main,auditor);
    assert.throws(()=>delivery.beginReview(supervisor,aRun,[v1,client,web]),/Implementer/);
    const review=delivery.beginReview(supervisor,verifyRun,[v1,client,web]);
    assert.throws(()=>delivery.decide(supervisor,review),/missing/);
    assert.throws(()=>delivery.decide(bRun,review),/authorized/);
    const checks=async(dirs:Readonly<Record<string,string>>,c:readonly string[])=>{
        const be=dirs.backend!,fe=dirs.web!;
        assert.equal(git(be,"status","--porcelain"),"");
        assert.equal(git(fe,"status","--porcelain"),"");
        execFileSync(process.execPath,["client.cjs"],{cwd:be});
        return [{criterion:c[0]!,passed:true,evidence:"node client.cjs exited 0"},
            {criterion:c[1]!,passed:readFileSync(join(fe,"status"),"utf8")==="ready",evidence:"read status in frontend candidate"}];
    };
    await delivery.withReviewWorktrees(verifyRun,review,checks);
    assert.equal(delivery.decide(supervisor,review),"accepted");
    assert.equal(Object.keys(delivery.readEvidence(supervisor,review).snapshot.commits).length,2);

    const api2=commit(aw.executionRoot,"api.cjs","module.exports=()=>2;\n");
    const v2=catalog.publish(a.delegation,"api",{repoId:"backend",baseCommit:base.backend,headCommit:api2,dependsOn:[]});
    assert.equal(delivery.getStatus(...[main.environmentId,main.goalId] as const).state,"stale");
    assert.equal(delivery.getStatus(main.environmentId,main.goalId).evidence,undefined);
    assert.equal(delivery.integrate(supervisor,client).status,"stale");
    // The Git ref is ahead of its SQLite receipt if the process dies in this window.
    interruptReceipt = true;
    assert.throws(() => delivery.integrate(supervisor,v2), /Simulated host interruption/);
    const recoveredTip = git(roots.backend,"rev-parse",aw.integrationBranch);
    db.close(); db=new DatabaseSync(path); ({roles,catalog,delivery,messages,workspaces}=reopen());
    assert.equal(delivery.integrate(supervisor,v2).status,"integrated");
    assert.equal(git(roots.backend,"rev-parse",aw.integrationBranch),recoveredTip);
    assert.equal(delivery.getStatus(main.environmentId,main.goalId).candidates.backend,recoveredTip);
    assert.throws(()=>git(roots.backend,"cat-file","-e",aw.integrationBranch+":client.cjs"));
    assert.equal(notices.filter(n=>n.kind==="delivery.rework" && n.targetId===b.workerId).length,1);
    assert.equal(messages.pendingWakes(main.environmentId,main.goalId,b.workerId).filter(n=>n.kind==="delivery.rework").length,1);

    writeFileSync(join(bw.executionRoot,"notes.tmp"),"keep local notes");
    db.close(); db=new DatabaseSync(path); ({roles,catalog,delivery,messages,workspaces}=reopen());
    assert.equal(roles.getRun(bRun).delegationId,b.delegationId);
    assert.equal(readFileSync(join(workspaces.prepare(b,mount("backend")).executionRoot,"notes.tmp"),"utf8"),"keep local notes");
    roles.finishRun(bRun); const rework=run(main,b); assert.notEqual(rework,bRun);
    // The caller rebases the actual published increment onto A@2.
    git(bw.executionRoot,"merge","--no-edit",api2);
    const caller2=commit(bw.executionRoot,"client.cjs","if(require('./api.cjs')()!==2)process.exit(1);\n");
    const fixed=catalog.publish(b,"client",{repoId:"backend",baseCommit:api2,headCommit:caller2,dependsOn:[v2]});
    assert.equal(delivery.integrate(supervisor,fixed).status,"integrated");
    roles.finishRun(verifyRun); const nextReviewRun=run(main,auditor);
    const second=delivery.beginReview(supervisor,nextReviewRun,[v2,fixed,web]);
    await assert.rejects(delivery.withReviewWorktrees(nextReviewRun,second,async()=>[]),/each original criterion/);
    await delivery.withReviewWorktrees(nextReviewRun,second,checks);
    assert.equal(delivery.decide(supervisor,second),"accepted");
    assert.notDeepEqual(delivery.readEvidence(supervisor,review).snapshot.commits,delivery.readEvidence(supervisor,second).snapshot.commits);
    assert.equal(delivery.getStatus(main.environmentId,main.goalId).state,"accepted");
    assert.deepEqual(Object.keys(delivery.getStatus(third.environmentId,third.goalId).candidates),[]);
    // Exercise the model-visible tool boundary: an intentionally failed criterion cannot be accepted.
    roles.finishRun(nextReviewRun);
    const controls=createDeliveryTools({delivery,runId:supervisor,role:"supervisor"});
    const op={id:"assign-review",name:"begin_review",input:{verifierDelegationId:auditor.delegationId,
        required:[v2,fixed,web].map(v=>({artifactId:v.artifactId,version:v.version}))}};
    const assigned=await controls.execute(op) as {reviewId:string;verifierRunId:string};
    assert.deepEqual((await controls.execute(op)),assigned);
    assert.equal(delivery.reviewRun(main.environmentId,main.goalId,assigned.reviewId),assigned.verifierRunId);
    assert.ok(messages.pendingWakes(main.environmentId,main.goalId,auditor.workerId).some(e=>e.kind==="delivery.review"));
    assert.equal(createDeliveryTools({delivery,runId:assigned.verifierRunId,role:"worker"}).names.length,0);
    const verifier=createDeliveryTools({delivery,runId:assigned.verifierRunId,role:"worker",verify:async(_run,dirs,c)=>
        (await checks(dirs,c)).map((e,i)=>i===0?{...e,passed:false,evidence:"Acceptance assertion failed"}:e)});
    await verifier.execute({id:"verify",name:"verify_candidate",input:{reviewId:assigned.reviewId}});
    assert.equal(delivery.decide(supervisor,assigned.reviewId),"failed");
    assert.equal(delivery.readEvidence(supervisor,second).current,false);
    assert.ok(messages.pendingWakes(main.environmentId,main.goalId,b.workerId).some(e=>e.kind==="delivery.rework"));
    assert.equal(createCandidateVerifier(),undefined);
    if (process.platform!=="darwin") assert.equal(createCandidateVerifier(()=>[]),undefined);

    // This increment collides with A's tracked line; neither the Goal ref nor the user ref advances.
    const before=git(roots.backend,"rev-parse",aw.integrationBranch);
    git(bw.executionRoot,"switch","--detach",base.backend);
    const conflictA=commit(aw.executionRoot,"README","A owns this line\n");
    catalog.declare(a.delegation,"README-a","First edit");
    const ra=catalog.publish(a.delegation,"README-a",{repoId:"backend",baseCommit:api2,headCommit:conflictA,dependsOn:[v2]});
    assert.equal(delivery.integrate(supervisor,ra).status,"integrated");
    const afterA=git(roots.backend,"rev-parse",aw.integrationBranch); assert.notEqual(afterA,before);
    const conflictB=commit(bw.executionRoot,"README","B owns this line\n");
    catalog.declare(b,"README-b","Second edit");
    const rb=catalog.publish(b,"README-b",{repoId:"backend",baseCommit:base.backend,headCommit:conflictB,dependsOn:[]});
    assert.equal(delivery.integrate(supervisor,rb).status,"conflict");
    assert.equal(git(roots.backend,"rev-parse",aw.integrationBranch),afterA);

    for (const id of ["backend","web"] as const) {
        assert.equal(git(roots[id],"rev-parse","HEAD"),base[id]);
        assert.equal(git(roots[id],"status","--porcelain"),"");
    }
});
