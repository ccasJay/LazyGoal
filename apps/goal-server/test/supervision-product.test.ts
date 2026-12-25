import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {product} from "./helpers/supervision-product";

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
        checks:[{criterion:"Exists",executable:"/usr/bin/test",args:["-f","extra"]}]});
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
        }
        return undefined;
    });
    await p.start({objective:"Two files",files:["a","b"],maxTurns:8,
        checks:[{criterion:"Exists",executable:"/usr/bin/test",args:["-f","a"]}]});
    const g=await p.wait(g=>!!g.candidate);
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
