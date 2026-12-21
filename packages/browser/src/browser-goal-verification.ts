import { Hono } from "hono";
import { readGoalVerification, type GoalStore, type TrajectoryStore } from "../../runtime/src/index";
import type { BrowserGoalVerification } from "../../web-contracts/src/index";
import type { GoalFileRoot } from "./browser-goal-files";

/**
 * 按正式 Goal 的用户消息和已提交命令观察生成可重建的测试验收报告。
 *
 * @remarks
 * 每项要求来自用户输入，不从模型的计划、命令字符串或终答推断成功。冻结旧 Run 事实，
 * 仅用仍与当前绑定工作区版本一致的结果判断当前状态。读取不启动测试，也不推进 Goal。
 * Runtime 内部账本不进入 wire 响应，避免扩大浏览器契约。
 *
 * @example
 * ```ts
 * const route = createBrowserGoalVerificationRoutes(store, trajectory, resolveGoalRoot);
 * ```
 */
export function createBrowserGoalVerificationRoutes(
    goals: Pick<GoalStore, "restore">,
    trajectory: Pick<TrajectoryStore, "readWithBoundary">,
    resolveRoot: (goalId: string) => Promise<GoalFileRoot>,
): Hono {
    const routes = new Hono();
    routes.get("/api/goals/:goalId/verification", async context => {
        context.header("Cache-Control", "no-store");
        const { goalId } = context.req.param();
        if (!/^[A-Za-z0-9_-]{1,128}$/u.test(goalId)) return context.json({ error: "invalid_goal_id" }, 400);
        try {
            const goal = await goals.restore(goalId);
            if (goal === undefined) return context.json({ error: "goal_not_found" }, 404);
            const report = await readGoalVerification(goal, trajectory, resolveRoot, context.req.raw.signal);
            const wire: BrowserGoalVerification = {
                ...(report.criteria === undefined ? {} : { criteria: report.criteria }),
                goalId: report.goalId,
                currentRunId: report.currentRunId,
                historyPartial: report.historyPartial,
                requirements: report.requirements,
                evidence: report.evidence,
            };
            return context.json(wire);
        } catch {
            return context.json({ error: "goal_verification_unavailable" }, 503);
        }
    });
    return routes;
}
