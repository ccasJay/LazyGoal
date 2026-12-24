import assert from "node:assert/strict";
import { execFileSync, fork } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test, { type TestContext } from "node:test";

import type { SessionInput, SessionPorts } from "../../../packages/agent-execution/src/index.js";
import { DelegationWorkers, type DelegatedRun } from "../src/runtime/delegation-worker";
import { workerTools } from "../src/runtime/delegation-worker-tools";

const runFor = (n: string): DelegatedRun => ({
    environmentId: "environment", goalId: "goal", identityId: "worker-" + n, role: "worker",
    delegationId: "delegation-" + n, sessionId: "session-" + n, runId: "run-" + n,
});
const start = (run: DelegatedRun): SessionInput => ({ kind:"start", runId:run.runId, model:"scripted",task:"Edit file then wait" });
function fixture(t: TestContext) {
    const root = mkdtempSync(join(tmpdir(), "lg-delegation-"));
    const projectRoot = join(root, "project");
    const dataDirectory = join(root, "data");
    mkdirSync(projectRoot); mkdirSync(dataDirectory);
    const git = (cwd: string,...args:string[]) => execFileSync("git",["-C",cwd,...args],{encoding:"utf8"});
    git(projectRoot,"init","-q","-b","main");
    git(projectRoot,"config","user.name","Test");
    git(projectRoot,"config","user.email","test@example.invalid");
    writeFileSync(join(projectRoot,"shared.txt"),"base");
    git(projectRoot,"add","shared.txt"); git(projectRoot,"-c","core.hooksPath=/dev/null","commit","-qm","base");
    const open = () => new DatabaseSync(join(dataDirectory,"coordination.sqlite"));
    const db = open();
    t.after(() => { if (db.isOpen) db.close(); rmSync(root,{recursive:true,force:true}); });
    return { open, db, host: new DelegationWorkers(db, dataDirectory), dataDirectory, git, mount:{repositoryId:"repo", projectRoot} };
}
const complete: Omit<SessionPorts,"store"> = {
    async decide() { return {kind:"complete",answer:"done"}; },
    async authorize() {return false;}, async execute() {throw new Error("Unexpected execution");},
};

test("independent delegated Workers keep dirty files and original Runs after host restart", async t => {
    const { db,host,open,dataDirectory,git,mount } = fixture(t);
    const runs = [runFor("one"),runFor("two")];
    const before = git(mount.projectRoot,"rev-parse","main");
    const results = await Promise.all(runs.map(async run=>{
        const workspace = await host.prepare(run,mount);
        const tools = workerTools(workspace,run,["write_file"]);
        assert.equal(await tools.authorize({id:"x",name:"bash",input:{}}),false);
        const response = await host.advance(run,workspace,start(run),{
            ...tools,
            async decide(cp) {
                return cp.history.some(entry=>entry.kind === "tool") ? {kind:"wait",question:"Dependency?"}
                    : {kind:"tool",name:"write_file",input:{path:"shared.txt",content:run.identityId}};
            },
        },"assigned-" + run.identityId);
        assert.equal(response.position.kind,"waiting");
        assert.equal(response.history.filter(x=>x.kind === "tool").length,1);
        return {run,workspace,response,token:host.current(run)!};
    }));
    assert.notEqual(results[0]!.workspace.executionRoot,results[1]!.workspace.executionRoot);
    assert.notEqual(results[0]!.workspace.branch,results[1]!.workspace.branch);
    assert.equal(results[0]!.workspace.integrationBranch,results[1]!.workspace.integrationBranch);
    assert.equal(host.repository("environment","goal","repo")?.baseCommit,before.trim());
    db.close();
    const db2 = open(); t.after(()=>db2.close());
    const restored = new DelegationWorkers(db2,dataDirectory);
    for (const {run,workspace,response,token} of results) {
        const original = await restored.prepare(run,mount);
        assert.deepEqual(original,workspace);
        assert.equal(readFileSync(join(original.executionRoot,"shared.txt"),"utf8"),run.identityId);
        assert.deepEqual(await restored.advance(run,original,start(run),complete,"assigned-" + run.identityId),response);
        const resumed = await restored.advance(run,original,{kind:"resume",runId:run.runId,reply:{revision:response.revision,text:"Ready"}},complete,"ready");
        assert.equal(resumed.runId,response.runId); assert.equal(resumed.position.kind,"completed");
        assert.equal(restored.stop(token),false);
        const rework = {...run,runId:run.runId + "-rework"};
        assert.equal((await restored.advance(rework,original,start(rework),complete)).runId,rework.runId);
        assert.equal(restored.stop(token),false);
        assert.deepEqual(await restored.advance(run,original,start(run),complete,"assigned-" + run.identityId),response);
        await assert.rejects(restored.advance(run,original,{kind:"resume",runId:run.runId},complete),/Stale worker Run/);
    }
    assert.equal(readFileSync(join(mount.projectRoot,"shared.txt"),"utf8"),"base");
    assert.equal(git(mount.projectRoot,"status","--porcelain"),"");
    assert.equal(git(mount.projectRoot,"rev-parse","main"),before);
});

