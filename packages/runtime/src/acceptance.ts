import { isRecord } from "../../contracts/src/index";
import type { Goal, GoalMessage, Observation } from "./domain";
import { parseNodeTestInvocation, readGoalVerificationRequests } from "./goal-verification";
import { buildStatus, checkResult, verificationKind } from "./verification-kind";

/**
 * 一次已提交 Bash 检查尝试；可选字段用于定位同一动作的提交事件与 Run 水位。
 *
 * @example
 * ```ts
 * const attempt: CheckAttempt = {
 *     runId: "run-1", sequence: 4, startedAt: 2, command: "pytest -q",
 *     observation: { kind: "success", summary: "ok", output: { exitCode: 0 } },
 * };
 * ```
 */
export type CheckAttempt = {
    runId: string;
    sequence: number;
    startedAt: number;
    command: string;
    observation: Observation;
    /** 同一次检查所属的 Run 序号（若调用方已知）。 */
    runNumber?: number;
    /** 该 Run 的提交水位（若调用方已知）。 */
    watermark?: number;
    /** 可被模型证据引用定位的已提交事件序号（tool_finished 与 observation_recorded）。 */
    eventSequences?: readonly number[];
};

/**
 * 可比较的数值指标目标。
 *
 * @example
 * ```ts
 * const target: AcceptanceTarget = { name: "speedup", operator: ">=", target: 2, unit: "x" };
 * ```
 */
export type AcceptanceTarget = { name: string; operator: ">=" | "<="; target: number; unit: string };

/**
 * 归约后的验收条件。阶段修订不覆盖用户来源，也不能为自己提供证据。
 *
 * @example
 * ```ts
 * const criterion: AcceptanceCriterion = {
 *     source: "user", label: "pytest -q", afterSequence: 0, runId: "run-1",
 * };
 * ```
 */
export type AcceptanceCriterion = {
    source: "user" | "stage" | "observed";
    label: string;
    command?: string;
    target?: AcceptanceTarget;
    afterSequence: number;
    runId: string;
};

type Criterion = AcceptanceCriterion;

/**
 * 用户验收消息行解析结果。
 *
 * @example
 * ```ts
 * const event = readAcceptanceLine("check: pytest");
 * ```
 */
export type AcceptanceLine =
    | { readonly kind: "criterion"; readonly label: string; readonly command?: string; readonly target?: AcceptanceTarget }
    | { readonly kind: "cancel_criterion"; readonly label: string }
    | { readonly kind: "cancel_tests" };

function parseTarget(text: string): AcceptanceTarget | undefined {
    const match = /^([\w.-]{1,48})\s*(>=|<=)\s*(-?\d+(?:\.\d+)?)([a-zA-Z%/]*)$/u.exec(text);
    if (!match || !Number.isFinite(Number(match[3]))) return undefined;
    return { name: match[1]!, operator: match[2] === ">=" ? ">=" : "<=", target: Number(match[3]), unit: match[4]! };
}

/**
 * 从条件文本解析完整命令与可选指标目标。
 *
 * @param label - 已提取的验收条件正文。
 * @returns 可绑定的直接命令与指标目标；无法解析时不返回命令。
 * @example
 * ```ts
 * const parsed = parseAcceptanceCriterion("./bench => speedup >= 2x");
 * ```
 */
export function parseAcceptanceCriterion(label: string): { command?: string; target?: AcceptanceTarget } {
    const [command, threshold, extra] = label.split(/\s+=>\s+/u);
    if (!command || extra !== undefined || !verificationKind(command)) return {};
    if (threshold === undefined) return { command };
    const target = parseTarget(threshold);
    return target ? { command, target } : {};
}

