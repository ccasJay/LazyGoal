import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { SessionCheckpoint, SessionPorts } from "../../../packages/agent-execution/src/index.js";
import { AssistantInbox } from "../src/assistant/inbox.js";
import { EnvironmentDispatch } from "../src/coordination/dispatch.js";
import { EnvironmentRoles } from "../src/coordination/roles.js";

for(const mode of ["dependency","manual pause","direct reply"] as const) test("a durable assignment reaches an isolated child; resume and report after "+mode, async () => {
    const base=mkdtempSync(join(tmpdir(),"lg-dispatch-"));
    const root=join(base,"repo");mkdirSync(root);
    const git=(...args:string[])=>execFileSync("git",["-c","user.name=test","-c","user.email=user@example.test","-C",root,...args],{stdio:"ignore"});
    git("init","-q");writeFileSync(join(root,"README"),"original");git("add","README");git("commit","-qm","base");
    let db=new DatabaseSync(join(base,"state.sqlite"));
    try {
        let roles=new EnvironmentRoles(db);
        let host=new EnvironmentDispatch(db,roles,join(base,"data"));
        const input={environmentId:"env",goalId:"goal",objective:"Publish a checked file",acceptanceCriteria:["File exists"],maxRequests:10};
        const {delegation}=host.submit(input);
        assert.equal(host.submit(input).delegation.workerId,delegation.workerId);
        assert.equal(host.messages.inbox("env","goal",delegation.workerId).length,1);
        let calls=0;
        const job={...delegation,mount:{projectRoot:root,repositoryId:"repo"},model:"scripted",
            ports:({workspace}:{workspace:{executionRoot:string}})=>{
                const decide:SessionPorts["decide"]=async(checkpoint:SessionCheckpoint)=>{
                    calls++;
                    if(checkpoint.history.filter(h=>h.kind==="input").length>1)
                        return {kind:"complete",answer:"The dependency is ready."};
                    if(!checkpoint.history.some(h=>h.kind==="tool"&&h.operation.name==="fixture_write"))
                        return {kind:"tool",name:"fixture_write",input:null};
                    if(mode!=="direct reply" && !checkpoint.history.some(h=>h.kind==="tool"&&h.operation.name==="subscribe_event"))
                        return {kind:"tool",name:"subscribe_event",input:{kind:"artifact.published",subjectId:"api"}};
                    return {kind:"wait",question:"Waiting for the API."};
                };
                return {toolNames:["fixture_write"],decide,authorize:async()=>true,
                    execute:async()=>{writeFileSync(join(workspace.executionRoot,"proof"),"isolated");return "written";}};
            }};
        const first=await host.runWorker(job);
        assert.equal(first?.position.kind,"waiting");
        assert.ok(first?.runId);
        assert.equal(existsSync(join(root,"proof")),false);
        assert.equal(host.messages.progress("env","goal",delegation.workerId).state,"waiting");
        assert.equal(await host.runWorker(job),undefined);
        db.close();db=new DatabaseSync(join(base,"state.sqlite"));
        roles=new EnvironmentRoles(db);host=new EnvironmentDispatch(db,roles,join(base,"data"));
        const publish=()=>host.messages.publishCatalog({environmentId:"env",goalId:"goal",id:"upstream-1",kind:"artifact.published",subjectId:"api",version:"1"});
        if(mode==="manual pause") {
            const ref=host.workers.current(roles.getRun(first.runId))!;
            const control={...delegation,runId:first.runId,generation:ref.generation};
            host.controlByUser({...control,action:"pause",requestId:"pause-1"});
            host.notifyResume({...delegation,decisionId:"additional-budget"});
            assert.equal(host.messages.progress("env","goal",delegation.workerId).state,"paused");
            publish();
            assert.equal(await host.runWorker(job),undefined);
            assert.throws(()=>host.controlByUser({...control,generation:"stale",action:"resume",requestId:"resume-stale"}),/Stale control/);
            const resume={...control,action:"resume" as const,requestId:"resume-1"};
            host.controlByUser(resume);
            assert.deepEqual(host.controlByUser(resume),{accepted:true,delegationId:delegation.delegationId,runId:first.runId});
        } else if (mode === "direct reply") {
            const sender = roles.ensureEnvironment("env").supervisorId;
            const notice = {environmentId:"env",goalId:"goal",subjectId:"answer",text:"The API is ready."};
            host.messages.notice(sender,{...notice,id:"broadcast"});
            assert.equal(await host.runWorker(job),undefined);
            host.messages.notice(sender,{...notice,id:"direct",targetId:delegation.workerId});
        } else publish();
        const final=await host.runWorker(job);
        assert.equal(final?.runId,first.runId);
        assert.equal(final?.position.kind,"completed");
        assert.equal(calls,mode==="direct reply" ? 3 : 4);
        const summary=host.report("env","goal",final!.runId);
        assert.equal(summary?.summary,"The dependency is ready.");
        assert.equal(host.status("env","goal").state,"unreviewed");
        assert.equal(roles.getGoal("env","goal").usedRequests,calls);
        let supervisorCalls=0;
        await host.supervision("env",async(goal,findings,reports)=>{
            supervisorCalls++;assert.equal(goal,"goal");
            assert.deepEqual(findings,[]);
            assert.equal(reports.at(-1)?.runId,first.runId);
            assert.deepEqual(reports.map(r=>[r.state,r.summary]),[["waiting","Waiting for the API."],["completed","The dependency is ready."]]);
        });
        await host.supervision("env",async()=>{supervisorCalls++;});
        assert.equal(supervisorCalls,1);
    } finally {db.close();rmSync(base,{recursive:true,force:true});}
});

