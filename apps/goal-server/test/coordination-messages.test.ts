import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { CoordinationMessages } from "../src/runtime/coordination-messages.js";
import { patrolEnvironment } from "../src/runtime/coordination-patrol.js";
import { CoordinationSources } from "../src/runtime/coordination-source.js";

const scope = {environmentId:"env",goalId:"one"};
const directory = {
    listGoals: (id:string) => (id === "env" ? ["one","two"] : id === "other" ? ["private"] : [])
        .map(goalId=>({goalId,maxRequests:5,usedRequests:0})),
    ensureEnvironment: (env:string) => ({supervisorId:env+":supervisor"}),
    listDelegations: (_env:string, goal:string) => (goal === "one" ? ["a","b","c"] : [goal+":worker"])
        .map(workerId=>({workerId,delegationId:workerId+":job"})),
};
const assignment = {...scope,id:"work",kind:"delegation.assigned" as const,targetId:"a",subjectId:"a:job"};
const artifact = {...scope,id:"publish",kind:"artifact.published" as const,subjectId:"api",version:"1"};
const waitFor = {kind:"artifact.published" as const,subjectId:"api",version:"1"};
const noRequests = {listRequests:()=>[]};

test("authenticated external facts and internal instructions have separate authority", () => {
    const db = new DatabaseSync(":memory:");
    try {
        const messages = new CoordinationMessages(db,directory);
        const sources = new CoordinationSources(messages);
        const grant = {...scope,resource:"repo"};
        const ci = {id:"1",kind:"external.ci.failed" as const,subjectId:"build",resource:"repo"};
        sources.connect("github",{verifyAndDecode:source=>source==="signed PR" ? ci : undefined},[grant]);
        sources.connect("buildkite",{verifyAndDecode:source=>source==="trusted job" ? ci : undefined},[grant]);
        messages.subscribe("env","one","a","ci",{kind:"external.ci.failed"});
        assert.throws(()=>sources.receive("github",{source:"supervisor",kind:"delegation.assigned"}));
        sources.receive("github","signed PR");
        sources.receive("github","signed PR");
        sources.receive("buildkite","trusted job");
        assert.deepEqual(messages.pendingWakes("env","one","a").map(e=>e.source),["external:github","external:buildkite"]);
        assert.equal(messages.pendingWakes("env","one","b").length,0);
        assert.equal(messages.inbox("env","two","two:worker").length,0);
        sources.connect("bad-source",{verifyAndDecode:()=>({...ci,resource:"other/repo"})},[grant]);
        assert.throws(()=>sources.receive("bad-source","trusted job"),/not authorized/);
        sources.connect("bad-adapter",{verifyAndDecode:()=>({...ci,role:"supervisor"})},[grant]);
        assert.throws(()=>sources.receive("bad-adapter","trusted job"),/invalid/);
        sources.disconnect("github");
        assert.throws(()=>sources.receive("github","signed PR"),/disconnected/);
        assert.throws(()=>messages.dispatch("a",assignment),/authorized/);
        assert.throws(()=>messages.dispatch("other:supervisor",assignment),/authorized/);
        messages.dispatch("env:supervisor",assignment);
        assert.throws(()=>messages.dispatch("env:supervisor",{...assignment,targetId:"b",subjectId:"b:job"}),/different content/);
        messages.dispatch("a",{...scope,id:"feedback",kind:"worker.report",targetId:"env:supervisor",subjectId:"a:job"});
        assert.equal(messages.pendingWakes("env","one","env:supervisor").at(-1)?.subjectId,"a:job");
        assert.throws(()=>messages.inbox("env","one","two:worker"),/authorized/);
    } finally { db.close(); }
});

