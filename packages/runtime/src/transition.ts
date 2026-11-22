import type {
    AgentDecision,
    Observation,
    PendingAction,
    RunInput,
    RunState,
    TransitionResult,
} from "./domain";
import { isContextLookupRequest } from "./context-retrieval";
import type { ContextLookupRequest } from "./context-retrieval";
import { computeActionRecoveryRef, resolveActionRecoveryRef } from "./action-approval";

type TerminalDecision = Exclude<
    AgentDecision,
    { readonly kind: "tool_call" }
        | { readonly kind: "context_lookup" }
        | { readonly kind: "context_checkpoint" }
        | { readonly kind: "goal_plan_update" }
>;

type ActionObservation = Exclude<
    Observation,
    { readonly kind: "rejected" }
>;

function hasText(value: string): boolean {
    return value.trim().length > 0;
}

function clearPendingAction(
    state: RunState,
): Omit<RunState, "pendingAction"> {
    const { pendingAction: _pendingAction, ...stateWithoutPendingAction } = state;
    return stateWithoutPendingAction;
}

function clearPendingInteraction(
    state: RunState,
): Omit<RunState, "pendingInteraction"> {
    const { pendingInteraction: _pendingInteraction, ...stateWithoutPendingInteraction } = state;
    return stateWithoutPendingInteraction;
}

function clearPendingThink(
    state: RunState,
): Omit<RunState, "pendingThink" | "pendingModelRepair"> {
    const {
        pendingThink: _pendingThink,
        pendingModelRepair: _pendingModelRepair,
        ...stateWithoutPendingThink
    } = state;
    return stateWithoutPendingThink;
}

function clearAllPending(
    state: RunState,
): Omit<RunState, "pendingAction" | "pendingInteraction" | "pendingThink" | "pendingModelRepair" | "pendingProgram"> {
    const {
        pendingProgram: _pendingProgram,
        pendingAction: _pendingAction,
        pendingInteraction: _pendingInteraction,
        pendingThink: _pendingThink,
        pendingModelRepair: _pendingModelRepair,
        ...rest
    } = state;
    return rest;
}

function invalidTransition(
    currentState: RunState,
    input: RunInput,
    reason?: string,
): TransitionResult {
    return {
        ok: false,
        state: currentState,
        error: {
            code: "INVALID_TRANSITION",
            message: reason
                ?? `Cannot apply "${input.kind}" while run is "${currentState.status}"`,
        },
    };
}

function isTerminalDecision(
    decision: AgentDecision,
): decision is TerminalDecision {
    return (
        decision.kind === "complete"
        || decision.kind === "wait"
        || decision.kind === "fail"
    );
}

function isActionObservation(
    observation: Observation,
): observation is ActionObservation {
    return observation.kind === "success" || observation.kind === "failure";
}

function completeAction(
    currentState: RunState,
    action: PendingAction["action"],
    observation: Observation,
): RunState {
    return {
        ...clearPendingThink(clearPendingAction(currentState)),
        status: "running",
        stepCount: currentState.stepCount + 1,
        lastStep: {
            kind: "action",
            action,
            observation,
        },
    };
}

/**
 * 纯函数式推进一个 Run 状态。
 *
 * @remarks
 * 函数不会修改传入状态。Action 的 `stage_action` 只保存 pendingAction，不增加
 * Step；`recover_action` 只将 approved Action 转为
 * `outcome_unknown` waiting；`observe_action`、`reject_action`、Context Lookup、工具发现
 * 和非 Tool `decision` 完成一个 Step；工具发现还会累积 Run 可见 ID。Plan Mode 的 `plan_update` 也完成一个保持
 * running 的 Step。`execution_error` 进入 failed 且不增加 Step，
 * 如果已有 pendingAction，会将其标记为 `outcome_unknown`。
 *
 * 合法转换返回新状态；非法转换返回原对象和 `INVALID_TRANSITION`，由上层
 * 决定是否把它视为业务失败或不变量错误。函数不执行 I/O、Tool 或自发循环。
 *
 * @param currentState - 当前已知 Run 状态。
 * @param input - 本次需要应用的状态转换输入。
 * @returns 成功后的新状态，或包含原状态的非法转换结果。
 */
