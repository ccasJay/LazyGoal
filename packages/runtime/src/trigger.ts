/**
 * 显式选择的 Skill 身份；仅保存调用名和不可变版本，不携带正文、路径或任何工具权限。
 * @example
 * ```ts
 * const selected: SkillSelection = { id: "project:review", version: "a".repeat(64) };
 * ```
 */
export interface SkillSelection {
    /** @pattern ^(?:global|project):(?=[a-z0-9-]{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$ */
    readonly id: string;
    /** @pattern ^[a-f0-9]{64}$ */
    readonly version: string;
}

/**
 * 用户为一次普通 Run 提交的文本快照。name 只是标签，不能作为宿主访问文件的授权。
 * @example
 * ```ts
 * const file: GoalTextAttachment = { name: "example.ts", text: "const n = 1;" };
 * ```
 */
export interface GoalTextAttachment {
    /** @minLength 1
     * @maxLength 4096 */
    readonly name: string;
    /** @minLength 1
     * @maxLength 32768 */
    readonly text: string;
    /** 宿主校验且固化的图引用，不发送给模型；打开时仍要重新核实版本。
     * @minLength 1
     * @maxLength 2048 */
    readonly architectureReference?: string;
    /** 只由已认证桌面宿主在核验所选提案之后标记。不得来自附件内容。 */
    readonly architectureImplementation?: ArchitectureImplementationRef;
}

/** 已确认的同 Goal 提案事实身份与获批证据版本；只接受宿主校验产生的记录。 */
export interface ArchitectureImplementationRef {
    /** @pattern ^[A-Za-z0-9_-]{1,256}$ */
    readonly runId: string;
    /** @asType integer
     * @minimum 1
     * @maximum 9007199254740991 */
    readonly sequence: number;
    /** @pattern ^[0-9a-f]{64}$ */
    readonly revision: string;
}

/** 校验 IPC 与持久化边界的文本快照，内容总量按 UTF-8 原始字节计。 */
export function isGoalTextAttachments(value: unknown): value is readonly GoalTextAttachment[] {
    if (!Array.isArray(value) || value.length < 1 || value.length > 4) return false;
    let bytes = 0;
    for (const item of value) {
        if (!item || typeof item !== "object"
            || Object.keys(item).some(key => key !== "name" && key !== "text" && key !== "architectureReference"
                && key !== "architectureImplementation")
            || (item.architectureImplementation !== undefined
                && (!validArchitectureImplementation(item.architectureImplementation) || item.architectureReference !== undefined))
            || (item.architectureReference !== undefined && (typeof item.architectureReference !== "string"
                || !item.architectureReference.length || item.architectureReference.length > 2048
                || /[\p{Cc}]/u.test(item.architectureReference)))
            || typeof item.name !== "string" || !item.name.trim() || item.name.length > 4096
            || /[\x00-\x1f\x7f-\x9f\ud800-\udfff]/u.test(item.name)
            || typeof item.text !== "string" || !item.text.length
            || /[\x00-\x08\x0b\x0e-\x1f\x7f-\x9f\ud800-\udfff]/u.test(item.text)) return false;
        bytes += Buffer.byteLength(item.text, "utf8");
        if (bytes > 32 * 1024) return false;
    }
    return true;
}

function validArchitectureImplementation(value: unknown): value is ArchitectureImplementationRef {
    if (!value || typeof value !== "object" || Object.keys(value).length !== 3) return false;
    const { runId, sequence, revision } = value as Partial<ArchitectureImplementationRef>;
    return typeof runId === "string" && /^[A-Za-z0-9_-]{1,256}$/u.test(runId)
        && typeof sequence === "number" && Number.isSafeInteger(sequence) && sequence > 0
        && typeof revision === "string" && /^[0-9a-f]{64}$/u.test(revision);
}

/**
 * GoalUserAction 中可提交的递归 JSON 值。
 *
 * @remarks
 * 此类型只描述只读 JSON 形状；Trigger 生成绑定在持久化或传输边界执行结构校验。
 *
 * @example
 * ```ts
 * const input: GoalActionJsonValue = { path: "src/index.ts" };
 * ```
 */
export type GoalActionJsonValue =
    | string
    | number
    | boolean
    | null
    | readonly GoalActionJsonValue[]
    | { readonly [key: string]: GoalActionJsonValue };

