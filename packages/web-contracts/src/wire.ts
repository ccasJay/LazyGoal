/** 已冻结的 Responses 连接修订与模型。模型名不是连接或凭据的身份。 */
export type SupervisionBinding = { connectionId: string; revision: number; modelId: string; runtimeId: "codex"; profileId: string };
export type SupervisionRoles = { assistant: SupervisionBinding; supervisor: SupervisionBinding; worker: SupervisionBinding; verifier: SupervisionBinding };
/** 用户确认的检查逐项绑定参数向量，禁止交由 Shell 拼接。 */
export type SupervisionBrief = {
    objective: string;
    files: string[];
    maxTurns: number;
    checks: Array<{ criterion: string; executable: string; args: string[] }>;
};
/** 草稿修订只在所属环境内递增。提交后保留修订，旧确认不能消费另一份草稿。 */
export type SupervisionDeskState = {
    proposals?: Array<{
        id:string; topicId:string; revision:number; state:"pending"|"revising"|"declined"|"started"|"expired";
        /** 如由变更请求产生，仅关联原目标与用户选择，不继承授权。 */
        original?:{goalId:string;choice?:"continue"|"cancel"};
        brief:SupervisionBrief; repository:SupervisionRepository; bindings:SupervisionRoles;
        destinations:Array<{role:string; modelId:string; connectionId:string; revision:number; endpoint:string}>;goalId?:string
    }>;
    explorations?: Array<{id:string;topicId:string;revision:number;state:"pending"|"approved"|"declined"|"expired";paths:string[];repository:SupervisionRepository;binding:SupervisionBinding;endpoint:string;reason:string}>;
    revision: number;
    draft?: SupervisionBrief;
    messages: Array<{
        id?: string; topicId?: string; goalId?: string; speaker: "user" | "assistant" | "host"; text: string;
        /** 仅标注委托当前用户消息的 Assistant 派发状态。缺省时不推断回复结果或 Goal 状态。 */
        replyState?: "pending" | "interrupted" | "failed";
    }>;
    goals: Array<{
        /** 用户确认创建的宿主时间，单位为 Unix 毫秒。缺失时不推断日期。 */
        createdAt?: number;
        id: string; brief: SupervisionBrief; revision: number; state: string;
        used: number; reserved: number; remaining: number; reason: string;
        decisions: Array<{ id: string; revision: number; detail: string; state: string }>;
        delegations: Array<{ files?: string[]; id: string; instruction: string; state: string; version: string; revision: number }>;
        candidate: string; evidence: string[];
    }>;
};
/** Desktop 管理命令；只有写入连接时接收秘密，读取投影永不回传。 */
export type SupervisionCommand =
    | { kind: "control"; environmentId: string; goalId: string; delegationId: string | null; revision: number; action: "pause" | "resume" | "cancel" }
    | { kind:"original";environmentId:string;proposalId:string;revision:number;goalId:string;goalRevision:number;choice:"continue"|"cancel" }
    | { kind:"proposal"; environmentId:string; proposalId:string; revision:number; approve:boolean }
    | { kind:"exploration"; environmentId:string; grantId:string; revision:number; approve:boolean }
    | { kind: "draft"; environmentId: string; revision: number; brief: SupervisionBrief }
    | { kind: "ask"; environmentId: string; revision: number; message: string; messageId?: string; topicId?: string; goalId?: string; revise?: {id:string;revision:number} }
    | { kind: "confirm"; environmentId: string; revision: number; requestId: string; brief: SupervisionBrief }
    | { kind: "answer"; environmentId: string; goalId: string; decisionId: string; revision: number; approve: boolean }
    | { kind: "connection"; protocol: "responses"; label: string; endpoint: string; secret: string; id?: string; revision?: number }
    | { kind: "models"; id: string; previous: SupervisionRoles; bindings: SupervisionRoles }
    | { kind: "environment"; name: string; root: string; workers: number; bindings: SupervisionRoles };
/** 当前注册的仓库身份和基线；写入或恢复前还必须重新核对文件系统。 */
export type SupervisionRepository = { root: string; device: string; inode: string; gitDir: string; gitDevice: string; gitInode: string; baseline: string };
export type SupervisionSnapshot = {
    connections: Array<{ id: string; label: string; endpoint: string; revision: number }>;
    environments: Array<{ id: string; supervisor: string; name: string; repository: SupervisionRepository; bindings: SupervisionRoles; workers: number; desk: SupervisionDeskState }>;
};

/** OpenCode Go 官方 Responses base URL；不使用原生 Chat Completions 或其他协议。 */
export const OPENCODE_GO_RESPONSES_BASE_URL = "https://opencode.ai/inference/go/openai/v1";

/** 按连接及修订取得的可选文本工具模型目录。仅描述目录能力，不表示推理已经验证。 */
export type OpenCodeGoModelCatalog = {
    connectionId: string;
    revision: number;
    models: Array<{ id: string; name: string }>;
};

/** 按环境与 Goal 查询。仅返回选中委派的公开事件，或已验收候选相对基线的授权文本变更。 */
export type SupervisionDetail =
    | { kind: "timeline"; events: Array<{
        id: number; at: number; kind: "dispatch" | "status" | "tool" | "output" | "message";
        title: string; text: string; peer: string; incoming: boolean;
    }> }
    | { kind: "results"; candidate: string; patch: string; files: Array<{ path: string; text: string | null }> };
