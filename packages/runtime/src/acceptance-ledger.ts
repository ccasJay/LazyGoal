import { createHash } from "node:crypto";
import { protectedFilePath, validRelativePath } from "../../sandbox/src/index";
import type { Goal } from "./domain";
import {
    assessCriteria,
    isAcceptanceAttemptInScope,
    isRequirementMessage,
    parseAcceptanceCriterion,
    readAcceptanceAttemptOutput,
    readAcceptanceAttemptStamp,
    readAcceptanceCriterionKey,
    readAcceptanceLine,
    readStageAcceptanceCriterion,
    type AcceptanceCriterion,
    type AcceptanceTarget,
    type CheckAttempt,
} from "./acceptance";
import { readGoalVerificationRequests } from "./goal-verification";
import type { ProjectAcceptanceDiscovery } from "./project-acceptance";
import { buildStatus, checkResult, verificationKind } from "./verification-kind";
import {
    VERIFICATION_EVIDENCE_MAX_RECORDS,
    summarizeVerificationEvidence,
    type VerificationEvidenceFreshness,
    type VerificationEvidenceProofKind,
    type VerificationEvidenceRecord,
    type VerificationEvidenceSummary,
} from "./verification-evidence";

/**
 * Goal 级验收条件的权威来源。阶段条件由模型通过已提交阶段声明提出。
 *
 * @example
 * ```ts
 * const source: AcceptanceSource = "user";
 * ```
 */
export type AcceptanceSource = "user" | "stage" | "project" | "observed";

/**
 * 验收条件类型；未来证据适配器按类型绑定证据，不从文本猜测。
 *
 * @example
 * ```ts
 * const kind: AcceptanceConditionKind = "metric";
 * ```
 */
export type AcceptanceConditionKind = "command" | "metric" | "artifact" | "deliverable" | "requirement";

/**
 * 验收条件当前验证或生命周期状态。
 *
 * @example
 * ```ts
 * const status: AcceptanceConditionStatus = "unverifiable";
 * ```
 */
export type AcceptanceConditionStatus =
    | "passed"
    | "failed"
    | "stale"
    | "unverified"
    | "unverifiable"
    | "cancelled"
    | "superseded";

/**
 * 条件是否参与必需要求评估；项目发现候选始终为建议。
 *
 * @example
 * ```ts
 * const assessment: AcceptanceAssessment = "advisory";
 * ```
 */
export type AcceptanceAssessment = "mandatory" | "advisory";

/**
 * 条件适用范围。
 *
 * @example
 * ```ts
 * const scope: AcceptanceScope = { kind: "stage", stageId: "stage-1" };
 * ```
 */
export interface AcceptanceScope {
    readonly kind: "goal" | "stage" | "paths" | "project" | "observed";
    /** 阶段范围所属的稳定阶段身份。 */
    readonly stageId?: string;
    /** 明确文件或范围路径；缺省表示不限定路径。 */
    readonly paths?: readonly string[];
}

/**
 * 条件关联的交付物或核验路径。
 *
 * @example
 * ```ts
 * const deliverable: AcceptanceDeliverableLink = {
 *     path: "out.json", role: "artifact", source: "user",
 * };
 * ```
 */
export interface AcceptanceDeliverableLink {
    readonly path: string;
    readonly role: "artifact" | "scope";
    readonly source: "user" | "model" | "observed" | "project";
}

/**
 * 一条已提交的验收证据记录。
 *
 * @remarks
 * 只从已提交检查尝试与工作区版本印记派生；不包含原始输出正文、完整命令外内容或
 * 模型解释。`status` 是工具收据的客观结果，`current` 表示是否仍匹配当前工作区。
 *
 * @example
 * ```ts
 * const evidence: AcceptanceEvidenceRecord = {
 *     id: "ev:run-1:4", runId: "run-1", runNumber: 1, sequence: 4,
 *     command: "pytest -q", status: "passed", current: true,
 * };
 * ```
 */
export interface AcceptanceEvidenceRecord {
    readonly id: string;
    readonly runId: string;
    readonly runNumber: number;
    readonly sequence: number;
    readonly watermark?: number;
    readonly command: string;
    readonly status: "passed" | "failed" | "unverified";
    readonly exitCode?: number;
    readonly workspaceVersion?: string;
    readonly current: boolean;
    /** 可被模型证据引用定位的已提交事件序号。 */
    readonly eventSequences: readonly number[];
    readonly paths?: readonly string[];
}

/**
 * 条件与证据之间的有界关联。模型引用只保留为建议，不直接改变条件状态。
 *
 * @remarks
 * 确定性链接绑定已提交检查或验证证据记录；`proofKind` 与 `freshness` 仅在关联
 * 新验证证据时存在，模型建议链接始终为 `source: "model"` 且不改变条件状态。
 *
 * @example
 * ```ts
 * const link: AcceptanceEvidenceLink = {
 *     conditionId: "u_abc", conditionRevision: 1, evidenceId: "ev:run-1:4",
 *     source: "deterministic", relation: "command_match", status: "passed",
 *     runId: "run-1", sequence: 4, current: true,
 * };
 * ```
 */
export interface AcceptanceEvidenceLink {
    readonly conditionId: string;
    readonly conditionRevision: number;
    readonly evidenceId: string;
    /** `deterministic` 由 Runtime 规则匹配；`model` 来自模型已提交证据引用建议。 */
    readonly source: "deterministic" | "model";
    readonly relation: "command_match" | "scope_match" | "model_suggestion" | "artifact_match" | "metric_match" | "behavior_match";
    readonly status: "passed" | "failed" | "stale" | "unverified";
    readonly runId: string;
    readonly sequence: number;
    readonly workspaceVersion?: string;
    readonly current: boolean;
    readonly proofKind?: VerificationEvidenceProofKind;
    readonly freshness?: VerificationEvidenceFreshness;
}

/**
 * Goal 级验收条件的当前版本。
 *
 * @remarks
 * 身份 `id` 在同一逻辑条件上稳定；内容、阈值或取消产生新 `revision` 并记录
 * `supersedes`。用户条件始终优先于阶段或项目来源，阶段条件不能覆盖或删除用户条件。
 * 项目候选保持建议与未验证状态，不触发执行授权或完成复核。`freshness` 反映关联验证证据
 * 相对当前工作区与后续源变更的时效；过期证据可见但不能使条件通过。
 *
 * @example
 * ```ts
 * const ledger = buildAcceptanceLedger({ goal, checks: [], runOrder });
 * const active = ledger.conditions.filter((item) => item.active);
 * ```
 */
export interface AcceptanceCondition {
    readonly id: string;
    readonly source: AcceptanceSource;
    readonly kind: AcceptanceConditionKind;
    readonly label: string;
    readonly command?: string;
    readonly target?: AcceptanceTarget;
    readonly metric: {
        readonly name: string;
        readonly operator: ">=" | "<=";
        readonly target: number;
        readonly unit: string;
        readonly current: number;
        readonly best: number;
        readonly trend: "initial" | "improved" | "plateau" | "regressed";
    } | null;
    readonly scope: AcceptanceScope;
    readonly deliverables: readonly AcceptanceDeliverableLink[];
    readonly evidenceLinks: readonly AcceptanceEvidenceLink[];
    readonly evidenceCount: number;
    readonly status: AcceptanceConditionStatus;
    readonly assessment: AcceptanceAssessment;
    /** 是否仍适用于当前 Goal 或当前阶段；历史阶段条件保留但为 false。 */
    readonly active: boolean;
    readonly revision: number;
    /** 最近一次内容或生命周期变更对应的已提交版本事实。 */
    readonly lastModifiedVersion: string;
    readonly supersedes?: string;
    readonly stageId?: string;
    readonly stageRevision?: number;
    readonly runId?: string;
    readonly messageId?: string;
    readonly afterSequence?: number;
    readonly latestRunId?: string;
    readonly latestSequence?: number;
    readonly reason?: string;
    readonly freshness?: VerificationEvidenceFreshness;
    readonly executionAuthorization?: "not_authorized";
}

