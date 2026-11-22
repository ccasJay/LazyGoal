import assert from "node:assert/strict";
import { test } from "node:test";
import {
    createBoundModelOutputContractBundle,
    modelOutputBindings,
    validateModelOutputSemantics,
} from "../src/index";

test("validateModelOutputSemantics 拦截空白文本语义且不 trim 输入", () => {
    // 空白 ask_user 字段
    const blankQuestion = {
        kind: "ask_user",
        questions: [{
            header: "   ",
            question: "   \t\n  ",
            options: [{ label: "A" }, { label: "B" }],
            multiSelect: false,
        }],
    };
    const questionIssues = validateModelOutputSemantics(blankQuestion);
    assert.equal(questionIssues.length, 2);
    assert.equal(questionIssues[0]?.code, "blank_string");
    assert.deepEqual(questionIssues[0]?.path, ["questions", 0, "header"]);
    assert.deepEqual(questionIssues[1]?.path, ["questions", 0, "question"]);
    // 输入本身保持原文未被修改或 trim
    assert.equal(blankQuestion.questions[0]!.question, "   \t\n  ");

    // 空白 Action 字段
    const blankAction = {
        kind: "tool_call",
        action: {
            actionId: "  ",
            toolId: "",
            input: {},
        },
    };
    const actionIssues = validateModelOutputSemantics(blankAction);
    assert.equal(actionIssues.length, 2);
    assert.equal(actionIssues.some((i) => i.path.join(".") === "action.actionId"), true);
    assert.equal(actionIssues.some((i) => i.path.join(".") === "action.toolId"), true);
});

test("validateModelOutputSemantics 拦截反转 sequenceRange 和无变更 update 操作", () => {
    // 反转 sequenceRange
    const invertedLookup = {
        kind: "context_lookup",
        need: "historical_execution",
        question: "查什么？",
        filters: {
            sequenceRange: { from: 10, to: 5 },
        },
    };
    const rangeIssues = validateModelOutputSemantics(invertedLookup);
    assert.equal(rangeIssues.length, 1);
    assert.equal(rangeIssues[0]?.code, "invalid_sequence_range");
    assert.deepEqual(rangeIssues[0]?.path, ["filters", "sequenceRange"]);

    // 无变更 update_hypothesis
    const emptyUpdateHypo = {
        protocolVersion: 1,
        operations: [
            {
                type: "update_hypothesis",
                hypothesis: { id: "hypo-1" },
            },
        ],
    };
    const hypoIssues = validateModelOutputSemantics(emptyUpdateHypo);
    assert.equal(hypoIssues.length, 1);
    assert.equal(hypoIssues[0]?.code, "empty_update");
    assert.deepEqual(hypoIssues[0]?.path, ["operations", 0, "hypothesis"]);

    // 无变更 update_blocker
    const emptyUpdateBlocker = {
        protocolVersion: 1,
        operations: [
            {
                type: "update_blocker",
                blocker: { id: "blocker-1" },
            },
        ],
    };
    const blockerIssues = validateModelOutputSemantics(emptyUpdateBlocker);
    assert.equal(blockerIssues.length, 1);
    assert.equal(blockerIssues[0]?.code, "empty_update");
    assert.deepEqual(blockerIssues[0]?.path, ["operations", 0, "blocker"]);

    // 提供了变更字段时无问题
    const validUpdate = {
        protocolVersion: 1,
        operations: [
            {
                type: "update_hypothesis",
                hypothesis: { id: "hypo-1", status: "resolved" },
            },
            {
                type: "update_blocker",
                blocker: { id: "blocker-1", status: "active" },
            },
        ],
    };
    assert.deepEqual(validateModelOutputSemantics(validUpdate), []);
});

test("GoalPlan 更新始终可用，且保留独立 Working Memory Patch", () => {
    const decision = {
        kind: "goal_plan_update" as const,
        baseRevision: 0,
        operations: [{ type: "add" as const, content: "检查实现" }],
        memoryPatch: null,
    };

    const bundle = createBoundModelOutputContractBundle({ kind: "executing" }, modelOutputBindings);
    assert.equal(JSON.stringify(bundle.jsonSchema).includes("goal_plan_update"), true);
    const decoded = bundle.decode({
        result: {
            ...decision,
            operations: [{ type: "add", content: "检查实现", position: null }],
        },
    });
    assert.equal(decoded.kind, "goal_plan_update");
    if (decoded.kind === "goal_plan_update") {
        assert.equal(decoded.baseRevision, 0);
        assert.deepEqual(decoded.operations, [{ type: "add", content: "检查实现" }]);
    }
});

test("GoalPlan 完成操作必须带非空证据，其他状态不得携带证据", () => {
    const missingEvidence = {
        kind: "goal_plan_update",
        baseRevision: 1,
        operations: [{ type: "update", id: "todo-1", status: "completed" }],
    };
    const missingIssues = validateModelOutputSemantics(missingEvidence);
    assert.equal(missingIssues.length, 1);
    assert.equal(missingIssues[0]?.code, "invalid_evidence_reference");
    assert.deepEqual(missingIssues[0]?.path, ["operations", 0, "evidenceSequences"]);

    const evidenceWithoutCompletion = {
        kind: "goal_plan_update",
        baseRevision: 1,
        operations: [{ type: "update", id: "todo-1", content: "重写内容", evidenceSequences: [7] }],
    };
    assert.equal(validateModelOutputSemantics(evidenceWithoutCompletion)[0]?.code, "invalid_evidence_reference");
    assert.deepEqual(validateModelOutputSemantics({
        kind: "goal_plan_update",
        baseRevision: 1,
        operations: [{ type: "update", id: "todo-1", status: "completed", evidenceSequences: [7] }],
    }), []);
});
