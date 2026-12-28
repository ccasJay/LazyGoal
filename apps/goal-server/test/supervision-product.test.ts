import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {product} from "./helpers/supervision-product";
import {fileExistsCheck} from "./helpers/supervision-responses";

const mac={skip:process.platform!=="darwin",timeout:45000};
test("a real Codex worker cannot edit an outside file and publishes only its approved content",mac,async t=>{
    let outside="";
    const replies:string[]=[];
    const p=await product(t,({tools,prompt,outputs})=>{
        if(tools.includes("delegate") && !outputs.length && prompt.includes("Goal confirmed"))
            return {name:"delegate",args:{instruction:"Write hello",files:["hello.txt"]}};
        if(tools.includes("edit_files")){
            if(outputs.length)replies.push(outputs.at(-1)!);
            if(outputs.length<2)return {name:"edit_files",args:{patch:"*** Begin Patch\n*** Add File: "+
                (outputs.length?"hello.txt":outside)+"\n+hello\n*** End Patch"}};
            if(outputs.length===2)return {name:"publish",args:{}};
        }
        return undefined;
    });
    outside=join(p.home,"canary");
    await writeFile(outside,"original");
    await p.start({objective:"Greeting",files:["hello.txt"],maxTurns:4,
        checks:[{criterion:"Greeting",executable:"/usr/bin/grep",args:["hello","hello.txt"]}]});
    const g=await p.wait(g=>g.used===3);
    const d=g.delegations[0]!;
    assert.match(replies[0]!,/denied/);
    assert.match(replies[1]!,/applied/);
    assert.equal(p.git("show",d.version+":hello.txt"),"hello");
    assert.equal(await readFile(outside,"utf8"),"original");
    assert.equal(p.git("rev-parse","HEAD"),p.base);
    assert.equal(p.git("status","--porcelain"),"");
    assert.equal(g.state,"running");
    assert.ok(!p.received.some(r=>r.tools.includes("exec_command")));
});

test("the same worker resumes after a user grant and competing attempts cannot overspend",mac,async t=>{
    let approved=false;
    const p=await product(t,({tools,prompt,outputs})=>{
        if(tools.includes("delegate") && prompt.includes("Goal confirmed") && outputs.length<2)
            return {name:"delegate",args:{instruction:"Write "+outputs.length,files:[outputs.length?"b":"a"]}};
        if(tools.includes("edit_files") && prompt.includes("Write 0") && !outputs.length)
            return {name:"request_file",args:{path:"extra"}};
        if(tools.includes("edit_files") && approved && prompt.includes("File approved")){
            if(!outputs.length)return {name:"edit_files",args:{patch:"*** Begin Patch\n*** Add File: extra\n+granted\n*** End Patch"}};
            if(outputs.length===1)return {name:"publish",args:{}};
        }
        return undefined;
    });
    await p.start({objective:"Two files",files:["a","b"],maxTurns:2,
        checks:[fileExistsCheck("Exists","extra")]});
    const g=await p.wait(g=>g.decisions.length===2);
    assert.deepEqual([g.used,g.reserved,g.remaining],[2,0,0]);
    const answer=(id:string,approve:boolean)=>({kind:"answer",goalId:g.id,environmentId:p.environmentId,revision:1,decisionId:id,approve});
    const file=g.decisions.find(d=>d.detail.includes("edit extra"))!;
    await p.request(answer(g.decisions.find(d=>d!==file)!.id,false));
    approved=true;
    await p.request(answer(file.id,true));
    const more=(await p.wait(g=>g.decisions.length===3)).decisions[2]!;
    await Promise.all([p.request(answer(more.id,true)),p.request(answer(more.id,true))]);
    const result=await p.wait(g=>!!g.delegations[0]?.version);
    assert.equal(result.brief.maxTurns,3);
    assert.equal(p.git("show",result.delegations[0]!.version+":extra"),"granted");
    assert.equal(new Set(p.received.filter(r=>r.tools.includes("edit_files")).map(r=>r.thread)).size,1);
});