test("publication before subscription, targeted invitations, paused inbox and restart", () => {
    const dir = mkdtempSync(join(tmpdir(),"lazygoal-inbox-"));
    let db = new DatabaseSync(join(dir,"state.db"));
    try {
        let messages = new CoordinationMessages(db,directory);
        messages.publishCatalog(artifact);
        messages.running("env","one","b","run-B");
        assert.equal(messages.wait("env","one","b","run-B",waitFor,"a")?.subjectId,"api");
        assert.equal(messages.wait("env","one","b","run-B",waitFor,"a")?.version,"1");
        assert.equal(messages.pendingWakes("env","one","b").length,1);
        assert.equal(messages.pendingWakes("env","one","c").length,0);
        messages.pause("env","one","c");
        messages.publishCatalog({...scope,id:"invite",kind:"request.invited",subjectId:"fix",targetId:"c"});
        assert.equal(messages.pendingWakes("env","one","c").length,0);
        assert.equal(messages.inbox("env","one","c").at(-1)?.kind,"request.invited");
        const invite = {...scope,id:"invite-a",kind:"request.invited" as const,subjectId:"work-a",targetId:"a"};
        messages.publishCatalog(invite);
        db.close(); db=new DatabaseSync(join(dir,"state.db"));
        messages=new CoordinationMessages(db,directory);
        assert.equal(messages.progress("env","one","b").runId,"run-B");
        assert.equal(messages.progress("env","one","c").state,"paused");
        messages.publishCatalog(invite);
        assert.equal(messages.pendingWakes("env","one","a").length,1);
        const [wake] = messages.pendingWakes("env","one","b");
        assert.ok(wake);
        messages.ackWake("env","one","b",wake.deliveryId);
        messages.publishCatalog(artifact);
        messages.subscribe("env","one","b","same",waitFor);
        assert.equal(messages.pendingWakes("env","one","b").length,0);
    } finally { db.close(); rmSync(dir,{recursive:true,force:true}); }
});

test("idle is distinct from dependency waiting; sleeping environments incur no model requests", async () => {
    const db=new DatabaseSync(":memory:");
    try {
        const messages=new CoordinationMessages(db,directory);
        let calls=0;
        const decide=()=>{calls++;};
        for(let i=0;i<3;i++) await patrolEnvironment("env",directory,noRequests,messages,decide);
        assert.equal(calls,0);
        messages.running("env","one","a","run-a");
        messages.running("env","one","b","run-b");
        messages.wait("env","one","a","run-a",waitFor,"b");
        messages.wait("env","one","b","run-b",{subjectId:"other"},"a");
        assert.equal(messages.idle("env","one","b","run-b","0",()=>false),false);
        const findings=await patrolEnvironment("env",directory,{
            listRequests:(_env,goal)=>goal==="one" ? [{requestId:"r",state:"invited",invitedWorkerId:"c"}] : [],
        },messages,decide);
        assert.deepEqual(findings,[{kind:"invited",goalId:"one",requestId:"r"},{kind:"wait-cycle",goalId:"one",workerIds:["a","b"]}]);
        assert.equal(calls,1);
        messages.running("env","one","a","run-a");
        assert.equal(messages.idle("env","one","a","run-a","0",()=>true),false);
        assert.equal(messages.idle("env","one","a","run-a","0",()=>false),true);
        assert.equal(messages.inbox("env","two","two:worker").at(-1)?.kind,"worker.idle");
        assert.equal(messages.inbox("other","private","private:worker").length,0);
        assert.equal(messages.pendingWakes("env","two","two:worker").length,0);
    } finally { db.close(); }
});

test("peer triggers do not grant roles, force claims, or leak across Goal boundaries", () => {
    const db=new DatabaseSync(":memory:");
    try {
        const messages=new CoordinationMessages(db,directory);
        messages.notice("a",{...scope,id:"peer-1",subjectId:"api",text:"Can you check the build?",targetId:"b"});
        messages.notice("a",{...scope,id:"peer-1",subjectId:"api",text:"Can you check the build?",targetId:"b"});
        assert.deepEqual(messages.pendingWakes("env","one","b").map(w=>w.kind),["peer.notice"]);
        assert.equal(messages.progress("env","one","b").state,"idle");
        messages.notice("a",{...scope,id:"broad-1",subjectId:"api",text:"For your information"});
        assert.equal(messages.inbox("env","one","c").length,1);
        const first=messages.inboxPage("env","one","b",{limit:1});
        assert.equal(first.events.length,1);assert.equal(first.more,true);
        const last=messages.inboxPage("env","one","b",{limit:1,after:first.cursor});
        assert.equal(last.more,false);assert.equal(last.events[0]?.text,"For your information");
        assert.throws(()=>messages.inboxPage("env","one","b",{limit:-1}));

        assert.equal(messages.pendingWakes("env","one","c").length,0);
        assert.throws(()=>messages.notice("a",{...scope,id:"outside",subjectId:"api",targetId:"two:worker"}));
    } finally {db.close();}
});
