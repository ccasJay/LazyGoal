import type { Data, Operation } from "../../../../packages/agent-execution/src/index.js";
import type { ArtifactRef } from "../coordination/catalog.js";
import type { CoordinationRole } from "../coordination/roles.js";
import type { CriterionEvidence, GoalDelivery } from "./delivery-integration.js";

export const deliveryToolDescriptions = {
    integrate_artifact: "Queue an exact artifact version for the Goal integration branch. Input: artifactId and version.",
    begin_review: "Create an independent verifier and fresh session on the integrated candidate. Input: required (array of artifactId/version references), optionally verifierDelegationId for an existing idle verifier.",
    read_review: "Read current candidate commits, criteria, evidence and verdict. Input: reviewId.",
    decide_review: "Decide a reviewed candidate only with current evidence. Input: reviewId, decision (accept or return).",
    verify_candidate: "Run the host's authorized checks on the exact candidate in clean isolated repositories. Input: reviewId.",
} as const;

/** 验收 Worker 的授权执行入口。只在该 Run 的权限、预算及沙箱内检查候选；绝不由系统宿主执行模型任意命令。 */
export type CandidateVerifier = (runId:string,directories:Readonly<Record<string,string>>,criteria:readonly string[],signal?:AbortSignal) => Promise<readonly CriterionEvidence[]>;
function record(input:Data,keys:readonly string[]) {
    if (!input || typeof input!=="object" || Array.isArray(input) || Object.keys(input).some(k=>!keys.includes(k)))
        throw new Error("Invalid delivery arguments");
    return input as Record<string,Data>;
}
function field(value:Data|undefined):string {
    if (typeof value!=="string" || !value.trim() || value.length>256 || value.includes("\0")) throw new Error("Invalid delivery identifier");
    return value;
}
function ref(value:Data):ArtifactRef {
    const r=record(value,["artifactId","version"]);
    if (typeof r.version!=="number" || !Number.isSafeInteger(r.version) || r.version<1) throw new Error("Invalid artifact version");
    return {artifactId:field(r.artifactId),version:r.version};
}

/** 根据绑定 Run 装配工具；工作目录、执行者身份和提交范围均非模型参数。 */
export function createDeliveryTools(input:{delivery:GoalDelivery;runId:string;role:CoordinationRole;verify?:CandidateVerifier}) {
    const {delivery,runId,role,verify}=input;
    const names:string[]=role==="supervisor"?["integrate_artifact","begin_review","read_review","decide_review"]:
        role==="worker" && verify ? ["verify_candidate"] : [];
    function authorized(op:Operation) {
        if (!names.includes(op.name)) throw new Error("Delivery tool is not available to this role");
    }
    async function invoke(op:Operation,signal?:AbortSignal):Promise<Data> {
        signal?.throwIfAborted();
        if (op.name==="integrate_artifact") return delivery.integrate(runId,ref(op.input));
        if (op.name==="begin_review") {
            const a=record(op.input,["verifierDelegationId","required"]);
            if (!Array.isArray(a.required)) throw new Error("Missing required artifact versions");
            return delivery.assignReview(runId,a.verifierDelegationId===undefined?undefined:field(a.verifierDelegationId),a.required.map(ref));
        }
        if (op.name==="decide_review") {
            const a=record(op.input,["reviewId","decision"]);
            if (a.decision!=="accept" && a.decision!=="return") throw new Error("Invalid review decision");
            return {state:delivery.decide(runId,field(a.reviewId),a.decision)};
        }
        const id=field(record(op.input,["reviewId"]).reviewId);
        if (op.name==="read_review") {
            const result=delivery.readEvidence(runId,id);
            return {...result,evidence:result.evidence??null};
        }
        if (op.name!=="verify_candidate" || !verify) throw new Error("Missing authorized candidate verifier");
        await delivery.withReviewWorktrees(runId,id,(dirs,criteria)=>verify(runId,dirs,criteria,signal));
        return {reviewId:id,recorded:true};
    }
    return {
        names,
        execute(op:Operation,signal?:AbortSignal){authorized(op);return delivery.executeOnce(runId,op,()=>invoke(op,signal));},
        receipt(op:Operation){authorized(op);return delivery.receipt(runId,op);},
    };
}
