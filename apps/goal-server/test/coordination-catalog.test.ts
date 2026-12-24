import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import test from "node:test";
import type { Data } from "../../../packages/agent-execution/src/index.js";
import {GoalCatalog,type CatalogEvent} from "../src/coordination/catalog.js";
import {createCatalogTools,type CatalogWorkspace} from "../src/coordination/catalog-tools.js";

const env = "environment-1", goal = "goal-1";
const scope = (workerId: string) => ({environmentId:env,goalId:goal,workerId,delegationId:"d-"+workerId});
const peers = ["A","B","C"].map(workerId=>({workerId,delegationId:"d-"+workerId,responsibility:"Role "+workerId}));
const roles = {listDelegations:(e:string,g:string) => e === env && g === goal ? peers : []};
const op = (id:string,name:string,input:Data) => ({id,name,input});
const ref = {artifactId:"API",version:1};
const publishInput=(artifactId:string,path:string,dependsOn:Data[]=[]) => ({artifactId,paths:[path],dependsOn});
const mounted: CatalogWorkspace = {repoId:"backend",capture:({operationId,predecessors})=>({
    baseCommit:predecessors[0]??"a".repeat(40),headCommit:(operationId==="A:3"?"d":operationId==="B:2"?"c":"b").repeat(40)
}),adopt:()=>{}};

