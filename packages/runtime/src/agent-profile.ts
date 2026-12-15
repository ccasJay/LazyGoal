/**
 * 冻结到 Goal 快照并随历史读取的 Agent 定义。
 *
 * @remarks
 * `systemPrompt` 和 `instructions` 共同约束模型行为；`toolIds` 只保存 Tool
 * 标识，不保存 Tool 实例。`name` 和 `description` 是可选的运行时元数据，
 * 用于展示，可以在旧快照缺失。运行、恢复和续接只消费该冻结值，不重新查询宿主
 * 配置或从历史身份重新选取定义。保留类型与快照的 Profile 命名，以承载历史身份。
 *
 * @example
 * ```ts
 * const profile: AgentProfile = {
 *     id: "default",
 *     name: "Default",
 *     description: "通用 Agent",
 *     systemPrompt: "You are LazyGoal.",
 *     instructions: ["Use only authorized tools."],
 *     toolIds: ["read_file"],
 * };
 * ```
 */
export interface AgentProfile {
    readonly id: string;
    /** 冻结的显示名称；旧快照中可以缺失。 */
    readonly name?: string;
    /** 冻结的维护说明；旧快照中可以缺失。 */
    readonly description?: string;
    readonly systemPrompt: string;
    readonly instructions: readonly string[];
    readonly toolIds: readonly string[];
}

/**
 * supervisor 身份的保留 Profile ID。
 *
 * @remarks
 * 该角色只能通过显式提升写入 Goal 快照，不是新建 Goal 的候选 Agent；未装配该角色时不回退。
 *
 * @example
 * ```ts
 * const isSupervisor = goal.definition.profile.id === SUPERVISOR_PROFILE_ID;
 * ```
 */
export const SUPERVISOR_PROFILE_ID = "supervisor";
