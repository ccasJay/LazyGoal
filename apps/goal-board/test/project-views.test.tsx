import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import type { DesktopRegisteredProject } from "../src/desktop-projects";
import { renderToStaticMarkup } from "react-dom/server";

(globalThis as any).React = React;

if (typeof globalThis.window === "undefined") {
  (globalThis as any).window = {
    location: { hash: "", host: "localhost", protocol: "http:" },
    setTimeout,
    clearTimeout,
  };
}

const { ProjectOverview } = await import("../src/components/ProjectOverview");
const { ProjectList } = await import("../src/components/ProjectList");
const { default: ReactDOMServer } = await import("react-dom/server");

function goal(goalId: string, title: string, projectRoot: string) {
  return {
    goalId,
    runId: `run-${goalId}`,
    title,
    intent: title,
    workflowPhase: "executing",
    runStatus: "running" as const,
    execution: { state: "active" as const, committedThroughSequence: 1, workspace: { mode: "shared" as const, root: projectRoot, projectRoot } },
    updatedAt: "2026-12-03T10:00:00.000Z",
    archived: false,
  };
}

const project = {
  projectId: "project-1",
  name: "Desktop Suite",
  mainFolderId: "folder-1",
  folders: [
    { folderId: "folder-1", path: "/workspace/alpha", branch: "feat/desktop", missing: false },
    { folderId: "folder-2", path: "/workspace/beta", branch: null, missing: false },
  ],
  state: "opened" as const,
};

test("项目概览保留添加入口和主目录标签，已配置目录的次要操作收进菜单", () => {
  const html = renderToStaticMarkup(React.createElement(ProjectOverview, {
    project,
    goals: [goal("goal-1", "Improve recovery", "/workspace/alpha"), goal("goal-2", "Retired folder work", "/workspace/gamma")],
    goalsError: null,
    onSelectGoal: () => {},
    onNewGoal: () => {}, onUnarchiveGoal: async () => {},
  }));

  assert.match(html, /Desktop Suite/);
  assert.match(html, /\/workspace\/alpha/);
  assert.match(html, /feat\/desktop/);
  assert.equal(html.match(/<span[^>]*>Main<\/span>/g)?.length, 1);
  assert.match(html, />Add folder…</);
  assert.match(html, /aria-label="Folder actions for beta"/);
  assert.doesNotMatch(html, />Set as main<|>Remove</);
  assert.match(html, /Improve recovery/);
  assert.match(html, /Folder removed from this project/);
});

