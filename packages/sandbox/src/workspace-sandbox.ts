import { readFile, realpath, writeFile } from "node:fs/promises";
import {
    isAbsolute,
    relative,
    resolve,
    win32,
} from "node:path";

/**
 * 文件级 Tool 共享的 errno 消息表：把 Node 错误码映射为面向 Agent 的中文文案。
 *
 * @remarks
 * 各工具维护自己的私有消息表实例，以保留其不同的领域文案（"文件不存在"、
 * "父目录不存在"、"搜索范围不存在"等）；共享沙箱只负责 `switch` 骨架与错误码映射。
 */
export type DomainFailureMessages = Partial<
    Record<string, { readonly code: string; readonly render: (requestedPath: string) => string }>
>;

/**
 * 工具输入路径校验的可选规则。
 */
export interface ValidateRelativePathOptions {
    /**
     * 拒绝位于首段的前缀（如 `.lazygoal` 持久化目录）。
     *
     * @remarks
     * 绝对路径按其在所命中根目录内的残留路径判定首段，因此该规则同样覆盖绝对路径。
     */
    readonly rejectSegments?: readonly string[];
}

/**
 * 路径校验命中规则时返回的类别。
 *
 * @remarks
 * 沙箱只负责判断规则，不生成面向 Agent 的文案；各工具按命中类别用自身精确
 * 文案构造 `INVALID_TOOL_INPUT`，从而保证文案逐字不变。`absolute` 表示绝对路径
 * 不落在任何已绑定工作区根目录内，或规范化后经 `..` 逃逸出这些根目录。
 */
export type RelativePathViolation =
    | "empty"
    | "nul"
    | "absolute"
    | "parent"
    | "rejected-segment";

/**
 * 沙箱操作失败的领域描述。
 *
 * @remarks
 * 结构与 ToolObservation 失败形态兼容，同时避免 sandbox 包反向依赖 runtime。
 *
 * @example
 * ```ts
 * const failure: SandboxFailure = {
 *     kind: "failure",
 *     code: "PATH_OUTSIDE_WORKSPACE",
 *     message: "目标不在工作区内: ../out.txt",
 *     retryable: false,
 * };
 * ```
 */
export interface SandboxFailure {
    readonly kind: "failure";
    readonly code: string;
    readonly message: string;
    readonly retryable: false;
}

/**
 * 一次已通过沙箱校验的目标路径解析结果。
 *
 * @remarks
 * `ok` 表示已解析且位于工作区内的绝对路径；`ok: false` 时 `failure` 携带
 * 稳定的 `PATH_OUTSIDE_WORKSPACE` 领域失败结构。
 */
export type SandboxResolveResult =
    | { readonly ok: true; readonly path: string }
    | { readonly ok: false; readonly failure: SandboxFailure };

/**
 * 沙箱调用的中止控制信号。
 *
 * @remarks
 * 接受标准的 AbortSignal 或包含 signal 的控制对象，与 Runtime 的 ExecutionControl 结构兼容。
 *
 * @example
 * ```ts
 * const control: SandboxAbortControl = { signal: new AbortController().signal };
 * ```
 */
export interface SandboxAbortControl {
    readonly signal?: AbortSignal;
}

/** 中止控制流使用的稳定错误代码。 */
export const EXECUTION_ABORTED_ERROR_CODE = "EXECUTION_ABORTED" as const;

/**
 * 沙箱操作被中止时抛出的错误。
 *
 * @remarks
 * 其 name 为 `ExecutionAbortedError` 且 code 为 `EXECUTION_ABORTED`，
 * 可被上层 Runtime 的 `isExecutionAbortedError` 识别。
 */
export class SandboxAbortedError extends Error {
    readonly code = EXECUTION_ABORTED_ERROR_CODE;

    constructor(message = "Execution aborted") {
        super(message);
        this.name = "ExecutionAbortedError";
    }
}

/**
 * 在指定 workspaceRoot 内执行路径校验与文件读写的自包含沙箱。
 *
 * @remarks
 * 实例持有构造期解析的 workspaceRoot 真实路径，四个文件级 Tool 复用同一
 * 沙箱边界：拒绝绝对路径、`..` 路径段、指定前缀段，以及解析后越出工作区的
 * 符号链接。绑定附加根目录时，解析后落在任一附加根内的目标同样合法。本接口
 * 不导入任何 Tool 实现，对 Runtime 保持零依赖。
 *
 * @example
 * ```ts
 * const sandbox = createWorkspaceSandbox("/workspace/project");
 * const resolved = await sandbox.resolveTarget("src/a.ts", {});
 * ```
 */
