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