test("没有目录的项目概览给出添加目录的空态", () => {
  const html = renderToStaticMarkup(React.createElement(ProjectOverview, {
    project: { ...project, state: "closed", error: "project_main_folder_required", mainFolderId: null, folders: [] },
    goals: [],
    goalsError: null,
    onSelectGoal: () => {},
    onNewGoal: () => {}, onUnarchiveGoal: async () => {},
  }));

  assert.doesNotMatch(html, />New goal<|project is (not open|closed)/i);
  assert.match(html, />Add folder…</);
  assert.equal((html.match(/class="project-section-hint"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /No Goals yet|project-overview-notice/);
  assert.equal(html.match(/Set as main/g)?.length ?? 0, 0);
});

test("有目录但没有主目录时提示设置主目录", () => {
  const html = renderToStaticMarkup(React.createElement(ProjectOverview, {
    project: { ...project, mainFolderId: null },
    goals: [],
    goalsError: null,
    onSelectGoal: () => {},
    onNewGoal: () => {}, onUnarchiveGoal: async () => {},
  }));

  assert.doesNotMatch(html, />New goal<|project is (not open|closed)/i);
  assert.match(html, /data-set-main=""[^>]*>Set as main</);
  assert.doesNotMatch(html, /No Goals yet/);
});

test("侧栏项目行分别渲染展开与新建入口，并保留全部 Goal", () => {
  const goals = Array.from({ length: 8 }, (_, index) => goal(`goal-${index}`, `Goal ${index}`, "/workspace/alpha"));
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(ProjectList, {
    selectedProjectId: "project-1",
    projects: [project, { ...project, projectId: "project-2", name: "Release Tools", state: "closed" }],
    registryError: null,
    onRefreshRegistry: () => {},
    currentView: "conversation",
    selectedGoals: [...goals, { ...goal("archived", "Archived sidebar item", "/workspace/alpha"), archived: true }],
    selectedGoalId: "goal-3",
    onArchiveGoal: async () => {},
  }));

  assert.match(html, /data-nav-key="project-1\/project"/);
  assert.match(html, /data-nav-key="project-1\/new"/);
  assert.match(html, /aria-label="New goal in Release Tools"/);
  assert.match(html, /Goal 0/);
  assert.match(html, /Goal 7/);
  assert.match(html, /aria-label="Goal actions for Goal 7"/);
  assert.doesNotMatch(html, /Archived sidebar item|Delete goal/);
  assert.match(html, /data-nav-key="project-1\/goal-3" aria-current="true"/);
  assert.doesNotMatch(html, /Recents/);
  assert.doesNotMatch(html, /status-dot/);
});

test("项目概览、折叠与新建是三个独立的键盘入口", () => {
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(ProjectList, {
    selectedProjectId: "project-1",
    projects: [project],
    registryError: null,
    onRefreshRegistry: () => {},
    currentView: "project",
    selectedGoals: [],
    selectedGoalId: null,
  }));

  const body = html.match(/<button[^>]*class="[^"]*project-list-name[^"]*"[^>]*>/);
  assert.ok(body, "project row body button required");
  assert.match(body![0], /aria-current="page"/);
  assert.doesNotMatch(body![0], /aria-expanded|aria-controls/);
  assert.match(html, /aria-label="Collapse goals in Desktop Suite" aria-expanded="true" aria-controls="project-goals-project-1"/);
  assert.doesNotMatch(body![0], /tabindex=|role="/, "行主体必须保持原生按钮，Enter 与 Space 由浏览器激活");
  assert.match(html, /<\/button><div class="project-list-row-tail">/,
    "行尾动作必须是行主体的兄弟节点，点击留白与点击新建因此互不嵌套");
});

test("缺失的主目录不可开始草稿，已关闭且目录可用的项目可以重新打开", () => {
  const render = (entry: DesktopRegisteredProject) =>
    renderToStaticMarkup(React.createElement(ProjectOverview, {
      project: entry, goals: [], goalsError: null, onSelectGoal: () => {}, onNewGoal: () => {}, onUnarchiveGoal: async () => {},
    }));
  const closed = { ...project, state: "closed" as const };
  assert.match(render(closed), /aria-label="New goal for Desktop Suite"/);
  assert.match(render(closed), />New goal</);
  const missing = { ...closed, folders: closed.folders.map(folder => ({ ...folder, missing: true })) };
  assert.doesNotMatch(render(missing), />New goal<|>Set as main<|This project is not open/);

  const sidebar = renderToStaticMarkup(React.createElement(ProjectList, {
    selectedProjectId: null, projects: [missing, { ...project, projectId: "other", mainFolderId: null }],
    registryError: null, onRefreshRegistry: () => {}, currentView: "project",
  }));
  assert.match(sidebar, /aria-label="Add folder… in Desktop Suite"/);
  assert.match(sidebar, /aria-label="Choose main folder in Desktop Suite"/);
  assert.doesNotMatch(sidebar, /aria-label="New goal in/);
});

test("只有归档 Goal 时说明归档状态，而不是提示从未创建 Goal", () => {
  const html = renderToStaticMarkup(React.createElement(ProjectOverview, {
    project, goals: [{ ...goal("archived-1", "Archived item", "/workspace/alpha"), archived: true }],
    goalsError: null, onSelectGoal: () => {}, onNewGoal: () => {}, onUnarchiveGoal: async () => {},
  }));
  assert.match(html, /No active goals/);
  assert.match(html, />View 1 archived goal</);
  assert.match(html, /aria-controls="project-archived-goals" aria-expanded="false"/);
  assert.doesNotMatch(html, /No Goals yet|Archived item/);
});

test("项目首次读取不把在途当成空结果；503 留下可操作的重试，成功后才显示空态", () => {
  const props = { project, goals: [], onSelectGoal() {}, onNewGoal() {}, async onUnarchiveGoal() {}, onRetryGoals() {} };
  const overview = (loading: boolean, error: string | null) => renderToStaticMarkup(
    React.createElement(ProjectOverview, { ...props, goalsLoading: loading, goalsError: error }));
  assert.match(overview(true, null), /Loading goals…/);
  assert.doesNotMatch(overview(true, null), /No Goals yet/);
  assert.match(overview(true, "fixture unavailable"), /fixture unavailable.*Reload goals/s);
  assert.doesNotMatch(overview(true, "fixture unavailable"), /Loading goals|No Goals yet/);
  assert.match(overview(false, null), /No Goals yet/);
});

test("当前项目侧栏在第一份摘要到达前没有空态；经过确认的零条列表才显示 No goals yet", () => {
  const props = { selectedProjectId: project.projectId, projects: [project], registryError: null,
    onRefreshRegistry() {}, currentView: "conversation" as const };
  const sidebar = (selectedGoals?: ReturnType<typeof goal>[]) =>
    renderToStaticMarkup(React.createElement(ProjectList, { ...props, selectedGoals }));
  assert.match(sidebar(), /Loading goals…/);
  assert.doesNotMatch(sidebar(), /No goals yet/);
  assert.match(sidebar([]), /No goals yet/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(ProjectList, { ...props, selectedGoals: [], currentView: "project" })),
    /No goals yet/);
  assert.match(sidebar([goal("clicked", "Clicked Goal", "/workspace/alpha")]), /Clicked Goal/);
});

test("overview and sidebar distinguish input, approval and failure automatically", () => {
  const goals = [
    { ...goal("needs-input", "Waiting for a response to a long question", "/workspace/alpha"),
      runStatus: "waiting" as const, waitingFor: "ask_user" as const },
    { ...goal("needs-approval", "Long goal waiting for a tool approval", "/workspace/alpha"),
      runStatus: "waiting" as const, waitingFor: "action_approval" as const },
    { ...goal("failed", "Failed work", "/workspace/alpha"), runStatus: "failed" as const },
    { ...goal("finished", "Finished report", "/workspace/beta"),
      runStatus: "completed" as const, recentArtifactPaths: ["reports/question-report.md"] },
  ];
  const overview = renderToStaticMarkup(React.createElement(ProjectOverview, {
    project, goals, goalsError: null, onSelectGoal: () => {}, onNewGoal: () => {}, onUnarchiveGoal: async () => {},
  }));
  const sidebar = renderToStaticMarkup(React.createElement(ProjectList, {
    selectedProjectId: project.projectId, projects: [project], registryError: null, onRefreshRegistry: () => {},
    currentView: "project", selectedGoals: goals,
  }));
  for (const html of [overview, sidebar]) {
    assert.match(html, />Needs input</);
    assert.match(html, />Awaiting approval</);
    assert.match(html, />Failed</);
  }
  assert.match(overview, />Finished</);
  assert.match(overview, />question-report\.md</);
  assert.match(overview, /datetime="2026-12-03T10:00:00.000Z"/i);
  assert.match(overview, />beta</);
});
