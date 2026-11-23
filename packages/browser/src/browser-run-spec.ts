import { Hono } from "hono";

import type { GoalStore } from "../../runtime/src/index";
import type { BrowserRunSpecContent } from "../../web-contracts/src/index";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,256}$/u;

function isWireId(value: string | undefined): value is string {
    return value !== undefined && ID_PATTERN.test(value);
}

/**
 * 挂载已提交 Spec Mode 草案的只读查询。
 *
 * @remarks
 * 路由只返回 Snapshot 中已提交产物引用对应的正文；未提交、跨 Goal 或摘要不一致的
 * 文件都不可查看。调用方必须复用 BrowserSessionAccess 外层保护。
 *
 * @param store - 正式工作区 Goal Store，仅用于验证 Goal、Run 与产物引用。
 * @param read - 已提交草案读取端口；实现必须核对记录中的摘要。
 * @returns 只读草案路由。
 * @example
 * ```ts
 * host.mount("/", createBrowserRunSpecRoutes(goalStore, readRunSpec));
 * ```
 */
export function createBrowserRunSpecRoutes(
    store: Pick<GoalStore, "restore">,
    read: (goalId: string, runId: string, digest: string) => Promise<string>,
): Hono {
    const routes = new Hono();
    routes.get("/api/goals/:goalId/spec-drafts/:runId", async context => {
        const goalId = context.req.param("goalId");
        const runId = context.req.param("runId");
        if (!isWireId(goalId) || !isWireId(runId)) {
            return context.json({ error: "invalid_spec_draft_query" }, 400);
        }

        let goal: Awaited<ReturnType<GoalStore["restore"]>>;
        try {
            goal = await store.restore(goalId);
        } catch {
            return context.json({ error: "spec_draft_read_failed" }, 500);
        }
        if (goal === undefined) return context.json({ error: "goal_not_found" }, 404);

        const artifact = goal.state.run.id === runId
            ? goal.state.run.specArtifact
            : goal.state.completedRuns?.find((record) => record.runId === runId)?.specArtifact;
        if (artifact === undefined) return context.json({ error: "spec_draft_not_found" }, 404);

        try {
            const content = await read(goalId, runId, artifact.digest);
            if (Buffer.byteLength(content, "utf8") !== artifact.bytes) {
                return context.json({ error: "spec_draft_read_failed" }, 500);
            }
            const response: BrowserRunSpecContent = {
                goalId,
                runId,
                feature: artifact.feature,
                content,
                bytes: artifact.bytes,
            };
            return context.json(response);
        } catch {
            return context.json({ error: "spec_draft_read_failed" }, 500);
        }
    });
    return routes;
}
