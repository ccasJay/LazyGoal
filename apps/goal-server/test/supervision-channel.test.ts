import {realpathSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {TaskState} from "@a2a-js/sdk";
import {SupervisionDatabase} from "../src/supervision/database";
import {openRoleChannel} from "../src/supervision/role-channel";
import type {RoleWork,RoleExecutor,WorkResult} from "../src/supervision/work-contract";

test("concurrent A2A deliveries, lost response and handler restart reuse one task without claiming an unobserved stop",async t=>{
    const dir=await mkdtemp(join(realpathSync(tmpdir()),"lg-channel-"));t.after(()=>rm(dir,{recursive:true,force:true}));
    const db=new SupervisionDatabase(dir);t.after(()=>db.close());
    const done=Promise.withResolvers<WorkResult>();let count=0;
    const run:RoleExecutor=async()=>{count++;return {done:done.promise,async interrupt(){done.resolve("interrupted");}};};
    const work:RoleWork={identity:{environmentId:"environment-A",role:"worker",goalId:"G",delegationId:"D",attemptId:"A",generation:"1"},
        prompt:"Inspect the current state.",connectionId:"connection",modelId:"model",revision:1,cwd:dir};
    const open=()=>openRoleChannel(db,"environment-A","worker",run);
    const c=await open();t.after(()=>c.close());
    const [a,b]=await Promise.all([c.submit("dispatch",work),c.submit("dispatch",work)]);
    assert.equal(a.id,b.id);assert.equal(count,1);
    await assert.rejects(c.submit("dispatch",{...work,prompt:"different"}));
    const c2=await open();t.after(()=>c2.close());
    assert.equal((await c2.submit("dispatch",work)).id,a.id);
    await assert.rejects(c2.cancel(a.id));
    assert.equal((await c2.get(a.id)).status?.state,TaskState.TASK_STATE_WORKING);
    const other=await openRoleChannel(db,"environment-B","worker",run);t.after(()=>other.close());
    await assert.rejects(other.get(a.id));
    await c.cancel(a.id);
    for(let i=0;i<40 && (await c.get(a.id)).status?.state!==TaskState.TASK_STATE_CANCELED;i++)await delay(20);
    assert.equal((await c2.get(a.id)).status?.state,TaskState.TASK_STATE_CANCELED);
    assert.equal(count,1);
});