test("unknown side effects are not re-executed after a failed port; repeated wake returns the same result", async t => {
    const {host,mount} = fixture(t);
    const run = runFor("unknown");
    const ws = await host.prepare(run,mount);
    let effects = 0;
    const ports: Omit<SessionPorts,"store"> = {
        async decide(cp) { return cp.history.some(x=>x.kind === "tool") ? {kind:"complete",answer:"verified"} : {kind:"tool",name:"persist",input:{}}; },
        async authorize(){ return true; }, async execute(){ effects++; throw new Error("Result not recorded"); },
    };
    await assert.rejects(host.advance(run,ws,start(run),ports,"same-delivery"),/Result not recorded/);
    const unknown = await host.advance(run,ws,start(run),ports,"same-delivery");
    assert.equal(unknown.position.kind,"unknown"); assert.equal(effects,1);
    assert.deepEqual(host.unknownOperation(run),{revision:unknown.revision,operationId:run.runId+":1",tool:"persist"});
    assert.equal(host.unknownOperation({...run,sessionId:"another-session"}),undefined);
    assert.deepEqual(await host.advance(run,ws,start(run),ports,"same-delivery"),unknown);
    const done = await host.advance(run,ws,{kind:"resume",runId:run.runId},{...ports,async receipt(){return {output:"persisted"};}});
    assert.equal(done.position.kind,"completed"); assert.equal(effects,1);
    assert.equal(host.unknownOperation(run),undefined);
});

test("a late control packet does not interrupt a newer generation or a peer", async t => {
    const {host,mount,open,dataDirectory} = fixture(t);
    const otherDb = open(); t.after(()=>otherDb.close());
    const otherHost = new DelegationWorkers(otherDb,dataDirectory);
    const run = runFor("cancel");
    const ws = await host.prepare(run,mount);
    let began!: ()=>void;
    const deciding = new Promise<void>(resolve=>began=resolve);
    const paused = host.advance(run,ws,start(run),{
        ...complete, async decide(_cp,signal) {
            began();
            return new Promise((_resolve,reject)=>signal!.addEventListener("abort",()=>reject(new Error("Cancelled")),{once:true}));
        },
    },"dispatch");
    await deciding;
    const token = host.current(run)!;
    assert.equal(host.stop({...token,identityId:"someone-else"}),false);
    assert.equal(otherHost.stop(token),true);
    await assert.rejects(paused,/aborted/);
    await assert.rejects(host.advance(run,ws,start(run),complete,"dispatch"),/paused/);
    await assert.rejects(host.advance(run,ws,{kind:"resume",runId:run.runId},complete,"resume-1",{...token,generation:"older"}),/Stale/);
    const resumed = await host.advance(run,ws,{kind:"resume",runId:run.runId},complete,"resume-1",token);
    assert.equal(resumed.position.kind,"completed");
    assert.deepEqual(await host.advance(run,ws,{kind:"resume",runId:run.runId},complete,"resume-1",token),resumed);
    assert.equal(otherHost.stop(host.current(run)!),false);
    assert.equal(host.stop(token),false);
});

