import {execFileSync} from "node:child_process";
import {mkdtemp,realpath,rm,mkdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import type {TestContext} from "node:test";
import {setTimeout as delay} from "node:timers/promises";
import assert from "node:assert/strict";
import {createDesktopHttpServer} from "../../src/desktop-http";
import {packageCodex} from "../../scripts/package-codex";
import {responsesFixture,type Script} from "./supervision-responses";
import type {SupervisionSnapshot,SupervisionBrief} from "../../../../packages/web-contracts/src/wire";

export async function product(t:TestContext,script:Script){
    const home=await mkdtemp(join(await realpath(tmpdir()),"lg-product-"));
    t.after(()=>rm(home,{recursive:true,force:true}));
    const root=join(home,"repo");
    await mkdir(root);
    const git=(...args:string[])=>execFileSync("git",["-C",root,...args],{encoding:"utf8"}).trim();
    git("init","-q");
    git("-c","user.name=Test","-c","user.email=test@example.invalid","commit","--allow-empty","-qm","base");
    const base=git("rev-parse","HEAD");
    const {endpoints,received}=await responsesFixture(t,script);
    const bin=join(home,"bin");
    await packageCodex(bin);
    const launch=async()=>{
        const server=createDesktopHttpServer({token:"fixture",env:{LAZYGOAL_HOME:home},supervisionBinary:join(bin,"codex/bin/codex")});
        t.after(()=>server.close());
        return {server,...await server.start()};
    };
    let instance=await launch();
    async function request(command?:unknown,status=200){
        const rsp=await fetch(instance.origin+"/api/supervision",{method:command?"POST":"GET",
            headers:{authorization:"Bearer fixture","content-type":"application/json"},body:JSON.stringify(command)});
        assert.equal(rsp.status,status);
        return await rsp.json() as SupervisionSnapshot;
    }
    for(const e of endpoints)await request({kind:"connection",protocol:"responses",endpoint:e.endpoint,secret:e.secret,label:e.id});
    const {connections}=await request();
    const bindings=Object.fromEntries(["assistant","supervisor","worker","verifier"].map((role,i)=>[role,{
        modelId:i%2?"local-second":"local-first",connectionId:connections[i%2]!.id,revision:1,runtimeId:"codex",profileId:role}]));
    const env=(await request({kind:"environment",name:"Test",root,bindings,workers:2})).environments[0]!;
    const environmentId=env.id;
    const desk=async()=>(await request()).environments[0]!.desk;
    const goal=async()=>(await desk()).goals[0]!;
    async function wait(predicate:(g:Awaited<ReturnType<typeof goal>>)=>boolean){
        for(let i=0;i<160;i++){
            const g=await goal();
            if(predicate(g))return g;
            await delay(100);
        }
        assert.fail(JSON.stringify(await goal()));
    }
    async function start(brief:SupervisionBrief){
        const revision=(await desk()).revision;
        await request({kind:"draft",environmentId,revision,brief});
        await request({kind:"confirm",environmentId,revision:revision+1,requestId:"goal-"+revision,brief});
    }
    return {home,root,git,environmentId,request,base,start,wait,received,desk,goal,async reopen(){
        await instance.server.close();instance=await launch();
    }};
}
