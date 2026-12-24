import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import type { Decision, SessionPorts } from "../../../packages/agent-execution/src/index.js";
import { AssistantInbox } from "../src/assistant/inbox.js";
import { EnvironmentRoles } from "../src/coordination/roles.js";
import { EnvironmentDispatch } from "../src/coordination/dispatch.js";
import { createProductionWorkerPorts } from "../src/coordination/production-worker.js";
import { createDeliveryTools } from "../src/runtime/index.js";

function sequence(steps: Decision[]): SessionPorts["decide"] {
    return async cp => {
        const denied = cp.history.find(entry => entry.kind === "denied");
        assert.equal(denied, undefined, "An authorized fixture tool was denied");
        const tools = cp.history.filter(entry => entry.kind === "tool");
        return steps[tools.length] ?? { kind: "complete", answer: "Observed the requested result." };
    };
}

// Only the model decisions and the explicitly granted criterion checker are fixtures. There
// is no test tool that writes files, publishes commits, accepts the Goal, or signals the verifier.
test("a native writer publishes its own changed file and an independent native Worker submits evidence for Supervisor adjudication", async t => {
    const dir = mkdtempSync(join(tmpdir(), "goal-delivery-chain-"));
    const repo = join(dir, "project");
    mkdirSync(repo);
    const git = (...args: string[]) => execFileSync("git", ["-c","user.name=Fixture", "-c","user.email=fixture@localhost", "-C", repo, ...args], { encoding: "utf8" }).trim();
    git("init", "-q", "-b", "main"); writeFileSync(join(repo, "README"), "original\n");
    git("add", "README"); git("commit", "-qm", "Initial project");
    const original = git("rev-parse", "HEAD");
    const db = new DatabaseSync(join(dir, "project.sqlite"));
    t.after(() => { db.close(); rmSync(dir,{recursive:true,force:true}); });
    const roles = new EnvironmentRoles(db);
    const scope = {environmentId:"app",goalId:"release"};
    const host = new EnvironmentDispatch(db, roles, dir, (env, goal, id) => {
        const mount = host.workers.repository(env,goal,id);
        if (!mount || env!==scope.environmentId || goal!==scope.goalId || id!=="app") throw new Error("Unregistered repository");
        return mount;
    });
    const {delegation,supervisor} = host.submit({...scope,objective:"Deliver the version file",acceptanceCriteria:["version is 2"],maxRequests:16});
    const mount = {projectRoot:repo,repositoryId:"app"}, model = "fixture";
    const ref = {artifactId:"version",version:1};
    const write = sequence([
        {kind:"tool",name:"declare_artifact",input:{artifactId:"version",description:"Published version file"}},
        {kind:"tool",name:"write_file",input:{path:"VERSION",content:"2\n"}},
        {kind:"tool",name:"publish_artifact",input:{artifactId:"version",paths:["VERSION"],dependsOn:[]}},
    ]);
    const writer = await host.runWorker({...scope,mount,model,delegationId:delegation.delegationId,ports: async ({run,workspace,toolDescriptions}) => ({
        ...await createProductionWorkerPorts({coordinationModel:async()=>({model,decide:write}),coordinationWorkerToolNames:async()=>["write_file"]},run,workspace,toolDescriptions),
        canWriteArtifact:async()=>true,
    })});
    assert.equal(writer?.position.kind,"completed",JSON.stringify(writer?.position));
    assert.ok(writer?.history.some(entry => entry.kind === "input" && entry.text.includes("version is 2")));
    const version = host.catalog.getVersion(scope.environmentId,scope.goalId,ref);
    assert.ok(version,JSON.stringify(writer?.history));
    assert.equal(version.publisherId,delegation.workerId); assert.equal(version.baseCommit,original);
    assert.equal(git("show",version.headCommit+":VERSION"),"2");
    const firstSupervisor = roles.beginRun({...scope,role:"supervisor"});
    assert.equal(host.delivery.integrate(firstSupervisor.runId,ref).status,"integrated");
    const verifier = roles.createDelegation({...scope,supervisorId:supervisor.supervisorId,responsibility:"Check the integrated version"});
    const review = host.delivery.assignReview(firstSupervisor.runId,verifier.delegationId,[ref]);
    roles.finishRun(firstSupervisor.runId);
    const verified = await host.runWorker({...scope,mount,model,delegationId:verifier.delegationId,ports:async ({run,workspace,toolDescriptions}) => {
        const delivery = createDeliveryTools({delivery:host.delivery,runId:run.runId,role:run.role,verify:async (id,dirs,criteria) => {
            assert.equal(id,review.verifierRunId);
            const checkRoot = dirs.app; assert.ok(checkRoot); assert.notEqual(checkRoot,workspace.executionRoot);
            const version = readFileSync(join(checkRoot,"VERSION"),"utf8");
            return [{criterion:criteria[0]!,passed:version==="2\n",evidence:"Read VERSION from the independent checkout: "+version.trim()}];
        }});
        const verify: SessionPorts["decide"] = async (cp, signal) => {
            assert.ok(cp.history.some(entry => entry.kind === "input" && entry.text.includes(review.reviewId)),
                "A real delivery.review notification must be in the verifier's new Run");
            return sequence([{kind:"tool",name:"verify_candidate",input:{reviewId:review.reviewId}}])(cp,signal);
        };
        return createProductionWorkerPorts({coordinationModel:async()=>({model,decide:verify}),coordinationWorkerToolNames:async()=>[]},run,workspace,toolDescriptions,[delivery]);
    }});
    assert.equal(verified?.runId,review.verifierRunId);
    assert.equal(verified?.position.kind,"completed",JSON.stringify(verified?.position));
    assert.equal(host.status(scope.environmentId,scope.goalId).state,"pending");
    const decide: SessionPorts["decide"] = async (cp, signal) => {
        assert.ok(cp.history.some(entry => entry.kind === "input" &&
            entry.text.includes("delivery.evidence") && entry.text.includes(review.reviewId)),
            "The supervisor must receive a matching evidence event before deciding");
        return sequence([{kind:"tool",name:"read_review",input:{reviewId:review.reviewId}},
            {kind:"tool",name:"decide_review",input:{reviewId:review.reviewId,decision:"accept"}}])(cp,signal);
    };
    await host.patrolProject(scope.environmentId,{coordinationModel:async()=>({model,decide})},new AssistantInbox(db,roles));
    assert.equal(host.status(scope.environmentId,scope.goalId).state,"accepted");
    assert.equal(host.messages.pendingWakes(scope.environmentId,scope.goalId,supervisor.supervisorId).length,0);
    assert.equal(git("rev-parse","refs/heads/main"),original); assert.equal(git("status","--porcelain"),"");
});