/**
 * 单个条件历史修订的生命周期状态。
 *
 * @example
 * ```ts
 * const status: AcceptanceRevisionStatus = "superseded";
 * ```
 */
export type AcceptanceRevisionStatus = "active" | "superseded" | "cancelled";

/**
 * 条件的不可变历史修订。
 *
 * @example
 * ```ts
 * const original = ledger.revisions.find((item) => item.revision === 1);
 * ```
 */
export interface AcceptanceRevision {
    readonly conditionId: string;
    readonly revisionId: string;
    readonly revision: number;
    readonly source: AcceptanceSource;
    readonly kind: AcceptanceConditionKind;
    readonly label: string;
    readonly command?: string;
    readonly target?: AcceptanceTarget;
    readonly scope: AcceptanceScope;
    readonly stageId?: string;
    readonly stageRevision?: number;
    readonly runId?: string;
    readonly messageId?: string;
    readonly afterSequence?: number;
    readonly lastModifiedVersion: string;
    readonly supersedes?: string;
    readonly supersededBy?: string;
    readonly status: AcceptanceRevisionStatus;
    readonly reason?: string;
}

/**
 * 已提交轨迹中的阶段声明事实输入。
 *
 * @example
 * ```ts
 * const declaration: AcceptanceStageDeclaration = {
 *     runId: "run-1", runNumber: 1, sequence: 1, stageId: "stage-1", revision: 1,
 *     target: "Verify", acceptanceCriteria: ["check: pytest"],
 * };
 * ```
 */
export interface AcceptanceStageDeclaration {
    readonly runId: string;
    readonly runNumber: number;
    readonly sequence: number;
    readonly stageId: string;
    readonly revision: number;
    readonly target: string;
    readonly acceptanceCriteria: readonly string[];
}

/**
 * 已提交轨迹中的阶段接受事实输入，可携带模型证据引用建议。
 *
 * @example
 * ```ts
 * const acceptance: AcceptanceStageAcceptance = {
 *     runId: "run-1", runNumber: 1, sequence: 4, stageId: "stage-1", revision: 1,
 *     evidenceSequences: [2],
 * };
 * ```
 */
export interface AcceptanceStageAcceptance {
    readonly runId: string;
    readonly runNumber: number;
    readonly sequence: number;
    readonly stageId: string;
    readonly revision: number;
    readonly evidenceSequences?: readonly number[];
}

/**
 * 模型已提交的完成/阶段证据引用建议。
 *
 * @example
 * ```ts
 * const suggestion: AcceptanceModelEvidenceSuggestion = {
 *     runId: "run-1", stageId: "stage-1", sequences: [2],
 * };
 * ```
 */
export interface AcceptanceModelEvidenceSuggestion {
    readonly runId: string;
    readonly stageId: string;
    readonly sequences: readonly number[];
}

/**
 * 由验证报告归约的已观察项目检查输入。
 *
 * @example
 * ```ts
 * const observed: AcceptanceObservedCriterion = {
 *     label: "npm run build", command: "npm run build", runId: "run-1", afterSequence: 0,
 * };
 * ```
 */
export interface AcceptanceObservedCriterion {
    readonly label: string;
    readonly command?: string;
    readonly target?: AcceptanceTarget;
    readonly runId: string;
    readonly afterSequence: number;
}

/**
 * 已评估的用户 Node 测试要求投影，按请求身份与本账本的用户请求对齐。
 *
 * @example
 * ```ts
 * const evaluated: AcceptanceEvaluatedRequirement = {
 *     id: "msg-1:0", scopes: ["test/app.test.js"], status: "passed", reason: null,
 *     evidenceIds: ["ev:run-1:4"],
 * };
 * ```
 */
export interface AcceptanceEvaluatedRequirement {
    readonly id: string;
    readonly scopes: readonly string[];
    readonly status: "passed" | "failed" | "unverified";
    readonly reason: string | null;
    readonly evidenceIds: readonly string[];
}

/**
 * 账本的项目环境发现摘要。`candidateCount` 是可用发现返回的建议候选数。
 *
 * @example
 * ```ts
 * const summary: AcceptanceProjectDiscoverySummary = { status: "available", candidateCount: 2 };
 * ```
 */
export interface AcceptanceProjectDiscoverySummary {
    readonly status: "available" | "unavailable";
    readonly candidateCount: number;
}

/**
 * Goal 级验收条件账本。
 *
 * @remarks
 * 账本完全从已提交 Goal/轨迹事实与只读项目发现确定性地重建，不写入 Snapshot、
 * 不触发模型调用、不执行项目脚本。所有集合都有界，重复读取得到相同身份与修订。
 *
 * @example
 * ```ts
 * const ledger: AcceptanceLedger = buildAcceptanceLedger({ goal, checks, runOrder });
 * console.log(ledger.conditions.length);
 * ```
 */
export interface AcceptanceLedger {
    readonly goalId: string;
    readonly currentRunId: string;
    readonly conditions: readonly AcceptanceCondition[];
    readonly revisions: readonly AcceptanceRevision[];
    readonly evidence: readonly AcceptanceEvidenceRecord[];
    readonly links: readonly AcceptanceEvidenceLink[];
    readonly projectDiscovery: AcceptanceProjectDiscoverySummary;
    readonly historyPartial: boolean;
    /** 按已提交事实提取的内容无关验证证据；仅在有输入时出现。 */
    readonly verificationEvidence?: readonly VerificationEvidenceRecord[];
    /** 验证证据的有界计数摘要；仅在有输入时出现。 */
    readonly evidenceSummary?: VerificationEvidenceSummary;
    /** 活跃条件、历史条件、修订或证据超出有界上限时为 true。 */
    readonly truncated: boolean;
}

/**
 * 账本确定性重建输入。
 *
 * @example
 * ```ts
 * const input: AcceptanceLedgerInput = { goal, checks, runOrder };
 * ```
 */
export interface AcceptanceLedgerInput {
    readonly goal: Goal;
    readonly checks: readonly CheckAttempt[];
    readonly runOrder: ReadonlyMap<string, number>;
    readonly workspaceStamp?: string;
    readonly missingThroughRun?: number;
    readonly historyPartial?: boolean;
    readonly stageDeclarations?: readonly AcceptanceStageDeclaration[];
    readonly stageAcceptances?: readonly AcceptanceStageAcceptance[];
    readonly modelEvidenceSuggestions?: readonly AcceptanceModelEvidenceSuggestion[];
    readonly observedCriteria?: readonly AcceptanceObservedCriterion[];
    readonly evaluatedRequirements?: readonly AcceptanceEvaluatedRequirement[];
    readonly verificationEvidence?: readonly VerificationEvidenceRecord[];
    readonly project?: ProjectAcceptanceDiscovery;
}

/**
 * Decide Working Context 中展示的有界验收条件摘要。
 *
 * @example
 * ```ts
 * const compact = projectAcceptanceProgress(ledger);
 * ```
 */
export type AcceptanceProgressCondition = {
    readonly id: string;
    readonly source: AcceptanceSource;
    readonly kind: AcceptanceConditionKind;
    readonly label: string;
    readonly status: Exclude<AcceptanceConditionStatus, "cancelled" | "superseded">;
    readonly assessment: AcceptanceAssessment;
    readonly revision: number;
    readonly evidenceCount: number;
    readonly stageId?: string;
    readonly latestSequence?: number;
};

const MAX_ACTIVE_CONDITIONS = 16;
const MAX_INACTIVE_CONDITIONS = 8;
const MAX_EVIDENCE_RECORDS = 16;
const MAX_LINKS_PER_CONDITION = 6;
const MAX_REVISIONS_PER_CONDITION = 8;
const MAX_LEDGER_REVISIONS = 64;
const MAX_STAGE_DECLARATIONS = 64;
const MAX_MODEL_LABEL = 96;

type PendingModelSuggestion = {
    readonly runId: string;
    readonly stageId: string;
    readonly sequences: readonly number[];
};

