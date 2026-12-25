import {scheduler} from "./scheduler";
import {assistant} from "./brief";
import { join } from "node:path";
import { repositoryIdentity } from "./repository";
import { ChatGPTPlan,planErrorCode } from "../chatgpt-plan";
import { SupervisionRuntime } from "./runtime";
import { supervisionCommandBinding } from "../../../../packages/web-contracts/src/index";
import type { SupervisionCommand, SupervisionSnapshot } from "../../../../packages/web-contracts/src/wire";
import type { HttpServiceMiddleware } from "../../../../packages/http/src/index";
import { SupervisionDatabase } from "./database";

export const roleNames = ["assistant","supervisor","worker","verifier"] as const;
const bounded = (s: string, limit: number) => s.length > 0 && s.trim() === s && s.length <= limit;

export function validEndpoint(text: string) {
    const url = new URL(text);
    if (url.username || url.password || url.search || url.hash ||
        !(url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1","[::1]","localhost"].includes(url.hostname)))) {
        throw Error("Responses endpoint requires HTTPS or loopback HTTP");
    }
    return url.href.replace(/\/$/,"");
}

async function apply(db: SupervisionDatabase, command: Exclude<SupervisionCommand,{environmentId:string}>) {
    if (command.kind === "connection") {
        if (!bounded(command.label,150) || !bounded(command.secret,8192) || (command.id === undefined) !== (command.revision === undefined))
            throw Error("Invalid Responses connection");
        await db.request("writer","connection",{...command,endpoint:validEndpoint(command.endpoint)});
    } else {
        if (!bounded(command.name,150) || !Number.isSafeInteger(command.workers) || command.workers < 1 ||
            !roleNames.every(role => {
                const b = command.bindings[role];
                return b.profileId === role && bounded(b.connectionId,128) && bounded(b.modelId,256) &&
                    Number.isSafeInteger(b.revision) && b.revision > 0;
            })) throw Error("Invalid environment configuration");
        const repository = await repositoryIdentity(command.root);
        await db.request("writer","environment",{ ...command,repository });
    }
}

/** 仅挂载在 Desktop 的来源与 Bearer 门控之后；与旧项目库没有读写交集。 */
export function createSupervisionManagement(home: string,binary?:string) {
    const db = new SupervisionDatabase(join(home,"supervision"));
    const login=new ChatGPTPlan({LAZYGOAL_HOME:join(home,"supervision")},async models=>{
        await db.request("writer","loginModels",{models:models?.map(m=>m.id)??[]});
    });
    const runtime=new SupervisionRuntime(db,join(home,"supervision"),binary,login);
    const interact=assistant(runtime);
    const schedule=scheduler(runtime);
    const middleware: HttpServiceMiddleware = async (ctx,next) => {
        if(ctx.req.path==="/api/supervision/login" || ctx.req.path==="/api/supervision/login/models"){
            ctx.header("cache-control","no-store");
            try{
                if(ctx.req.path.endsWith("/models"))return ctx.req.method==="POST"?ctx.json(await login.refreshModels()):ctx.json({error:"method_not_allowed"},405);
                switch(ctx.req.method){
                    case "GET":return ctx.json(await login.status());
                    case "POST":return ctx.json({authorizationURL:(await login.start()).href});
                    case "PATCH":login.cancel();return ctx.json(await login.status());
                    case "DELETE":return ctx.json(await login.disconnect());
                    default:return ctx.json({error:"method_not_allowed"},405);
                }
            }catch(error){return ctx.json({error:planErrorCode(error)},409);}
        }
        if (ctx.req.path !== "/api/supervision") return next();
        ctx.header("cache-control","no-store");
        if (ctx.req.method !== "GET" && ctx.req.method !== "POST") return ctx.json({error:"method_not_allowed"},405);
        try{await schedule.open();}
        catch{return ctx.json({error:"unsupported_or_unavailable_supervision_database"},409);}
        if (ctx.req.method === "POST") {
            const parsed = supervisionCommandBinding.read(await ctx.req.json().catch(()=>null),"reject");
            if (!parsed.ok) return ctx.json({error:"invalid_supervision_command"},400);
            try {
                const command=parsed.data;
                if(command.kind==="control"){
                    const pending=schedule.control(command);
                    const committed=await Promise.race([pending.then(()=>true),new Promise<false>(resolve=>setTimeout(()=>resolve(false),100))]);
                    if(!committed){
                        const snapshot=await db.request<SupervisionSnapshot>("reader","snapshot");
                        const goal=snapshot.environments.find(e=>e.id===command.environmentId)?.desk.goals.find(g=>g.id===command.goalId);
                        if(goal)goal.reason="Control requested. Waiting for confirmation.";
                        return ctx.json(snapshot,202);
                    }
                }else if("environmentId" in command){
                    await interact(command);
                    schedule.wake();
                }else await apply(db,command);
            }
            catch { return ctx.json({error:"supervision_command_rejected"},409); }
        }
        try { return ctx.json(await db.request<SupervisionSnapshot>("reader","snapshot")); }
        catch { return ctx.json({error:"unsupported_or_unavailable_supervision_database"},409); }
    };
    return {db,runtime,middleware,async close(){await schedule.close();await runtime.close();await login.close();await db.close();}};
}
