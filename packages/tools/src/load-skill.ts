import type { BoundTool, ToolExecutionRequest, ToolObservation } from "../../tool-core/src/index";
import { loadSkillInputBinding } from "./generated/load-skill/binding";

import type { LoadSkillInput } from "./load-skill-input";
export type { LoadSkillInput } from "./load-skill-input";
export { loadSkillInputBinding };
export const LOAD_SKILL_TOOL_ID = "load_skill";

/**
 * 只读技能选择；观察仅返回元数据，正文由主模型请求在授权根内重新加载。
 * @example
 * ```ts
 * const tool = new LoadSkillTool(resolveForGoal);
 * ```
 */
export class LoadSkillTool implements BoundTool<LoadSkillInput> {
    readonly definition = {
        id: LOAD_SKILL_TOOL_ID,
        description: "Select one discovered Skill by its catalog ID and exact version to guide this Goal. Does not execute scripts or grant permissions.",
        inputBinding: loadSkillInputBinding, isReadOnly: true, discoveryAliases: ["skill"],
    };
    readonly replayPolicy = "safe" as const;
    constructor(private readonly available?: (goalId: string, selection: LoadSkillInput) => Promise<boolean>) {}
    validate() { return { ok: true as const }; }
    async execute(request: ToolExecutionRequest<LoadSkillInput>): Promise<ToolObservation> {
        if (!request.context || !await this.available?.(request.context.goalId, request.input)) {
            return { kind: "failure", code: "SKILL_UNAVAILABLE", message: "Skill is missing, changed, or unavailable to this Goal.", retryable: false };
        }
        return { kind: "success", output: { id: request.input.id, version: request.input.version, source: "agent" },
            summary: `Loaded skill ${request.input.id}` };
    }
}
