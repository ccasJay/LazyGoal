import { throwIfAborted, type ExecutionControl } from "../../execution-control/src/index";
import type { BoundTool, BoundToolDefinition, ToolExecutionContext, ToolExecutionRequest, ToolObservation, ToolValidationResult } from "../../tool-core/src/index";
import { readArchitectureInputBinding } from "./generated/read-architecture/binding";
import type { ReadArchitectureInput } from "./read-architecture-input";

export const READ_ARCHITECTURE_TOOL_ID = "read_architecture";

/** 宿主为当前执行身份提供只读分析；工具注册层不拥有源码和工作区权限。 */
export type ReadArchitecture = (context: ToolExecutionContext, input: ReadArchitectureInput, control?: ExecutionControl) => Promise<ToolObservation>;

/**
 * 通过工具发现按需读取有界架构证据。没有宿主绑定时不可用。
 * @example
 * const tool = new ReadArchitectureTool(readForAuthorizedGoal);
 */
export class ReadArchitectureTool implements BoundTool<ReadArchitectureInput> {
    readonly definition: BoundToolDefinition<ReadArchitectureInput> = {
        id: READ_ARCHITECTURE_TOOL_ID,
        description: "Read a bounded view of the current Goal's indexed architecture. Use overview for component IDs, node for incoming and outgoing static dependencies, or edge for a directed connection's file evidence. This is not a runtime call graph.",
        discoveryAliases: ["read architecture", "inspect architecture", "architecture graph", "dependency graph",
            "读取架构", "查看架构", "架构图", "查询依赖", "依赖图"],
        inputBinding: readArchitectureInputBinding,
        isReadOnly: true,
    };
    readonly replayPolicy = "safe" as const;

    constructor(private readonly read?: ReadArchitecture) {}

    /** 拒绝无关目标字段和非规范身份；不将工具参数解释为磁盘路径。 */
    validate({ view, target, destination }: ReadArchitectureInput): ToolValidationResult {
        if (view === "overview" ? target === undefined && destination === undefined
            : target !== undefined && validTarget(target) && (view === "node" ? destination === undefined
                : destination !== undefined && validTarget(destination) && target !== destination)) return { ok: true };
        const message = "Use no targets for overview, one canonical target for node, or two different canonical targets for edge.";
        return { ok: false, error: { code: "INVALID_TOOL_INPUT", message,
            issues: [{ code: "invalid_semantics", path: ["target"], message }] } };
    }

    /** 查询执行者真正持有的 Goal，空上下文和未装配读取端口都拒绝。 */
    async execute(request: ToolExecutionRequest<ReadArchitectureInput>, control?: ExecutionControl): Promise<ToolObservation> {
        throwIfAborted(control);
        if (!request.context || !this.read) return {
            kind: "failure", code: "ARCHITECTURE_UNAVAILABLE", retryable: false,
            message: "Architecture evidence is not available in this execution scope.",
        };
        try { return await this.read(request.context, request.input, control); }
        finally { throwIfAborted(control); }
    }
}

function validTarget(target: string) {
    return target.trim() === target && !/[\\\p{Cc}]/u.test(target) && !/^[A-Za-z]:/u.test(target)
        && target.split("/").every(segment => segment.length > 0 && segment !== "." && segment !== "..");
}
