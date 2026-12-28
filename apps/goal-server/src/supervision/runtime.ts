import {verifyBaseline} from "./exploration";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {realpath} from "node:fs/promises";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import type {SupervisionSnapshot,SupervisionRoles} from "../../../../packages/web-contracts/src/wire";
import {SupervisionDatabase} from "./database";
import {repositoryIdentity} from "./repository";
import {CodexRoles,type Connection,type RoleCall} from "./codex/roles";
import {openRoleChannel} from "./role-channel";
import type {ChatGPTPlan} from "../chatgpt-plan";
import type {WorkIdentity,RoleExecutor,RoleWork,RoleOperation} from "./work-contract";

const git=promisify(execFile);
type Channel=Awaited<ReturnType<typeof openRoleChannel>>;
type Env=SupervisionSnapshot["environments"][number];
type RunInput={key:string;identity:WorkIdentity;prompt:string};
const safeId=(id:string)=>/^[A-Za-z0-9_-]{1,128}$/.test(id);
const roleTool={type:"function" as const,name:"show_status",description:"Read the public state of this authorized role.",inputSchema:{type:"object",properties:{},additionalProperties:false}};

/** 宿主中唯一的角色执行接线。Desktop 只管理登记信息，不能直接提交此处的派工命令。 */
export class SupervisionRuntime {
    private channels=new Map<string,Promise<Channel>>();
    private engines=new Map<string,{key:string;engine:Promise<CodexRoles>}>();
    private closed=false;
    private callbacks=new Set<Promise<unknown>>();
    onSettled=()=>{};
    private readonly operations=new Map<WorkIdentity["role"],readonly RoleOperation[]>();
    /** 在创建任何角色通道前绑定领域操作；不能动态扩大已启动的角色能力。 */
    registerOperations(role:WorkIdentity["role"],ops:readonly RoleOperation[]){
        if(this.closed || this.channels.size || this.operations.has(role))throw Error("Role operations are frozen");
        const names=new Set<string>(["show_status","exec_command","write_stdin","apply_patch","view_image"]);
        for(const op of ops){
            if(!/^[a-z][a-z0-9_]{0,63}$/.test(op.name) || names.has(op.name) || op.inputSchema.type!=="object" || op.inputSchema.additionalProperties!==false)throw Error("Invalid role operation");
            names.add(op.name);
        }
        this.operations.set(role,ops.map(op=>({...op,inputSchema:structuredClone(op.inputSchema)})));
    }
    constructor(readonly db:SupervisionDatabase,readonly home:string,
        readonly binary=fileURLToPath(new URL(import.meta.url.endsWith(".ts")?"../../build/sidecar/codex/bin/codex":"./codex/bin/codex",import.meta.url)),private login?:Pick<ChatGPTPlan,"accessToken">) {}
    private async environment(id:string) {
        const snap=await this.db.request<SupervisionSnapshot>("reader","snapshot");
        const env=snap.environments.find(x=>x.id===id);
        if(!env)throw Error("Environment is not registered");
        return env;
    }
    private async verify(env:Env) {
        const repository=await repositoryIdentity(env.repository.root);
        for(const k of ["root","device","inode","gitDir","gitDevice","gitInode"] as const){
            if(env.repository[k]!==repository[k])throw Error("Registered repository identity changed");
        }
    }
    private async connections(env:Env) {
        const ids=new Set(Object.values(env.bindings).map(x=>x.connectionId));
        const list=await Promise.all([...ids].map(id=>this.db.request<Connection|null>("reader","connection",{id})));
        if(Object.values(env.bindings).some(binding=>
            !list.some(connection=>connection?.id===binding.connectionId && connection.revision===binding.revision)))
            throw Error("Connection unavailable or changed");
        return (list as Connection[]).map(c=>{
            if(c.id!=="codex-login")return c;
            if(!this.login || c.endpoint!=="https://api.openai.com/v1" || c.secret!=="")throw Error("Managed login binding changed");
            return {...c,credential:()=>this.login!.accessToken()};
        });
    }
    private async roleDirectory(env:Env,id:WorkIdentity) {
        if(id.role!=="worker")return join(this.home,"codex",env.id);
        if(!id.delegationId || !safeId(id.delegationId))throw Error("Worker requires an authorized delegation");
        const dir=join(this.home,"worktrees",env.id,id.delegationId);
        if(await realpath(dir)!==dir || dir===env.repository.root)throw Error("Invalid delegation worktree");
        const info=await repositoryIdentity(dir);
        if(info.gitDir===env.repository.gitDir)throw Error("Worker requires a linked worktree");
        const common=async(root:string)=>realpath((await git("git",["-C",root,"rev-parse","--path-format=absolute","--git-common-dir"],
            {timeout:4000,env:{PATH:process.env.PATH,GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:"/dev/null"}})).stdout.trimEnd());
        if(await common(dir)!==await common(env.repository.root))throw Error("Delegation repository changed");
        return dir;
    }
    private async engine(env:Env){
        const connections=await this.connections(env);
        if(this.closed)throw Error("Runtime closed");
        const key=JSON.stringify(env.bindings);
        const prev=this.engines.get(env.id);
        if(prev?.key===key)return await prev.engine;
        const launch=()=>CodexRoles.launch({binary:this.binary,home:join(this.home,"codex",env.id),environmentId:env.id,connections,models:Object.values(env.bindings).map(b=>b.modelId),
            call:async(call:RoleCall)=>{
                if(!call.args || typeof call.args!=="object" || Array.isArray(call.args))throw Error("Invalid role arguments");
                const current=await this.environment(call.identity.environmentId);if(call.identity.role!=="assistant")await this.verify(current);
                const r=await this.db.request<{phase:string;threadId:string;turnId:string;role:string;goal:string|null;delegation:string|null}|null>("reader","codexRun",call.identity);
                if(!r || r.phase!=="running" || r.role!==call.identity.role || r.goal!==call.identity.goalId || r.delegation!==call.identity.delegationId ||
                    r.threadId!==call.threadId || r.turnId!==call.turnId)throw Error("Stale callback");
                const binding=current.bindings[call.identity.role];
                if(binding.connectionId!==call.connectionId || binding.modelId!==call.modelId)throw Error("Role identity changed");
                const connection=await this.db.request<Connection|null>("reader","connection",{id:binding.connectionId});
                if(!connection || connection.revision!==binding.revision)throw Error("Connection changed");
                if(call.tool!=="show_status"){
                    const op=this.operations.get(call.identity.role)?.find(op=>op.name===call.tool);
                    if(!op)throw Error("Unauthorized role operation");
                    // The domain implementation validates the fields, rechecks authorization and
                    // commits its action and receipt together; a model schema is not authorization.
                    if(this.closed)throw Error("Runtime closed");
                    const callback=op.perform(call);
                    this.callbacks.add(callback);
                    try{return await callback;}finally{this.callbacks.delete(callback);}
                }
                if(Object.keys(call.args).length)throw Error("Unknown status fields");
                return JSON.stringify({environmentId:env.id,role:call.identity.role,attemptId:call.identity.attemptId});
            }});
        // 模型目录在进程启动时加载。同一环境的旧进程退出后才能重写私有目录。
        const engine=prev ? prev.engine.then(engine=>engine.close()).then(launch) : launch();
        this.engines.set(env.id,{key,engine});
        try{return await engine;}catch(error){if(this.engines.get(env.id)?.engine===engine)this.engines.delete(env.id);throw error;}
    }
    private execute:RoleExecutor=async work=>{
        try{return await this.start(work);}
        catch(error){
            await this.db.request("writer","dispatchFailedIfManaged",work.identity);
            this.onSettled();
            throw error;
        }
    };
    private async start(work:RoleWork):Promise<Awaited<ReturnType<RoleExecutor>>>{
        if(this.closed)throw Error("Runtime closed");
        const env=await this.environment(work.identity.environmentId);if(work.identity.role!=="assistant")await this.verify(env);
        const binding=env.bindings[work.identity.role];
        if(binding.connectionId!==work.connectionId || binding.revision!==work.revision || binding.modelId!==work.modelId ||
            await this.roleDirectory(env,work.identity)!==work.cwd)throw Error("Dispatch binding changed");
        if(work.connectionId==="codex-login" && !(await this.db.request<string[]>("reader","loginModels")).includes(work.modelId))throw Error("Login model unavailable");
        const engine=await this.engine(env);
        const resume=await this.db.request<string|null>("writer","reserveRun",work);
        const finish=async(phase:string,binding?:{threadId:string;turnId:string;processGeneration:string},finalText?:string)=>{
            await this.db.request("writer","finishRun",{identity:work.identity,phase,...(binding??{}),finalText});
            this.onSettled();
        };
        try {
            const run=await engine.start({...work,
                onWorkerOutput:async entry=>{
                    if(!this.closed)await this.db.request("writer","workerOutput",{identity:work.identity,...entry});
                },
                ...(work.identity.role==="assistant"?{authorizeSend:async()=>{
                const grant=await this.db.request<{id:string;repository:Env["repository"]}|null>("reader","chatOutbound",work.identity);
                if(grant)try{await verifyBaseline(grant.repository);}catch{
                    await this.db.request("writer","expireGrant",{env:work.identity.environmentId,id:grant.id});
                    await this.db.request("reader","chatOutbound",work.identity);
                }
                if(grant)await this.db.request("reader","chatOutbound",work.identity);
            }}:{}),...(work.identity.role==="supervisor"?{onModelOutput:async ref=>{
                if(this.closed)return;
                const receipt=this.db.request("writer","receiveGuidance",{identity:work.identity,...ref});
                this.callbacks.add(receipt);
                try{await receipt;}finally{this.callbacks.delete(receipt);}
            }}:{}),...(resume?{resumeThreadId:resume}:{}),tools:[roleTool,...(this.operations.get(work.identity.role)??[]).map(op=>({type:"function" as const,name:op.name,description:op.description,inputSchema:op.inputSchema as typeof roleTool.inputSchema}))],
                bind:async ref=>{await this.db.request("writer","bindRun",{identity:work.identity,...ref});}});
            const binding={threadId:run.threadId,turnId:run.turnId,processGeneration:run.processGeneration};
            return {done:run.done.then(async state=>{if(state!=="completed" && state!=="interrupted")throw Error("Unknown state");await finish(state,binding,work.identity.role==="assistant"?run.finalText():undefined);return state;},
                async error=>{await finish("unknown",binding);throw error;}),interrupt:()=>engine.interrupt(run.threadId,run.turnId,run.processGeneration)};
        } catch(error){await finish("unknown");throw error;}
    };
    private channel(env:string,role:keyof SupervisionRoles){
        if(this.closed)throw Error("Runtime closed");
        const key=JSON.stringify([env,role]);
        let channel=this.channels.get(key);
        if(!channel){channel=openRoleChannel(this.db,env,role,this.execute);this.channels.set(key,channel);
            void channel.catch(()=>this.channels.delete(key));}
        return channel;
    }
    async submit(input:RunInput){
        const {identity,prompt,key}=input;
        const env=await this.environment(identity.environmentId);if(identity.role!=="assistant")await this.verify(env);
        if(!safeId(identity.attemptId) || !safeId(identity.generation) || !Object.hasOwn(env.bindings,identity.role))throw Error("Invalid role identity");
        const binding=env.bindings[identity.role];
        const work:RoleWork={identity,prompt,connectionId:binding.connectionId,revision:binding.revision,modelId:binding.modelId,cwd:await this.roleDirectory(env,identity)};
        return (await this.channel(env.id,identity.role)).submit(key,work);
    }
    async get(environmentId:string,role:keyof SupervisionRoles,id:string){return (await this.channel(environmentId,role)).get(id);}
    async cancel(environmentId:string,role:keyof SupervisionRoles,id:string){return (await this.channel(environmentId,role)).cancel(id);}
    async drainCallbacks(){
        while(this.callbacks.size)await Promise.allSettled([...this.callbacks]);
    }
    async close(){
        this.closed=true;
        await Promise.all([...this.engines.values()].map(x=>x.engine.then(e=>e.close(),()=>{})));
        await Promise.allSettled(this.callbacks);
        await Promise.all([...this.channels.values()].map(x=>x.then(c=>c.close(),()=>{})));
    }
}