export interface WorkspaceSandbox {
    /**
     * 该沙箱绑定的主工作区根目录绝对路径。
     *
     * @remarks
     * 附加根目录不改变此字段：相对路径解析与工作区版本追踪都以主根为基。
     */
    readonly root: string;

    /**
     * 校验工具输入路径的静态规则，不访问文件系统。
     *
     * @remarks
     * 相对路径拒绝 `..` 路径段；绝对路径按构造期的词法根目录集合判定，落在主根
     * 或任一附加根内即通过。该判定不解析符号链接，真实路径越界仍由
     * {@link WorkspaceSandbox.resolveTarget} 与
     * {@link WorkspaceSandbox.resolveExistingPath} 负责。
     *
     * @param path - Agent 提交的相对路径或绝对路径。
     * @param options - 可选的前缀段拒绝规则，作用于根目录内的残留路径。
     * @returns 通过时为 `undefined`，否则为命中的规则类别。
     */
    validateRelativePath(
        path: string,
        options?: ValidateRelativePathOptions,
    ): RelativePathViolation | undefined;

    /**
     * 解析目标路径并保证其位于工作区根目录集合内。
     *
     * @param requestedPath - Agent 提交的路径；相对路径以主根为基解析。
     * @param messages - 本工具的领域失败文案表，用于映射解析阶段的 Node 错误。
     * @param control - 可选的中止控制。
     * @returns 解析后的绝对路径，或越界/领域失败结构。
     * @throws 中止时抛出中止错误；未分类文件系统异常原样抛出。
     */
    resolveTarget(
        requestedPath: string,
        messages: DomainFailureMessages,
        control?: SandboxAbortControl,
    ): Promise<SandboxResolveResult>;

    /**
     * 解析已存在的目标路径并保证其位于工作区根目录集合内，不映射领域错误。
     *
     * @remarks
     * 供 write-file 等需要自行处理 `ENOENT`（解析父目录）的 Tool 使用。
     *
     * @param requestedPath - Agent 提交的路径；相对路径以主根为基解析。
     * @param displayPath - 越界失败消息中展示的路径，默认等于 `requestedPath`。
     * @param control - 可选的中止控制。
     * @returns 解析后的绝对路径，或越界失败结构。
     * @throws Node 错误原样抛出（含 `ENOENT`）；中止时抛出中止错误。
     */
    resolveExistingPath(
        requestedPath: string,
        displayPath?: string,
        control?: SandboxAbortControl,
    ): Promise<SandboxResolveResult>;

    /**
     * 读取 UTF-8 文本文件。
     *
     * @param path - 已解析的绝对路径。
     * @param control - 可选的中止控制。
     * @returns 文件内容。
     * @throws 中止时抛出中止错误；未分类文件系统异常原样抛出。
     */
    readTextFile(path: string, control?: SandboxAbortControl): Promise<string>;

    /**
     * 写入 UTF-8 文本文件（覆盖）。
     *
     * @param path - 已解析的绝对路径。
     * @param content - 要写入的完整文本。
     * @param control - 可选的中止控制。
     * @throws 中止时抛出中止错误；未分类文件系统异常原样抛出。
     */
    writeTextFile(
        path: string,
        content: string,
        control?: SandboxAbortControl,
    ): Promise<void>;

    /**
     * 把 Node 错误映射为领域失败结构。
     *
     * @param error - 待分类的 Node 错误。
     * @param messages - 本工具的错误文案表。
     * @param requestedPath - 用于文案的原始相对路径。
     * @returns 领域失败结构；未命中消息表时返回 `undefined`。
     */
    toDomainFailure(
        error: NodeJS.ErrnoException,
        messages: DomainFailureMessages,
        requestedPath: string,
    ): SandboxFailure | undefined;
}

function isAbsolutePath(value: string): boolean {
    return isAbsolute(value) || win32.isAbsolute(value);
}

function hasParentPathSegment(value: string): boolean {
    return value.split(/[\\/]+/).some((segment) => segment === "..");
}

function firstPathSegment(value: string): string {
    return value.split(/[\\/]+/)[0] ?? "";
}

function isWithinRoot(root: string, target: string): boolean {
    const targetRelativePath = relative(root, target);

    return (
        targetRelativePath === ""
        || (
            targetRelativePath !== ".."
            && !targetRelativePath.startsWith(
                `..${process.platform === "win32" ? "\\" : "/"}`,
            )
            && !isAbsolute(targetRelativePath)
        )
    );
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
    return error instanceof Error && "code" in error;
}

