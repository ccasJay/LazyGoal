import type { Data, Operation } from "../../../../packages/agent-execution/src/index.js";
import { GoalCatalog, type ArtifactRef, type CatalogEvent, type CatalogScope, type PublishedArtifact } from "./catalog.js";

type PublicDelegation = {workerId:string; delegationId:string; responsibility:string};
/** 宿主按 Goal 查询当前委派；不向模型暴露进程、Session、预算或私有消息。 */
export type CatalogRoles = {
    listDelegations(environmentId:string, goalId:string): readonly PublicDelegation[];
};

/** 由宿主固定到当前委派已授权的工作树；接口参数中的 Git 标识均取自可信目录。 */
export type CatalogWorkspace = {
    repoId: string;
    capture(input: {operationId:string;artifactId:string;paths:string[];predecessors:string[];priorVersion?:PublishedArtifact}): {
        baseCommit:string;headCommit:string;
    };
    adopt(input: {operationId:string;artifactId:string;version:number;headCommit:string}): void;
};

/** Worker 只在宿主核实的当前 Goal 内发现与使用这些工具。 */
export const catalogToolDescriptions = {
    list_workers: "List this Goal's Workers and their public responsibilities. Input: {}.",
    list_artifacts: "List public declarations, or supply artifactId to see every published version and its exact dependencies.",
    declare_artifact: "Declare an artifact before implementation. Input: artifactId, description.",
    publish_artifact: "Publish selected changed files from your own worktree. Input: artifactId, paths (relative files), dependsOn (exact artifactId/version references). The host captures the commits; this does not integrate code.",
    use_artifact_version: "Adopt one exact, published same-repository version into your own clean worktree before editing. Input: artifactId, version. It never edits the project checkout.",
    list_requests: "List this Goal's public requests, their owner or invited Worker, and current revision. Input: {}.",
    request_artifact: "Request a deliverable from peers. Input: requestId, description; optional invitedWorkerId targets one peer.",
    claim_request: "Claim an open request or your current invitation. Input: requestId, revision from list_requests.",
    decline_invitation: "Decline your invitation so the request reopens. Input: requestId, revision from list_requests.",
} as const;
type Input = {readonly [key:string]:Data};
function object(value: Data, keys: readonly string[]): Input {
    if (value === null || typeof value !== "object" || Array.isArray(value)
        || Object.keys(value).some(key => !keys.includes(key))) throw new Error("Invalid catalog tool arguments");
    return value as Input;
}
function field(input: Input,key: string,limit=256): string {
    const value = input[key];
    if (typeof value !== "string" || value.trim().length === 0 || value.length > limit || value.includes("\0"))
        throw new Error(`Invalid catalog field: ${key}`);
    return value;
}
function number(input: Input,key: string): number {
    const value = input[key];
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) throw new Error(`Expected positive integer: ${key}`);
    return value;
}
function paths(value: Data | undefined): string[] {
    if (!Array.isArray(value) || value.length < 1 || value.length > 256) throw new Error("Expected selected worktree files");
    const result = value.map(v=>{
        if (typeof v !== "string" || !v.length || v.length > 2048 || /[\\\x00-\x1f]/.test(v) ||
            v.split("/").some(segment=>!segment || segment === "." || segment === ".." || segment.toLowerCase() === ".git")) {
            throw new Error("Expected a relative worktree file");
        }
        return v;
    });
    if (new Set(result).size !== result.length) throw new Error("Duplicate selected worktree file");
    return result;
}
function dependencies(input: Input): ArtifactRef[] {
    const values = input.dependsOn;
    if (!Array.isArray(values)) throw new Error("Expected an array of exact artifact versions");
    return values.map((value: Data) => {
        const ref = object(value,["artifactId","version"]);
        return {artifactId:field(ref,"artifactId"),version:number(ref,"version")};
    });
}

/**
 * 将内置工具绑定到宿主认证的 Worker 委派，不接受从模型指定的调用者或目标 Goal。
 * 修改、收据与待发事件同事务提交；投递失败后可按同一操作或在启动时重投。
 * @example
 * const tools = createCatalogTools(catalog, roles, scope, e => messages.publishCatalog(e));
 * const directory = tools.execute({id:"run:1",name:"list_workers",input:{}});
 */
