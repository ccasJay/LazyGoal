import type { CoordinationMessages } from "./coordination-messages";

type Grant = { resource: string; environmentId: string; goalId: string };
type Fact = { resource: string; id: string; kind: `external.${string}`; subjectId: string; version?: string };
/**
 * 每个来源自行验证连接凭据或签名并解析上游协议。未经认证的报文不得产生事实。
 * @example
 * const source: FactSource = { verifyAndDecode: (request) => authenticatedBuildResult(request) };
 */
export type FactSource = { verifyAndDecode(request: unknown): Fact | undefined };
function validFact(value: unknown): value is Fact {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const fact = value as Record<string, unknown>;
    return Object.keys(fact).every(key=>["resource","id","kind","subjectId","version"].includes(key))
        && [fact.resource,fact.id,fact.subjectId].every(v=>typeof v === "string" && v.length > 0 && v.length <= 1024)
        && typeof fact.kind === "string" && /^external\.[a-z][a-z0-9_.-]{0,100}$/.test(fact.kind)
        && (fact.version === undefined || (typeof fact.version === "string" && fact.version.length <= 256));
}

/**
 * 宿主把已认证的上游资源映射到授权的环境和 Goal。外部报文不能指定内部发件人、路由或命令。
 * @example
 * const sources = new CoordinationSources(messages);
 * sources.connect("ci", adapter, [{resource:"example/project", environmentId:"env", goalId:"goal"}]);
 */
export class CoordinationSources {
    private readonly sources = new Map<string,{adapter:FactSource; grants:readonly Grant[]}>();
    constructor(private readonly messages: CoordinationMessages) {}
    /** 来源重连替换协议或授权集合；所有此前收件和订阅保留。 */
    connect(id: string, adapter: FactSource, grants: readonly Grant[]) {
        this.sources.set(id,{adapter,grants:grants.map(grant=>({...grant}))});
    }
    /** 撤销此连接，不影响内部协作或其他来源。 */
    disconnect(id: string) { this.sources.delete(id); }
    /** 拒绝未知连接、校验失败或未授权资源；保留上游 ID 及来源，重试不会重复唤醒。 */
    receive(id: string, request: unknown) {
        const source = this.sources.get(id);
        if (!source) throw new Error("External source is disconnected");
        const fact = source.adapter.verifyAndDecode(request);
        if (!validFact(fact)) throw new Error("External fact was not authenticated or is invalid");
        const grants = source.grants.filter(grant=>grant.resource === fact.resource);
        if (!grants.length) throw new Error("External resource is not authorized");
        return grants.map(({environmentId,goalId})=>this.messages.external({environmentId,goalId},id,{
            id:fact.id,kind:fact.kind,subjectId:fact.subjectId,...(fact.version === undefined ? {}:{version:fact.version}),
        }));
    }
}
