import {verifiedResponseStream} from "./response-stream";
import {createServer} from "node:http";
import {randomBytes} from "node:crypto";
import {Readable} from "node:stream";
import {pipeline} from "node:stream/promises";

export type ResponseGrant = {model:string;tools:ReadonlySet<string>;authorizeSend?:(()=>Promise<void>)|undefined;restricted?:ReadonlySet<string>|undefined;
    receipt?:{prompt:string;received:()=>Promise<void>}};
/** 不向 Codex 及其子进程提供供应商密钥。按可信 thread-id 在第一个字节离开本机前校验真实工具清单。 */
export async function openResponsesGate(endpoint:string,credential:string|(()=>Promise<string>),grant:(thread:string)=>ResponseGrant|undefined) {
    const token=randomBytes(32).toString("base64url");
    const upstream=new URL(endpoint.replace(/\/$/,"")+"/responses");
    const server=createServer(async(req,res)=>{
        if(req.headers.authorization!=="Bearer "+token){res.writeHead(401).end();return;}
        if(req.url!=="/v1/responses" || req.method!=="POST"){res.writeHead(404).end();return;}
        const threads=req.headersDistinct["thread-id"];
        const g=threads?.length===1?grant(threads[0]!):undefined;
        if(!g){res.writeHead(403).end();return;}
        const abort=new AbortController();res.on("close",()=>abort.abort());
        try{
            const data:Buffer[]=[];let length=0;
            for await(const part of req){length+=part.length;if(length>16*1024*1024){res.writeHead(413).end();return;}data.push(part);}
            const raw=Buffer.concat(data);const payload=JSON.parse(raw.toString());
            const allowed=new Set(g.tools);
            if(payload.model!==g.model || payload.stream!==true || !Array.isArray(payload.tools) ||
                Array.isArray(payload.input) && payload.input.some((item:{type:string})=>item.type==="additional_tools") ||
                !payload.tools.every((x:{type?:unknown;name?:unknown})=>x && (x.type==="function" || x.type==="custom") && typeof x.name==="string" && allowed.has(x.name))){
                res.writeHead(403).end();return;
            }
            if(g.restricted){
                payload.tools=payload.tools.filter((item:{name:string})=>g.restricted!.has(item.name));
                if(!payload.tools.some((item:{name:string})=>item.name==="edit_files"))throw Error("Worker tools unavailable");
            }
            const headers=new Headers({authorization:"Bearer "+(typeof credential==="string"?credential:await credential()),"content-type":"application/json",accept:"text/event-stream"});
            // Some Responses-compatible gateways require a session header. Only forward the verified thread's opaque ID.
            headers.set("thread-id",threads![0]!);headers.set("session_id",threads![0]!);headers.set("x-opencode-session",threads![0]!);
            await g.authorizeSend?.();
            const reply=await fetch(upstream,{method:"POST",headers,body:g.restricted?JSON.stringify(payload):raw,signal:abort.signal,redirect:"error"});
            if(!reply.ok || !reply.body || (reply.headers.has("content-type") && !reply.headers.get("content-type")?.toLowerCase().startsWith("text/event-stream"))){
                await reply.body?.cancel();res.writeHead(reply.status===401||reply.status===403?reply.status:502).end();return;
            }
            // Supervisor 为每轮创建独立 thread。回执还需要严格匹配真实出站的用户输入，
            // 不能用模型自报的事实或 turn/start 的确认代替供应商输出。
            const user=Array.isArray(payload.input)?payload.input.findLast((item:{role?:unknown})=>item?.role==="user"):undefined;
            const receipt=g.receipt && Array.isArray(user?.content) && user.content.length===1 &&
                user.content[0]?.type==="input_text" && user.content[0]?.text===g.receipt.prompt?g.receipt:undefined;
            res.writeHead(200,{"content-type":"text/event-stream","cache-control":"no-store"});
            await pipeline(Readable.from(verifiedResponseStream(reply.body,g.restricted??allowed,g.model,receipt?.received)),res);
        }catch{if(!res.headersSent)res.writeHead(502);res.end();}
    });
    await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
    const a=server.address();if(!a || typeof a==="string")throw Error("Responses gate did not bind loopback");
    return {url:"http://127.0.0.1:"+a.port+"/v1",token,async close(){await new Promise<void>(r=>{server.close(()=>r());server.closeAllConnections();});}};
}
