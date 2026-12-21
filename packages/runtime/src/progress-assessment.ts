import { createHash } from "node:crypto";

import { canonicalJson } from "../../contracts/src/index";
import type { WorkspaceDelta, WorkspaceDeltaEntry } from "../../sandbox/src/index";
import { summarizeProgressGaps } from "./completion-review";
import type { Goal } from "./domain";
import type { CommittedEvidenceIndex } from "./evidence-gate";
import type { ExecutionBudgetSnapshot } from "./execution-budget";
import type { ExecutionProgress } from "./execution-progress";
import type { GenerationBudgetAllocation } from "./generation-budget";
import type { TrajectoryEvent } from "./trajectory";
import { verificationKind } from "./verification-kind";

const MAX_EVIDENCE_SEQUENCES = 4;
const MAX_RISK_SIGNALS = 7;

const GENERATED_SEGMENTS = new Set([
    "node_modules",
    "coverage",
    ".cache",
    ".git",
    ".nyc_output",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".venv",
    "venv",
    ".turbo",
    ".parcel-cache",
    "__pycache__",
    "dist",
    "build",
    "out",
    "target",
    "generated",
    "__generated__",
    ".next",
    ".nuxt",
    ".svelte-kit",
]);

const TEMPORARY_SEGMENTS = new Set(["tmp", "temp", ".tmp", ".temp"]);

const UNATTRIBUTED_REASONS = new Set([
    "concurrent-activity",
    "background-activity",
    "program-scope",
    "scan-changed",
    "aborted",
    "root-changed",
    "excluded-changed",
]);

