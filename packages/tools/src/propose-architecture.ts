import { throwIfAborted, type ExecutionControl } from "../../execution-control/src/index";
import type { BoundTool, BoundToolDefinition, ToolExecutionContext, ToolExecutionRequest, ToolObservation, ToolValidationResult } from "../../tool-core/src/index";
import { proposeArchitectureInputBinding } from "./generated/propose-architecture/binding";
import type { ProposeArchitectureInput } from "./propose-architecture-input";

export const PROPOSE_ARCHITECTURE_TOOL_ID = "propose_architecture";

/** 由宿主验证组内成员、范围、证据版本，并根据真实依赖计算指标。 */
export type ProposeArchitecture = (context: ToolExecutionContext, input: ProposeArchitectureInput, control?: ExecutionControl) => Promise<ToolObservation>;

/**
 * 提交只读架构提案，供用户比较。工具不读写工作区以外的文件，也不改变源代码。
 * @example
 * const tool = new ProposeArchitectureTool(proposeForAuthorizedGoal);
 */
export class ProposeArchitectureTool implements BoundTool<ProposeArchitectureInput> {
    readonly definition: BoundToolDefinition<ProposeArchitectureInput> = {
        id: PROPOSE_ARCHITECTURE_TOOL_ID,
        description: "Publish a virtual architecture grouping for user review. First use read_architecture to get the latest revision and exact component IDs. Provide a title and layers from outermost to innermost. The scanner computes real dependencies; do not supply edges or edits.",
        discoveryAliases: ["architecture proposal", "propose architecture", "virtual layers", "架构提案", "虚拟分层", "提出架构分组"],
        inputBinding: proposeArchitectureInputBinding,
        isReadOnly: true,
    };
    readonly replayPolicy = "safe" as const;

    constructor(private readonly propose?: ProposeArchitecture) {}

    /** 约束提交大小；成员身份在真实扫描中验证，不将输入当作文件路径。 */
    validate(input: ProposeArchitectureInput): ToolValidationResult {
        if (Buffer.byteLength(JSON.stringify(input)) <= 10 * 1024
            && input.layers.reduce((n, layer) => n + layer.components.length, 0) <= 72) return { ok: true };
        const message = "Use at most 72 component identities and at most 10 KiB per proposal.";
        return { ok: false, error: { code: "INVALID_TOOL_INPUT", message,
            issues: [{ code: "invalid_semantics", path: ["layers"], message }] } };
    }

    /** 没有宿主能力或运行身份则不提交提案。 */
    async execute(request: ToolExecutionRequest<ProposeArchitectureInput>, control?: ExecutionControl): Promise<ToolObservation> {
        throwIfAborted(control);
        if (!request.context || !this.propose) return {
            kind: "failure", code: "ARCHITECTURE_UNAVAILABLE", retryable: false,
            message: "Architecture evidence is not available in this execution scope.",
        };
        try { return await this.propose(request.context, request.input, control); }
        finally { throwIfAborted(control); }
    }
}
