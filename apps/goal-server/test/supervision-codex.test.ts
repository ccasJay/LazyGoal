import {realpathSync} from "node:fs";
import assert from "node:assert/strict";
import {test} from "node:test";
import {responsesFixture} from "./helpers/supervision-responses";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {packageCodex} from "../scripts/package-codex";
import {CodexRoles,type RoleCall} from "../src/supervision/codex/roles";

test("one pinned App Server routes overlapping restricted and persistent threads to their own Responses connections", {timeout:60000},async t=>{
    const home=await mkdtemp(join(realpathSync(tmpdir()),"lg-codex-"));t.after(()=>rm(home,{recursive:true,force:true}));
    const packaged=join(home,"packaged");await packageCodex(packaged);
    const calls:RoleCall[]=[];const {endpoints,received,overlap}=await responsesFixture(t);
    const engine=await CodexRoles.launch({binary:join(packaged,"codex/bin/codex"),home:join(home,"engine"),environmentId:"env",connections:endpoints,models:["gpt-5.4","gpt-5.3-codex"],call:async x=>{
        calls.push(x);return "current";
    }});t.after(()=>engine.close());
    const roles=["assistant","supervisor","worker","verifier"] as const;
    const results=await Promise.all(roles.map(async(role,i)=>{
        const cwd=join(home,"work-"+i);await mkdir(cwd);
        const c=endpoints[i%2]!;
        const run=await engine.start({identity:{environmentId:"env",role,goalId:"goal",delegationId:role==="worker"?"worker":null,attemptId:"a"+i,generation:"g"+i},
            connectionId:c.id,revision:1,modelId:i%2?"gpt-5.3-codex":"gpt-5.4",cwd,prompt:"Use show_status once, then finish.",
            tools:[{type:"function",name:"show_status",description:"Read authorized state",inputSchema:{type:"object",properties:{},additionalProperties:false}}]});
        assert.equal(await run.done,"completed");return run;
    }));
    assert.equal(new Set(results.map(r=>r.threadId)).size,4);
    assert.equal(calls.length,4);assert.ok(overlap()>=2);
    for(const [i,role] of roles.entries()){
        const c=endpoints[i%2]!;const callback=calls.find(x=>x.threadId===results[i]!.threadId);
        assert.equal(callback?.identity.role,role);assert.equal(callback?.connectionId,c.id);
        assert.equal(callback?.turnId,results[i]!.turnId);
    }
    for(const [i,role] of roles.entries()){
        const requests=received.filter(x=>x.thread===results[i]!.threadId);
        assert.equal(requests.length,2);
        if(role!=="worker")for(const req of requests)assert.deepEqual(req.tools,["show_status"]);
        else for(const req of requests){
            assert.ok(req.tools.includes("exec_command"));
            assert.ok(req.tools.every(x=>["exec_command","apply_patch","write_stdin","view_image","show_status"].includes(x)));
        }
    }
    for(const row of received){assert.equal(row.auth,"Bearer private-"+row.provider);assert.equal(row.model,row.provider==="one"?"gpt-5.4":"gpt-5.3-codex");}
    assert.ok(received.some(x=>x.tools.includes("show_status") && x.tools.length===1));
});
