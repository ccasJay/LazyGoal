import assert from "node:assert/strict";
import { test } from "node:test";

import { createBrowserProjectRoutes, type BrowserProjectPort } from "../src/index";

function port(overrides: Partial<BrowserProjectPort> = {}): BrowserProjectPort {
    return {
        list: async () => ({ ok: true, projects: [] }),
        close: async () => ({ ok: true }),
        ...overrides,
    };
}

const project = {
    projectId: "project-1",
    name: "Desktop Suite",
    mainFolderRoot: "/workspace/project",
};

test("项目路由列出已打开项目及其登记名称", async () => {
    const routes = createBrowserProjectRoutes(port({
        list: async () => ({ ok: true, projects: [project] }),
    }));
    const response = await routes.request("/api/projects");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { projects: [project] });
});

test("项目路由把登记表损坏的列表读取映射为 500", async () => {
    const routes = createBrowserProjectRoutes(port({
        list: async () => ({ ok: false, error: "project_registry_invalid" }),
    }));
    const response = await routes.request("/api/projects");
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: "project_registry_invalid" });
});

test("项目路由按项目标识关闭，不再接受按目录打开", async () => {
    const closed: string[] = [];
    const routes = createBrowserProjectRoutes(port({
        close: async (projectId) => {
            closed.push(projectId);
            return { ok: true };
        },
    }));
    const opened = await routes.request("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ directory: "/workspace/project" }),
    });
    assert.equal(opened.status, 404);
    assert.deepEqual(closed, []);

    assert.equal((await routes.request("/api/projects/project-1", { method: "DELETE" })).status, 204);
    assert.deepEqual(closed, ["project-1"]);
});

test("项目路由把仍在结算的关闭请求映射为 409", async () => {
    const routes = createBrowserProjectRoutes(port({
        close: async () => ({ ok: false, error: "project_closing" }),
    }));
    const response = await routes.request("/api/projects/project-1", { method: "DELETE" });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: "project_closing" });
});

test("项目路由区分关闭成功与结算失败", async () => {
    const failed = createBrowserProjectRoutes(port({
        close: async () => ({ ok: false, error: "project_close_failed" }),
    }));
    const response = await failed.request("/api/projects/project-1", { method: "DELETE" });
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: "project_close_failed" });

    const throwing = createBrowserProjectRoutes(port({
        close: async () => { throw new Error("settlement failed"); },
    }));
    const failedImmediately = await throwing.request("/api/projects/project-1", { method: "DELETE" });
    assert.equal(failedImmediately.status, 500);
    assert.deepEqual(await failedImmediately.json(), { error: "project_close_failed" });
});
