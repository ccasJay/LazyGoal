import type { BoundTool, ToolExecutionRequest, ToolObservation } from "../../tool-core/src/index";
import { delegateGoalInputBinding } from "./generated/delegate-goal/binding";
import type { DelegateGoalInput } from "./delegate-goal-input";

/**
 * 验证明确的委派请求。工具只生成提案，实际工作区和队列由宿主在父 Run 提交后建立。
 * @example
 * const tool = new DelegateGoalTool();
 */
export class DelegateGoalTool implements BoundTool<DelegateGoalInput> {
    readonly definition = {
        id: "delegate_goal",
        description: "Delegate one project task to a separate worker and yield this turn. The worker result will be returned for your summary.",
        inputBinding: delegateGoalInputBinding,
        isReadOnly: false,
    };
    readonly replayPolicy = "safe" as const;

    validate() { return { ok: true as const }; }

    async execute({ input }: ToolExecutionRequest<DelegateGoalInput>): Promise<ToolObservation> {
        const task = input.task.trim();
        return task.length === 0
            ? { kind: "failure", code: "INVALID_DELEGATION", message: "Provide a non-empty worker task.", retryable: false }
            : { kind: "success", output: { task }, summary: "Worker task proposed." };
    }
}
