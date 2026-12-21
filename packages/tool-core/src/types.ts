import type { JsonValue } from "../../contracts/src/index";
import type {
    ContractBinding,
    ContractDiagnostic,
} from "../../contract-binding/src/index";
import type { ExecutionControl } from "../../execution-control/src/index";
import type { DerivedSandboxAccess, SandboxExecutionPlan } from "../../sandbox/src/index";

/**
 * 宿主按 Goal 和 Run 保存的文件写入证据。路径相对执行根；摘要指向核验过的 UTF-8 正文。
 *
 * @remarks
 * 单侧为 `null` 表示这一侧文件不存在。两侧摘要相同表示写回相同内容。
 * 无法核验时省略整条引用，不能用空文件代替。
 *
 * @example
 * ```ts
 * const created: FileChangeRef = { path: "main.ts", before: null, after: digest };
 * ```
 */
export type FileChangeRef = {
    readonly path: string;
    readonly before: string | null;
    readonly after: string | null;
};

/**
 * Tool 执行期接收到的可信上下文身份。
 *
 * @remarks
 * 包含当前推进的 Goal 与 Run 稳定标识，由 Runner 在受信任的调度边界构造并传递。
 * 进程管理与资源工具使用此上下文校验操作所属，严禁由模型输入指定。
 *
 * @example
 * ```ts
 * const context: ToolExecutionContext = {
 *   goalId: "goal-1",
 *   runId: "run-1",
 * };
 * ```
 */
export interface ToolExecutionContext {
    /** 当前执行所属的 Goal 唯一标识。 */
    readonly goalId: string;
    /** 当前执行所属的 Run 唯一标识。 */
    readonly runId: string;
    /** 仅将本次工具尝试已核实的写入引用交给 Runner；不向模型返回正文或摘要。 */
    readonly recordFileChange?: (ref: FileChangeRef) => void;
    /**
     * 声明本次写入无法产出完整核验引用；只用于观察覆盖判断，不影响工具执行或结算。
     *
     * @remarks
     * 写入采集入口未配置、拒绝记录、写前或写后核验失败时调用。Runner 据此将工作区增量
     * 标记为不完整，不会因此重试或回放已执行的工具。
     */
    readonly recordFileChangeUnavailable?: () => void;
}

/**
 * Tool 对外展示和输入校验所需的静态描述。
 *
 * @remarks
 * 注册时复制为稳定定义；发现别名只影响授权目录中的搜索，不改变
 * Profile 授权、模型调用结构或执行检查。
 *
 * @example
 * ```ts
 * const definition: BoundToolDefinition<ReadFileInput> = {
 *   id: "read_file",
 *   description: "读取工作区内的文本文件",
 *   inputBinding: readFileInputBinding,
 *   isReadOnly: true,
 * };
 * ```
 */
export interface ToolDefinition {
    /** 稳定的 Tool 标识，必须与 Profile 中的 `toolIds` 对应。 */
    readonly id: string;
    /** 面向 Agent 的用途说明。 */
    readonly description: string;
    /**
     * 供 Runtime 工具发现匹配的可选名称，不参与模型 Schema 或执行授权。
     *
     * @remarks
     * 别名只帮助找到已获 Profile 授权且已注册的 Tool；发现后仍须经过
     * 当前 Run 的暴露、Policy、审批和沙箱检查。
     */
    readonly discoveryAliases?: readonly string[];
    /**
     * 是否为只读工具。
     *
     * @remarks
     * `true` 表示实现者声明该工具不会修改工作区、配置或外部可变状态。此分类不授予
     * Profile 权限，也不改变授权结果；调用能否执行仍由 Profile、Tool Policy、Action 审批
     * 和沙箱规则决定。缺失声明按非只读处理。
     */
    readonly isReadOnly: boolean;
}

