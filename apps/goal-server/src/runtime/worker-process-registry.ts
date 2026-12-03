import { createHash, randomBytes } from "node:crypto";
import { lstat, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { WorkerProgress } from "./worker-process";
import { WorkerExecutionUnavailableError } from "./worker-execution-error";

const SOCKET_FILE_PREFIX = "lgw-";
const SOCKET_FILE_SUFFIX = ".sock";

/**
 * 可重新认证 Worker 进程所需的私有注册信息。
 *
 * @remarks
 * `secret` 只允许保存在权限受限的 Worker 注册文件中，并通过子进程环境传给对应
 * Worker。PID 仅用于观察，不参与身份认证；重新接管必须通过 Unix socket 挑战握手。
 *
 * @example
 * ```ts
 * const registration = await createWorkerProcessRegistration(dataDirectory, workerId, generation);
 * ```
 */
export interface WorkerProcessRegistration {
    readonly workerId: string;
    readonly generation: string;
    readonly socketPath: string;
    readonly journalPath: string;
    readonly secret: string;
    readonly cwd: string;
    readonly workspaceIdentityRoot: string;
    readonly projectRoot: string;
    readonly executionRoot: string;
    /** 该 Worker 的工具与沙箱可访问的其他已挂载目录；没有附加目录时为空数组。 */
    readonly additionalRoots: readonly string[];
}

/**
 * Worker 在本地登记的未确认进度消息。
 *
 * @remarks
 * 只有 Supervisor 将该进度及 Goal 队列状态持久化后，才会通过消息身份确认并从
 * Worker outbox 中删除。
 *
 * @example
 * ```ts
 * const event: WorkerOfflineProgress = { requestId: "request-1", goalId: "goal-1", result };
 * ```
 */
export interface WorkerOfflineProgress {
    readonly requestId: string;
    readonly goalId: string;
    readonly result: WorkerProgress;
    readonly kind: "advance-result" | "permission-result" | "cancel-result" | "interaction-result" | "resume-result";
}

function registryDirectory(dataDirectory: string): string {
    return join(dataDirectory, "worker-processes");
}

function registrationFile(dataDirectory: string, workerId: string): string {
    return join(registryDirectory(dataDirectory), `${createHash("sha256").update(workerId).digest("hex")}.json`);
}

/**
 * Worker 本地通道无法生成可用的 socket 路径。
 *
 * @remarks
 * `reason` 为 `length` 表示所有可用根下的路径都超出平台上限；为 `root` 表示没有任何
 * 可复用的私有根或目录根。`pathLength` 与实际平台上限只用于服务端诊断，不包含路径本身。
 *
 * @example
 * ```ts
 * throw new WorkerSocketPathError("length", 124, 103);
 * ```
 */
export class WorkerSocketPathError extends Error {
    readonly code = "WORKER_SOCKET_PATH_UNUSABLE" as const;

    /**
     * @param reason - 失败类别：长度超限或没有可用根。
     * @param pathLength - 已尝试的最小候选路径字节长度。
     * @param limit - 当前平台的 socket 路径可用字节上限。
     */
    constructor(
        readonly reason: "length" | "root",
        readonly pathLength: number,
        readonly limit: number,
    ) {
        super(reason === "length"
            ? `Worker socket path is ${pathLength} bytes, exceeding the ${limit}-byte platform limit`
            : `No usable Worker socket root exists for a ${pathLength}-byte path within the ${limit}-byte platform limit`);
        this.name = "WorkerSocketPathError";
    }
}

/**
 * Worker socket 路径解析的测试与平台覆盖项。
 *
 * @remarks
 * 默认在 POSIX 上先尝试仅当前用户可访问的 `/tmp/lazygoal-<uid>`，再回退到
 * `os.tmpdir()`；覆盖项用于在不修改 `TMPDIR` 的前提下验证回退、属主与长度行为。
 *
 * @example
 * ```ts
 * const options: WorkerSocketPathOptions = { privateRoots: ["/tmp/lazygoal-501"], fallbackRoots: ["/tmp"], limit: 103 };
 * ```
 */
export interface WorkerSocketPathOptions {
    /** 优先尝试的私有根；必须由期望用户拥有、不是符号链接且仅本人可访问。 */
    readonly privateRoots?: readonly string[];
    /** 私有根不可用时依次尝试的目录根；只要求是已存在的目录。 */
    readonly fallbackRoots?: readonly string[];
    /** 覆盖平台可用字节上限。 */
    readonly limit?: number;
    /** 私有根的期望属主；省略时使用当前进程用户。 */
    readonly expectedUid?: number;
}

/**
 * 解析当前平台的 socket 路径可用字节上限。
 *
 * @param platform - 目标平台；省略时使用当前进程平台。
 * @returns `sun_path` 可用字节数，已为结尾 NUL 预留空间。
 * @example
 * ```ts
 * const limit = workerSocketPathLimit("darwin");
 * ```
 */
export function workerSocketPathLimit(platform: NodeJS.Platform = process.platform): number {
    if (platform === "darwin") return 103;
    if (platform === "linux") return 107;
    return 100;
}

/**
 * 为一次 Worker 注册解析可用的 Unix socket 路径。
 *
 * @remarks
 * 路径由固定摘要命名，因此需要缩短的是根目录而不是文件名。解析按可用根顺序返回
 * 第一个字节长度不超限的候选，不会静默截断。POSIX 默认先创建仅当前用户可访问的短
 * 私有根，再回退到平台临时目录；私有根已存在但不是目录、是符号链接、属主不符或不
 * 具有仅本人权限时跳过。所有根都不可用或候选都超限时抛出 {@link WorkerSocketPathError}。
 *
 * @param dataDirectory - 当前 LazyGoal 数据目录；参与 Worker 身份的摘要计算。
 * @param workerId - 新 Worker 的稳定逻辑身份。
 * @param options - 根目录、长度上限与期望属主的覆盖项。
 * @returns 未超过当前平台上限的 socket 路径。
 * @throws WorkerSocketPathError 当没有可用根或所有候选路径超限时抛出。
 * @example
 * ```ts
 * const socketPath = await resolveWorkerSocketPath(dataDirectory, workerId);
 * ```
 */
export async function resolveWorkerSocketPath(
    dataDirectory: string,
    workerId: string,
    options?: WorkerSocketPathOptions,
): Promise<string> {
    const limit = options?.limit ?? workerSocketPathLimit();
    const uid = options?.expectedUid ?? process.getuid?.();
    const privateRoots = options?.privateRoots ?? defaultPrivateRoots(uid);
    const fallbackRoots = options?.fallbackRoots ?? [tmpdir()];
    const fileName = socketFileName(dataDirectory, workerId);
    let shortest: number | undefined;
    let usableRootSeen = false;
    const consider = (candidate: string): number => {
        const length = Buffer.byteLength(candidate);
        shortest = shortest === undefined ? length : Math.min(shortest, length);
        return length;
    };
    for (const root of privateRoots) {
        const candidate = join(root, fileName);
        if (consider(candidate) > limit) continue;
        if (!await preparePrivateRoot(root, uid)) continue;
        usableRootSeen = true;
        return candidate;
    }
    for (const root of fallbackRoots) {
        const candidate = join(root, fileName);
        const fits = consider(candidate) <= limit;
        if (!await isDirectory(root)) continue;
        usableRootSeen = true;
        if (fits) return candidate;
    }
    throw new WorkerSocketPathError(usableRootSeen ? "length" : "root", shortest ?? Buffer.byteLength(join(tmpdir(), fileName)), limit);
}

function socketFileName(dataDirectory: string, workerId: string): string {
    const digest = createHash("sha256").update(`${resolve(dataDirectory)}\0${workerId}`).digest("hex").slice(0, 32);
    return `${SOCKET_FILE_PREFIX}${digest}${SOCKET_FILE_SUFFIX}`;
}

function defaultPrivateRoots(uid: number | undefined): readonly string[] {
    return process.platform === "win32" || uid === undefined ? [] : [join("/tmp", `lazygoal-${uid}`)];
}

async function preparePrivateRoot(root: string, uid: number | undefined): Promise<boolean> {
    if (uid === undefined) return false;
    try {
        await mkdir(root, { mode: 0o700 });
    } catch (error) {
        if (!isAlreadyExists(error)) throw error;
    }
    let stats: Awaited<ReturnType<typeof lstat>>;
    try {
        stats = await lstat(root);
    } catch (error) {
        if (isMissing(error)) return false;
        throw error;
    }
    return stats.isDirectory() && stats.uid === uid && (stats.mode & 0o777) === 0o700;
}

async function isDirectory(root: string): Promise<boolean> {
    try {
        return (await lstat(root)).isDirectory();
    } catch (error) {
        if (isMissing(error)) return false;
        throw error;
    }
}

function isAlreadyExists(error: unknown): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === "EEXIST";
}