type InternalState = {
    readonly id: string;
    readonly source: AcceptanceSource;
    kind: AcceptanceConditionKind;
    label: string;
    command?: string;
    target?: AcceptanceTarget;
    scope: AcceptanceScope;
    deliverables: readonly AcceptanceDeliverableLink[];
    assessment: AcceptanceAssessment;
    revision: number;
    lastModifiedVersion: string;
    supersedes?: string;
    stageId?: string;
    stageRevision?: number;
    runId?: string;
    messageId?: string;
    afterSequence?: number;
    reason?: string;
    executionAuthorization?: "not_authorized";
    active: boolean;
    cancelled: boolean;
    readonly order: number;
    readonly revisions: AcceptanceRevision[];
    /** 用户 Node 测试要求对应的验证报告请求身份。 */
    requestId?: string;
    /** 条件内容是否属于用户 Node 测试要求投影。 */
    nodeRequest?: boolean;
    stageKey?: string;
    criterionKey?: string;
};

type NewRevisionFields = {
    readonly kind: AcceptanceConditionKind;
    readonly label: string;
    readonly command?: string | undefined;
    readonly target?: AcceptanceTarget | undefined;
    readonly scope: AcceptanceScope;
    readonly deliverables: readonly AcceptanceDeliverableLink[];
    readonly lastModifiedVersion: string;
    readonly stageId?: string | undefined;
    readonly stageRevision?: number | undefined;
    readonly runId?: string | undefined;
    readonly messageId?: string | undefined;
    readonly afterSequence?: number | undefined;
    readonly reason?: string | undefined;
    readonly requestId?: string | undefined;
    readonly nodeRequest?: boolean | undefined;
    readonly stageKey?: string | undefined;
    readonly criterionKey?: string | undefined;
};

function hash(value: string): string {
    return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

function revisionId(id: string, revision: number) {
    return `${id}@${revision}`;
}

type Defined<T> = {
    readonly [K in keyof T as T[K] extends undefined ? never : K]: Exclude<T[K], undefined>;
};

function compact<T extends Record<string, unknown>>(value: T): Defined<T> {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
        if (item !== undefined) result[key] = item;
    }
    return result as Defined<T>;
}

function conditionKind(label: string, command?: string, target?: AcceptanceTarget): AcceptanceConditionKind {
    if (target !== undefined) return "metric";
    if (command === undefined) return "requirement";
    const kind = verificationKind(command);
    if (kind === "artifact") return "artifact";
    return "command";
}

function deliverableLinks(
    command: string | undefined,
    source: AcceptanceSource,
): readonly AcceptanceDeliverableLink[] {
    if (command === undefined) return [];
    const match = /^test -[efs] ([\w./-]+)$/u.exec(command);
    const path = match?.[1];
    if (path === undefined || !validRelativePath(path, false) || protectedFilePath(path)) return [];
    const provenance = source === "stage" ? "model" : source;
    return [{ path, role: "artifact", source: provenance }];
}

function revisionOf(
    state: InternalState,
    fields: NewRevisionFields,
    status: AcceptanceRevisionStatus,
): AcceptanceRevision {
    return compact({
        conditionId: state.id,
        revisionId: revisionId(state.id, state.revision),
        revision: state.revision,
        source: state.source,
        kind: fields.kind,
        label: fields.label,
        command: fields.command,
        target: fields.target,
        scope: fields.scope,
        stageId: fields.stageId,
        stageRevision: fields.stageRevision,
        runId: fields.runId,
        messageId: fields.messageId,
        afterSequence: fields.afterSequence,
        lastModifiedVersion: fields.lastModifiedVersion,
        supersedes: state.revision === 1 ? undefined : revisionId(state.id, state.revision - 1),
        status,
        reason: fields.reason,
    });
}

function createState(
    params: {
        readonly id: string;
        readonly source: AcceptanceSource;
        readonly assessment: AcceptanceAssessment;
        readonly order: number;
    } & NewRevisionFields,
): InternalState {
    const state: InternalState = {
        id: params.id,
        source: params.source,
        kind: params.kind,
        label: params.label,
        ...(params.command === undefined ? {} : { command: params.command }),
        ...(params.target === undefined ? {} : { target: params.target }),
        scope: params.scope,
        deliverables: params.deliverables,
        assessment: params.assessment,
        revision: 1,
        lastModifiedVersion: params.lastModifiedVersion,
        ...(params.stageId === undefined ? {} : { stageId: params.stageId }),
        ...(params.stageRevision === undefined ? {} : { stageRevision: params.stageRevision }),
        ...(params.runId === undefined ? {} : { runId: params.runId }),
        ...(params.messageId === undefined ? {} : { messageId: params.messageId }),
        ...(params.afterSequence === undefined ? {} : { afterSequence: params.afterSequence }),
        ...(params.reason === undefined ? {} : { reason: params.reason }),
        ...(params.requestId === undefined ? {} : { requestId: params.requestId }),
        ...(params.nodeRequest === undefined ? {} : { nodeRequest: params.nodeRequest }),
        ...(params.stageKey === undefined ? {} : { stageKey: params.stageKey }),
        ...(params.criterionKey === undefined ? {} : { criterionKey: params.criterionKey }),
        active: true,
        cancelled: false,
        order: params.order,
        revisions: [],
    };
    state.revisions.push(revisionOf(state, params, "active"));
    return state;
}

function updateState(
    state: InternalState,
    fields: NewRevisionFields,
    lifecycle: "active" | "cancelled",
    reason?: string,
): void {
    const previous = state.revisions.at(-1);
    state.revision += 1;
    const newRevisionId = revisionId(state.id, state.revision);
    if (previous !== undefined) {
        (previous as { supersededBy?: string }).supersededBy = newRevisionId;
        (previous as { status: AcceptanceRevisionStatus }).status = "superseded";
    }
    state.kind = fields.kind;
    state.label = fields.label;
    if (fields.command === undefined) delete state.command;
    else state.command = fields.command;
    if (fields.target === undefined) delete state.target;
    else state.target = fields.target;
    state.scope = fields.scope;
    state.deliverables = fields.deliverables;
    state.lastModifiedVersion = fields.lastModifiedVersion;
    state.supersedes = revisionId(state.id, state.revision - 1);
    if (fields.stageId === undefined) delete state.stageId;
    else state.stageId = fields.stageId;
    if (fields.stageRevision === undefined) delete state.stageRevision;
    else state.stageRevision = fields.stageRevision;
    if (fields.runId === undefined) delete state.runId;
    else state.runId = fields.runId;
    if (fields.messageId === undefined) delete state.messageId;
    else state.messageId = fields.messageId;
    if (fields.afterSequence === undefined) delete state.afterSequence;
    else state.afterSequence = fields.afterSequence;
    if (fields.requestId === undefined) delete state.requestId;
    else state.requestId = fields.requestId;
    if (fields.nodeRequest === undefined) delete state.nodeRequest;
    else state.nodeRequest = fields.nodeRequest;
    if (fields.stageKey === undefined) delete state.stageKey;
    else state.stageKey = fields.stageKey;
    if (fields.criterionKey === undefined) delete state.criterionKey;
    else state.criterionKey = fields.criterionKey;
    if (reason === undefined) delete state.reason;
    else state.reason = reason;
    state.active = lifecycle === "active";
    state.cancelled = lifecycle === "cancelled";
    const fieldsWithReason: NewRevisionFields = reason === undefined ? fields : { ...fields, reason };
    state.revisions.push(revisionOf(state, fieldsWithReason, lifecycle));
}

function latestFields(state: InternalState): NewRevisionFields {
    return compact({
        kind: state.kind,
        label: state.label,
        command: state.command,
        target: state.target,
        scope: state.scope,
        deliverables: state.deliverables,
        lastModifiedVersion: state.lastModifiedVersion,
        stageId: state.stageId,
        stageRevision: state.stageRevision,
        runId: state.runId,
        messageId: state.messageId,
        afterSequence: state.afterSequence,
        requestId: state.requestId,
        nodeRequest: state.nodeRequest,
        stageKey: state.stageKey,
        criterionKey: state.criterionKey,
    });
}

