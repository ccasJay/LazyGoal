import {realpathSync} from "node:fs";
import assert from "node:assert/strict";
import {test} from "node:test";
import {execFileSync} from "node:child_process";
import {mkdtemp,mkdir,readFile,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {DatabaseSync} from "node:sqlite";
import {createDesktopHttpServer} from "../src/desktop-http";
import {SupervisionDatabase} from "../src/supervision/database";

test("Desktop persists distinct environments and never returns the connection secret", async t=>{
    const home=await mkdtemp(join(realpathSync(tmpdir()),"lg-env-"));
    t.after(()=>rm(home,{recursive:true,force:true}));
    const root=join(home,"repo");await mkdir(root);
    execFileSync("git",["init","-q",root]);
    execFileSync("git",["-C",root,"-c","user.name=Test","-c","user.email=test@example.invalid","commit","--allow-empty","-qm","initial"]);
    const legacy=join(home,"coordination.sqlite");await writeFile(legacy,"old snapshot");
    const start=async ()=>{
        const server=createDesktopHttpServer({token:"test",env:{LAZYGOAL_HOME:home}});
        const {origin}=await server.start();
        return {server,request:(cmd?:unknown)=>fetch(origin+"/api/supervision",{method:cmd===undefined?"GET":"POST",
            headers:{authorization:"Bearer test","content-type":"application/json"},...(cmd===undefined?{}:{body:JSON.stringify(cmd)})})};
    };
    const one=await start();t.after(()=>one.server.close());
    const loginOrigin=(await one.server.start()).origin;
    const signIn=await fetch(loginOrigin+"/api/supervision/login",{headers:{authorization:"Bearer test"}});
    assert.equal(signIn.status,200);assert.deepEqual(await signIn.json(),{status:"idle"});
    assert.equal((await fetch(loginOrigin+"/api/supervision/login")).status,401);
    const connection={kind:"connection",label:"local",endpoint:"http://127.0.0.1:9988/v1",protocol:"responses",secret:"test-private"};
    assert.equal((await one.request({...connection,protocol:"chat"})).status,400);
    assert.equal((await one.request({...connection,extra:1})).status,400);
    const raw=await (await one.request(connection)).text();assert.ok(!raw.includes("test-private"));
    const c=JSON.parse(raw).connections[0];
    const bindings=Object.fromEntries(["assistant","supervisor","worker","verifier"].map(role=>[role,{
        runtimeId:"codex",profileId:role,modelId:"test-local",revision:c.revision,connectionId:c.id}]));
    for(const name of ["first","second"]) assert.equal((await one.request({kind:"environment",name,root,workers:4,bindings})).status,200);
    await one.server.close();
    const two=await start();t.after(()=>two.server.close());
    const snapshot=JSON.parse(await(await two.request()).text());assert.equal(snapshot.environments.length,2);
    assert.notEqual(snapshot.environments[0].supervisor,snapshot.environments[1].supervisor);
    assert.equal(snapshot.environments[0].repository.root,root);
    assert.equal(await readFile(legacy,"utf8"),"old snapshot");
});

test("foreign SQLite format is rejected without journaling or schema changes",async t=>{
    const dir=await mkdtemp(join(realpathSync(tmpdir()),"lg-old-"));t.after(()=>rm(dir,{recursive:true,force:true}));
    const path=join(dir,"supervision.sqlite");const old=new DatabaseSync(path);old.exec("CREATE TABLE old_data(id)");old.close();
    const before=await readFile(path);const db=new SupervisionDatabase(dir);t.after(()=>db.close());
    await assert.rejects(db.request("reader","snapshot"),/Unsupported supervision database format/);
    assert.deepEqual(await readFile(path),before);
});
