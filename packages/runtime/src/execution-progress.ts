import { isRecord } from "../../contracts/src/index";
import type { Goal } from "./domain";
import { readGoalVerification, requestedCheckProgress } from "./verification-report";
import type { CommittedEvidenceIndex } from "./evidence-gate";
import { parseNodeTestInvocation, readNodeTestCounts } from "./goal-verification";
import { recordsFileChanges, type TrajectoryEvent, type TrajectoryStore } from "./trajectory";

/** 当前 Run 已提交的只读轮次、写入和检查结果。序号指向 tool_finished，缺失表示尚无证据。 */
export type ExecutionProgress = {
    readonly requestedChecks?: readonly ReturnType<typeof requestedCheckProgress>[];
    readonly build?: { readonly command: string; readonly status: Check | "stale"; readonly sequence: number };
    readonly consecutiveReadOnlyTurns: number;
    readonly lastChangeSequence?: number;
    readonly lastVerificationSequence?: number;
    readonly verification: "unknown" | "passed" | "failed" | "stale";
};

type Finished = Extract<TrajectoryEvent, { eventType: "tool_finished" }>;
type Check = "passed" | "failed" | "unknown";

function testRunner(command: string) {
    if (parseNodeTestInvocation(command)) return "node";
    if (/^(?:(?:python3?|python3\.\d+) -m )?pytest(?: (?:-q+|-v+|[\w./-]+\.py|[\w./]+))*$/u.test(command)) return "pytest";
    if (command === "npm test" || command === "npm run test") return "npm";
    if (command === "cargo test") return "cargo";
    if (command === "go test ./...") return "go";
    return undefined;
}

function hasPassingTests(runner: string, stdout: string): boolean {
    const counts = readNodeTestCounts(stdout);
    if (runner === "node" || (runner === "npm" && counts)) {
        return counts !== undefined && counts.tests > 0 && counts.tests === counts.passed;
    }
    if (runner === "pytest") return /^(?:=+ )?[1-9]\d* passed in /mu.test(stdout);
    if (runner === "cargo") return /^test result: ok\. [1-9]\d* passed; 0 failed;/mu.test(stdout);
    if (runner === "go") return /^ok\s+\S+\s+(?:\d+(?:\.\d+)?s|\(cached\))/mu.test(stdout);
    return /^\s*Tests:?\s+[1-9]\d* passed\b/mu.test(stdout);
}

function testReport(output: Record<string, unknown>): string {
    return [output.stdout, output.stderr].filter(value => typeof value === "string").join("\n");
}

function checkResult(command: string, observation: Finished["payload"]["observation"]): Check | undefined {
    const runner = testRunner(command);
    if (!runner) return undefined;
    if (observation.kind === "failure") return observation.code === "COMMAND_FAILED" ? "failed" : "unknown";
    const output = observation.output;
    if (!isRecord(output) || output.exitCode !== 0) return "unknown";
    return hasPassingTests(runner, testReport(output)) ? "passed" : "unknown";
}

function startsDecision(event: TrajectoryEvent): boolean {
    return event.eventType === "model_context_frame" && event.payload.stage === "decide";
}

/** 同一批后续动作没有新 Decide 帧，Think、纠错和压缩均不另算一轮。 */
function readOnlyTurns(newestFirst: readonly TrajectoryEvent[]): number {
    let turns = 0;
    let readOnly = false;
    for (const event of newestFirst) {
        if (event.eventType === "tool_finished") {
            if (!event.readOnly) break;
            readOnly = true;
        }
        if (event.eventType === "observation_recorded" && event.payload.observation.kind === "rejected") break;
        if (startsDecision(event)) {
            if (!readOnly) break;
            turns++;
            readOnly = false;
        }
    }
    return turns;
}

function bashCommand(event: TrajectoryEvent) {
    if (event.eventType !== "tool_started") return undefined;
    const { input, toolId, actionId } = event.payload;
    if (toolId !== "bash") return undefined;
    if (!isRecord(input) || typeof input.command !== "string") return undefined;
    return { id: actionId, command: input.command };
}

const buildCommands = new Set(["tsc --noEmit", "npx tsc --noEmit", "cargo check", "cargo build", "go build ./...", "npm run build"]);