function cancelState(
    state: InternalState,
    version: { readonly lastModifiedVersion: string; readonly runId: string; readonly messageId?: string; readonly afterSequence?: number },
    reason: string,
): void {
    if (state.cancelled || !state.active) return;
    updateState(state, {
        ...latestFields(state),
        lastModifiedVersion: version.lastModifiedVersion,
        runId: version.runId,
        ...(version.messageId === undefined ? {} : { messageId: version.messageId }),
        ...(version.afterSequence === undefined ? {} : { afterSequence: version.afterSequence }),
    }, "cancelled", reason);
}

function userVersion(message: { readonly messageId: string; readonly runId: string; readonly position: { readonly afterSequence: number } }) {
    return {
        lastModifiedVersion: `message:${message.messageId}:seq:${message.position.afterSequence}`,
        runId: message.runId,
        messageId: message.messageId,
        afterSequence: message.position.afterSequence,
    };
}

function evidenceStatus(command: string, attempt: CheckAttempt): "passed" | "failed" | "unverified" {
    const status = checkResult(command, attempt.observation) ?? buildStatus(attempt.observation);
    return status === "unknown" ? "unverified" : status;
}

function recordLinkStatus(
    record: AcceptanceEvidenceRecord,
    workspaceStamp: string | undefined,
): "passed" | "failed" | "stale" | "unverified" {
    if (workspaceStamp === undefined || record.workspaceVersion === undefined) return "unverified";
    if (record.workspaceVersion !== workspaceStamp) return "stale";
    return record.status;
}

function sortKey(runOrder: ReadonlyMap<string, number>, runId: string): number {
    return runOrder.get(runId) ?? 1;
}

function stringCompare(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
}


type VerificationEvidenceMatch = {
    readonly record: VerificationEvidenceRecord;
    readonly relation: "command_match" | "scope_match" | "artifact_match" | "metric_match" | "behavior_match";
    readonly conditionStatus: "passed" | "failed" | "stale" | "unverified";
};

function resolvedEvidenceStatus(
    record: VerificationEvidenceRecord,
    override?: "passed" | "failed",
): "passed" | "failed" | "stale" | "unverified" {
    if (record.freshness === "stale") return "stale";
    if (record.freshness === "unknown") return "unverified";
    return override ?? record.status;
}

function normalizedConditionName(value: string): string {
    return value.trim().toLowerCase();
}

function evidenceInConditionScope(
    record: VerificationEvidenceRecord,
    state: InternalState,
    currentRunId: string,
    runOrder: ReadonlyMap<string, number>,
): boolean {
    const conditionRunId = state.runId ?? currentRunId;
    const conditionRunNumber = sortKey(runOrder, conditionRunId);
    const afterSequence = state.afterSequence ?? 0;
    if (record.runNumber > conditionRunNumber) return true;
    if (record.runNumber < conditionRunNumber) return false;
    if (record.runId !== conditionRunId) return false;
    const began = record.startedSequence ?? record.sequence;
    return began > afterSequence;
}

function matchEvidenceRecord(
    state: InternalState,
    record: VerificationEvidenceRecord,
): Omit<VerificationEvidenceMatch, "record"> | undefined {
    if (record.adapter === "model" || record.proofKind === "model_association") return undefined;
    if (state.kind === "metric" && state.target !== undefined) {
        if (record.proofKind !== "numeric_metric") return undefined;
        if (state.command !== undefined && !(record.scope.commands ?? []).includes(state.command)) return undefined;
        const metric = (record.metrics ?? []).find((item) => item.name === state.target!.name);
        if (metric === undefined) return undefined;
        if (metric.unit !== state.target.unit) {
            return {
                relation: "metric_match",
                conditionStatus: record.freshness === "current" ? "unverified" : resolvedEvidenceStatus(record),
            };
        }
        if (record.freshness !== "current") {
            return { relation: "metric_match", conditionStatus: resolvedEvidenceStatus(record) };
        }
        if (metric.status === "passed" || metric.status === "failed") {
            return { relation: "metric_match", conditionStatus: metric.status };
        }
        if (metric.operator !== undefined && metric.target !== undefined) {
            const meets = metric.operator === ">=" ? metric.value >= metric.target : metric.value <= metric.target;
            return { relation: "metric_match", conditionStatus: meets ? "passed" : "failed" };
        }
        const meets = state.target.operator === ">=" ? metric.value >= state.target.target : metric.value <= state.target.target;
        return { relation: "metric_match", conditionStatus: meets ? "passed" : "failed" };
    }
    if (state.kind === "artifact") {
        if (record.proofKind !== "artifact_exists" && record.proofKind !== "artifact_content") return undefined;
        const required = state.deliverables.map((item) => item.path);
        const recordPaths = [...(record.scope.paths ?? []), ...(record.artifact === undefined ? [] : [record.artifact.path])];
        if (required.length > 0) {
            if (!required.every((path) => recordPaths.some((candidate) => scopeCoversPath(candidate, path)))) return undefined;
        } else if (state.command === undefined || !(record.scope.commands ?? []).includes(state.command)) {
            return undefined;
        }
        return { relation: "artifact_match", conditionStatus: resolvedEvidenceStatus(record) };
    }
    if (state.command === undefined) {
        if (state.kind !== "requirement" || record.proofKind !== "behavior_result") return undefined;
        const targetNames = new Set([normalizedConditionName(state.label), normalizedConditionName(state.id)]);
        if (!(record.scope.names ?? []).some((name) => targetNames.has(normalizedConditionName(name)))) return undefined;
        return { relation: "behavior_match", conditionStatus: resolvedEvidenceStatus(record) };
    }
    if (!(record.scope.commands ?? []).includes(state.command)) return undefined;
    if (!["tool_executed", "artifact_exists", "artifact_content", "build_result", "test_result", "behavior_result"].includes(record.proofKind)) {
        return undefined;
    }
    if (state.scope.kind === "paths" && (state.scope.paths?.length ?? 0) > 0) {
        const coverage = [...(record.scope.paths ?? []), ...(record.scope.tests ?? [])];
        if (coverage.length === 0) return undefined;
        if (!state.scope.paths!.every((path) => coverage.some((candidate) => scopeCoversPath(candidate, path)))) return undefined;
    }
    const relation = record.proofKind === "behavior_result" ? "behavior_match" : "command_match";
    return { relation, conditionStatus: resolvedEvidenceStatus(record) };
}

function scopeCoversPath(recordPath: string, requiredPath: string): boolean {
    return recordPath === requiredPath || recordPath.startsWith(`${requiredPath}/`)
        || requiredPath.startsWith(`${recordPath}/`);
}

function matchedEvidence(
    state: InternalState,
    records: readonly VerificationEvidenceRecord[] | undefined,
    currentRunId: string,
    runOrder: ReadonlyMap<string, number>,
): readonly VerificationEvidenceMatch[] {
    if (records === undefined) return [];
    const matches: VerificationEvidenceMatch[] = [];
    for (const record of records) {
        if (!evidenceInConditionScope(record, state, currentRunId, runOrder)) continue;
        const matched = matchEvidenceRecord(state, record);
        if (matched === undefined) continue;
        matches.push({ record, ...matched });
    }
    return matches.sort((left, right) =>
        left.record.runNumber - right.record.runNumber
        || left.record.sequence - right.record.sequence
        || left.record.id.localeCompare(right.record.id));
}

function appendVerificationLinks(
    links: AcceptanceEvidenceLink[],
    conditionId: string,
    conditionRevision: number,
    matches: readonly VerificationEvidenceMatch[],
): void {
    for (const match of matches) {
        links.push(compact({
            conditionId,
            conditionRevision,
            evidenceId: match.record.id,
            source: "deterministic" as const,
            relation: match.relation,
            status: match.conditionStatus,
            runId: match.record.runId,
            sequence: match.record.sequence,
            workspaceVersion: match.record.workspaceVersion,
            current: match.record.freshness === "current",
            proofKind: match.record.proofKind,
            freshness: match.record.freshness,
        }));
    }
}

