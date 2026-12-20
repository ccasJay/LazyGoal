import { test } from "node:test";
import assert from "node:assert/strict";
import { createGoal } from "../src/domain";
import { currentProtocols } from "./current-fixtures";
import { acceptanceCriteria, assessCriteria } from "../src/acceptance";
import { verificationKind } from "../src/verification-kind";

const stamp = "workspace-v1:" + "a".repeat(64);
function criteria(intent: string, proposed: string[] = []) {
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