test("abrupt server exit preserves both dirty trees and never repeats an uncertain write", { timeout: 20_000 }, async t => {
    const {host,db,open,mount,dataDirectory} = fixture(t);
    const runs = [runFor("known"),runFor("unknown")];
    const workspaces = await Promise.all(runs.map(run=>host.prepare(run,mount)));
    db.close();
    const child = fork(new URL("./fixtures/delegation-crash-host.ts",import.meta.url),[dataDirectory,mount.projectRoot],{
        execArgv:["--import",import.meta.resolve("tsx")], stdio:["ignore","ignore","pipe","ipc"],
        env:process.env.LAZYGOAL_WORKER_ENTRY ? {LAZYGOAL_WORKER_ENTRY:process.env.LAZYGOAL_WORKER_ENTRY} : {},
    });
    t.after(()=>{ if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); });
    await new Promise<void>((resolve,reject)=>{
        const parked = new Set<string>();
        child.on("message",(message: unknown)=>{
            if (message && typeof message === "object" && "parked" in message) parked.add(String(message.parked));
            if (parked.has("known") && parked.has("unknown")) resolve();
        });
        child.once("error",reject);
        child.once("exit",()=>reject(new Error("Host exited before reaching checkpoints")));
    });
    const exited = once(child,"exit");
    child.kill("SIGKILL");
    await exited;
    const nextDb = open();
    t.after(()=>nextDb.close());
    const next = new DelegationWorkers(nextDb,dataDirectory);
    for (const [index,run] of runs.entries()) {
        const ws = await next.prepare(run,mount);
        assert.deepEqual(ws,workspaces[index]);
        assert.equal(readFileSync(join(ws.executionRoot,"shared.txt"),"utf8"),"base-one");
        const recovered = await next.advance(run,ws,{kind:"resume",runId:run.runId},complete);
        assert.equal(recovered.runId,run.runId);
        assert.equal(recovered.position.kind,index === 0 ? "completed" : "unknown");
        assert.equal(recovered.history.filter(x=>x.kind==="tool").length,index === 0 ? 1 : 0);
        assert.equal(readFileSync(join(ws.executionRoot,"shared.txt"),"utf8"),"base-one");
    }
    assert.equal(readFileSync(join(mount.projectRoot,"shared.txt"),"utf8"),"base");
});

test("a recovered Run cannot switch to a different authorized repository", async t => {
    const {host,mount,dataDirectory,git} = fixture(t);
    const run = runFor("mount");
    const original = await host.prepare(run,mount);
    await host.advance(run,original,start(run),{...complete,async decide(){return {kind:"wait",question:"continue?"};}});
    const other = join(dataDirectory,"..","other");
    git(mount.projectRoot,"clone","--quiet","--no-local",mount.projectRoot,other);
    const second = await host.prepare(run,{repositoryId:"other",projectRoot:other});
    await assert.rejects(host.advance(run,second,{kind:"resume",runId:run.runId},complete),/different repository/);
    assert.equal((await host.advance(run,original,{kind:"resume",runId:run.runId},complete)).position.kind,"waiting");
});

test("cancellation is terminal across restart and a late cancel cannot stop the replacement Run", async t => {
    const {host,db,open,mount,dataDirectory} = fixture(t);
    const run = runFor("cancel-terminal");
    const ws = await host.prepare(run,mount);
    await host.advance(run,ws,start(run),{...complete,async decide(){return {kind:"wait",question:"ready?"};}},"delivery");
    const token = host.current(run)!;
    assert.equal(host.cancel({...token,generation:"previous"}),false);
    assert.equal(host.stop(token),true);
    assert.equal(host.cancel(token),true);
    assert.equal(host.cancel(token),false);
    db.close();
    const nextDb = open(); t.after(()=>nextDb.close());
    const restored = new DelegationWorkers(nextDb,dataDirectory);
    await assert.rejects(restored.advance(run,ws,{kind:"resume",runId:run.runId},complete,"resume",token),/cancelled/);
    await assert.rejects(restored.advance(run,ws,start(run),complete,"delivery"),/cancelled/);
    const replacement = {...run,runId:"replacement"};
    assert.equal((await restored.advance(replacement,ws,start(replacement),complete)).runId,replacement.runId);
    assert.equal(restored.cancel(token),false);
});

