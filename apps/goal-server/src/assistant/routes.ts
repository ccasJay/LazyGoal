import { browserAssistantCommandBinding, type BrowserAssistantCommand, type BrowserAssistantSnapshot } from "../../../../packages/web-contracts/src/index";
import type { HttpServiceMiddleware } from "../../../../packages/http/src/index";
import { AssistantConflict } from "./inbox";
import { validChecks } from "./checks";

/** HTTP 前端口：已通过本机 Bearer 和来源检查，权限主体及目录仍由宿主解析。 */
export type AssistantEnvironmentPort = {
    snapshot(environmentId: string): BrowserAssistantSnapshot;
    command(environmentId: string, command: BrowserAssistantCommand): void | Promise<void>;
};

function valid(command: BrowserAssistantCommand): boolean {
    if ((command.kind==="delegate" || command.kind==="retry") && command.model && ![command.model.name,command.model.modelId].every(x=>x.trim()===x && x.length>0 && x.length<=512)) return false;
    if (command.kind === "control" || command.kind === "confirm_effect") {
        if (![command.goalId,command.delegationId,command.runId,command.generation].every(x=>x.trim().length && x.length<=128)) return false;
        if (command.kind==="control") return command.requestId.trim().length>0 && command.requestId.length<=128;
        return command.operationId.trim().length>0 && command.operationId.length<=256 && Number.isSafeInteger(command.revision)
            && command.revision>=0 && command.observed.trim().length>0 && command.observed.length<=2048;
    }
    if (command.kind === "retry") return command.goalId.length > 0 && command.goalId.length <= 128;
    if (command.kind === "answer") return command.goalId.length > 0 && command.goalId.length <= 128
        && command.decisionId.length > 0 && command.decisionId.length <= 8192;
    return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(command.requestId)
        && command.objective.trim().length > 0 && command.objective.length <= 8192
        && command.acceptanceCriteria.length > 0 && command.acceptanceCriteria.length <= 64
        && command.acceptanceCriteria.every(item => item.trim().length > 0 && item.length <= 8192)
        && Number.isSafeInteger(command.maxRequests) && command.maxRequests > 0
        && (command.checks === undefined || validChecks(command.checks,command.acceptanceCriteria));
}

/** 只接受已登记环境中的用户命令。外部通知、Worker 指令和直接授予角色均无 HTTP 入口。 */
export function desktopAssistantRoutes(resolve: (env: string, write: boolean) => Promise<AssistantEnvironmentPort | undefined>): HttpServiceMiddleware {
    return async (context, next) => {
        const match = /^\/api\/projects\/([^/]+)\/assistant$/.exec(context.req.path);
        if (!match) return next();
        let environmentId: string;
        try { environmentId = decodeURIComponent(match[1]!); }
        catch { return context.json({error: "invalid_environment"}, 400); }
        if (context.req.method !== "POST" && context.req.method !== "GET") return context.json({error: "method_not_allowed"}, 405);
        let command: BrowserAssistantCommand | undefined;
        if (context.req.method === "POST") {
            let body: unknown;
            try { body = await context.req.json(); } catch { return context.json({error: "invalid_assistant_input"}, 400); }
            const parsed = browserAssistantCommandBinding.read(body,"reject");
            if (!parsed.ok || !valid(parsed.data)) return context.json({error:"invalid_assistant_input"},400);
            command = parsed.data;
        }
        const port = await resolve(environmentId, command?.kind === "delegate");
        if (!port) return context.json({error:"environment_unavailable"},404);
        try {
            if (command) await port.command(environmentId, command);
            return context.json(port.snapshot(environmentId));
        } catch (error) {
            if (error instanceof AssistantConflict) return context.json({error:"decision_or_submission_conflict"},409);
            throw error;
        }
    };
}
