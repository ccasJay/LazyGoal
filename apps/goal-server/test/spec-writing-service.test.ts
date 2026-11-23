import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

import { createSpecDraftChecker } from "../src/runtime/spec-writing-service";

const hasPython = spawnSync("python3", ["--version"], { encoding: "utf8" }).status === 0;

const validDraft = [
    "---",
    "feature: demo-valid",
    "status: proposed",
    "risk: medium",
    "created_at: 2026-11-23",
    "delivered_at: null",
    "supersedes: []",
    "superseded_by: null",
    "---",
    "",
    "# Demo",
    "",
    "## 目标与范围",
    "一句话说明可观察结果。",
    "本版不做其他事情。",
    "",
    "## 结构图",
    "```mermaid",
    "flowchart LR",
    '    A["输入"] --> B["输出"]',
    "```",
    "",
    "## 用户故事",
    "- **S1** 作为用户，我希望完成目标，以便使用结果。",
    "",
    "## 验收标准",
    "| ID | 故事 | 类型 | 当 | 系统应 | 验证 |",
    "|---|---|---|---|---|---|",
    "| R1.1 | S1 | 事件 | 触发 | 完成 | 测试 |",
    "",
    "## 决策",
    "| 决策 | 理由 | 放弃 |",
    "|---|---|---|",
    "| 使用现有入口 | 简化 | 无 |",
    "",
    "## 风险与否定性保证",
    "| 等级 | 理由 | 关键操作 |",
    "|---|---|---|",
    "| medium | 局部 | 无 |",
    "",
    "## 任务",
    "- [ ] //TODO 1. 实现入口 → R1.1；检查：单测",
    "",
    "## 执行记录",
    "- 状态：未执行",
    "- 验证：-",
    "- 结果：-",
    "- 未决：无",
].join("\n");

test("the fixed upstream checker accepts a complete proposed draft", { skip: !hasPython }, async () => {
    const checker = createSpecDraftChecker();
    await checker.assertAvailable();
    const result = await checker.validate({ feature: "demo-valid", content: validDraft });
    assert.equal(result.ok, true);
});

test("native draft checks reject invalid status and risk before the upstream checker", { skip: !hasPython }, async () => {
    const checker = createSpecDraftChecker();
    const delivered = await checker.validate({
        feature: "demo-valid",
        content: validDraft.replace("status: proposed", "status: delivered"),
    });
    assert.equal(delivered.ok, false);
    if (!delivered.ok) assert.equal(delivered.issues.some((issue) => issue.code === "SPEC_STATUS_INVALID"), true);

    const emptyRisk = await checker.validate({
        feature: "demo-valid",
        content: validDraft.replace("risk: medium", "risk:"),
    });
    assert.equal(emptyRisk.ok, false);
    if (!emptyRisk.ok) assert.equal(emptyRisk.issues.some((issue) => issue.code === "SPEC_RISK_INVALID"), true);

    const noFrontmatter = await checker.validate({
        feature: "demo-valid",
        content: validDraft.replace(/^---[\s\S]*?---\n/, ""),
    });
    assert.equal(noFrontmatter.ok, false);
    if (!noFrontmatter.ok) assert.equal(noFrontmatter.issues.some((issue) => issue.code === "SPEC_FRONTMATTER_INVALID"), true);
});

test("the upstream checker reports structural violations as bounded issues", { skip: !hasPython }, async () => {
    const checker = createSpecDraftChecker();
    const result = await checker.validate({
        feature: "demo-valid",
        content: validDraft.replace("## 决策", "## 其他"),
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
        assert.equal(result.issues.length > 0, true);
        assert.equal(result.issues.some((issue) => issue.code.startsWith("SPEC-")), true);
        assert.equal(result.issues.every((issue) => issue.message.length <= 301), true);
    }
});

test("illegal feature names are rejected without invoking the checker", { skip: !hasPython }, async () => {
    const checker = createSpecDraftChecker();
    const result = await checker.validate({ feature: "../etc", content: validDraft });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.issues[0]?.code, "SPEC_FEATURE_INVALID");
});