test("native delegated tools pin selected changes, consume exact upstream source, and publish a replacement", async t => {
    const {host,db,mount,git}=fixture(t);
    type Delta={baseCommit:string;headCommit:string};
    type Published=Delta & {artifactId:string;version:number;repoId:string;delegationId:string;publisherId:string};
    const versions:Record<string,Published>={};
    const base=git(mount.projectRoot,"rev-parse","HEAD").trim();
    const runA=runFor("author-a"),runB=runFor("author-b");
    const runB2={...runB,runId:"run-B-2"};
    const wsA=await host.prepare(runA,mount),wsB=await host.prepare(runB,mount);
    type Action = {kind:"file";path:string;content:string}|{kind:"publish";id:string;paths:string[];deps:string[];prior?:Published}|{kind:"adopt";prior:Published};
    async function play(run:DelegatedRun,ws:typeof wsA,actions:Action[]) {
        const fs=workerTools(ws,run,["write_file"]), bound=host.artifactWorkspace(run,ws);
        let next=0;
        await host.advance(run,ws,start(run),{
            async decide() {
                const action=actions[next];
                return !action ? {kind:"complete",answer:"done"} : action.kind==="file" ?
                    {kind:"tool",name:"write_file",input:{path:action.path,content:action.content}} :
                    {kind:"tool",name:action.kind==="adopt" ? "use_artifact_version" : "publish_artifact", input:null};
            },
            async authorize(){return true;},
            async execute(op,signal){
                const action=actions[next++]!;
                if (action.kind==="file") return fs.execute(op,signal);
                db.exec("BEGIN IMMEDIATE");
                try {
                    if (action.kind==="adopt") bound.adopt({operationId:op.id,artifactId:action.prior.artifactId,version:action.prior.version,headCommit:action.prior.headCommit});
                    else {
                        const delta=bound.capture({operationId:op.id,artifactId:action.id,paths:action.paths,predecessors:action.deps,...(action.prior ? {priorVersion:action.prior} : {})});
                        versions[action.id]={...delta,artifactId:action.id,version:1+(action.prior?.version ?? 0),publisherId:run.identityId,delegationId:run.delegationId!,repoId:mount.repositoryId};
                    }
                    db.exec("COMMIT"); return "recorded";
                } catch(err){db.exec("ROLLBACK");throw err;}
            },
        });
    }
    await play(runA,wsA,[{kind:"file",path:"a.txt",content:"one"},{kind:"file",path:"a2.txt",content:"unchanged"},
        {kind:"file",path:"private-note",content:"excluded"},{kind:"publish",id:"A",paths:["a.txt","a2.txt"],deps:[]}]);
    const a1=versions.A!;
    assert.equal(a1.baseCommit,base);
    assert.equal(git(wsA.executionRoot,"show",a1.headCommit+":a.txt"),"one");
    assert.equal(git(wsA.executionRoot,"ls-tree",a1.headCommit,"private-note"),"");
    assert.equal(readFileSync(join(wsA.executionRoot,"private-note"),"utf8"),"excluded");
    await play(runB,wsB,[{kind:"adopt",prior:a1},{kind:"file",path:"b.txt",content:"result"},{kind:"publish",id:"B",paths:["b.txt"],deps:[a1.headCommit]}]);
    assert.equal(versions.B!.baseCommit,a1.headCommit);
    assert.equal(readFileSync(join(wsB.executionRoot,"a.txt"),"utf8"),"one");
    const runA2={...runA,runId:"run-a2"};
    await play(runA2,wsA,[{kind:"file",path:"a.txt",content:"two"},{kind:"publish",id:"A",paths:["a.txt"],prior:a1,deps:[]}]);
    assert.equal(versions.A!.baseCommit,base);
    assert.equal(git(wsA.executionRoot,"show",versions.A!.headCommit+":a2.txt"),"unchanged");
    await play(runB2,wsB,[{kind:"adopt",prior:versions.A!},{kind:"file",path:"b.txt",content:"result-two"},
        {kind:"publish",id:"B",paths:["b.txt"],prior:versions.B!,deps:[versions.A!.headCommit]}]);
    assert.equal(versions.B!.baseCommit,versions.A!.headCommit);
    assert.equal(readFileSync(join(wsB.executionRoot,"a.txt"),"utf8"),"two");
    const nextOwner=runFor("replacement-author"), delegated=await host.prepare(nextOwner,mount), previous=versions.A!;
    await play(nextOwner,delegated,[{kind:"adopt",prior:previous},{kind:"file",path:"a.txt",content:"three"},
        {kind:"publish",id:"A",paths:["a.txt"],prior:previous,deps:[]}]);
    assert.equal(versions.A!.baseCommit,base);
    assert.equal(git(delegated.executionRoot,"show",versions.A!.headCommit+":a2.txt"),"unchanged");
    assert.equal(git(mount.projectRoot,"rev-parse","HEAD").trim(),base);
    assert.equal(git(mount.projectRoot,"status","--porcelain"),"");
});

