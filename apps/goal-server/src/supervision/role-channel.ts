import {createServer} from "node:http";
import {randomBytes,randomUUID,createHash,timingSafeEqual} from "node:crypto";
import {AgentCard,Task,TaskState,Role,SendMessageRequest,GetTaskRequest,CancelTaskRequest} from "@a2a-js/sdk";
import {AgentEvent,DefaultRequestHandler,JsonRpcTransportHandler,ServerCallContext,type AgentExecutor,type TaskStore} from "@a2a-js/sdk/server";
import {JsonRpcTransportFactory} from "@a2a-js/sdk/client";
import {RequestMalformedError,UnsupportedOperationError} from "@a2a-js/sdk/errors";
import type {RoleExecutor,RoleWork,WorkHandle} from "./work-contract";
import type {SupervisionDatabase} from "./database";

const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
const sameToken=(a:string,b:string)=>timingSafeEqual(createHash("sha256").update(a).digest(),createHash("sha256").update(b).digest());
function bodyHash(work:RoleWork){
    const x=work.identity;
    return digest(JSON.stringify([x.environmentId,x.role,x.goalId,x.delegationId,x.attemptId,x.generation,work.prompt,work.connectionId,work.revision,work.modelId,work.cwd]));
}
type TaskRow = {wire:string;work:string;taskId:string;contextId:string};
const decode=(r:TaskRow)=>Task.fromJSON(JSON.parse(r.wire));