type GoalUserAskUserAnswer = {
    readonly questionId: string;
    readonly optionIds: readonly string[];
    readonly otherText?: string;
};

/**
 * 用户对 Goal 当前交互等待点提交的操作。
 *
 * @remarks
 * - `message` 向普通 wait/blocked 等待追加用户消息。
 * - `answer_ask_user`、`reply_to_question` 与 `skip_question` 分别表示结构化答案、整体回复和明确跳过；跳过不取消 Run。
 * - `approve_action` 只作用于当前待审批工具调用；`approve_action_revision` 还须绑定预审引用和最终参数版本。
 * - `retry_unknown_action` 与 `decline_unknown_action_retry` 只决定当前未知结果等待；拒绝保留效果未知事实。
 *
 * Trigger 接收方还须将操作与顶层 Goal、`replyTo` 及当前 Runtime 等待身份核对；消息结构校验本身不授予动作权限。
 *
 * @example
 * ```ts
 * const answer: GoalUserAction = { kind: "reply_to_question", requestId: "ask-1", content: "继续" };
 * ```
 */
export type GoalUserAction =
    | { readonly kind: "message"; readonly content: string; readonly inputId?: string | undefined }
    | {
        readonly kind: "answer_ask_user";
        readonly requestId: string;
        readonly answers: readonly GoalUserAskUserAnswer[];
    }
    | { readonly kind: "reply_to_question"; readonly requestId: string; readonly content: string }
    | { readonly kind: "skip_question"; readonly requestId: string }
    | {
        readonly kind: "approve_action";
        readonly actionId: string;
        readonly scope?: "action" | "goal" | "workspace";
        readonly approvalInputId?: string;
    }
    | {
        readonly kind: "approve_action_revision";
        readonly actionId: string;
        readonly input: GoalActionJsonValue;
        readonly scope?: "action" | "goal" | "workspace";
        readonly reviewRef: string;
        readonly approvalInputId?: string;
    }
    | { readonly kind: "retry_unknown_action"; readonly actionId: string; readonly recoveryRef: string }
    | {
        readonly kind: "decline_unknown_action_retry";
        readonly actionId: string;
        readonly recoveryRef: string;
        readonly reason: string;
    }
    | { readonly kind: "reject_action"; readonly actionId: string; readonly reason: string }
    | { readonly kind: "approve"; readonly requestId: string };

/**
 * Trigger 中声明的可信参与者身份。
 *
 * @remarks
 * `worker` 身份绑定逻辑 Worker 与当前进程代次；`external` 身份由认证边界提供；
 * `supervisor` 表示当前 Supervisor。接收方仍须核对该声明与认证连接一致。
 *
 * @example
 * ```ts
 * const source: TriggerActor = { role: "worker", workerId: "worker-1", generation: "gen-1" };
 * ```
 */
export type TriggerActor =
    | { readonly role: "worker"; readonly workerId: string; readonly generation: string }
    | { readonly role: "external"; readonly externalId: string }
    | { readonly role: "supervisor" };

/**
 * Trigger 的逻辑投递角色。
 *
 * @remarks
 * `worker` 指向 Supervisor 路由的逻辑 Worker，不携带 OS 进程身份；`supervisor` 指向当前 Supervisor。
 *
 * @example
 * ```ts
 * const target: TriggerTarget = "supervisor";
 * ```
 */
export type TriggerTarget = "supervisor" | "worker";

/**
 * Supervisor、Worker 与外部生产者共享的不可变消息协议。
 *
 * @remarks
 * `type` 与 `payload.action` 共同判别封闭的消息分支；身份、关联和 Goal 引用位于顶层。
 * Wire、进程与持久化边界必须使用 Storage 生成的 `triggerBinding` 校验结构，
 * 并由接收方另行验证来源身份、路由权限及关联关系。
 *
 * @example
 * ```ts
 * const trigger: Trigger = {
 *   id: "trigger-1",
 *   name: "Submit work",
 *   type: "work",
 *   source: { role: "external", externalId: "browser-session-1" },
 *   target: "supervisor",
 *   payload: { action: "submitted", material: { kind: "text", text: "Inspect the failing test" } },
 *   sentAt: new Date().toISOString(),
 * };
 * ```
 */