test("lost catalog transaction leaves an unknown operation and no authority to adopt an orphan Git object", async t => {
    const {host,db,mount,git}=fixture(t);
    const run=runFor("lost-capture"),ws=await host.prepare(run,mount);
    const binding=host.artifactWorkspace(run,ws);
    const base=git(mount.projectRoot,"rev-parse","HEAD").trim();
    writeFileSync(join(ws.executionRoot,"one.txt"),"change");
    let writes=0, orphan="";
    const ports:Omit<SessionPorts,"store">={
        async decide(){return {kind:"tool",name:"publish_artifact",input:{}};},async authorize(){return true;},
        async execute(op){
            writes++;
            db.exec("BEGIN IMMEDIATE");
            try {
                const delta=binding.capture({operationId:op.id,artifactId:"A",paths:["one.txt"],predecessors:[]});
                orphan=delta.headCommit;
                throw new Error("catalog rolled back");
            } finally {db.exec("ROLLBACK");}
        },
    };
    await assert.rejects(host.advance(run,ws,start(run),ports,"publication"),/rolled back/);
    const uncertain=await host.advance(run,ws,start(run),ports,"publication");
    assert.equal(uncertain.position.kind,"unknown"); assert.equal(writes,1);
    const peer=runFor("orphan-reader"),other=await host.prepare(peer,mount),access=host.artifactWorkspace(peer,other);
    await assert.rejects(host.advance(peer,other,start(peer),{
        async decide(){return {kind:"tool",name:"use_artifact_version",input:{}};},async authorize(){return true;},
        async execute(op){
            db.exec("BEGIN IMMEDIATE");
            try {access.adopt({operationId:op.id,artifactId:"A",version:1,headCommit:orphan}); return "unexpected";} finally {db.exec("ROLLBACK");}
        },
    }),/Only a captured version/);
    assert.equal(git(mount.projectRoot,"rev-parse","HEAD").trim(),base);
});

test("uncertain file hints expose only a safe relative path and never content or arguments", async t => {
    const {host,mount}=fixture(t);
    for (const [name,path,expected] of [["write_file","src/result.txt","src/result.txt"],["edit_file",".env",undefined],["apply_patch","src/a",undefined]] as const){
        const run=runFor(name),ws=await host.prepare(run,mount);
        const ports:Omit<SessionPorts,"store">={
            async decide(){return {kind:"tool",name,input:{path,content:"private-description"}};},async authorize(){return true;},
            async execute(){throw new Error("missing receipt");},
        };
        await assert.rejects(host.advance(run,ws,start(run),ports,"wake"),/missing receipt/);
        const cp=await host.advance(run,ws,start(run),ports,"wake");
        assert.deepEqual(host.unknownOperation(run),{revision:cp.revision,operationId:run.runId+":1",tool:name,...(expected?{targetHint:expected}:{})});
    }
});
