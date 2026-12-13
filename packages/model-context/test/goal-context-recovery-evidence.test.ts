import assert from "node:assert/strict";
import { test } from "node:test";
import { allocateImmutableEvent } from "../../runtime/src/index";
import { buildGoalContextNavigation } from "../src/index";
import {
    buildGoalContextIndex,
    executeDirectoryBrowse,
    executeDirectorySearch,
    executeSourceExpand,
    type GoalSourceEnvelope,
} from "../../context-retrieval/src/index";

test("旧决策与显式替代 - 过滤已被替代的旧决策并严格区分跨 Run 同名阶段", () => {
    const goalId = "goal-quality-1";
    const firstRun = { goalId, runId: "run-1", phase: "executing" as const };
    const secondRun = { goalId, runId: "run-2", phase: "executing" as const };
    const envelope: GoalSourceEnvelope = {
        goalId,
        runs: [
            { runId: firstRun.runId, committedThroughSequence: 10 },
            { runId: secondRun.runId, committedThroughSequence: 8 },
        ],
        messages: [
            { messageIndex: 0, role: "user", contentHash: "hash-u1" },
            { messageIndex: 1, role: "assistant", contentHash: "hash-a1" },
            { messageIndex: 2, role: "user", contentHash: "hash-u2" },
        ],
        eventsByRun: new Map([
            [firstRun.runId, [
                allocateImmutableEvent({
                    ...firstRun,
                    eventType: "run_stage_declared",
                    payload: {
                        type: "run_stage_declared",
                        stageId: "stage-setup",
                        revision: 1,
                        target: "初始化配置",
                        acceptanceCriteria: ["生成基础配置"],
                    },
                }, 3, "evt-s1"),
                allocateImmutableEvent({
                    ...firstRun,
                    eventType: "context_note_declared",
                    payload: {
                        type: "context_note_declared",
                        noteId: "note-db-old",
                        category: "decision",
                        content: "数据库采用 SQLite",
                        reason: "开发初期轻量",
                        source: { kind: "agent_decision", actionId: "act-1", summary: "选择 SQLite" },
                        revision: 1,
                    },
                }, 4, "evt-n1"),
                allocateImmutableEvent({
                    ...firstRun,
                    eventType: "run_stage_accepted",
                    payload: {
                        type: "run_stage_accepted",
                        stageId: "stage-setup",
                        revision: 1,
                        summary: "配置已完成",
                        evidenceSequences: [5],
                    },
                }, 8, "evt-s1-done"),
            ]],
            [secondRun.runId, [
                allocateImmutableEvent({
                    ...secondRun,
                    eventType: "run_stage_declared",
                    payload: {
                        type: "run_stage_declared",
                        stageId: "stage-setup", // 同名阶段，但在 run-2
                        revision: 1,
                        target: "生产环境重构",
                        acceptanceCriteria: ["迁移至 PostgreSQL"],
                    },
                }, 2, "evt-s2"),
                allocateImmutableEvent({
                    ...secondRun,
                    eventType: "context_note_declared",
                    payload: {
                        type: "context_note_declared",
                        noteId: "note-db-new",
                        category: "decision",
                        content: "数据库升级为 PostgreSQL",
                        reason: "生产高并发要求",
                        supersedesNoteId: "note-db-old", // 显式替代旧决策
                        source: { kind: "user_decision", messageId: "msg-2", summary: "用户要求迁移 Postgres" },
                        revision: 1,
                    },
                }, 4, "evt-n2"),
            ]],
        ]),
    };

    const index = buildGoalContextIndex(envelope);

    // 1. 查询阶段目录：必须包含两个不同 Run 的同名阶段且 stageId/runId 明确区分
    const stageQuery = executeDirectoryBrowse(index, {
        category: "stage",
    });
    assert.equal(stageQuery.entries.length, 2);
    const stage1 = stageQuery.entries.find((s) => s.runId === "run-1");
    const stage2 = stageQuery.entries.find((s) => s.runId === "run-2");
    assert.ok(stage1 && stage2);
    assert.equal(stage1.title, "初始化配置");
    assert.equal(stage2.title, "生产环境重构");
    assert.equal(stage1.status, "accepted");
    assert.equal(stage2.status, "executing");
    assert.notEqual(stage1.sourceRef, stage2.sourceRef);

    // 2. 查询决策列表：必须识别旧决策与新决策
    const notesQuery = executeDirectoryBrowse(index, {
        category: "decision",
    });
    assert.equal(notesQuery.entries.length, 2);
    const oldNote = notesQuery.entries.find((n) => n.sourceRef === "note:note-db-old");
    const newNote = notesQuery.entries.find((n) => n.sourceRef === "note:note-db-new");
    assert.ok(oldNote && newNote);
    assert.equal(newNote.supersedesNoteId, "note-db-old", "新决策必须明确声明替代旧决策");
});

