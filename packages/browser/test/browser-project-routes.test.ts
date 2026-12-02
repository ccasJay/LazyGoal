import assert from "node:assert/strict";
import { test } from "node:test";

import { createBrowserProjectRoutes, type BrowserProjectPort } from "../src/index";

function port(overrides: Partial<BrowserProjectPort> = {}): BrowserProjectPort {
    return {
        open: async (directory) => ({ ok: true, project: { workspaceId: "ws-1", workspaceRoot: directory } }),
        list: () => [],
        close: async () => ({ ok: true }),
        ...overrides,
    };
}

function openRequest(routes: ReturnType<typeof createBrowserProjectRoutes>) {
    return routes.request("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ directory: "/workspace/project" }),
    });
}

test("项目路由把仍在结算的打开请求映射为 409", async () => {
    const routes = createBrowserProjectRoutes(port({
        open: async () => ({ ok: false, error: "project_closing" }),
    }));
    const response = await openRequest(routes);
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: "project_closing" });
});

test("项目路由把仍在结算的关闭请求映射为 409", async () => {
    const routes = createBrowserProjectRoutes(port({
        close: async () => ({ ok: false, error: "project_closing" }),
    }));
    const response = await routes.request("/api/projects/ws-1", { method: "DELETE" });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: "project_closing" });
});

test("项目路由区分关闭成功与结算失败", async () => {
    const open = createBrowserProjectRoutes(port());
    assert.equal((await open.request("/api/projects/ws-1", { method: "DELETE" })).status, 204);

    const failed = createBrowserProjectRoutes(port({
        close: async () => ({ ok: false, error: "project_close_failed" }),
    }));
    const response = await failed.request("/api/projects/ws-1", { method: "DELETE" });
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: "project_close_failed" });
});

test("项目路由返回不可读快照的打开诊断", async () => {
    const routes = createBrowserProjectRoutes(port({
        open: async () => ({
            ok: false,
            error: "project_goal_unreadable",
            diagnosis: { goalId: "goal-1", category: "invalid_snapshot" },
        }),
    }));
    const response = await openRequest(routes);
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), {
        error: "project_goal_unreadable",
        diagnosis: { goalId: "goal-1", category: "invalid_snapshot" },
    });
});

test("项目摘要携带被隔离的不可读 Goal 诊断", async () => {
    const routes = createBrowserProjectRoutes(port({
        open: async () => ({
            ok: true,
            project: {
                workspaceId: "ws-1",
                workspaceRoot: "/workspace/project",
                unreadableGoals: [{ goalId: "goal-1", category: "unsupported_version" }],
            },
        }),
        list: () => [{
            workspaceId: "ws-1",
            workspaceRoot: "/workspace/project",
            unreadableGoals: [{ goalId: "goal-1", category: "unsupported_version" }],
        }],
    }));
    const opened = await openRequest(routes);
    assert.equal(opened.status, 200);
    assert.deepEqual(await opened.json(), {
        workspaceId: "ws-1",
        workspaceRoot: "/workspace/project",
        unreadableGoals: [{ goalId: "goal-1", category: "unsupported_version" }],
    });
    const listed = await routes.request("/api/projects");
    assert.deepEqual((await listed.json() as { projects: unknown }).projects, [{
        workspaceId: "ws-1",
        workspaceRoot: "/workspace/project",
        unreadableGoals: [{ goalId: "goal-1", category: "unsupported_version" }],
    }]);
});

test("项目路由把其他启动失败映射为稳定状态码", async () => {
    const notFound = createBrowserProjectRoutes(port({ open: async () => ({ ok: false, error: "project_not_found" }) }));
    assert.equal((await openRequest(notFound)).status, 400);
    const locked = createBrowserProjectRoutes(port({ open: async () => ({ ok: false, error: "project_locked" }) }));
    assert.equal((await openRequest(locked)).status, 409);
    const failed = createBrowserProjectRoutes(port({ open: async () => ({ ok: false, error: "project_open_failed" }) }));
    assert.equal((await openRequest(failed)).status, 500);
});
