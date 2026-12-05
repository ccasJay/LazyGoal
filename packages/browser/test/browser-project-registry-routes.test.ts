import assert from "node:assert/strict";
import { test } from "node:test";

import {
    createBrowserProjectRegistryRoutes,
    type BrowserProjectRegistryPort,
    type BrowserRegisteredProject,
} from "../src/index";

const project: BrowserRegisteredProject = {
    projectId: "project-1",
    name: "Desktop Suite",
    mainFolderId: "folder-1",
    folders: [{ folderId: "folder-1", path: "/workspace/project", branch: "main", missing: false }],
    state: "closed",
};

function port(overrides: Partial<BrowserProjectRegistryPort> = {}): BrowserProjectRegistryPort {
    return {
        list: async () => ({ ok: true, projects: [project] }),
        create: async () => ({ ok: true, project }),
        addFolder: async () => ({ ok: true, project }),
        removeFolder: async () => ({ ok: true, project }),
        setMainFolder: async () => ({ ok: true, project }),
        open: async () => ({
            ok: true,
            project: { projectId: "project-1", name: "Desktop Suite", mainFolderRoot: "/workspace/project" },
        }),
        ...overrides,
    };
}

function post(routes: ReturnType<typeof createBrowserProjectRegistryRoutes>, path: string, body: unknown) {
    return routes.request(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    });
}

test("登记表路由返回条目与当前状态", async () => {
    const routes = createBrowserProjectRegistryRoutes(port());
    const response = await routes.request("/api/project-registry");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { projects: [project] });
});

test("登记表路由把损坏的登记表映射为 500", async () => {
    const routes = createBrowserProjectRegistryRoutes(port({
        list: async () => ({ ok: false, error: "project_registry_invalid" }),
        create: async () => ({ ok: false, error: "project_registry_invalid" }),
    }));
    assert.equal((await routes.request("/api/project-registry")).status, 500);
    const created = await post(routes, "/api/project-registry", { name: "Desktop Suite" });
    assert.equal(created.status, 500);
    assert.deepEqual(await created.json(), { error: "project_registry_invalid" });
});

test("创建项目把缺失或非字符串的 name 映射为 400", async () => {
    const created: string[] = [];
    const routes = createBrowserProjectRegistryRoutes(port({
        create: async (name) => {
            created.push(name);
            return { ok: true, project };
        },
    }));
    assert.equal((await post(routes, "/api/project-registry", { name: 7 })).status, 400);
    assert.equal((await routes.request("/api/project-registry", { method: "POST" })).status, 400);

    const response = await post(routes, "/api/project-registry", { name: "  Desktop Suite " });
    assert.equal(response.status, 200);
    assert.deepEqual(created, ["  Desktop Suite "]);
    assert.deepEqual(await response.json(), { project });
});

test("目录路由区分请求无效、目录不存在与项目不存在", async () => {
    const routes = createBrowserProjectRegistryRoutes(port({
        addFolder: async (_projectId, directory) => directory === "/workspace/missing"
            ? { ok: false, error: "project_not_found" }
            : { ok: false, error: "project_not_registered" },
    }));
    assert.equal((await post(routes, "/api/project-registry/project-1/folders", { directory: "  " })).status, 400);
    assert.equal((await post(routes, "/api/project-registry/project-1/folders", { directory: "/workspace/missing" })).status, 400);
    assert.equal((await post(routes, "/api/project-registry/project-1/folders", { directory: "/workspace/project" })).status, 404);
});

test("移除目录与设置主目录在目录缺失时返回 404", async () => {
    const routes = createBrowserProjectRegistryRoutes(port({
        removeFolder: async () => ({ ok: false, error: "project_folder_not_found" }),
        setMainFolder: async () => ({ ok: false, error: "project_not_registered" }),
    }));
    const removed = await routes.request("/api/project-registry/project-1/folders/folder-1", { method: "DELETE" });
    assert.equal(removed.status, 404);
    assert.deepEqual(await removed.json(), { error: "project_folder_not_found" });

    const updated = await routes.request("/api/project-registry/project-1/main-folder", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ folderId: "folder-1" }),
    });
    assert.equal(updated.status, 404);
    assert.deepEqual(await updated.json(), { error: "project_not_registered" });
});

test("设置主目录接受 null 清除，并拒绝非字符串的 folderId", async () => {
    const mainFolders: (string | null)[] = [];
    const routes = createBrowserProjectRegistryRoutes(port({
        setMainFolder: async (_projectId, folderId) => {
            mainFolders.push(folderId);
            return { ok: true, project };
        },
    }));
    const request = (body: unknown) => routes.request("/api/project-registry/project-1/main-folder", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    });
    assert.equal((await request({ folderId: 7 })).status, 400);
    assert.equal((await request({ folderId: null })).status, 200);
    assert.deepEqual(mainFolders, [null]);
});

test("打开路由复用项目打开的状态码并拒绝没有主目录的项目", async () => {
    const routes = createBrowserProjectRegistryRoutes(port({
        open: async (projectId) => projectId === "no-main-folder"
            ? { ok: false, error: "project_main_folder_required" }
            : { ok: false, error: "project_not_registered" },
    }));
    const unregistered = await post(routes, "/api/project-registry/missing/open", {});
    assert.equal(unregistered.status, 404);
    assert.deepEqual(await unregistered.json(), { error: "project_not_registered" });

    const noMainFolder = await post(routes, "/api/project-registry/no-main-folder/open", {});
    assert.equal(noMainFolder.status, 409);
    assert.deepEqual(await noMainFolder.json(), { error: "project_main_folder_required" });

    const opened = await post(
        createBrowserProjectRegistryRoutes(port()),
        "/api/project-registry/project-1/open",
        {},
    );
    assert.equal(opened.status, 200);
    assert.deepEqual(await opened.json(), {
        projectId: "project-1",
        name: "Desktop Suite",
        mainFolderRoot: "/workspace/project",
    });
});
