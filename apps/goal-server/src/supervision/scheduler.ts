import {reviewTools} from "./review";
import {reconcile} from "./recovery";
import type {SupervisionCommand} from "../../../../packages/web-contracts/src/wire";
import {collaboration,integration} from "./integration";
import {Workspaces,type Workspace} from "./workspace";
import {workerTools} from "./worker";
import type {SupervisionRuntime} from "./runtime";
import type {RoleOperation} from "./work-contract";
import {writableFile} from "./brief";

type Dispatch=Parameters<SupervisionRuntime["submit"]>[0] & {work?:Workspace};

export function scheduler(runtime:SupervisionRuntime){
    const {db}=runtime;
    const trees=new Workspaces(runtime.home);
    const controllers=new Map<string,AbortController>();
    const review=reviewTools(runtime,trees,controllers);
    runtime.registerOperations("verifier",review.verifier);
    runtime.registerOperations("worker",[...workerTools(runtime,trees,controllers),collaboration(runtime)]);
    let closed=false;
    let requested=false;
    let loop:Promise<void>|undefined;
    const pending=new Set<Promise<void>>();
    const delegate:RoleOperation={
        name:"delegate",description:"Assign one implementation responsibility and its exact authorized relative files. Use separate workers only for independent work.",
        inputSchema:{type:"object",properties:{instruction:{type:"string"},files:{type:"array",items:{type:"string"}}},
            required:["instruction","files"],additionalProperties:false},
        async perform(call){
            const x=call.args as Record<string,unknown>;
            if(Object.keys(x).length!==2 || typeof x.instruction!=="string" || !x.instruction.trim() || x.instruction.length>4096 ||
                !Array.isArray(x.files) || !x.files.length || x.files.length>64 ||
                x.files.some(p=>typeof p!=="string" || !writableFile(p)))throw Error("Invalid delegation");
            const result=await db.request("writer","operation",{...call,name:"delegate"});
            wake();
            return JSON.stringify(result);
        }
    };
    runtime.registerOperations("supervisor",[delegate,collaboration(runtime),integration(runtime),...review.supervisor]);
    async function dispatch(input:Dispatch){
        const {identity}=input;
        try{
            if(input.work){
                const receipt=await trees.prepare(input.work);
                if(!await db.request("writer","prepared",{identity,receipt}))throw Error("Preparation stopped");
            }
            const task=await runtime.submit(input);
            if(await db.request("writer","dispatched",{identity,task:task.id}))
                await runtime.cancel(identity.environmentId,identity.role,task.id);
        }catch{
            await db.request("writer","dispatchFailed",{identity});
        }
    }
    async function drain(){
        while(requested && !closed){
            requested=false;
            for(;;){
                const input=await db.request<Dispatch|null>("writer","nextTurn");
                if(!input || closed)break;
                const work=dispatch(input).finally(()=>pending.delete(work));
                pending.add(work);
                void work.catch(()=>{closed=true;});
            }
        }
    }
    function wake(){
        if(closed)return;
        requested=true;
        loop??=drain().catch(()=>{closed=true;}).finally(()=>{
            loop=undefined;
            if(requested)wake();
        });
    }
    runtime.onSettled=wake;
    let ready:Promise<void>|undefined;
    let opening:Promise<void>|undefined;
    let online=false;
    let shuttingDown=false;
    let gate:ReturnType<typeof Promise.withResolvers<void>>|undefined;
    function open(){
        if(ready)return ready;
        let attempt:Promise<void>;
        attempt=reconcile(db,trees).then(()=>{online=true;wake();}).finally(()=>{if(opening===attempt)opening=undefined;});
        opening=attempt;
        ready=attempt;
        return attempt;
    }
    function abortWork(){
        closed=true;
        for(const controller of controllers.values())controller.abort();
    }
    function freeze(){
        abortWork();
        if(online && !gate){
            gate=Promise.withResolvers<void>();
            gate.promise.catch(()=>undefined);
            ready=gate.promise;
        }
    }
    db.onFreeze=freeze;
    db.onRecoveryFailed=error=>{
        if(shuttingDown)return;
        const current=gate;
        gate=undefined;
        ready=undefined;
        if(current)current.reject(error);
    };
    db.onRecovered=async request=>{
        if(shuttingDown)return;
        await runtime.drainCallbacks();
        await loop?.catch(()=>undefined);
        await Promise.allSettled([...pending]);
        await reconcile(db,trees,request);
    };
    db.onResume=()=>{
        if(shuttingDown)return;
        closed=false;
        online=true;
        const current=gate;
        gate=undefined;
        if(current){
            ready=current.promise;
            current.resolve();
            wake();
        }else if(!opening){
            ready=Promise.resolve();
            wake();
        }
    };
    async function control(command:Extract<SupervisionCommand,{kind:"control"|"original"}>){
        const tasks=await db.request<Array<{attempt:string;role:Dispatch["identity"]["role"];task:string|null}>>("writer",command.kind==="original"?"chooseOriginal":"control",command);
        for(const target of tasks){
            controllers.get(target.attempt)?.abort();
            if(target.task)void runtime.cancel(command.environmentId,target.role,target.task).catch(()=>{});
        }
        wake();
    }
    return {open,wake,control,async close(){
        shuttingDown=true;
        abortWork();
        gate?.resolve();
        gate=undefined;
        await ready?.catch(()=>{});
        await opening?.catch(()=>{});
        await loop?.catch(()=>{});
        await Promise.allSettled([...pending]);
    }};
}
