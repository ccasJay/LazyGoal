import assert from "node:assert/strict";
import { test } from "node:test";
import { setConnection, clearConnection } from "../src/api-connection";
import {
  DesktopProjectError,
  addProjectFolder,
  closeProject,
  createProject,
  listProjectGoals,
  listProjectRegistry,
  openRegisteredProject,
  removeProjectFolder,
  setMainFolder,
} from "../src/desktop-projects";

function useConnection(): void {
  setConnection({
    baseUrl: "http://127.0.0.1:9000",
    token: "connection-token",
    hostEpoch: "epoch-1",
  });
}

const project = {
  projectId: "project-1",
  name: "Desktop Suite",
  mainFolderId: "folder-1",
  folders: [{ folderId: "folder-1", path: "/workspace/alpha", branch: "feat/desktop", missing: false }],
  state: "opened",
};

test("listProjectRegistry reads the registry with the connection token", async (t) => {
  useConnection();
  const requests: Array<{ url: string; authorization: string | null }> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    requests.push({ url, authorization: new Headers(init?.headers).get("authorization") });
    return Response.json({ projects: [project] });
  });

  assert.deepEqual(await listProjectRegistry(), [project]);
  assert.deepEqual(requests, [
    { url: "http://127.0.0.1:9000/api/project-registry", authorization: "Bearer connection-token" },
  ]);
  clearConnection();
});

test("registry folders keep the branch, missing flag and ordering reported by the host", async (t) => {
  useConnection();
  t.mock.method(globalThis, "fetch", async () => Response.json({
    projects: [{
      ...project,
      mainFolderId: null,
      folders: [
        { folderId: "folder-1", path: "/workspace/alpha", branch: null, missing: false },
        { folderId: "folder-2", path: "/workspace/beta", branch: "main", missing: true },
      ],
    }],
  }));

  const [registered] = await listProjectRegistry();
  assert.equal(registered?.mainFolderId, null);
  assert.deepEqual(registered?.folders, [
    { folderId: "folder-1", path: "/workspace/alpha", branch: null, missing: false },
    { folderId: "folder-2", path: "/workspace/beta", branch: "main", missing: true },
  ]);
  clearConnection();
});

test("createProject posts the new name and returns the project", async (t) => {
  useConnection();
  const requests: Array<{ url: string; method: string | undefined; body: string | undefined }> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    requests.push({ url, method: init?.method, body: typeof init?.body === "string" ? init.body : undefined });
    return Response.json({ project: { ...project, mainFolderId: null, folders: [], state: "closed" } });
  });

  const created = await createProject("Desktop Suite");
  assert.equal(created.name, "Desktop Suite");
  assert.deepEqual(created.folders, []);
  assert.deepEqual(requests, [{
    url: "http://127.0.0.1:9000/api/project-registry",
    method: "POST",
    body: JSON.stringify({ name: "Desktop Suite" }),
  }]);
  clearConnection();
});

test("addProjectFolder posts the directory to the encoded project folder route", async (t) => {
  useConnection();
  const requests: Array<{ url: string; method: string | undefined; body: string | undefined }> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    requests.push({ url, method: init?.method, body: typeof init?.body === "string" ? init.body : undefined });
    return Response.json({ project, folderAddition: { folderId: "folder-1", added: false } });
  });

  assert.deepEqual(await addProjectFolder("project 1", "/workspace/alpha"), { folder: project.folders[0], added: false });
  assert.deepEqual(requests, [{
    url: "http://127.0.0.1:9000/api/project-registry/project%201/folders",
    method: "POST",
    body: JSON.stringify({ directory: "/workspace/alpha" }),
  }]);
  clearConnection();
});

test("removeProjectFolder deletes the encoded folder identity", async (t) => {
  useConnection();
  const requests: Array<{ url: string; method: string | undefined; body: string | undefined }> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    requests.push({ url, method: init?.method, body: typeof init?.body === "string" ? init.body : undefined });
    return Response.json({ project: { ...project, mainFolderId: null, folders: [], state: "closed" } });
  });

  const updated = await removeProjectFolder("project-1", "folder 1");
  assert.equal(updated.mainFolderId, null);
  assert.deepEqual(requests, [{
    url: "http://127.0.0.1:9000/api/project-registry/project-1/folders/folder%201",
    method: "DELETE",
    body: undefined,
  }]);
  clearConnection();
});

