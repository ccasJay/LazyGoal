import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {openResponsesGate} from "./responses";
import {mkdir,realpath,writeFile,stat} from "node:fs/promises";
import {join} from "node:path";
import {createHash, randomUUID} from "node:crypto";
import type {ThreadStartParams} from "./generated/v2/ThreadStartParams";
import type {ThreadResumeParams} from "./generated/v2/ThreadResumeParams";
import type {ConfigReadParams} from "./generated/v2/ConfigReadParams";
import type {ModelListParams} from "./generated/v2/ModelListParams";
import type {TurnStartParams} from "./generated/v2/TurnStartParams";
import type {DynamicToolCallResponse} from "./generated/v2/DynamicToolCallResponse";
import type {TurnInterruptParams} from "./generated/v2/TurnInterruptParams";
import {AppServerRpc,record} from "./rpc";

import type {WorkIdentity as RoleIdentity} from "../work-contract";
export type Connection = {id:string;endpoint:string;secret:string;revision:number;credential?:()=>Promise<string>};
export type RoleCall = {identity:RoleIdentity;connectionId:string;modelId:string;threadId:string;turnId:string;callId:string;tool:string;args:unknown};
type TurnBinding={threadId:string;turnId:string;processGeneration:string};
type Output = (entry:{threadId:string;turnId:string;item:string;text:string})=>Promise<void>;
type Active = {
    output?:Output|undefined;
    messages:Map<string,{text:string;sent:number}>;
    receipt?:{prompt:string;received:()=>Promise<void>};authorizeSend?:(()=>Promise<void>)|undefined;identity:RoleIdentity;connectionId:string;modelId:string;tools:Set<string>;turnId:string|null;finalText?:string;
    started:ReturnType<typeof Promise.withResolvers<string>>;done:ReturnType<typeof Promise.withResolvers<string>>;
    calls:Map<string,{digest:string;reply:Promise<DynamicToolCallResponse>}>};
const key=(s:string)=>createHash("sha256").update(s).digest("hex").slice(0,26);
const envKey=(id:string)=>"LG_CONNECTION_"+key(id).toUpperCase();
const providerId=(id:string)=>"lg_"+key(id);
const features=["default_mode_request_user_input","send_message_to_user_async","multi_agent","multi_agent_v2","multi_agent_v2_dynamic_tools","agent_message_board","goals","plugins","hooks","codex_hooks","web_search","web_search_request","web_search_cached","search_tool","shell_snapshot","skill_mcp_dependency_install","request_permissions_tool","standalone_web_search","apps","code_mode","js_repl","computer_use","browser_use"];

