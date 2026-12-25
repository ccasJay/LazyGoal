import {test} from "node:test";
import assert from "node:assert/strict";
import {join} from "node:path";
import {mkdtemp,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {DatabaseSync} from "node:sqlite";
import {createDesktopHttpServer} from "../src/desktop-http";
import {product} from "./helpers/supervision-product";

const mac={skip:process.platform!=="darwin",timeout:60000};

function decodeOutput(output:string){
    let value:unknown=output;
    while(typeof value==="string"){
        try{value=JSON.parse(value);}catch{break;}
    }
    return value;
}

test("an upstream rewrite requeues a stale dependent, binds the new version and accepts the new candidate",mac,async t=>{
    let bTurns=0;
    let bExists=false;
    const p=await product(t,({tools,prompt,outputs})=>{
        if(tools.includes("delegate")){
            if(prompt.includes("Goal confirmed")){
                if(!outputs.length)return {name:"delegate",args:{instruction:"Write A",files:["a"]}};
                if(outputs.length===1)return {name:"delegate",args:{instruction:"Write B",files:["b"]}};
            }else if(prompt.includes("Review ready. Read the review")){
                if(!outputs.length)return {name:"read_review",args:{}};
                if(outputs.length===1)return {name:"decide_review",args:{accept:outputs[0]!.includes("exit 0")}};
            }else if((prompt.match(/"state":"published"/g)??[]).length===2){
                if(!outputs.length)return {name:"integrate",args:{}};
                if(outputs.length===1)return {name:"begin_review",args:{}};
            }
            return;
        }
        if(tools.includes("run_checks"))return outputs.length?undefined:{name:"run_checks",args:{}};
        if(tools.includes("edit_files")){
            if(prompt.includes("Write A") && prompt.includes('"rework"')){
                if(!outputs.length)return {name:"edit_files",args:{patch:"*** Begin Patch\n*** Update File: a\n@@\n-wrong\n+hello\n*** End Patch"}};
                if(outputs.length===1)return {name:"publish",args:{}};
                return;
            }
            if(prompt.includes("Write A")){
                if(!outputs.length)return {name:"edit_files",args:{patch:"*** Begin Patch\n*** Add File: a\n+wrong\n*** End Patch"}};
                if(outputs.length===1)return {name:"publish",args:{}};
                return;
            }
            if(prompt.includes("Write B")){
                if(!outputs.length)return {name:"coordinate",args:{action:"list"}};
                if(outputs.length===1){
                    const listed=decodeOutput(outputs[0]!) as {workers?:Array<{id:string;instruction:string}>};
                    const peer=listed?.workers?.find(worker=>worker.instruction==="Write A");
                    assert.ok(peer,"list includes peer A");
                    return {name:"coordinate",args:{action:"subscribe",target:peer.id}};
                }
                if(outputs.length===2){
                    const subscribed=decodeOutput(outputs[1]!) as {version?:string;state?:string};
                    if(subscribed?.version){
                        bExists=true;
                        return {name:"edit_files",args:{patch:"*** Begin Patch\n*** Add File: b\n+b\n*** End Patch"}};
                    }
                    return;
                }
                if(outputs.length===3){
                    return {name:"publish",args:{}};
                }
                return;
            }
            if(prompt.includes("Dependency published")){
                if(!outputs.length){
                    bTurns++;
                    const patch=bExists?"*** Update File: b\n@@\n-b\n+b2":"*** Add File: b\n+b";
                    bExists=true;
                    return {name:"edit_files",args:{patch:"*** Begin Patch\n"+patch+"\n*** End Patch"}};
                }
                if(outputs.length===1)return {name:"publish",args:{}};
                return;
            }
        }
        return;
    });
    await p.start({objective:"Dependency update",files:["a","b"],maxTurns:30,
        checks:[{criterion:"Greeting",executable:"/usr/bin/grep",args:["hello","a"]}]});
    const g=await p.wait(g=>g.state==="accepted");
    const a=g.delegations.find(d=>d.instruction==="Write A")!;
    const b=g.delegations.find(d=>d.instruction==="Write B")!;
    assert.equal(p.git("show",a.version+":a"),"hello");
    assert.match(p.git("show",b.version+":b"),/^b2?$/);
    assert.ok(bTurns>=1);
    assert.equal(p.git("show",g.candidate+":a"),"hello");
    assert.match(g.evidence[0]!,/exit 0/);
    const db=new DatabaseSync(join(p.home,"supervision","supervision.sqlite"),{readOnly:true});
    try{
        const row=db.prepare("SELECT body FROM goals WHERE id=?").get(g.id) as {body:string};
        const body=JSON.parse(row.body) as {delegations:Array<{id:string;requires:Record<string,string>}>};
        assert.equal(body.delegations.find(d=>d.id===b.id)!.requires[a.id],a.version);
    }finally{db.close();}
});

test("cold recovery restores a confirmed publish from its Git receipt and continues to acceptance",mac,async t=>{
    const p=await product(t,({tools,prompt,outputs})=>{
        if(tools.includes("delegate")){
            if(prompt.includes("Goal confirmed") && !outputs.length)
                return {name:"delegate",args:{instruction:"Write target",files:["target"]}};
            if(prompt.includes("Review ready. Read the review")){
                if(!outputs.length)return {name:"read_review",args:{}};
                if(outputs.length===1)return {name:"decide_review",args:{accept:outputs[0]!.includes("exit 0")}};
            }else if((prompt.match(/"state":"published"/g)??[]).length===1){
                if(!outputs.length)return {name:"integrate",args:{}};
                if(outputs.length===1)return {name:"begin_review",args:{}};
            }
            return;
        }
        if(tools.includes("run_checks"))return outputs.length?undefined:{name:"run_checks",args:{}};
        if(tools.includes("edit_files")){
            if(!outputs.length)return {name:"edit_files",args:{patch:"*** Begin Patch\n*** Add File: target\n+hello\n*** End Patch"}};
            if(outputs.length===1)return {name:"publish",args:{}};
        }
        return;
    });
    await p.start({objective:"Recover publish",files:["target"],maxTurns:12,
        checks:[{criterion:"Greeting",executable:"/usr/bin/grep",args:["hello","target"]}]});
    const accepted=await p.wait(g=>g.state==="accepted");
    const published=accepted.delegations[0]!;
    const path=join(p.home,"supervision","supervision.sqlite");
    await p.reopen(()=>{
        const db=new DatabaseSync(path);
        try{
            const goal=db.prepare("SELECT body FROM goals WHERE id=?").get(accepted.id) as {body:string};
            const body=JSON.parse(goal.body);
            body.state="running";
            body.reason="";
            body.candidate="";
            body.evidence=[];
            delete body.integrated;
            delete body.integrating;
            delete body.review;
            body.delegations[0].state="running";
            body.delegations[0].version="";
            const worker=db.prepare("SELECT id FROM turns WHERE goal=? AND role='worker' ORDER BY rowid DESC LIMIT 1").get(accepted.id) as {id:string};
            db.prepare("UPDATE goals SET body=? WHERE id=?").run(JSON.stringify(body),accepted.id);
            db.prepare("DELETE FROM facts WHERE goal=?").run(accepted.id);
            db.prepare("UPDATE turns SET phase='running', charge='used', stopping=0 WHERE id=?").run(worker.id);
            db.prepare("DELETE FROM operations WHERE attempt!=?").run(worker.id);
            db.prepare("DELETE FROM effects WHERE attempt!=?").run(worker.id);
            db.prepare("DELETE FROM turns WHERE goal=? AND role!='worker'").run(accepted.id);
            db.prepare("UPDATE effects SET proof=NULL WHERE attempt=? AND kind='publish'").run(worker.id);
            db.prepare("UPDATE codex_runs SET phase='running' WHERE goal=? AND role='worker'").run(accepted.id);
            const dispatch=db.prepare("SELECT * FROM dispatches WHERE env=? AND key=?").get(p.environmentId,worker.id) as {env:string;owner:string;taskId:string;wire:string};
            const wire=JSON.parse(dispatch.wire);
            wire.status={...(wire.status??{}),state:"TASK_STATE_WORKING"};
            db.prepare("UPDATE dispatches SET state=2, wire=? WHERE env=? AND owner=? AND taskId=?")
                .run(JSON.stringify(wire),dispatch.env,dispatch.owner,dispatch.taskId);
        }finally{db.close();}
        p.git("update-ref","-d","refs/lazygoal/integration/"+accepted.id);
    });
    const recovered=await p.wait(g=>g.state==="accepted");
    const d=recovered.delegations[0]!;
    assert.equal(d.state,"published");
    assert.equal(d.version,published.version);
    assert.equal(p.git("show",recovered.candidate+":target"),"hello");
    const db=new DatabaseSync(path,{readOnly:true});
    try{
        const proof=JSON.parse(String(db.prepare("SELECT proof FROM effects WHERE kind='publish'").get()?.proof));
        assert.equal(proof.recovered,true);
        assert.equal(db.prepare("SELECT phase FROM turns WHERE role='worker'").get()?.phase,"completed");
        const wire=JSON.parse(String(db.prepare("SELECT wire FROM dispatches WHERE taskId IS NOT NULL").get()?.wire));
        assert.equal(wire.status.state,"TASK_STATE_COMPLETED");
    }finally{db.close();}
});

test("a failed database writer is rebuilt with the healthy reader lease and the service resumes",{timeout:15000},async t=>{
    const home=await mkdtemp(join(await realpath(tmpdir()),"lg-db-recovery-"));
    t.after(()=>rm(home,{recursive:true,force:true}));
    const server=createDesktopHttpServer({token:"local-session",env:{LAZYGOAL_HOME:home}});
    t.after(()=>server.close());
    const {origin}=await server.start();
    const get=()=>fetch(origin+"/api/supervision",{headers:{authorization:"Bearer local-session"}});
    assert.equal((await get()).status,200);
    const database=server.supervision.db as unknown as {
        writer:{worker:import("node:worker_threads").Worker};
        reader:unknown;
    };
    const previousWriter=database.writer;
    const previousReader=database.reader;
    await previousWriter.worker.terminate();
    const response=await get();
    assert.equal(response.status,200);
    assert.notEqual(database.writer,previousWriter);
    assert.equal(database.reader,previousReader);
    const snapshot=await response.json() as {environments:unknown[];connections:unknown[]};
    assert.deepEqual(snapshot.environments,[]);
    assert.equal((await fetch(origin+"/api/supervision",{method:"POST",headers:{authorization:"Bearer local-session","content-type":"application/json"},
        body:JSON.stringify({kind:"connection",label:"recovered",endpoint:"http://127.0.0.1:9988/v1",protocol:"responses",secret:"private"})})).status,200);
});