function metricFromMatches(
    target: AcceptanceTarget,
    matches: readonly VerificationEvidenceMatch[],
): AcceptanceCondition["metric"] | undefined {
    const values: number[] = [];
    for (const match of matches) {
        if (match.record.proofKind !== "numeric_metric") continue;
        const metric = (match.record.metrics ?? []).find((item) => item.name === target.name && item.unit === target.unit);
        if (metric !== undefined && Number.isFinite(metric.value)) values.push(metric.value);
    }
    if (values.length === 0) return undefined;
    const current = values.at(-1)!;
    const previous = values.at(-2);
    const increasing = target.operator === ">=";
    const best = values.reduce((value, next) => increasing ? Math.max(value, next) : Math.min(value, next), current);
    const trend = previous === undefined ? "initial" as const
        : previous === current ? "plateau" as const
            : (increasing ? current > previous : current < previous) ? "improved" as const : "regressed" as const;
    return { ...target, current, best, trend };
}

function addModelSuggestionsForCondition(
    links: AcceptanceEvidenceLink[],
    condition: AcceptanceCondition,
    state: InternalState,
    pending: readonly PendingModelSuggestion[],
    recordsByAlias: ReadonlyMap<string, AcceptanceEvidenceRecord>,
    workspaceStamp: string | undefined,
): void {
    if (state.source !== "stage" || state.stageId === undefined || state.runId === undefined) return;
    for (const suggestion of pending) {
        if (suggestion.runId !== state.runId || suggestion.stageId !== state.stageId) continue;
        for (const sequence of suggestion.sequences) {
            const record = recordsByAlias.get(`${suggestion.runId}:${sequence}`);
            if (record === undefined) continue;
            links.push(compact({
                conditionId: condition.id,
                conditionRevision: condition.revision,
                evidenceId: record.id,
                source: "model" as const,
                relation: "model_suggestion" as const,
                status: recordLinkStatus(record, workspaceStamp),
                runId: record.runId,
                sequence: record.sequence,
                workspaceVersion: record.workspaceVersion,
                current: record.current,
            }));
        }
    }
}

function conditionStateOutput(
    state: InternalState,
    fields: {
        readonly status: AcceptanceConditionStatus;
        readonly active: boolean;
        readonly evidenceLinks: readonly AcceptanceEvidenceLink[];
        readonly metric?: AcceptanceCondition["metric"] | undefined;
        readonly latestRunId?: string | undefined;
        readonly latestSequence?: number | undefined;
        readonly lastModifiedVersion?: string | undefined;
        readonly reason?: string | undefined;
        readonly freshness?: VerificationEvidenceFreshness | undefined;
    },
): AcceptanceCondition {
    const evidenceLinks = fields.evidenceLinks.slice(-MAX_LINKS_PER_CONDITION);
    const evidenceCount = new Set(evidenceLinks.map((link) => link.evidenceId)).size;
    const reason = fields.reason ?? state.reason;
    return compact({
        id: state.id,
        source: state.source,
        kind: state.kind,
        label: state.label,
        command: state.command,
        target: state.target,
        metric: fields.metric ?? null,
        scope: state.scope,
        deliverables: state.deliverables,
        evidenceLinks,
        evidenceCount,
        status: fields.status,
        assessment: state.assessment,
        active: fields.active,
        revision: state.revision,
        lastModifiedVersion: fields.lastModifiedVersion ?? state.lastModifiedVersion,
        supersedes: state.supersedes,
        stageId: state.stageId,
        stageRevision: state.stageRevision,
        runId: state.runId,
        messageId: state.messageId,
        afterSequence: state.afterSequence,
        latestRunId: fields.latestRunId,
        latestSequence: fields.latestSequence,
        reason,
        freshness: fields.freshness,
        executionAuthorization: state.executionAuthorization,
    });
}

function boundRevisions(
    states: readonly InternalState[],
): { readonly revisions: readonly AcceptanceRevision[]; readonly truncated: boolean } {
    let truncated = false;
    const perCondition = states.map((state) => {
        const all = state.revisions;
        if (all.length <= MAX_REVISIONS_PER_CONDITION) return [...all];
        truncated = true;
        const first = all[0]!;
        const recent = all.slice(-(MAX_REVISIONS_PER_CONDITION - 1));
        return [first, ...recent];
    });
    const flattened = perCondition.flat();
    if (flattened.length <= MAX_LEDGER_REVISIONS) return { revisions: flattened, truncated };
    truncated = true;
    const firstByCondition = new Set<string>();
    for (const state of states) {
        const first = state.revisions[0];
        if (first !== undefined) firstByCondition.add(first.revisionId);
    }
    const keep = new Set<string>();
    for (const revision of flattened) {
        if (firstByCondition.has(revision.revisionId)) keep.add(revision.revisionId);
    }
    for (let index = flattened.length - 1; index >= 0 && keep.size < MAX_LEDGER_REVISIONS; index -= 1) {
        keep.add(flattened[index]!.revisionId);
    }
    return {
        revisions: flattened.filter((revision) => keep.has(revision.revisionId)).slice(0, MAX_LEDGER_REVISIONS),
        truncated,
    };
}

function selectStates(
    states: readonly InternalState[],
): { readonly selected: readonly InternalState[]; readonly truncated: boolean } {
    const active = states.filter((state) => state.active && !state.cancelled);
    const inactive = states.filter((state) => !state.active || state.cancelled);
    const priority: Readonly<Record<AcceptanceSource, number>> = { user: 0, stage: 1, observed: 2, project: 3 };
    const chosen = new Map<string, InternalState>();
    let remaining = MAX_ACTIVE_CONDITIONS;
    for (const source of ["user", "stage", "observed", "project"] as const) {
        if (remaining <= 0) break;
        const bucket = active
            .filter((state) => state.source === source)
            .sort((left, right) => left.order - right.order);
        if (bucket.length === 0) continue;
        const take = bucket.length > remaining ? bucket.slice(-remaining) : bucket;
        for (const state of take) chosen.set(state.id, state);
        remaining -= take.length;
    }
    const inactiveTake = inactive
        .sort((left, right) => left.order - right.order)
        .slice(-MAX_INACTIVE_CONDITIONS);
    for (const state of inactiveTake) chosen.set(state.id, state);
    const truncated = chosen.size < states.length
        || active.length > MAX_ACTIVE_CONDITIONS
        || inactive.length > MAX_INACTIVE_CONDITIONS;
    return {
        selected: [...chosen.values()].sort((left, right) => left.order - right.order),
        truncated,
    };
}

/**
 * 从已提交事实与只读项目发现确定性重建 Goal 级验收条件账本。
 *
 * @remarks
 * 用户消息产生最高权威条件并保留修订与取消历史；阶段声明产生模型提出条件并按阶段
 * 修订保留历史，不能覆盖同逻辑键的用户条件；阶段接受与完成决定中的证据序号只记录为
 * 模型建议关联，不升级验证状态；项目发现只产生建议未验证候选。证据状态与过期只由
 * 当前工作区版本印记和已提交检查收据决定，缺证或未知保持未验证。函数不写入状态、
 * 不读取文件、不执行命令，也不调用模型。
 *
 * @param input - Goal、已提交检查/阶段事实、工作区版本印记与可选项目发现。
 * @returns 有界的条件、修订、证据、关联与项目发现摘要。
 * @example
 * ```ts
 * const ledger = buildAcceptanceLedger({ goal, checks, runOrder, workspaceStamp });
 * console.log(ledger.conditions.filter((item) => item.active));
 * ```
 */
