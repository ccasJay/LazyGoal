import type { AgentProfile } from "../../../../packages/runtime/src/index";
import { DEFAULT_TOOL_IDS } from "../../../../packages/tools/src/index";

export const DEFAULT_AGENT_ID = "default";

/**
 * 解析新建 Goal 使用的正式 Agent 定义。
 *
 * @param toolScope - 宿主允许的工具 ID；省略时保留正式定义的全部候选工具。
 * @returns 以正式工具顺序取交集的定义，供创建 Goal 时冻结；不授予执行权限。
 * @example
 * ```ts
 * const profile = resolveAgentDefinition(["find_files", "read_file"]);
 * ```
 */
export function resolveAgentDefinition(toolScope?: readonly string[]): AgentProfile {
    return {
        id: DEFAULT_AGENT_ID,
        name: "Default Agent",
        description: "LazyGoal 默认用户 Profile",
        systemPrompt: "You are LazyGoal, a goal-driven, resumable agent runtime.",
        instructions: ["Advance the goal through safe, verified actions."],
        toolIds: toolScope === undefined ? [...DEFAULT_TOOL_IDS]
            : DEFAULT_TOOL_IDS.filter(id => toolScope.includes(id)),
    };
}