test("pausing and cancelling in-flight model calls leave the delegation under explicit control", {timeout:15000}, async t => {
    const base = mkdtempSync(join(tmpdir(),"lg-dispatch-control-"));
    const projectRoot = join(base,"repo");
    const db = new DatabaseSync(":memory:");
    t.after(() => { db.close(); rmSync(base,{recursive:true,force:true}); });
    execFileSync("git",["init","-q",projectRoot]);
    execFileSync("git",["-C",projectRoot,"-c","user.name=Test","-c","user.email=test@localhost","commit","-qm","base","--allow-empty"]);
    const roles = new EnvironmentRoles(db);
    const host = new EnvironmentDispatch(db,roles,join(base,"home"));
    const {delegation} = host.submit({environmentId:"env",goalId:"goal",objective:"Work",acceptanceCriteria:["Done"],maxRequests:5});
    for (const action of ["pause","cancel"] as const) {
        const started = Promise.withResolvers<void>();
        const pending = host.runWorker({...delegation,mount:{projectRoot,repositoryId:"repo"},model:"fixture",
            ports:() => ({
                authorize:async()=>false, execute:async()=>null,
                decide:async(_,signal) => {
                    started.resolve();
                    return new Promise<never>((_,reject) => signal!.addEventListener("abort",()=>reject(signal!.reason),{once:true}));
                },
            })});
        await started.promise;
        const run = roles.activeWorkerRun(delegation.delegationId)!;
        const {generation} = host.workers.current(run)!;
        const target = {...delegation,runId:run.runId,generation};
        host.controlByUser({...target,action,requestId:action});
        assert.equal(await pending,undefined);
        if (action === "pause") {
            assert.equal(host.messages.progress("env","goal",delegation.workerId).state,"paused");
            host.controlByUser({...target,action:"resume",requestId:"resume"});
        }
    }
    assert.equal(roles.activeWorkerRun(delegation.delegationId),undefined);
    assert.deepEqual(host.messages.pendingWakes("env","goal",delegation.workerId),[]);
    assert.equal(roles.getGoal("env","goal").usedRequests,2);
});

test("adding budget for a pending report does not restart a completed Worker", async t => {
    const base = mkdtempSync(join(tmpdir(), "lg-report-budget-"));
    const db = new DatabaseSync(":memory:");
    t.after(() => { db.close(); rmSync(base, {recursive:true,force:true}); });
    const roles = new EnvironmentRoles(db);
    const host = new EnvironmentDispatch(db, roles, base);
    const inbox = new AssistantInbox(db, roles);
    const scope = {environmentId:"env",goalId:"report"};
    const {delegation,supervisor} = host.submit({...scope,objective:"Report",acceptanceCriteria:["Reported"],maxRequests:1});
    const run = roles.beginRun({...scope,role:"worker",delegationId:delegation.delegationId});
    roles.chargeRequest(run.runId,1);
    roles.finishRun(run.runId);
    const worker = delegation.workerId;
    host.messages.ackWake("env","report",worker,host.messages.pendingWakes("env","report",worker)[0]!.deliveryId);
    host.messages.dispatch(worker,{...scope,kind:"worker.report",id:"report",version:run.runId,
        subjectId:delegation.delegationId,targetId:supervisor.supervisorId});
    const project = {coordinationModel:async()=>({model:"fixture",decide:async()=>({kind:"complete" as const,answer:"Received"})})};
    await host.patrolProject("env",project,inbox);
    const decision = inbox.list("env","report")[0]!;
    inbox.answer("env","report",decision.decisionId,true);
    inbox.publishResumes(address => host.notifyResume(address));
    assert.deepEqual(host.messages.pendingWakes("env","report",worker),[]);
    await host.patrolProject("env",project,inbox);
    assert.equal(roles.getGoal("env","report").usedRequests,2);
    assert.deepEqual(host.messages.pendingWakes("env","report",supervisor.supervisorId),[]);
    assert.equal(roles.activeWorkerRun(delegation.delegationId),undefined);
});