export function createCatalogTools(catalog: GoalCatalog, roles: CatalogRoles, scope: CatalogScope,
    publish?: (event: CatalogEvent) => void, workspace?: CatalogWorkspace) {
    const {environmentId,goalId,delegationId,workerId} = scope;
    function authorize(): void {
        const caller = roles.listDelegations(environmentId,goalId).find(peer => peer.delegationId === delegationId);
        if (!caller || caller.workerId !== workerId) throw new Error("Worker does not hold this Goal delegation");
    }
    function invoke(op: Operation): Data {
        switch (op.name) {
            case "list_workers":
                object(op.input,[]);
                return roles.listDelegations(environmentId,goalId).map(({workerId,delegationId,responsibility}) =>
                    ({workerId,delegationId,responsibility}));
            case "list_artifacts": {
                const args = object(op.input,["artifactId"]);
                return args.artifactId === undefined ? catalog.listArtifacts(environmentId,goalId)
                    : catalog.listVersions(environmentId,goalId,field(args,"artifactId"));
            }
            case "declare_artifact": {
                const args = object(op.input,["artifactId","description"]);
                return catalog.declare(scope,field(args,"artifactId"),field(args,"description",8192));
            }
            case "publish_artifact": {
                const args = object(op.input,["artifactId","paths","dependsOn"]);
                const artifactId = field(args,"artifactId");
                const selected = paths(args.paths);
                const owner = catalog.getArtifact(environmentId,goalId,artifactId);
                if (owner?.delegationId !== delegationId || owner.publisherId !== workerId)
                    throw new Error("Only the declaring Worker may publish this artifact");
                if (!workspace) throw new Error("No authorized worktree bound for publication");
                const dependsOn = dependencies(args);
                if (new Set(dependsOn.map(ref=>ref.artifactId)).size !== dependsOn.length ||
                    dependsOn.some(ref=>ref.artifactId===artifactId)) throw new Error("Invalid artifact dependencies");
                const predecessors = dependsOn.map(ref=>{
                    const published=catalog.getVersion(environmentId,goalId,ref);
                    if (!published) throw new Error("Dependency version has not been published in this Goal");
                    return published;
                }).filter(v=>v.repoId===workspace.repoId).map(v=>v.headCommit);
                const priorVersion=catalog.latestVersion(environmentId,goalId,artifactId);
                if (priorVersion && priorVersion.repoId!==workspace.repoId) throw new Error("Artifact repository cannot change");
                const captured=workspace.capture({operationId:op.id,artifactId,paths:selected,predecessors,
                    ...(priorVersion ? {priorVersion}: {})});
                const commit=/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
                if(!commit.test(captured.baseCommit) || !commit.test(captured.headCommit) ||
                    captured.baseCommit===captured.headCommit) throw new Error("Missing captured worktree increment");
                return catalog.publish(scope,artifactId,{repoId:workspace.repoId,baseCommit:captured.baseCommit,
                    headCommit:captured.headCommit,dependsOn});
            }
            case "use_artifact_version": {
                const args=object(op.input,["artifactId","version"]);
                const ref={artifactId:field(args,"artifactId"),version:number(args,"version")};
                const published=catalog.getVersion(environmentId,goalId,ref);
                if(!workspace || !published || published.repoId!==workspace.repoId)
                    throw new Error("Version is not a published dependency in this Goal's mounted repository");
                workspace.adopt({...ref,operationId:op.id,headCommit:published.headCommit});
                return {...ref,repoId:workspace.repoId,headCommit:published.headCommit};
            }
            case "list_requests":
                object(op.input,[]);
                return catalog.listRequests(environmentId,goalId);
            case "request_artifact": {
                const args = object(op.input,["requestId","description","invitedWorkerId"]);
                let recipient: string | undefined;
                if (args.invitedWorkerId !== undefined) {
                    recipient = field(args,"invitedWorkerId");
                    if (recipient === workerId || !roles.listDelegations(environmentId,goalId).some(peer => peer.workerId === recipient))
                        throw new Error("Invitation requires a peer in this Goal");
                }
                return catalog.request(scope,field(args,"requestId"),field(args,"description",8192),recipient);
            }
            case "claim_request":
            case "decline_invitation": {
                const args = object(op.input,["requestId","revision"]);
                return op.name === "claim_request" ? catalog.claim(scope,field(args,"requestId"),number(args,"revision"))
                    : catalog.decline(scope,field(args,"requestId"),number(args,"revision"));
            }
            default:
                throw new Error("Unknown catalog tool");
        }
    }
    return {
        names:Object.keys(catalogToolDescriptions).filter(name=>workspace || (name!=="use_artifact_version" && name!=="publish_artifact")),
        execute(op: Operation): Data {
            const output = catalog.executeOnce(scope,op,authorize,() => invoke(op));
            if (publish) catalog.flushEvents(publish);
            return output;
        },
        receipt(op: Operation): {output:Data}|undefined {
            authorize();
            return catalog.receipt(scope,op);
        },
    };
}