const fixture = () => {
    const db = new DatabaseSync(":memory:");
    const catalog = new GoalCatalog(db);
    const tools = (id:string) => createCatalogTools(catalog,roles,scope(id),undefined,mounted);
    return {db,catalog,A:tools("A"),B:tools("B"),C:tools("C")};
};
test("a peer consumes a published but unintegrated commit and keeps its exact dependency after replacement",() => {
    const {db,catalog,A,B} = fixture();
    try {
        assert.equal((B.execute(op("B:peers","list_workers",{})) as typeof peers)[0]?.responsibility,"Role A");
        A.execute(op("A:1","declare_artifact",{artifactId:"API",description:"Backend contract"}));
        assert.equal((B.execute(op("B:decl","list_artifacts",{})) as unknown[]).length,1);
        assert.deepEqual(B.execute(op("B:versions","list_artifacts",{artifactId:"API"})),[]);
        A.execute(op("A:2","publish_artifact",publishInput("API","api.ts")));
        B.execute(op("B:1","declare_artifact",{artifactId:"caller",description:"API client"}));
        B.execute(op("B:2","publish_artifact",publishInput("caller","caller.ts",[ref])));
        A.execute(op("A:3","publish_artifact",publishInput("API","api.ts")));
        assert.deepEqual(catalog.latestVersion(env,goal,"caller"),{
            artifactId:"caller",version:1,publisherId:"B",delegationId:"d-B",baseCommit:"b".repeat(40),
            headCommit:"c".repeat(40),repoId:"backend",dependsOn:[ref]});
        assert.equal(catalog.latestVersion(env,goal,"API")?.version,2);
        assert.equal(catalog.getVersion("other",goal,ref),undefined);
        assert.equal(catalog.getVersion(env,"other",ref),undefined);
        assert.throws(()=>B.execute(op("steal","publish_artifact",publishInput("API","api.ts"))),/declaring Worker/);
        assert.throws(()=>B.execute(op("missing","publish_artifact",publishInput("caller","caller.ts",[{...ref,version:3}]))),/not been published/);
        assert.equal(catalog.listVersions(env,goal,"caller").length,1);
    } finally {db.close();}
});
test("a refused or released invitation reopens without allowing late replies to replace the owner",() => {
    const {db,catalog,A,B,C} = fixture();
    try {
        for(const requestId of ["refused","released","terminated"]) {
            A.execute(op("create:"+requestId,"request_artifact",{requestId,description:"Please review",invitedWorkerId:"B"}));
            assert.throws(()=>C.execute(op("early:"+requestId,"claim_request",{requestId,revision:1})),/cannot be claimed/);
        }
        B.execute(op("no","decline_invitation",{requestId:"refused",revision:1}));
        catalog.releaseInvitation(scope("A"),"released",1);
        assert.equal(catalog.releaseTerminatedWorker(scope("A"),"B"),1);
        for(const requestId of ["refused","released","terminated"]) {
            C.execute(op("take:"+requestId,"claim_request",{requestId,revision:2}));
            assert.throws(()=>B.execute(op("late:"+requestId,"claim_request",{requestId,revision:1})),/cannot be claimed/);
            assert.throws(()=>catalog.releaseInvitation(scope("A"),requestId,1),/not current/);
        }
        assert.ok(catalog.listRequests(env,goal).every(r=>r.revision===3 && r.state==="claimed" && r.ownerId==="C"));
        const events: CatalogEvent[] = [];
        catalog.flushEvents(e=>events.push(e));
        assert.deepEqual(events.map(e=>e.kind),[
            ...Array(3).fill("request.invited"), ...Array(3).fill("request.reopened"),...Array(3).fill("request.claimed")]);
        assert.ok(events.slice(0,3).every(e=>e.targetId==="B"));
    } finally {db.close();}
});
test("tool arguments cannot supply the caller or another Goal; retired delegations cannot read receipts",() => {
    const {db,catalog,A} = fixture();
    try {
        const serve = op("A:1","request_artifact",{requestId:"r",description:"Service"});
        A.execute(serve);
        assert.throws(()=>A.execute(op("forged","claim_request",{requestId:"r",revision:1,workerId:"C"})),/Invalid catalog/);
        assert.throws(()=>A.execute(op("foreign","request_artifact",{requestId:"s",description:"Test",invitedWorkerId:"foreign"})),/peer in this Goal/);
        const revoked = createCatalogTools(catalog,{listDelegations:()=>[]},scope("A"));
        assert.throws(()=>revoked.receipt(serve),/does not hold/);
        assert.throws(()=>revoked.execute(serve),/does not hold/);
        const cross = createCatalogTools(catalog,roles,{...scope("A"),goalId:"another"});
        assert.throws(()=>cross.execute(op("r","list_artifacts",{})),/does not hold/);
    } finally {db.close();}
});
test("committed versions and operation receipts survive a restart and redeliver one stable event identity",() => {
    const dir = mkdtempSync(join(tmpdir(),"catalog-restart-"));
    const path=join(dir,"catalog.sqlite");
    const publish=op("A:publish","publish_artifact",publishInput("API","api.ts"));
    const events:CatalogEvent[]=[];
    let db = new DatabaseSync(path);
    try {
        let catalog = new GoalCatalog(db);
        let tools = createCatalogTools(catalog,roles,scope("A"),e=> {
            events.push(e);
            if(e.kind==="artifact.published") throw new Error("Interrupted delivery");
        },mounted);
        tools.execute(op("A:declare","declare_artifact",{artifactId:"API",description:"Contract"}));
        assert.throws(()=>tools.execute(publish),/Interrupted delivery/);
        db.close();
        db = new DatabaseSync(path);
        catalog = new GoalCatalog(db);
        tools = createCatalogTools(catalog,roles,scope("A"),e=>events.push(e),mounted);
        const saved=tools.receipt(publish);
        assert.deepEqual(tools.execute(publish),saved?.output);
        assert.equal(catalog.listVersions(env,goal,"API").length,1);
        assert.equal(events.length,3);
        assert.deepEqual(events[1],events[2]);
        assert.throws(()=>tools.execute({...publish,input:publishInput("API","other.ts")}),/identity conflict/);
    } finally {db.close();rmSync(dir,{recursive:true,force:true});}
});
test("independent Worker processes race for one durable public request", async () => {
    const dir=mkdtempSync(join(tmpdir(),"catalog-race-"));
    const path=join(dir,"shared.sqlite");
    const db = new DatabaseSync(path);
    const children: ReturnType<typeof spawn>[] = [];
    try {
        const catalog=new GoalCatalog(db);
        createCatalogTools(catalog,roles,scope("A")).execute(op("a","request_artifact",{requestId:"work",description:"Build caller"}));
        const script = `
            import { DatabaseSync } from "node:sqlite";
            import { GoalCatalog } from ${JSON.stringify(new URL("../src/coordination/catalog.ts",import.meta.url).href)};
            const [path,workerId] = process.argv.slice(1);
            const db = new DatabaseSync(path); db.exec("PRAGMA busy_timeout=5000");
            const catalog = new GoalCatalog(db);
            console.log("ready");
            process.stdin.once("data",()=> {
                try {
                    const scope = {environmentId:"environment-1",goalId:"goal-1",workerId,delegationId:"d-"+workerId};
                    catalog.claim(scope,"work",1); process.exitCode=0;
                } catch(error) {
                    if (!String(error).includes("cannot be claimed")) throw error;
                    process.exitCode=2;
                } finally { db.close(); process.stdin.destroy(); }
            });
        `;
        const entries = ["B","C"].map(id=>{
            const child=spawn(process.execPath,["--import","tsx","--input-type=module","-e",script,path,id],{stdio:["pipe","pipe","inherit"]});
            children.push(child);
            return {child,ready:once(child.stdout,"data"),exited:once(child,"exit")};
        });
        await Promise.all(entries.map(async ({ready,exited})=> {
            const first=await Promise.race([ready.then(data=>String(data[0]).trim()),exited.then(code=>"exited:"+code)]);
            assert.equal(first,"ready");
        }));
        for(const {child} of entries) child.stdin.end("claim");
        const exitCodes=(await Promise.all(entries.map(e=>e.exited))).map(([code])=>code).sort();
        assert.deepEqual(exitCodes,[0,2]);
        const requests=catalog.listRequests(env,goal);
        assert.equal(requests[0]?.state,"claimed");
        assert.equal(requests[0]?.revision,2);
        const events:CatalogEvent[]=[];
        catalog.flushEvents(e=>events.push(e));
        assert.deepEqual(events.map(e=>e.kind),["request.open","request.claimed"]);
    } finally {
        for(const child of children) if(child.exitCode===null) child.kill();
        db.close();rmSync(dir,{recursive:true,force:true});
    }
});

