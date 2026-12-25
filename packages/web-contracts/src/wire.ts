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
    revision: number;
    draft?: SupervisionBrief;
    messages: Array<{ speaker: "user" | "assistant"; text: string }>;
    goals: Array<{ id: string; brief: SupervisionBrief; revision: number; state: string;
        used: number; reserved: number; remaining: number; reason: string;
        decisions: Array<{ id: string; revision: number; detail: string; state: string }>;
        delegations: Array<{ id: string; instruction: string; state: string; version: string; revision: number }>;
        candidate: string; evidence: string[];
    }>;
};
/** Desktop 管理命令；只有写入连接时接收秘密，读取投影永不回传。 */
export type SupervisionCommand =
    | { kind: "control"; environmentId: string; goalId: string; delegationId: string | null; revision: number; action: "pause" | "resume" | "cancel" }
    | { kind: "draft"; environmentId: string; revision: number; brief: SupervisionBrief }
    | { kind: "ask"; environmentId: string; revision: number; message: string }
    | { kind: "confirm"; environmentId: string; revision: number; requestId: string; brief: SupervisionBrief }
    | { kind: "answer"; environmentId: string; goalId: string; decisionId: string; revision: number; approve: boolean }
    | { kind: "connection"; protocol: "responses"; label: string; endpoint: string; secret: string; id?: string; revision?: number }
    | { kind: "environment"; name: string; root: string; workers: number; bindings: SupervisionRoles };
/** 当前注册的仓库身份和基线；写入或恢复前还必须重新核对文件系统。 */
export type SupervisionRepository = { root: string; device: string; inode: string; gitDir: string; gitDevice: string; gitInode: string; baseline: string };
export type SupervisionSnapshot = {
    connections: Array<{ id: string; label: string; endpoint: string; revision: number }>;
    environments: Array<{ id: string; supervisor: string; name: string; repository: SupervisionRepository; bindings: SupervisionRoles; workers: number; desk: SupervisionDeskState }>;
};
