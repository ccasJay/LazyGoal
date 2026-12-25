import {mkdtemp,rm} from "node:fs/promises";
import {join} from "node:path";
import type {SupervisionBrief,SupervisionRepository} from "../../../../packages/web-contracts/src/wire";
import type {SupervisionRuntime} from "./runtime";
import type {RoleOperation} from "./work-contract";
import {Workspaces,git,verifyRepo} from "./workspace";
import {runConfined} from "./native";

type CheckPlan={id:string;candidate:string;repository:SupervisionRepository;checks:SupervisionBrief["checks"]};

export function reviewTools(runtime:SupervisionRuntime,trees:Workspaces,controllers:Map<string,AbortController>){
    const {db}=runtime;
    function tool(name:string,description:string):RoleOperation{
        const decide=name==="decide_review";
        return {name,description,inputSchema:{type:"object",properties:decide?{accept:{type:"boolean"}}:{},
            required:decide?["accept"]:[],additionalProperties:false},
            async perform(call){
                const args=call.args as Record<string,unknown>;
                if(decide?Object.keys(args).length!==1 || typeof args.accept!=="boolean":Object.keys(args).length!==0)
                    throw Error("Invalid review arguments");
                const {identity}=call;
                if(decide || name==="begin_review"){
                    const target=await db.request<{root:string;candidate:string}>("reader","reviewTarget",identity);
                    if(!target.candidate || await git(target.root,["rev-parse","refs/lazygoal/integration/"+identity.goalId])!==target.candidate)
                        throw Error("Candidate changed");
                    return JSON.stringify(await db.request("writer","operation",{...call,name,candidate:target.candidate}));
                }
                const plan=await db.request<CheckPlan>("writer","operation",{...call,name});
                if(name!=="run_checks")return JSON.stringify(plan);
                const controller=new AbortController();
                controllers.set(identity.attemptId,controller);
                const results=[];
                try{
                    await verifyRepo(plan.repository);
                    for(const check of plan.checks){
                        const dir=await mkdtemp(join(runtime.home,"verify-"));
                        try{
                            await trees.checkout(plan.repository.root,plan.candidate,dir);
                            await db.request("writer","checkIntent",{identity,id:plan.id,index:results.length});
                            const proof=await runConfined(dir,check.executable,check.args,[],controller.signal);
                            results.push(proof);
                            await db.request("writer","checkProof",{identity,id:plan.id,index:results.length-1,proof});
                        }finally{await rm(dir,{recursive:true,force:true});}
                    }
                    return JSON.stringify(await db.request("writer","checksComplete",{identity,id:plan.id}));
                }finally{controllers.delete(identity.attemptId);}
            }};
    }
    return {
        supervisor:[tool("begin_review","Freeze the integrated candidate and dispatch an independent verifier."),
            tool("read_review","Read current independent evidence before making a decision."),
            tool("decide_review","Accept only if every authorized check passed. Otherwise reject to return failed work to its owner.")],
        verifier:[tool("run_checks","Run every authorized check on a clean read-only candidate. Return the evidence to the supervisor.")]
    };
}
