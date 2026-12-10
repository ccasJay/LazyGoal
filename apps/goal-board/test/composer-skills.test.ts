import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectTypedSkill, matchingSkills, skillIdentity, skillPrefix, type SkillListState } from "../src/composer-skills";
import { createFollowUpDrafts } from "../src/follow-up-drafts";

const globalLint = { id: "global:lint", name: "lint", scope: "global", version: "a".repeat(64), description: "Global lint checks" } as const;
const projectLint = { ...globalLint, id: "project:lint", scope: "project", version: "b".repeat(64) } as const;
function catalog(skills: readonly (typeof globalLint | typeof projectLint)[]): SkillListState {
  return { status: "ready", catalog: { skills, active: null } };
}

test("a complete unique leading skill resolves to its version and the original task text", () => {
  assert.deepEqual(inspectTypedSkill("$lint Check syntax\nKeep this line", catalog([globalLint])), {
    kind: "matched", selection: { id: "global:lint", version: globalLint.version }, content: "Check syntax\nKeep this line", prefixEnd: 5,
  });
  assert.deepEqual(skillPrefix("$li More work", 3), { query: "li", end: 3 });
  assert.equal(skillPrefix("$li More work", 7), null);
  assert.equal(inspectTypedSkill("$lin Check syntax", catalog([globalLint])).kind, "plain");
  assert.equal(inspectTypedSkill("$lint Check syntax", { status: "unavailable" }).kind, "choose");
});

test("same-name skill references require explicit source selection and preserve both options", () => {
  assert.equal(inspectTypedSkill("$lint Check syntax", catalog([globalLint, projectLint])).kind, "choose");
  assert.deepEqual(matchingSkills([globalLint, projectLint], "li").map(skill => skill.id), ["global:lint", "project:lint"]);
  assert.deepEqual(skillIdentity(projectLint.id), { name: "lint", location: "Project" });
  assert.equal(skillIdentity("project:lint followed by shell text"), undefined);
});

test("code, Markdown quotations, escaping and normal shell forms do not select a skill", () => {
  for (const text of [
    'echo "$lint" && echo ${lint}', '$ echo "$lint"', '\\$lint is literal', '"$lint do this"', '\`$lint\` do this',
    '\`\`\`sh\n$lint version\n\`\`\`', '> $lint do this', '    $lint is indented code', '\t$lint is indented code',
    'Check $lint variable', '$lint=plain-variable', '${lint} check version', '$HOME echo test',
  ]) {
    assert.equal(inspectTypedSkill(text, catalog([globalLint])).kind, "plain", text);
  }
});

test("draft skill state is scope-isolated and survives a text-only receive or a late receipt", () => {
  const drafts = createFollowUpDrafts();
  drafts.update("A", "one", "$lint Check syntax");
  drafts.selectSkill("A", "one", { id: projectLint.id, version: projectLint.version }, 5);
  const submitted = drafts.read("A", "one");
  assert.deepEqual(submitted, { text: "Check syntax", skill: { id: projectLint.id, version: projectLint.version } });
  assert.equal(drafts.read("B", "one"), undefined);
  drafts.clearSubmitted("A", "one", submitted, false);
  assert.equal(drafts.read("A", "one")?.text, "");
  assert.equal(drafts.read("A", "one")?.skill?.id, "project:lint");
  drafts.selectSkill("A", "one", null);
  drafts.clearSubmitted("A", "one", submitted, true);
  assert.deepEqual(drafts.read("A", "one"), { text: "", skill: null });
});
