import { basename, dirname, join } from "node:path";

import type {
    BoundTool,
    Tool,
    BoundToolDefinition,
    ToolExecutionRequest,
    ToolObservation,
    ToolValidationResult,
} from "../../tool-core/src/index";
import {
    ExecutionAbortedError,
    isExecutionAbortedError,
    throwIfAborted,
    type ExecutionControl,
} from "../../execution-control/src/index";
import { writeFileInputBinding } from "./generated/write-file/binding";
export { writeFileInputBinding };
import { beginWrite, type BeginFileChange, type FileWriteOptions } from "./internal/file-change";
import { invalidInput } from "./internal/invalid-input";
import { markWorkspaceModified } from "./internal/workspace-version";
import {
    createWorkspaceSandbox,
    normalizeToWorkspaceRelative,
    type DomainFailureMessages,
    type WorkspaceSandbox,
} from "../../sandbox/src/index";

/** `WriteFileTool` 在 Profile 中使用的稳定标识。 */
export const WRITE_FILE_TOOL_ID = "write_file";

const WRITE_FILE_DOMAIN_FAILURES: DomainFailureMessages = {
    ENOENT: {
        code: "FILE_NOT_FOUND",
        render: (path) => `Parent directory not found: ${path}`,
    },
    EACCES: {
        code: "FILE_ACCESS_DENIED",
        render: (path) => `File is not writable: ${path}`,
    },
    EPERM: {
        code: "FILE_ACCESS_DENIED",
        render: (path) => `File is not writable: ${path}`,
    },
    EISDIR: {
        code: "TARGET_IS_DIRECTORY",
        render: (path) => `Target is not a file: ${path}`,
    },
    ENOTDIR: {
        code: "INVALID_FILE_PATH",
        render: (path) => `Invalid file path: ${path}`,
    },
};

/**
 * `write_file` 的结构化输入。
 *
 * @remarks
 * `path` 可以是工作区相对路径，也可以是落在主根或附加工作区根目录内的绝对路径；
 * `content` 为完整 UTF-8 文本，覆盖已有内容。
 */
export interface WriteFileInput {
    /** 工作区相对文件路径。 */
    readonly path: string;
    /** 要写入的完整文件内容。 */
    readonly content: string;
}

/**
 * 在指定 workspaceRoot 内写入 UTF-8 文本文件的 Tool。
 *
 * @remarks
 * 该 Tool 的路径可以相对主根，也可以是指向主根或附加工作区根目录的绝对路径；
 * 越界的绝对路径、相对路径中的 `..` 路径段、根目录内的 `.lazygoal` 前缀
 * （保护自身持久化数据）以及解析后位于根目录集合之外的符号链接目标或父目录
 * 都会被拒绝。
 * 父目录必须已存在，不会自动创建目录。写入是幂等操作：同一输入重放会
 * 重写相同内容，因此声明为 `safe`，进程中断后可沿用原 `actionId` 重放
 * 以自愈半写状态。文件不存在、权限不足或目标为目录等领域问题返回
 * `failure` Observation。
 *
 * @example
 * ```ts
 * const tool = new WriteFileTool("/workspace/project");
 * const result = await tool.execute({
 *   actionId: "action-1",
 *   input: { path: "notes.md", content: "hello" },
 * });
 * ```
 */
export class WriteFileTool implements BoundTool<WriteFileInput> {
    readonly definition: BoundToolDefinition<WriteFileInput> = {
        id: WRITE_FILE_TOOL_ID,
        description: "Create or overwrite a UTF-8 file in the workspace. Create missing parent directories first with mkdir -p via bash.",
        discoveryAliases: [
            "write file", "save file", "create file", "generate file",
            "写文件", "写入文件", "保存文件", "保存为文件", "保存到文件", "创建文件", "新建文件", "生成文件",
        ],
        inputBinding: writeFileInputBinding,
        isReadOnly: false,
    };

    readonly replayPolicy = "safe" as const;
    /** 配置了宿主写入核验入口时，成功写入会报告完整精确文件引用。 */
    readonly exactFileChanges: boolean;

    private readonly sandbox: WorkspaceSandbox;
    private readonly beginFileChange: BeginFileChange | undefined;

    /**
     * @param workspaceRoot - 允许写入的主工作区根目录，可为相对或绝对路径。
     * @param options - 可选的写入核验入口与附加工作区根目录；落在其中的目标同样可写。
     * @throws workspaceRoot 为空字符串，或附加根目录不是绝对路径时抛出 Error。
     */
    constructor(workspaceRoot: string, options?: FileWriteOptions) {
        this.beginFileChange = options?.beginFileChange;
        this.exactFileChanges = this.beginFileChange !== undefined;
        this.sandbox = createWorkspaceSandbox(workspaceRoot, options);
    }

    /**
     * 校验严格的 `{ path, content }` 输入和工作区边界规则，不访问文件系统。
     *
     * @param input - 已由 Input Contract 解析的结构化输入。
     * @returns 领域语义合法性；`content` 允许为空字符串；符号链接越界需在执行时解析后拒绝。
     */
    validate(input: WriteFileInput): ToolValidationResult {
        const normalizedPath = normalizeToWorkspaceRelative(input.path, this.sandbox.root);
        return this.checkSemantics({ ...input, path: normalizedPath });
    }