/**
 * 为新 Worker 创建可恢复的本机通道登记。
 *
 * @remarks
 * 附加根随注册一起持久化，重新接管同一 Worker 时按它启动时的根集合恢复，不会因为主目录或
 * 挂载列表变化而改变正在运行的 Worker 的访问范围。
 *
 * @param dataDirectory - 当前 LazyGoal 数据目录。
 * @param workerId - 新 Worker 的稳定逻辑身份。
 * @param generation - 此 OS 进程代次。
 * @param workspace - 已授权的项目与执行工作区。
 * @param additionalRoots - 工具与沙箱可访问的其他已挂载目录绝对路径。
 * @returns 已以私有权限持久化的注册信息。
 * @throws 身份冲突或文件系统写入失败时抛出。
 */
export async function createWorkerProcessRegistration(
    dataDirectory: string,
    workerId: string,
    generation: string,
    workspace: { readonly projectRoot: string; readonly executionRoot: string },
    additionalRoots: readonly string[],
): Promise<WorkerProcessRegistration> {
    if (!workerId.trim() || !generation.trim()) throw new Error("Worker identity is required");
    const directory = registryDirectory(dataDirectory);
    let socketPath: string;
    try {
        await mkdir(directory, { recursive: true, mode: 0o700 });
        socketPath = await resolveWorkerSocketPath(dataDirectory, workerId);
    } catch (error) {
        throw registrationError(error);
    }
    const registration: WorkerProcessRegistration = {
        workerId,
        generation,
        socketPath,
        journalPath: join(directory, `${createHash("sha256").update(workerId).digest("hex")}.journal.json`),
        secret: randomBytes(32).toString("hex"),
        cwd: workspace.executionRoot,
        workspaceIdentityRoot: workspace.projectRoot,
        projectRoot: workspace.projectRoot,
        executionRoot: workspace.executionRoot,
        additionalRoots: [...additionalRoots],
    };
    const path = registrationFile(dataDirectory, workerId);
    const temporary = `${path}.${randomBytes(8).toString("hex")}.tmp`;
    try {
        await writeFile(temporary, JSON.stringify(registration), { mode: 0o600, flag: "wx" });
        await rename(temporary, path);
    } catch (error) {
        await rm(temporary, { force: true }).catch(() => undefined);
        throw registrationError(error);
    }
    return registration;
}

