import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { createSpecDraftChecker, desktopSpecDraftChecker } from "../src/runtime/spec-writing-service";

const hasPython = spawnSync("python3", ["--version"], { encoding: "utf8" }).status === 0;

const validDraft = readFileSync(new URL("./support/spec-plan-draft.md", import.meta.url), "utf8");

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

test("desktop plan validation matches the fixed checker across structure and budget failures", async () => {
    await desktopSpecDraftChecker.assertAvailable();
    const upstream = hasPython ? createSpecDraftChecker() : undefined;
    const cases: readonly (readonly [string, readonly string[]])[] = [
        [validDraft, []],
        [validDraft.replaceAll("\n", "\r\n"), []],
        [validDraft.replace("feature: demo-valid", "feature: another"), ["SPEC-107"]],
        [validDraft.replace("created_at: 2026-11-23\n", ""), ["SPEC-102"]],
        [validDraft.replace("## 决策", "## 其他"), ["SPEC-105"]],
        [validDraft.replace("## 决策", "## 任务").replace("## 任务\n-", "## 决策\n-"), ["SPEC-106", "SPEC-204"]],
        [validDraft.replace("flowchart LR", "pie"), ["SPEC-108"]],
        [validDraft.replace("系统应", "Action").replace("完成 | 测试", "完成 | -"), ["SPEC-201", "SPEC-206"]],
        [validDraft.replace("| S1 | 事件", "| S2 | 事件"), ["SPEC-205", "SPEC-207"]],
        [validDraft.replace("//TODO 1.", "//TODO 2.").replace("→ R1.1", "→ R9"), ["SPEC-302", "SPEC-203", "SPEC-204"]],
        [validDraft.replace("本版不做其他事情。", "本版不做其他事情。\n另一个范围。"), ["SPEC-501"]],
        [validDraft.replace("    A", "\n".concat("    %% note\n".repeat(23), "    A")), ["SPEC-507"]],
    ];
    for (const [content, codes] of cases) {
        const request = { feature: "demo-valid", content };
        const native = await desktopSpecDraftChecker.validate(request);
        assert.deepEqual(native.ok ? [] : native.issues.map(issue => issue.code), codes);
        if (upstream !== undefined) {
            const reference = await upstream.validate(request);
            assert.deepEqual(reference.ok ? [] : reference.issues.map(issue => issue.code), codes);
        }
    }
});
