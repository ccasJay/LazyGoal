import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { LocalHost } from "../src/local-host.js";
import { EnvironmentRoles, GoalAdmissionError, openCoordinationGoal } from "../src/coordination/roles.js";
import { executeRoleSession, roleToolNames } from "../src/coordination/role-execution.js";
import { SupervisorSessions } from "../src/coordination/supervisor.js";
import { createRoleModel } from "../src/coordination/role-model.js";
import type { SessionCheckpoint, SessionPorts } from "../../../packages/agent-execution/src/index.js";
import type { LLMRequest } from "../../../packages/llm-core/src/index";

function fixture(t:TestContext) {
    const dir = mkdtempSync(join(tmpdir(),"coordination-"));
    const path = join(dir,"roles.db");
    const db = new DatabaseSync(path);
    const roles = new EnvironmentRoles(db);
    t.after(()=>{db.close(); rmSync(dir,{recursive:true,force:true});});
    return {dir,path,db,roles};
}
const input={environmentId:"env",goalId:"goal",objective:"produce a deliverable",acceptanceCriteria:["all tests pass"],maxRequests:1};

test("Environment identity persists; Worker, session and Run remain distinct when a delegation is resumed or reassigned",t=>{
    const {db,roles}=fixture(t);
    const first=openCoordinationGoal(roles,input);
    const second=openCoordinationGoal(roles,{...input,goalId:"another"});
    assert.equal(first.supervisor.supervisorId,second.supervisor.supervisorId);
    assert.notEqual(roles.ensureEnvironment("other").supervisorId,first.supervisor.supervisorId);
    assert.equal(new EnvironmentRoles(db).ensureEnvironment("env").supervisorId,first.supervisor.supervisorId);
    const start={environmentId:"env",goalId:"goal",role:"worker" as const,delegationId:first.delegation.delegationId};
    const run=roles.beginRun(start);
    assert.throws(()=>roles.beginRun(start));
    assert.throws(()=>roles.beginRun({...start,goalId:"another"}),/not found/);
    assert.equal(roles.activeWorkerRun(start.delegationId)?.runId,run.runId);
    roles.finishRun(run.runId);
    const replacement=roles.beginRun(start);
    assert.equal(replacement.identityId,run.identityId);
    assert.notEqual(replacement.sessionId,run.sessionId);
    assert.notEqual(replacement.runId,run.runId);
    roles.finishRun(run.runId); // delayed completion of the original cannot end the replacement
    assert.equal(roles.activeWorkerRun(start.delegationId)?.runId,replacement.runId);
    roles.finishRun(replacement.runId);
    roles.retireDelegation("env","goal",start.delegationId,first.supervisor.supervisorId);
    assert.equal(roles.listDelegations("env","goal").length,0);
    assert.throws(()=>roles.beginRun(start),/released/);
});

test("two processes compete for the same remaining request; refusal is local to the Goal",async t=>{
    const {roles,path}=fixture(t);
    const {delegation,supervisor}=roles.openGoal(input);
    const other=roles.createDelegation({environmentId:"env",goalId:"goal",supervisorId:supervisor.supervisorId,responsibility:"peer"});
    const ids=[delegation,other].map(d=>roles.beginRun({...input,role:"worker",delegationId:d.delegationId}).runId);
    const source=`
        import { DatabaseSync } from 'node:sqlite';
        import { EnvironmentRoles } from ${JSON.stringify(new URL("../src/coordination/roles.ts",import.meta.url).href)};
        const db = new DatabaseSync(process.argv[1]);
        const roles = new EnvironmentRoles(db);
        process.stdout.write('ready\\n');
        for await (const chunk of process.stdin) { if (!chunk.length) continue; break; }
        try { roles.chargeRequest(process.argv[2],1); process.stdout.write('granted'); }
        catch(error){process.stdout.write(error.reason ?? error.message);}
        db.close();
    `;
    const contestants=ids.map(id=>{
        const child=spawn(process.execPath,["--import","tsx","--input-type=module","-e",source,path,id],{stdio:["pipe","pipe","pipe"]});
        t.after(()=>child.kill());
        let result="", stderr="";
        child.stdout.on("data",s=>result+=s);
        child.stderr.on("data",s=>stderr+=s);
        const exit=once(child,"close");
        const ready=Promise.race([once(child.stdout,"data"),exit.then(()=>{throw new Error("No readiness: "+stderr);})]);
        return {child,ready,async outcome(){const [code]=await exit; assert.equal(code,0,stderr); return result.replace("ready\n","");}};
    });
    await Promise.all(contestants.map(c=>c.ready));
    for (const contestant of contestants) contestant.child.stdin.end("start");
    assert.deepEqual((await Promise.all(contestants.map(c=>c.outcome()))).sort(),["budget_exhausted","granted"]);
    assert.equal(roles.getGoal("env","goal").usedRequests,1);
    const third=roles.openGoal({...input,goalId:"other-goal"});
    const run=roles.beginRun({...input,goalId:"other-goal",role:"worker",delegationId:third.delegation.delegationId});
    roles.chargeRequest(run.runId,1);
    assert.equal(roles.getGoal("env","other-goal").usedRequests,1);
});