/**
 * 可注册 Tool 的输入绑定定义。
 *
 * @remarks
 * 在模型可见描述之外增加权威输入绑定。注册与 `prepare` 只通过该绑定读取模型或
 * 持久化输入；未知字段按 `strip` 策略移除并产生有界诊断。绑定身份、版本和 Schema
 * 同时供模型声明与远程 Worker 清单消费。
 *
 * @example
 * ```ts
 * const definition: BoundToolDefinition<ReadFileInput> = {
 *     id: "read_file",
 *     description: "读取工作区内的文本文件",
 *     inputBinding: readFileInputBinding,
 *     isReadOnly: true,
 * };
 * ```
 */
export interface BoundToolDefinition<Input = JsonValue> extends ToolDefinition {
    /** Tool 输入的权威 Schema、校验与读取边界。 */
    readonly inputBinding: ContractBinding<Input>;
}

/**
 * 类型擦除的绑定工具定义。
 *
 * @remarks
 * 模型投影、Runtime 调度与测试夹具只消费工具身份、说明、只读声明和输入绑定，
 * 不直接使用具体输入类型；具体工具执行仍保留自己的 `BoundToolDefinition<Input>`。
 *
 * @example
 * ```ts
 * const tools: readonly AnyBoundToolDefinition[] = [new ReadFileTool("/workspace").definition];
 * ```
 */
export type AnyBoundToolDefinition = BoundToolDefinition<any>;

/**
 * Tool 实际返回的成功或领域失败 Observation。
 *
 * @remarks
 * `success` 与 `failure` 是 Tool 本身执行产出的领域结果；
 * 策略或用户打断产生的 `rejected` 属于 Runtime 状态机，不在此联合中。
 *
 * @example
 * ```ts
 * const obs: ToolObservation = {
 *   kind: "success",
 *   output: "ok",
 *   summary: "执行成功",
 * };
 * ```
 */
export type ToolObservation =
    | {
        readonly kind: "success";
        readonly output: JsonValue;
        readonly summary: string;
    }
    | {
        readonly kind: "failure";
        readonly code: string;
        readonly message: string;
        readonly retryable: boolean;
        readonly details?: JsonValue;
    };

/**
 * Tool 流式执行过程中可观察的输出或最终结算。
 *
 * @example
 * ```ts
 * const event: ToolStreamEvent = {
 *   kind: "output",
 *   channel: "stdout",
 *   text: "chunk",
 * };
 * ```
 */
export type ToolStreamEvent =
    | {
        readonly kind: "output";
        readonly channel: "stdout" | "stderr";
        readonly text: string;
    }
    | {
        readonly kind: "completed";
        readonly observation: ToolObservation;
    };

/**
 * 一次 Tool 调用的执行请求。
 *
 * @example
 * ```ts
 * const request: ToolExecutionRequest = {
 *   actionId: "action-1",
 *   context: { goalId: "goal-1", runId: "run-1" },
 *   input: { path: "README.md" },
 * };
 * ```
 */
export interface ToolExecutionRequest<Input = JsonValue> {
    /** 当前 Action 生命周期的稳定标识。 */
    readonly actionId: string;
    /**
     * 可信的 Tool 执行上下文身份。
     *
     * @remarks
     * 仅由 Runner/Coordinator 从当前 Goal 与 Run 实例注入，在纯单元测试独立调用 Tool 实例时可选。
     */
    readonly context?: ToolExecutionContext;
    /** 已通过 Input Contract 与 Tool 语义校验的结构化输入。 */
    readonly input: Input;
    /** Runner 在执行期提供的受限沙箱执行计划（非持久化）。 */
    readonly plan?: SandboxExecutionPlan;
}

/**
 * 一项经过界限化且不包含原始输入的校验问题定位。
 *
 * @remarks
 * 来自绑定读取的问题直接使用 `@lazygoal/contracts` 的共享 issue 分类，本包不再翻译
 * 词汇；由 Tool 自身拥有的语义校验可以沿用自身的稳定码（如 `invalid_semantics`）。
 * `message` 不含字段值。
 *
 * @example
 * ```ts
 * const issue: ToolValidationIssue = {
 *   code: "invalid_type",
 *   path: ["path"],
 *   message: "Expected string, received number",
 * };
 * ```
 */
