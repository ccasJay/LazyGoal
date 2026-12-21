import {
    createRuntimeFeedback,
    MODEL_OUTPUT_TRUNCATED,
    ModelStageFeedbackError,
    modelOutputTruncationIssueCode,
    type RuntimeFeedback,
    type RuntimeFeedbackOrigin,
    type RuntimeFeedbackStage,
    type RuntimeOutputTruncationKind,
} from "../../runtime/src/runtime-feedback";
import type { Goal } from "../../runtime/src/domain";
import { ModelOutputTruncatedError } from "../../llm-core/src/index";
import { LLMResponseProtocolError } from "../../model-response/src/index";

/**
 * 将 Agent 的结构化解析异常转换成不含响应正文的 Runtime 阶段反馈。
 * @remarks 期望类型只从 Contract 的固定诊断白名单映射；未知诊断使用通用提示，不回传原始错误正文。
 */
export function toModelStageFeedback(
    error: unknown,
    input: { readonly goal: Goal; readonly executionUnitId?: string },
    stage: RuntimeFeedbackStage,
): unknown {
    if (error instanceof ModelOutputTruncatedError) {
        const feedback = createRuntimeFeedback({
            goalId: input.goal.id,
            runId: input.goal.state.run.id,
            executionUnitId: input.executionUnitId ?? "unbound",
            stepOrdinal: input.goal.state.run.stepCount + 1,
            stage,
            origin: "response_parse",
            code: MODEL_OUTPUT_TRUNCATED,
            attempt: 1,
            issues: [{
                code: modelOutputTruncationIssueCode(error.outputKind),
                path: [],
                message: stage === "think"
                    ? "The previous response reached the output limit before a complete Think result was applied."
                    : "The previous response reached the output limit before any decision or tool call from it was applied.",
            }],
            constraints: [
                stage === "think"
                    ? "Continue from the already committed results. Produce one concise, complete Think result without tool calls."
                    : "Continue from the already committed results. Produce just one small, complete next decision or authorized tool call.",
                truncationRecoveryConstraint(error.outputKind),
                stage === "think"
                    ? "Keep the requested Think goal; do not continue the unfinished response or include Tool calls."
                    : "Do not continue the unfinished response or repeat any earlier completed action. Split large work across later steps.",
            ],
        });
        return new ModelStageFeedbackError(
            feedback,
            `${stage === "think" ? "Think" : "Decide"} response reached the output limit`,
            error,
            undefined,
            error.modelCallId,
            error.usage?.outputTokens,
        );
    }
    if (!(error instanceof LLMResponseProtocolError)) return error;

    const issues = error.issues?.slice(0, 8).map((issue) => ({
        code: issue.code,
        path: issue.path.includes("memoryPatch") && (error.toolCallShape === undefined || error.toolCallShape.allowedFields.includes("memoryPatch"))
            ? ["result", ...issue.path.slice(issue.path.indexOf("memoryPatch"))]
            : issue.path,
        message: (issue.code === "invalid_literal" || issue.code === "invalid_enum_value") && issue.expectedValues?.length
            ? `Use exactly ${issue.expectedValues.map(value => JSON.stringify(value)).join(" or ")} as JSON at this path; preserve its JSON type.`
            : safeIssueMessage(issue.code, issue.message),
    })) ?? [{
        code: error.code,
        path: [],
        message: safeStageMessage(stage),
    }];
    const origin = stage === "decide" && issues.length > 0 && issues.every(issue => issue.path.includes("memoryPatch"))
        ? "memory_patch" : stage === "decide" && issues.some((issue) =>
        issue.path.some((part, index) => part === "action" && issue.path[index + 1] === "input")
        || issue.path[0] === "arguments",
    ) ? "tool_input" : classifyOrigin(issues.map((issue) => issue.code), stage);
    const feedback: RuntimeFeedback = createRuntimeFeedback({
        goalId: input.goal.id,
        runId: input.goal.state.run.id,
        executionUnitId: input.executionUnitId ?? "unbound",
        stepOrdinal: input.goal.state.run.stepCount + 1,
        stage,
        origin,
        code: error.code,
        attempt: 1,
        issues,
        constraints: [
            "Follow the response schema and rules already included in this request.",
            ...(error.toolCallShape === undefined ? [] : [
                `Failed declared tool: ${error.toolCallShape.toolId}. Regenerate complete arguments using its current schema.`,
                `Provided fields: ${safeFields(error.toolCallShape.providedFields)}.`,
                `Allowed fields: ${safeFields(error.toolCallShape.allowedFields)}.`,
                `Required fields: ${safeFields(error.toolCallShape.requiredFields)}.`,
            ]),
            ...(stage === "decide" ? [
                "Correct the invalid call and continue the original task, or choose a more suitable authorized Tool. A validation failure does not complete the task; gather missing evidence before completing.",
            ] : []),
            ...(stage === "think" ? ["Keep the requested Think goal; provide non-empty text and no Tool call."] : []),
        ],
    });
    return new ModelStageFeedbackError(feedback, `${stage} output failed validation`, error);
}

