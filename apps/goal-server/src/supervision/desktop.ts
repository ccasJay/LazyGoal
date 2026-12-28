import { acceptedResults } from "./results";
import {scheduler} from "./scheduler";
import {assistant} from "./brief";
import { join } from "node:path";
import { repositoryIdentity } from "./repository";
import { ChatGPTPlan,planErrorCode } from "../chatgpt-plan";
import { SupervisionRuntime } from "./runtime";
import { supervisionCommandBinding, OPENCODE_GO_RESPONSES_BASE_URL } from "../../../../packages/web-contracts/src/index";
import type { OpenCodeGoModelCatalog, SupervisionCommand, SupervisionSnapshot } from "../../../../packages/web-contracts/src/wire";
import type { HttpServiceMiddleware } from "../../../../packages/http/src/index";
import { SupervisionDatabase } from "./database";
import { openCodeGoModels, OpenCodeGoCatalogError } from "./opencode-go";
import type { Connection } from "./codex/roles";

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

async function getConnection(db: SupervisionDatabase, id: string, revision: number) {
    const connection = await db.request<Connection | null>("reader", "connection", {id});
    if (!connection || connection.revision !== revision) throw Error("Connection changed");
    return connection;
}

async function goCatalog(db: SupervisionDatabase, connection: Connection): Promise<OpenCodeGoModelCatalog> {
    if (connection.endpoint !== OPENCODE_GO_RESPONSES_BASE_URL) throw Error("Not an OpenCode Go connection");
    const models = await openCodeGoModels(connection.secret);
    await getConnection(db, connection.id, connection.revision);
    return {connectionId: connection.id, revision: connection.revision, models};
}

async function apply(db: SupervisionDatabase, command: Exclude<SupervisionCommand,{environmentId:string}>) {
    if (command.kind === "connection") {
        if (!bounded(command.label,150) || !bounded(command.secret,8192) || (command.id === undefined) !== (command.revision === undefined))
            throw Error("Invalid Responses connection");
        const endpoint = validEndpoint(command.endpoint);
        if (endpoint === OPENCODE_GO_RESPONSES_BASE_URL) await openCodeGoModels(command.secret);
        await db.request("writer","connection",{...command,endpoint});
    } else {
        if ((command.kind === "environment" && (!bounded(command.name,150) || !Number.isSafeInteger(command.workers) || command.workers < 1)) ||
            !roleNames.every(role => {
                const b = command.bindings[role];
                return b.profileId === role && bounded(b.connectionId,128) && bounded(b.modelId,256) &&
                    Number.isSafeInteger(b.revision) && b.revision > 0;
            })) throw Error("Invalid environment configuration");
        const catalogs = new Map<string, OpenCodeGoModelCatalog>();
        for (const binding of Object.values(command.bindings)) {
            const connection = await getConnection(db, binding.connectionId, binding.revision);
            if (connection.endpoint !== OPENCODE_GO_RESPONSES_BASE_URL) continue;
            let catalog = catalogs.get(connection.id);
            if (!catalog) {
                catalog = await goCatalog(db, connection);
                catalogs.set(connection.id, catalog);
            }
            if (!catalog.models.some(model => model.id === binding.modelId))
                throw new OpenCodeGoCatalogError("opencode_go_model_unavailable");
        }
        if (command.kind === "models") {
            await db.request("writer","models",command);
            return;
        }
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
        if (ctx.req.path === "/api/supervision/opencode-go/models") {
            if (ctx.req.method !== "GET") return ctx.json({error:"method_not_allowed"},405);
            const id = ctx.req.query("connectionId") ?? "";
            const revision = Number(ctx.req.query("revision"));
            if (!bounded(id,128) || !Number.isSafeInteger(revision) || revision < 1)
                return ctx.json({error:"invalid_supervision_command"},400);
            try {
                await schedule.open();
                return ctx.json(await goCatalog(db, await getConnection(db,id,revision)));
            } catch (error) {
                return ctx.json({error:error instanceof OpenCodeGoCatalogError ? error.code : "supervision_command_rejected"},409);
            }
        }
        if (ctx.req.path === "/api/supervision/detail") {
            if (ctx.req.method !== "GET") return ctx.json({error:"method_not_allowed"},405);
            const environmentId = ctx.req.query("environmentId") ?? "";
            const goalId = ctx.req.query("goalId") ?? "";
            const workerId = ctx.req.query("workerId");
            if (!bounded(environmentId,128) || !bounded(goalId,128) || (workerId !== undefined && !bounded(workerId,128)))
                return ctx.json({error:"invalid_detail_request"},400);
            try {
                await schedule.open();
                const scope = {environmentId,goalId,workerId};
                if (workerId) return ctx.json(await db.request("reader","detail",scope));
                return ctx.json(await acceptedResults(await db.request("reader","detail",scope)));
            } catch {
                return ctx.json({error:"detail_unavailable"},409);
            }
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
                if(command.kind==="control" || command.kind==="original"){
                    const pending=schedule.control(command);
                    const committed=await Promise.race([pending.then(()=>true),new Promise<false>(resolve=>setTimeout(()=>resolve(false),100))]);
                    if(!committed){
                        const snapshot=await db.request<SupervisionSnapshot>("reader","snapshot");
                        const goal=snapshot.environments.find(e=>e.id===command.environmentId)?.desk.goals.find(g=>g.id===command.goalId);
                        if(goal)goal.reason="Control requested. Waiting for confirmation.";
                        return ctx.json(snapshot,202);
                    }
                    if(command.kind==="original" && command.choice==="cancel"){
                        const snapshot=await db.request<SupervisionSnapshot>("reader","snapshot");
                        const original=snapshot.environments.find(e=>e.id===command.environmentId)?.desk.goals.find(g=>g.id===command.goalId);
                        return ctx.json(snapshot,original?.state==="stopping"?202:200);
                    }
                }else if("environmentId" in command){
                    await interact(command);
                    schedule.wake();
                }else await apply(db,command);
            }
            catch (error) {
                if(error instanceof Error && error.message==="Environment busy")return ctx.json({error:"environment_busy"},409);
                const stale=error instanceof Error && ["Proposal changed","Proposal is no longer pending","Stale exploration request","Stale decision","Decision closed"].includes(error.message);
                return ctx.json({error:error instanceof OpenCodeGoCatalogError?error.code:stale?"stale_supervision_decision":error instanceof Error && error.message==="Decision unavailable"?"supervision_decision_unavailable":"supervision_command_rejected"},409);
            }
        }
        try { return ctx.json(await db.request<SupervisionSnapshot>("reader","snapshot")); }
        catch { return ctx.json({error:"unsupported_or_unavailable_supervision_database"},409); }
    };
    return {db,runtime,middleware,async close(){await schedule.close();await runtime.close();await login.close();await db.close();}};
}
