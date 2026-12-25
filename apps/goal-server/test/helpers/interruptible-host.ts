import assert from "node:assert/strict";
import {fork} from "node:child_process";
import {once} from "node:events";
import {fileURLToPath} from "node:url";
import {createDesktopHttpServer} from "../../src/desktop-http";

type Start={home:string;token:string;binary:string;allowedOrigins?:string};
type Instruction=Start|{arm:string;operation?:string}|"close";

// Only test children install the post-COMMIT fault, never the packaged host.
if(process.argv[2]==="--crash-fixture"){
    let server:ReturnType<typeof createDesktopHttpServer>|undefined;
    let armed="";
    let armedOperation:string|undefined;
    process.on("message",async (msg:Instruction)=>{
        if(msg==="close"){await server?.close();process.exit(0);}
        if("arm" in msg){armed=msg.arm;armedOperation=msg.operation;process.send?.("armed");return;}
        server=createDesktopHttpServer({token:msg.token,env:{LAZYGOAL_HOME:msg.home,...(msg.allowedOrigins?{LAZYGOAL_ALLOWED_ORIGINS:msg.allowedOrigins}:{})},supervisionBinary:msg.binary});
        const db=server.supervision.db;
        const request=db.request.bind(db);
        db.request=async<T>(role:"reader"|"writer",method:string,input?:unknown)=>{
            const result=await request<T>(role,method,input);
            if(role==="writer" && method===armed && (!armedOperation || (input as {name?:string}|undefined)?.name===armedOperation))process.exit(83);
            return result;
        };
        process.send?.((await server.start()).origin);
    });
}

export async function interruptibleHost(start:Start){
    const child=fork(fileURLToPath(import.meta.url),["--crash-fixture"],{
        execArgv:["--import","tsx"],stdio:["ignore","ignore","inherit","ipc"]});
    const exit=once(child,"exit");
    const ready=once(child,"message");
    let closing:Promise<void>|undefined;
    child.send(start);
    const [origin]=await ready;
    assert.equal(typeof origin,"string");
    return {origin:String(origin),server:{
        async arm(method:string,operation?:string){
            const ack=once(child,"message");child.send({arm:method,operation});
            assert.equal((await ack)[0],"armed");
            return {async crashed(){assert.equal((await exit)[0],83);}};
        },
        close(){return closing??=(async()=>{
            if(child.connected)child.send("close");
            const [status]=await exit;
            assert.ok(status===0 || status===83);
        })();}
    }};
}
