import type { AgentProfile } from "../../../../packages/runtime/src/index";
import { AgentProfileConfigurationError } from "../../../../packages/storage/src/index";
import type { ToolRegistry } from "../../../../packages/tool-core/src/index";
import {
    BASH_TOOL_ID,
    FIND_FILES_TOOL_ID,
    GIT_BRANCH_LIST_TOOL_ID,
    GIT_DIFF_TOOL_ID,
    GIT_LOG_TOOL_ID,
    GIT_SHOW_TOOL_ID,
    GIT_STATUS_TOOL_ID,
    GIT_WORKTREE_LIST_TOOL_ID,
    LIST_DIRECTORY_TOOL_ID,
    READ_FILE_TOOL_ID,
} from "../../../../packages/tools/src/index";

/**
 * supervisor Profile 允许声明的 Tool 集合。
 *
 * @remarks
 * 集合只包含 shell 与只读能力：`bash` 用于探查，Git 只读工具与只读文件工具用于阅读
 * 仓库。写入类、补丁类、长进程类与 Git 写操作都不在集合内，因此 supervisor 的常规
 * 动作不会产生需要人工裁决的未知副作用。
 *
 * @example
 * ```ts
 * const allowed = SUPERVISOR_PROFILE_TOOL_IDS.includes(BASH_TOOL_ID);
 * ```
 */
export const SUPERVISOR_PROFILE_TOOL_IDS: readonly string[] = Object.freeze([
    BASH_TOOL_ID,
    GIT_STATUS_TOOL_ID,
    GIT_DIFF_TOOL_ID,
    GIT_LOG_TOOL_ID,
    GIT_SHOW_TOOL_ID,
    GIT_BRANCH_LIST_TOOL_ID,
    GIT_WORKTREE_LIST_TOOL_ID,
    READ_FILE_TOOL_ID,
    LIST_DIRECTORY_TOOL_ID,
    FIND_FILES_TOOL_ID,
]);

/**
 * 校验 supervisor Profile 的工具声明与当前 Tool Registry 一致。
 *
 * @remarks
 * 声明越界或引用未注册 Tool 都会让启动失败，而不是在提升后静默丢掉能力；未注册 Tool 在
 * Runtime 侧会被交集过滤，因此这里必须显式拒绝。
 *
 * @param profile - 从 `agent-profiles/` 加载的 supervisor Profile。
 * @param registry - 当前 Runtime 已注册的 Tool 查找边界。
 * @param filePath - 该 Profile 的文件路径，用于稳定错误定位。
 * @throws `AgentProfileConfigurationError` 当工具不在白名单内或未注册时抛出。
 * @example
 * ```ts
 * assertSupervisorProfile(profile, toolRegistry, "/home/agent-profiles/supervisor.json");
 * ```
 */
export function assertSupervisorProfile(
    profile: AgentProfile,
    registry: Pick<ToolRegistry, "get">,
    filePath: string,
): void {
    const allowed = new Set(SUPERVISOR_PROFILE_TOOL_IDS);
    for (const toolId of profile.toolIds) {
        if (!allowed.has(toolId)) {
            throw new AgentProfileConfigurationError(
                profile.id,
                filePath,
                `supervisor Profile 不允许声明 Tool "${toolId}"`,
            );
        }
        if (registry.get(toolId) === undefined) {
            throw new AgentProfileConfigurationError(
                profile.id,
                filePath,
                `toolIds 引用了未注册的 Tool "${toolId}"`,
            );
        }
    }
}
