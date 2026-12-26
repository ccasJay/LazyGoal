import {test} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {openResponsesGate} from "../src/supervision/codex/responses";
import {verifiedResponseStream} from "../src/supervision/codex/response-stream";

test("missing identity, provider-model mismatch or an undeclared tool prevent any upstream request",async t=>{
    let requests=0;const service=createServer((_req,res)=>{requests++;res.writeHead(403).end();});
    await new Promise<void>(r=>service.listen(0,"127.0.0.1",r));t.after(()=>new Promise<void>(r=>service.close(()=>r())));
    const address=service.address();assert.ok(address && typeof address!=="string");
    const gate=await openResponsesGate("http://127.0.0.1:"+address.port+"/v1","never-leaves-the-host",thread=>thread==="registered"?{model:"selected",tools:new Set(["show_status"])}:undefined);
    t.after(()=>gate.close());
    const send=async(thread:string,model:string,tools:unknown[])=>fetch(gate.url+"/responses",{method:"POST",headers:{authorization:"Bearer "+gate.token,"thread-id":thread},body:JSON.stringify({model,tools,stream:true})});
    assert.equal((await send("foreign","selected",[])).status,403);
    assert.equal((await send("registered","different",[])).status,403);
    assert.equal((await send("registered","selected",[{type:"function",name:"undeclared"}])).status,403);
    assert.equal((await fetch(gate.url+"/responses",{method:"POST",headers:{authorization:"Bearer "+gate.token,"thread-id":"registered"},
        body:JSON.stringify({model:"selected",stream:true,tools:[],input:[{type:"additional_tools",tools:[{name:"exec"}]}]})})).status,403);
    assert.equal(requests,0);
});

test("an undeclared returned tool never reaches the Codex dispatcher, even if not advertised",async()=>{
    const body=new Response('data: {"type":"response.output_item.added","output_index":0,"item":{"type":"function_call","id":"foo","name":"undeclared"}}\n\n').body!;
    const accepted:string[]=[];
    await assert.rejects(async()=>{for await(const chunk of verifiedResponseStream(body,new Set(["show_status"]),"local"))accepted.push(chunk);},/Unauthorized/);
    assert.deepEqual(accepted,[]);
});

test("a supervisor receipt requires its exact outgoing input and verified provider output",async t=>{
    let mode:"success"|"empty"|"invalid"|"refused"="success";
    const item={type:"message",id:"msg_local",content:[{type:"output_text",text:"ready"}]};
    const upstream=createServer(async(req,res)=>{
        for await(const _ of req){/* consume the request */}
        if(mode==="refused"){res.writeHead(503).end();return;}
        const output=mode==="success"?[item]:mode==="invalid"?[{type:"function_call",name:"unknown",id:"bad"}]:[];
        const created={type:"response.created",response:{model:"selected",output:[]}};
        const complete={type:"response.completed",response:{model:"selected",output}};
        res.writeHead(200,{"content-type":"text/event-stream"}).end([created,complete].map(e=>"data: "+JSON.stringify(e)+"\n\n").join(""));
    });
    await new Promise<void>(r=>upstream.listen(0,"127.0.0.1",r));
    t.after(()=>new Promise<void>(r=>{upstream.close(()=>r());upstream.closeAllConnections();}));
    const address=upstream.address();assert.ok(address && typeof address!=="string");
    let receipts=0;
    const gate=await openResponsesGate("http://127.0.0.1:"+address.port+"/v1","fixture",thread=>thread==="active"
        ?{model:"selected",tools:new Set(["show_status"]),receipt:{prompt:"exact supervisor input",received:async()=>{receipts++;}}}:undefined);
    t.after(()=>gate.close());
    const send=async(text:string,thread="active")=>{
        const rsp=await fetch(gate.url+"/responses",{method:"POST",headers:{authorization:"Bearer "+gate.token,"thread-id":thread},
            body:JSON.stringify({model:"selected",stream:true,tools:[],input:[{role:"user",content:[{type:"input_text",text}]}]})});
        await rsp.text().catch(()=>{});
    };
    for(const failure of ["empty","invalid","refused"] as const){
        mode=failure;await send("exact supervisor input");assert.equal(receipts,0);
    }
    mode="success";await send("different prompt");await send("exact supervisor input","foreign");assert.equal(receipts,0);
    await send("exact supervisor input");assert.equal(receipts,1);
});