export interface ToolValidationIssue {
    readonly code: string;
    readonly path: readonly (string | number)[];
    readonly message: string;
}

/**
 * Tool 输入校验结果。
 *
 * @example
 * ```ts
 * const result: ToolValidationResult = { ok: true };
 * ```
 */
export type ToolValidationResult =
    | { readonly ok: true }
    | {
        readonly ok: false;
        readonly error: {
            readonly code: "INVALID_TOOL_INPUT";
            /** 可定位且不包含原始输入值的诊断，供同阶段模型纠错使用。 */
            readonly issues?: readonly ToolValidationIssue[];
            /** 稳定、非敏感的错误说明；不得拼入模型提供的原始字段值。 */
            readonly message: string;
        };
    };

/**
 * Runtime 可调用的 Tool 扩展点。
 *
 * @remarks
 * Tool 只负责描述输入、校验输入并执行一次调用，不读取或修改 GoalStore。
 * `replayPolicy` 是恢复时的声明：`safe` 允许 Runtime 在意图已持久化但结果未知
 * 时使用相同 `actionId` 重放，`manual` 必须等待用户决定。Tool 正常返回的
 * 文件不存在等领域问题应使用 `failure` Observation；仅当适配器确认基础设施错误
 * 可安全重试时才抛出 `TransientToolExecutionFailure`，未知异常不得标为可重试。
 *
 * @example
 * ```ts
 * const tool: Tool<EchoInput> = {
 *   definition: {
 *     id: "echo",
 *     description: "返回输入文本",
 *     inputBinding: echoInputBinding,
 *     isReadOnly: true,
 *   },
 *   replayPolicy: "safe",
 *   validate: (input) => input.message.trim() === ""
 *     ? { ok: false, error: { code: "INVALID_TOOL_INPUT", message: "message 不能为空" } }
 *     : { ok: true },
 *   async execute({ input }) {
 *     return { kind: "success", output: input.message, summary: "已返回输入" };
 *   },
 * };
 * ```
 */