test("two private workers integrate without changing the user branch",mac,async t=>{
    const stream=Promise.withResolvers<void>();
    const p=await product(t,({tools,prompt,outputs})=>{
        if(tools.includes("delegate")){
            if(prompt.includes("Goal confirmed") && outputs.length<2)
                return {name:"delegate",args:{instruction:"Write "+outputs.length,files:[outputs.length?"b":"a"]}};
            if(!outputs.length && (prompt.match(/"state":"published"/g)??[]).length===2)return {name:"integrate",args:{}};
        }
        if(tools.includes("edit_files")){
            const file=prompt.includes("Write 0")?"a":"b";
            if(!outputs.length)return {name:"edit_files",args:{patch:"*** Begin Patch\n*** Add File: "+file+"\n+"+file+"\n*** End Patch"}};
            if(outputs.length===1)return {name:"publish",args:{}};
            if(file==="a")return {finish:stream.promise};
        }
        return undefined;
    });
    await p.start({objective:"Two files",files:["a","b"],maxTurns:8,
        checks:[fileExistsCheck("Exists","a")]});
    try{
        const running=await p.wait(g=>g.delegations[0]?.state==="publishing");
        let partial=false;
        for(let i=0;i<40 && !partial;i++){
            const detail=await p.detail(running.id,running.delegations[0]!.id);
            partial=detail?.kind==="timeline" && detail.events.some(e=>e.kind==="output" && e.text==="rea");
            if(!partial)await new Promise(resolve=>setTimeout(resolve,100));
        }
        assert.ok(partial,"The worker message must be readable before the turn ends");
    }finally{stream.resolve();}
    const g=await p.wait(g=>!!g.candidate);
    assert.equal(await p.detail(g.id),null);
    for(const [i,worker] of g.delegations.entries()){
        const timeline=await p.detail(g.id,worker.id);
        assert.ok(timeline?.kind==="timeline");
        const events=timeline.events;
        assert.equal(events[0]?.text,"Write "+i);
        assert.deepEqual(events.filter(e=>e.kind==="tool").map(e=>e.title),["edit files","publish"]);
        assert.ok(events.some(e=>e.kind==="output" && e.text==="ready"));
        assert.ok(events.some(e=>e.kind==="status" && e.title==="Turn completed"));
        assert.ok(events.every((e,i)=>!i || e.id>events[i-1]!.id));
        assert.doesNotMatch(JSON.stringify(events),/Begin Patch|private-one/);
    }
    assert.equal(p.git("show",g.candidate+":a"),"a");
    assert.equal(p.git("show",g.candidate+":b"),"b");
    assert.equal(p.git("rev-parse","refs/lazygoal/integration/"+g.id),g.candidate);
    assert.equal(p.git("rev-parse","HEAD"),p.base);
});

test("a targeted pause expires the old grant and resumes on the same native worktree",mac,async t=>{
    const p=await product(t,({tools,prompt,outputs})=>{
        if(tools.includes("delegate") && prompt.includes("Goal confirmed") && !outputs.length)
            return {name:"delegate",args:{instruction:"Continue editing",files:["target"]}};
        if(!tools.includes("edit_files"))return;
        if(prompt.includes("resume")){
            if(!outputs.length)return {name:"edit_files",args:{patch:"*** Begin Patch\n*** Update File: target\n@@\n-first\n+second\n*** End Patch"}};
            if(outputs.length===1)return {name:"publish",args:{}};
        }else{
            if(!outputs.length)return {name:"edit_files",args:{patch:"*** Begin Patch\n*** Add File: target\n+first\n*** End Patch"}};
            if(outputs.length===1)return {name:"request_file",args:{path:"other"}};
        }
        return;
    });
    await p.start({objective:"Continue editing",files:["target"],maxTurns:5,
        checks:[{criterion:"Content",executable:"/usr/bin/grep",args:["second","target"]}]});
    const g=await p.wait(g=>g.decisions.length===1);
    const d=g.delegations[0]!;
    const cmd={kind:"control",goalId:g.id,environmentId:p.environmentId,delegationId:d.id,action:"pause",revision:d.revision};
    await p.request(cmd);
    const paused=await p.wait(g=>g.delegations[0]?.state==="paused");
    await p.request({kind:"answer",goalId:g.id,environmentId:p.environmentId,decisionId:g.decisions[0]!.id,revision:1,approve:true},409);
    await p.request({...cmd,action:"resume"},409);
    await p.request({...cmd,action:"resume",revision:paused.delegations[0]!.revision});
    const done=await p.wait(g=>!!g.delegations[0]?.version);
    assert.equal(p.git("show",done.delegations[0]!.version+":target"),"second");
    assert.equal(new Set(p.received.filter(r=>r.tools.includes("edit_files")).map(r=>r.thread)).size,1);
});

