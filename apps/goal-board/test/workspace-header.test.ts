import assert from "node:assert/strict";
import { test } from "node:test";
import { selectWorkspaceHeader } from "../src/workspace-header";
import type { DesktopRegisteredProject } from "../src/desktop-projects";

const folderA = { folderId: "a", path: "/work/a", branch: "old-branch", missing: false };
const folderB = { folderId: "b", path: "/work/b", branch: "branch-b", missing: false };
const project: DesktopRegisteredProject = { projectId: "project", name: "Research", mainFolderId: "b",
    folders: [folderA, folderB], state: "opened" };
const context = { workspaceRoot: "/work/a", worktreeRoot: "/work/a", branch: "stale-opening-branch" };
const input = { desktop: true, project, draft: false, context, error: false, recorded: undefined };

test("Goal and draft location use their own folders, not the retained opening directory", () => {
    const recorded = { mode: "shared" as const, root: "/work/b", projectRoot: "/work/b" };
    assert.equal(selectWorkspaceHeader({ ...input, recorded }).path, "/work/b");
    assert.equal(selectWorkspaceHeader({ ...input, recorded }).branch, "branch-b");
    assert.equal(selectWorkspaceHeader({ ...input, draft: true }).path, "/work/b");
    assert.equal(selectWorkspaceHeader(input).path, undefined);
});

test("recorded worktree and missing folder never borrow the opening branch", () => {
    const recorded = { mode: "worktree" as const, root: "/work/b-feature", projectRoot: "/work/b" };
    assert.deepEqual(selectWorkspaceHeader({ ...input, recorded }), {
        label: "Worktree", path: "/work/b-feature", branchLabel: "Branch unavailable",
    });
    const view = selectWorkspaceHeader({ ...input, recorded, project: { ...project, folders: [folderA] } });
    assert.equal(view.path, recorded.root);
    assert.equal(view.note, "Project folder removed");
    assert.equal(view.branch, undefined);
});