export interface Tool<Input = JsonValue> {
    /** Tool 的稳定描述与权威输入绑定。 */
    readonly definition: BoundToolDefinition<Input>;
    /** 进程中断后对未完成 Action 的重放策略。 */
    readonly replayPolicy: "safe" | "manual";
    /** 允许在同一已提交批次内并发预读。仅限可安全重放、无副作用、无流式输出且互不依赖的只读操作。 */
    readonly parallelRead?: true;
    /**
     * 声明已配置逐文件写入核验，成功写入会通过 `recordFileChange` 报告完整版本引用。
     *
     * @remarks
     * 只有宿主实际配置文件写入核验入口时才能声明为 `true`；Worker 或无采集器装配保持
     * 省略。Runner 据此在可用时直接采用精确引用，避免为同一动作扫描整个工作区；未声明
     * 或引用缺失时回退基线元数据观测并显式记录覆盖不足。
     */
    readonly exactFileChanges?: boolean;
    /**
     * 校验已通过 Input Contract 的结构化输入，不执行外部作用。
     *
     * @param input - Input Contract 返回的隔离输入。
     * @returns 成功或带稳定 `INVALID_TOOL_INPUT` 错误的失败结果。
     */
    validate(input: Input): ToolValidationResult;
    /**
     * 可选的沙箱能力派生接口。
     *
     * @remarks
     * Runner 在输入准备完成、权限授权之前调用该方法。用于从具体输入中发现或推导
     * 需向系统申请的越界文件或网络资源（例如 Bash 显式申请、网页网络能力、Git 元数据路径）。
     * 该方法只发现资源，不执行业务写入、不持有 Goal。
     *
     * @param input - Input Contract 与语义校验通过的规范化输入。
     * @param control - 当前调用共享的中止控制。
     * @returns 派生的沙箱访问申请；若不需要额外能力则返回 `undefined`。
     *
     * @example
     * ```ts
     * const access = tool.resolveSandboxAccess?.(input);
     * ```
     */
    resolveSandboxAccess?(
        input: Input,
        control?: ExecutionControl,
    ): Promise<DerivedSandboxAccess | undefined> | DerivedSandboxAccess | undefined;
    /**
     * 在授权后核验不可重试的写前失败是否仍适用于相同输入。
     *
     * @remarks
     * 首次失败和后续同一输入均用已准备的参数，只读检查本工具实际绑定的目标。
     * 仅能为确实未写入的失败返回可比较版本；无法核验、可能写入或结果未知时
     * 返回 `undefined`。不得执行工具、返回文件正文或自行缓存跨 Run 结果。
     * @param input - 已通过绑定和语义校验的规范化输入。
     * @param failure - 实际执行产生的失败，或同一 Run 已提交的上次失败。
     * @param control - 当前调用的中止控制。
     * @returns 目标版本；未提供时 Runner 按原授权流程执行新 Action。
     */
    prewriteFailureVersion?(
        input: Input,
        failure: Extract<ToolObservation, { kind: "failure" }>,
        control?: ExecutionControl,
    ): Promise<string | undefined>;
    /**
     * 执行一次已经通过输入校验的 Tool 调用。
     *
     * @param request - Action ID 与已解析的结构化输入。
     * @param control - 当前 Run 推进调用共享的中止控制。
     * @returns 由执行环境产生的成功或领域失败 Observation。
     * @throws 确认可安全重试的暂时故障可抛出 `TransientToolExecutionFailure`；未知
     *   Tool 协议、配置或基础设施异常由 Runner 作为稳定错误处理；中止时抛出
     *   `ExecutionAbortedError`，调用方不得将其伪装成 Observation。
     */
    execute(
        request: ToolExecutionRequest<Input>,
        control?: ExecutionControl,
    ): Promise<ToolObservation>;
    /**
     * 可选的单次执行流；实现该方法时它承担与 `execute` 相同的一次外部调用。
     *
     * @param request - Action ID 与已解析的结构化输入。
     * @param control - 当前 Run 推进调用共享的中止控制。
     * @returns 输出分片以及恰好一个 `completed` 结算事件。
     * @throws 可安全重试的暂时故障可抛出 `TransientToolExecutionFailure`；其他基础设施异常
     *   或中止错误由调用方按 replay policy 处理，不得伪装成 Observation。
     */
    readonly stream?: (
        request: ToolExecutionRequest<Input>,
        control?: ExecutionControl,
    ) => AsyncIterable<ToolStreamEvent>;
}

/**
 * 可注册的 Tool：在模型可见定义之外提供权威输入绑定。
 *
 * @remarks
 * `createToolRegistration` 只接受该接口；普通 `Tool` 不携带绑定，不能进入执行
 * Registry。生产工具实现与本接口一致，测试替身应由测试辅助函数显式构造绑定。
 *
 * @example
 * ```ts
 * const tool: BoundTool<ReadFileInput> = new ReadFileTool("/workspace");
 * const registration = createToolRegistration(tool);
 * ```
 */
export interface BoundTool<Input = JsonValue> extends Tool<Input> {
    /** Tool 的稳定描述与权威输入绑定。 */
    readonly definition: BoundToolDefinition<Input>;
}

/**
 * Tool Contract 与语义校验完成后的单次可执行 Action。
 *
 * @example
 * ```ts
 * const prepared: PreparedToolAction = {
 *   ok: true,
 *   input: { path: "README.md" },
 *   async execute(actionId, context) {
 *     return { kind: "success", output: "done", summary: "完成" };
 *   },
 * };
 * ```
 */
