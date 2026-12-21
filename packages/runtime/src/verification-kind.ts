import { isRecord } from "../../contracts/src/index";
import type { Observation } from "./domain";
import { parseNodeTestInvocation, readNodeTestCounts } from "./goal-verification";

type Check = "passed" | "failed" | "unknown";

function otherTestRunner(command: string) {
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

export function checkResult(command: string, observation: Observation): Check | undefined {
    const runner = parseNodeTestInvocation(command) ? "node" : otherTestRunner(command);
    if (!runner) return undefined;
    if (observation.kind === "failure") return observation.code === "COMMAND_FAILED" ? "failed" : "unknown";
    if (observation.kind === "rejected") return "unknown";
    const output = observation.output;
    if (!isRecord(output) || output.exitCode !== 0) return "unknown";
    return hasPassingTests(runner, testReport(output)) ? "passed" : "unknown";
}

const buildCommands = new Set(["tsc --noEmit", "npx tsc --noEmit", "cargo check", "cargo build", "go build ./...", "npm run build"]);

export function buildStatus(observation: Observation): Check {
    if (observation.kind === "failure") return observation.code === "COMMAND_FAILED" ? "failed" : "unknown";
    if (observation.kind === "rejected") return "unknown";
    return isRecord(observation.output) && observation.output.exitCode === 0 ? "passed" : "unknown";
}

// 复合命令只能证明执行，不能据此认定某条断言或子命令通过。
function isScriptCheck(command: string): boolean {
    const header = command.split("\n", 1)[0] ?? "";
    return /(?:^|&&\s*|;\s*)(?:python[23]?|node|bash|sh)\s+(?:-\s*)?<</u.test(header)
        || /&&\s*(?:pytest|npm test|cargo test|go test|node |python3? |cmp |test )/u.test(header);
}

/** 分类不授予执行权限，脚本退出码仅用于明确绑定该命令的要求。 */
export function verificationKind(command: string) {
    if (parseNodeTestInvocation(command)) return "test";
    if (isScriptCheck(command)) return "script";
    if (command.length > 256 || /[\r\n]/u.test(command)) return undefined;
    if (otherTestRunner(command)) return "test";
    if (buildCommands.has(command)) return "build";
    return directCheck(command);
}

function directCheck(command: string) {
    if (!/^[\w./+-]+(?: [\w./=+-]+)*$/u.test(command)) return undefined;
    if (/^(?:g\+\+|clang\+\+|gcc|cc) .*\.(?:cpp|cc|c|cxx)(?: |$)/u.test(command)) return "build";
    if (/^test -[efs] [\w./-]+$/u.test(command)) return "artifact";
    if (/^(?:\.\/\S+|python3? \S+\.py|node \S+\.[cm]?js|npm run [\w:-]+)(?: |$)/u.test(command)) return "custom";
    return undefined;
}