    /**
     * 执行一次已通过校验的写入。
     *
     * @param request - Action ID 与 `{ path, content }` 输入。
     * @param control - 当前 Run 推进调用共享的中止控制。
     * @returns 写入字节数或可恢复的文件领域失败 Observation。
     * @throws workspaceRoot 无法解析或发生未分类文件系统异常；中止时抛出
     *   `ExecutionAbortedError`。
     */
    async execute(
        request: ToolExecutionRequest<WriteFileInput>,
        control?: ExecutionControl,
    ): Promise<ToolObservation> {
        throwIfAborted(control);
        const requestedPath = normalizeToWorkspaceRelative(request.input.path, this.sandbox.root);

        let targetPath: string;

        try {
            const resolved = await this.sandbox.resolveExistingPath(
                requestedPath,
                requestedPath,
                control,
            );

            if (!resolved.ok) {
                return resolved.failure;
            }

            targetPath = resolved.path;
        } catch (error) {
            if (isExecutionAbortedError(error)) {
                throw error;
            }

            if (control?.signal?.aborted) {
                throw new ExecutionAbortedError();
            }

            if (isNodeError(error) && error.code === "ENOENT") {
                return this.resolveParentTarget(
                    requestedPath,
                    request,
                    control,
                );
            }

            const failure = this.sandbox.toDomainFailure(
                error as NodeJS.ErrnoException,
                WRITE_FILE_DOMAIN_FAILURES,
                requestedPath,
            );

            if (failure !== undefined) {
                return failure;
            }

            throw error;
        }

        return this.writeTarget(targetPath, requestedPath, request, control);
    }

    /**
     * 目标不存在时解析已存在的父目录并确定最终写入路径。
     *
     * @param requestedPath - 原始相对路径，用于错误消息。
     * @param request - 实际执行的写入请求及可信调用身份。
     * @param control - 共享中止控制。
     * @returns 父目录越界或写入产生的领域失败；成功时为写入成功 Observation。
     * @throws 父目录解析发生未分类异常或中止时抛出。
     */
    private async resolveParentTarget(
        requestedPath: string,
        request: ToolExecutionRequest<WriteFileInput>,
        control: ExecutionControl | undefined,
    ): Promise<ToolObservation> {
        const parentRequestedPath = dirname(requestedPath);

        let resolvedParent: string;

        try {
            const resolved = await this.sandbox.resolveExistingPath(
                parentRequestedPath,
                requestedPath,
                control,
            );

            if (!resolved.ok) {
                return resolved.failure;
            }

            resolvedParent = resolved.path;
        } catch (error) {
            if (isExecutionAbortedError(error)) {
                throw error;
            }

            if (control?.signal?.aborted) {
                throw new ExecutionAbortedError();
            }

            const failure = this.sandbox.toDomainFailure(
                error as NodeJS.ErrnoException,
                WRITE_FILE_DOMAIN_FAILURES,
                requestedPath,
            );

            if (failure !== undefined) {
                return failure;
            }

            throw error;
        }

        const targetPath = join(resolvedParent, basename(requestedPath));

        return this.writeTarget(targetPath, requestedPath, request, control);
    }

    /**
     * 写入最终目标路径并返回成功 Observation。
     *
     * @param targetPath - 已通过沙箱校验的绝对写入路径。
     * @param requestedPath - 原始相对路径，用于输出与错误消息。
     * @param request - 实际执行的写入请求及可信调用身份。
     * @param control - 共享中止控制。
     * @returns 写入成功或文件领域失败 Observation。
     * @throws 未分类文件系统异常；中止时抛出 `ExecutionAbortedError`。
     */
    private async writeTarget(
        targetPath: string,
        requestedPath: string,
        request: ToolExecutionRequest<WriteFileInput>,
        control: ExecutionControl | undefined,
    ): Promise<ToolObservation> {
        const { content } = request.input;
        const finish = await beginWrite(this.beginFileChange, request, requestedPath, content);
        throwIfAborted(control);
        try {
            await this.sandbox.writeTextFile(targetPath, content, control);
            throwIfAborted(control);
            markWorkspaceModified(this.sandbox.root);
            await finish?.();

            return {
                kind: "success",
                output: {
                    path: requestedPath,
                    bytes: Buffer.byteLength(content, "utf8"),
                },
                summary: `Wrote ${requestedPath}`,
            };
        } catch (error) {
            if (isExecutionAbortedError(error)) {
                throw error;
            }

            if (control?.signal?.aborted) {
                throw new ExecutionAbortedError();
            }

            const failure = this.sandbox.toDomainFailure(
                error as NodeJS.ErrnoException,
                WRITE_FILE_DOMAIN_FAILURES,
                requestedPath,
            );

            if (failure !== undefined) {
                return failure;
            }

            throw error;
        }
    }

    private checkSemantics(parsed: WriteFileInput): ToolValidationResult {
        const violation = this.sandbox.validateRelativePath(parsed.path, {
            rejectSegments: [".lazygoal"],
        });

        switch (violation) {
            case "empty":
                return invalidInput("write_file.path must not be empty");
            case "nul":
                return invalidInput("write_file.path must not contain NUL characters");
            case "absolute":
                return invalidInput("write_file.path must be a workspace-relative path");
            case "parent":
                return invalidInput("write_file.path must not contain '..' segments");
            case "rejected-segment":
                return invalidInput("write_file.path must not write to the .lazygoal persistence directory");
            default:
                return { ok: true };
        }
    }
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
    return error instanceof Error && "code" in error;
}