export type PreparedToolAction =
    | {
        readonly ok: true;
        /** Contract Parser 创建的、与原始输入隔离的 canonical 输入。 */
        readonly input: JsonValue;
        /**
         * 成功读取时剥离未知字段产生的有界诊断。
         *
         * @remarks
         * 只含契约身份、版本和有界 JSON Pointer 路径，不含字段值或原始载荷；
         * 未发生剥离时不出现。
         */
        readonly inputDiagnostic?: ContractDiagnostic;
        /**
         * 可选的同源沙箱能力派生闭包。
         *
         * @remarks
         * Runner 在准备完成、授权之前调用，获取本次 Action 申请的额外沙箱资源。
         *
         * @param control - 中止控制信号。
         * @returns 派生的沙箱访问申请；若不需要额外能力则返回 `undefined`。
         *
         * @example
         * ```ts
         * const access = await prepared.resolveSandboxAccess?.();
         * ```
         */
        resolveSandboxAccess?(
            control?: ExecutionControl,
        ): Promise<DerivedSandboxAccess | undefined> | DerivedSandboxAccess | undefined;
        /** 授权后用已准备的规范化输入只读核验写前失败的目标版本；无法核验时返回 undefined。 */
        prewriteFailureVersion?(
            failure: Extract<ToolObservation, { kind: "failure" }>,
            control?: ExecutionControl,
        ): Promise<string | undefined>;
        /** 使用已准备输入执行一次 Tool；不再接收原始 input。 */
        execute(
            actionId: string,
            context: ToolExecutionContext,
            control?: ExecutionControl,
            plan?: SandboxExecutionPlan,
        ): Promise<ToolObservation>;
        /** 使用相同 canonical 输入执行一次可选流式 Tool。 */
        stream?(
            actionId: string,
            context: ToolExecutionContext,
            control?: ExecutionControl,
            plan?: SandboxExecutionPlan,
        ): AsyncIterable<ToolStreamEvent>;
    }
    | Extract<ToolValidationResult, { readonly ok: false }>;

/**
 * Registry 保存的类型擦除 Tool 绑定。
 *
 * @remarks
 * `prepare` 在当前调用栈中完成 Contract 结构解析、Tool 语义校验与执行闭包创建。
 * 成功结果不持有可重新解析的原始输入；等待审批或进程恢复时不得持久化该闭包，
 * 应从持久化的 canonical Action 重新准备。
 *
 * @example
 * ```ts
 * const registration: ToolRegistration = {
 *   definition,
 *   replayPolicy: "safe",
 *   prepare: (input) => ({ ok: true, input, execute: async () => ({ kind: "success", output: "", summary: "" }) }),
 * };
 * ```
 */
export interface ToolRegistration {
    /** 程序注册项由 Runner 调度；普通业务工具为 "tool"。 */
    readonly kind?: "tool" | "program";
    /** 对外展示的稳定 Tool 描述与输入绑定。 */
    readonly definition: BoundToolDefinition;
    /** 进程中断后对未完成 Action 的重放策略。 */
    readonly replayPolicy: "safe" | "manual";
    /** 允许在同一已提交批次内并发预读。仅限可安全重放、无副作用、无流式输出且互不依赖的只读操作。 */
    readonly parallelRead?: true;
    /** 仅当 Tool 声明并提供逐文件核验引用时保留该能力声明。 */
    readonly exactFileChanges?: true;
    /**
     * 准备一次 Tool Action，不执行 Tool 外部副作用。
     *
     * @param input - 来自 Agent 或持久化 Action 的未知 JSON 输入。
     * @param control - 当前调用共享的中止控制。
     * @returns 隔离的已解析输入和执行闭包，或稳定的输入失败。
     * @throws Contract 定义、语义校验或中止检查异常；中止时传播
     *   `ExecutionAbortedError`。
     */
    prepare(input: JsonValue, control?: ExecutionControl): PreparedToolAction;
}

/**
 * Tool 的查找边界。
 *
 * @remarks
 * Registry 只按稳定 `toolId` 查找类型擦除的 Tool 注册项，不负责 Profile 授权、
 * Policy 或持久化；输入准备由 Runner 在执行边界调用 `prepare` 完成。
 *
 * @example
 * ```ts
 * const registry: ToolRegistry = new InMemoryToolRegistry([registration]);
 * const resolved = registry.get("read_file");
 * ```
 */
export interface ToolRegistry {
    /**
     * @param toolId - Agent 请求的 Tool 标识。
     * @returns 已注册 ToolRegistration；不存在时返回 `undefined`。
     */
    get(toolId: string): ToolRegistration | undefined;
}
