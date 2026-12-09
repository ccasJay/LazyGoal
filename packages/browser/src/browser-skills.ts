import { Hono } from "hono";
import type { BrowserSkillCatalog } from "../../web-contracts/src/index";

/** Desktop 身份与项目路由授权之后的元数据查询；不接受宿主路径，也不提供正文读取端点。 */
export function createBrowserSkillRoutes(read: (goalId?: string) => Promise<BrowserSkillCatalog | undefined>) {
    const app = new Hono();
    app.get("/skills", async ctx => ctx.json(await read(), 200, { "Cache-Control": "no-store" }));
    app.get("/goals/:id/skills", async ctx => {
        const result = await read(ctx.req.param("id"));
        return result === undefined ? ctx.json({ error: "goal_unavailable" }, 404)
            : ctx.json(result, 200, { "Cache-Control": "no-store" });
    });
    return app;
}
