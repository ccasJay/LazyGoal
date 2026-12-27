import {createServer} from "node:http";
import {randomUUID} from "node:crypto";
import type {TestContext} from "node:test";
import assert from "node:assert/strict";

export function fileExistsCheck(criterion: string, file: string) {
    const executable = process.platform === "darwin" ? "/bin/test" : "/usr/bin/test";
    return {criterion, executable, args: ["-f", file]};
}

/** Offline Responses endpoints; capture only synthetic requests. */
type Reply={name:string;args:unknown}|undefined;
export type Script=(request:{tools:string[];prompt:string;outputs:string[];thread:string})=>Reply;
type Stream = { finish: Promise<void> };
export type FixtureScript=(request:Parameters<Script>[0])=>Reply|Stream|Promise<Reply>;
export async function responsesFixture(t:TestContext,script?:FixtureScript){
    const received:Array<{provider:string;model:string;auth:string|undefined;tools:string[];thread:string|undefined}>=[];
    let overlap=0,maxOverlap=0;
    const handlers=new Map<string,ReturnType<typeof createServer>>();
    const endpoints=await Promise.all(["one","two"].map(async provider=>{
        const handler=createServer(async (req,res)=>{
            const parts=[];for await(const b of req)parts.push(b);
            if(!req.url?.endsWith("/responses")){res.writeHead(404).end();return;}
            const body=JSON.parse(Buffer.concat(parts).toString());
            received.push({provider,model:body.model,auth:req.headers.authorization,thread:req.headers["thread-id"] as string|undefined,tools:body.tools?.map((t:{name?:string;type:string})=>t.name??t.type)??[]});
            overlap++;maxOverlap=Math.max(maxOverlap,overlap);await new Promise(r=>setTimeout(r,60));overlap--;
            const latest=body.input.findLastIndex((i:{role?:string})=>i.role==="user");
            const hasOutput=body.input.slice(latest+1).some((i:{type:string})=>i.type==="function_call_output");
            const reply=await script?.({tools:body.tools.map((tool:{name:string})=>tool.name),prompt:body.input[latest]?.content?.[0]?.text??"",
                thread:String(req.headers["thread-id"]),outputs:body.input.slice(latest+1)
                .filter((i:{type:string})=>i.type==="function_call_output").map((i:{output:unknown})=>JSON.stringify(i.output))});
            const action=reply && "name" in reply?reply:undefined;
            const responseId="resp_"+randomUUID();const item=(script?!action:hasOutput)
                ?{type:"message",id:"msg_"+randomUUID(),role:"assistant",status:"completed",content:[{type:"output_text",text:"ready",annotations:[]}]}
                :{type:"function_call",id:"fc_"+randomUUID(),call_id:"call_"+randomUUID(),name:action?.name??"show_status",arguments:JSON.stringify(action?.args??{}),status:"completed"};
            const response={id:responseId,object:"response",created_at:1,status:"completed",model:body.model,output:[item],usage:{input_tokens:8,output_tokens:2,total_tokens:10}};
            res.writeHead(200,{"content-type":"text/event-stream"});
            let sequence=0;
            function send(type:string,fields:object){
                res.write("event: "+type+"\ndata: "+JSON.stringify({type,...fields,sequence_number:sequence++})+"\n\n");
            }
            send("response.created",{response:{...response,status:"in_progress",output:[]}});
            if(reply && "finish" in reply){
                send("response.output_item.added",{output_index:0,item:{...item,status:"in_progress",content:[]}});
                const ref={output_index:0,content_index:0,item_id:item.id};
                send("response.output_text.delta",{...ref,delta:"rea"});
                await reply.finish;
                send("response.output_text.delta",{...ref,delta:"dy"});
            }else send("response.output_item.added",{output_index:0,item});
            send("response.output_item.done",{output_index:0,item});
            send("response.completed",{response});
            res.end();
        });
        await new Promise<void>(r=>handler.listen(0,"127.0.0.1",r));
        handlers.set(provider,handler);
        t.after(()=>new Promise<void>(r=>{handler.close(()=>r());handler.closeAllConnections();}));
        const a=handler.address();assert.ok(a && typeof a!=="string");
        return {id:provider,endpoint:"http://127.0.0.1:"+a.port+"/v1",secret:"private-"+provider,revision:1};
    }));
    return {endpoints,received,overlap:()=>maxOverlap,async stopProvider(provider:string){
        const handler=handlers.get(provider);assert.ok(handler?.listening);
        await new Promise<void>(r=>{handler.close(()=>r());handler.closeAllConnections();});
    }};
}
