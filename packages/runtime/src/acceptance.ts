import { isRecord } from "../../contracts/src/index";
import type { Goal, Observation } from "./domain";
import { parseNodeTestInvocation, readGoalVerificationRequests } from "./goal-verification";
import { buildStatus, checkResult, verificationKind } from "./verification-kind";

export type CheckAttempt = {
    runId: string;
    sequence: number;
    startedAt: number;
    command: string;
    observation: Observation;
};

type Target = { name: string; operator: ">=" | "<="; target: number; unit: string };
type Criterion = {
    source: "user" | "stage" | "observed";
    label: string;
    command?: string;
    target?: Target;
    afterSequence: number;
    runId: string;
};

function parseTarget(text: string): Target | undefined {
    const match = /^([\w.-]{1,48})\s*(>=|<=)\s*(-?\d+(?:\.\d+)?)([a-zA-Z%/]*)$/u.exec(text);
    if (!match || !Number.isFinite(Number(match[3]))) return undefined;
    return { name: match[1]!, operator: match[2] === ">=" ? ">=" : "<=", target: Number(match[3]), unit: match[4]! };
}

function parseCriterion(label: string) {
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

/** 只从用户消息和当前阶段读取条件。阶段修订不覆盖用户来源，也不能为自己提供证据。 */
export function acceptanceCriteria(goal: Goal, proposed = goal.state.run.currentStage?.acceptanceCriteria ?? []) {
    const active = new Map<string, Criterion>();
    for (const message of goal.state.messages) {
        if (message.role !== "user" || !["goal_intent", "user_input", "interaction_response"].includes(message.source.kind)) continue;
        for (const raw of message.content.split("\n")) {
            const line = raw.trim();
            const cancel = /^(?:cancel check|取消验收)[:：]\s*(.+)$/iu.exec(line);
            if (cancel) active.delete(cancel[1]!);
            if (readGoalVerificationRequests(line).some(request => request.kind === "cancel_tests")) {
                for (const [key, item] of active) {
                    if (item.command && verificationKind(item.command) === "test") active.delete(key);
                }
            }
            const label = instruction(line);
            if (!label || label.length > 256 || parseNodeTestInvocation(label)) continue;
            const criterion = parseCriterion(label);
            if (!criterion.command && !/^(?:check|验收)[:：]/iu.test(line)) continue;
            active.set(label, { ...criterion, source: "user", label, afterSequence: message.position.afterSequence, runId: message.runId });
        }
    }
    for (const text of proposed) {
        const label = instruction(text) ?? text;
        if (!active.has(label)) active.set(label, { ...parseCriterion(label), source: "stage",
            label, afterSequence: 0, runId: goal.state.run.id });
    }
    return [...active.values()];
}

function outputOf(attempt: CheckAttempt) {
    const observation = attempt.observation;
    const output = observation.kind === "success" ? observation.output
        : observation.kind === "failure" && observation.code === "COMMAND_FAILED" ? observation.details : undefined;
    return isRecord(output) ? output : undefined;
}

function stampOf(attempt: CheckAttempt) {
    const output = outputOf(attempt);
    const stamp = isRecord(output?.nodeTestResult) ? output.nodeTestResult.workspaceStamp : output?.verificationStamp;
    return typeof stamp === "string" && /^workspace-v1:[a-f0-9]{64}$/u.test(stamp) ? stamp : undefined;
}

function measurement(attempt: CheckAttempt, target: Target) {
    const output = outputOf(attempt);
    if (!stampOf(attempt) || output?.exitCode !== 0 || output.outputTruncation || typeof output.stdout !== "string") return undefined;
    const lines = output.stdout.split(/\r?\n/u).filter(line => line.startsWith(target.name + ":"));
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

function metrics(target: Target, attempts: CheckAttempt[]) {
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
    if (!stamp || !stampOf(latest)) return "unverified";
    if (stampOf(latest) !== stamp) return "stale";
    const status = checkResult(latest.command, latest.observation) ?? buildStatus(latest.observation);
    if (status === "unknown") return "unverified";
    if (status === "failed" || !criterion.target) return status;
    if (!metric) return "unverified";
    const passed = metric.operator === ">=" ? metric.current >= metric.target : metric.current <= metric.target;
    return passed ? "passed" : "failed";
}

/** 同一命令的最新已提交收据决定状态。历史最佳仅作比较，不替代当前版本。 */
export function assessCriteria(criteria: Criterion[], attempts: CheckAttempt[], stamp?: string,
    runOrder = new Map<string, number>(), missingThroughRun = 0) {
    return criteria.map(criterion => {
        const { label, source, command, target } = criterion;
        const start = runOrder.get(criterion.runId) ?? 0;
        const relevant = attempts.filter(item => item.command === command
            && (runOrder.get(item.runId) ?? 1) > missingThroughRun
            && (item.runId === criterion.runId ? item.startedAt > criterion.afterSequence
                : (runOrder.get(item.runId) ?? 0) > start));
        const latest = relevant.at(-1);
        const metric = target ? metrics(target, relevant) : undefined;
        const status: Status = latest ? statusOf(latest, stamp, criterion, metric) : "unverified";
        return { label, source, status,
            ...(latest ? { runId: latest.runId, sequence: latest.sequence } : {}),
            ...(metric ? { metric } : {}) };
    });
}
