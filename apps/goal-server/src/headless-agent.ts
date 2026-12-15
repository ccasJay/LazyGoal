import { createHash } from "node:crypto";
import type { AgentProfile } from "../../../packages/runtime/src/index";
import { resolveAgentDefinition } from "./runtime";

const allowedTools = [
    "list_directory", "find_files", "search_code", "read_file", "write_file", "edit_file",
    "apply_patch", "bash", "git_status", "git_diff", "git_log", "git_show",
] as const;

/** 独立 CLI 使用正式 Agent，但不解锁桌面专属或高权限能力。 */
export function resolveHeadlessAgent(): AgentProfile {
    return resolveAgentDefinition(allowedTools);
}

/**
 * Headless 归档与 CLI 共享的 Agent 证据，不输出 Prompt 内容。
 *
 * @param agent - 构建时的正式定义或运行时快照中的冻结定义。
 * @param toolIds - 运行时提供 Goal 授权与注册表过滤后的候选；构建时使用声明的候选。
 */
export function headlessAgentEvidence(agent: AgentProfile, toolIds: readonly string[] = agent.toolIds) {
    const promptSha256 = createHash("sha256").update(JSON.stringify({
        systemPrompt: agent.systemPrompt,
        instructions: agent.instructions,
    })).digest("hex");
    return { id: agent.id, promptSha256, toolIds: [...toolIds] };
}
