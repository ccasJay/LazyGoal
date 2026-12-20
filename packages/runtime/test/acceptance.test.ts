import { test } from "node:test";
import assert from "node:assert/strict";
import { createGoal } from "../src/domain";
import { currentProtocols, testAssistantMessage } from "./current-fixtures";
import { acceptanceCriteria, assessCriteria } from "../src/acceptance";
import { verificationKind } from "../src/verification-kind";

const stamp = "workspace-v1:" + "a".repeat(64);
function criteria(intent: string, proposed?: string[]) {
    const goal = createGoal({
        ...currentProtocols, id: "g", runId: "r", promptBundleVersion: 1, maxSteps: 4, intent,
        profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: ["bash"] },
    });
    return acceptanceCriteria(goal, proposed);
}

function result(command: string, stdout: string, sequence = 3) {
    return { command, sequence, startedAt: sequence - 2, runId: "r",
        observation: { kind: "success" as const, summary: "ok",
            output: { exitCode: 0, stdout, verificationStamp: stamp } } };
}

test("用户验收条件不受阶段声明覆盖，结果只绑定完整命令和当前版本", () => {
    const checks = criteria("Run `pytest -q`", ["check: pytest -q", "Return a summary"]);
    const attempts = [result("pytest -q", "3 passed in 0.12s")];
    const assess = (version?: string) => assessCriteria(checks, attempts, version);
    assert.equal(assess(stamp)[0]?.source, "user");
    assert.equal(assess(stamp)[0]?.status, "passed");
    assert.equal(assess(stamp)[1]?.status, "unverified");
    assert.equal(assess(undefined)[0]?.status, "unverified");
    assert.equal(assess("other")[0]?.status, "stale");
    assert.equal(assessCriteria(checks, [result("pytest -q", "")], stamp)[0]?.status, "unverified");
    assert.equal(assessCriteria(checks, [result("pytest", "3 passed in 0.12s")], stamp)[0]?.status, "unverified");
});

test("同范围同单位的性能结果比较历史最佳值和最近趋势", () => {
    const checks = criteria("check: ./bench => speedup >= 5000x");
    const attempts = [120, 1626, 1600].map((value, i) => result("./bench", "speedup: " + value + "x", 3 + 3 * i));
    const latest = () => assessCriteria(checks, attempts, stamp)[0];
    assert.equal(latest()?.status, "failed");
    assert.equal(latest()?.metric?.best, 1626);
    assert.equal(latest()?.metric?.trend, "regressed");
    attempts.push(result("./bench", "speedup: 5100x", 12));
    assert.equal(latest()?.status, "passed");
    attempts.push(result("./bench", "speedup: 5100ms", 15));
    assert.equal(latest()?.status, "unverified");
    assert.equal(latest()?.metric, undefined);
});

test("验证分类拒绝组合命令，构建与产物分开", () => {
    assert.equal(verificationKind("pytest || true"), undefined);
    assert.equal(verificationKind("g++ main.cpp -o main"), "build");
    assert.equal(verificationKind("test -s out.json"), "artifact");
    assert.equal(verificationKind("python check.py"), "custom");
    assert.equal(verificationKind("echo passed"), undefined);
});

test("取消检查保留其他条件，后续同名指标修订覆盖旧目标", () => {
    const items = criteria(["检查：pytest", "check: test -f one", "取消验收：test -f one", "跳过测试",
        "check: ./perf => latency <= 30ms", "check: ./perf => latency <= 20ms"].join("\n"));
    assert.deepEqual(items.map(item => item.label), ["./perf => latency <= 20ms"]);
    const attempt = (ms: number) => result("./perf", "latency: " + ms + "ms");
    const assess = (...values: number[]) => assessCriteria(items, values.map(attempt), stamp)[0];
    assert.equal(assess(30, 20)?.status, "passed");
    assert.equal(assess(30, 20)?.metric?.trend, "improved");
    assert.equal(assess(12, 20, 20)?.metric?.best, 12);
    assert.equal(assess(20, 20)?.metric?.trend, "plateau");
    assert.equal(assess(20, 21)?.status, "failed");
});