function truncationRecoveryConstraint(kind: RuntimeOutputTruncationKind | undefined): string {
    switch (kind) {
        case "tool_arguments":
            return "Tool arguments were cut off. Make one local edit or send one independently usable part.";
        case "reasoning_only":
            return "Reasoning reached the output limit. Produce one minimal complete action without changing the model or reasoning effort, and omit long explanations.";
        case "visible_text":
            return "Visible text reached the output limit. Discard the partial text and produce one minimal complete action or authorized tool call using only committed results.";
        default:
            return "The output limit was reached without a confirmed output kind. Do not repeat the same response; reduce scope to one minimal complete action using only committed results.";
    }
}

function classifyOrigin(codes: readonly string[], stage: RuntimeFeedbackStage): RuntimeFeedbackOrigin {
    if (stage === "think" || codes.some(code => code === "missing_tool_call" || code === "multiple_tool_calls")) return "output_contract";
    if (codes.some((code) => code.includes("tool") || code.includes("argument"))) return "tool_input";
    if (codes.some((code) => code.includes("evidence"))) return "completion_evidence";
    if (codes.some((code) => code.includes("invalid_json"))
        || codes.includes("empty_response")
        || codes.includes("malformed_code_fence")) {
        return "response_parse";
    }
    if (codes.some((code) => code.includes("semantic")
        || code.includes("invalid_value")
        || code === "blank_string"
        || code === "invalid_sequence_range"
        || code === "empty_update"
        || code === "invalid_evidence_reference")) return "decision_semantics";
    return "output_contract";
}

function safeIssueMessage(code: string, diagnosticMessage?: string): string {
    switch (code) {
        case "missing_tool_call": return "Call exactly one declared tool using its parameter schema. Do not return a text JSON decision.";
        case "multiple_tool_calls": return "Return exactly one declared tool call, not multiple calls.";
        case "missing_field": return "Supply this required field using the current schema.";
        case "extra_field": {
            if (diagnosticMessage && diagnosticMessage.includes("Unauthorized or unknown tool call")) {
                const match = diagnosticMessage.match(/tool call: "([^"]+)"/i);
                return match
                    ? `Tool call "${match[1]}" is not declared or not authorized in the current state. Call one of the currently declared tools instead.`
                    : "Tool call is not declared or not authorized in the current state. Call one of the currently declared tools instead.";
            }
            return "Remove this field; the current schema does not allow it.";
        }
        case "string_min_length": return "Use a non-blank string at this path.";
        case "string_max_length": return "Shorten the string at this path to the allowed length.";
        case "number_minimum": return "Use a number at or above the allowed minimum at this path.";
        case "number_maximum": return "Use a number at or below the allowed maximum at this path.";
        case "array_min_items": return "Add items at this path until the array reaches the allowed minimum count.";
        case "array_max_items": return "Remove items at this path until the array reaches the allowed maximum count.";
        case "not_json": return "Send JSON data at this path; do not send class instances, functions, or cyclic values.";
        case "invalid_type": {
            switch (diagnosticMessage) {
                case "Expected an array": return "Use a JSON array at this path, with element types matching the current schema.";
                case "Expected a finite number": return "Use a finite JSON number at this path.";
                case "Expected a JSON object": return "Use a JSON object at this path, following the current schema.";
                case "Expected a string": return "Use a JSON string at this path.";
                case "Expected a boolean": return "Use a JSON boolean at this path.";
                case "Expected null": return "Use JSON null at this path.";
            }
            return "Use the type required by the current schema at this path.";
        }
        case "invalid_literal":
        case "invalid_enum_value":
        case "unknown_discriminator": return "Use a value declared by the current schema at this path.";
        case "union_no_match": return "Use an allowed shape at this path; use JSON null only where the schema allows it, never a string sentinel.";
    }
    if (code.toLowerCase().includes("invalid_json")) {
        return "Return valid JSON matching the active response contract.";
    }
    if (code === "empty_response" || code === "malformed_code_fence") {
        return "Return a non-empty JSON response without surrounding prose or malformed code fences.";
    }
    if (code.toLowerCase().includes("tool") || code.toLowerCase().includes("argument")) {
        return "Tool arguments must match the schema and description supplied in this request.";
    }
    if (code.toLowerCase().includes("evidence")) {
        return "Use only evidence sequence numbers listed in the current request.";
    }
    return "The value at this path does not satisfy the active response contract; return a valid value.";
}

function safeStageMessage(stage: RuntimeFeedbackStage): string {
    return stage === "think"
        ? "Return non-empty Think text without Tool calls."
        : "Return one response that satisfies the active response contract.";
}

function safeFields(fields: readonly string[]): string {
    const safe = fields.filter(field => /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(field));
    return safe.slice(0, 8).join(", ") + (safe.length > 8 ? " (partial list; follow the full schema)" : "");
}