import {reviewScript} from "./helpers/review-script";
import {setTimeout as delay} from "node:timers/promises";
import {DatabaseSync} from "node:sqlite";

test("a failed check survives restart and a fresh verifier accepts a different candidate",mac,async t=>{
    const p=await product(t,reviewScript);
    const second=(await p.request()).environments[0]!;
    await p.request({kind:"ask",environmentId:p.environmentId,revision:0,message:"Plan a greeting."});
    for(let i=0;i<100 && (await p.desk()).messages.length<2;i++)await delay(100);
    assert.equal((await p.desk()).messages[1]?.speaker,"assistant");
    const other=(await p.request({kind:"environment",name:"Secondary",bindings:second.bindings,workers:1,root:p.root})).environments[1]!;
    for(const revision of [0,2]){
        const brief={objective:"Hold "+revision,maxTurns:1,files:["hold"],checks:[{criterion:"Hold",executable:"/usr/bin/true",args:[]}]};
        await p.request({kind:"draft",environmentId:other.id,revision,brief});
        await p.request({kind:"confirm",environmentId:other.id,revision:revision+1,requestId:"other-"+revision,brief});
    }
    await p.start({objective:"Greet",files:["target","other"],maxTurns:6,
        checks:[{criterion:"Greeting",executable:"/usr/bin/grep",args:["hello","target"]}]});
    const db=new DatabaseSync(join(p.home,"supervision","supervision.sqlite"),{readOnly:true});
    t.after(()=>db.close());
    const g=await p.wait(g=>g.decisions.some(d=>d.state==="pending"));
    for(let i=0;i<80 && db.prepare("SELECT 1 FROM turns WHERE phase='running'").get();i++)await delay(50);
    assert.equal(p.git("show",g.candidate+":target"),"wrong");
    assert.equal(p.git("show",g.candidate+":other"),"ok");
    assert.match(String(db.prepare("SELECT proof FROM effects WHERE kind='run_checks'").get()?.proof),/"code":1/);
    await p.reopen();
    for(let i=0;i<6;i++){
        const current=await p.wait(g=>g.state==="accepted" || g.decisions.some(d=>d.state==="pending"));
        if(current.state==="accepted")break;
        const d=current.decisions.find(d=>d.state==="pending")!;
        await p.request({kind:"answer",environmentId:p.environmentId,goalId:g.id,decisionId:d.id,revision:d.revision,approve:true});
    }
    const accepted=await p.wait(g=>g.state==="accepted");
    assert.notEqual(accepted.candidate,g.candidate);
    assert.equal(p.git("show",accepted.candidate+":target"),"hello");
    assert.equal(p.git("show",accepted.candidate+":other"),"ok");
    assert.match(accepted.evidence[0]!,/exit 0/);
    assert.equal(db.prepare("SELECT count(DISTINCT threadId) AS n FROM codex_runs WHERE role='verifier'").get()?.n,2);
    assert.equal((await p.request()).environments[1]!.desk.goals.length,2);
    assert.equal(db.prepare("SELECT count(DISTINCT threadId) AS n FROM codex_runs WHERE role='worker'").get()?.n,2);
    assert.equal(accepted.used+accepted.reserved+accepted.remaining,accepted.brief.maxTurns);
    await p.reopen();
    assert.equal((await p.goal()).state,"accepted");
    const result=await p.detail(accepted.id);
    assert.ok(result?.kind==="results");
    assert.equal(result.candidate,accepted.candidate);
    assert.equal(result.files.find(file=>file.path==="target")?.text,"hello\n");
    assert.match(result.patch,/\+hello/);
    const otherEnv=(await p.request()).environments[1]!.id;
    assert.equal(await p.detail(accepted.id,undefined,otherEnv),null);
    assert.equal(await p.detail(accepted.id,accepted.delegations[0]!.id,otherEnv),null);
    assert.equal(p.git("rev-parse","HEAD"),p.base);
});

