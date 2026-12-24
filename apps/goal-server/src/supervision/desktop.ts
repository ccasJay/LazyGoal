import { execFile } from "node:child_process";
import { realpath, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { promisify } from "node:util";
import { supervisionCommandBinding } from "../../../../packages/web-contracts/src/index";
import type { SupervisionCommand, SupervisionRepository, SupervisionSnapshot } from "../../../../packages/web-contracts/src/wire";
import type { HttpServiceMiddleware } from "../../../../packages/http/src/index";
import { SupervisionDatabase } from "./database";

const git = promisify(execFile);
export const roleNames = ["assistant","supervisor","worker","verifier"] as const;
const bounded = (s: string, limit: number) => s.length > 0 && s.trim() === s && s.length <= limit;

export async function repositoryIdentity(input: string): Promise<SupervisionRepository> {
    if (!isAbsolute(input)) throw Error("Choose an absolute repository root");
    const root = await realpath(input);
    const {stdout} = await git("git",["-C",root,"rev-parse","--show-toplevel","--absolute-git-dir","HEAD^{commit}"],
        {timeout:4000, maxBuffer:32*1024,env: {PATH:process.env.PATH, GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:"/dev/null"}});
    const [top,dir,baseline] = stdout.trimEnd().split("\n");
    if (!top || !dir || root !== await realpath(top) || !baseline || !/^(?:[a-f\d]{40}|[a-f\d]{64})$/.test(baseline)) {
        throw Error("Choose the root of a repository with a commit");
    }
    const gitDir = await realpath(dir);
    const [folder,gitFolder] = await Promise.all([stat(root,{bigint:true}),stat(gitDir,{bigint:true})]);
    return {root,device:String(folder.dev),inode:String(folder.ino),gitDir,gitDevice:String(gitFolder.dev),gitInode:String(gitFolder.ino),baseline};
}

export function validEndpoint(text: string) {
    const url = new URL(text);
    if (url.username || url.password || url.search || url.hash ||
        !(url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1","[::1]","localhost"].includes(url.hostname)))) {
        throw Error("Responses endpoint requires HTTPS or loopback HTTP");
    }
    return url.href.replace(/\/$/,"");
}

async function apply(db: SupervisionDatabase, command: SupervisionCommand) {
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
export function createSupervisionManagement(home: string) {
    const db = new SupervisionDatabase(join(home,"supervision"));
    const middleware: HttpServiceMiddleware = async (ctx,next) => {
        if (ctx.req.path !== "/api/supervision") return next();
        ctx.header("cache-control","no-store");
        if (ctx.req.method !== "GET" && ctx.req.method !== "POST") return ctx.json({error:"method_not_allowed"},405);
        if (ctx.req.method === "POST") {
            const parsed = supervisionCommandBinding.read(await ctx.req.json().catch(()=>null),"reject");
            if (!parsed.ok) return ctx.json({error:"invalid_supervision_command"},400);
            try { await apply(db,parsed.data); }
            catch { return ctx.json({error:"supervision_command_rejected"},409); }
        }
        try { return ctx.json(await db.request<SupervisionSnapshot>("reader","snapshot")); }
        catch { return ctx.json({error:"unsupported_or_unavailable_supervision_database"},409); }
    };
    return {db,middleware,close:()=>db.close()};
}