export type Trigger =
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "work";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: { readonly action: "submitted"; readonly material: { readonly kind: "text"; readonly text: string }; readonly skillSelection?: SkillSelection | null; readonly delegationId?: string };
        readonly sentAt: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "response";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: { readonly action: "goal_created" };
        readonly sentAt: string;
        readonly goalId: string;
        readonly replyTo: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "response";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload:
            | { readonly action: "progress"; readonly runId: string; readonly status: "running" }
            | {
                readonly action: "progress";
                readonly runId: string;
                readonly status: "waiting";
                readonly waitingFor: "ask_user" | "action_approval" | "action_recovery" | "blocked";
            };
        readonly sentAt: string;
        readonly goalId: string;
        readonly replyTo: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "response";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: { readonly action: "completed"; readonly runId: string; readonly answer: string };
        readonly sentAt: string;
        readonly goalId: string;
        readonly replyTo: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "response";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: { readonly action: "failed" | "cancelled"; readonly runId: string };
        readonly sentAt: string;
        readonly goalId: string;
        readonly replyTo: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "permission";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: {
            readonly action: "requested";
            readonly runId: string;
            readonly actionId: string;
            readonly interactionId: string;
            readonly commitRevision: number;
        };
        readonly sentAt: string;
        readonly goalId: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "permission";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: {
            readonly action: "decided";
            readonly decision: "approve";
            readonly scope: "action";
            readonly reason?: string;
        };
        readonly sentAt: string;
        readonly goalId: string;
        readonly replyTo: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "permission";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: { readonly action: "decided"; readonly decision: "reject"; readonly scope: "action"; readonly reason: string };
        readonly sentAt: string;
        readonly goalId: string;
        readonly replyTo: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "interaction";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: { readonly action: "answered"; readonly answer: GoalUserAction };
        readonly sentAt: string;
        readonly goalId: string;
        readonly replyTo: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "instruction";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: { readonly action: "cancel"; readonly runId: string };
        readonly sentAt: string;
        readonly goalId: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "instruction";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: { readonly action: "resume"; readonly runId: string; readonly acknowledgeUnknownEffects: boolean };
        readonly sentAt: string;
        readonly goalId: string;
        readonly replyTo: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "instruction";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: {
            readonly action: "continue";
            /** 受理时已冻结的附件，重放不再访问磁盘原件。
             * @minItems 1
             * @maxItems 4 */
            readonly textAttachments?: readonly GoalTextAttachment[];
            /** 用户原始选择的摘要；仅用于重试去重，不进入模型上下文。
             * @pattern ^[0-9a-f]{64}$ */
            readonly textAttachmentsDigest?: string;
            readonly skillSelection?: SkillSelection | null;
            readonly runId: string;
            readonly content: string;
            readonly reasoningEffort?: "none" | "low" | "medium" | "high" | "xhigh" | "max";
            /** 提供时下一 Run 以 Spec Writing 目的开始。 */
            readonly purpose?: "spec" | "architecture-proposal" | undefined;
        };
        readonly sentAt: string;
        readonly goalId: string;
        readonly replyTo: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "lifecycle";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: { readonly action: "started" };
        readonly sentAt: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "lifecycle";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: {
            readonly action: "exited";
            readonly outcome: "normal" | "unexpected";
            /** 仅在确认 OS 进程退出时提供；控制通道断开不证明退出。 */
            readonly processExit?: { readonly workerId: string; readonly generation: string };
        };
        readonly sentAt: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "collaboration";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: {
            readonly action: "requested";
            readonly parentRunId: string;
            readonly childGoalId: string;
        };
        readonly sentAt: string;
        readonly goalId: string;
    }
    | {
        readonly id: string;
        readonly name: string;
        readonly type: "collaboration";
        readonly source: TriggerActor;
        readonly target: TriggerTarget;
        readonly payload: {
            readonly action: "result";
            readonly status: "completed" | "failed" | "cancelled" | "dispatch_failed";
            readonly childGoalId?: string;
            readonly childRunId?: string;
            readonly responseId?: string;
            /** @maxLength 8000 */
            readonly answer?: string;
        };
        readonly sentAt: string;
        readonly goalId: string;
        readonly replyTo: string;
    };
