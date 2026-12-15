import type { AgentProfile } from "../../../../packages/runtime/src/index";
import { DEFAULT_TOOL_IDS } from "../../../../packages/tools/src/index";

export const DEFAULT_AGENT_ID = "default";

/** 宿主只能选择既定环境范围，不能注入另一份 Prompt 或 Agent 身份。 */
export type AgentToolScope = "workspace" | "headless" | "file-search";

const headlessTools: readonly string[] = [
    "list_directory", "find_files", "search_code", "read_file", "write_file", "edit_file",
    "apply_patch", "bash", "git_status", "git_diff", "git_log", "git_show",
];
const fileSearchTools: readonly string[] = ["list_directory", "find_files", "search_code", "read_file"];

/**
 * 解析产品唯一的正式 Agent 定义并限制候选工具。
 *
 * @param scope - 已选宿主的工具范围；仅工作区宿主保留正式定义的全部候选。
 * @returns 用于新建 Goal 的定义；不会读取或替换历史，也不授予执行权限。
 * @example
 * ```ts
 * const definition = resolveAgentDefinition("file-search");
 * ```
 */
export function resolveAgentDefinition(scope: AgentToolScope = "workspace"): AgentProfile {
    const allowlistedTools = scope === "workspace" ? DEFAULT_TOOL_IDS
        : scope === "headless" ? headlessTools
            : scope === "file-search" ? fileSearchTools : [];

    return freezeAgentDefinition({
        id: DEFAULT_AGENT_ID,
        name: "Default Agent",
        description: "LazyGoal 默认用户 Profile",
        systemPrompt: "You are LazyGoal, a goal-driven, resumable agent runtime.",
        instructions: ["Advance the goal through safe, verified actions."],
        toolIds: DEFAULT_TOOL_IDS.filter(id => allowlistedTools.includes(id)),
    });
}

/** 固定装配后的定义；只允许 Domain 在创建 Goal 时复制一份，不暴露可变引用。 */
export function freezeAgentDefinition(definition: AgentProfile): AgentProfile {
    return Object.freeze({
        ...definition,
        instructions: Object.freeze([...definition.instructions]),
        toolIds: Object.freeze([...definition.toolIds]),
    });
}
