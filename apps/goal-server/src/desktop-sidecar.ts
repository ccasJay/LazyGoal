import { createDesktopHttpServer } from "./desktop-http";
import { createDesktopPreviewHttpServer } from "./desktop-preview-http";

/** Sidecar 控制协议版本；Rust 与 Node 必须精确一致。 */
export const SIDECAR_PROTOCOL = 1 as const;

/** 就绪行前缀；Rust 逐行扫描 stdout，忽略其它行。 */
export const SIDECAR_READY_PREFIX = "LAZYGOAL_SIDECAR_READY ";

/** 关闭完成行；只在 READY 之后出现。 */
export const SIDECAR_CLOSED_LINE = "LAZYGOAL_SIDECAR_CLOSED";

/** 单条控制行的最大长度；超过即视为协议错误。 */
export const MAX_SIDECAR_LINE_LENGTH = 64 * 1024;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/**
 * Rust 通过 stdin 发送的启动命令。
 *
 * @remarks
 * 令牌只经 stdin 交付，不写入 argv 或环境变量。`token` 必须是 32 字节的
 * base64url 文本，即 43 个无填充字符。
 *
 * @example
 * ```ts
 * const command: SidecarStartCommand = { kind: "start", protocol: 1, token: "..." };
 * ```
 */
export interface SidecarStartCommand {
    readonly kind: "start";
    readonly protocol: 1;
    readonly token: string;
}

/**
 * Rust 通过 stdin 请求关闭 sidecar。
 *
 * @example
 * ```ts
 * const command: SidecarShutdownCommand = { kind: "shutdown" };
 * ```
 */
export interface SidecarShutdownCommand {
    readonly kind: "shutdown";
}

/** Sidecar 控制命令。 */
export type SidecarCommand = SidecarStartCommand | SidecarShutdownCommand;

/** 控制行被拒绝的稳定原因；用于 stderr 诊断，不回显原始行。 */
export type SidecarCommandRejection =
    | "invalid_json"
    | "unsupported_protocol"
    | "invalid_token"
    | "unknown_command";

/**
 * 控制行解析结果。
 *
 * @example
 * ```ts
 * const result = parseSidecarCommand('{"kind":"shutdown"}');
 * if (result.ok) console.log(result.command.kind);
 * ```
 */
export type SidecarCommandParseResult =
    | { readonly ok: true; readonly command: SidecarCommand }
    | { readonly ok: false; readonly reason: SidecarCommandRejection };

/**
 * 解析一行 sidecar 控制命令。
 *
 * @remarks
 * 只接受 `start` 与 `shutdown`。`start` 要求协议版本精确匹配，且令牌符合
 * 32 字节 base64url 形式。失败只返回稳定原因，调用方不得记录原始行，因为
 * 该行可能包含令牌。
 *
 * @param line - 不含换行符的一行 stdin 文本。
 * @returns 解析后的命令或稳定的拒绝原因。
 * @example
 * ```ts
 * const result = parseSidecarCommand('{"kind":"shutdown"}');
 * ```
 */
export function parseSidecarCommand(line: string): SidecarCommandParseResult {
    let value: unknown;
    try {
        value = JSON.parse(line);
    } catch {
        return { ok: false, reason: "invalid_json" };
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return { ok: false, reason: "unknown_command" };
    }
    const record = value as Record<string, unknown>;
    if (record.kind === "shutdown") return { ok: true, command: { kind: "shutdown" } };
    if (record.kind !== "start") return { ok: false, reason: "unknown_command" };
    if (record.protocol !== SIDECAR_PROTOCOL) return { ok: false, reason: "unsupported_protocol" };
    if (typeof record.token !== "string" || !TOKEN_PATTERN.test(record.token)) {
        return { ok: false, reason: "invalid_token" };
    }
    return { ok: true, command: { kind: "start", protocol: SIDECAR_PROTOCOL, token: record.token } };
}

/**
 * 把字节流切分为控制行。
 *
 * @remarks
 * 同时接受 `Buffer` 与字符串块；兼容 `\r\n`，并处理最后一行没有换行符的
 * 情况。未结束的单行超过 {@link MAX_SIDECAR_LINE_LENGTH} 时抛出。
 *
 * @param stream - 通常是 `process.stdin`。
 * @returns 逐行产出的异步生成器。
 * @throws 单条未结束的行超过长度上限时抛出。
 * @example
 * ```ts
 * for await (const line of readSidecarLines(process.stdin)) {
 *     console.log(parseSidecarCommand(line));
 * }
 * ```
 */
export async function* readSidecarLines(stream: NodeJS.ReadableStream): AsyncGenerator<string> {
    let buffer = "";
    for await (const chunk of stream) {
        buffer += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
        for (;;) {
            const newline = buffer.indexOf("\n");
            if (newline < 0) break;
            const line = buffer.slice(0, newline);
            if (line.length > MAX_SIDECAR_LINE_LENGTH) throw new Error("Sidecar control line is too long");
            yield stripCarriageReturn(line);
            buffer = buffer.slice(newline + 1);
        }
        if (buffer.length > MAX_SIDECAR_LINE_LENGTH) throw new Error("Sidecar control line is too long");
    }
    const tail = stripCarriageReturn(buffer);
    if (tail.length > 0) yield tail;
}