function instruction(line: string) {
    return /^(?:check|verification|验证命令|验收|检查)[:：]\s*(.+)$/iu.exec(line)?.[1]
        ?? /^(?:(?:please )?(?:run|execute) |(?:请)?(?:执行|运行|跑)\s*)`?([^`]+?)`?[.。]?$/iu.exec(line)?.[1];
}

/**
 * 计算验收条件的逻辑键；同命令同指标方向仅替换阈值时保持同一逻辑键。
 *
 * @param label - 条件正文。
 * @param parsed - 已解析的命令与指标目标。
 * @returns 稳定的逻辑条件键。
 * @example
 * ```ts
 * const key = readAcceptanceCriterionKey("./bench => speedup >= 2x", { command: "./bench", target });
 * ```
 */
export function readAcceptanceCriterionKey(label: string, parsed: Pick<Criterion, "command" | "target">) {
    const target = parsed.target;
    return target ? JSON.stringify([parsed.command, target.name, target.unit, target.operator]) : label;
}

function userCriterion(line: string) {
    const label = instruction(line);
    if (!label || label.length > 256 || parseNodeTestInvocation(label)) return undefined;
    const parsed = parseAcceptanceCriterion(label);
    if (!parsed.command && !/^(?:check|验收)[:：]/iu.test(line)) return undefined;
    return { label, ...parsed };
}

/**
 * 解析单行用户验收消息；取消只撤销当前明确匹配的要求。
 *
 * @param line - 已去除首尾空白的用户消息行。
 * @returns 条件声明、精确取消或测试取消事件；无关行返回 `undefined`。
 * @example
 * ```ts
 * const event = readAcceptanceLine("取消验收：test -s out.json");
 * ```
 */
export function readAcceptanceLine(line: string): AcceptanceLine | undefined {
    const item = userCriterion(line);
    if (item) return { kind: "criterion", ...item };
    const cancel = /^(?:cancel check|取消验收)[:：]\s*(.+)$/iu.exec(line);
    if (cancel) return { kind: "cancel_criterion", label: cancel[1]! };
    if (readGoalVerificationRequests(line).some(request => request.kind === "cancel_tests")) {
        return { kind: "cancel_tests" };
    }
    return undefined;
}

/**
 * 归一化阶段声明中的验收条件文本。
 *
 * @param text - 模型提交的阶段验收条件。
 * @returns 有界标签及可解析的命令/指标目标。
 * @example
 * ```ts
 * const stageCriterion = readStageAcceptanceCriterion("check: pytest -q");
 * ```
 */
export function readStageAcceptanceCriterion(text: string): { label: string; command?: string; target?: AcceptanceTarget } {
    const label = (instruction(text) ?? text).slice(0, 257);
    const parsed = label.length <= 256 ? parseAcceptanceCriterion(label) : {};
    return { label, ...parsed };
}

const requestedChange = /^(?:(?:please )?(?:implement|fix|refactor|modify|patch|create|write|update|ensure|preserve|prevent|support)\b|(?:请)?(?:修复|实现|创建|写入|修改|更新|重构|确保|保证|支持|防止))/iu;
const obligation = /\b(?:must|shall)\b|必须|不得/u;

/** 从原文取有明确义务的短句，长段和代码仍保留在原始消息中。自然语言绝不解析为待执行命令。 */
export function* userAcceptanceLines(text: string): Generator<AcceptanceLine> {
    let fence: string | undefined;
    for (const raw of text.split("\n")) {
        const line = raw.trim();
        const marker = /^(?:```|~~~)/u.exec(line)?.[0];
        if (marker) {
            fence = fence === marker ? undefined : fence ?? marker;
            continue;
        }
        if (fence || !line || line.startsWith(">")) continue;
        const explicit = readAcceptanceLine(line);
        if (explicit) {
            yield explicit;
            continue;
        }
        yield* userObligations(line);
    }
}

function* userObligations(line: string): Generator<AcceptanceLine> {
    for (const sentence of line.split(/(?:[。；]|[.!;]\s+|\.$)/u)) {
        const text = sentence.trim().replace(/^(?:[-*]|\d+[.)])\s+/u, "");
        if (!requestedChange.test(text) && !obligation.test(text)) continue;
        for (const label of text.split(/，(?:并且|同时)?|, (?=ensure |prevent |preserve )/u)) {
            if (!label.trim() || label.length > 256) continue;
            yield { kind: "criterion", label: label.trim() };
        }
    }
}

