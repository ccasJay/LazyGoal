import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import {
    SpecDraftUnavailableError,
    type SpecDraftChecker,
    type SpecDraftIssue,
    type SpecDraftValidation,
} from "../../../../packages/runtime/src/index";
import {
    isLegalSpecFeatureName,
    SPEC_DRAFT_MAX_LENGTH,
    validateSpecPlanDraft,
} from "../../../../packages/spec-writing/src/index";

/** 桌面宿主交给项目 Runtime 与其执行进程的内部运行模式。 */
export const DESKTOP_PROJECT_RUNTIME_ENV = "LAZYGOAL_DESKTOP_PROJECT_RUNTIME";

/** 使用现有 Node 进程校验草案，适用于桌面宿主和它启动的执行进程。 */
export const desktopSpecDraftChecker: SpecDraftChecker = {
    async assertAvailable() {},
    async validate({ feature, content }) {
        const issues = validateSpecPlanDraft(feature, content);
        return issues.length === 0 ? { ok: true } : { ok: false, issues };
    },
};

const execFileAsync = promisify(execFile);

const CHECKER_SCRIPT = fileURLToPath(
    new URL("../../../../packages/spec-writing/vendor/using-lazyspec/scripts/lazyspec.py", import.meta.url),
);
const PYTHON = "python3";
const CHECK_TIMEOUT_MS = 20_000;
const MAX_REPORTED_ISSUES = 20;
const MAX_ISSUE_MESSAGE_LENGTH = 300;
const MAX_REPORTED_TEXT_LENGTH = 4_000;

interface CheckerViolation {
    readonly code?: unknown;
    readonly message?: unknown;
}

function boundedMessage(value: unknown): string {
    const text = typeof value === "string" ? value : String(value);
    return text.length <= MAX_ISSUE_MESSAGE_LENGTH ? text : `${text.slice(0, MAX_ISSUE_MESSAGE_LENGTH)}…`;
}

function stripTemporaryRoot(message: string, root: string): string {
    return message.split(root).join("<draft>");
}

function unavailable(reason: string, cause?: unknown): SpecDraftUnavailableError {
    return new SpecDraftUnavailableError(
        `Spec draft validation is unavailable: ${reason}`,
        cause === undefined ? undefined : { cause },
    );
}

function errorText(error: unknown): { readonly standardError: string; readonly standardOutput: string } {
    if (error === null || typeof error !== "object") return { standardError: "", standardOutput: "" };
    const candidate = error as { readonly stderr?: unknown; readonly stdout?: unknown };
    return {
        standardError: typeof candidate.stderr === "string" ? candidate.stderr : "",
        standardOutput: typeof candidate.stdout === "string" ? candidate.stdout : "",
    };
}