const NO_WRITE_PATTERN = /\b(?:read[- ]only|do not (?:modify|change|edit|write|touch)|don't (?:modify|change|edit|write|touch)|without (?:modifying|changing|editing|writing)|no (?:file )?(?:changes|edits|modifications))\b|只读|不要修改|不要改动|禁止修改|不修改|无需修改/iu;
const WRITE_VERB_PATTERN = /\b(?:write|create|save|generate|edit|modify|update|implement|fix|patch|refactor|add|remove|delete|rename)\b|写入|写到|保存|创建|生成|修改|编辑|更新|实现|修复|添加|删除|移除|重命名|重构/iu;
const WRITE_OBJECT_PATTERN = /\b(?:file|files|path|directory|folder|codebase|repo|repository|module|function|class|script|config|test|tests|document|report|marker|artifact|result|output|deliverable|bug|feature|component)\b|文件|路径|目录|代码|模块|函数|类|脚本|配置|测试|报告|标记|结果|产出|缺陷|功能|组件/iu;
const PATH_LIKE_PATTERN = /\b[\w.-]+\/[\w./-]+\b|\b[\w-]+\.[a-z0-9]{1,8}\b/iu;
const AUDIT_PATTERN = /\b(?:audit|review|analy[sz]e|explain|summari[sz]e|inspect|diagnose|investigate|describe|report findings|read[- ]only)\b|审计|审查|分析|总结|说明|调查|诊断|评估|只读|阅读/iu;

/** 单个进展维度的客观状态；`unknown` 表示已提交事实不足以判断。 */
export type ProgressDimensionStatus = "advanced" | "unchanged" | "unknown";

/**
 * 信息增量维度：新观察内容、新工作区路径与新错误类别。
 *
 * @remarks
 * 只由已提交工具结果与工作区增量元数据派生；`status` 描述最近一次已提交工具结果
 * 是否带来新信息，计数描述本次 Run 的累计事实。
 *
 * @example
 * ```ts
 * const info: InformationIncrement = {
 *     status: "advanced", distinctObservations: 1, repeatedObservations: 0,
 *     latestObservation: "new", repeatedObservationStreak: 0,
 *     newPaths: 0, newErrorKinds: 0, evidenceSequences: [3],
 * };
 * ```
 */
export interface InformationIncrement {
    /** 最近一次已提交工具结果是否增加新信息；无工具结果为 `unknown`。 */
    readonly status: ProgressDimensionStatus;
    /** 本次 Run 首次出现的不同观察内容指纹数。 */
    readonly distinctObservations: number;
    /** 与更早观察内容指纹相同的已提交观察次数。 */
    readonly repeatedObservations: number;
    /** 最近一次已提交工具观察的内容是否为新指纹；无观察时省略。 */
    readonly latestObservation?: "new" | "repeated";
    /** 最近一次已提交工具结果的序号；无观察时省略。 */
    readonly latestObservationSequence?: number;
    /** 从最近一次已提交工具结果向前连续重复的观察数。 */
    readonly repeatedObservationStreak: number;
    /** 首次观察到可归因变更的非生成、非临时工作区路径数。 */
    readonly newPaths: number;
    /** 首次出现的工具失败类别数（按工具与错误码区分）。 */
    readonly newErrorKinds: number;
    /** 贡献新信息的最新至多 4 个已提交事实序号，按升序排列。 */
    readonly evidenceSequences: readonly number[];
}

/**
 * 执行进度维度：已完成操作与实际工作区效果。
 *
 * @example
 * ```ts
 * const execution: ExecutionIncrement = {
 *     status: "advanced", successfulOperations: 1, failedOperations: 0,
 *     consecutiveFailedOperations: 0, workspaceChanges: 1, evidenceSequences: [4],
 * };
 * ```
 */
export interface ExecutionIncrement {
    /** 最近一次已提交工具操作是否成功或产生可归因工作区变化；无工具结果为 `unknown`。 */
    readonly status: ProgressDimensionStatus;
    /** 已提交且成功的工具操作数。 */
    readonly successfulOperations: number;
    /** 已提交且失败的工具观察数。 */
    readonly failedOperations: number;
    /** 从最近一次已提交工具操作向前连续失败的操作数。 */
    readonly consecutiveFailedOperations: number;
    /** 归因明确且非生成、非临时的工作区变化条目数。 */
    readonly workspaceChanges: number;
    /** 最近至多 4 个已提交工具结果序号，按升序排列。 */
    readonly evidenceSequences: readonly number[];
}

/** 用户或阶段需求能否确定需要工作区结果。 */
export type DeliverableRequirement = "required" | "not_required" | "unknown";

/**
 * 交付物进展维度：用户要求的结果是否存在。
 *
 * @remarks
 * 只承认归因明确且非生成、非临时的已提交工作区变化，或已通过的显式产物检查。
 * 只读或审计任务保持 `not_required`，不会因缺少写入被报告为 `missing`。
 *
 * @example
 * ```ts
 * const deliverable: DeliverableProgress = {
 *     requirement: "required", status: "present", presentPaths: 1, evidenceSequences: [5],
 * };
 * ```
 */
export interface DeliverableProgress {
    /** 能否从当前 Goal 与验收条件确定需要工作区结果。 */
    readonly requirement: DeliverableRequirement;
    /** 当前结果状态；`missing` 仅在 `requirement === "required"` 时成立。 */
    readonly status: "present" | "missing" | "not_required" | "unknown";
    /** 当前仍存在、可归因且非生成、非临时的工作区结果路径数。 */
    readonly presentPaths: number;
    /** 最近至多 4 个贡献结果证据的已提交事实序号。 */
    readonly evidenceSequences: readonly number[];
}

/**
 * 验证进度维度：检查结果、范围与时效。
 *
 * @example
 * ```ts
 * const verification: VerificationProgress = {
 *     status: "passed", buildStatus: "unknown", passedChecks: 1, failedChecks: 0,
 *     unresolvedChecks: 0, latestCheckSequence: 8, lastChangeSequence: 5,
 *     sourceChanged: true, evidenceSequences: [5, 8],
 * };
 * ```
 */
export interface VerificationProgress {
    /** 当前验证状态；失败优先于陈旧，其次为通过或未知。 */
    readonly status: "passed" | "failed" | "stale" | "unknown";
    /** 已提交的构建检查状态；未观察到构建检查时省略。 */
    readonly buildStatus?: "passed" | "failed" | "unknown" | "stale";
    /** 已提交且通过的验收条件或请求检查数量。 */
    readonly passedChecks: number;
    /** 已提交且失败的验收条件或请求检查数量。 */
    readonly failedChecks: number;
    /** 仍需复核的验收条件与显式请求检查数量。 */
    readonly unresolvedChecks: number;
    /** 最近一次识别到的检查或构建结果序号；无结果时省略。 */
    readonly latestCheckSequence?: number;
    /** 最近一次使验证过期的修改序号；无修改时省略。 */
    readonly lastChangeSequence?: number;
    /** 当前 Run 是否存在已提交的源代码或工作区变更。 */
    readonly sourceChanged: boolean;
    /** 有界验证证据计数摘要；无证据时省略。 */
    readonly evidence?: {
        readonly total: number;
        readonly current: number;
        readonly stale: number;
        readonly unknown: number;
        readonly passed: number;
        readonly failed: number;
        readonly unverified: number;
    };
    /** 最近至多 4 个验证相关已提交事实序号，按升序排列。 */
    readonly evidenceSequences: readonly number[];
}

/**
 * 质量进展维度：指标趋势与错误解决。
 *
 * @example
 * ```ts
 * const quality: QualityProgress = {
 *     status: "improved", metricTrend: "improved",
 *     resolvedErrorKinds: 1, unresolvedErrorKinds: 0, evidenceSequences: [6],
 * };
 * ```
 */
export interface QualityProgress {
    /** 质量进展状态；没有指标或错误证据时为 `unknown`。 */
    readonly status: "improved" | "regressed" | "unchanged" | "unknown";
    /** 验收指标聚合趋势；没有任何指标时省略。 */
    readonly metricTrend?: "improved" | "regressed" | "plateau" | "initial";
    /** 出现过失败且随后同一工具成功执行过的错误类别数。 */
    readonly resolvedErrorKinds: number;
    /** 最近一次仍为失败且尚无后续成功的错误类别数。 */
    readonly unresolvedErrorKinds: number;
    /** 最近至多 4 个质量证据序号，按升序排列。 */
    readonly evidenceSequences: readonly number[];
}

/**
 * 五个独立进展维度的内容无关评估。
 *
 * @remarks
 * 不提供统一分数或百分比；每个维度独立说明客观事实与证据序号，证据不足时显式
 * 保持 `unknown`。所有字段只含计数、枚举与已提交事实序号，不含路径、命令、文件正文
 * 或模型推理内容。
 *
 * @example
 * ```ts
 * const assessment = assessProgress({ goal, evidence: committedIndex, progress });
 * console.log(assessment.information.status);
 * ```
 */
export interface ProgressAssessment {
    /** 当前目标自最近有效进展以来尚未解除的截断，仅含计数与已提交序号。 */
    readonly recovery?: {
        readonly truncations: number;
        readonly lastTruncationSequence: number;
    };
    readonly information: InformationIncrement;
    readonly execution: ExecutionIncrement;
    readonly deliverables: DeliverableProgress;
    readonly verification: VerificationProgress;
    readonly quality: QualityProgress;
}

/**
 * 进展评估的只读输入。
 *
 * @example
 * ```ts
 * const input: ProgressAssessmentInput = { goal, evidence: index, progress };
 * ```
 */
export interface ProgressAssessmentInput {
    /** 当前已提交 Goal 快照；用于读取需求文本、当前阶段与 Run 边界。 */
    readonly goal: Goal;
    /** 当前 Run 的已提交证据索引，或按已提交边界筛好的事件序列；顺序不影响结果。 */
    readonly evidence: CommittedEvidenceIndex | readonly Readonly<TrajectoryEvent>[];
    /** 现有执行进展摘要；提供验收条件、检查与指标结果。 */
    readonly progress?: ExecutionProgress;
}

/**
 * 可解释的风险信号编码。
 *
 * @remarks
 * 信号只描述客观组合条件，不构成固定的探索轮次或步数上限。
 */
export type ProgressRiskCode =
    | "repeated_observation"
    | "no_new_evidence"
    | "missing_deliverable"
    | "repeated_failure"
    | "verification_debt"
    | "regression"
    | "budget_pressure";

/**
 * 单个风险信号及其有界证据引用。
 *
 * @example
 * ```ts
 * const signal: ProgressRiskSignal = {
 *     code: "repeated_observation", evidenceSequences: [12], count: 2,
 * };
 * ```
 */
export interface ProgressRiskSignal {
    readonly code: ProgressRiskCode;
    /** 支持该信号的最新至多 4 个已提交事实序号。 */
    readonly evidenceSequences: readonly number[];
    /** 可选的重复次数或失败数量摘要。 */
    readonly count?: number;
}

/** 监督风险干预等级；`none` 不改变普通执行路径。 */
export type ProgressIntervention = "none" | "inform" | "recommend";

/**
 * 可解释的组合风险与干预等级。
 *
 * @remarks
 * 单个弱信号或单独的预算压力不升级干预；存在多个独立信号或明确失败证据时才给出
 * `inform` 或 `recommend`。该结果只指导提示与监督，不终止 Run，也不降低推理档位。
 *
 * @example
 * ```ts
 * const risk = assessProgressRisk({ assessment, progress, budget, requestBudget });
 * console.log(risk.intervention, risk.signals.map((signal) => signal.code));
 * ```
 */
export interface ProgressRiskAssessment {
    /** 按固定顺序列出的有界活动信号，至多 7 项。 */
    readonly signals: readonly ProgressRiskSignal[];
    /** 干预等级。 */
    readonly intervention: ProgressIntervention;
    /** 是否存在明确失败证据（重复失败、回归、验证或构建失败）。 */
    readonly explicitFailure: boolean;
}

/**
 * 风险派生所需的只读输入。
 *
 * @example
 * ```ts
 * const input: ProgressRiskInput = { assessment, progress, budget, requestBudget };
 * ```
 */
export interface ProgressRiskInput {
    readonly assessment: ProgressAssessment;
    readonly progress: ExecutionProgress;
    /** 当前统一执行预算快照；省略时只按进展信号判断。 */
    readonly budget?: ExecutionBudgetSnapshot;
    /** 当前请求级生成预算分配；省略时只按统一预算快照判断。 */
    readonly requestBudget?: GenerationBudgetAllocation;
}

function pathSegments(path: string): readonly string[] {
    return path.replace(/^\.\//u, "").split("/").filter((segment) => segment.length > 0);
}

function isGeneratedPath(path: string): boolean {
    return pathSegments(path).some((segment) => GENERATED_SEGMENTS.has(segment.toLowerCase()));
}

function isTemporaryPath(path: string): boolean {
    const segments = pathSegments(path);
    const file = segments.at(-1) ?? "";
    return segments.some((segment) => TEMPORARY_SEGMENTS.has(segment.toLowerCase()))
        || /(?:\.tmp|\.temp|\.swp|\.swo|\.bak|~)$/iu.test(file)
        || file === ".DS_Store";
}

function isDeliverablePath(path: string): boolean {
    return !isGeneratedPath(path) && !isTemporaryPath(path);
}

function deltaIsAttributable(delta: WorkspaceDelta): boolean {
    return delta.coverage === "complete"
        && delta.attribution === "action"
        && delta.scope === "action"
        && delta.omitted === 0
        && !delta.reasons.some((reason) => UNATTRIBUTED_REASONS.has(reason));
}

function isCreditedEntry(entry: WorkspaceDeltaEntry): boolean {
    return (entry.kind === "created" || entry.kind === "modified"
        || entry.kind === "deleted" || entry.kind === "renamed")
        && isDeliverablePath(entry.path);
}

/**
 * 判断工作区增量元数据是否记录了可归因的源代码或工作区变更。
 *
 * @remarks
 * 只承认覆盖完整、归属单一动作、作用域为动作且未省略条目的增量，并排除生成目录、
 * 临时路径、不完整或并发归属的变化。用于验证时效，不读取文件正文。
 *
 * @param delta - 已提交的 `workspaceDelta` 元数据。
 * @returns 是否存在会使既有检查过期的可归因源变更。
 * @example
 * ```ts
 * const stale = workspaceDeltaHasSourceChange(event.workspaceDelta ?? emptyDelta);
 * ```
 */
export function workspaceDeltaHasSourceChange(delta: WorkspaceDelta): boolean {
    return deltaIsAttributable(delta) && delta.entries.some(isCreditedEntry);
}

interface CreditedChange {
    readonly path: string;
    readonly kind: "created" | "modified" | "deleted" | "renamed";
    readonly previousPath?: string;
    readonly digest?: string;
    readonly contentKey: string;
}

function changeKindFromRef(before: string | null, after: string | null): CreditedChange["kind"] | undefined {
    if (before === after) return undefined;
    if (before === null) return after === null ? undefined : "created";
    if (after === null) return "deleted";
    return "modified";
}

function creditedChanges(event: Extract<TrajectoryEvent, { readonly eventType: "tool_finished" }>): readonly CreditedChange[] {
    const byPath = new Map<string, CreditedChange>();
    for (const ref of event.fileChanges ?? []) {
        const kind = changeKindFromRef(ref.before, ref.after);
        if (kind === undefined || !isDeliverablePath(ref.path)) continue;
        byPath.set(ref.path, {
            path: ref.path,
            kind,
            ...(ref.after === null ? {} : { digest: ref.after }),
            contentKey: canonicalJson([ref.before, ref.after]),
        });
    }
    const delta = event.workspaceDelta;
    if (delta !== undefined && deltaIsAttributable(delta)) {
        for (const entry of delta.entries) {
            if (!isCreditedEntry(entry)) continue;
            const digest = entry.content?.kind === "digest" && typeof entry.content.after === "string"
                ? entry.content.after
                : undefined;
            byPath.set(entry.path, {
                path: entry.path,
                kind: entry.kind as CreditedChange["kind"],
                ...(entry.previousPath === undefined ? {} : { previousPath: entry.previousPath }),
                ...(digest === undefined ? {} : { digest }),
                contentKey: canonicalJson([entry.content ?? null]),
            });
        }
    }
    return [...byPath.values()].sort((left, right) =>
        left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
}

/**
 * 一条当前仍存在的已提交交付物，按统一交付物归因规则筛选。
 *
 * @remarks
 * 只来自已提交精确文件引用或完整归因的 `workspaceDelta`，排除生成、临时、
 * 部分、不确定、并发和聚合条目；不包含文件正文。
 *
 * @example
 * ```ts
 * const deliverable: CommittedDeliverable = {
 *     path: "src/app.ts", kind: "created", evidenceSequence: 4,
 * };
 * ```
 */
export interface CommittedDeliverable {
    readonly path: string;
    readonly kind: "created" | "modified" | "renamed";
    readonly digest?: string;
    readonly evidenceSequence: number;
}

/**
 * 从已提交事件推导当前仍存在的交付物集合。
 *
 * @remarks
 * 删除与重命名会更新当前路径集合；结果按事实顺序覆盖同一路径，再按证据新近度
 * 限制数量并最终按路径排序。函数不读取文件、不调用模型，不依赖事件插入顺序。
 *
 * @param events - 同一 Run 的已提交事实，可包含其他事件类型。
 * @param limit - 最多保留的交付物数量，默认 16。
 * @returns 有界、去重并按路径排序的交付物。
 * @example
 * ```ts
 * const deliverables = collectCommittedDeliverables(committedEvents, 16);
 * ```
 */
export function collectCommittedDeliverables(
    events: readonly Readonly<TrajectoryEvent>[],
    limit = 16,
): readonly CommittedDeliverable[] {
    const bound = Math.max(0, Math.min(16, Math.trunc(limit)));
    if (bound === 0) return [];
    const present = new Map<string, CommittedDeliverable>();
    const ordered = [...events].sort((left, right) => left.sequence - right.sequence);
    for (const event of ordered) {
        if (event.eventType !== "tool_finished") continue;
        if (event.workspaceDelta?.attribution === "aggregate") continue;
        for (const change of creditedChanges(event)) {
            if (change.kind === "deleted") {
                present.delete(change.path);
                continue;
            }
            if (change.kind === "renamed" && change.previousPath !== undefined) {
                present.delete(change.previousPath);
            }
            present.set(change.path, {
                path: change.path,
                kind: change.kind,
                ...(change.digest === undefined ? {} : { digest: change.digest }),
                evidenceSequence: event.sequence,
            });
        }
    }
    const entries = [...present.values()];
    const selected = entries.length <= bound
        ? entries
        : [...entries]
            .sort((left, right) =>
                right.evidenceSequence - left.evidenceSequence
                || (left.path < right.path ? -1 : left.path > right.path ? 1 : 0))
            .slice(0, bound);
    return selected.sort((left, right) =>
        left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
}

function boundedSequences(sequences: readonly (number | undefined)[]): readonly number[] {
    const unique = new Set<number>();
    for (const sequence of sequences) {
        if (typeof sequence === "number" && Number.isSafeInteger(sequence) && sequence > 0) {
            unique.add(sequence);
        }
    }
    return [...unique].sort((left, right) => left - right).slice(-MAX_EVIDENCE_SEQUENCES);
}

function recentSequences(sequences: readonly number[]): readonly number[] {
    return boundedSequences(sequences);
}

function requirementText(goal: Goal): string {
    const parts: string[] = [goal.definition.intent];
    for (const message of goal.state.messages) {
        if (message.role === "user" && message.runId === goal.state.run.id) {
            parts.push(message.content);
        }
    }
    const stage = goal.state.run.currentStage;
    if (stage !== undefined) {
        parts.push(stage.target, ...stage.acceptanceCriteria);
    }
    return parts.join("\n");
}

function criterionCommand(label: string): string {
    return label.split(/\s+=>\s+/u)[0] ?? label;
}

function isArtifactCriterion(item: NonNullable<ExecutionProgress["criteria"]>[number]): boolean {
    return item.source !== "observed" && verificationKind(criterionCommand(item.label)) === "artifact";
}

function deliverableRequirement(goal: Goal, progress: ExecutionProgress | undefined): DeliverableRequirement {
    const text = requirementText(goal);
    if (NO_WRITE_PATTERN.test(text)) return "not_required";
    const criteria = progress?.criteria ?? [];
    if (criteria.some(isArtifactCriterion)) return "required";
    const writes = text.split("\n").some(line => WRITE_VERB_PATTERN.test(line)
        && (WRITE_OBJECT_PATTERN.test(line) || PATH_LIKE_PATTERN.test(line)));
    if (writes) return "required";
    return AUDIT_PATTERN.test(text) ? "not_required" : "unknown";
}

function metricTrendOf(criteria: CriteriaList | undefined): QualityProgress["metricTrend"] {
    const trends = (criteria ?? []).flatMap((item) => item.metric === undefined ? [] : [item.metric.trend]);
    if (trends.length === 0) return undefined;
    if (trends.includes("regressed")) return "regressed";
    if (trends.includes("improved")) return "improved";
    if (trends.includes("plateau")) return "plateau";
    return "initial";
}

type CriteriaList = NonNullable<ExecutionProgress["criteria"]>;

/**
 * 从已提交事实确定性重建五个独立进展维度。
 *
 * @remarks
 * 只读取当前 Goal 的提交事实（证据索引/事件序号）、已有进展摘要和工作区增量元数据；
 * 不读取文件正文、不调用模型、不修改输入，也不依赖事件插入顺序。输出不含路径、命令、
 * 工具输出或推理文本，恢复和重新裁剪历史后会得到相同结果。
 *
 * @param input - Goal、已提交证据与可选进展摘要。
 * @returns 五个独立维度的内容无关评估。
 * @example
 * ```ts
 * const assessment = assessProgress({ goal, evidence: index, progress });
 * console.log(assessment.deliverables.status);
 * ```
 */
export function assessProgress(input: ProgressAssessmentInput): ProgressAssessment {
    const events = isEvidenceIndex(input.evidence)
        ? [...input.evidence.events.values()]
        : [...input.evidence];
    events.sort((left, right) => left.sequence - right.sequence);
    const progress = input.progress;

    const requirement = deliverableRequirement(input.goal, progress);
    let recovery: ProgressAssessment["recovery"];
    const fingerprints = new Set<string>();
    const observationFlags: { readonly sequence: number; readonly repeated: boolean; readonly added: boolean }[] = [];
    let distinctObservations = 0;
    let repeatedObservations = 0;
    let newErrorKinds = 0;
    const errorKinds = new Set<string>();
    const newPathSet = new Set<string>();
    const presentPaths = new Set<string>();
    let successfulOperations = 0;
    let failedOperations = 0;
    let workspaceChanges = 0;
    let latestOutcomeSuccess: boolean | undefined;
    let latestEventAddedInfo = false;
    let latestEventChangeCount = 0;
    let latestObservationSequence: number | undefined;
    const newInfoSequences: number[] = [];
    const executionSequences: number[] = [];
    const deliverableSequences: number[] = [];
    const operationOutcomes: { readonly sequence: number; readonly success: boolean }[] = [];
    const failureKinds = new Map<string, { readonly toolId: string; readonly sequence: number }>();
    const lastSuccessByTool = new Map<string, number>();

    for (const event of events) {
        if (event.eventType === "steer_input_applied" || event.eventType === "run_stage_accepted") {
            recovery = undefined;
        }
        if (event.eventType === "model_repair_feedback_recorded" && event.payload.stage === "decide"
            && event.payload.feedback.code === "MODEL_OUTPUT_TRUNCATED") {
            recovery = { truncations: (recovery?.truncations ?? 0) + 1, lastTruncationSequence: event.sequence };
        }
        if (event.eventType !== "tool_finished") continue;
        if (event.workspaceDelta?.attribution === "aggregate") continue;
        const changes = creditedChanges(event);
        const observation = event.payload.observation;
        const toolId = event.payload.toolId;
        const changeSignature = changes.map((change) => [change.path, change.kind, change.contentKey]);
        const fingerprint = createHash("sha256")
            .update(canonicalJson({ toolId, observation, changes: changeSignature }))
            .digest("hex");
        const fingerprintRepeated = fingerprints.has(fingerprint);
        if (!fingerprintRepeated) {
            fingerprints.add(fingerprint);
            distinctObservations += 1;
        } else {
            repeatedObservations += 1;
        }

        let newPathAdded = false;
        for (const change of changes) {
            workspaceChanges += 1;
            if (change.kind === "deleted") {
                presentPaths.delete(change.path);
            } else {
                if (change.kind === "renamed" && change.previousPath !== undefined) {
                    presentPaths.delete(change.previousPath);
                }
                presentPaths.add(change.path);
                if (!newPathSet.has(change.path)) {
                    newPathSet.add(change.path);
                    newPathAdded = true;
                }
            }
        }
        if (changes.length > 0) deliverableSequences.push(event.sequence);
        latestEventChangeCount = changes.length;

        let newErrorKind = false;
        if (observation.kind === "success") {
            successfulOperations += 1;
            lastSuccessByTool.set(toolId, event.sequence);
            latestOutcomeSuccess = true;
        } else {
            failedOperations += 1;
            latestOutcomeSuccess = false;
            const errorKey = `${toolId}:${observation.code}`;
            if (!errorKinds.has(errorKey)) {
                errorKinds.add(errorKey);
                newErrorKinds += 1;
                newErrorKind = true;
            }
            failureKinds.set(errorKey, { toolId, sequence: event.sequence });
        }
        operationOutcomes.push({ sequence: event.sequence, success: observation.kind === "success" });
        executionSequences.push(event.sequence);

        const added = !fingerprintRepeated || newPathAdded || newErrorKind;
        latestEventAddedInfo = added;
        latestObservationSequence = event.sequence;
        observationFlags.push({ sequence: event.sequence, repeated: fingerprintRepeated, added });
        if (added) newInfoSequences.push(event.sequence);
        if (changes.length > 0 || (requirement === "not_required" && added && observation.kind === "success")) {
            recovery = undefined;
        }
    }

    let repeatedObservationStreak = 0;
    for (let index = observationFlags.length - 1; index >= 0; index -= 1) {
        if (!observationFlags[index]!.repeated) break;
        repeatedObservationStreak += 1;
    }
    let consecutiveFailedOperations = 0;
    for (let index = operationOutcomes.length - 1; index >= 0; index -= 1) {
        if (operationOutcomes[index]!.success) break;
        consecutiveFailedOperations += 1;
    }
    const hasObservations = observationFlags.length > 0;
    const latestObservation = hasObservations
        ? (observationFlags.at(-1)!.repeated ? "repeated" as const : "new" as const)
        : undefined;

    const criteria = progress?.criteria;
    const artifactPassed = (criteria ?? []).some((item) => isArtifactCriterion(item) && item.status === "passed");
    const deliverablePresent = presentPaths.size > 0 || artifactPassed;
    const deliverableStatus: DeliverableProgress["status"] = requirement === "not_required"
        ? "not_required"
        : deliverablePresent
            ? "present"
            : requirement === "required"
                ? "missing"
                : "unknown";

    const mandatoryAcceptance = (progress?.acceptance ?? []).filter((item) => item.assessment === "mandatory");
    const acceptanceFailed = mandatoryAcceptance.some((item) => item.status === "failed");
    const acceptanceStale = mandatoryAcceptance.some((item) => item.status === "stale");
    const acceptancePassed = mandatoryAcceptance.length > 0
        && mandatoryAcceptance.every((item) => item.status === "passed");
    const verificationStatus: VerificationProgress["status"] = progress === undefined
        ? "unknown"
        : progress.verification === "failed" || progress.build?.status === "failed" || acceptanceFailed
            ? "failed"
            : progress.verification === "stale"
                || (progress.verification === "unknown" && progress.build?.status === "stale")
                || acceptanceStale
                ? "stale"
                : progress.verification === "passed"
                    || (progress.verification === "unknown" && progress.build?.status === "passed")
                    || (progress.verification === "unknown" && acceptancePassed)
                    ? "passed"
                    : "unknown";
    let passedChecks = 0;
    let failedChecks = 0;
    for (const item of criteria ?? []) {
        if (item.status === "passed") passedChecks += 1;
        if (item.status === "failed") failedChecks += 1;
    }
    for (const item of progress?.requestedChecks ?? []) {
        if (item.status === "passed") passedChecks += 1;
        if (item.status === "failed") failedChecks += 1;
    }
    for (const item of mandatoryAcceptance) {
        if (item.status === "passed") passedChecks += 1;
        if (item.status === "failed") failedChecks += 1;
    }
    const gaps = progress === undefined
        ? { unresolvedCriteria: 0, unresolvedChecks: 0, unresolvedAcceptance: 0 }
        : summarizeProgressGaps(progress);
    const unresolvedChecks = gaps.unresolvedCriteria + gaps.unresolvedChecks + gaps.unresolvedAcceptance;
    const latestCheckSequence = [progress?.lastVerificationSequence, progress?.build?.sequence]
        .filter((value): value is number => value !== undefined)
        .sort((left, right) => left - right)
        .at(-1);
    const sourceChanged = progress?.lastChangeSequence !== undefined || workspaceChanges > 0;
    const verificationSequences = boundedSequences([
        progress?.lastChangeSequence,
        progress?.lastVerificationSequence,
        progress?.build?.sequence,
        ...(criteria ?? []).map((item) => item.sequence),
    ]);

    let resolvedErrorKinds = 0;
    let unresolvedErrorKinds = 0;
    const qualitySequences: number[] = [];
    for (const item of criteria ?? []) {
        if (item.sequence !== undefined) qualitySequences.push(item.sequence);
    }
    for (const failure of failureKinds.values()) {
        const successSequence = lastSuccessByTool.get(failure.toolId);
        if (successSequence !== undefined && successSequence > failure.sequence) {
            resolvedErrorKinds += 1;
            qualitySequences.push(successSequence);
        } else {
            unresolvedErrorKinds += 1;
            qualitySequences.push(failure.sequence);
        }
    }
    const metricTrend = metricTrendOf(criteria);
    const qualityStatus: QualityProgress["status"] = metricTrend === "regressed"
        ? "regressed"
        : metricTrend === "improved" || (resolvedErrorKinds > 0 && unresolvedErrorKinds === 0)
            ? "improved"
            : metricTrend === "plateau" || metricTrend === "initial" || unresolvedErrorKinds > 0
                ? "unchanged"
                : "unknown";

    const information: InformationIncrement = {
        status: !hasObservations ? "unknown" : latestEventAddedInfo ? "advanced" : "unchanged",
        distinctObservations,
        repeatedObservations,
        ...(latestObservation === undefined ? {} : { latestObservation }),
        ...(latestObservationSequence === undefined ? {} : { latestObservationSequence }),
        repeatedObservationStreak,
        newPaths: newPathSet.size,
        newErrorKinds,
        evidenceSequences: recentSequences(newInfoSequences),
    };
    const execution: ExecutionIncrement = {
        status: !hasObservations
            ? "unknown"
            : latestOutcomeSuccess === true || latestEventChangeCount > 0
                ? "advanced"
                : "unchanged",
        successfulOperations,
        failedOperations,
        consecutiveFailedOperations,
        workspaceChanges,
        evidenceSequences: recentSequences(executionSequences),
    };
    const deliverables: DeliverableProgress = {
        requirement,
        status: deliverableStatus,
        presentPaths: presentPaths.size,
        evidenceSequences: recentSequences(deliverableSequences),
    };
    const verification: VerificationProgress = {
        status: verificationStatus,
        ...(progress?.build === undefined ? {} : { buildStatus: progress.build.status }),
        passedChecks,
        failedChecks,
        unresolvedChecks,
        ...(latestCheckSequence === undefined ? {} : { latestCheckSequence }),
        ...(progress?.lastChangeSequence === undefined ? {} : { lastChangeSequence: progress.lastChangeSequence }),
        sourceChanged,
        ...(progress?.evidenceSummary === undefined ? {} : { evidence: {
            total: progress.evidenceSummary.total,
            current: progress.evidenceSummary.current,
            stale: progress.evidenceSummary.stale,
            unknown: progress.evidenceSummary.unknown,
            passed: progress.evidenceSummary.passed,
            failed: progress.evidenceSummary.failed,
            unverified: progress.evidenceSummary.unverified,
        } }),
        evidenceSequences: verificationSequences,
    };
    const quality: QualityProgress = {
        status: qualityStatus,
        ...(metricTrend === undefined ? {} : { metricTrend }),
        resolvedErrorKinds,
        unresolvedErrorKinds,
        evidenceSequences: recentSequences(qualitySequences),
    };
    if (recovery && hasVerificationProgress(progress, recovery.lastTruncationSequence)) recovery = undefined;
    return { information, execution, deliverables, verification, quality, ...(recovery ? { recovery } : {}) };
}

function hasVerificationProgress(progress: ExecutionProgress | undefined, after: number): boolean {
    if (progress?.verification === "passed" && (progress.lastVerificationSequence ?? 0) > after) return true;
    if (progress?.build?.status === "passed" && progress.build.sequence > after) return true;
    return progress?.criteria?.some(item => (item.sequence ?? 0) > after
        && (item.status === "passed" || item.metric?.trend === "improved")) === true;
}

function isEvidenceIndex(
    value: CommittedEvidenceIndex | readonly Readonly<TrajectoryEvent>[],
): value is CommittedEvidenceIndex {
    return !Array.isArray(value);
}

/**
 * 从进展评估与预算事实派生有界风险信号和干预等级。
 *
 * @remarks
 * 每个信号都由至少一个独立条件触发；单个弱信号或单独的预算压力保持 `none`，
 * 多信号组合或明确失败证据才会提升为 `inform`/`recommend`。本函数不改变执行限制、
 * 推理档位、预算保留或终止路径，也不设置固定探索轮次上限。
 *
 * @param input - 进展评估、当前进展与可选预算事实。
 * @returns 有界活动信号、干预等级与显式失败标记。
 * @example
 * ```ts
 * const risk = assessProgressRisk({ assessment, progress, budget, requestBudget });
 * if (risk.intervention === "recommend") console.log(risk.signals);
 * ```
 */
export function assessProgressRisk(input: ProgressRiskInput): ProgressRiskAssessment {
    const { assessment, progress } = input;
    const signals: ProgressRiskSignal[] = [];
    const information = assessment.information;
    if (information.repeatedObservationStreak > 0) {
        signals.push({
            code: "repeated_observation",
            evidenceSequences: boundedSequences([information.latestObservationSequence]),
            count: information.repeatedObservationStreak,
        });
    }
    if (information.status === "unchanged") {
        signals.push({
            code: "no_new_evidence",
            evidenceSequences: boundedSequences([information.latestObservationSequence]),
        });
    }
    if (assessment.deliverables.requirement === "required" && assessment.deliverables.status === "missing") {
        signals.push({
            code: "missing_deliverable",
            evidenceSequences: assessment.deliverables.evidenceSequences,
        });
    }
    if (assessment.execution.consecutiveFailedOperations >= 2) {
        const count = assessment.execution.consecutiveFailedOperations;
        signals.push({
            code: "repeated_failure",
            evidenceSequences: recentSequences(assessment.execution.evidenceSequences.slice(-count)),
            count,
        });
    } else if (assessment.verification.failedChecks >= 2) {
        signals.push({
            code: "repeated_failure",
            evidenceSequences: assessment.verification.evidenceSequences,
            count: assessment.verification.failedChecks,
        });
    }
    const verificationDebt = assessment.verification.status === "failed"
        || assessment.verification.status === "stale"
        || assessment.verification.unresolvedChecks > 0
        || (assessment.verification.sourceChanged && assessment.verification.status !== "passed");
    if (verificationDebt) {
        signals.push({
            code: "verification_debt",
            evidenceSequences: assessment.verification.evidenceSequences,
        });
    }
    if (assessment.quality.status === "regressed") {
        signals.push({
            code: "regression",
            evidenceSequences: assessment.quality.evidenceSequences,
        });
    }
    const budgetPressure = input.requestBudget?.admission.kind === "deny"
        || input.requestBudget?.prioritizeVerification === true
        || input.budget?.prioritizeVerification === true
        || input.budget?.remainingSteps === 0
        || input.budget?.remainingModelRequests === 0
        || input.budget?.remainingTimeMs === 0;
    if (budgetPressure) {
        signals.push({ code: "budget_pressure", evidenceSequences: [] });
    }
    const explicitFailure = assessment.execution.consecutiveFailedOperations >= 2
        || assessment.verification.failedChecks >= 2
        || assessment.verification.status === "failed"
        || assessment.verification.buildStatus === "failed"
        || assessment.quality.status === "regressed";
    const highRisk = signals.some((signal) => signal.code === "missing_deliverable"
        || signal.code === "verification_debt"
        || signal.code === "repeated_failure"
        || signal.code === "regression"
        || signal.code === "budget_pressure");
    const intervention: ProgressIntervention = explicitFailure
        ? "recommend"
        : signals.length >= 2 && highRisk
            ? "recommend"
            : signals.length >= 2
                ? "inform"
                : "none";
    return {
        signals: signals.slice(0, MAX_RISK_SIGNALS),
        intervention,
        explicitFailure,
    };
}