function applyLine(active: Map<string, Criterion>, event: AcceptanceLine, runId: string, afterSequence: number) {
    if (event.kind === "criterion") {
        const key = readAcceptanceCriterionKey(event.label, event);
        active.delete(key);
        active.set(key, {
            ...(event.command === undefined ? {} : { command: event.command }),
            ...(event.target === undefined ? {} : { target: event.target }),
            source: "user", label: event.label, afterSequence, runId,
        });
        return;
    }
    if (event.kind === "cancel_criterion") {
        const key = readAcceptanceCriterionKey(event.label, parseAcceptanceCriterion(event.label));
        if (active.get(key)?.label === event.label) active.delete(key);
        return;
    }
    for (const [key, item] of active) {
        if (item.command && verificationKind(item.command) === "test") active.delete(key);
    }
}

/** 用户可修订验收要求，阶段反馈、模型正文和宿主回执均不能代替用户。 */
export function isRequirementMessage(message: GoalMessage) {
    return message.role === "user" && ["goal_intent", "user_input", "interaction_response"].includes(message.source.kind);
}

/** 只从用户消息和当前阶段读取条件。阶段修订不覆盖用户来源，也不能为自己提供证据。 */
export function acceptanceCriteria(goal: Goal, proposed = goal.state.run.currentStage?.acceptanceCriteria ?? []) {
    const active = new Map<string, Criterion>();
    for (const message of goal.state.messages) {
        if (!isRequirementMessage(message)) continue;
        for (const line of userAcceptanceLines(message.content)) {
            applyLine(active, line, message.runId, message.position.afterSequence);
        }
    }
    addStageCriteria(active, proposed, goal.state.run.id);
    return [...active.values()];
}

function addStageCriteria(active: Map<string, Criterion>, proposed: readonly string[], runId: string) {
    for (const text of proposed) {
        const item = readStageAcceptanceCriterion(text);
        const key = readAcceptanceCriterionKey(item.label, item);
        if (!active.has(key)) active.set(key, { ...item, source: "stage", afterSequence: 0, runId });
    }
}

/**
 * 读取检查尝试中已提交的输出对象；拒绝、非命令失败与缺失输出不返回。
 *
 * @param attempt - 已提交的检查尝试。
 * @returns 工具观察输出对象；无法作为命令证据时返回 `undefined`。
 * @example
 * ```ts
 * const output = readAcceptanceAttemptOutput(attempt);
 * ```
 */
export function readAcceptanceAttemptOutput(attempt: CheckAttempt): Record<string, unknown> | undefined {
    const observation = attempt.observation;
    if (observation.kind === "rejected") return undefined;
    if (observation.kind === "failure" && observation.code !== "COMMAND_FAILED") return undefined;
    const output = observation.kind === "success" ? observation.output : observation.details;
    return isRecord(output) ? output : undefined;
}

/**
 * 读取检查尝试绑定工作区的版本印记。
 *
 * @param attempt - 已提交的检查尝试。
 * @returns 合法的 `workspace-v1` 印记；缺失或非法时返回 `undefined`。
 * @example
 * ```ts
 * const stamp = readAcceptanceAttemptStamp(attempt);
 * ```
 */
export function readAcceptanceAttemptStamp(attempt: CheckAttempt): string | undefined {
    const output = readAcceptanceAttemptOutput(attempt);
    if (!output) return undefined;
    const stamp = isRecord(output.nodeTestResult) ? output.nodeTestResult.workspaceStamp : output.verificationStamp;
    return typeof stamp === "string" && /^workspace-v1:[a-f0-9]{64}$/u.test(stamp) ? stamp : undefined;
}

function measurement(attempt: CheckAttempt, target: AcceptanceTarget) {
    const output = readAcceptanceAttemptOutput(attempt);
    if (!output || output.exitCode !== 0 || output.outputTruncation) return undefined;
    if (!readAcceptanceAttemptStamp(attempt) || typeof output.stdout !== "string") return undefined;
    return readMeasurement(output.stdout, target);
}