function isAborted(error: unknown): boolean {
    return (
        error instanceof Error
        && (
            error.name === "ExecutionAbortedError"
            || error.name === "AbortError"
            || ("code" in error && error.code === EXECUTION_ABORTED_ERROR_CODE)
        )
    );
}

function throwIfAbortedCheck(control?: SandboxAbortControl): void {
    if (control?.signal?.aborted) {
        throw new SandboxAbortedError();
    }
}

function mapDomainFailure(
    error: NodeJS.ErrnoException,
    messages: DomainFailureMessages,
    requestedPath: string,
): SandboxFailure | undefined {
    if (error.code === undefined) {
        return undefined;
    }

    const entry = messages[error.code];

    if (entry === undefined) {
        return undefined;
    }

    return {
        kind: "failure",
        code: entry.code,
        message: entry.render(requestedPath),
        retryable: false,
    };
}

/**
 * 越界失败消息的渲染器：不同 Tool 使用不同名词（"目标"/"搜索范围"）。
 */
export type OutsideMessageRenderer = (requestedPath: string) => string;

/**
 * 与主工作区根目录并列的附加根目录配置。
 *
 * @remarks
 * 附加根目录与主根在越界判定上等价，但相对路径仍以主根为基。条目必须是绝对路径；
 * 与主根重复或彼此重复的条目被忽略，不会扩大边界。沙箱工厂与各文件级 Tool 共享
 * 该字段语义，避免各自解释同一配置。
 *
 * @example
 * ```ts
 * const options: AdditionalWorkspaceRoots = { additionalRoots: ["/projects/shared"] };
 * ```
 */
export interface AdditionalWorkspaceRoots {
    /** 与主根并列的附加工作区根目录绝对路径列表。 */
    readonly additionalRoots?: readonly string[] | undefined;
}

/**
 * 创建工作区沙箱的选项。
 *
 * @example
 * ```ts
 * const options: WorkspaceSandboxOptions = {
 *     outsideMessage: (path) => `目标不在工作区内: ${path}`,
 *     additionalRoots: ["/projects/shared"],
 * };
 * ```
 */
export interface WorkspaceSandboxOptions extends AdditionalWorkspaceRoots {
    /** 越界失败消息渲染器，缺省使用"目标不在工作区内"。 */
    readonly outsideMessage?: OutsideMessageRenderer | undefined;
}

/**
 * 创建绑定到指定工作区根目录集合的沙箱实例。
 *
 * @remarks
 * 目标解析的真实路径落在主根或任一附加根内即视为合法；`root` 始终返回主根，
 * 相对路径也以主根为基解析。同步的 {@link WorkspaceSandbox.validateRelativePath}
 * 按同一集合做词法判定，因此绝对路径只要落在其中即可作为输入提交，符号链接逃逸
 * 仍由真实路径判定拒绝。未提供 `additionalRoots` 时行为与单根沙箱完全一致。
 *
 * @param workspaceRoot - 主工作区根目录，可为相对或绝对路径。
 * @param options - 可选的越界消息渲染器与附加根目录列表。
 * @returns 自包含沙箱实例。
 * @throws 主根为空字符串，或附加根为空串、不是绝对路径时抛出 Error。
 *
 * @example
 * ```ts
 * const sandbox = createWorkspaceSandbox("/workspace/project");
 * ```
 */
