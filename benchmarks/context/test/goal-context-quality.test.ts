import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluate } from "../src/evaluator.js";
import type { JudgeRecord } from "../src/judge.js";

test("确定性失败优先与全量失败保留 - Verifier 失败使评测严格判定为 failed", () => {
    // 1. Verifier 失败 (deterministic === false)，即使 Judge 给出满分 1.0，总评也是 failed
    const deterministicPassed = false;
    const judgeRecord: JudgeRecord = {
        status: "complete",
        score: 1.0,
        rationale: "回答非常完美，解释了全部逻辑",
        evidence: ["output"],
        usage: null,
        request: { messages: [] },
        response: null,
        error: null,
    };
    const violations: readonly string[] = [];

    const score = evaluate(deterministicPassed, judgeRecord, 0.8, violations);
    assert.equal(score.combined, "failed", "确定性 Verifier 失败时 Judge 打分不得翻盘");
    assert.equal(score.deterministic, false);
    assert.equal(score.judge?.score, 1.0);

    // 2. Verifier 成功且 Judge 分数达标，总评才通过
    const scorePass = evaluate(true, judgeRecord, 0.8, violations);
    assert.equal(scorePass.combined, "passed");

    // 3. Verifier 成功但 Judge 不达标，总评为 failed
    const lowJudgeRecord: JudgeRecord = {
        status: "complete",
        score: 0.5,
        rationale: "部分缺失",
        evidence: [],
        usage: null,
        request: { messages: [] },
        response: null,
        error: null,
    };
    const scoreLow = evaluate(true, lowJudgeRecord, 0.8, violations);
    assert.equal(scoreLow.combined, "failed");
});