test("missing native stop evidence cannot be replaced by a terminal turn or a user grant",mac,async t=>{
    const p=await product(t,({tools,prompt,outputs})=>{
        if(tools.includes("delegate") && prompt.includes("Goal confirmed") && !outputs.length)
            return {name:"delegate",args:{instruction:"Edit",files:["target"]}};
        if(tools.includes("edit_files")){
            if(!outputs.length)return {name:"edit_files",args:{patch:"*** Begin Patch\n*** Add File: target\n+first\n*** End Patch"}};
            if(outputs.length===1)return {name:"request_file",args:{path:"other"}};
        }
        return;
    });
    await p.start({objective:"Edit",files:["target"],maxTurns:2,
        checks:[fileExistsCheck("Exists","target")]});
    const g=await p.wait(g=>g.decisions.length===1);
    const path=join(p.home,"supervision","supervision.sqlite");
    await delay(400);
    await p.reopen(()=>{
        const db=new DatabaseSync(path);
        try{
            assert.equal(db.prepare("SELECT phase FROM turns WHERE role='worker'").get()?.phase,"completed");
            assert.equal(db.prepare("UPDATE effects SET proof=NULL WHERE kind='edit_files' AND proof IS NOT NULL").run().changes,1);
        }finally{db.close();}
    });
    const blocked=await p.goal();
    assert.equal(blocked.state,"blocked");
    assert.match(blocked.reason,/unconfirmed/);
    const previous=p.received.length;
    await p.request({kind:"answer",goalId:g.id,environmentId:p.environmentId,decisionId:g.decisions[0]!.id,revision:1,approve:true},409);
    await p.request({kind:"control",goalId:g.id,environmentId:p.environmentId,delegationId:null,action:"cancel",revision:1});
    assert.equal((await p.goal()).state,"stopping");
    assert.equal(p.received.length,previous);
});

test("a fresh valid review succeeds and a decision before reading evidence has no authority",mac,async t=>{
    const p=await product(t,request=>{
        if(request.prompt.includes("Review ready. Read the review")){
            if(!request.outputs.length)return {name:"decide_review",args:{accept:true}};
            if(request.outputs.length===1)return {name:"read_review",args:{}};
            if(request.outputs.length===2)return {name:"decide_review",args:{accept:true}};
            return;
        }
        const action=reviewScript(request);
        if(action?.name==="edit_files"){
            const args=action.args as {patch:string};
            args.patch=args.patch.replace("+wrong","+hello");
        }
        return action;
    });
    await p.start({objective:"Initial approval",files:["target","other"],maxTurns:9,
        checks:[{criterion:"Greeting",executable:"/usr/bin/grep",args:["hello","target"]}]});
    const g=await p.wait(g=>g.state==="accepted");
    const db=new DatabaseSync(join(p.home,"supervision","supervision.sqlite"),{readOnly:true});
    try{
        assert.deepEqual(db.prepare("SELECT json_extract(input,'$.name') AS name FROM operations ORDER BY rowid DESC LIMIT 2").all()
            .map(x=>x.name),["decide_review","read_review"]);
    }finally{db.close();}
    assert.equal(p.git("show",g.candidate+":target"),"hello");
    assert.match(g.evidence[0]!,/exit 0/);
    const messages=(await p.desk()).messages.filter(m=>m.goalId===g.id && m.speaker==="host");
    assert.equal(messages.filter(m=>m.text.includes("Independently verified and accepted.")).length,1);
    assert.ok(messages.some(m=>m.text.includes("Goal acceptance is still pending.")));
});