export function createWorkspaceSandbox(
    workspaceRoot: string,
    options?: WorkspaceSandboxOptions,
): WorkspaceSandbox {
    if (workspaceRoot.trim() === "") {
        throw new Error("workspaceRoot must be non-empty");
    }

    const outsideMessage = options?.outsideMessage
        ?? ((path: string) => `目标不在工作区内: ${path}`);
    const resolvedWorkspaceRoot = resolve(workspaceRoot);
    const resolvedAdditionalRoots: string[] = [];

    for (const additionalRoot of options?.additionalRoots ?? []) {
        if (additionalRoot.trim() === "") {
            throw new Error("additionalRoots entries must be non-empty");
        }

        if (!isAbsolutePath(additionalRoot)) {
            throw new Error(`additionalRoots entry must be an absolute path: ${additionalRoot}`);
        }

        const resolvedAdditionalRoot = resolve(additionalRoot);

        if (resolvedAdditionalRoot === resolvedWorkspaceRoot) {
            continue;
        }

        if (!resolvedAdditionalRoots.includes(resolvedAdditionalRoot)) {
            resolvedAdditionalRoots.push(resolvedAdditionalRoot);
        }
    }

    // 同步校验只做词法判定，保存构造期根目录集合供 validateRelativePath 使用。
    const lexicalBoundRoots: readonly string[] = [resolvedWorkspaceRoot, ...resolvedAdditionalRoots];

    // 主根缺失时保持既有的失败方式；附加根被移除时只是不再覆盖任何目标。
    const resolveBoundRoots = async (): Promise<{
        readonly primaryRoot: string;
        readonly roots: readonly string[];
    }> => {
        const primaryRoot = await realpath(resolvedWorkspaceRoot);

        return {
            primaryRoot,
            roots: [primaryRoot, ...await resolveWorkspaceRootPaths(resolvedAdditionalRoots)],
        };
    };

    const outsideWorkspace = (requestedPath: string): SandboxFailure => ({
        kind: "failure",
        code: "PATH_OUTSIDE_WORKSPACE",
        message: outsideMessage(requestedPath),
        retryable: false,
    });

    return {
        root: resolvedWorkspaceRoot,
        validateRelativePath(path, options) {
            if (path.trim() === "") {
                return "empty";
            }

            if (path.includes("\0")) {
                return "nul";
            }

            const rejectSegments = options?.rejectSegments;
            const rejectsFirstSegment = (candidate: string): boolean =>
                rejectSegments !== undefined && rejectSegments.includes(firstPathSegment(candidate));

            if (isAbsolutePath(path)) {
                if (!isAbsolute(path)) {
                    // 非本平台风格的绝对写法无法命名当前平台的真实路径，按越界拒绝。
                    return "absolute";
                }

                // 词法判定：绝对路径必须落在已绑定根目录内；`..` 由 resolve 归一化后同样受此约束。
                const resolvedPath = resolve(path);
                const boundRoot = lexicalBoundRoots.find((root) => isWithinRoot(root, resolvedPath));

                if (boundRoot === undefined) {
                    return "absolute";
                }

                // 前缀拒绝规则针对根目录内的残留路径，避免绝对路径绕过 `.lazygoal` 等保护。
                return rejectsFirstSegment(relative(boundRoot, resolvedPath)) ? "rejected-segment" : undefined;
            }

            if (hasParentPathSegment(path)) {
                return "parent";
            }

            return rejectsFirstSegment(path) ? "rejected-segment" : undefined;
        },

        async resolveTarget(requestedPath, messages, control) {
            throwIfAbortedCheck(control);

            const { primaryRoot, roots } = await resolveBoundRoots();
            throwIfAbortedCheck(control);

            const candidatePath = resolve(primaryRoot, requestedPath);
            let resolvedTarget: string;

            try {
                resolvedTarget = await realpath(candidatePath);
                throwIfAbortedCheck(control);
            } catch (error) {
                if (isAborted(error)) {
                    throw error;
                }

                if (control?.signal?.aborted) {
                    throw new SandboxAbortedError();
                }

                if (isNodeError(error)) {
                    const failure = mapDomainFailure(
                        error,
                        messages,
                        requestedPath,
                    );

                    if (failure !== undefined) {
                        return { ok: false, failure };
                    }
                }

                throw error;
            }

            if (!roots.some((root) => isWithinRoot(root, resolvedTarget))) {
                return { ok: false, failure: outsideWorkspace(requestedPath) };
            }

            return { ok: true, path: resolvedTarget };
        },

        async resolveExistingPath(requestedPath, displayPath, control) {
            throwIfAbortedCheck(control);

            const { primaryRoot, roots } = await resolveBoundRoots();
            throwIfAbortedCheck(control);

            const candidatePath = resolve(primaryRoot, requestedPath);
            let resolvedTarget: string;

            try {
                resolvedTarget = await realpath(candidatePath);
                throwIfAbortedCheck(control);
            } catch (error) {
                if (isAborted(error)) {
                    throw error;
                }

                if (control?.signal?.aborted) {
                    throw new SandboxAbortedError();
                }

                throw error;
            }

            if (!roots.some((root) => isWithinRoot(root, resolvedTarget))) {
                return {
                    ok: false,
                    failure: outsideWorkspace(displayPath ?? requestedPath),
                };
            }

            return { ok: true, path: resolvedTarget };
        },

        async readTextFile(path, control) {
            return readFile(path, {
                encoding: "utf8",
                signal: control?.signal,
            });
        },

        async writeTextFile(path, content, control) {
            await writeFile(path, content, {
                encoding: "utf8",
                signal: control?.signal,
            });
        },

        toDomainFailure(error, messages, requestedPath) {
            return mapDomainFailure(error, messages, requestedPath);
        },
    };
}

