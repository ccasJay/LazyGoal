import assert from "node:assert/strict";
import { link, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { createGoal, DEFAULT_GOAL_MODEL_SELECTION, type Goal } from "../../../packages/runtime/src/index";
import { listRuntimeSkills, loadRuntimeSkill } from "../src/skill-catalog";
import { createRuntimeSkillAccess } from "../src/runtime/skill-access";
import { currentProtocols } from "../../../packages/agent/test/current-fixtures";

function content(name: string, marker: string) {
    return `---\nname: ${name}\ndescription: >-\n  Local reference for\n  structured review\n---\n${marker}\n`;
}

const goal = createGoal({
    id: "skills-goal", runId: "run-a", intent: "review local guidelines", promptBundleVersion: 1,
    modelSelection: DEFAULT_GOAL_MODEL_SELECTION, ...currentProtocols,
    profile: { id: "default", systemPrompt: "Use local tools.", instructions: [], toolIds: ["load_skill"] },
});

test("同名 Skill 按来源区分；目录与加载均拒绝越界、链接、不匹配及超限文件", async t => {
    const root = await mkdtemp(join(await realpath(tmpdir()), "lazygoal-skill-directory-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const home = join(root, "home"), project = join(root, "project"), outside = join(root, "outside");
    const globalLib = join(home, "skills"), projectLib = join(project, ".agents/skills");
    const write = async (dir: string, slug: string, source: string) => {
        const file = join(dir, slug, "SKILL.md");
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, source);
        return file;
    };
    await write(globalLib, "review", content("review", "GLOBAL_PRIVATE_BODY"));
    const source = await write(projectLib, "review", content("review", "PROJECT_PRIVATE_BODY"));
    await write(projectLib, "mismatch", content("not-mismatch", "not visible"));
    await write(projectLib, "oversize", content("oversize", "x".repeat(32 * 1024)));
    const outsideFile = await write(outside, "escape", content("escape", "OUTSIDE_BODY"));
    await symlink(dirname(outsideFile), join(projectLib, "escape"));
    await mkdir(join(projectLib, "linked"));
    await symlink(outsideFile, join(projectLib, "linked/SKILL.md"));
    const hardSrc = await write(outside, "hard", content("hard", "OUTSIDE_HARDLINK"));
    await mkdir(join(projectLib, "hard")); await link(hardSrc, join(projectLib, "hard/SKILL.md"));
    const entries = await listRuntimeSkills(home, project);
    assert.deepEqual(entries.map(e => e.id), ["global:review", "project:review"]);
    assert.equal(entries[1]!.description, "Local reference for structured review");
    assert.doesNotMatch(JSON.stringify(entries), /PRIVATE_BODY|OUTSIDE/);
    assert.notEqual(entries[1]!.version, entries[0]!.version);
    assert.equal((await loadRuntimeSkill(home, project, entries[1]!))?.body, "PROJECT_PRIVATE_BODY");
    assert.equal(await loadRuntimeSkill(home, null, entries[1]!), undefined);
    assert.equal(await loadRuntimeSkill(home, project, { ...entries[1]!, id: "project:../escape" }), undefined);
    await writeFile(source, content("review", "CHANGED_BODY"));
    assert.equal(await loadRuntimeSkill(home, project, entries[1]!), undefined);
    assert.equal((await listRuntimeSkills(home, null)).length, 1);
    await symlink(home, join(root, "linked-home"));
    assert.deepEqual(await listRuntimeSkills(join(root, "linked-home"), null), []);
});

test("每次模型调用复验来源与版本，只有选中的正文进入请求；撤销授权不能靠旧 Goal 重放", async t => {
    const root = await mkdtemp(join(await realpath(tmpdir()), "lazygoal-skill-access-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const file = join(root, ".agents/skills/answer/SKILL.md");
    await mkdir(dirname(file), { recursive: true }); await writeFile(file, content("answer", "SECRET_ANSWER_BODY"));
    const globalFile = join(root, "skills/global-guide/SKILL.md");
    await mkdir(dirname(globalFile), { recursive: true }); await writeFile(globalFile, content("global-guide", "OTHER_SECRET_BODY"));
    let mounted = true;
    const access = createRuntimeSkillAccess(root, async () => mounted ? root : null);
    const directory = await access.read(goal, true);
    assert.equal(directory?.catalog.length, 2); assert.doesNotMatch(JSON.stringify(directory), /SECRET/);
    const ref = directory!.catalog.find(e => e.id === "project:answer")!;
    const pinned: Goal = { ...goal, state: { ...goal.state, activeSkill: { id: ref.id, version: ref.version, source: "user" } } };
    assert.match(JSON.stringify(await access.read(pinned, true)), /SECRET_ANSWER_BODY/);
    assert.doesNotMatch(JSON.stringify(await access.read(pinned, false)), /OTHER_SECRET_BODY|global:global-guide/);
    assert.equal(await access.available(pinned, directory!.catalog[0]!), false);
    assert.equal(await access.available(goal, ref), true);
    const restricted: Goal = { ...pinned, definition: { ...pinned.definition,
        profile: { ...pinned.definition.profile, toolIds: [] } }, state: { ...pinned.state, activeSkill: { id: ref.id, version: ref.version, source: "agent" } } };
    assert.equal(await access.available(restricted, ref), false);
    await assert.rejects(access.read(restricted, true), /SKILL_UNAVAILABLE/);
    assert.doesNotMatch(JSON.stringify(await access.read(goal, true)), /SECRET/);
    mounted = false; await assert.rejects(access.read(pinned, true), /SKILL_UNAVAILABLE/);
    mounted = true; await writeFile(file, content("answer", "NEW_BODY"));
    await assert.rejects(access.read(pinned, true), /SKILL_UNAVAILABLE/);
    assert.equal(await access.available(goal, ref), false);
});

test("真实 Runner 的首个 Decide 注入所选 Skill，模型输出校验失败后的协议纠错不重复注入", async t => {
    const { createRuntimeCompositionWithAgentFixture: createRuntimeComposition } = await import("./profile-fixture");
    const { textResponse, toolCallResponse } = await import("../../../packages/llm-core/test/response-fixtures");
    const root = await mkdtemp(join(await realpath(tmpdir()), "lazygoal-skill-first-call-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const home = join(root, "home"), workspace = join(root, "workspace");
    await mkdir(workspace);
    const file = join(home, "skills/guide/SKILL.md");
    await mkdir(dirname(file), { recursive: true }); await writeFile(file, content("guide", "FIRST_DECIDE_MARKER"));
    const [selected] = await listRuntimeSkills(home, workspace);
    assert.ok(selected);
    const observed: boolean[] = [];
    const runtime = await createRuntimeComposition({
        cwd: workspace, dataDirectory: join(root, "data"), profile: goal.definition.profile, env: { HOME: home, LAZYGOAL_HOME: home },
        adapter: { generate: async request => {
            observed.push(request.messages.some(message => JSON.stringify(message).includes("FIRST_DECIDE_MARKER")));
            return observed.length === 1
                ? toolCallResponse({ toolId: "system_find_tools", callId: "invalid-arguments", argumentsJson: "{}" })
                : textResponse("Reviewed.");
        } },
    });
    try {
        const seeded = createGoal({ ...currentProtocols, promptBundleVersion: 1, modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
            id: "user-selected-guide", runId: "user-run", intent: "Review.", profile: runtime.agentDefinition });
        await runtime.checkpointStore.save({ ...seeded, state: { ...seeded.state,
            activeSkill: { id: selected.id, version: selected.version, source: "user" } } });
        const result = await runtime.commands.advance({ goalId: seeded.id, runId: seeded.state.run.id });
        assert.equal(result.ok && result.goal.state.run.status, "completed", JSON.stringify(result));
        assert.deepEqual(observed, [true, false]);
    } finally {
        await runtime.resources.closeAll();
    }
});

test("无显式选择时，工作 Agent 可从目录发现 load_skill；只有成功执行后的下一次请求收到正文", async t => {
    const { createRuntimeCompositionWithAgentFixture: createRuntimeComposition } = await import("./profile-fixture");
    const { textResponse, toolCallResponse } = await import("../../../packages/llm-core/test/response-fixtures");
    const root = await mkdtemp(join(await realpath(tmpdir()), "lazygoal-skill-auto-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const home = join(root, "home"), workspace = join(root, "workspace");
    const file = join(workspace, ".agents/skills/review/SKILL.md");
    await mkdir(home); await mkdir(dirname(file), { recursive: true });
    const marker = "AUTO_REVIEW_ONLY_AFTER_SUCCESS";
    await writeFile(file, content("review", marker));
    const observed: boolean[] = [];
    const runtime = await createRuntimeComposition({
        cwd: workspace, dataDirectory: join(root, "data"), profile: goal.definition.profile, env: { HOME: home, LAZYGOAL_HOME: home },
        adapter: { generate: async request => {
            const message = request.messages.find(msg => msg.role === "user" && typeof msg.content === "string" && msg.content.startsWith('{"source":"lazygoal_skills",'));
            assert.ok(message?.role === "user" && typeof message.content === "string");
            const skill = JSON.parse(message.content) as { available: { id: string; version: string }[]; active?: { body: string } };
            observed.push(skill.active?.body === marker);
            if (skill.active?.body === marker) return textResponse("Review complete.");
            const entry = skill.available.find(item => item.id === "project:review");
            assert.ok(entry); assert.ok(observed.length <= 2);
            if (!request.tools?.some(tool => tool.id === "load_skill")) {
                return toolCallResponse({ toolId: "system_find_tools", callId: "discover", argumentsJson: '{"query":"load_skill"}' });
            }
            return toolCallResponse({ toolId: "load_skill", callId: "load", argumentsJson: JSON.stringify({ id: entry.id, version: entry.version }) });
        } },
    });
    try {
        const seeded = createGoal({ ...currentProtocols, promptBundleVersion: 1, modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
            id: "auto-guide-goal", runId: "auto-guide-run", intent: "Review local work.", profile: runtime.agentDefinition });
        await runtime.checkpointStore.save(seeded);
        const result = await runtime.commands.advance({ goalId: seeded.id, runId: seeded.state.run.id });
        assert.ok(result.ok, JSON.stringify(result));
        assert.equal(result.goal.state.run.status, "completed", JSON.stringify(result.goal.state.run.stopReason));
        assert.equal(result.goal.state.activeSkill?.id, "project:review");
        assert.equal(result.goal.state.activeSkill?.source, "agent");
        assert.deepEqual(observed, [false, false, true]);
        const events = await runtime.readWorkspaceTrajectory({ goalId: seeded.id, runId: seeded.state.run.id });
        assert.ok(events.committed.some(event => event.eventType === "action_staged" && event.payload.action.toolId === "load_skill"));
        assert.doesNotMatch(JSON.stringify([events, result.goal]), new RegExp(marker));
    } finally {
        await runtime.resources.closeAll();
    }
});

test("冻结授权没有 load_skill 时即使主动查询工具名，也不展示它的声明或技能目录", async t => {
    const { createRuntimeCompositionWithAgentFixture: createRuntimeComposition } = await import("./profile-fixture");
    const { textResponse, toolCallResponse } = await import("../../../packages/llm-core/test/response-fixtures");
    const root = await mkdtemp(join(await realpath(tmpdir()), "lazygoal-skill-frozen-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const home = join(root, "home"), workspace = join(root, "workspace");
    const file = join(home, "skills/private/SKILL.md");
    await mkdir(workspace); await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content("private", "HIDDEN_SKILL"));
    let calls = 0;
    const runtime = await createRuntimeComposition({ cwd: workspace, dataDirectory: join(root, "data"),
        profile: goal.definition.profile, env: { HOME: home, LAZYGOAL_HOME: home },
        adapter: { generate: async request => {
            assert.equal(request.tools?.some(tool => tool.id === "load_skill"), false);
            assert.doesNotMatch(JSON.stringify(request.messages), /global:private|HIDDEN_SKILL/);
            return ++calls === 1 ? toolCallResponse({ toolId: "system_find_tools", callId: "lookup", argumentsJson: '{"query":"load_skill"}' })
                : textResponse("No matching tools.");
        } } });
    try {
        const seeded = createGoal({ ...currentProtocols, promptBundleVersion: 1, modelSelection: DEFAULT_GOAL_MODEL_SELECTION,
            id: "restricted-guide", runId: "restricted-run", intent: "Describe allowed tools.", profile: runtime.agentDefinition });
        await runtime.checkpointStore.save({ ...seeded, definition: { ...seeded.definition, triggerContext: {
            triggerId: "work-restricted", authorization: { toolIds: [], workspace: { mode: "shared", projectRoot: workspace, executionRoot: workspace } },
        } } });
        const result = await runtime.commands.advance({ goalId: seeded.id, runId: seeded.state.run.id });
        assert.ok(result.ok); assert.equal(result.goal.state.run.status, "completed", JSON.stringify(result.goal.state.run.stopReason));
        assert.equal(calls, 2); assert.equal(result.goal.state.activeSkill, undefined);
    } finally { await runtime.resources.closeAll(); }
});
