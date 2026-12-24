import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { GoalCatalog, type CatalogEvent } from "../src/coordination/catalog.js";
import { createCatalogTools } from "../src/coordination/catalog-tools.js";
import { EnvironmentRoles } from "../src/coordination/roles.js";
import { createSupervisorTools } from "../src/coordination/supervisor-tools.js";
import type { Data, Operation } from "../../../packages/agent-execution/src/index.js";

const op = (id:string,name:string,input:Data):Operation => ({id,name,input});
function setup() {
    const db = new DatabaseSync(":memory:");
    const roles = new EnvironmentRoles(db);
    const {delegation,goal} = roles.openGoal({environmentId:"env",objective:"Verify login",acceptanceCriteria:["Returns 200"],maxRequests:10});
    const run = roles.beginRun({environmentId:"env",goalId:goal.goalId,role:"supervisor"});
    const catalog = new GoalCatalog(db);
    const sent:CatalogEvent[] = [];
    db.exec("CREATE TABLE deliveries(id TEXT PRIMARY KEY) STRICT");
    const ports={db,roles,catalog,runId:run.runId,assign:(d:{delegationId:string})=>{
        db.prepare("INSERT INTO deliveries VALUES (?)").run(d.delegationId);
        return d.delegationId;
    },publishCatalog:(e:CatalogEvent)=>{sent.push(e);}};
    return {db,roles,goal,run,catalog,delegation,ports};
}
test("Supervisor dispatch is atomic and replaying a receipt never recruits a second Worker",async () => {
    const {db,roles,ports,goal,run,delegation} = setup();
    try {
        const tools = createSupervisorTools(ports);
        const create = op("one","delegate_worker",{responsibility:"Check cache"});
        const visible=createSupervisorTools({...ports,workerStatus:()=>({runId:"worker-run",generation:"1",state:"running"})});
        const workers=await visible.execute(op("inspect","list_workers",{})) as {execution:{runId:string;generation:string}}[];
        assert.deepEqual(workers[0]?.execution,{runId:"worker-run",generation:"1",state:"running"});
        const created=await tools.execute(create);
        assert.deepEqual(await tools.execute(create),created);
        assert.deepEqual(tools.receipt(create)?.output,created);
        const assigned=roles.listDelegations("env",goal.goalId);
        assert.equal(assigned.length,2);
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM deliveries").get()?.n,1);
        await assert.rejects(tools.execute({...create,input:{responsibility:"Different work"}}),/identity conflict/);
        await assert.rejects(tools.execute(op("other","delegate_worker",{responsibility:"Cross Goal",goalId:"foreign"})),/arguments/);
        const broken=createSupervisorTools({...ports,assign:()=>{throw new Error("Notification rejected");}});
        await assert.rejects(broken.execute(op("two","delegate_worker",{responsibility:"Third Worker"})),/Notification rejected/);
        assert.equal(roles.listDelegations("env",goal.goalId).length,2);
        assert.equal(broken.receipt(op("two","delegate_worker",{responsibility:"Third Worker"})),undefined);
        const worker=roles.beginRun({...delegation,role:"worker"});
        assert.throws(()=>createSupervisorTools({...ports,runId:worker.runId}),/current environment Supervisor/);
        roles.finishRun(run.runId);
        await assert.rejects(tools.execute(op("off","get_goal",{})),/current environment Supervisor/);
    } finally { db.close(); }
});
test("reassignment preserves historical publishers and changes only the matching current owner and version",async () => {
    const {db,roles,ports,catalog,delegation,goal} = setup();
    try {
        const tools=createSupervisorTools(ports);
        const other=await tools.execute(op("hire","delegate_worker",{responsibility:"Repair the client"})) as {delegationId:string};
        const next=roles.getDelegation("env",goal.goalId,other.delegationId);
        const mount={repoId:"repo",capture:()=>({baseCommit:"a".repeat(40),headCommit:"b".repeat(40)}),adopt:()=>{}};
        const previousTools=createCatalogTools(catalog,roles,delegation,undefined,mount);
        const nextTools=createCatalogTools(catalog,roles,next,undefined,{...mount,capture:()=>({baseCommit:"a".repeat(40),headCommit:"c".repeat(40)})});
        const input={artifactId:"client",paths:["client.ts"],dependsOn:[]};
        previousTools.execute(op("decl","declare_artifact",{artifactId:"client",description:"Client"}));
        previousTools.execute(op("v1","publish_artifact",input));
        const transfer={artifactId:"client",previousDelegationId:delegation.delegationId,nextDelegationId:next.delegationId,currentVersion:1};
        await assert.rejects(tools.execute(op("old","reassign_artifact",{...transfer,currentVersion:0})),/version changed/);
        await tools.execute(op("now","reassign_artifact",transfer));
        assert.equal(catalog.getArtifact("env",goal.goalId,"client")?.delegationId,next.delegationId);
        nextTools.execute(op("v2","publish_artifact",input));
        assert.deepEqual(catalog.listVersions("env",goal.goalId,"client").map(v=>v.delegationId),[delegation.delegationId,next.delegationId]);
        assert.throws(()=>previousTools.execute(op("v3","publish_artifact",input)),/declaring Worker/);
        const rq=op("invite","request_artifact",{requestId:"review",description:"Independent audit",invitedWorkerId:next.workerId});
        previousTools.execute(rq);
        await tools.execute(op("retire","retire_delegation",{delegationId:next.delegationId}));
        assert.equal(catalog.listRequests("env",goal.goalId)[0]?.state,"open");
        assert.throws(()=>nextTools.execute(op("retired","list_workers",{})),/does not hold/);
    } finally { db.close(); }
});
test("uncommitted catalog messages cannot escape a rolled back host transaction",() => {
    const {db,ports,catalog,roles,delegation,goal} = setup();
    try {
        const sent:CatalogEvent[]=[];
        const tools=createCatalogTools(catalog,roles,delegation,e=>sent.push(e));
        db.exec("BEGIN IMMEDIATE");
        tools.execute(op("temp","request_artifact",{requestId:"t",description:"Uncommitted"}));
        db.exec("ROLLBACK");
        catalog.flushEvents(ports.publishCatalog);
        assert.equal(sent.length,0);
        assert.deepEqual(catalog.listRequests("env",goal.goalId),[]);
    } finally {db.close();}
});
test("a Supervisor delegates via the Inbox and requests a decision without granting its own budget",async () => {
    const { AssistantInbox } = await import("../src/assistant/inbox.js");
    const { CoordinationMessages } = await import("../src/runtime/coordination-messages.js");
    const { db, roles, goal, run, ports } = setup();
    try {
        const inbox = new AssistantInbox(db,roles);
        const messages = new CoordinationMessages(db,roles);
        const tools = createSupervisorTools({...ports,inbox,
            assign:d=>messages.dispatch(run.identityId,{environmentId:"env",goalId:goal.goalId,id:"assign:"+d.delegationId,
                kind:"delegation.assigned",subjectId:d.delegationId,targetId:d.workerId})});
        const create = op("delegate","delegate_worker",{responsibility:"Judge a clean candidate"});
        const delegation = await tools.execute(create) as {delegationId:string;workerId:string};
        assert.deepEqual(await tools.execute(create),delegation);
        assert.equal(messages.pendingWakes("env",goal.goalId,delegation.workerId).length,1);
        const decision = op("decision","request_user_decision",{delegationId:delegation.delegationId,
            impact:"The current check needs one more request",proposal:{kind:"budget",additionalRequests:1}});
        await tools.execute(decision);
        assert.ok(tools.receipt(decision));
        assert.equal(inbox.list("env",goal.goalId).length,1);
        assert.equal(roles.getGoal("env",goal.goalId).maxRequests,10);
        assert.equal(roles.getGoal("env",goal.goalId).blocked,true);
        await assert.rejects(tools.execute(op("bypass","delegate_worker",{responsibility:"Keep running"})),/awaiting/);
    } finally {db.close();}
});