/**
 * 解析一组工作区根目录的真实路径，保持传入顺序并去重。
 *
 * @remarks
 * 主根与附加根都可能经符号链接给出，越界判定和 Seatbelt 策略都需要真实路径。
 * 已不存在或无法解析的根目录被跳过：不存在的路径不可能落在它内部，跳过不会放宽
 * 边界。调用方需要主根缺失即失败时，应自行先解析主根。
 *
 * @param workspaceRoots - 待解析的工作区根目录列表。
 * @returns 已解析的真实绝对路径列表，可能短于输入。
 *
 * @example
 * ```ts
 * const roots = await resolveWorkspaceRootPaths(["/workspace/project", "/workspace/shared"]);
 * ```
 */
export async function resolveWorkspaceRootPaths(
    workspaceRoots: readonly string[],
): Promise<readonly string[]> {
    const resolvedRoots: string[] = [];

    for (const workspaceRoot of workspaceRoots) {
        try {
            const resolvedRoot = await realpath(resolve(workspaceRoot));

            if (!resolvedRoots.includes(resolvedRoot)) {
                resolvedRoots.push(resolvedRoot);
            }
        } catch {
            // 无法解析的根目录不参与边界判定。
        }
    }

    return resolvedRoots;
}

/**
 * 判断给定路径是否等于任一已绑定的工作区根目录。
 *
 * @remarks
 * 用于核对已核准执行计划与 Tool 绑定的工作区是否一致。比较同时接受规范化绝对路径
 * 与真实符号链接路径两种形式，因此任一方的原始写法都能命中。该函数只做相等比较，
 * 不判断包含关系，也不替代权限授予。
 *
 * @param workspaceRoots - 参与比较的工作区根目录集合。
 * @param candidatePath - 待比较路径，例如已核准计划的 workspaceRoot。
 * @returns 候选路径等价于集合中任一成员时返回 `true`。
 *
 * @example
 * ```ts
 * const bound = await matchesWorkspaceRoot(
 *     ["/workspace/project", "/workspace/shared"],
 *     plan.workspaceRoot,
 * );
 * ```
 */
export async function matchesWorkspaceRoot(
    workspaceRoots: readonly string[],
    candidatePath: string,
): Promise<boolean> {
    const resolvedCandidate = resolve(candidatePath);
    let canonicalCandidate: string | undefined;

    try {
        canonicalCandidate = await realpath(resolvedCandidate);
    } catch {
        canonicalCandidate = undefined;
    }

    for (const workspaceRoot of workspaceRoots) {
        const resolvedRoot = resolve(workspaceRoot);

        if (resolvedCandidate === resolvedRoot) {
            return true;
        }

        if (canonicalCandidate === undefined) {
            continue;
        }

        if (canonicalCandidate === resolvedRoot) {
            return true;
        }

        try {
            if (await realpath(resolvedRoot) === canonicalCandidate) {
                return true;
            }
        } catch {
            // 不存在的根目录只按规范化绝对路径比较。
        }
    }

    return false;
}

/**
 * 将可能是工作区绝对路径或容器别名的路径转换为相对路径。
 *
 * @remarks
 * 当 `rawPath` 以 `/testbed/` 开头，剥离该前缀为相对路径；
 * 当 `rawPath` 是绝对路径且位于 `workspaceRoot` 之下，计算出相对于工作区的相对路径；
 * 其它情况保留原样供沙箱常规校验。
 *
 * @param rawPath - 原始输入路径。
 * @param workspaceRoot - 允许操作的工作区根目录。
 * @returns 归一化后的相对路径或原始路径。
 *
 * @example
 * ```ts
 * normalizeToWorkspaceRelative("/testbed/src/index.ts", "/workspace"); // "src/index.ts"
 * normalizeToWorkspaceRelative("/workspace/src/index.ts", "/workspace"); // "src/index.ts"
 * ```
 */
export function normalizeToWorkspaceRelative(rawPath: string, workspaceRoot: string): string {
    const trimmed = rawPath.trim();
    if (trimmed.startsWith("/testbed/") || trimmed === "/testbed") {
        return trimmed.slice(8).replace(/^[/\\]+/, "");
    }

    if (isAbsolutePath(trimmed)) {
        const resolvedRoot = resolve(workspaceRoot);
        const resolvedTarget = resolve(trimmed);
        if (isWithinRoot(resolvedRoot, resolvedTarget)) {
            const rel = relative(resolvedRoot, resolvedTarget);
            return rel;
        }
    }

    return rawPath;
}