function parseFrontmatter(content: string): {
    readonly fields: ReadonlyMap<string, string>;
    readonly closed: boolean;
} {
    const lines = content.split(/\r?\n/u);
    if (lines[0]?.trim() !== "---") return { fields: new Map(), closed: false };
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    if (end < 0) return { fields: new Map(), closed: false };
    const fields = new Map<string, string>();
    for (const line of lines.slice(1, end)) {
        const separator = line.indexOf(":");
        if (separator <= 0) continue;
        const key = line.slice(0, separator).trim();
        const value = line.slice(separator + 1).trim().replace(/^["']|["']$/gu, "");
        if (key.length > 0) fields.set(key, value);
    }
    return { fields, closed: true };
}

function nativeIssues(content: string): readonly SpecDraftIssue[] {
    const frontmatter = parseFrontmatter(content);
    if (!frontmatter.closed) {
        return [{
            code: "SPEC_FRONTMATTER_INVALID",
            message: "The draft must start with a closed YAML frontmatter block.",
        }];
    }
    const issues: SpecDraftIssue[] = [];
    const status = frontmatter.fields.get("status");
    if (status !== "proposed") {
        issues.push({
            code: "SPEC_STATUS_INVALID",
            message: `Frontmatter status must be "proposed"; received ${status === undefined ? "no value" : JSON.stringify(status)}.`,
        });
    }
    const risk = frontmatter.fields.get("risk");
    if (risk !== "low" && risk !== "medium" && risk !== "high") {
        issues.push({
            code: "SPEC_RISK_INVALID",
            message: `Frontmatter risk must be low, medium, or high; received ${risk === undefined ? "no value" : JSON.stringify(risk)}.`,
        });
    }
    return issues;
}

function parseCheckerOutput(stdout: string): {
    readonly ok: boolean;
    readonly legacy: boolean;
    readonly violations: readonly CheckerViolation[];
    readonly warnings: readonly CheckerViolation[];
} | undefined {
    try {
        const value = JSON.parse(stdout) as {
            readonly ok?: unknown;
            readonly legacy?: unknown;
            readonly violations?: unknown;
            readonly warnings?: unknown;
        };
        if (typeof value.ok !== "boolean") return undefined;
        return {
            ok: value.ok,
            legacy: value.legacy === true,
            violations: Array.isArray(value.violations) ? value.violations : [],
            warnings: Array.isArray(value.warnings) ? value.warnings : [],
        };
    } catch {
        return undefined;
    }
}

function toIssues(
    violations: readonly CheckerViolation[],
    warnings: readonly CheckerViolation[],
    root: string,
): readonly SpecDraftIssue[] {
    const issues: SpecDraftIssue[] = [];
    let reported = 0;
    let consumed = 0;
    for (const violation of [...violations, ...warnings]) {
        if (reported >= MAX_REPORTED_ISSUES || consumed >= MAX_REPORTED_TEXT_LENGTH) break;
        const code = typeof violation.code === "string" ? violation.code : "SPEC_VALIDATION_FAILED";
        const message = stripTemporaryRoot(boundedMessage(violation.message ?? "The draft violates the upstream plan contract."), root);
        issues.push({ code, message });
        reported += 1;
        consumed += code.length + message.length;
    }
    return issues;
}

/**
 * 以随发行物提供的固定上游检查器校验 Spec Mode 草案。
 *
 * @remarks
 * 解释器与脚本只在启动检查和实际校验时以无 shell 的子进程调用；临时根目录只包含
 * 逻辑路径 `specs/<feature>/spec.md`，不会写入用户工作区。校验失败返回有界问题，
 * 依赖缺失以 {@link SpecDraftUnavailableError} 明确报告。
 *
 * @returns 可注入 Runtime 和会话受理边界的固定上游校验器。
 * @example
 * ```ts
 * const checker = createSpecDraftChecker();
 * await checker.assertAvailable();
 * ```
 */
export function createSpecDraftChecker(): SpecDraftChecker {
    let available = false;

    const runScript = async (args: readonly string[]): Promise<{
        readonly stdout: string;
        readonly stderr: string;
        readonly exitCode: number;
    }> => {
        if (!existsSync(CHECKER_SCRIPT)) {
            throw unavailable("the fixed upstream checker script is not part of this build");
        }
        try {
            const result = await execFileAsync(PYTHON, ["-B", CHECKER_SCRIPT, ...args], {
                encoding: "utf8",
                timeout: CHECK_TIMEOUT_MS,
                maxBuffer: 4 * 1024 * 1024,
            });
            return { stdout: result.stdout, stderr: result.stderr, exitCode: 0 };
        } catch (error) {
            const text = errorText(error);
            const code = (error as { readonly code?: unknown }).code;
            if (code === "ENOENT") throw unavailable("Python 3 was not found on PATH.", error);
            if (typeof code === "number") {
                return { stdout: text.standardOutput, stderr: text.standardError, exitCode: code };
            }
            throw unavailable(boundedMessage(text.standardError || "the fixed upstream checker did not run"), error);
        }
    };

    return {
        async assertAvailable(): Promise<void> {
            if (available) return;
            const result = await runScript(["--version"]);
            if (result.exitCode !== 0) {
                throw unavailable(
                    boundedMessage(result.stderr || result.stdout || "the fixed upstream checker rejected its version probe"),
                );
            }
            if (!result.stdout.includes("lazyspec-scripts")) {
                throw unavailable("the fixed upstream checker reported an unexpected version");
            }
            available = true;
        },

        async validate(input: { readonly feature: string; readonly content: string }): Promise<SpecDraftValidation> {
            if (!isLegalSpecFeatureName(input.feature)) {
                return {
                    ok: false,
                    issues: [{
                        code: "SPEC_FEATURE_INVALID",
                        message: "feature must use only ASCII letters, digits, dots, underscores, or hyphens and must not start with a separator.",
                    }],
                };
            }
            if (input.content.trim().length === 0 || input.content.length > SPEC_DRAFT_MAX_LENGTH) {
                return {
                    ok: false,
                    issues: [{
                        code: "SPEC_CONTENT_INVALID",
                        message: `content must be non-empty and at most ${SPEC_DRAFT_MAX_LENGTH} UTF-16 code units.`,
                    }],
                };
            }
            const issues = nativeIssues(input.content);
            if (issues.length > 0) return { ok: false, issues };

            const root = await mkdtemp(join(tmpdir(), "lazygoal-spec-"));
            try {
                const directory = join(root, "specs", input.feature);
                await mkdir(directory, { recursive: true, mode: 0o700 });
                await writeFile(join(directory, "spec.md"), input.content, { encoding: "utf8", mode: 0o600 });
                const result = await runScript([
                    "check",
                    "--root", root,
                    "--feature", input.feature,
                    "--stage", "plan",
                    "--json",
                ]);
                const parsed = parseCheckerOutput(result.stdout);
                if (parsed === undefined) {
                    throw unavailable(
                        boundedMessage(result.stderr || "the fixed upstream checker returned an unreadable result"),
                    );
                }
                if (result.exitCode === 3) {
                    throw unavailable(toIssues(parsed.violations, parsed.warnings, root)[0]?.message
                        ?? "the fixed upstream checker environment is incomplete");
                }
                if (result.exitCode !== 0 && result.exitCode !== 1) {
                    throw unavailable(boundedMessage(result.stderr || `the fixed upstream checker exited with ${result.exitCode}`));
                }
                if (parsed.legacy) {
                    return {
                        ok: false,
                        issues: [{
                            code: "SPEC_FRONTMATTER_INVALID",
                            message: "The draft was rejected as a legacy document without the required frontmatter.",
                        }],
                    };
                }
                if (parsed.ok && parsed.violations.length === 0) return { ok: true };
                const reported = toIssues(parsed.violations, parsed.warnings, root);
                return {
                    ok: false,
                    issues: reported.length > 0
                        ? reported
                        : [{ code: "SPEC_VALIDATION_FAILED", message: "The draft violates the upstream plan contract." }],
                };
            } finally {
                await rm(root, { recursive: true, force: true });
            }
        },
    };
}