function registrationError(error: unknown): WorkerExecutionUnavailableError {
    return error instanceof WorkerExecutionUnavailableError
        ? error
        : new WorkerExecutionUnavailableError("registration", error instanceof Error ? error.message : "Worker registration failed");
}

/**
 * 列出格式有效的 Worker 注册记录，供 Supervisor 恢复扫描。
 *
 * @param dataDirectory - 当前 LazyGoal 数据目录。
 * @returns 已持久化的注册记录；单个损坏文件会被忽略，不影响其他记录。
 */
export async function listWorkerProcessRegistrations(dataDirectory: string): Promise<readonly WorkerProcessRegistration[]> {
    const directory = registryDirectory(dataDirectory);
    let names: string[];
    try { names = await readdir(directory); } catch (error) {
        if (isMissing(error)) return [];
        throw error;
    }
    const records: WorkerProcessRegistration[] = [];
    for (const name of names.filter((item) => item.endsWith(".json") && !item.endsWith(".journal.json")).sort()) {
        try {
            const parsed: unknown = JSON.parse(await readFile(join(directory, name), "utf8"));
            if (!isRegistration(parsed)) continue;
            records.push(parsed);
        } catch {
            // Corrupt registrations cannot authenticate a process and are not recovery evidence.
        }
    }
    return records;
}

/**
 * 删除已确认正常关闭的 Worker 注册信息。
 *
 * @param dataDirectory - 当前 LazyGoal 数据目录。
 * @param workerId - 已关闭 Worker 的逻辑身份。
 */
export async function removeWorkerProcessRegistration(dataDirectory: string, workerId: string): Promise<void> {
    const digest = createHash("sha256").update(workerId).digest("hex");
    const directory = registryDirectory(dataDirectory);
    await Promise.all([
        rm(join(directory, `${digest}.json`), { force: true }),
        rm(join(directory, `${digest}.journal.json`), { force: true }),
    ]);
}

/**
 * 删除已确证退出 Worker 的可连接注册文件，保留其离线日志供后续审计。
 *
 * @param dataDirectory - 当前 LazyGoal 数据目录。
 * @param workerId - 已确证退出的 Worker 身份。
 * @throws 文件系统删除失败时抛出。
 */
export async function removeWorkerRegistration(dataDirectory: string, workerId: string): Promise<void> {
    const digest = createHash("sha256").update(workerId).digest("hex");
    await rm(join(registryDirectory(dataDirectory), `${digest}.json`), { force: true });
}

function isRegistration(value: unknown): value is WorkerProcessRegistration {
    if (typeof value !== "object" || value === null) return false;
    const item = value as Record<string, unknown>;
    return ["workerId", "generation", "socketPath", "journalPath", "secret", "cwd", "workspaceIdentityRoot", "projectRoot", "executionRoot"]
        .every((key) => typeof item[key] === "string" && (item[key] as string).trim().length > 0)
        && Array.isArray(item.additionalRoots)
        && item.additionalRoots.every((root: unknown) => typeof root === "string" && root.trim().length > 0);
}

function isMissing(error: unknown): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}
