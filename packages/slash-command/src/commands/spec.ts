import { SLASH_COMMAND_ERROR_CODES, SlashCommandError } from "../errors.js";
import type { SlashCommandDefinition, SlashCommandInvocation, SpecCommandEffect } from "../types.js";

/**
 * 以需求正文启动一次 Spec Writing Run 的 `/spec` 命令。
 *
 * @remarks
 * 命令只解析并返回控制 Effect，不创建 Run、不修改 Goal，也不校验宿主校验器；
 * 是否可开启新一轮和校验器是否可用由会话受理边界决定。参数必须是非空需求正文。
 *
 * @example
 * ```ts
 * const effect = specCommandDefinition.execute({
 *   command: "spec",
 *   args: "支持在同一个 Goal 保存多份规范草案",
 *   raw: "/spec 支持在同一个 Goal 保存多份规范草案",
 * });
 * // { kind: "start_spec", requirement: "支持在同一个 Goal 保存多份规范草案" }
 * ```
 */
export const specCommandDefinition: SlashCommandDefinition<SpecCommandEffect> = {
    name: "spec",
    description: "Start a Spec Writing Run with a requirement",
    usage: "/spec <requirement>",
    execute(invocation: SlashCommandInvocation): SpecCommandEffect {
        const requirement = invocation.args.trim();
        if (requirement.length === 0) {
            throw new SlashCommandError(
                SLASH_COMMAND_ERROR_CODES.INVALID_ARGS,
                "Command '/spec' requires a non-empty requirement.",
            );
        }
        return { kind: "start_spec", requirement };
    },
};