test("setMainFolder puts the new main folder identity", async (t) => {
  useConnection();
  const requests: Array<{ url: string; method: string | undefined; body: string | undefined }> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    requests.push({ url, method: init?.method, body: typeof init?.body === "string" ? init.body : undefined });
    return Response.json({ project: { ...project, mainFolderId: "folder-2" } });
  });

  const updated = await setMainFolder("project-1", "folder-2");
  assert.equal(updated.mainFolderId, "folder-2");
  assert.deepEqual(requests, [{
    url: "http://127.0.0.1:9000/api/project-registry/project-1/main-folder",
    method: "PUT",
    body: JSON.stringify({ folderId: "folder-2" }),
  }]);
  clearConnection();
});

test("openRegisteredProject posts the open route and returns the project summary", async (t) => {
  useConnection();
  const requests: Array<{ url: string; method: string | undefined }> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    requests.push({ url, method: init?.method });
    return Response.json({ projectId: "project-1", name: "Desktop Suite", mainFolderRoot: "/workspace/alpha" });
  });

  assert.deepEqual(await openRegisteredProject("project-1"), {
    projectId: "project-1",
    name: "Desktop Suite",
    mainFolderRoot: "/workspace/alpha",
  });
  assert.deepEqual(requests, [{
    url: "http://127.0.0.1:9000/api/project-registry/project-1/open",
    method: "POST",
  }]);
  clearConnection();
});

test("closeProject deletes the encoded project identity", async (t) => {
  useConnection();
  const requests: Array<{ url: string; method: string | undefined }> = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    requests.push({ url, method: init?.method });
    return new Response(null, { status: 204 });
  });

  await closeProject("project 1");
  assert.deepEqual(requests, [{
    url: "http://127.0.0.1:9000/api/projects/project%201",
    method: "DELETE",
  }]);
  clearConnection();
});

test("listProjectGoals reads the project scoped Goal list", async (t) => {
  useConnection();
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    requests.push(url);
    return Response.json({
      goals: [{
        goalId: "goal-1",
        runId: "run-1",
        intent: "Improve recovery",
        workflowPhase: "executing",
        runStatus: "running",
        execution: {
          state: "active",
          committedThroughSequence: 12,
          workspace: { mode: "worktree", root: "/workspace/.worktrees/goal-1", projectRoot: "/workspace/alpha" },
        },
        updatedAt: "2026-12-03T10:00:00.000Z",
        archived: false,
      }],
      unreadableCount: 1,
    });
  });

  const result = await listProjectGoals("project-1");
  assert.equal(result.goals[0]?.goalId, "goal-1");
  assert.deepEqual(result.goals[0]?.execution?.workspace, {
    mode: "worktree",
    root: "/workspace/.worktrees/goal-1",
    projectRoot: "/workspace/alpha",
  });
  assert.equal(result.unreadableCount, 1);
  assert.deepEqual(requests, ["http://127.0.0.1:9000/api/projects/project-1/api/goals"]);
  clearConnection();
});

test("project failures surface the stable server error code", async (t) => {
  useConnection();
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "project_main_folder_required" }, { status: 409 }));

  await assert.rejects(openRegisteredProject("project-1"), (error: unknown) => {
    assert.ok(error instanceof DesktopProjectError);
    assert.equal(error.code, "project_main_folder_required");
    return true;
  });
  clearConnection();
});

test("an unreadable Goal diagnosis is preserved on the open failure", async (t) => {
  useConnection();
  t.mock.method(globalThis, "fetch", async () => Response.json({
    error: "project_goal_unreadable",
    diagnosis: { goalId: "goal-1", category: "unsupported_version" },
  }, { status: 409 }));

  await assert.rejects(openRegisteredProject("project-1"), (error: unknown) => {
    assert.ok(error instanceof DesktopProjectError);
    assert.equal(error.code, "project_goal_unreadable");
    assert.deepEqual(error.diagnosis, { goalId: "goal-1", category: "unsupported_version" });
    return true;
  });
  clearConnection();
});

test("registry responses are parsed once at the HTTP boundary", async (t) => {
  useConnection();
  t.mock.method(globalThis, "fetch", async () => Response.json({
    projects: [{ ...project, state: "archived" }],
  }));

  await assert.rejects(listProjectRegistry(), (error: unknown) => {
    assert.ok(error instanceof DesktopProjectError);
    assert.equal(error.code, "invalid_project_response");
    return true;
  });
  clearConnection();
});

test("a folder without the missing flag is rejected instead of guessed", async (t) => {
  useConnection();
  t.mock.method(globalThis, "fetch", async () => Response.json({
    projects: [{ ...project, folders: [{ folderId: "folder-1", path: "/workspace/alpha", branch: null }] }],
  }));

  await assert.rejects(listProjectRegistry(), (error: unknown) => {
    assert.ok(error instanceof DesktopProjectError);
    assert.equal(error.code, "invalid_project_response");
    return true;
  });
  clearConnection();
});
