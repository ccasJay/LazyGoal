import type { ModelInferenceView } from "../../model-view/src/index";
import { DynamicSectionRegistry } from "../../prompt-renderer/src/index";

/**
 * 默认 Bundle v1 使用的动态 section。
 *
 * @remarks
 * 具体状态只出现在注册定义中；注册表与渲染入口按定义遍历，不依赖这五个 ID。
 *
 * @example
 * ```ts
 * const registry = createDefaultDynamicSectionRegistry();
 * ```
 */
export function createDefaultDynamicSectionRegistry(): DynamicSectionRegistry {
    return new DynamicSectionRegistry([
        {
            id: "run_mode",
            order: 10,
            source: "Goal.intent + RunState.currentStage",
            role: "user",
            templateId: "run-mode@1",
            project: (view) => ({
                intent: view.workingContext.intent,
                checkpointRequired: view.contextEpoch.control.status === "checkpoint_required",
                allowedSystemTools: getAllowedSystemToolIds(view),
                stageStatus: view.workingContext.execution.currentStage?.status ?? "none",
                ...(view.workingContext.execution.runPurpose === "spec"
                    ? { runPurpose: "spec" as const }
                    : {}),
            }),
        },
        {
            id: "goal_plan",
            order: 30,
            source: "GoalState.goalPlan",
            role: "user",
            templateId: "goal-plan@1",
            project: (view) => ({
                ...(view.dynamicContext.goalPlan === undefined ? {} : { goalPlan: view.dynamicContext.goalPlan }),
            }),
        },
        {
            id: "authorized_tools",
            order: 40,
            source: "Runtime.authorizedTools",
            role: "user",
            templateId: "authorized-tools@1",
            project: (view) => {
                if (view.contextEpoch.control.status === "checkpoint_required") return undefined;
                const { authorizedTools: exposedTools, unexposedToolCount = 0 } = view.dynamicContext;
                return view.prompt.stage === "decide"
                    ? { exposedTools, authorizedCount: exposedTools.length + unexposedToolCount }
                    : { exposedTools };
            },
        },
        {
            id: "working_memory",
            order: 50,
            source: "WorkingMemory",
            role: "user",
            templateId: "working-memory@1",
            project: (view) => view.workingMemory,
        },
        {
            id: "goal_context_navigation",
            order: 60,
            source: "GoalContextNavigation",
            role: "user",
            templateId: "goal-context-navigation@1",
            project: (view) => view.dynamicContext.goalContextNavigation,
        },
    ]);
}

function getAllowedSystemToolIds(view: ModelInferenceView): readonly string[] {
    if (view.contextEpoch.control.status === "checkpoint_required") {
        return ["system_context_checkpoint"];
    }
    if (view.workingContext.execution.runPurpose === "spec") {
        return [
            "system_submit_spec",
            "system_fail_goal",
            "system_context_lookup",
            "ask_user",
            "system_find_tools",
        ];
    }

    return [
        "system_wait_for_input",
        "system_fail_goal",
        "system_context_lookup",
        "ask_user",
        "system_find_tools",
        ...(view.workingContext.execution.currentStage?.status === "executing"
            ? ["system_revise_run_stage", "system_complete_run_stage"]
            : ["system_start_run_stage"]),
        "system_update_goal_plan",
    ];
}
