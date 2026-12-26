import {realpathSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {TaskState} from "@a2a-js/sdk";
import {createDesktopHttpServer} from "../src/desktop-http";
import {packageCodex} from "../scripts/package-codex";
import type {SupervisionSnapshot} from "../../../packages/web-contracts/src/wire";
import {responsesFixture} from "./helpers/supervision-responses";

test("Desktop registers role bindings; actual A2A and packaged Codex share durable task, private worktree and role receipts across restart", {timeout:60000},async t=>{
    const home=await mkdtemp(join(realpathSync(tmpdir()),"lg-combined-"));t.after(()=>rm(home,{recursive:true,force:true}));
    const root=join(home,"repo");await mkdir(root);
    const git=(...args:string[])=>execFileSync("git",args,{stdio:"pipe"});
    git("init","-q",root);git("-C",root,"-c","user.name=Test","-c","user.email=test@example.invalid","commit","--allow-empty","-qm","initial");
    const {endpoints,received}=await responsesFixture(t);
    const product=join(home,"packaged");await packageCodex(product);
    const start=async()=>{
        const server=createDesktopHttpServer({token:"local-session",env:{LAZYGOAL_HOME:home},supervisionBinary:join(product,"codex/bin/codex")});
        const {origin}=await server.start();
        return {server,async command(cmd:unknown){
            const rsp=await fetch(origin+"/api/supervision",{method:"POST",headers:{authorization:"Bearer local-session","content-type":"application/json"},body:JSON.stringify(cmd)});
            assert.equal(rsp.status,200);return await rsp.json() as SupervisionSnapshot;
        }};
    };
    const one=await start();t.after(()=>one.server.close());
    let snapshot:SupervisionSnapshot={environments:[],connections:[]};
    for(const e of endpoints)snapshot=await one.command({kind:"connection",label:e.id,protocol:"responses",endpoint:e.endpoint,secret:e.secret});
    const roles=["assistant","supervisor","worker","verifier"] as const;
    const bindings=Object.fromEntries(roles.map((role,i)=>[role,{runtimeId:"codex",profileId:role,connectionId:snapshot.connections[role==="worker"?1:i%2]!.id,revision:1,modelId:(role==="worker" || i%2)?"local-second":"local-first"}]));
    const env=(await one.command({kind:"environment",name:"main",root,workers:2,bindings})).environments[0]!;
    const worktree=join(home,"supervision","worktrees",env.id,"delegation");
    await mkdir(join(worktree,".."),{recursive:true});git("-C",root,"worktree","add","-q","--detach",worktree,"HEAD");
    const submit=(role:typeof roles[number],attemptId:string)=>({key:role+":"+attemptId,
        identity:{environmentId:env.id,role,goalId:"goal",delegationId:role==="worker"?"delegation":null,attemptId,generation:"one"},
        prompt:"Use show_status once, then finish."});
    const host=one.server.supervision;
    const worker=submit("worker","first"),assistant=submit("assistant","second");
    const [a,b,c]=await Promise.all([host.submit(worker),host.submit(worker),host.submit(assistant)]);
    assert.equal(a.id,b.id);assert.notEqual(a.id,c.id);
    async function waitDone(runtime: typeof host, role: typeof roles[number], id: string) {
        // 首次派发包含随包 Codex 的冷启动，轮询与重启检查共用本用例的超时。
        for (;;) {
            const {status} = await runtime.get(env.id, role, id);
            const state = status?.state;
            if (state !== TaskState.TASK_STATE_SUBMITTED && state !== TaskState.TASK_STATE_WORKING) {
                assert.equal(state, TaskState.TASK_STATE_COMPLETED, `${role} must complete its tool round trip`);
                return;
            }
            await delay(50, undefined, {signal: t.signal});
        }
    }
    await Promise.all([waitDone(host,"worker",a.id),waitDone(host,"assistant",c.id)]);
    assert.equal(received.length,4);
    await one.server.close();
    const two=await start();t.after(()=>two.server.close());const reopened=two.server.supervision;
    assert.equal((await reopened.submit(worker)).id,a.id);assert.equal(received.length,4);
    await assert.rejects(reopened.submit({...worker,prompt:"changed"}));
    const again=await reopened.submit(submit("worker","third"));await waitDone(reopened,"worker",again.id);
    assert.equal(received.length,6);
    assert.equal(new Set(received.filter(r=>r.tools.includes("edit_files")).map(r=>r.thread)).size,1,"restored original Worker thread");
});
