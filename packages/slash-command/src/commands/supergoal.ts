import { SLASH_COMMAND_ERROR_CODES, SlashCommandError } from "../errors.js";
import type { SlashCommandDefinition, SlashCommandInvocation, SupervisorCommandEffect } from "../types.js";

/**
 * 把当前 Goal 提升为 workspace supervisor 的 `/supergoal` 命令。
 *
 * @remarks
 * 命令只返回控制 Effect，不把原始命令文本交给 Goal 消息或 Runner。参数由 Slash 层
 * 拒绝，实际提升由 Runtime 管理命令在 Run 边界完成。
 *
 * @example
 * ```ts
 * const effect = supergoalCommandDefinition.execute({ command: "supergoal", args: "", raw: "/supergoal" });
 * // { kind: "promote_supervisor" }
 * ```
 */
export const supergoalCommandDefinition: SlashCommandDefinition<SupervisorCommandEffect> = {
    name: "supergoal",
    description: "Promote this Goal to the workspace supervisor",
    usage: "/supergoal",
    execute(invocation: SlashCommandInvocation): SupervisorCommandEffect {
        if (invocation.args.trim().length > 0) {
            throw new SlashCommandError(
                SLASH_COMMAND_ERROR_CODES.INVALID_ARGS,
                "Command '/supergoal' does not accept arguments.",
            );
        }
        return { kind: "promote_supervisor" };
    },
};