/** 内部角色端点只接受已登记意图。本进程凭据不交给 WebView、模型或其他角色。 */
export async function openRoleChannel(db:SupervisionDatabase,environmentId:string,role:RoleWork["identity"]["role"],run:RoleExecutor) {
    const owner="lazygoal-host:"+role;
    const scope={env:environmentId,owner};
    const token=randomBytes(32).toString("base64url");
    const stopping=new Set<string>();
    const receipts=new Map<string,ReturnType<typeof Promise.withResolvers<void>>>();
    const inflight=new Map<string,WorkHandle>();
    const read=(id:string)=>db.request<TaskRow|null>("reader","taskById",{...scope,id});
    const store:TaskStore={
        async save(task){
            const state=task.status?.state;
            try{await db.request("writer","taskUpdate",{...scope,id:task.id,wire:JSON.stringify(Task.toJSON(task)),state});}
            finally{
                if(state===TaskState.TASK_STATE_COMPLETED || state===TaskState.TASK_STATE_CANCELED || state===TaskState.TASK_STATE_FAILED){
                    receipts.get(task.id)?.resolve();
                    receipts.delete(task.id);
                }
            }
        },
        async load(id){const r=await read(id);return r?decode(r):undefined;},
        async list(){throw new UnsupportedOperationError("Task listing is not advertised");}
    };
    const executor:AgentExecutor={
        async execute(ctx,bus){
            const row=await read(ctx.taskId);if(!row)throw new RequestMalformedError("Unknown dispatch");
            const task=decode(row);
            const work=JSON.parse(row.work) as RoleWork;
            if(work.identity.environmentId!==environmentId || work.identity.role!==role)throw new RequestMalformedError("Wrong execution scope");
            receipts.set(ctx.taskId,Promise.withResolvers<void>());
            bus.publish(AgentEvent.task({...task,status:{state:TaskState.TASK_STATE_WORKING,message:undefined,timestamp:undefined}}));
            try{
                const handle=await run(work);inflight.set(ctx.taskId,handle);
                if(stopping.has(ctx.taskId))void handle.interrupt().catch(()=>{});
                const result=await handle.done;
                bus.publish(AgentEvent.statusUpdate({taskId:ctx.taskId,contextId:ctx.contextId,status:{state:result==="completed"?TaskState.TASK_STATE_COMPLETED:TaskState.TASK_STATE_CANCELED,message:undefined,timestamp:undefined},metadata:undefined}));
            }catch{
                // 失败描述只含公开状态；进程与写入的最终结果必须另行核实。
                bus.publish(AgentEvent.statusUpdate({taskId:ctx.taskId,contextId:ctx.contextId,status:{state:TaskState.TASK_STATE_FAILED,message:undefined,timestamp:undefined},metadata:{executionOutcome:"unconfirmed"}}));
            }finally{stopping.delete(ctx.taskId);inflight.delete(ctx.taskId);bus.finished();}
        },
        async cancelTask(id){
            const handle=inflight.get(id);if(!handle)throw new UnsupportedOperationError("Execution stop is not verified");
            await handle.interrupt();
        },
    };
    const server=createServer();
    await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
    const address=server.address();if(!address || typeof address==="string")throw Error("Loopback endpoint unavailable");
    const base="http://127.0.0.1:"+address.port;
    const url=base+"/rpc";
    const card=AgentCard.fromJSON({name:role,description:"Internal LazyGoal role",version:"1",supportedInterfaces:[{url,protocolBinding:"JSONRPC",protocolVersion:"1.0"}],
        securitySchemes:{localSession:{httpAuthSecurityScheme:{scheme:"Bearer"}}},securityRequirements:[{schemes:{localSession:{list:[]}}}],capabilities:{streaming:false,pushNotifications:false},defaultInputModes:["text/plain"],defaultOutputModes:["text/plain"]});
    class Handler extends DefaultRequestHandler {
        override async sendMessage(params:SendMessageRequest,context:ServerCallContext) {
            const msg=params.message;const key=msg?.metadata?.dispatchKey;
            if(!msg || typeof key!=="string" || !key || !msg.messageId || msg.taskId || msg.role!==Role.ROLE_USER ||
                msg.parts.length!==1 || msg.parts[0]?.mediaType!=="text/plain" || msg.parts[0].content?.$case!=="text" ||
                params.configuration?.returnImmediately!==true || params.tenant || msg.referenceTaskIds.length)throw new RequestMalformedError("Invalid role dispatch");
            const claim=await db.request<{created:boolean;row:TaskRow}>("writer","claimTask",{...scope,key,
                prompt:msg.parts[0].content.value,id:msg.messageId,contextId:msg.contextId});
            if(!claim.created)return decode(claim.row);
            msg.taskId=claim.row.taskId;msg.contextId=claim.row.contextId;
            return super.sendMessage(params,context);
        }
        override async cancelTask(params:CancelTaskRequest,context:ServerCallContext){
            const task=await this.getTask(GetTaskRequest.fromJSON({id:params.id}),context);
            if(task.status?.state===TaskState.TASK_STATE_COMPLETED || task.status?.state===TaskState.TASK_STATE_CANCELED || task.status?.state===TaskState.TASK_STATE_FAILED)return task;
            const handle=inflight.get(params.id);
            if(!handle){
                stopping.add(params.id);
                throw new UnsupportedOperationError("Execution stop is not verified");
            }
            await handle.interrupt(); // 不使用 SDK 在无事件总线时推断的 Canceled。
            return await this.getTask(GetTaskRequest.fromJSON({id:params.id}),context);
        }
    }
    const handler=new JsonRpcTransportHandler(new Handler(card,store,executor,undefined,undefined,undefined,undefined,undefined,{validateInputModes:true}));
    server.on("request",async(req,res)=>{
        if(!sameToken(req.headers.authorization??"","Bearer "+token)){res.writeHead(401).end();return;}
        if(req.url==="/.well-known/agent-card.json" && req.method==="GET"){res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify(AgentCard.toJSON(card)));return;}
        if(req.url!=="/rpc" || req.method!=="POST" || req.headers["a2a-version"]!=="1.0"){res.writeHead(400).end();return;}
        try{
            let size=0;const parts:Buffer[]=[];for await(const part of req){size+=part.length;if(size>128*1024){res.writeHead(413).end();return;}parts.push(part);}
            const body=JSON.parse(Buffer.concat(parts).toString());
            if(!["SendMessage","GetTask","CancelTask"].includes(body.method) || body.params?.tenant){res.writeHead(400).end();return;}
            const result=await handler.handle(body,new ServerCallContext({user:{isAuthenticated:true,userName:owner},tenant:environmentId,requestedVersion:"1.0"}));
            res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify(result));
        }catch{res.writeHead(400).end();}
    });
    const client=await new JsonRpcTransportFactory({fetchImpl:(input,init)=>{
        if(String(input)!==url)throw Error("Invalid role destination");
        const headers=new Headers(init?.headers);headers.set("authorization","Bearer "+token);headers.set("a2a-version","1.0");
        return fetch(input,{...init,headers,redirect:"error"});
    }}).create(url,card);
    return {
        async submit(key:string,work:RoleWork){
            if(!key || key.length>256 || work.identity.environmentId!==environmentId || work.identity.role!==role)throw Error("Invalid dispatch scope");
            const intent=await db.request<{messageId:string;contextId:string}>("writer","intent",{...scope,key,digest:bodyHash(work),work:JSON.stringify(work),
                messageId:randomUUID(),contextId:randomUUID()});
            const result=await client.sendMessage(SendMessageRequest.fromJSON({message:{messageId:intent.messageId,contextId:intent.contextId,role:Role.ROLE_USER,
                metadata:{dispatchKey:key},parts:[{mediaType:"text/plain",text:work.prompt}]},configuration:{returnImmediately:true}}));
            if(!("id" in result))throw Error("Role must return a Task");
            return result;
        },
        get:(id:string)=>client.getTask(GetTaskRequest.fromJSON({id})),
        cancel:(id:string)=>client.cancelTask(CancelTaskRequest.fromJSON({id})),
        async close(){
            await new Promise<void>(r=>{server.close(()=>r());server.closeIdleConnections();});
            await Promise.all([...receipts.values()].map(item=>item.promise));
        }
    };
}
