import { spawn } from "node:child_process";
import { statSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { delimiter, dirname, isAbsolute, resolve } from "node:path";

import {
    type BoundTool,
    type Tool,
    type BoundToolDefinition,
    type ToolExecutionRequest,
    type ToolObservation,
    type ToolStreamEvent,
    type ToolValidationResult,
} from "../../tool-core/src/index";
import {
    ExecutionAbortedError,
    throwIfAborted,
    type ExecutionControl,
} from "../../execution-control/src/index";
import { invalidInput } from "./internal/invalid-input";
import { getWorkspaceVersion } from "./internal/workspace-version";
import { parseNodeTestInvocation, readNodeTestCounts, verificationKind } from "../../runtime/src/index";
import {
    buildSeatbeltPolicy,
    cleanupPrivateTmpDir,
    createPrivateTmpDir,
    filterSandboxEnvironment,
    isSeatbeltSupported,
    matchesWorkspaceRoot,
    readVerificationWorkspace,
    resolveGitProtectionPaths,
    resolveWorkspaceRootPaths,
    SANDBOX_EXEC_PATH,
    type AdditionalWorkspaceRoots,
} from "../../sandbox/src/index";
import { bashInputBinding } from "./generated/bash/binding";

/** `BashTool` 在 Profile 中使用的稳定标识。 */
export const BASH_TOOL_ID = "bash";

/** 未指定 `timeoutMs` 时使用的默认命令超时（毫秒）。 */
const BASH_DEFAULT_TIMEOUT_MS = 30_000;

/** 单次命令允许的最大超时（毫秒）。 */
export const BASH_MAX_TIMEOUT_MS = 120_000;

/** stdout/stderr 各自保留在 Observation 中的最大字符数。 */
export const BASH_MAX_OUTPUT_CHARS = 10_000;

/** SIGTERM 发往进程组后等待其自行退出的固定宽限(毫秒),到期升级 SIGKILL。 */
const BASH_TERMINATION_GRACE_MS = 2_000;

/** 指定 rg 可执行文件路径的环境变量；打包入口用它提供随包二进制，子命令也通过它读取当前使用的路径。 */
export const RIPGREP_PATH_ENV = "LAZYGOAL_RG_PATH";

/**
 * 解析当前进程应使用的 ripgrep。
 *
 * @remarks
 * 依次尝试 {@link RIPGREP_PATH_ENV} 指向的绝对路径文件与随 `@vscode/ripgrep`
 * 分发的二进制。覆盖值缺失、不是绝对路径或不是普通文件时继续下一来源；全部不可用时
 * 返回 `undefined`，保留宿主 `PATH` 供搜索命令降级。结果不缓存，环境变量在进程内
 * 变更后立即生效。
 *
 * @returns rg 可执行文件的绝对路径，或 `undefined`。
 * @example
 * ```ts
 * const rgPath = await resolveBundledRgPath();
 * ```
 */
function resolveBundledRgPath(): Promise<string | undefined> {
    const override = process.env[RIPGREP_PATH_ENV]?.trim();
    if (override !== undefined && override.length > 0 && isAbsolute(override)) {
        const stats = statOrUndefined(override);
        if (stats?.isFile() === true) return Promise.resolve(override);
    }
    return import("@vscode/ripgrep").then(({ rgPath }) => rgPath, () => undefined);
}

function statOrUndefined(path: string): ReturnType<typeof statSync> | undefined {
    try {
        return statSync(path);
    } catch {
        return undefined;
    }
}

function createSearchEnvironment(
    baseEnv: NodeJS.ProcessEnv,
    bundledRgPath: string | undefined,
): NodeJS.ProcessEnv {
    const pathEntries: string[] = [];
    if (bundledRgPath !== undefined) {
        pathEntries.push(dirname(bundledRgPath));
    }
    if (baseEnv.PATH !== undefined && baseEnv.PATH.trim() !== "") {
        pathEntries.push(baseEnv.PATH);
    }

    return {
        ...baseEnv,
        ...(pathEntries.length === 0 ? {} : { PATH: pathEntries.join(delimiter) }),
        ...(bundledRgPath === undefined ? {} : { [RIPGREP_PATH_ENV]: bundledRgPath }),
    };
}

function isRipgrepInvocation(command: string): boolean {
    return /^(?:env\s+)?rg(?:\s|$)/u.test(command.trim());
}

/**
 * Bash 工具申请的单文件或目录树访问。
 */
export interface BashSandboxFileAccessInput {
    /** 申请路径。 */
    readonly path: string;
    /** 访问类型。 */
    readonly access: "read" | "write";
    /** 申请范围。 */
    readonly kind: "file" | "directory_tree";
    /** 申请用途说明。 */
    readonly purpose: string;
}

/**
 * Bash 工具申请的网络访问。
 */
export interface BashSandboxNetworkAccessInput {
    /** 允许访问的网络目标列表。 */
    readonly targets: readonly string[];
    /** 申请用途说明。 */
    readonly purpose: string;
}

/**
 * Bash 工具申请的额外沙箱能力。
 */
export interface BashSandboxAccessInput {
    /** 额外申请的文件访问列表。 */
    readonly files?: readonly BashSandboxFileAccessInput[];
    /** 可选的网络访问申请。 */
    readonly network?: BashSandboxNetworkAccessInput;
}

/**
 * `bash` 的结构化输入。
 *
 * @remarks
 * `timeoutMs` 限制单次命令执行时间；`sandboxAccess` 声明命令外的额外沙箱能力申请。
 */
export interface BashInput {
    /** 要执行的 shell 命令。 */
    readonly command: string;
    /**
     * 命令超时毫秒数。
     * @asType integer
     * @minimum 1
     * @maximum 120000
     */
    readonly timeoutMs?: number;
    /** 可选的沙箱能力申请。 */
    readonly sandboxAccess?: BashSandboxAccessInput;
}

/** `bash` 的生成输入绑定。 */
export { bashInputBinding };

/**
 * BashTool 的配置选项。
 *
 * @remarks
 * 控制命令执行环境与操作系统级安全沙箱策略。
 *
 * @example
 * ```ts
 * const tool = new BashTool("/workspace/project", { enableSeatbelt: false });
 * ```
 */
export interface BashToolOptions extends AdditionalWorkspaceRoots {
    /**
     * 是否在受支持的平台（如 macOS）上启用 Seatbelt 沙箱保护。
     *
     * @remarks
     * 默认为 `true`。沙箱容器环境（如 Benchmark 评测容器）或无沙箱测试可将其设为 `false`。
     */
    readonly enableSeatbelt?: boolean;

    /**
     * 长输出截断模式。
     *
     * @remarks
     * - `head_tail`：保留首部 2,500 字符与尾部 7,500 字符，中间省略，保留测试用例头部报错与尾部总结；
     * - `tail`：传统模式，仅保留尾部 10,000 字符。
     * 默认为 `head_tail`。选择 `tail` 时仅保留末尾。
     */
    readonly truncationMode?: "tail" | "head_tail";
}

/** 双向保留截断时头部保留字符数 (2,500 字符)。 */
export const BASH_HEAD_CHARS = 2_500;

/** 双向保留截断时尾部保留字符数 (7,500 字符)。 */
export const BASH_TAIL_CHARS = 7_500;

/**
 * 单个子进程输出流的有界收集器接口。
 */
interface OutputCollector {
    /**
     * 按到达顺序消费一段 UTF-8 文本。
     *
     * @param chunk - 子进程流解码后的文本块。
     */
    push(chunk: string): void;
    /**
     * 把累计内容投影为 Observation 使用的字符串。
     */
    result(): string;
    /** 超出保留范围时报告原始与省略的 UTF-16 字符数。 */
    truncation(): { readonly totalCharacters: number; readonly omittedCharacters: number } | undefined;
}

/**
 * 单个子进程输出流的有界尾部收集器。
 *
 * @remarks
 * 收集器只保留流尾部的有限字符并在丢弃前缀时累计省略字符数，因此内存占用
 * 不随命令总输出量增长。它不负责终止命令；输出超量时进程继续运行直到
 * 退出、超时或被中止。
 */
function createTailCollector(limit: number): OutputCollector {
    let tail = "";
    let omitted = 0;

    return {
        push(chunk) {
            tail += chunk;

            if (tail.length <= limit) {
                return;
            }

            let drop = tail.length - limit;
            const boundary = tail.charCodeAt(drop);

            if (boundary >= 0xdc00 && boundary <= 0xdfff) {
                drop += 1;
            }

            omitted += drop;
            tail = tail.slice(drop);
        },
        result() {
            return omitted === 0
                ? tail
                : `[... omitted ${omitted} leading characters ...]\n${tail}`;
        },
        truncation() {
            return omitted === 0 ? undefined : { totalCharacters: omitted + tail.length, omittedCharacters: omitted };
        },
    };
}

const MAX_FAILURE_LINES = 40;
const MAX_FAILURE_EXCERPT_CHARS = 200;
const FAILURE_LINE_PATTERN = /(FAILED|ERROR|assert|Traceback|\(.*Error\)|Exception|short test summary|E\s{2,})/i;

/**
 * 单个子进程输出流的首尾双向保留收集器。
 *
 * @internal
 * @remarks
 * 保留首部 `headLimit` 字符（捕获 pytest 等命令最前端的失败用例与配置头）
 * 与尾部 `tailLimit` 字符（捕获最终总结与最近 Traceback），中间超量部分折叠，
 * 同时智能过滤并提取中间被省略的真实测试失败用例与断言行（如 FAILED/ERROR），
 * 彻底解决长篇测试套件中核心失败信息被截断丢失的痛点。
 */
export function createHeadTailCollector(headLimit: number, tailLimit: number): OutputCollector {
    let head = "";
    let tail = "";
    let initialBuffer = "";
    const totalLimit = headLimit + tailLimit;
    let totalChars = 0;
    let exceeded = false;
    const failureLines: { start: number; excerpt: string }[] = [];
    let lineStart = 0;
    let linePrefix = "";

    function failureExcerpt(end: number): string | undefined {
        // Lines wholly in the head never need an extra copy. A single
        // unterminated line may be arbitrarily long, so remember only its prefix.
        if (end <= headLimit) return undefined;
        const trimmed = linePrefix.trim();
        if (!FAILURE_LINE_PATTERN.test(trimmed)) return undefined;
        let length = Math.min(trimmed.length, MAX_FAILURE_EXCERPT_CHARS);
        const boundary = trimmed.charCodeAt(length);
        if (boundary >= 0xdc00 && boundary <= 0xdfff) length -= 1;
        return trimmed.slice(0, length);
    }

    function collectFailureLines(chunk: string): void {
        for (let start = 0; start < chunk.length && failureLines.length < MAX_FAILURE_LINES;) {
            const newline = chunk.indexOf("\n", start);
            const end = newline === -1 ? chunk.length : newline;
            linePrefix += chunk.slice(start, Math.min(end, start + BASH_MAX_OUTPUT_CHARS - linePrefix.length));
            if (newline === -1) break; // A data event is not necessarily a complete line.
            const excerpt = failureExcerpt(totalChars + end);
            if (excerpt !== undefined) failureLines.push({ start: lineStart, excerpt });
            linePrefix = "";
            lineStart = totalChars + end + 1;
            start = end + 1;
        }
    }

    return {
        push(chunk: string) {
            // Scan every chunk, including the one that first exceeds the budget.
            collectFailureLines(chunk);
            totalChars += chunk.length;

            if (!exceeded) {
                initialBuffer += chunk;
                if (initialBuffer.length <= totalLimit) {
                    return;
                }
                exceeded = true;
                head = initialBuffer.slice(0, headLimit);
                if (head.length > 0) {
                    const lastChar = head.charCodeAt(head.length - 1);
                    if (lastChar >= 0xd800 && lastChar <= 0xdbff) {
                        head = head.slice(0, -1);
                    }
                }
                tail = initialBuffer.slice(-tailLimit);
                const boundary = tail.charCodeAt(0);
                if (boundary >= 0xdc00 && boundary <= 0xdfff) {
                    tail = tail.slice(1);
                }
                initialBuffer = "";
                return;
            }

            tail += chunk;
            if (tail.length > tailLimit) {
                let drop = tail.length - tailLimit;
                const boundary = tail.charCodeAt(drop);
                if (boundary >= 0xdc00 && boundary <= 0xdfff) {
                    drop += 1;
                }
                tail = tail.slice(drop);
            }
        },
        result(): string {
            if (!exceeded) {
                return initialBuffer;
            }
            const omitted = totalChars - head.length - tail.length;
            const tailStart = totalChars - tail.length;
            const omittedFailures = failureLines.filter(({ start }) => start < tailStart).map(({ excerpt }) => excerpt);
            if (failureLines.length < MAX_FAILURE_LINES && lineStart < tailStart) {
                const finalExcerpt = failureExcerpt(totalChars);
                if (finalExcerpt !== undefined) omittedFailures.push(finalExcerpt);
            }
            const failureBlock = omittedFailures.length > 0
                ? `\n=== Failures from omitted output ===\n${omittedFailures.join("\n")}\n===================================\n`
                : "";
            return `${head}\n[... omitted ${omitted} middle characters ...]${failureBlock}\n${tail}`;
        },
        truncation() {
            return exceeded
                ? { totalCharacters: totalChars, omittedCharacters: totalChars - head.length - tail.length }
                : undefined;
        },
    };
}

/**
 * macOS 系统 Git 启动器在 Seatbelt 内无法写入 xcrun 缓存时会输出固定噪声。
 *
 * @remarks
 * 该错误不影响命令退出码或结果，但会反复进入模型 Observation，误导其重新验证。
 * 只移除精确匹配的缓存失败行，其余 stderr 原样保留。
 */
function stripSandboxToolchainNoise(stderr: string): string {
    if (!stderr.includes("/xcrun_db-")) return stderr;

    const lines = stderr.split("\n");
    const retained = lines.filter((line) =>
        !/^git: error: couldn't create cache file '.*\/xcrun_db-[^']+' \(errno=Operation not permitted\)$/.test(line.trim()),
    );

    return retained.join("\n");
}

function combineOutput(stdout: string, stderr: string): string {
    const parts: string[] = [];

    if (stdout !== "") {
        parts.push(stdout);
    }

    if (stderr !== "") {
        parts.push(stderr);
    }

    return parts.join("\n");
}

/** 子进程 `close` 事件给出的命令结算事实。 */
interface CommandOutcome {
    /** 是否因本地超时计时器触发过终止。 */
    readonly timedOut: boolean;
    /** 命令退出码；被信号终止时为 `null`。 */
    readonly exitCode: number | null;
    /** 终止命令的信号名；正常退出时为 `null`。 */
    readonly signal: NodeJS.Signals | null;
}

/** 将子进程回调转为 AsyncIterable 所需的有界内存队列。 */
class AsyncPushQueue<T> implements AsyncIterable<T>, AsyncIterator<T> {
    private readonly values: T[] = [];
    private readonly waiters: Array<{
        readonly resolve: (result: IteratorResult<T>) => void;
        readonly reject: (error: unknown) => void;
    }> = [];
    private closed = false;
    private failure: unknown;

    push(value: T): void {
        if (this.closed) return;
        const waiter = this.waiters.shift();
        if (waiter !== undefined) {
            waiter.resolve({ value, done: false });
            return;
        }
        this.values.push(value);
    }

    close(): void {
        if (this.closed) return;
        this.closed = true;
        this.flush();
    }

    fail(error: unknown): void {
        if (this.closed) return;
        this.failure = error;
        this.closed = true;
        this.flush();
    }

    next(): Promise<IteratorResult<T>> {
        const value = this.values.shift();
        if (value !== undefined) {
            return Promise.resolve({ value, done: false });
        }
        if (this.closed) {
            return this.failure === undefined
                ? Promise.resolve({ value: undefined, done: true })
                : Promise.reject(this.failure);
        }
        return new Promise<IteratorResult<T>>((resolvePromise, rejectPromise) => {
            this.waiters.push({ resolve: resolvePromise, reject: rejectPromise });
        });
    }

    [Symbol.asyncIterator](): AsyncIterator<T> {
        return this;
    }

    private flush(): void {
        while (this.waiters.length > 0) {
            const waiter = this.waiters.shift()!;
            if (this.failure !== undefined) {
                waiter.reject(this.failure);
            } else {
                waiter.resolve({ value: undefined, done: true });
            }
        }
    }
}

function runShellCommand(
    command: string,
    options: {
        readonly cwd: string;
        readonly timeoutMs: number;
        readonly env: NodeJS.ProcessEnv;
        readonly signal?: AbortSignal;
        readonly stdout: OutputCollector;
        readonly stderr: OutputCollector;
        readonly onOutput?: (channel: "stdout" | "stderr", text: string) => void;
        readonly sandbox?: {
            readonly policy: string;
            readonly env: NodeJS.ProcessEnv;
        };
    },
): Promise<CommandOutcome> {
    return new Promise((resolvePromise, rejectPromise) => {
        const child = options.sandbox !== undefined
            ? spawn(
                SANDBOX_EXEC_PATH,
                ["-p", options.sandbox.policy, "/bin/bash", "-c", command],
                {
                    cwd: options.cwd,
                    env: options.sandbox.env,
                    stdio: ["ignore", "pipe", "pipe"],
                    detached: true,
                },
            )
            : spawn(command, {
                cwd: options.cwd,
                env: options.env,
                shell: process.platform === "win32" ? true : "/bin/bash",
                stdio: ["ignore", "pipe", "pipe"],
                detached: process.platform !== "win32",
            });
        let settled = false;
        let timedOut = false;
        let terminationStarted = false;
        let graceTimer: NodeJS.Timeout | undefined;
        // POSIX 上信号发往整个受管进程组(组长 PID 即 PGID);Windows 不创建
        // 进程组,维持单进程信号路径。组已消失时的 ESRCH 静默忽略。
        const killManagedProcesses = (signal: NodeJS.Signals): void => {
            if (child.pid === undefined) {
                return;
            }

            if (process.platform === "win32") {
                child.kill(signal);
                return;
            }

            try {
                process.kill(-child.pid, signal);
            } catch (error) {
                if ((error as NodeJS.ErrnoException).code !== "ESRCH") {
                    throw error;
                }
            }
        };
        // 超时与 abort 共用同一双阶段终止:SIGTERM(整组)→ 固定宽限 →
        // SIGKILL(整组)。terminationStarted 保证幂等;宽限内 close 先到则由
        // settle 清除宽限计时,不升级 SIGKILL。
        const startTermination = (): void => {
            if (terminationStarted) {
                return;
            }

            terminationStarted = true;
            killManagedProcesses("SIGTERM");
            graceTimer = setTimeout(() => {
                killManagedProcesses("SIGKILL");
            }, BASH_TERMINATION_GRACE_MS);
        };
        const timer = setTimeout(() => {
            timedOut = true;
            startTermination();
        }, options.timeoutMs);
        const onAbort = (): void => {
            startTermination();
        };
        const cleanup = (): void => {
            clearTimeout(timer);

            if (graceTimer !== undefined) {
                clearTimeout(graceTimer);
            }

            options.signal?.removeEventListener("abort", onAbort);
        };
        const settle = (callback: () => void): void => {
            if (settled) {
                return;
            }

            settled = true;
            cleanup();
            callback();
        };

        child.stdout.setEncoding("utf8");
        child.stderr.setEncoding("utf8");
        child.stdout.on("data", (chunk: string) => {
            options.stdout.push(chunk);
            options.onOutput?.("stdout", chunk);
        });
        child.stderr.on("data", (chunk: string) => {
            options.stderr.push(chunk);
            options.onOutput?.("stderr", chunk);
        });
        child.on("error", (error: Error) => {
            settle(() => {
                rejectPromise(error);
            });
        });
        child.on("close", (code: number | null, signal: NodeJS.Signals | null) => {
            settle(() => {
                resolvePromise({ timedOut, exitCode: code, signal });
            });
        });
        options.signal?.addEventListener("abort", onAbort, { once: true });
    });
}

/**
 * 在指定 workspaceRoot 内执行 bash 命令的 Tool。
 *
 * @remarks
 * 非 Windows 平台通过 `/bin/bash -c` 执行，`cwd` 固定为 workspaceRoot 的
 * 真实路径。绑定附加工作区根目录时，它们在 macOS Seatbelt 策略内按主根同一
 * 档位放行读写，其 `.git` 同样拒绝普通命令写入。
 * 命令带超时（默认 30 秒，输入可在 120 秒上限内覆盖），超时与
 * 中止共用同一双阶段终止：先向整个受管进程组发送 SIGTERM，固定宽限
 * （内部常量，约 2 秒）后升级 SIGKILL，因此命令连同后台派生进程最迟在
 * `timeoutMs` 加固定宽限内终止并返回；主动脱离进程组（如 `setsid`）的
 * 进程不受管。Windows 平台不创建进程组，维持对直接子进程的现有单进程
 * 终止。stdout 与 stderr 以流式方式持续消费，各自
 * 只保留尾部 10000 字符并以省略标记标注被丢弃的前缀；输出超量不会终止
 * 命令，收集内存不随输出总量增长。退出码 0 返回包含截断输出的
 * `success`；非零退出码与超时分别返回 `COMMAND_FAILED` 和
 * `COMMAND_TIMEOUT` 领域 failure，输出进入 message。命令副作用不可幂等
 * 重放，因此声明为 `manual`：进程中断后未完成的 Action 转为
 * `outcome_unknown` 等待用户决定。命令环境优先使用 `LAZYGOAL_RG_PATH`
 * 指定的 `rg`，否则使用随 `@vscode/ripgrep` 分发的二进制；两者都不可用时
 * 保留宿主 `PATH` 供搜索命令降级。解析出的路径会前插到子命令 `PATH`，
 * 并通过同名环境变量提供诊断。该 Tool 不限制命令内容本身、不控制
 * 并发数，也不对外部系统承诺 exactly-once。
 *
 * @example
 * ```ts
 * const tool = new BashTool("/workspace/project");
 * const result = await tool.execute({
 *   actionId: "action-1",
 *   input: { command: "ls -1", timeoutMs: 5000 },
 * });
 * ```
 */
export class BashTool implements BoundTool<BashInput> {
    readonly definition: BoundToolDefinition<BashInput> = {
        id: BASH_TOOL_ID,
        description: "Run a bash command in the workspace and return bounded stdout and stderr. Use short, non-interactive commands. Redirect large output to a file before running if the full result is needed. Set timeoutMs within the remaining task time and reserve time to verify results.",
        discoveryAliases: [
            "shell command", "run command", "run a command", "execute command", "execute a command",
            "run tests", "run the tests", "run unit tests", "run the test suite",
            "execute tests", "execute the tests", "run node test", "run node tests",
            "run npm test", "执行命令", "运行命令", "shell 命令", "shell命令",
            "运行测试", "执行测试", "运行单元测试", "执行单元测试",
        ],
        inputBinding: bashInputBinding,
        isReadOnly: false,
    };

    readonly replayPolicy = "manual" as const;

    private readonly workspaceRoot: string;
    private readonly additionalRoots: readonly string[];
    private readonly enableSeatbelt: boolean;
    private readonly truncationMode: "tail" | "head_tail";
    private readonly failedCommands = new Map<string, { version: number; lastErrorSummary: string; workspaceStamp?: string }>();

    /**
     * @param workspaceRoot - 命令执行时的工作区主根目录，可为相对或绝对路径。
     * @param options - 可选配置项，控制附加工作区根目录、操作系统级沙箱与截断模式。
     * @throws workspaceRoot 为空字符串，或附加根目录不是绝对路径时抛出 Error。
     */
    constructor(workspaceRoot: string, options?: BashToolOptions) {
        if (workspaceRoot.trim() === "") {
            throw new Error("workspaceRoot must be non-empty");
        }

        this.workspaceRoot = resolve(workspaceRoot);
        this.additionalRoots = options?.additionalRoots ?? [];
        this.enableSeatbelt = options?.enableSeatbelt ?? true;
        this.truncationMode = options?.truncationMode ?? "head_tail";
    }

    /**
     * 校验严格的 `{ command, timeoutMs? }` 输入，不启动子进程。
     *
     * @param input - 已由 Input Contract 解析的结构化输入。
     * @returns 领域语义合法性；`command` 不能为空白，`timeoutMs` 为可选正整数。
     */
    validate(input: BashInput): ToolValidationResult {
        return this.checkSemantics(input);
    }

    private checkSemantics(parsed: BashInput): ToolValidationResult {
        if (parsed.command.trim() === "") {
            return invalidInput("bash.command must not be empty", ["command"]);
        }

        if (parsed.command.includes("\0")) {
            return invalidInput("bash.command must not contain NUL characters", ["command"]);
        }

        if (parsed.sandboxAccess !== undefined) {
            const { files, network } = parsed.sandboxAccess;

            if (files !== undefined) {
                for (const [index, file] of files.entries()) {
                    if (file.path.trim() === "") {
                        return invalidInput("sandboxAccess.files.path must not be empty", ["sandboxAccess", "files", index, "path"]);
                    }
                    if (file.path.includes("\0")) {
                        return invalidInput("sandboxAccess.files.path must not contain NUL characters", ["sandboxAccess", "files", index, "path"]);
                    }
                    if (file.purpose.trim() === "") {
                        return invalidInput("sandboxAccess.files.purpose must not be empty", ["sandboxAccess", "files", index, "purpose"]);
                    }
                }
            }

            if (network !== undefined) {
                if (network.targets.length === 0) {
                    return invalidInput("sandboxAccess.network.targets must not be an empty list", ["sandboxAccess", "network", "targets"]);
                }
                for (const [index, target] of network.targets.entries()) {
                    if (target.trim() === "") {
                        return invalidInput("sandboxAccess.network.targets must not contain empty targets", ["sandboxAccess", "network", "targets", index]);
                    }
                }
                if (network.purpose.trim() === "") {
                    return invalidInput("sandboxAccess.network.purpose must not be empty", ["sandboxAccess", "network", "purpose"]);
                }
            }
        }

        return { ok: true };
    }

    /**
     * 派生本次 Bash 执行所需的沙箱访问申请。
     *
     * @param input - 已通过 Input Contract 校验的 Bash 输入。
     * @returns 模型在 `sandboxAccess` 中声明的文件与网络访问申请。
     */
    resolveSandboxAccess(input: BashInput) {
        return input.sandboxAccess;
    }

    /**
     * 执行一次已通过校验的 bash 命令。
     *
     * @param request - Action ID 与 `{ command, timeoutMs? }` 输入。
     * @param control - 当前 Run 推进调用共享的中止控制；中止会触发与超时相同的双阶段进程组终止。
     * @returns 截断输出组成的成功或命令领域失败 Observation。
     * @throws workspaceRoot 无法解析或 shell 无法启动等基础设施异常；中止时抛出
     *   `ExecutionAbortedError`。
     */
    async execute(
        request: ToolExecutionRequest<BashInput>,
        control?: ExecutionControl,
    ): Promise<ToolObservation> {
        return this.executeInternal(request, control);
    }

    /**
     * 流式执行一次 bash 命令，并在最终 Observation 前产出 stdout/stderr 分片。
     *
     * @param request - Action ID 与已解析的命令输入。
     * @param control - 当前 Run 的中止控制；中止仍传播 `ExecutionAbortedError`。
     * @returns 输出分片以及恰好一个 completed Observation；分片不改变最终截断规则。
     * @throws 与 `execute` 相同的校验、基础设施和中止异常。
     */
    async *stream(
        request: ToolExecutionRequest<BashInput>,
        control?: ExecutionControl,
    ): AsyncIterable<ToolStreamEvent> {
        const queue = new AsyncPushQueue<ToolStreamEvent>();
        void this.executeInternal(
            request,
            control,
            (channel, text) => queue.push({ kind: "output", channel, text }),
        ).then(
            (observation) => queue.push({ kind: "completed", observation }),
            (error) => queue.fail(error),
        ).finally(() => queue.close());

        for await (const event of queue) {
            yield event;
        }
    }

    private async executeInternal(
        request: ToolExecutionRequest<BashInput>,
        control?: ExecutionControl,
        onOutput?: (channel: "stdout" | "stderr", text: string) => void,
    ): Promise<ToolObservation> {
        throwIfAborted(control);
        const input = request.input;
        const check = request.context !== undefined && input.sandboxAccess === undefined
            ? verificationKind(input.command) : undefined;
        const test = check === "test" ? parseNodeTestInvocation(input.command) : undefined;
        const paths = test?.paths ?? [];

        const currentVersion = getWorkspaceVersion(this.workspaceRoot);
        const priorFailure = this.failedCommands.get(input.command);
        let updatedTestStamp: string | undefined;
        if (priorFailure !== undefined && priorFailure.version === currentVersion) {
            if (check !== undefined && priorFailure.workspaceStamp !== undefined) {
                const root = await realpath(this.workspaceRoot);
                updatedTestStamp = (await readVerificationWorkspace(root, paths, control?.signal))?.stamp;
                throwIfAborted(control);
            }
            if (updatedTestStamp === undefined || updatedTestStamp === priorFailure.workspaceStamp) {
                return {
                    kind: "failure",
                    code: "REPEATED_COMMAND_BLOCKED",
                    message: `This command previously failed and no workspace change has been confirmed since then. Change the relevant files before running it again. Previous error summary: ${priorFailure.lastErrorSummary}`,
                    retryable: false,
                };
            }
        }

        const timeoutMs = input.timeoutMs ?? BASH_DEFAULT_TIMEOUT_MS;
        const resolvedRoot = await realpath(this.workspaceRoot);
        const bundledRgPath = await resolveBundledRgPath();
        const commandEnv = createSearchEnvironment(process.env, bundledRgPath);
        throwIfAborted(control);

        const stdout = this.truncationMode === "tail"
            ? createTailCollector(BASH_MAX_OUTPUT_CHARS)
            : createHeadTailCollector(BASH_HEAD_CHARS, BASH_TAIL_CHARS);
        const stderr = this.truncationMode === "tail"
            ? createTailCollector(BASH_MAX_OUTPUT_CHARS)
            : createHeadTailCollector(BASH_HEAD_CHARS, BASH_TAIL_CHARS);

        const hasFiles = input.sandboxAccess?.files !== undefined && input.sandboxAccess.files.length > 0;
        const hasNetwork = input.sandboxAccess?.network !== undefined && input.sandboxAccess.network.targets.length > 0;
        const requiresExtraAccess = hasFiles || hasNetwork;

        const isPlanValid = request.plan !== undefined
            && (request.plan.actionId === undefined || request.plan.actionId === request.actionId)
            && await matchesWorkspaceRoot(
                [this.workspaceRoot, ...this.additionalRoots],
                request.plan.workspaceRoot,
            );

        if (requiresExtraAccess && !isPlanValid) {
            return {
                kind: "failure",
                code: "SANDBOX_APPROVAL_REQUIRED",
                message: "This command requests extra sandbox file or network access and requires permission approval before execution.",
                retryable: false,
            };
        }

        let privateTmpDir: string | undefined;
        let sandboxRunOptions: { policy: string; env: NodeJS.ProcessEnv } | undefined;

        if (process.platform === "darwin" && this.enableSeatbelt) {
            if (!isSeatbeltSupported()) {
                return {
                    kind: "failure",
                    code: "SANDBOX_UNAVAILABLE",
                    message: "macOS Seatbelt sandbox is unavailable; refusing unsandboxed execution.",
                    retryable: false,
                };
            }

            privateTmpDir = await createPrivateTmpDir();
            const canonicalAdditionalRoots = await resolveWorkspaceRootPaths(this.additionalRoots);
            const protectedPaths = await resolveGitProtectionPaths(resolvedRoot, canonicalAdditionalRoots);

            const extraReadPaths = [
                ...(isPlanValid
                    ? request.plan?.scope.extraFiles
                        .filter((f) => f.access === "read" || f.access === "write")
                        .map((f) => f.canonicalPath) ?? []
                    : []),
                ...(bundledRgPath === undefined ? [] : [bundledRgPath]),
            ];
            const extraWritePaths = isPlanValid
                ? request.plan?.scope.extraFiles
                    .filter((f) => f.access === "write")
                    .map((f) => f.canonicalPath)
                : undefined;
            const network = isPlanValid ? (request.plan?.scope.network ?? "none") : "none";

            const policy = buildSeatbeltPolicy({
                canonicalWorkspaceRoot: resolvedRoot,
                additionalWorkspaceRoots: canonicalAdditionalRoots,
                privateTmpDir,
                protectedPaths,
                ...(extraReadPaths.length === 0 ? {} : { extraReadPaths }),
                ...(extraWritePaths !== undefined ? { extraWritePaths } : {}),
                network,
            });
            const filteredEnv = filterSandboxEnvironment({
                workspaceRoot: resolvedRoot,
                privateTmpDir,
            });
            const env = createSearchEnvironment(filteredEnv, bundledRgPath);

            sandboxRunOptions = { policy, env };
        }

        const stampBefore = check === undefined || check === "build" ? undefined
            : updatedTestStamp ?? (await readVerificationWorkspace(resolvedRoot, paths, control?.signal))?.stamp;
        let outcome: CommandOutcome;
        try {
            throwIfAborted(control);
            outcome = await runShellCommand(input.command, {
                cwd: resolvedRoot,
                timeoutMs,
                env: commandEnv,
                ...(control?.signal === undefined
                    ? {}
                    : { signal: control.signal }),
                stdout,
                stderr,
                ...(onOutput === undefined ? {} : { onOutput }),
                ...(sandboxRunOptions === undefined ? {} : { sandbox: sandboxRunOptions }),
            });
        } catch (error) {
            throwIfAborted(control);
            return {
                kind: "failure",
                code: "SANDBOX_FAILURE",
                message: `Failed to start command: ${(error as Error).message}`,
                retryable: false,
            };
        } finally {
            if (privateTmpDir !== undefined) {
                await cleanupPrivateTmpDir(privateTmpDir);
            }
        }

        throwIfAborted(control);

        const truncatedStdout = stdout.result();
        const truncatedStderr = stripSandboxToolchainNoise(stderr.result());
        const output = combineOutput(truncatedStdout, truncatedStderr);
        const suffix = output === "" ? "" : `: ${output}`;
        const stdoutTruncation = stdout.truncation();
        const stderrTruncation = stderr.truncation();
        const outputTruncation = stdoutTruncation === undefined && stderrTruncation === undefined
            ? undefined
            : {
                ...(stdoutTruncation === undefined ? {} : { stdout: stdoutTruncation }),
                ...(stderrTruncation === undefined ? {} : { stderr: stderrTruncation }),
            };

        if (outcome.timedOut) {
            this.failedCommands.set(input.command, {
                version: currentVersion,
                lastErrorSummary: suffix.slice(0, 300),
            });
            return {
                kind: "failure",
                code: "COMMAND_TIMEOUT",
                message: `Command timed out after ${timeoutMs}ms${suffix}`,
                retryable: true,
                ...(outputTruncation === undefined ? {} : { details: { outputTruncation } }),
            };
        }

        const stampAfter = check === undefined ? undefined
            : (await readVerificationWorkspace(resolvedRoot, paths, control?.signal))?.stamp;
        const verificationStamp = check === "build" || stampBefore === stampAfter ? stampAfter : undefined;
        const receipt = test === undefined && verificationStamp !== undefined ? { verificationStamp } : {};
        const nodeTestResult = test === undefined || typeof outcome.exitCode !== "number" ? undefined : {
            exitCode: outcome.exitCode,
            counts: readNodeTestCounts(truncatedStdout) ?? null,
            workspaceStamp: verificationStamp ?? null,
        };
        throwIfAborted(control);

        if (outcome.exitCode === 0) {
            this.failedCommands.delete(input.command);
            return {
                kind: "success",
                output: {
                    exitCode: 0,
                    ...receipt,
                    stdout: truncatedStdout,
                    stderr: truncatedStderr,
                    ...(outputTruncation === undefined ? {} : { outputTruncation }),
                    ...(nodeTestResult === undefined ? {} : { nodeTestResult }),
                },
                summary: "Command succeeded",
            };
        }

        if (outcome.exitCode === 1 && isRipgrepInvocation(input.command)) {
            this.failedCommands.delete(input.command);
            return {
                kind: "success",
                output: {
                    exitCode: 1,
                    stdout: truncatedStdout,
                    stderr: truncatedStderr,
                    ...(outputTruncation === undefined ? {} : { outputTruncation }),
                },
                summary: "No matches found (rg exit code 1)",
            };
        }

        this.failedCommands.set(input.command, {
            version: currentVersion,
            lastErrorSummary: suffix.slice(0, 300),
            ...(verificationStamp === undefined ? {} : { workspaceStamp: verificationStamp }),
        });

        if (typeof outcome.exitCode === "number") {
            return {
                kind: "failure",
                code: "COMMAND_FAILED",
                message: `Command exited with code ${outcome.exitCode}${suffix}`,
                retryable: true,
                ...(nodeTestResult === undefined && verificationStamp === undefined && outputTruncation === undefined ? {} : {
                    details: {
                        ...receipt,
                        ...(nodeTestResult === undefined ? {} : { nodeTestResult }),
                        ...(outputTruncation === undefined ? {} : { outputTruncation }),
                    },
                }),
            };
        }

        return {
            kind: "failure",
            code: "COMMAND_FAILED",
            message: `Command terminated by signal ${outcome.signal ?? "unknown"}${suffix}`,
            retryable: true,
            ...(outputTruncation === undefined ? {} : { details: { outputTruncation } }),
        };
    }
}