function buildStatus(observation: Finished["payload"]["observation"]): Check {
    if (observation.kind === "failure") return observation.code === "COMMAND_FAILED" ? "failed" : "unknown";
    return isRecord(observation.output) && observation.output.exitCode === 0 ? "passed" : "unknown";
}

function finishedCheck(event: TrajectoryEvent, commands: Map<string, string>) {
    if (event.eventType !== "tool_finished" || event.payload.toolId !== "bash") return undefined;
    const command = commands.get(event.payload.actionId);
    if (!command) return undefined;
    commands.delete(event.payload.actionId);
    if (buildCommands.has(command)) {
        return { kind: "build" as const, command, status: buildStatus(event.payload.observation) };
    }
    const status = checkResult(command, event.payload.observation);
    return status === undefined ? undefined : { kind: "test" as const, status };
}

function verificationHistory(events: readonly TrajectoryEvent[]) {
    const commands = new Map<string, string>();
    let build: ExecutionProgress["build"];
    let lastChangeSequence: number | undefined;
    let lastVerificationSequence: number | undefined;
    let verification: Check = "unknown";
    for (const event of events) {
        if (changed(event)) {
            lastChangeSequence = event.sequence;
            continue;
        }
        const started = bashCommand(event);
        if (started) commands.set(started.id, started.command);
        const result = finishedCheck(event, commands);
        if (result === undefined) continue;
        if (result.kind === "build") {
            build = { command: result.command, status: result.status, sequence: event.sequence };
        } else {
            lastVerificationSequence = event.sequence;
            verification = result.status;
        }
    }
    const lastChange = lastChangeSequence ?? 0;
    return {
        verification: statusAt(verification, lastVerificationSequence, lastChange),
        ...buildProgress(build, lastChange),
        ...(lastChangeSequence === undefined ? {} : { lastChangeSequence }),
        ...(lastVerificationSequence === undefined ? {} : { lastVerificationSequence }),
    };
}

function buildProgress(build: ExecutionProgress["build"], lastChange: number) {
    if (!build) return {};
    return { build: { ...build, status: statusAt(build.status, build.sequence, lastChange) } };
}

function statusAt(status: ExecutionProgress["verification"], sequence: number | undefined, lastChange: number) {
    return sequence !== undefined && sequence < lastChange ? "stale" : status;
}

function changed(event: TrajectoryEvent): boolean {
    if (event.eventType !== "tool_finished") return false;
    return event.fileChanges !== undefined
        || (recordsFileChanges(event.payload.toolId) && event.payload.observation.kind === "success");
}

/** 从当前 Run 的提交边界重建，索引的插入顺序和模型历史裁剪不影响结果。 */
export function executionProgress(index: CommittedEvidenceIndex): ExecutionProgress {
    const events = [...index.events.values()].sort((a, b) => a.sequence - b.sequence);
    const history = verificationHistory(events);
    return { ...history, consecutiveReadOnlyTurns: readOnlyTurns(events.reverse()) };
}

/**
 * 读取按序提交的最近一次可识别检查。结果仅说明工具观察，不能作为用户要求已满足的证明。
 * @example
 * ```ts
 * const status = latestCheckStatus(committed);
 * ```
 */
export function latestCheckStatus(committed: readonly TrajectoryEvent[]): ExecutionProgress["verification"] {
    return verificationHistory(committed).verification;
}

/** 决策输入与宿主验收共用已提交的测试范围和当前工作区版本。无明确验收要求时不读取旧轨迹。 */
export async function decisionProgress(
    goal: Goal,
    index: CommittedEvidenceIndex,
    trajectory: TrajectoryStore | undefined,
    root: string | undefined,
    signal: AbortSignal | undefined,
): Promise<ExecutionProgress> {
    const progress = executionProgress(index);
    if (!trajectory) return progress;
    const report = await readGoalVerification(goal, trajectory,
        async () => root === undefined ? { ok: false } : { ok: true, root },
        signal ?? new AbortController().signal, index);
    if (report.requirements.length === 0) return progress;
    return { ...progress, requestedChecks: report.requirements.map(requestedCheckProgress) };
}