test("failed provider attempts remain charged and a delegation cap does not reserve a peer's pool", async t => {
    const {roles} = fixture(t);
    const {supervisor, delegation} = roles.openGoal({...input, maxRequests: 4});
    const limited = roles.createDelegation({...input, supervisorId: supervisor.supervisorId, responsibility: "limited", maxRequests: 1});
    const run = roles.beginRun({...input, role: "worker", delegationId: limited.delegationId});
    let calls = 0;
    let saved: SessionCheckpoint | undefined;
    const ports: SessionPorts = {
        store: {exclusive: async (_id, use) => use(saved, async next => { saved = next; })},
        async decide() { calls++; throw new Error("provider unavailable"); },
        async authorize() { return false; },
        async execute() { throw new Error("not granted"); },
    };
    await assert.rejects(executeRoleSession({roles,runId:run.runId,ports,input:{kind:"start",runId:run.runId,task:"try",model:"local"}}),/provider unavailable/);
    await assert.rejects(executeRoleSession({roles,runId:run.runId,ports,input:{kind:"resume",runId:run.runId}}),/delegation_budget_exhausted/);
    assert.equal(calls,1);
    const peer = roles.beginRun({...input, role:"worker",delegationId:delegation.delegationId});
    roles.chargeRequest(peer.runId,1);
    assert.equal(roles.getGoal("env","goal").usedRequests,2);
});

test("only the exact approval releases a gate; initial intent survives later budget/criteria changes",t=>{
    const {roles}=fixture(t);
    const {delegation}=roles.openGoal(input);
    const run=roles.beginRun({...input,role:"worker",delegationId:delegation.delegationId});
    roles.blockGoal("env","goal","d");
    assert.throws(()=>roles.chargeRequest(run.runId,1),new GoalAdmissionError("decision_required"));
    assert.equal(roles.getGoal("env","goal").usedRequests,0);
    assert.throws(()=>roles.settleGoalGate("env","goal","foreign",true),/unavailable/);
    roles.addBudget("env","goal",2,"d");
    roles.addBudget("env","goal",2,"d");
    assert.throws(()=>roles.addBudget("env","goal",3,"d"),/mismatch/);
    roles.settleGoalGate("env","goal","d",true);
    roles.setAcceptanceCriteria("env","goal",["different"],"c");
    const replay=roles.openGoal(input);
    assert.equal(replay.delegation.delegationId,delegation.delegationId);
    assert.deepEqual(replay.goal.acceptanceCriteria,["different"]);
    assert.equal(replay.goal.maxRequests,3);
    assert.throws(()=>roles.openGoal({...input,maxRequests:3}),/mismatch/);
    roles.chargeRequest(run.runId,1);
    assert.throws(()=>roles.chargeRequest(run.runId,1)); // cannot reuse an issued request
    assert.equal(roles.getGoal("env","goal").usedRequests,1);
    roles.blockGoal("env","goal","refused");
    roles.settleGoalGate("env","goal","refused",false);
    assert.throws(()=>roles.settleGoalGate("env","goal","refused",true));
    assert.equal(roles.getGoal("env","goal").blocked,true);
});

test("Assistant, Supervisor and Worker all execute through the standalone session core with role-specific capabilities",async t=>{
    const {roles}=fixture(t);
    const {delegation}=roles.openGoal({...input,maxRequests:20});
    for(const role of ["assistant","supervisor","worker"] as const){
        const run=roles.beginRun({...input,role,...(role==="worker"?{delegationId:delegation.delegationId}:{})});
        const actual:string[]=[];
        let saved:SessionCheckpoint|undefined;
        const ports:SessionPorts={
            store:{exclusive:async (_id,use)=>use(saved,async next=>{saved=next;})},
            async decide(cp) {
                if(cp.requests===1) return {kind:"tool",name:"read_file",input:{path:"test.txt"}};
                if(cp.requests===2) return {kind:"tool",name:"bash",input:{command:"echo unexpected"}};
                return {kind:"complete",answer:"done"};
            },
            async authorize(op){return op.name==="read_file";},
            async execute(op){actual.push(op.name);return "file";},
        };
        const out=await executeRoleSession({roles,runId:run.runId,input:{kind:"start",runId:run.runId,model:"script",task:"read"},ports,
            toolNames:["read_file","bash","list_artifacts"]});
        assert.equal(out.position.kind,"completed");
        assert.deepEqual(actual,role==="worker"?["read_file"]:[]);
        assert.equal(roles.getRun(run.runId).state,"finished");
    }
    assert.deepEqual(roleToolNames("worker",["read_review","retire_delegation","reassign_artifact"]),[]);
    assert.equal(roles.getGoal("env","goal").usedRequests,9);
});