export function buildAcceptanceLedger(input: AcceptanceLedgerInput): AcceptanceLedger {
    const goal = input.goal;
    const runOrder = input.runOrder;
    const checks = input.checks;
    const workspaceStamp = input.workspaceStamp;
    const missingThroughRun = input.missingThroughRun ?? 0;
    const conditionStates = new Map<string, InternalState>();
    const userByKey = new Map<string, InternalState>();
    const nodeByKey = new Map<string, InternalState>();
    let order = 0;

    // User requirements: explicit criteria and scoped Node test requests, both with revisions.
    for (const message of goal.state.messages) {
        if (!isRequirementMessage(message)) continue;
        const version = userVersion(message);
        for (const rawLine of message.content.split("\n")) {
            const event = readAcceptanceLine(rawLine.trim());
            if (event === undefined) continue;
            if (event.kind === "criterion") {
                const key = readAcceptanceCriterionKey(event.label, event);
                const kind = conditionKind(event.label, event.command, event.target);
                const id = `u_${hash(`user\n${key}`)}`;
                const existing = userByKey.get(key);
                const fields: NewRevisionFields = compact({
                    kind,
                    label: event.label,
                    command: event.command,
                    target: event.target,
                    scope: { kind: "goal" as const },
                    deliverables: deliverableLinks(event.command, "user"),
                    lastModifiedVersion: version.lastModifiedVersion,
                    runId: version.runId,
                    messageId: version.messageId,
                    afterSequence: version.afterSequence,
                });
                if (existing === undefined) {
                    const created = createState({
                        id, source: "user", assessment: "mandatory", order: order++, ...fields,
                    });
                    userByKey.set(key, created);
                    conditionStates.set(id, created);
                } else {
                    updateState(existing, fields, "active");
                }
                continue;
            }
            if (event.kind === "cancel_criterion") {
                const key = readAcceptanceCriterionKey(event.label, parseAcceptanceCriterion(event.label));
                const existing = userByKey.get(key);
                if (existing !== undefined && existing.active && !existing.cancelled && existing.label === event.label) {
                    cancelState(existing, version, "user_cancelled");
                }
                continue;
            }
            for (const state of userByKey.values()) {
                if (state.active && !state.cancelled && state.command !== undefined
                    && verificationKind(state.command) === "test") {
                    cancelState(state, version, "user_cancelled");
                }
            }
        }
        const requests = readGoalVerificationRequests(message.content);
        for (const [index, request] of requests.entries()) {
            if (request.kind === "cancel_tests") {
                for (const state of nodeByKey.values()) {
                    if (state.active && !state.cancelled) cancelState(state, version, "user_cancelled");
                }
                continue;
            }
            if (request.kind === "unspecified_tests") {
                if ([...nodeByKey.values()].some((state) => state.active && !state.cancelled)) continue;
                const key = "node-test:unspecified";
                const existing = nodeByKey.get(key);
                const fields: NewRevisionFields = compact({
                    kind: "requirement" as const,
                    label: "Run tests",
                    scope: { kind: "goal" as const },
                    deliverables: [],
                    lastModifiedVersion: version.lastModifiedVersion,
                    runId: version.runId,
                    messageId: version.messageId,
                    afterSequence: version.afterSequence,
                    requestId: `${message.messageId}:${index}`,
                    nodeRequest: true,
                });
                if (existing === undefined) {
                    const id = `u_${hash(`user\n${key}`)}`;
                    const created = createState({
                        id, source: "user", assessment: "mandatory", order: order++, ...fields,
                    });
                    nodeByKey.set(key, created);
                    conditionStates.set(id, created);
                } else {
                    updateState(existing, fields, "active");
                }
                continue;
            }
            const unspecified = nodeByKey.get("node-test:unspecified");
            if (unspecified?.active && !unspecified.cancelled) cancelState(unspecified, version, "superseded_by_scoped_request");
            const scopes = request.scopes;
            const key = `node-test:${[...scopes].sort().join("\n")}`;
            const existing = nodeByKey.get(key);
            const label = (scopes.length === 1 && scopes[0] === "."
                ? "node --test"
                : `node --test ${scopes.join(" ")}`).slice(0, 256);
            const fields: NewRevisionFields = compact({
                kind: "command" as const,
                label,
                command: label,
                scope: scopes.length === 0 ? { kind: "goal" as const } : { kind: "paths" as const, paths: [...scopes] },
                deliverables: [],
                lastModifiedVersion: version.lastModifiedVersion,
                runId: version.runId,
                messageId: version.messageId,
                afterSequence: version.afterSequence,
                requestId: `${message.messageId}:${index}`,
                nodeRequest: true,
            });
            if (existing === undefined) {
                const id = `u_${hash(`user\n${key}`)}`;
                const created = createState({
                    id, source: "user", assessment: "mandatory", order: order++, ...fields,
                });
                nodeByKey.set(key, created);
                conditionStates.set(id, created);
            } else {
                updateState(existing, fields, "active");
            }
        }
    }
    const activeUserKeys = new Set(
        [...userByKey.entries()].filter(([, state]) => state.active && !state.cancelled).map(([key]) => key),
    );
    for (const state of nodeByKey.values()) {
        if (!state.active || state.cancelled) continue;
        activeUserKeys.add(readAcceptanceCriterionKey(state.label, parseAcceptanceCriterion(state.label)));
    }

    // Stage criteria: committed declarations plus snapshot fallback, retaining every revision.
    const declarationMap = new Map<string, AcceptanceStageDeclaration>();
    for (const declaration of input.stageDeclarations ?? []) {
        declarationMap.set(`${declaration.runId}\n${declaration.stageId}\n${declaration.revision}`, declaration);
    }
    const snapshotDeclarations: AcceptanceStageDeclaration[] = [];
    const currentStage = goal.state.run.currentStage;
    if (currentStage !== undefined) {
        snapshotDeclarations.push({
            runId: goal.state.run.id,
            runNumber: sortKey(runOrder, goal.state.run.id),
            sequence: 0,
            stageId: currentStage.stageId,
            revision: currentStage.revision,
            target: currentStage.target,
            acceptanceCriteria: currentStage.acceptanceCriteria,
        });
    }
    for (const stage of goal.state.historicalStages ?? []) {
        const runId = stage.runId ?? goal.state.run.id;
        snapshotDeclarations.push({
            runId,
            runNumber: sortKey(runOrder, runId),
            sequence: 0,
            stageId: stage.stageId,
            revision: stage.revision,
            target: stage.target,
            acceptanceCriteria: stage.acceptanceCriteria,
        });
    }
    for (const declaration of snapshotDeclarations) {
        const key = `${declaration.runId}\n${declaration.stageId}\n${declaration.revision}`;
        if (!declarationMap.has(key)) declarationMap.set(key, declaration);
    }
    const committedDeclarationKeys = new Set((input.stageDeclarations ?? []).map((declaration) =>
        `${declaration.runId}\n${declaration.stageId}\n${declaration.revision}`));
    const declarations = [...declarationMap.values()].sort((left, right) =>
        left.runNumber - right.runNumber
        || Number(!committedDeclarationKeys.has(`${left.runId}\n${left.stageId}\n${left.revision}`))
            - Number(!committedDeclarationKeys.has(`${right.runId}\n${right.stageId}\n${right.revision}`))
        || left.sequence - right.sequence
        || left.revision - right.revision
        || stringCompare(left.runId, right.runId)
        || stringCompare(left.stageId, right.stageId));
    const boundedDeclarations = declarations.length > MAX_STAGE_DECLARATIONS
        ? declarations.slice(-MAX_STAGE_DECLARATIONS) : declarations;
    const stageConditions = new Map<string, Map<string, InternalState>>();
    for (const declaration of boundedDeclarations) {
        const stageKey = `${declaration.runId}\n${declaration.stageId}`;
        const existingMap = stageConditions.get(stageKey) ?? new Map<string, InternalState>();
        stageConditions.set(stageKey, existingMap);
        const version = `stage:${declaration.runId}:${declaration.stageId}:r${declaration.revision}:seq:${declaration.sequence}`;
        const nextItems = new Map<string, { label: string; command?: string; target?: AcceptanceTarget }>();
        for (const text of declaration.acceptanceCriteria) {
            const parsed = readStageAcceptanceCriterion(text);
            const key = readAcceptanceCriterionKey(parsed.label, parsed);
            if (activeUserKeys.has(key) || nextItems.has(key)) continue;
            nextItems.set(key, parsed);
        }
        for (const [key, state] of existingMap) {
            if (!state.active || state.cancelled || nextItems.has(key)) continue;
            updateState(state, {
                ...latestFields(state),
                lastModifiedVersion: version,
                stageId: declaration.stageId,
                stageRevision: declaration.revision,
                runId: declaration.runId,
                afterSequence: declaration.sequence,
            }, "cancelled", "stage_retired");
        }
        for (const [key, item] of nextItems) {
            const id = `s_${hash(`stage\n${declaration.runId}\n${declaration.stageId}\n${key}`)}`;
            const kind = conditionKind(item.label, item.command, item.target);
            const fields: NewRevisionFields = compact({
                kind,
                label: item.label,
                command: item.command,
                target: item.target,
                scope: { kind: "stage" as const, stageId: declaration.stageId },
                deliverables: deliverableLinks(item.command, "stage"),
                lastModifiedVersion: version,
                stageId: declaration.stageId,
                stageRevision: declaration.revision,
                runId: declaration.runId,
                afterSequence: declaration.sequence,
                stageKey,
                criterionKey: key,
            });
            const existing = existingMap.get(key);
            if (existing === undefined) {
                const created = createState({
                    id, source: "stage", assessment: "mandatory", order: order++, ...fields,
                });
                existingMap.set(key, created);
                conditionStates.set(id, created);
            } else if (existing.cancelled || existing.label !== item.label
                || existing.command !== item.command
                || JSON.stringify(existing.target) !== JSON.stringify(item.target)
                || !existing.active) {
                updateState(existing, fields, "active");
            }
        }
    }
    const currentRunId = goal.state.run.id;
    for (const state of conditionStates.values()) {
        if (state.source !== "stage") continue;
        if (state.cancelled) {
            state.active = false;
            continue;
        }
        state.active = currentStage !== undefined
            && state.stageId === currentStage.stageId
            && state.runId === currentRunId;
    }

    // Observed project checks already derived by the verification report.
    for (const observed of input.observedCriteria ?? []) {
        const command = observed.command ?? (observed.label.length <= 256 ? observed.label : undefined);
        const key = `observed\n${observed.runId}\n${command ?? observed.label}`;
        const id = `o_${hash(key)}`;
        if (conditionStates.has(id)) continue;
        const kind = conditionKind(observed.label, command, observed.target);
        const fields: NewRevisionFields = compact({
            kind,
            label: observed.label.slice(0, 256),
            command,
            target: observed.target,
            scope: { kind: "observed" as const },
            deliverables: deliverableLinks(command, "observed"),
            lastModifiedVersion: `run:${observed.runId}:seq:0`,
            runId: observed.runId,
            afterSequence: observed.afterSequence,
        });
        const created = createState({
            id, source: "observed", assessment: "mandatory", order: order++, ...fields,
        });
        conditionStates.set(id, created);
    }

    // Read-only project environment candidates are advisory and never auto-verified.
    const project = input.project;
    const projectSummary: AcceptanceProjectDiscoverySummary = {
        status: project?.status ?? "unavailable",
        candidateCount: project?.status === "available" ? project.candidates.length : 0,
    };
    if (project?.status === "available") {
        for (const candidate of project.candidates) {
            const id = `p_${hash(`project\n${candidate.id}`)}`;
            if (conditionStates.has(id)) continue;
            const fields: NewRevisionFields = compact({
                kind: candidate.kind,
                label: candidate.label.slice(0, 160),
                command: candidate.command,
                scope: { kind: "project" as const },
                deliverables: [],
                lastModifiedVersion: `project:${project.fingerprint || "available"}`,
                reason: "project_discovery_advisory",
            });
            const created = createState({
                id, source: "project", assessment: "advisory", order: order++, ...fields,
            });
            created.executionAuthorization = "not_authorized";
            conditionStates.set(id, created);
        }
    }

    // Evidence records come from committed checks, bounded to the latest records.
    const orderedChecks = [...checks].sort((left, right) =>
        sortKey(runOrder, left.runId) - sortKey(runOrder, right.runId)
        || left.startedAt - right.startedAt
        || left.sequence - right.sequence);
    const selectedChecks = orderedChecks.slice(-MAX_EVIDENCE_RECORDS);
    const evidenceIds = new Set(selectedChecks.map((check) => `ev:${check.runId}:${check.sequence}`));
    const evidence: AcceptanceEvidenceRecord[] = selectedChecks.map((check) => {
        const workspaceVersion = readAcceptanceAttemptStamp(check);
        const output = readAcceptanceAttemptOutput(check);
        const exitCode = typeof output?.exitCode === "number" && Number.isFinite(output.exitCode)
            ? output.exitCode : undefined;
        const eventSequences = [...new Set([
            ...(check.eventSequences ?? []),
            check.sequence,
        ])];
        const runNumber = check.runNumber ?? sortKey(runOrder, check.runId);
        return compact({
            id: `ev:${check.runId}:${check.sequence}`,
            runId: check.runId,
            runNumber,
            sequence: check.sequence,
            watermark: check.watermark,
            command: check.command.slice(0, 2048),
            status: evidenceStatus(check.command, check),
            exitCode,
            workspaceVersion,
            current: workspaceStamp !== undefined && workspaceVersion === workspaceStamp,
            eventSequences,
        });
    });
    const recordById = new Map(evidence.map((record) => [record.id, record]));
    const recordsByAlias = new Map<string, AcceptanceEvidenceRecord>();
    for (const record of evidence) {
        for (const sequence of record.eventSequences) {
            recordsByAlias.set(`${record.runId}:${sequence}`, record);
        }
        recordsByAlias.set(`${record.runId}:${record.sequence}`, record);
    }

    const pendingModelSuggestions: PendingModelSuggestion[] = [];
    for (const acceptance of input.stageAcceptances ?? []) {
        if (acceptance.evidenceSequences === undefined || acceptance.evidenceSequences.length === 0) continue;
        pendingModelSuggestions.push({
            runId: acceptance.runId,
            stageId: acceptance.stageId,
            sequences: acceptance.evidenceSequences,
        });
    }
    for (const suggestion of input.modelEvidenceSuggestions ?? []) {
        if (suggestion.sequences.length === 0) continue;
        pendingModelSuggestions.push(suggestion);
    }

    const evaluatedByRequest = new Map(
        (input.evaluatedRequirements ?? []).map((requirement) => [requirement.id, requirement]),
    );

    const suppliedEvidence = input.verificationEvidence === undefined ? undefined
        : [...input.verificationEvidence].sort((left, right) =>
            left.runNumber - right.runNumber || left.sequence - right.sequence || left.id.localeCompare(right.id));
    const verificationEvidence = suppliedEvidence === undefined ? undefined
        : suppliedEvidence.slice(-VERIFICATION_EVIDENCE_MAX_RECORDS);
    const evidenceSummary = verificationEvidence === undefined ? undefined : summarizeVerificationEvidence(verificationEvidence);
    const selection = selectStates([...conditionStates.values()]);
    const conditionOutputs: AcceptanceCondition[] = [];
    const allLinks: AcceptanceEvidenceLink[] = [];
    for (const state of selection.selected) {
        if (state.source === "project") {
            conditionOutputs.push(conditionStateOutput(state, {
                status: "unverified",
                active: state.active && !state.cancelled,
                evidenceLinks: [],
            }));
            continue;
        }
        if (state.cancelled) {
            conditionOutputs.push(conditionStateOutput(state, {
                status: "cancelled",
                active: false,
                evidenceLinks: [],
            }));
            continue;
        }
        const active = state.active;
        const links: AcceptanceEvidenceLink[] = [];
        if (state.nodeRequest) {
            const evaluated = state.requestId === undefined ? undefined : evaluatedByRequest.get(state.requestId);
            const status: AcceptanceConditionStatus = evaluated === undefined
                ? "unverified"
                : evaluated.status === "passed" ? "passed"
                    : evaluated.status === "failed" ? "failed"
                        : evaluated.reason === "workspace_changed" ? "stale" : "unverified";
            for (const evidenceId of evaluated?.evidenceIds.slice(-MAX_LINKS_PER_CONDITION) ?? []) {
                const record = recordById.get(evidenceId);
                if (record === undefined) continue;
                links.push(compact({
                    conditionId: state.id,
                    conditionRevision: state.revision,
                    evidenceId: record.id,
                    source: "deterministic" as const,
                    relation: "scope_match" as const,
                    status: recordLinkStatus(record, workspaceStamp),
                    runId: record.runId,
                    sequence: record.sequence,
                    workspaceVersion: record.workspaceVersion,
                    current: record.current,
                }));
            }
            const latestLink = links.at(-1);
            const condition = conditionStateOutput(state, {
                status,
                active,
                evidenceLinks: links,
                latestRunId: latestLink?.runId,
                latestSequence: latestLink?.sequence,
                reason: evaluated?.reason ?? undefined,
            });
            addModelSuggestionsForCondition(links, condition, state, pendingModelSuggestions, recordsByAlias, workspaceStamp);
            const finalCondition = conditionStateOutput(state, {
                status,
                active,
                evidenceLinks: links,
                latestRunId: latestLink?.runId,
                latestSequence: latestLink?.sequence,
                reason: evaluated?.reason ?? undefined,
            });
            conditionOutputs.push(finalCondition);
            allLinks.push(...finalCondition.evidenceLinks);
            continue;
        }
        if (state.command === undefined) {
            const matches = matchedEvidence(state, verificationEvidence, currentRunId, runOrder);
            const latestMatch = matches.at(-1);
            const baseStatus: AcceptanceConditionStatus = state.source === "stage" ? "unverifiable" : "unverified";
            const status: AcceptanceConditionStatus = latestMatch === undefined ? baseStatus : latestMatch.conditionStatus;
            const reason = latestMatch === undefined
                ? (state.source === "stage" ? "unsupported_condition" : undefined)
                : status === "unverified" ? latestMatch.record.reason : undefined;
            appendVerificationLinks(links, state.id, state.revision, matches.slice(-4));
            const condition = conditionStateOutput(state, {
                status,
                active,
                evidenceLinks: links,
                reason,
                freshness: latestMatch?.record.freshness,
                latestRunId: latestMatch?.record.runId,
                latestSequence: latestMatch?.record.sequence,
            });
            addModelSuggestionsForCondition(links, condition, state, pendingModelSuggestions, recordsByAlias, workspaceStamp);
            const finalCondition = conditionStateOutput(state, {
                status,
                active,
                evidenceLinks: links,
                reason,
                freshness: latestMatch?.record.freshness,
                latestRunId: latestMatch?.record.runId,
                latestSequence: latestMatch?.record.sequence,
            });
            conditionOutputs.push(finalCondition);
            allLinks.push(...finalCondition.evidenceLinks);
            continue;
        }
        const criterion: AcceptanceCriterion = compact({
            source: state.source === "stage" ? "stage" as const : state.source === "observed" ? "observed" as const : "user" as const,
            label: state.label,
            command: state.command,
            target: state.target,
            afterSequence: state.afterSequence ?? 0,
            runId: state.runId ?? currentRunId,
        });
        const assessed = assessCriteria([criterion], [...orderedChecks], workspaceStamp, runOrder, missingThroughRun)[0]!;
        for (const check of orderedChecks) {
            if (check.command !== state.command) continue;
            if (!isAcceptanceAttemptInScope(check, criterion, runOrder, missingThroughRun)) continue;
            const recordId = `ev:${check.runId}:${check.sequence}`;
            if (!evidenceIds.has(recordId)) continue;
            const record = recordById.get(recordId);
            if (record === undefined) continue;
            const single = assessCriteria([criterion], [check], workspaceStamp, runOrder, missingThroughRun)[0]!;
            links.push(compact({
                conditionId: state.id,
                conditionRevision: state.revision,
                evidenceId: record.id,
                source: "deterministic" as const,
                relation: "command_match" as const,
                status: single.status,
                runId: record.runId,
                sequence: record.sequence,
                workspaceVersion: record.workspaceVersion,
                current: record.current,
            }));
        }
        const matches = matchedEvidence(state, verificationEvidence, currentRunId, runOrder);
        const latestMatch = matches.at(-1);
        const status: AcceptanceConditionStatus = latestMatch === undefined ? assessed.status : latestMatch.conditionStatus;
        appendVerificationLinks(links, state.id, state.revision, matches.slice(-4));
        const metric = (state.target === undefined ? undefined : metricFromMatches(state.target, matches)) ?? assessed.metric ?? null;
        const latestRunId = latestMatch?.record.runId ?? assessed.runId;
        const latestSequence = latestMatch?.record.sequence ?? assessed.sequence;
        const version = state.source === "observed" && latestSequence !== undefined
            ? `run:${latestMatch?.record.runId ?? assessed.runId ?? state.runId ?? currentRunId}:seq:${latestSequence}`
            : state.lastModifiedVersion;
        const baseCondition = conditionStateOutput(state, {
            status,
            active,
            evidenceLinks: links,
            metric,
            latestRunId,
            latestSequence,
            lastModifiedVersion: version,
            freshness: latestMatch?.record.freshness,
        });
        addModelSuggestionsForCondition(links, baseCondition, state, pendingModelSuggestions, recordsByAlias, workspaceStamp);
        const finalCondition = conditionStateOutput(state, {
            status,
            active,
            evidenceLinks: links,
            metric,
            latestRunId,
            latestSequence,
            lastModifiedVersion: version,
            freshness: latestMatch?.record.freshness,
        });
        conditionOutputs.push(finalCondition);
        allLinks.push(...finalCondition.evidenceLinks);
    }

    const revisionResult = boundRevisions(selection.selected);
    const omittedInactive = [...conditionStates.values()].length > selection.selected.length;
    return {
        goalId: goal.id,
        currentRunId,
        conditions: conditionOutputs,
        revisions: revisionResult.revisions,
        evidence,
        links: allLinks.slice(-MAX_LINKS_PER_CONDITION * MAX_ACTIVE_CONDITIONS),
        projectDiscovery: projectSummary,
        historyPartial: input.historyPartial ?? missingThroughRun > 0,
        ...(verificationEvidence === undefined ? {} : { verificationEvidence }),
        ...(evidenceSummary === undefined ? {} : { evidenceSummary }),
        truncated: selection.truncated || revisionResult.truncated || omittedInactive
            || (input.stageDeclarations?.length ?? 0) > MAX_STAGE_DECLARATIONS
            || checks.length > MAX_EVIDENCE_RECORDS
            || (suppliedEvidence?.length ?? 0) > VERIFICATION_EVIDENCE_MAX_RECORDS,
    };
}