/**
 * 运行 sidecar 进程边界的完整生命周期。
 *
 * @remarks
 * 先读取 `start` 命令，再启动回环 HTTP 服务并写出 READY；随后等待 `shutdown`
 * 命令、stdin 结束或外部关闭信号。只有成功写出 READY 才写出 CLOSED。
 * 启动期间收到关闭时不写 READY，直接退出 1。所有诊断写入 `stderr`，`stdout`
 * 只承载协议行。
 *
 * @param options - 标准流、宿主环境与可选的外部关闭信号。
 * @returns 退出码：0 表示干净关闭，1 表示启动失败或关闭不完整。
 * @example
 * ```ts
 * const code = await runDesktopSidecar({
 *     stdin: process.stdin,
 *     stdout: process.stdout,
 *     stderr: process.stderr,
 *     env: process.env,
 * });
 * ```
 */
export async function runDesktopSidecar(options: DesktopSidecarRunOptions): Promise<number> {
    const log = (message: string): void => {
        options.stderr.write(`lazygoal sidecar: ${message}\n`);
    };
    const shutdown = Promise.withResolvers<void>();
    let shutdownRequested = false;
    let stopped = false;
    const lines = readSidecarLines(options.stdin);

    const requestShutdown = (): void => {
        shutdownRequested = true;
        shutdown.resolve();
    };

    if (options.shutdown !== undefined) {
        const signal = options.shutdown;
        void signal.then(requestShutdown, requestShutdown);
    }

    const stopReading = (): void => {
        if (stopped) return;
        stopped = true;
        const destroy = (options.stdin as { destroy?: () => void }).destroy;
        if (typeof destroy === "function") {
            try { destroy.call(options.stdin); } catch { /* The stream is already closed. */ }
        }
    };

    let server: Pick<ReturnType<typeof createDesktopPreviewHttpServer>, "start" | "close"> | undefined;
    try {
        let startLine: string | undefined;
        while (startLine === undefined) {
            const next = await Promise.race([
                lines.next(),
                shutdown.promise.then((): "shutdown" => "shutdown"),
            ]);
            if (next === "shutdown") {
                log("startup aborted before the start command");
                return 1;
            }
            if (next.done === true) {
                log("missing start command");
                return 1;
            }
            const line = next.value.trim();
            if (line.length > 0) startLine = line;
        }

        const parsed = parseSidecarCommand(startLine);
        if (!parsed.ok) {
            log(`invalid start command (${parsed.reason})`);
            return 1;
        }
        if (parsed.command.kind !== "start") {
            log("start command must precede shutdown");
            return 1;
        }

        try {
            const { token } = parsed.command;
            server = options.linuxPreview === true
                ? createDesktopPreviewHttpServer(token, options.env)
                : createDesktopHttpServer({ token, env: options.env });
        } catch (error) {
            log(`startup failed: ${errorMessage(error)}`);
            return 1;
        }

        const commands = (async (): Promise<void> => {
            try {
                for await (const commandLine of lines) {
                    const trimmed = commandLine.trim();
                    if (trimmed.length === 0) continue;
                    const result = parseSidecarCommand(trimmed);
                    if (!result.ok) {
                        log(`ignored command (${result.reason})`);
                        continue;
                    }
                    if (result.command.kind === "start") {
                        log("ignored duplicate start command");
                        continue;
                    }
                    requestShutdown();
                    return;
                }
                requestShutdown();
            } catch {
                requestShutdown();
            }
        })();

        let address;
        try {
            address = await server.start(0);
        } catch (error) {
            log(`HTTP startup failed: ${errorMessage(error)}`);
            await server.close().catch(() => undefined);
            return 1;
        }
        if (shutdownRequested) {
            await server.close().catch(() => undefined);
            return 1;
        }

        try {
            await writeLine(options.stdout, `${SIDECAR_READY_PREFIX}${JSON.stringify({
                protocol: SIDECAR_PROTOCOL,
                port: address.port,
                pid: process.pid,
            })}`);
        } catch (error) {
            log(`ready signal failed: ${errorMessage(error)}`);
            await server.close().catch(() => undefined);
            return 1;
        }

        await shutdown.promise;
        stopReading();
        await commands.catch(() => undefined);

        let code = 0;
        try {
            await server.close();
        } catch (error) {
            log(`shutdown incomplete: ${errorMessage(error)}`);
            code = 1;
        }
        try {
            await writeLine(options.stdout, SIDECAR_CLOSED_LINE);
        } catch (error) {
            if (code === 0) log(`closed signal failed: ${errorMessage(error)}`);
            code = 1;
        }
        return code;
    } finally {
        stopReading();
    }
}

/**
 * sidecar 运行器所需的进程边界输入。
 *
 * @example
 * ```ts
 * const options: DesktopSidecarRunOptions = {
 *     stdin: process.stdin, stdout: process.stdout, stderr: process.stderr, env: process.env,
 * };
 * ```
 */
export interface DesktopSidecarRunOptions {
    /** 接收 Rust 控制行的输入流。 */
    readonly stdin: NodeJS.ReadableStream;
    /** 只承载协议行的输出流。 */
    readonly stdout: NodeJS.WritableStream;
    /** 接收诊断信息的输出流。 */
    readonly stderr: NodeJS.WritableStream;
    /** 传给 HTTP 宿主的工作环境；Worker 入口覆盖变量由调用方设置。 */
    readonly env: NodeJS.ProcessEnv;
    /** 仅启动 Linux 预览服务，不接收项目、模型或 Goal 请求。 */
    readonly linuxPreview?: true;
    /** SIGTERM / SIGINT 等外部关闭信号；省略时只由控制行与 stdin 结束触发。 */
    readonly shutdown?: Promise<void> | undefined;
}

function stripCarriageReturn(line: string): string {
    return line.endsWith("\r") ? line.slice(0, -1) : line;
}

function writeLine(stream: NodeJS.WritableStream, line: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        stream.write(`${line}\n`, (error?: Error | null) => {
            if (error === undefined || error === null) resolve();
            else reject(error);
        });
    });
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
