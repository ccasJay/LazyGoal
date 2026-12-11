import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

async function readStyle(): Promise<string> {
  return readFile(join(import.meta.dirname, "..", "src", "workspace.css"), "utf8");
}

async function readProjectList(): Promise<string> {
  return readFile(join(import.meta.dirname, "..", "src", "components", "ProjectList.tsx"), "utf8");
}

test("sidebar Goal rows keep a 24px indent under their project", async () => {
  const style = await readStyle();
  const row = style.match(/\.project-list-goal\s*\{([^}]*)\}/);
  assert.ok(row, ".project-list-goal rule required");
  assert.match(row![1]!, /margin-left:\s*24px/);
  assert.match(row![1]!, /width:\s*calc\(100%\s*-\s*24px\)/);
});

test("sidebar Goal rows carry no leading status icon", async () => {
  const style = await readStyle();
  assert.doesNotMatch(style, /\.project-list-goals\s+\.status-dot/);
  const list = await readProjectList();
  const goalRow = list.match(/className="project-list-goal"[\s\S]*?<\/Button>/);
  assert.ok(goalRow, "Goal row markup required");
  assert.doesNotMatch(goalRow![0], /status-dot/);
  assert.match(goalRow![0], /recent-title/);
});

test("project name opens the overview; its dedicated chevron and new Goal button are independent", async () => {
  const list = await readProjectList();
  const rowBody = list.match(/className="project-list-name"[\s\S]*?<\/Button>/);
  assert.ok(rowBody, "project row body required");
  assert.match(rowBody![0], /showOverview\(project\)/);
  assert.doesNotMatch(rowBody![0], /aria-expanded=|toggle\(project\)/);
  const chevron = list.match(/className="project-list-chevron"[\s\S]*?<\/Button>/);
  assert.ok(chevron);
  assert.match(chevron[0], /aria-expanded=\{isExpanded\}/);
  assert.match(chevron[0], /toggle\(project\)/);
  assert.doesNotMatch(rowBody![0], /project-list-create/);
  const create = list.match(/className="icon project-list-action project-list-create"[\s\S]*?<\/Button>/);
  assert.ok(create, "row tail create button required");
  assert.match(create![0], /data-nav-key=\{`\$\{project\.projectId\}\/new`\}/);
});

test("the row tail create action stays visible without hover", async () => {
  const style = await readStyle();
  const create = style.match(/\.project-list-create\s*\{([^}]*)\}/);
  assert.ok(create, ".project-list-create rule required");
  assert.match(create![1]!, /opacity:\s*1/);
});

test("the project name fills the middle column between disclosure and actions", async () => {
  const style = await readStyle();
  const main = style.match(/\.project-list-row-main\s*\{([^}]*)\}/);
  assert.ok(main, ".project-list-row-main rule required");
  assert.match(main![1]!, /grid-template-columns:\s*24px\s+minmax\(0,\s*1fr\)\s+auto/);
  const body = style.match(/\.project-list-name\s*\{([^}]*)\}/);
  assert.ok(body, ".project-list-name rule required");
  assert.match(body![1]!, /flex:\s*1 1 auto/);
  assert.match(body![1]!, /min-height:\s*32px/);
});

test("overview navigation focuses its destination; Goal actions retain their keyboard anchor", async () => {
  const list = await readProjectList();
  assert.match(list, /requestProjectIntent\(project\.projectId, \{ kind: "overview", target: "heading" \}\)/);
  assert.match(list, /requestSidebarFocus\(`\$\{project\.projectId\}\/new`\)/);
  assert.match(list, /requestSidebarFocus\(`\$\{project\.projectId\}\/\$\{goalId\}`\)/);
  assert.match(list, /takeSidebarFocus\(\)/);
});