test("Supervisor deduplicates durable facts, including a crash between wait checkpoint and wake receipt",async t=>{
    const {roles,db,dir}=fixture(t);
    roles.openGoal({...input,maxRequests:5});
    let attempts=0;
    const project={async coordinationModel(){return {model:"script",decide:async ()=>{
        attempts++;
        return attempts===1 ? {kind:"wait" as const,question:"an independent review?"} : {kind:"complete" as const,answer:"reviewed"};
    }};}};
    const sessions=new SupervisorSessions(db,roles,dir);
    const cmd={environmentId:"env",goalId:"goal",inputId:"event:1",summary:"report",project,tools:()=>({names:[],execute:async()=>null})};
    const first=await sessions.advance(cmd);
    assert.equal(first.position.kind,"waiting");
    db.prepare("UPDATE coordination_supervisor_work SET result=NULL WHERE inputId=?").run(cmd.inputId);
    assert.deepEqual(sessions.pending("env","goal"),{inputId:"event:1", summary:"report"});
    assert.equal(roles.activeSupervisorRun("env","goal")?.runId,first.runId);
    const recovered=await new SupervisorSessions(db,roles,dir).advance(cmd);
    assert.equal(sessions.pending("env","goal"),undefined);
    assert.equal(recovered.revision,first.revision);
    assert.equal(attempts,1);
    await assert.rejects(sessions.advance({...cmd,summary:"different"}),/mismatch/);
    const second=await sessions.advance({...cmd,inputId:"event:2",summary:"verified commit"});
    assert.equal(second.position.kind,"completed");
    assert.equal(second.runId,first.runId);
    assert.equal(attempts,2);
    assert.deepEqual(await sessions.advance(cmd),first);
});

test("bound provider receives the actual session, reasoning choice and only the authorized tool definitions",async t=>{
    const {roles}=fixture(t);
    roles.openGoal({...input,maxRequests:5});
    const run=roles.beginRun({...input,role:"supervisor"});
    let received:LLMRequest|undefined;
    const model=createRoleModel(run,{provider:"script",modelId:"local",inputEstimator:{kind:"character-v1"},reasoningEffort:"high"},{
        async generate(request){received=request;return {blocks:[{type:"text",index:0,text:"done",format:"plain"}]};}
    },{systemPrompt:"BASE",instructions:["shared"]},["read_file","bash","list_workers"].map(id=>({id,description:id,parametersSchema:{type:"object"}})));
    const cp={runId:run.runId,model:model.model,steps:0,requests:1,revision:0,history:[],position:{kind:"ready" as const}};
    assert.deepEqual(await model.decide(cp),{kind:"complete",answer:"done"});
    assert.deepEqual(received?.tools?.map(x=>x.id),["list_workers","wait_for_input"]);
    assert.equal(received?.sessionId,run.sessionId);
    assert.equal(received?.reasoningEffort,"high");
    await assert.rejects(model.decide({...cp,model:"other"}),/binding/);
});

test("Desktop selects only the named product connection, never GEPA's legacy selection", async () => {
    const base = mkdtempSync(join(tmpdir(), "coordination-model-"));
    const home = join(base, "home");
    const repo = join(base, "repo");
    mkdirSync(home);
    mkdirSync(repo);
    const modelId = "gpt-4o-mini";
    const name = "local-responses";
    const calls: string[] = [];
    const server = createServer((request, response) => {
        calls.push(request.method + " " + request.url);
        response.setHeader("Content-Type", "application/json");
        response.end(JSON.stringify({data: [{id: modelId}]}));
    });
    const host = new LocalHost({env: {LAZYGOAL_HOME: home}});
    try {
        server.listen(0, "127.0.0.1");
        await once(server, "listening");
        const address = server.address();
        assert.ok(address && typeof address !== "string");
        const connection = {protocol: "responses", apiKey: "synthetic", baseUrl: "http://127.0.0.1:" + address.port + "/v1",
            models: [{id: modelId, contextWindow: 128000, maxOutputTokens: 4096}]};
        writeFileSync(join(home, "settings.json"), JSON.stringify({providers: {openai: {[name]: connection}},
            selection: {family: "openai", name, model: modelId}}), {mode: 0o600});
        const project = await host.openProject({projectId: "test-project", mainFolderRoot: repo});
        await assert.rejects(project.coordinationModelId(), /Select a model/);
        await assert.rejects(project.coordinationModelId({name: "not-configured", modelId}), /unavailable/);
        assert.deepEqual(calls, []);
        assert.equal(await project.coordinationModelId({name, modelId}), JSON.stringify(["openai", name, modelId]));
        assert.deepEqual(calls, ["GET /v1/models"]);
    } finally {
        await host.close();
        if (server.listening) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        rmSync(base, {recursive: true, force: true});
    }
});