export function transition(
    currentState: RunState,
    input: RunInput,
): TransitionResult {
    switch (currentState.status) {
        // created 状态只接受启动或取消，不处理 step 与恢复输入。
        case "created":
            // 启动 Run：进入 running，但尚未执行 step，因此计数不变。
            if (input.kind === "start") {
                return {
                    ok: true,
                    state: {
                        ...currentState,
                        status: "running",
                    },
                };
            }

            // 创建后直接取消：进入 cancelled，且不消费 Step。
            if (input.kind === "cancel") {
                return {
                    ok: true,
                    state: {
                        ...clearAllPending(currentState),
                        status: "cancelled",
                    },
                };
            }
            break;

        // running 状态接受 Action、恢复、决策或外部取消。
        case "running":
            if (input.kind === "recover_action") {
                const pendingAction = currentState.pendingAction;

                if (
                    pendingAction === undefined
                    || pendingAction.status !== "approved"
                ) {
                    return invalidTransition(
                        currentState,
                        input,
                        "recover_action requires an approved pendingAction",
                    );
                }

                if (!hasText(input.actionId)) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Recovery requires a non-empty actionId",
                    );
                }

                if (pendingAction.action.actionId !== input.actionId) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Recovered actionId does not match pendingAction",
                    );
                }

                return {
                    ok: true,
                    state: {
                        ...currentState,
                        status: "waiting",
                        pendingAction: {
                            action: pendingAction.action,
                            status: "outcome_unknown",
                            ...(pendingAction.executionUnitId === undefined ? {} : { executionUnitId: pendingAction.executionUnitId }),
                            ...(pendingAction.attemptsStarted === undefined ? {} : { attemptsStarted: pendingAction.attemptsStarted }),
                            ...(pendingAction.approvalKind === undefined ? {} : { approvalKind: pendingAction.approvalKind }),
                            ...(pendingAction.effectiveSandboxScope === undefined ? {} : { effectiveSandboxScope: pendingAction.effectiveSandboxScope }),
                            ...(pendingAction.executionVersion === undefined ? {} : { executionVersion: pendingAction.executionVersion }),
                            recoveryRef: computeActionRecoveryRef(
                                pendingAction.action.actionId,
                                pendingAction.attemptsStarted ?? 1,
                            ),
                        },
                    },
                };
            }

            if (input.kind === "stage_action") {
                if (currentState.pendingAction !== undefined || currentState.pendingInteraction !== undefined) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Cannot stage an Action while an Action or interaction is pending",
                    );
                }

                if (
                    !hasText(input.action.actionId)
                    || !hasText(input.action.toolId)
                ) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Action staging requires non-empty actionId and toolId",
                    );
                }

                if (input.executionUnitId !== undefined && !hasText(input.executionUnitId)) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Action staging requires a non-empty executionUnitId",
                    );
                }

                const status = input.status ?? "approved";

                if (
                    status !== "approved"
                    && status !== "awaiting_approval"
                ) {
                    return invalidTransition(
                        currentState,
                        input,
                        `Unsupported staged Action status "${String(status)}"`,
                    );
                }

                return {
                    ok: true,
                    state: {
                        ...clearPendingThink(currentState),
                        status: status === "awaiting_approval"
                            ? "waiting"
                            : "running",
                        pendingAction: {
                            action: input.action,
                            status,
                            ...(input.executionUnitId === undefined ? {} : { executionUnitId: input.executionUnitId }),
                            ...(input.approvalKind === undefined ? {} : { approvalKind: input.approvalKind }),
                            ...(input.effectiveSandboxScope === undefined ? {} : { effectiveSandboxScope: input.effectiveSandboxScope }),
                        },
                    },
                };
            }

            if (input.kind === "stage_interaction") {
                if (currentState.pendingAction !== undefined || currentState.pendingInteraction !== undefined) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Cannot stage an interaction while an Action or interaction is pending",
                    );
                }

                if (input.interaction.kind === "ask_user") {
                    if (!hasText(input.interaction.requestId)) {
                        return invalidTransition(
                            currentState,
                            input,
                            "ask_user interaction requires a non-empty requestId",
                        );
                    }
                    if (input.interaction.questions.length === 0) {
                        return invalidTransition(
                            currentState,
                            input,
                            "ask_user interaction requires at least one question",
                        );
                    }
                } else if (input.interaction.kind === "task_approval") {
                    if (!hasText(input.interaction.proposal.objective)) {
                        return invalidTransition(
                            currentState,
                            input,
                            "task_approval interaction requires a non-empty task objective",
                        );
                    }
                    if (!hasText(input.interaction.approvalRequest)) {
                        return invalidTransition(
                            currentState,
                            input,
                            "task_approval interaction requires a non-empty approvalRequest",
                        );
                    }
                } else {
                    if (!hasText(input.interaction.requestId)) {
                        return invalidTransition(
                            currentState,
                            input,
                            "plan_route_approval interaction requires a non-empty requestId",
                        );
                    }
                    if (!hasText(input.interaction.approvalRequest) || !hasText(input.interaction.reason)) {
                        return invalidTransition(
                            currentState,
                            input,
                            "plan_route_approval interaction requires a non-empty approvalRequest and reason",
                        );
                    }
                    if (!Number.isSafeInteger(input.interaction.baseRevision) || input.interaction.baseRevision < 1) {
                        return invalidTransition(
                            currentState,
                            input,
                            "plan_route_approval interaction requires a positive baseRevision",
                        );
                    }
                    if (input.interaction.candidate.stages.length === 0) {
                        return invalidTransition(
                            currentState,
                            input,
                            "plan_route_approval interaction requires at least one candidate stage",
                        );
                    }
                }

                return {
                    ok: true,
                    state: {
                        ...clearPendingThink(currentState),
                        status: "waiting",
                        pendingInteraction: input.interaction,
                    },
                };
            }

            if (input.kind === "observe_action") {
                const pendingAction = currentState.pendingAction;

                if (pendingAction === undefined) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Cannot observe an Action without a pendingAction",
                    );
                }

                if (pendingAction.action.actionId !== input.actionId) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Observation actionId does not match pendingAction",
                    );
                }

                if (pendingAction.status !== "approved") {
                    return invalidTransition(
                        currentState,
                        input,
                        "Only an approved pendingAction can receive an Observation",
                    );
                }

                if (!isActionObservation(input.observation)) {
                    return invalidTransition(
                        currentState,
                        input,
                        "observe_action cannot carry a rejected Observation",
                    );
                }

                return {
                    ok: true,
                    state: completeAction(
                        currentState,
                        pendingAction.action,
                        input.observation,
                    ),
                };
            }

            if (input.kind === "reject_action") {
                return invalidTransition(
                    currentState,
                    input,
                    "reject_action requires a waiting Action approval",
                );
            }

            if (input.kind === "decision") {
                if (currentState.pendingAction !== undefined || currentState.pendingInteraction !== undefined) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Cannot apply a terminal decision while an Action or interaction is pending",
                    );
                }

                if (!isTerminalDecision(input.decision)) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Decision requires a terminal kind",
                    );
                }

                const status = input.decision.kind === "wait"
                    ? "waiting"
                    : input.decision.kind === "complete"
                        ? "completed"
                        : "failed";

                return {
                    ok: true,
                    state: {
                        ...clearPendingThink(currentState),
                        status,
                        stepCount: currentState.stepCount + 1,
                        ...(input.stage !== undefined ? { currentStage: input.stage } : {}),
                        lastStep: {
                            kind: "decision",
                            result: input.decision,
                        },
                    },
                };
            }
            if (input.kind === "stage_update") {
                if (currentState.pendingAction !== undefined || currentState.pendingInteraction !== undefined) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Cannot apply a stage update while an Action or interaction is pending",
                    );
                }

                return {
                    ok: true,
                    state: {
                        ...clearPendingThink(currentState),
                        status: "running",
                        stepCount: currentState.stepCount + 1,
                        currentStage: input.stage,
                        lastStep: {
                            kind: "decision",
                            result: input.decision,
                        },
                    },
                };
            }

            if (input.kind === "stage_settle") {
                if (currentState.pendingAction !== undefined || currentState.pendingInteraction !== undefined) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Cannot apply a stage settlement while an Action or interaction is pending",
                    );
                }

                return {
                    ok: true,
                    state: {
                        ...clearPendingThink(currentState),
                        status: "running",
                        stepCount: currentState.stepCount + 1,
                        currentStage: input.stage,
                        lastStep: {
                            kind: "decision",
                            result: input.decision,
                        },
                    },
                };
            }

            if (input.kind === "plan_update") {
                if (currentState.pendingAction !== undefined || currentState.pendingInteraction !== undefined) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Cannot apply a GoalPlan update while an Action or interaction is pending",
                    );
                }

                return {
                    ok: true,
                    state: {
                        ...clearPendingThink(currentState),
                        status: "running",
                        stepCount: currentState.stepCount + 1,
                        lastStep: {
                            kind: "decision",
                            result: input.decision,
                        },
                    },
                };
            }

            if (input.kind === "context_lookup") {
                if (currentState.pendingAction !== undefined || currentState.pendingInteraction !== undefined) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Cannot apply a Context Lookup while an Action or interaction is pending",
                    );
                }

                if (!isContextLookupRequest(input.request)) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Context Lookup request is invalid",
                    );
                }

                return {
                    ok: true,
                    state: {
                        ...clearPendingThink(currentState),
                        status: "running",
                        stepCount: currentState.stepCount + 1,
                        lastStep: {
                            kind: "decision",
                            result: input.request,
                        },
                    },
                };
            }

            if (input.kind === "tool_discovery") {
                if (currentState.pendingAction !== undefined || currentState.pendingInteraction !== undefined) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Cannot discover tools while an Action or interaction is pending",
                    );
                }
                if (
                    input.decision.kind !== "tool_discovery"
                    || !hasText(input.decision.query)
                    || input.decision.query.length > 512
                    || input.matchedToolIds.some((id) => !hasText(id))
                ) {
                    return invalidTransition(currentState, input, "Tool Discovery request is invalid");
                }

                const exposedToolIds = [...currentState.exposedToolIds];
                const exposed = new Set(exposedToolIds);
                for (const id of input.matchedToolIds) {
                    if (!exposed.has(id)) {
                        exposed.add(id);
                        exposedToolIds.push(id);
                    }
                }

                return {
                    ok: true,
                    state: {
                        ...clearPendingThink(currentState),
                        status: "running",
                        stepCount: currentState.stepCount + 1,
                        exposedToolIds,
                        lastStep: {
                            kind: "decision",
                            result: input.decision,
                        },
                    },
                };
            }

            if (input.kind === "execution_error") {
                if (!hasText(input.message)) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Execution failure requires a non-empty message",
                    );
                }

                const pendingAction = currentState.pendingAction;

                if (
                    pendingAction !== undefined
                    && pendingAction.status !== "approved"
                ) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Only an approved pendingAction can become outcome_unknown",
                    );
                }

                const interrupted = clearPendingThink(clearPendingInteraction(currentState));
                const { pendingProgram: _pendingProgram, ...failedState } = interrupted;
                return {
                    ok: true,
                    state: {
                        ...failedState,
                        status: "failed",
                        ...(pendingAction === undefined
                            ? {}
                            : {
                                pendingAction: {
                                    action: pendingAction.action,
                                    status: "outcome_unknown" as const,
                                    ...(pendingAction.executionUnitId === undefined ? {} : { executionUnitId: pendingAction.executionUnitId }),
                                    ...(pendingAction.attemptsStarted === undefined ? {} : { attemptsStarted: pendingAction.attemptsStarted }),
                                    ...(pendingAction.approvalKind === undefined ? {} : { approvalKind: pendingAction.approvalKind }),
                                    ...(pendingAction.effectiveSandboxScope === undefined ? {} : { effectiveSandboxScope: pendingAction.effectiveSandboxScope }),
                                    ...(pendingAction.executionVersion === undefined ? {} : { executionVersion: pendingAction.executionVersion }),
                                    recoveryRef: computeActionRecoveryRef(
                                        pendingAction.action.actionId,
                                        pendingAction.attemptsStarted ?? 1,
                                    ),
                                },
                            }),
                        stopReason: {
                            kind: "execution_error",
                            code: input.code,
                            message: input.message,
                        },
                    },
                };
            }

            if (input.kind === "tool_outcome_unknown") {
                const pendingAction = currentState.pendingAction;
                if (pendingAction?.status !== "approved" || pendingAction.action.actionId !== input.actionId) {
                    return invalidTransition(currentState, input, "Unknown Tool outcome must match an approved pendingAction");
                }
                return {
                    ok: true,
                    state: {
                        ...clearPendingThink(clearPendingInteraction(currentState)),
                        status: "waiting",
                        pendingAction: {
                            action: pendingAction.action,
                            status: "outcome_unknown",
                            ...(pendingAction.executionUnitId === undefined ? {} : { executionUnitId: pendingAction.executionUnitId }),
                            ...(pendingAction.attemptsStarted === undefined ? {} : { attemptsStarted: pendingAction.attemptsStarted }),
                            ...(pendingAction.approvalKind === undefined ? {} : { approvalKind: pendingAction.approvalKind }),
                            ...(pendingAction.effectiveSandboxScope === undefined ? {} : { effectiveSandboxScope: pendingAction.effectiveSandboxScope }),
                            ...(pendingAction.executionVersion === undefined ? {} : { executionVersion: pendingAction.executionVersion }),
                            recoveryRef: computeActionRecoveryRef(
                                pendingAction.action.actionId,
                                pendingAction.attemptsStarted ?? 1,
                            ),
                        },
                    },
                };
            }

            // 运行期间取消：进入 cancelled，但不额外消费一次 step。
            if (input.kind === "cancel") {
                return {
                    ok: true,
                    state: {
                        ...clearAllPending(currentState),
                        status: "cancelled",
                    },
                };
            }
            break;

        // waiting 状态接受 Agent wait 的恢复、Action 审批/拒绝或取消。
        case "waiting":
            if (input.kind === "approve_action") {
                const pendingAction = currentState.pendingAction;

                if (
                    pendingAction === undefined
                    || pendingAction.status !== "awaiting_approval"
                ) {
                    return invalidTransition(
                        currentState,
                        input,
                        "approve_action requires a first-time approval pendingAction",
                    );
                }

                if (pendingAction.action.actionId !== input.actionId) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Approved actionId does not match pendingAction",
                    );
                }

                const approvalScope = input.approvalScope ?? "action";
                if (
                    (approvalScope === "action" && input.grantId !== undefined)
                    || (approvalScope !== "action" && input.grantId === undefined)
                ) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Action approval scope and Grant identity are inconsistent",
                    );
                }

                return {
                    ok: true,
                    state: {
                        ...currentState,
                        status: "running",
                        pendingAction: {
                            action: pendingAction.action,
                            status: "approved",
                            approvalScope,
                            ...(pendingAction.executionUnitId === undefined ? {} : { executionUnitId: pendingAction.executionUnitId }),
                            ...(input.grantId === undefined ? {} : { grantId: input.grantId }),
                            ...(input.approvalInputId === undefined ? {} : { approvalInputId: input.approvalInputId }),
                            ...(pendingAction.approvalKind === undefined ? {} : { approvalKind: pendingAction.approvalKind }),
                            ...(pendingAction.effectiveSandboxScope === undefined ? {} : { effectiveSandboxScope: pendingAction.effectiveSandboxScope }),
                        },
                    },
                };
            }

            if (input.kind === "approve_action_revision") {
                const pendingAction = currentState.pendingAction;

                if (
                    pendingAction === undefined
                    || pendingAction.status !== "awaiting_approval"
                ) {
                    return invalidTransition(
                        currentState,
                        input,
                        "approve_action_revision requires a first-time approval pendingAction",
                    );
                }

                if (pendingAction.action.actionId !== input.actionId) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Approved actionId does not match pendingAction",
                    );
                }

                if (input.executionVersion.original.actionId !== input.actionId
                    || input.executionVersion.original.toolId !== pendingAction.action.toolId) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Approved execution version does not match the pending Action identity",
                    );
                }

                const approvalScope = input.approvalScope ?? "action";
                if (
                    (approvalScope === "action" && input.grantId !== undefined)
                    || (approvalScope !== "action" && input.grantId === undefined)
                ) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Action approval scope and Grant identity are inconsistent",
                    );
                }

                return {
                    ok: true,
                    state: {
                        ...currentState,
                        status: "running",
                        pendingAction: {
                            action: pendingAction.action,
                            status: "approved",
                            approvalScope,
                            ...(pendingAction.executionUnitId === undefined ? {} : { executionUnitId: pendingAction.executionUnitId }),
                            ...(input.grantId === undefined ? {} : { grantId: input.grantId }),
                            ...(input.approvalInputId === undefined ? {} : { approvalInputId: input.approvalInputId }),
                            ...(input.approvalKind === undefined
                                ? (pendingAction.approvalKind === undefined ? {} : { approvalKind: pendingAction.approvalKind })
                                : { approvalKind: input.approvalKind }),
                            ...(input.effectiveSandboxScope === undefined
                                ? (pendingAction.effectiveSandboxScope === undefined ? {} : { effectiveSandboxScope: pendingAction.effectiveSandboxScope })
                                : { effectiveSandboxScope: input.effectiveSandboxScope }),
                            executionVersion: input.executionVersion,
                        },
                    },
                };
            }

            if (input.kind === "retry_unknown_action") {
                const pendingAction = currentState.pendingAction;

                if (pendingAction === undefined || pendingAction.status !== "outcome_unknown") {
                    return invalidTransition(
                        currentState,
                        input,
                        "retry_unknown_action requires an outcome_unknown pendingAction",
                    );
                }

                if (pendingAction.action.actionId !== input.actionId) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Retried actionId does not match pendingAction",
                    );
                }

                if (resolveActionRecoveryRef(pendingAction) !== input.recoveryRef) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Recovery reference does not match the current unknown outcome",
                    );
                }

                return {
                    ok: true,
                    state: {
                        ...currentState,
                        status: "running",
                        pendingAction: {
                            action: pendingAction.action,
                            status: "approved",
                            approvalScope: "action",
                            ...(pendingAction.executionUnitId === undefined ? {} : { executionUnitId: pendingAction.executionUnitId }),
                            ...(pendingAction.attemptsStarted === undefined ? {} : { attemptsStarted: pendingAction.attemptsStarted }),
                            ...(pendingAction.approvalKind === undefined ? {} : { approvalKind: pendingAction.approvalKind }),
                            ...(pendingAction.effectiveSandboxScope === undefined ? {} : { effectiveSandboxScope: pendingAction.effectiveSandboxScope }),
                            ...(pendingAction.executionVersion === undefined ? {} : { executionVersion: pendingAction.executionVersion }),
                        },
                    },
                };
            }

            if (input.kind === "decline_unknown_action_retry") {
                const pendingAction = currentState.pendingAction;

                if (pendingAction === undefined || pendingAction.status !== "outcome_unknown") {
                    return invalidTransition(
                        currentState,
                        input,
                        "decline_unknown_action_retry requires an outcome_unknown pendingAction",
                    );
                }

                if (pendingAction.action.actionId !== input.actionId) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Declined actionId does not match pendingAction",
                    );
                }

                if (resolveActionRecoveryRef(pendingAction) !== input.recoveryRef) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Recovery reference does not match the current unknown outcome",
                    );
                }

                if (!hasText(input.reason)) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Declining a retry requires a non-empty reason",
                    );
                }

                return {
                    ok: true,
                    state: currentState.pendingProgram === undefined
                        ? {
                            ...completeAction(
                                currentState,
                                pendingAction.action,
                                {
                                    kind: "failure",
                                    code: "REEXECUTION_DECLINED",
                                    message: input.reason,
                                    retryable: false,
                                },
                            ),
                        }
                        : {
                            ...clearPendingAction(currentState),
                            status: "running",
                            pendingProgram: {
                                ...currentState.pendingProgram,
                                nextCallIndex: currentState.pendingProgram.nextCallIndex + 1,
                            },
                        },
                };
            }

            if (input.kind === "reject_action") {
                const pendingAction = currentState.pendingAction;

                if (
                    pendingAction === undefined
                    || pendingAction.status !== "awaiting_approval"
                ) {
                    return invalidTransition(
                        currentState,
                        input,
                        "reject_action requires a first-time approval pendingAction",
                    );
                }

                if (pendingAction.action.actionId !== input.actionId) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Rejected actionId does not match pendingAction",
                    );
                }

                if (!hasText(input.reason)) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Action rejection requires a non-empty reason",
                    );
                }

                return {
                    ok: true,
                    state: currentState.pendingProgram === undefined
                        ? completeAction(
                            currentState,
                            pendingAction.action,
                            {
                                kind: "rejected",
                                reason: input.reason,
                            },
                        )
                        : {
                            ...clearPendingAction(currentState),
                            status: "running",
                            pendingProgram: {
                                ...currentState.pendingProgram,
                                nextCallIndex: currentState.pendingProgram.nextCallIndex + 1,
                            },
                        },
                };
            }

            if (input.kind === "resolve_interaction") {
                const pendingInteraction = currentState.pendingInteraction;

                if (pendingInteraction === undefined) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Cannot resolve interaction without a pendingInteraction",
                    );
                }

                if (pendingInteraction.kind !== input.interactionKind) {
                    return invalidTransition(
                        currentState,
                        input,
                        "Resolved interactionKind does not match pendingInteraction",
                    );
                }

                return {
                    ok: true,
                    state: {
                        ...clearPendingThink(clearPendingInteraction(currentState)),
                        status: "running",
                    },
                };
            }

            // 外部协调器解除 Agent wait 后恢复：回到 running，计数和最近结果不变。
            // 带 pendingAction 或 pendingInteraction 的审批/恢复/问答等待不能通过通用 resume 绕过。
            if (
                input.kind === "resume"
                && currentState.pendingAction === undefined
                && currentState.pendingInteraction === undefined
            ) {
                const nextState: RunState = {
                    ...currentState,
                    status: "running",
                };

                return {
                    ok: true,
                    state: nextState,
                };
            }

            // 等待期间取消：进入 cancelled，清除未完成 Action 与交互，且不消费 Step。
            if (input.kind === "cancel") {
                return {
                    ok: true,
                    state: {
                        ...clearAllPending(currentState),
                        status: "cancelled",
                    },
                };
            }
            break;
    }

    // 所有未匹配组合均为非法转换；返回原状态而不是抛出异常。
    return invalidTransition(currentState, input);
}