test("registered Supervisor runs only on real findings; budget approval never spends the last request twice", async () => {
    const base=mkdtempSync(join(tmpdir(),"lg-patrol-"));
    const db=new DatabaseSync(":memory:");
    try {
        const roles=new EnvironmentRoles(db);
        const host=new EnvironmentDispatch(db,roles,base);
        const inbox=new AssistantInbox(db,roles);
        const env="env";
        const make=(goalId:string,maxRequests:number)=>host.submit({environmentId:env,goalId,objective:"Inspect",acceptanceCriteria:["Inspected"],maxRequests});
        const first=make("first",1);
        const second=make("second",3);
        // Both initial work items have an outstanding worker wake. A prior, real charge consumes first's only unit.
        const prior=roles.beginRun({environmentId:env,goalId:"first",delegationId:first.delegation.delegationId,role:"worker"});
        roles.chargeRequest(prior.runId,1);roles.finishRun(prior.runId);
        const supervisor=roles.ensureEnvironment(env).supervisorId;
        host.messages.publishDelivery({environmentId:env,goalId:"second",id:"evidence-1",kind:"delivery.evidence",subjectId:"review-1",targetId:supervisor});
        let calls=0;
        const project={coordinationModel:async()=>({model:"fixture",decide:async()=>{
            calls++;return {kind:"complete" as const,answer:"Received the public report."};
        }})};
        await host.patrolProject(env,project,inbox);
        assert.equal(calls,1);
        assert.equal(roles.getGoal(env,"first").usedRequests,1);
        assert.equal(roles.getGoal(env,"second").usedRequests,1);
        assert.equal(second.delegation.goalId,"second");
        const pending=inbox.list(env,"first");
        assert.equal(pending.length,1);
        assert.equal(pending[0]!.delegationId,first.delegation.delegationId);
        assert.equal(roles.getGoal(env,"first").blocked,true);
        assert.equal(host.messages.pendingWakes(env,"second",supervisor).length,0);
        await host.patrolProject(env,project,inbox);
        assert.equal(calls,1);
        inbox.answer(env,"first",pending[0]!.decisionId,false);
        await host.patrolProject(env,project,inbox);
        assert.equal(calls,1);
        assert.equal(inbox.list(env,"first").length,1);
    } finally {db.close();rmSync(base,{recursive:true,force:true});}
});

test("the Worker publishes only the selected files from its own checkout, and a read-only project cannot publish", async () => {
    const base=mkdtempSync(join(tmpdir(),"lg-artifact-"));
    const root=join(base,"repo");mkdirSync(root);
    const git=(...args:string[])=>execFileSync("git",["-c","user.name=test","-c","user.email=user@example.test","-C",root,...args],{encoding:"utf8"});
    git("init","-q");writeFileSync(join(root,"README"),"original");git("add","README");git("commit","-qm","base");
    const baseCommit=git("rev-parse","HEAD").trim();
    const db=new DatabaseSync(":memory:");
    try {
        const roles=new EnvironmentRoles(db);
        const host=new EnvironmentDispatch(db,roles,join(base,"data"));
        for(const allow of [false,true]) {
            const goalId=allow?"writer":"reader";
            const {delegation}=host.submit({environmentId:"env",goalId,objective:"Deliver one text file",acceptanceCriteria:["Output exists"],maxRequests:8});
            const result=await host.runWorker({...delegation,mount:{projectRoot:root,repositoryId:"repo"},model:"scripted",
                ports:({workspace})=>({
                    toolNames:["fixture_write"],canWriteArtifact:()=>allow,
                    decide:async(cp)=>{
                        const seen=(name:string)=>cp.history.some(h=>(h.kind==="tool" || h.kind==="denied") && h.operation.name===name);
                        if(!seen("declare_artifact")) return {kind:"tool",name:"declare_artifact",input:{artifactId:"out",description:"The output file"}};
                        if(!seen("fixture_write")) return {kind:"tool",name:"fixture_write",input:{}};
                        if(!seen("publish_artifact")) return {kind:"tool",name:"publish_artifact",input:{artifactId:"out",paths:["deliver.txt"],dependsOn:[]}};
                        return {kind:"complete",answer:"Done"};
                    },
                    authorize:async()=>true,
                    execute:async()=>{
                        writeFileSync(join(workspace.executionRoot,"deliver.txt"),"included");
                        writeFileSync(join(workspace.executionRoot,"scratch.txt"),"excluded");
                        return "fixture ready";
                    },
                })});
            assert.equal(result?.position.kind,"completed");
            const versions=host.catalog.listVersions("env",goalId,"out");
            if(!allow) {
                assert.equal(versions.length,0);
                assert.ok(result?.history.some(h=>h.kind==="denied"&&h.operation.name==="publish_artifact"));
            } else {
                assert.equal(versions.length,1);
                const output=versions[0]!;
                assert.equal(output.baseCommit,baseCommit);
                assert.equal(git("diff","--name-only",output.baseCommit,output.headCommit).trim(),"deliver.txt");
                assert.equal(git("show",output.headCommit+":deliver.txt"),"included");
            }
            assert.equal(git("rev-parse","HEAD").trim(),baseCommit);
            assert.equal(existsSync(join(root,"deliver.txt")),false);
        }
    } finally {db.close();rmSync(base,{recursive:true,force:true});}
});