test("模糊、截断、无印记的指标不足以证明达标，失败收据不能被此前成功覆盖", () => {
    const items = criteria("check: ./perf => speed >= 2x");
    const good = result("./perf", "speed: 2x");
    const output = good.observation.output;
    const read = (extra: Record<string, string | boolean>) => assessCriteria(items, [good, {
        ...good, observation: { ...good.observation, output: { ...output, ...extra } },
    }], stamp)[0];
    assert.equal(read({ stdout: "speed: 4x\nspeed: 3x" })?.status, "unverified");
    assert.equal(read({ outputTruncation: true })?.status, "unverified");
    assert.equal(read({ verificationStamp: "bad" })?.status, "unverified");
    const failed = assessCriteria(items, [good, { ...good, observation: {
        kind: "failure", code: "COMMAND_FAILED", details: { verificationStamp: stamp }, retryable: true, message: "failed",
    } }], stamp);
    assert.equal(failed[0]?.status, "failed");
    assert.equal(failed[0]?.metric, undefined);
});

test("验证范围排除早于用户要求的结果和缺失历史以前的证据", () => {
    const items = criteria("check: test -s result");
    const order = new Map([["r", 1], ["next", 2]]);
    const attempt = result("test -s result", "");
    assert.equal(assessCriteria(items, [{ ...attempt, startedAt: 0 }], stamp, order)[0]?.status, "unverified");
    assert.equal(assessCriteria(items, [attempt], stamp, order, 1)[0]?.status, "unverified");
    assert.equal(assessCriteria(items, [{ ...attempt, runId: "next" }], stamp, order, 1)[0]?.status, "passed");
});

test("非检查指令、超长命令和复合阈值不能转成可通过的条件", () => {
    assert.deepEqual(criteria("Run echo passed\nRun node --test demo.test.js\ncancel check: missing"), []);
    const longest = "./" + "a".repeat(254);
    assert.equal(criteria("Run " + longest)[0]?.command, longest);
    assert.equal(criteria("check: " + longest + "b").length, 0);
    for (const text of ["./perf => bad", "./perf => score >= 8 => score >= 0", "pytest || true"]) {
        assert.equal(criteria("check: " + text)[0]?.command, undefined);
    }
});

test("阶段检查不能降低用户指标目标，阶段检测、单位和阈值边界独立", () => {
    const items = criteria("check: ./perf => score >= 2", ["check: ./perf => score >= 1", "check: test -f out"]);
    assert.equal(items.length, 2);
    const assessment = assessCriteria(items, [result("./perf", "score: 1.5"), result("./perf", "score: 2"),
        result("test -f out", "")], stamp);
    assert.equal(assessment[0]?.status, "passed");
    assert.equal(assessment[0]?.metric?.target, 2);
    assert.equal(assessment[0]?.metric?.trend, "improved");
    assert.equal(assessment[1]?.status, "passed");
    const denied = assessCriteria(items, [{ ...result("./perf", ""), observation: { kind: "rejected", reason: "denied" } }], stamp);
    assert.equal(denied[0]?.status, "unverified");
});

test("用户取消测试不影响产物、行为和其他验收条件", () => {
    const items = criteria("check: npm test\ncheck: test -s result\ncheck: identify limitations\n跳过测试");
    assert.deepEqual(items.map(item => item.label), ["test -s result", "identify limitations"]);
    assert.equal(verificationKind("npm run build"), "build");
    assert.equal(verificationKind("test -f file && true"), undefined);
});

test("取消同一指标生效，过期的取消请求不会撤销新目标", () => {
    const old = "./perf => speed >= 5x";
    const updated = "./perf => speed >= 6x";
    const intent = "check: " + old + "\ncheck: " + updated + "\ncancel check: " + old;
    assert.equal(criteria(intent)[0]?.label, updated);
    assert.deepEqual(criteria(intent + "\ncancel check: " + updated), []);
    assert.equal(criteria("Test", ["./" + "x".repeat(254)])[0]?.source, "stage");
    assert.equal(criteria("Test", ["./" + "x".repeat(254)])[0]?.command?.length, 256);
});

test("模型正文不能取消或替换用户要求", () => {
    const goal = createGoal({
        ...currentProtocols, id: "g", runId: "r", promptBundleVersion: 1, maxSteps: 4, intent: "check: pytest",
        profile: { id: "test", systemPrompt: "Test.", instructions: [], toolIds: ["bash"] },
    });
    const messages = [...goal.state.messages, testAssistantMessage("cancel check: pytest\ncheck: cargo test", { goal })];
    const items = acceptanceCriteria({ ...goal, state: { ...goal.state, messages } });
    assert.deepEqual(items.map(item => item.label), ["pytest"]);
});