/**
 * 将账本投影为 Decide Working Context 的有界条件摘要。
 *
 * @remarks
 * 只包含当前活跃且非取消/替代的条件，最多 16 项；标签截断至有界长度，保留身份、
 * 来源、类型、状态、修订与证据数量。不包含直接命令、完整证据链接或正文。
 *
 * @param ledger - Runtime 重建的验收条件账本。
 * @returns 供模型决策参考的紧凑条件列表。
 * @example
 * ```ts
 * const compact = projectAcceptanceProgress(ledger);
 * ```
 */
export function projectAcceptanceProgress(ledger: AcceptanceLedger): readonly AcceptanceProgressCondition[] {
    const active = ledger.conditions.filter((condition) =>
        condition.active && condition.status !== "cancelled" && condition.status !== "superseded");
    return active.slice(0, MAX_ACTIVE_CONDITIONS).map((condition) => compact({
        id: condition.id,
        source: condition.source,
        kind: condition.kind,
        label: condition.label.slice(0, MAX_MODEL_LABEL),
        status: condition.status as AcceptanceProgressCondition["status"],
        assessment: condition.assessment,
        revision: condition.revision,
        evidenceCount: condition.evidenceCount,
        stageId: condition.stageId,
        latestSequence: condition.latestSequence,
    }));
}