function readMeasurement(stdout: string, target: AcceptanceTarget) {
    const lines = stdout.split(/\r?\n/u).filter(line => line.startsWith(target.name + ":"));
    if (lines.length !== 1) return undefined;
    const match = /^\s*(-?\d+(?:\.\d+)?)([a-zA-Z%/]*)\s*$/u.exec(lines[0]!.slice(target.name.length + 1));
    if (!match || match[2] !== target.unit) return undefined;
    const value = Number(match[1]);
    return Number.isFinite(value) ? value : undefined;
}

function trend(delta: number) {
    if (delta === 0) return "plateau" as const;
    return delta > 0 ? "improved" as const : "regressed" as const;
}

function metrics(target: AcceptanceTarget, attempts: CheckAttempt[]) {
    const values = attempts.map(attempt => measurement(attempt, target));
    const current = values.at(-1);
    if (current === undefined) return undefined;
    const previous = values.at(-2);
    const increasing = target.operator === ">=";
    const best = values.reduce<number>((value, next) => next === undefined ? value
        : (increasing ? Math.max : Math.min)(value, next), current);
    return { ...target, current, best, trend: previous === undefined ? "initial" as const
        : trend(increasing ? current - previous : previous - current) };
}

type Status = "unverified" | "stale" | "passed" | "failed";

function statusOf(latest: CheckAttempt, stamp: string | undefined, criterion: Criterion, metric: ReturnType<typeof metrics>): Status {
    if (!stamp || !readAcceptanceAttemptStamp(latest)) return "unverified";
    if (readAcceptanceAttemptStamp(latest) !== stamp) return "stale";
    const status = checkResult(latest.command, latest.observation) ?? buildStatus(latest.observation);
    if (status === "unknown") return "unverified";
    if (status === "failed" || !criterion.target) return status;
    return metric ? compareMetric(metric) : "unverified";
}

function compareMetric(metric: NonNullable<ReturnType<typeof metrics>>): Status {
    const passed = metric.operator === ">=" ? metric.current >= metric.target : metric.current <= metric.target;
    return passed ? "passed" : "failed";
}

/**
 * 判断一次检查尝试是否属于条件要求的提交范围。
 *
 * @param item - 已提交的检查尝试。
 * @param criterion - 已归约的验收条件。
 * @param runOrder - Run 的顺序映射；缺失时按 1。
 * @param missingThroughRun - 不可得历史的最晚 Run 序号。
 * @returns 是否计入该条件。
 * @example
 * ```ts
 * const inScope = isAcceptanceAttemptInScope(attempt, criterion, runOrder, 0);
 * ```
 */
export function isAcceptanceAttemptInScope(
    item: CheckAttempt,
    criterion: Criterion,
    runOrder: ReadonlyMap<string, number>,
    missingThroughRun: number,
) {
    if (item.command !== criterion.command) return false;
    const run = runOrder.get(item.runId) ?? 1;
    if (run <= missingThroughRun) return false;
    if (item.runId === criterion.runId) return item.startedAt > criterion.afterSequence;
    return run > (runOrder.get(criterion.runId) ?? Number.POSITIVE_INFINITY);
}

/** 同一命令的最新已提交收据决定状态。历史最佳仅作比较，不替代当前版本。 */
export function assessCriteria(criteria: Criterion[], attempts: CheckAttempt[], stamp?: string,
    runOrder: ReadonlyMap<string, number> = new Map(), missingThroughRun = 0) {
    return criteria.map(criterion => {
        const { label, source, target } = criterion;
        const relevant = attempts.filter(item => isAcceptanceAttemptInScope(item, criterion, runOrder, missingThroughRun));
        const latest = relevant.at(-1);
        const metric = target ? metrics(target, relevant) : undefined;
        const status: Status = latest ? statusOf(latest, stamp, criterion, metric) : "unverified";
        return { label, source, status,
            ...(latest ? { runId: latest.runId, sequence: latest.sequence } : {}),
            ...(metric ? { metric } : {}) };
    });
}