/** 每个 Environment 独占进程与私有 CODEX_HOME；所有子进程只继承允许清单。 */
export class CodexRoles {
    private active=new Map<string,Active>();
    private readonly owned=new Map<string,Connection>();
    private generation=randomUUID();
    private gates:Awaited<ReturnType<typeof openResponsesGate>>[]=[];
    private constructor(private rpc:AppServerRpc,private home:string,private environmentId:string,connections:Connection[],
        private call:(input:RoleCall)=>Promise<string>) {
        for(const c of connections)this.owned.set(c.id,c);
        rpc.onCall=async(method,p)=>{
            if(method!=="item/tool/call" || typeof p.threadId!=="string" || typeof p.tool!=="string" || typeof p.callId!=="string")throw Error("Denied");
            const bound=this.active.get(p.threadId);
            if(!bound || !bound.tools.has(p.tool) || !p.callId || (p.namespace!=null && p.namespace!==""))throw Error("Unbound tool");
            const turnId=await bound.started.promise;
            if(p.turnId!==turnId || this.active.get(p.threadId)!==bound)throw Error("Stale tool request");
            const digest=JSON.stringify([p.tool,p.arguments]);
            const old=bound.calls.get(p.callId);
            if(old){if(digest!==old.digest)throw Error("Call identifier conflict");return old.reply;}
            const reply=Promise.resolve().then(async()=>({success:true,contentItems:[{type:"inputText" as const,text:await this.call({
                identity:bound.identity,connectionId:bound.connectionId,modelId:bound.modelId,threadId:p.threadId as string,turnId,callId:p.callId as string,tool:p.tool as string,args:p.arguments})}]}));
            bound.calls.set(p.callId,{digest,reply});
            return reply;
        };
        rpc.onNotification=(method,p)=>{
            if(typeof p.threadId!=="string")return;
            const b=this.active.get(p.threadId);if(!b)return;
            if(b.output && (method==="item/agentMessage/delta" || method==="item/completed")){
                const item=method==="item/completed"?record(p.item):undefined;
                if(item && item.type!=="agentMessage")return;
                const itemId=item?item.id:p.itemId;
                const content=item?item.text:p.delta;
                const threadId=p.threadId;
                if(typeof itemId!=="string" || !itemId || itemId.length>256 || typeof content!=="string")return;
                void b.started.promise.then(turnId=>{
                    if(turnId!==p.turnId || this.active.get(threadId)!==b)return;
                    const message=b.messages.get(itemId)??{text:"",sent:0};
                    message.text=(item?content:message.text+content).slice(0,12000);
                    b.messages.set(itemId,message);
                    if(!item && Date.now()-message.sent<120)return;
                    message.sent=Date.now();
                    return b.output!({threadId,turnId,item:itemId,text:message.text});
                }).catch(()=>{});
                return;
            }
            if(method==="item/completed" && b.identity.role==="assistant"){
                const item=record(p.item);
                if(item.type!=="agentMessage" || typeof item.text!=="string" ||
                    (item.phase!=null && item.phase!=="final_answer"))return;
                const text=item.text;
                void b.started.promise.then(id=>{
                    if(id===p.turnId && this.active.get(p.threadId as string)===b && text.trim())
                        b.finalText=text.slice(0,12000);
                }).catch(()=>{});
                return;
            }
            if(method!=="turn/completed")return;
            const turn=record(p.turn);
            void b.started.promise.then(id=>{
                if(id!==turn.id || this.active.get(p.threadId as string)!==b)return;
                if(turn.status==="completed" || turn.status==="interrupted")b.done.resolve(turn.status);
                else b.done.reject(Error("Codex Turn failed"));
            }).catch(()=>{});
        };
        rpc.onDisconnect=()=>{for(const b of this.active.values()){b.started.reject(Error("Unknown Turn"));b.done.reject(Error("Unknown Turn"));}};
    }
    static async launch(options:{binary:string;home:string;environmentId:string;connections:Connection[];models:string[];call:(input:RoleCall)=>Promise<string>}) {
        const {home,environmentId,connections}=options;
        await mkdir(home,{recursive:true,mode:0o700});
        if(await realpath(home)!==home || ((await stat(home)).mode&0o077))throw Error("Invalid private Codex home");
        const env:NodeJS.ProcessEnv={CODEX_HOME:home,HOME:home,PATH:"/usr/bin:/bin",LANG:"C.UTF-8"};
        const catalog=JSON.parse((await promisify(execFile)(options.binary,["debug","models","--bundled"],{env,cwd:home,maxBuffer:32*1024*1024})).stdout);
        if(!Array.isArray(catalog.models) || !catalog.models.length)throw Error("Pinned model capabilities unavailable");
        const template=catalog.models.find((m:{slug:string})=>m.slug==="gpt-5.5");
        if(!template)throw Error("Pinned generic model metadata unavailable");
        // Custom slugs are explicit host selections, never a fallback to the template model.
        catalog.models=[...new Set(options.models)].map((slug,index)=>{
            const exact=catalog.models.find((m:{slug:string})=>m.slug===slug);
            return {...(exact??{...template,context_window:16000,max_context_window:16000,model_messages:null,default_reasoning_level:null}),
                slug,display_name:slug,visibility:"list",priority:index,supported_in_api:true};
        });
        for(const model of catalog.models) {
            model.experimental_supported_tools=[];model.multi_agent_version=null;model.supports_search_tool=false;
            delete model.tool_mode;delete model.default_service_tier;model.use_responses_lite=false;
        }
        const catalogPath=join(home,"role-models.json");
        await writeFile(catalogPath,JSON.stringify(catalog),{mode:0o600});
        const gates:Awaited<ReturnType<typeof openResponsesGate>>[]=[];
        let server:CodexRoles|undefined;
        const config=[
            "model_catalog_json = "+JSON.stringify(catalogPath),
            'default_permissions = ":read-only"','approval_policy = "never"', 'web_search = "disabled"', 'project_doc_max_bytes = 0',
            '[tools.experimental_request_user_input]','enabled = false','[shell_environment_policy]','inherit = "none"','[features]', ...features.map(f=>f+" = false"),
            '[permissions.lazygoal_worker.filesystem]', '":minimal" = "read"', '":workspace_roots" = "write"',
            JSON.stringify(home)+' = "deny"', '[permissions.lazygoal_worker.network]', 'enabled = false',
        ];
        try{for(const c of connections){
            const gate=await openResponsesGate(c.endpoint,c.credential??c.secret,(threadId)=>{
                const active=server?.active.get(threadId);
                if(!active || active.connectionId!==c.id)return;
                const tools=new Set(active.tools);
                if(active.identity.role==="worker")for(const tool of ["exec_command","write_stdin","apply_patch","view_image"])tools.add(tool);
                return {model:active.modelId,tools,authorizeSend:active.authorizeSend,...(active.receipt?{receipt:active.receipt}:{}),restricted:active.identity.role==="worker" && active.tools.has("edit_files")?active.tools:undefined};
            });
            gates.push(gate);
            env[envKey(c.id)]=gate.token;
            config.push("[model_providers."+providerId(c.id)+"]","name = "+JSON.stringify(providerId(c.id)),
                "base_url = "+JSON.stringify(gate.url),"env_key = "+JSON.stringify(envKey(c.id)),
                'wire_api = "responses"', 'requires_openai_auth = false','supports_websockets = false','request_max_retries = 0','stream_max_retries = 0');
        }
        await writeFile(join(home,"config.toml"),config.join("\n")+"\n",{mode:0o600});
        const rpc=new AppServerRpc(options.binary,home,env);
        server=new CodexRoles(rpc,home,environmentId,connections,options.call);
        server.gates=gates;
        try{
            await rpc.initialize();
            const providers=record(await rpc.request("modelProvider/list",{})).data;
            if(!Array.isArray(providers) || connections.some((c,i)=>!providers.some(x=>x.id===providerId(c.id) && x.baseUrl?.replace(/\/$/,"")===gates[i]!.url)))throw Error("Provider identity mismatch");
            return server;
        }catch(error){await rpc.close();throw error;}
        }catch(error){await Promise.all(gates.map(g=>g.close()));throw error;}
    }
    async start(input:{identity:RoleIdentity;connectionId:string;revision:number;modelId:string;cwd:string;prompt:string;authorizeSend?:()=>Promise<void>;onWorkerOutput?:Output;onModelOutput?:(ref:TurnBinding)=>Promise<void>;resumeThreadId?:string;bind?:(ref:{threadId:string;turnId?:string;processGeneration:string})=>Promise<void>;tools:NonNullable<ThreadStartParams["dynamicTools"]>}) {
        const connection=this.owned.get(input.connectionId);
        if(!connection || connection.revision!==input.revision || input.identity.environmentId!==this.environmentId)throw Error("Invalid role binding");
        const worker=input.identity.role==="worker";
        const cwd=worker?await realpath(input.cwd):this.home;
        if(worker && (cwd===this.home || cwd.startsWith(this.home+"/") || this.home.startsWith(cwd+"/")))throw Error("Private Codex home overlaps worktree");
        const view=record(await this.rpc.request("config/read",{includeLayers:true,excludeOrigins:true,cwd} satisfies ConfigReadParams));
        if(!Array.isArray(view.layers) || view.layers.some(layer=>{
            if(layer.disabledReason || !layer.config || Object.keys(layer.config).length===0)return false;
            if(layer.name?.type==="user")return layer.name.file!==join(this.home,"config.toml") || layer.name.profile!=null;
            // The system plugin catalogue is declarative; plugins are disabled in the higher,
            // private user config. No other active system/project setting is admitted.
            if(layer.name?.type==="system")return !Object.keys(layer.config).every(k=>k==="plugins" || k==="marketplaces");
            return !["packagedDefaults","sessionFlags"].includes(layer.name?.type);
        }))throw Error("Unmanaged role configuration is not allowed");
        const provider=providerId(connection.id);
        const modelList=record(await this.rpc.request("model/list",{modelProvider:provider,includeHidden:true,limit:100} satisfies ModelListParams));
        if(!Array.isArray(modelList.data) || !modelList.data.some(m=>m.model===input.modelId))throw Error("Provider model catalogue unavailable");
        // 目录仅描述受控能力；流式请求和回调才证明该端点真的支持选定模型。
        const params:ThreadStartParams={
            modelProvider:provider,model:input.modelId,allowProviderModelFallback:false,cwd,runtimeWorkspaceRoots:worker?[cwd]:[],
            ephemeral:!worker,isolatedDynamicTools:!worker,...(worker?{}:{environments:[]}),selectedCapabilityRoots:[],approvalPolicy:"never",
            ...(worker?{permissions:"lazygoal_worker"}:{sandbox:"read-only"}),
            baseInstructions:"Use only the authorized role tools.",developerInstructions:"Follow the host delegation. Never act as another role.",
            dynamicTools:input.tools,
        };
        if(input.resumeThreadId && !worker)throw Error("An ephemeral role cannot resume");
        const startOrResume = input.resumeThreadId
            ? await this.rpc.request("thread/resume",{threadId:input.resumeThreadId,model:input.modelId,modelProvider:provider,cwd,
                runtimeWorkspaceRoots:[cwd],approvalPolicy:"never",permissions:"lazygoal_worker",excludeTurns:true} satisfies ThreadResumeParams)
            : await this.rpc.request("thread/start",params);
        const started=record(startOrResume);
        const thread=record(started.thread);
        if(started.approvalPolicy!=="never" || record(started.sandbox).networkAccess!==false || typeof thread.id!=="string" || (input.resumeThreadId && thread.id!==input.resumeThreadId) || thread.ephemeral!==!worker || started.model!==input.modelId || started.modelProvider!==provider ||
            started.cwd!==cwd || (!worker && started.isolatedDynamicTools!==true) ||
            (worker && (record(started.activePermissionProfile).id!=="lazygoal_worker" || !Array.isArray(started.runtimeWorkspaceRoots) ||
                started.runtimeWorkspaceRoots.length!==1 || started.runtimeWorkspaceRoots[0]!==cwd)) )throw Error("Role sandbox or binding was not confirmed");
        const active:Active={messages:new Map(),output:worker?input.onWorkerOutput:undefined,authorizeSend:input.authorizeSend,identity:{...input.identity},connectionId:connection.id,modelId:input.modelId,
            tools:new Set(input.tools.flatMap(x=>x.type==="function"?[x.name]:[])),turnId:null,
            started:Promise.withResolvers<string>(),done:Promise.withResolvers<string>(),calls:new Map()};
        // 未结 Turn 的拒绝可以先于调用者得到句柄。
        void active.started.promise.catch(()=>{});void active.done.promise.catch(()=>{});
        this.active.set(thread.id,active);
        const threadId=thread.id;
        if(input.identity.role==="supervisor" && input.onModelOutput)active.receipt={
            prompt:input.prompt,
            received:async()=>{
                const turnId=await active.started.promise;
                if(this.active.get(threadId)!==active || active.turnId!==turnId)return;
                await input.onModelOutput!({threadId,turnId,processGeneration:this.generation});
            }};
        try{
            await input.bind?.({threadId,processGeneration:this.generation});
            const r=record(await this.rpc.request("turn/start",{threadId,input:[{type:"text",text:input.prompt,text_elements:[]}],...(worker?{}:{environments:[]})} satisfies TurnStartParams));
            const id=record(r.turn).id;if(typeof id!=="string")throw Error("Unknown Turn");
            await input.bind?.({threadId,turnId:id,processGeneration:this.generation});
            active.turnId=id;active.started.resolve(id);
            return {threadId,turnId:id,processGeneration:this.generation,finalText:()=>active.finalText,done:active.done.promise.finally(()=>this.active.delete(threadId))};
        }catch(error){active.started.reject(error);active.done.reject(error);this.active.delete(threadId);throw error;}
    }
    async interrupt(threadId:string,turnId:string,processGeneration:string) {
        if(this.generation!==processGeneration || this.active.get(threadId)?.turnId!==turnId)throw Error("Stale interrupt");
        await this.rpc.request("turn/interrupt",{threadId,turnId} satisfies TurnInterruptParams);
    }
    async close(){try{await this.rpc.close();}finally{await Promise.all(this.gates.map(g=>g.close()));}}
}
