import type {RoleOperation} from "./work-contract";
import type {SupervisionRuntime} from "./runtime";
import {writableFile} from "./brief";
import {Workspaces,checkFile,git,type Workspace} from "./workspace";
import {runConfined} from "./native";

export function workerTools(runtime:SupervisionRuntime,trees:Workspaces,controllers:Map<string,AbortController>){
    function tool(name:string,description:string,field?:string):RoleOperation{
        return {name,description,inputSchema:{type:"object",properties:field?{[field]:{type:"string"}}:{},
            required:field?[field]:[],additionalProperties:false},
            async perform(call){
                const args=call.args as Record<string,unknown>;
                const arg=field?args[field]:"";
                if(Object.keys(args).length!==(field?1:0) || typeof arg!=="string" || arg.length>48000 ||
                    arg.includes("\0") || field==="path" && !writableFile(arg))throw Error("Invalid operation");
                const {identity}=call;
                const {id,work}=await runtime.db.request<{id:string;work:Workspace}>("writer","operation",{...call,name});
                if(name==="request_file")return "Request recorded. End this turn and wait for the user's decision.";
                const controller=new AbortController();
                controllers.set(identity.attemptId,controller);
                const finish=(proof:unknown)=>runtime.db.request<boolean>("writer","effectDone",{identity,id,proof});
                let launched=false;
                try{
                    await trees.inspect(work);
                    const dir=trees.directory(work);
                    if(name==="read_file"){
                        const text=await trees.read(work,arg);
                        if(!await finish({read:true}))throw Error("Read cancelled");
                        return text;
                    }
                    if(name==="edit_files"){
                        for(const file of work.files)await checkFile(dir,file,true);
                        launched=true;
                        const proof=await runConfined(dir,runtime.binary,["--codex-run-as-apply-patch",arg],work.files,controller.signal);
                        if(!await finish(proof))throw Error("Edit cancelled");
                        return proof.code===0?"Patch applied":"Patch denied or invalid. Check paths and context.";
                    }
                    const version=await trees.publish(work);
                    const ref="refs/lazygoal/versions/"+id;
                    await runtime.db.request("writer","pinIntent",{identity,id,version,ref});
                    launched=true;
                    await git(work.repository.root,["update-ref",ref,version,"0".repeat(version.length)]);
                    if(await git(work.repository.root,["rev-parse",ref])!==version || !await finish({version,ref}))throw Error("Publication unconfirmed");
                    return version;
                }catch(error){
                    if(!launched)await finish({failed:true}).catch(()=>{});
                    throw error;
                }finally{controllers.delete(identity.attemptId);}
            }};
    }
    return [
        tool("read_file","Read one repository file by relative path.","path"),
        tool("edit_files","Apply a Codex patch. Use *** Begin Patch, *** Add File: path or *** Update File: path, and *** End Patch. Only authorized files are writable.","patch"),
        tool("request_file","Ask for one more writable relative path, then stop and wait.","path"),
        tool("publish","Publish the verified edits as a version and end this turn.")
    ];
}
