import {spawn, type ChildProcessWithoutNullStreams} from "node:child_process";
import {createInterface} from "node:readline";
import type {InitializeParams} from "./generated/InitializeParams";

type RecordValue = Record<string,unknown>;
export function record(value:unknown): RecordValue {
    if(!value || typeof value!=="object" || Array.isArray(value))throw Error("Unexpected App Server response");
    return value as RecordValue;
}
/** 每个进程一条双向 stdio 连接。失联拒绝未结 RPC；不猜测执行结果，也不重发。 */
export class AppServerRpc {
    readonly process:ChildProcessWithoutNullStreams;
    private sequence=0;
    private pending=new Map<number,ReturnType<typeof Promise.withResolvers<unknown>>>();
    private dead=false;
    onNotification:(method:string,params:RecordValue)=>void=()=>{};
    onCall:(method:string,params:RecordValue)=>Promise<unknown>=async()=>{throw Error("Unsupported host request");};
    onDisconnect:()=>void=()=>{};
    constructor(binary:string, directory:string, env:NodeJS.ProcessEnv) {
        this.process=spawn(binary,["app-server","--listen","stdio://"],{cwd:directory,env,stdio:"pipe"});
        this.process.stderr.resume(); // Codex 的原始诊断不作为可公开的证据，也不记录凭据。
        const lines=createInterface({input:this.process.stdout});
        lines.on("line",line=>{
            try {
                const message=record(JSON.parse(line));
                if(typeof message.method==="string"){
                    const params=record(message.params??{});
                    if(message.id===undefined)this.onNotification(message.method,params);
                    else if(typeof message.id==="number" || typeof message.id==="string"){
                        void this.onCall(message.method,params).then(result=>this.send({id:message.id,result}),
                            ()=>this.send({id:message.id,error:{code:-32602,message:"Host request denied"}})).catch(()=>this.fail());
                    }else this.fail();
                }else if(typeof message.id==="number"){
                    const deferred=this.pending.get(message.id);
                    if(!deferred)return;
                    this.pending.delete(message.id);
                    if(message.error){const error=record(message.error);deferred.reject(Error("App Server rejected the request ("+String(error.code)+")"));}
                    else deferred.resolve(message.result);
                }else this.fail();
            } catch {this.fail();}
        });
        this.process.once("error",()=>this.fail());this.process.once("exit",()=>this.fail());
        this.process.stdin.on("error",()=>this.fail());
    }
    private fail() {
        if(this.dead)return;
        this.dead=true;
        for(const deferred of this.pending.values())deferred.reject(Error("App Server disconnected; outcome unknown"));
        this.pending.clear();this.onDisconnect();
        if(this.process.exitCode===null && !this.process.killed)this.process.kill();
    }
    private send(message:unknown) {
        if(this.dead)throw Error("App Server unavailable");
        this.process.stdin.write(JSON.stringify(message)+"\n");
    }
    async request(method:string,params:unknown) {
        if(this.dead)throw Error("App Server unavailable");
        const id=++this.sequence;const deferred=Promise.withResolvers<unknown>();
        this.pending.set(id,deferred);
        const timeout=setTimeout(()=>{if(this.pending.delete(id))deferred.reject(Error("App Server request timed out; outcome unknown"));},30000);
        try{this.send({id,method,params});return await deferred.promise.catch(e=>{throw Error(method+": "+e.message);});}
        finally{clearTimeout(timeout);this.pending.delete(id);}
    }
    async initialize() {
        const result=record(await this.request("initialize",{clientInfo:{name:"lazygoal",title:"LazyGoal",version:"1"},capabilities:{experimentalApi:true,requestAttestation:false}} satisfies InitializeParams));
        if(typeof result.userAgent!=="string" || !result.userAgent.includes("0.180.0"))throw Error("Unsupported App Server version");
        this.send({method:"initialized"});
    }
    async close() {
        if(this.process.exitCode!==null || this.process.signalCode!==null)return;
        const exit=new Promise<void>(resolve=>this.process.once("close",()=>resolve()));
        this.process.stdin.end();
        const timeout=setTimeout(()=>this.process.kill("SIGKILL"),3000);
        try{await exit;}finally{clearTimeout(timeout);}
    }
}
