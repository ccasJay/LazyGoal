import { createHash } from "node:crypto";
import { isRecord } from "../../contracts/src/index";
import { readVerifiedWorkspaceTextFile, verifyWorkspaceRoot } from "../../sandbox/src/index";

/**
 * 从项目环境只读发现的建议验收候选。
 *
 * @remarks
 * 候选只描述可解析的项目配置入口，不代表用户要求或执行授权；状态始终为未验证，
 * 执行方不得据此自动运行脚本、提升权限或判定任务完成。
 *
 * @example
 * ```ts
 * const candidate: ProjectAcceptanceCandidate = {
 *     id: "project:script:test", kind: "command", label: "package.json script \"test\"",
 *     command: "npm run test", sourcePath: "package.json",
 *     status: "unverified", executionAuthorization: "not_authorized",
 * };
 * ```
 */
export interface ProjectAcceptanceCandidate {
    /** 由来源路径与配置键派生的稳定身份。 */
    readonly id: string;
    /** 候选条件类型；脚本映射为 `command`，配置文件映射为 `requirement`。 */
    readonly kind: "command" | "requirement";
    /** 有界的候选说明，不含脚本正文或文件内容。 */
    readonly label: string;
    /** 可建议的入口命令；仅用于说明，不授予执行权限。 */
    readonly command?: string;
    /** 候选来源的相对路径。 */
    readonly sourcePath: "package.json" | "tsconfig.json";
    /** 只读发现得到的候选状态始终为未验证。 */
    readonly status: "unverified";
    /** 明确候选未获得自动执行授权。 */
    readonly executionAuthorization: "not_authorized";
}

/**
 * 只读项目环境发现结果。
 *
 * @remarks
 * 根不可访问、不是真实路径或不是目录时失败关闭为 `unavailable`；配置缺失、损坏、
 * 超限或受保护时按空候选或跳过处理，不抛出文件系统细节。整个发现不执行脚本、不创建
 * 子进程、不写入文件，也不调用模型。
 *
 * @example
 * ```ts
 * const discovery = await discoverProjectAcceptanceCandidates(root);
 * console.log(discovery.status, discovery.candidates.length);
 * ```
 */
export interface ProjectAcceptanceDiscovery {
    /** 根是否可访问；配置缺失或无效不改变 `available`。 */
    readonly status: "available" | "unavailable";
    /** 候选集合的内容摘要；不包含配置正文，`unavailable` 时为空串。 */
    readonly fingerprint: string;
    /** 有界的未验证建议候选。 */
    readonly candidates: readonly ProjectAcceptanceCandidate[];
}

const MAX_CONFIG_BYTES = 64 * 1024;
const MAX_SCRIPTS = 6;
const SAFE_SCRIPT_NAME = /^[A-Za-z0-9:_-]{1,48}$/u;
const SCRIPT_PRIORITY = ["test", "build", "lint", "typecheck", "check", "verify"] as const;

function unavailable(): ProjectAcceptanceDiscovery {
    return { status: "unavailable", fingerprint: "", candidates: [] };
}

function isInterestingScript(name: string): boolean {
    if (!SAFE_SCRIPT_NAME.test(name)) return false;
    return (SCRIPT_PRIORITY as readonly string[]).includes(name)
        || /^(?:test|build|lint|typecheck|check|verify):[A-Za-z0-9_-]{1,32}$/u.test(name);
}

function scriptRank(name: string): number {
    const index = (SCRIPT_PRIORITY as readonly string[]).indexOf(name);
    return index === -1 ? SCRIPT_PRIORITY.length : index;
}

function scriptCandidates(text: string | undefined): readonly ProjectAcceptanceCandidate[] {
    if (text === undefined) return [];
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return [];
    }
    if (!isRecord(parsed) || !isRecord(parsed.scripts)) return [];
    const names = Object.entries(parsed.scripts)
        .filter(([name, value]) => isInterestingScript(name) && typeof value === "string" && value.trim().length > 0)
        .map(([name]) => name)
        .sort((left, right) => scriptRank(left) - scriptRank(right) || (left < right ? -1 : left > right ? 1 : 0))
        .slice(0, MAX_SCRIPTS);
    return names.map((name) => ({
        id: `project:script:${name}`,
        kind: "command" as const,
        label: `package.json script "${name}"`,
        command: `npm run ${name}`,
        sourcePath: "package.json" as const,
        status: "unverified" as const,
        executionAuthorization: "not_authorized" as const,
    }));
}

function configCandidates(tsconfig: string | undefined): readonly ProjectAcceptanceCandidate[] {
    if (tsconfig === undefined) return [];
    try {
        if (!isRecord(JSON.parse(tsconfig))) return [];
    } catch {
        return [];
    }
    return [{
        id: "project:config:tsconfig.json",
        kind: "requirement",
        label: "Project declares tsconfig.json",
        sourcePath: "tsconfig.json",
        status: "unverified",
        executionAuthorization: "not_authorized",
    }];
}

function fingerprintOf(candidates: readonly ProjectAcceptanceCandidate[]): string {
    const normalized = candidates.map(({ id, kind, label, command, sourcePath }) => ({
        id, kind, label, ...(command === undefined ? {} : { command }), sourcePath,
    }));
    return `project-v1:${createHash("sha256").update(JSON.stringify(normalized)).digest("hex")}`;
}

/**
 * 从已授权项目工作区只读发现建议验收候选。
 *
 * @remarks
 * 只尝试读取有界的 `package.json` 与 `tsconfig.json`，复用工作区句柄校验、受保护路径
 * 与大小限制。发现结果只含脚本名称、配置文件名与内容摘要，不暴露脚本正文、配置正文
 * 或敏感值；所有候选保持 `unverified` 与 `not_authorized`。
 *
 * @param rootPath - 来自 Goal 或宿主绑定的工作区真实路径；缺失时返回 `unavailable`。
 * @param signal - 可选中止信号；取消后不再继续读取。
 * @returns 可用状态、摘要与至多 7 个有界建议候选。
 * @example
 * ```ts
 * const discovery = await discoverProjectAcceptanceCandidates(boundWorkspaceRoot, signal);
 * if (discovery.status === "available") console.log(discovery.fingerprint);
 * ```
 */
export async function discoverProjectAcceptanceCandidates(
    rootPath: string | undefined,
    signal?: AbortSignal,
): Promise<ProjectAcceptanceDiscovery> {
    if (rootPath === undefined || signal?.aborted) return unavailable();
    const root = await verifyWorkspaceRoot(rootPath);
    if (root === undefined) return unavailable();
    const [packageText, tsconfig] = await Promise.all([
        readVerifiedWorkspaceTextFile(rootPath, "package.json", MAX_CONFIG_BYTES, signal),
        readVerifiedWorkspaceTextFile(rootPath, "tsconfig.json", MAX_CONFIG_BYTES, signal),
    ]);
    if (signal?.aborted) return { status: "available", fingerprint: fingerprintOf([]), candidates: [] };
    const candidates = [...scriptCandidates(packageText), ...configCandidates(tsconfig)];
    return { status: "available", fingerprint: fingerprintOf(candidates), candidates };
}