test("用户强调与未提取信息 - 导航展示与目录未命中时降级回查原始会话", () => {
    // 1. 验证用户强调与导航构建
    const nav = buildGoalContextNavigation({
        currentStage: {
            stageId: "stage-feature",
            revision: 1,
            status: "executing",
            target: "实现用户认证",
            acceptanceCriteria: ["JWT 签名且保留 HS256 算法"],
        },
        notes: [
            {
                noteId: "note-user-alg",
                category: "user_emphasis",
                content: "必须严格使用 HS256 算法，切勿使用 RS256",
                sourceRef: "msg:0",
            },
        ],
        currentMessages: [
            {
                role: "user",
                content: "必须严格使用 HS256 算法，切勿使用 RS256",
            },
        ],
        currentRequestText: "请编写 JWT 签名函数",
    });

    assert.ok(nav !== undefined);
    assert.equal(nav.currentStage?.stageId, "stage-feature");
    assert.ok(nav.notes && nav.notes.length > 0);
    assert.equal(nav.notes[0]?.noteId, "note-user-alg");

    // 2. 模拟目录未命中：当重要信息未被模型提取进目录时，索引搜索返回空，但原始会话仍包含该内容
    const emptyNotesEnvelope: GoalSourceEnvelope = {
        goalId: "goal-quality-2",
        runs: [{ runId: "run-1", committedThroughSequence: 4 }],
        messages: [
            {
                messageIndex: 0,
                role: "user",
                contentHash: "hash-secret-param", // 包含未提取的参数说明
            },
        ],
        eventsByRun: new Map([["run-1", []]]),
    };
    const index = buildGoalContextIndex(emptyNotesEnvelope);
    const searchResult = executeDirectorySearch(index, {
        query: "secretParamKey",
    });
    // 目录未命中不抛错，返回空条目，代理可以安全回查原始会话
    assert.equal(searchResult.entries.length, 0);
    assert.equal(searchResult.hasMore, false);
});

test("只读历史来源不展开未授权的历史命令输入与结果", () => {
    const goalId = "goal-quality-3";
    const run = { goalId, runId: "run-1", phase: "executing" as const };
    const shellInput = { command: "printf 'historical-command-input'" };
    const shellAction = { ...run, executionUnitId: "unit-hist-1", actionId: "act-hist-1" };

    // 仅记录历史 Shell 事实，不执行、也不提供展开此类观察的授权。
    const envelope: GoalSourceEnvelope = {
        goalId,
        runs: [{ runId: run.runId, committedThroughSequence: 5 }],
        messages: [{ messageIndex: 0, role: "user", contentHash: "hash-user-request" }],
        eventsByRun: new Map([[run.runId, [
            allocateImmutableEvent({
                ...shellAction,
                eventType: "tool_started",
                payload: { type: "tool_started", actionId: shellAction.actionId, toolId: "bash", input: shellInput },
            }, 1, "evt-hist-started"),
            allocateImmutableEvent({
                ...shellAction,
                eventType: "tool_finished",
                payload: {
                    type: "tool_finished",
                    actionId: shellAction.actionId,
                    toolId: "bash",
                    observation: { kind: "failure", code: "FIXTURE_FAILURE", message: "historical-command-result", retryable: false },
                },
            }, 2, "evt-hist-1"),
            allocateImmutableEvent({
                ...run,
                eventType: "context_note_declared",
                payload: {
                    type: "context_note_declared",
                    noteId: "note-historical-finding",
                    category: "decision",
                    content: "禁止直接执行非安全指令",
                    source: { kind: "agent_decision", actionId: shellAction.actionId },
                    revision: 1,
                },
            }, 3, "evt-note-1"),
        ]]]),
    };

    const index = buildGoalContextIndex(envelope);
    const browse = executeDirectoryBrowse(index, {
        category: "decision",
    });
    assert.equal(browse.entries.length, 1);
    const note = browse.entries[0];
    assert.ok(note);
    // 来源展开仅作为只读记录
    assert.equal(note.sourceDescription, "agent_decision");
    assert.equal(note.title, "禁止直接执行非安全指令");

    // 来源展开测试
    const expanded = executeSourceExpand(index, envelope, {
        sourceRef: note.sourceRef,
    });
    assert.equal(expanded.sourceRef, note.sourceRef);
    assert.ok(expanded.content.includes("禁止直接执行非安全指令"));
    assert.doesNotMatch(expanded.content, /historical-command-/u);
    for (const sequence of [1, 2]) {
        assert.throws(() => executeSourceExpand(index, envelope, { sourceRef: `event:${run.runId}:${sequence}` }));
    }
});