test("model publication may only capture selected files from an authorized worktree, never choose Git provenance",()=>{
    const {db,catalog,A}=fixture();
    try {
        const calls: string[]=[];
        const tools=createCatalogTools(catalog,roles,scope("A"),undefined,{...mounted,capture:d=>{
            calls.push(d.paths.join(","));return mounted.capture(d);},adopt:d=>{calls.push("base:"+d.headCommit);}});
        A.execute(op("decl","declare_artifact",{artifactId:"API",description:"Test"}));
        const request=publishInput("API","api.ts");
        const target=op("write","publish_artifact",request);
        for (const field of ["repoId","headCommit","baseCommit","workerId"]) {
            assert.throws(()=>tools.execute({...target,input:{...request,[field]:"a".repeat(40)}}),/Invalid catalog/);
        }
        for (const path of ["/repo/file","../repo/file",".git/config","x/../y",""]) {
            assert.throws(()=>tools.execute({...target,input:{...request,paths:[path]}}),/relative worktree/);
        }
        const unmounted=createCatalogTools(catalog,roles,scope("A"));
        assert.ok(!unmounted.names.includes("publish_artifact"));
        assert.throws(()=>unmounted.execute(target),/No authorized worktree/);
        assert.throws(()=>tools.execute({...target,input:{...request,dependsOn:[{artifactId:"missing",version:1}]}}),/not been published/);
        assert.equal(catalog.latestVersion(env,goal,"API"),undefined);
        assert.deepEqual(calls,[]);
        tools.execute(target);
        assert.deepEqual(tools.execute(target),tools.receipt(target)?.output);
        const use=op("use","use_artifact_version",ref);
        assert.throws(()=>tools.execute({...use,input:{...ref,headCommit:"b".repeat(40)}}),/Invalid catalog/);
        const other=createCatalogTools(catalog,roles,scope("C"),undefined,{...mounted,repoId:"other",adopt:()=>assert.fail()});
        assert.throws(()=>other.execute(use),/mounted repository/);
        tools.execute(use);tools.execute(use);
        assert.deepEqual(calls,["api.ts","base:"+"b".repeat(40)]);
    } finally {db.close();}
});
