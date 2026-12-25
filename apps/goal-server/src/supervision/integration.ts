import {mkdtemp,rm} from "node:fs/promises";
import {join} from "node:path";
import type {SupervisionRuntime} from "./runtime";
import type {RoleOperation} from "./work-contract";
import type {SupervisionRepository} from "../../../../packages/web-contracts/src/wire";
import {git,verifyRepo} from "./workspace";

type Plan={id:string;repository:SupervisionRepository;previous:string;ref:string;versions:Array<{id:string;base:string;version:string}>};

export function collaboration(runtime:SupervisionRuntime):RoleOperation{
    return {name:"coordinate",description:"List peers and requests, request help (optional target), claim or decline a request by id and revision, broadcast, subscribe to a peer version, or release an invitation as supervisor.",
        inputSchema:{type:"object",properties:{action:{type:"string",enum:["list","request","claim","decline","broadcast","subscribe","release"]},
            target:{type:"string"},text:{type:"string"},revision:{type:"integer"}},required:["action"],additionalProperties:false},
        async perform(call){
            const args=call.args as Record<string,unknown>;
            if(Object.entries(args).some(([k,v])=>k==="revision"?!Number.isSafeInteger(v):
                !["target","text","action"].includes(k) || typeof v!=="string" || v.length>4096))throw Error("Invalid collaboration");
            return JSON.stringify(await runtime.db.request("writer","operation",{...call,name:"coordinate"}));
        }};
}

export async function integrate(home:string,plan:Plan){
    const {repository,versions}=plan;
    await verifyRepo(repository);
    const dir=await mkdtemp(join(home,"integration-"));
    const run=(...args:string[])=>git(repository.root,args,join(dir,"index"));
    try{
        let current=repository.baseline;
        for(const item of versions){
            if(await run("rev-parse",item.version+"^")!==item.base)throw Error("Invalid version parent");
            await run("read-tree","-i","-m",item.base,current,item.version);
            if(await run("ls-files","-u"))throw Error("Integration conflict");
            const tree=await run("write-tree");
            current=await run("commit-tree",tree,"-p",current,"-p",item.version,"-m","Integrate "+item.id);
        }
        return current;
    }finally{await rm(dir,{recursive:true,force:true});}
}

export function integration(runtime:SupervisionRuntime):RoleOperation{
    return {name:"integrate",description:"Combine all published versions into the internal candidate. Call before begin_review.",
        inputSchema:{type:"object",properties:{},additionalProperties:false},
        async perform(call){
            if(Object.keys(call.args as object).length)throw Error("No arguments expected");
            const plan=await runtime.db.request<Plan>("writer","operation",{...call,name:"integrate"});
            const {identity}=call;
            const {id,repository,previous,ref}=plan;
            let version:string;
            try{version=await integrate(runtime.home,plan);}
            catch{
                await runtime.db.request("writer","integrationFailed",{identity,id});
                return "Integration blocked. Inspect conflicting versions and request rework.";
            }
            await runtime.db.request("writer","integrationIntent",{identity,id,version});
            await verifyRepo(repository);
            await git(repository.root,["update-ref",ref,version,previous||"0".repeat(version.length)]);
            if(await git(repository.root,["rev-parse",ref])!==version)throw Error("Integration changed");
            await runtime.db.request("writer","integrated",{identity,id,version});
            return version;
        }};
}
