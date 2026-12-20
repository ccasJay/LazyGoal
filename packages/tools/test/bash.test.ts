import { ExecutionAbortedError } from "../../execution-control/src/index";
import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import type { JsonValue } from "../../contracts/src/index";
import {
    createToolRegistration,
} from "../../tool-core/src/index";
import {
    BASH_MAX_OUTPUT_CHARS,
    BASH_MAX_TIMEOUT_MS,
    BASH_TOOL_ID,
    BashTool,
    RIPGREP_PATH_ENV,
} from "../src/index";
import { createHeadTailCollector } from "../src/bash";

function asJsonValue(value: unknown): JsonValue {
    return value as JsonValue;
}

/** 等待夹具在安装信号处理后公布 PGID，避免把进程启动耗时计入取消耗时。 */
async function waitForProcessGroupId(path: string): Promise<number> {
    const deadline = Date.now() + 5_000;
    for (;;) {
        try {
            const content = (await readFile(path, "utf8")).trim();
            if (content.length > 0) return Number(content);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        }
        assert.ok(Date.now() < deadline, "Bash fixture did not publish its PGID within 5 seconds");
        await new Promise<void>((resolve) => setTimeout(resolve, 10));
    }
}

/**
 * 轮询断言受管进程组已无存活成员。
 *
 * @remarks
 * BashTool 的受管边界是整个进程组(组长 PID 即 PGID),`process.kill(-pgid, 0)`
 * 抛 ESRCH 表示组内含后台派生进程均已清理;被信号杀死的成员可能短暂保持
 * 僵尸状态,因此用短轮询而非立即断言。
 */
async function assertProcessGroupGone(pgid: number): Promise<void> {
    const deadline = Date.now() + 5_000;

    for (;;) {
        try {
            process.kill(-pgid, 0);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ESRCH") {
                return;
            }

            throw error;
        }

        assert.ok(
            Date.now() < deadline,
            `进程组 ${pgid} 在 5 秒内未完成清理`,
        );
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 50);
        });
    }
}

test("BashTool 执行成功命令并声明 manual replay", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const tool = new BashTool(workspaceRoot);
        const result = await tool.execute({
            actionId: "action-1",
            input: { command: "echo hello" },
        });

        assert.equal(tool.definition.id, BASH_TOOL_ID);
        assert.equal(tool.replayPolicy, "manual");
        assert.deepEqual(tool.validate({ command: "ls" }), { ok: true });
        assert.deepEqual(result, {
            kind: "success",
            output: {
                exitCode: 0,
                stdout: "hello\n",
                stderr: "",
            },
            summary: "Command succeeded",
        });
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 优先使用 bundled rg 并暴露可诊断路径", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-rg-"));

    try {
        const result = await new BashTool(workspaceRoot).execute({
            actionId: "action-rg-version",
            input: { command: "rg --version" },
        });

        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            assert.match((result.output as { stdout: string }).stdout, /^ripgrep /);
        }

        const environment = await new BashTool(workspaceRoot).execute({
            actionId: "action-rg-environment",
            input: { command: "printf '%s\\n' \"$LAZYGOAL_RG_PATH\" \"$PATH\"" },
        });
        assert.equal(environment.kind, "success");
        if (environment.kind === "success") {
            const lines = (environment.output as { stdout: string }).stdout.trimEnd().split("\n");
            assert.ok((lines[0] ?? "").length > 0);
            assert.ok((lines[1] ?? "").split(process.platform === "win32" ? ";" : ":").includes(dirname(lines[0] ?? "")));
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 优先使用 LAZYGOAL_RG_PATH 指定的 rg", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-rg-override-"));
    const fakeDirectory = await mkdtemp(join(tmpdir(), "lazygoal-fake-rg-"));
    const fakeRg = join(fakeDirectory, "rg");
    await writeFile(fakeRg, "#!/bin/sh\nprintf 'fake-ripgrep %s\\n' \"$1\"\n");
    await chmod(fakeRg, 0o755);
    const previous = process.env[RIPGREP_PATH_ENV];
    process.env[RIPGREP_PATH_ENV] = fakeRg;

    try {
        const result = await new BashTool(workspaceRoot).execute({
            actionId: "action-rg-override",
            input: { command: "rg --version" },
        });
        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            assert.equal((result.output as { stdout: string }).stdout, "fake-ripgrep --version\n");
        }

        const environment = await new BashTool(workspaceRoot).execute({
            actionId: "action-rg-override-environment",
            input: { command: "printf '%s' \"$LAZYGOAL_RG_PATH\"" },
        });
        assert.equal(environment.kind, "success");
        if (environment.kind === "success") {
            assert.equal((environment.output as { stdout: string }).stdout, fakeRg);
        }
    } finally {
        if (previous === undefined) delete process.env[RIPGREP_PATH_ENV];
        else process.env[RIPGREP_PATH_ENV] = previous;
        await rm(workspaceRoot, { recursive: true, force: true });
        await rm(fakeDirectory, { recursive: true, force: true });
    }
});

test("BashTool 忽略不可用的 LAZYGOAL_RG_PATH 并回退到 bundled rg", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-rg-fallback-"));
    const previous = process.env[RIPGREP_PATH_ENV];
    process.env[RIPGREP_PATH_ENV] = join(workspaceRoot, "missing-rg");

    try {
        const result = await new BashTool(workspaceRoot).execute({
            actionId: "action-rg-fallback",
            input: { command: "rg --version" },
        });
        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            assert.match((result.output as { stdout: string }).stdout, /^ripgrep /);
        }
    } finally {
        if (previous === undefined) delete process.env[RIPGREP_PATH_ENV];
        else process.env[RIPGREP_PATH_ENV] = previous;
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 将 rg 退出码 1 解释为空匹配而不是基础设施失败", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-rg-empty-"));

    try {
        const result = await new BashTool(workspaceRoot).execute({
            actionId: "action-rg-empty",
            input: { command: "rg --line-number --no-heading --color never -- __lazygoal_no_match_7f1d ." },
        });

        assert.deepEqual(result, {
            kind: "success",
            output: { exitCode: 1, stdout: "", stderr: "" },
            summary: "No matches found (rg exit code 1)",
        });
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 过滤 macOS xcrun 缓存的固定 stderr 噪声", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-noise-"));

    try {
        const tool = new BashTool(workspaceRoot);
        const result = await tool.execute({
            actionId: "action-noise",
            input: {
                command: "printf '%s\\n' \"git: error: couldn't create cache file '/var/folders/x/T/xcrun_db-test' (errno=Operation not permitted)\" \"real stderr\" >&2",
            },
        });

        assert.deepEqual(result, {
            kind: "success",
            output: {
                exitCode: 0,
                stdout: "",
                stderr: "real stderr\n",
            },
            summary: "Command succeeded",
        });
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 流式产出 stdout/stderr 分片并以 Observation 结算", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const events = [] as Awaited<ReturnType<AsyncIterator<unknown>["next"]>>[];
        const stream = new BashTool(workspaceRoot).stream({
            actionId: "action-stream",
            input: { command: "printf out; printf err >&2" },
        });
        for await (const event of stream) events.push({ value: event, done: false });

        const values = events.map((entry) => entry.value as {
            kind: "output" | "completed";
            channel?: "stdout" | "stderr";
            text?: string;
            observation?: { kind: string };
        });
        const output = values.filter((event) => event.kind === "output");
        assert.deepEqual(
            output.reduce<Record<string, string>>((result, event) => {
                if (event.channel !== undefined && event.text !== undefined) {
                    result[event.channel] = (result[event.channel] ?? "") + event.text;
                }
                return result;
            }, {}),
            { stdout: "out", stderr: "err" },
        );
        const completed = values.filter((event) => event.kind === "completed");
        assert.equal(completed.length, 1);
        assert.equal(completed[0]?.observation?.kind, "success");
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 以 workspaceRoot 真实路径作为 cwd", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const result = await new BashTool(workspaceRoot).execute({
            actionId: "action-pwd",
            input: { command: "pwd -P" },
        });

        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            const output = result.output as { stdout: string };
            assert.equal(output.stdout.trim(), await realpath(workspaceRoot));
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 将非零退出码作为领域 failure Observation", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const result = await new BashTool(workspaceRoot).execute({
            actionId: "action-exit-3",
            input: { command: "exit 3" },
        });

        assert.deepEqual(result, {
            kind: "failure",
            code: "COMMAND_FAILED",
            message: "Command exited with code 3",
            retryable: true,
        });
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 在失败 message 中携带截断后的输出", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const result = await new BashTool(workspaceRoot).execute({
            actionId: "action-fail-output",
            input: { command: "echo out; echo err >&2; exit 1" },
        });

        assert.equal(result.kind, "failure");
        if (result.kind === "failure") {
            assert.equal(result.code, "COMMAND_FAILED");
            assert.match(result.message, /Command exited with code 1/);
            assert.match(result.message, /out/);
            assert.match(result.message, /err/);
            assert.equal(result.retryable, true);
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 超时被终止并返回 COMMAND_TIMEOUT", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const result = await new BashTool(workspaceRoot).execute({
            actionId: "action-timeout",
            input: { command: "sleep 5", timeoutMs: 100 },
        });

        assert.equal(result.kind, "failure");
        if (result.kind === "failure") {
            assert.equal(result.code, "COMMAND_TIMEOUT");
            assert.match(result.message, /100ms/);
            assert.equal(result.retryable, true);
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 对忽略 SIGTERM 的命令在宽限后强制终止并按时返回", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const pgidFile = join(workspaceRoot, "pgid");
        const timeoutMs = 200;
        const startedAt = Date.now();
        // exec 前设置的 SIG_IGN 跨 exec 生效,使 sleep 进程本身忽略 SIGTERM,
        // 只有宽限后的 SIGKILL 才能终止它。
        const result = await new BashTool(workspaceRoot).execute({
            actionId: "action-term-ignored",
            input: {
                command: `echo $$ > "${pgidFile}"; trap "" TERM; exec sleep 30`,
                timeoutMs,
            },
        });
        const elapsed = Date.now() - startedAt;

        assert.equal(result.kind, "failure");
        if (result.kind === "failure") {
            assert.equal(result.code, "COMMAND_TIMEOUT");
            assert.equal(result.retryable, true);
        }

        // 宽限为 2 秒内部常量:忽略 SIGTERM 的命令只能等到 SIGKILL,耗时
        // 必然不早于 timeoutMs + 宽限,上界再留 1 秒余量。
        assert.ok(elapsed >= timeoutMs + 2_000, `elapsed ${elapsed}ms < grace`);
        assert.ok(elapsed <= timeoutMs + 3_000, `elapsed ${elapsed}ms > bound`);

        await assertProcessGroupGone(Number(await readFile(pgidFile, "utf8")));
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 后台进程持有输出管道时超时仍按时返回", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const pgidFile = join(workspaceRoot, "pgid");
        const timeoutMs = 200;
        const startedAt = Date.now();
        // bash 立即退出,但后台 sleep 继承 stdout 管道,close 需等管道写端
        // 全部关闭;进程组终止关闭写端后才能返回。
        const result = await new BashTool(workspaceRoot).execute({
            actionId: "action-pipe-held",
            input: {
                command: `echo $$ > "${pgidFile}"; sleep 30 & disown; exit 0`,
                timeoutMs,
            },
        });
        const elapsed = Date.now() - startedAt;

        assert.equal(result.kind, "failure");
        if (result.kind === "failure") {
            assert.equal(result.code, "COMMAND_TIMEOUT");
        }

        assert.ok(elapsed <= timeoutMs + 3_000, `elapsed ${elapsed}ms > bound`);

        await assertProcessGroupGone(Number(await readFile(pgidFile, "utf8")));
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 超时后连同后台派生进程整组清理", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const pgidFile = join(workspaceRoot, "pgid");
        const timeoutMs = 200;
        const startedAt = Date.now();
        // 前后台各一个 sleep:后台派生进程与前台的组长同组,验证整组终止。
        const result = await new BashTool(workspaceRoot).execute({
            actionId: "action-background-children",
            input: {
                command: `echo $$ > "${pgidFile}"; sleep 30 & sleep 30`,
                timeoutMs,
            },
        });
        const elapsed = Date.now() - startedAt;

        assert.equal(result.kind, "failure");
        if (result.kind === "failure") {
            assert.equal(result.code, "COMMAND_TIMEOUT");
        }

        assert.ok(elapsed <= timeoutMs + 3_000, `elapsed ${elapsed}ms > bound`);

        await assertProcessGroupGone(Number(await readFile(pgidFile, "utf8")));
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 截断超长输出并保留尾部", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const result = await new BashTool(workspaceRoot, { truncationMode: "tail" }).execute({
            actionId: "action-truncate",
            input: { command: "printf 'a%.0s' {1..20000}" },
        });

        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            const output = result.output as { stdout: string };
            assert.match(output.stdout, /^\[\.\.\. omitted 10000 leading characters \.\.\.\]/);
            assert.equal(
                output.stdout.length,
                "[... omitted 10000 leading characters ...]".length + 1 + BASH_MAX_OUTPUT_CHARS,
            );
            assert.equal(
                output.stdout.slice(-BASH_MAX_OUTPUT_CHARS),
                "a".repeat(BASH_MAX_OUTPUT_CHARS),
            );
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 拒绝非法输入", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const tool = new BashTool(workspaceRoot);
        const registration = createToolRegistration(tool);
        const invalidInputs: unknown[] = [
            null,
            [],
            {},
            { timeoutMs: 100 },
            { command: "" },
            { command: "   " },
            { command: 42 },
            { command: "ls", timeoutMs: "100" },
            { command: "ls", timeoutMs: 0 },
            { command: "ls", timeoutMs: -1 },
            { command: "ls", timeoutMs: 1.5 },
            { command: "ls", timeoutMs: BASH_MAX_TIMEOUT_MS + 1 },
            { command: "ls\0rm" },
        ];

        for (const input of invalidInputs) {
            const result = registration.prepare(asJsonValue(input));

            assert.equal(result.ok, false, `expected reject: ${JSON.stringify(input)}`);
            if (!result.ok) {
                assert.equal(result.error.code, "INVALID_TOOL_INPUT");
            }
        }

        const stripped = registration.prepare(asJsonValue({ command: "ls", extra: true }));
        assert.equal(stripped.ok, true);
        if (stripped.ok) {
            assert.deepEqual(stripped.input, { command: "ls" });
            assert.deepEqual(stripped.inputDiagnostic?.paths, ["/*"]);
        }

        assert.deepEqual(tool.validate({ command: "ls" }), { ok: true });
        assert.deepEqual(
            tool.validate({ command: "ls", timeoutMs: BASH_MAX_TIMEOUT_MS }),
            { ok: true },
        );

        const result = registration.prepare({ command: "" });
        assert.equal(result.ok, false);
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool rejects an already-aborted execution before spawning", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const controller = new AbortController();
        controller.abort();
        const tool = new BashTool(workspaceRoot);

        await assert.rejects(
            () => tool.execute(
                {
                    actionId: "action-aborted",
                    input: { command: "echo hello" },
                },
                { signal: controller.signal },
            ),
            (error: unknown) => error instanceof ExecutionAbortedError,
        );
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 中止运行中的命令并传播 ExecutionAbortedError", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const controller = new AbortController();
        const tool = new BashTool(workspaceRoot);
        const execution = tool.execute(
            {
                actionId: "action-abort-midway",
                input: { command: "sleep 5" },
            },
            { signal: controller.signal },
        );

        setTimeout(() => controller.abort(), 50);

        await assert.rejects(
            execution,
            (error: unknown) => error instanceof ExecutionAbortedError,
        );
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 中止长命令时及时抛出且整组清理", async (context) => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const pgidFile = join(workspaceRoot, "pgid");
        const controller = new AbortController();
        const tool = new BashTool(workspaceRoot);
        // 中止前已产生的输出不进入任何 Observation:中止路径以
        // ExecutionAbortedError 拒绝,而不是返回失败 Observation。
        const execution = tool.execute(
            {
                actionId: "action-abort-group",
                input: {
                    command: `sleep 0.1; echo $$ > "${pgidFile}"; echo started; sleep 30`,
                },
            },
            { signal: controller.signal },
        );

        context.after(async () => {
            controller.abort();
            await execution.catch(() => {});
        });
        const rejected = assert.rejects(
            execution,
            (error: unknown) => error instanceof ExecutionAbortedError,
        );
        const pgid = await waitForProcessGroupId(pgidFile);
        const startedAt = Date.now();
        controller.abort();
        await rejected;
        const elapsed = Date.now() - startedAt;

        assert.ok(
            elapsed <= 3_000,
            `elapsed ${elapsed}ms > bound`,
        );

        await assertProcessGroupGone(pgid);
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 中止忽略 SIGTERM 的命令在宽限后强制终止", async (context) => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const pgidFile = join(workspaceRoot, "pgid");
        const controller = new AbortController();
        const tool = new BashTool(workspaceRoot);
        // exec 前设置的 SIG_IGN 跨 exec 生效,中止的 SIGTERM 无法终止该
        // 进程,只能等宽限后的 SIGKILL。
        const execution = tool.execute(
            {
                actionId: "action-abort-term-ignored",
                input: {
                    command: `sleep 0.1; trap "" TERM; echo $$ > "${pgidFile}"; exec sleep 30`,
                },
            },
            { signal: controller.signal },
        );

        context.after(async () => {
            controller.abort();
            await execution.catch(() => {});
        });
        const rejected = assert.rejects(
            execution,
            (error: unknown) => error instanceof ExecutionAbortedError,
        );
        const pgid = await waitForProcessGroupId(pgidFile);
        const startedAt = Date.now();
        controller.abort();
        await rejected;
        const elapsed = Date.now() - startedAt;

        // 与超时共用同一双阶段状态机:忽略 SIGTERM 的中止最迟在宽限后完成。
        assert.ok(elapsed >= 2_000, `elapsed ${elapsed}ms < grace`);
        assert.ok(elapsed <= 3_000, `elapsed ${elapsed}ms > bound`);

        await assertProcessGroupGone(pgid);
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 完成单行超过 1 MB 的输出而不触发 maxBuffer 异常", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const result = await new BashTool(workspaceRoot, { truncationMode: "tail" }).execute({
            actionId: "action-huge-line",
            input: { command: "head -c 2000000 /dev/zero | tr '\\000' 'a'" },
        });

        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            const output = result.output as { stdout: string; stderr: string };
            assert.match(output.stdout, /^\[\.\.\. omitted 1990000 leading characters \.\.\.\]/);
            assert.equal(
                output.stdout.length,
                "[... omitted 1990000 leading characters ...]".length + 1 + BASH_MAX_OUTPUT_CHARS,
            );
            assert.equal(
                output.stdout.slice(-BASH_MAX_OUTPUT_CHARS),
                "a".repeat(BASH_MAX_OUTPUT_CHARS),
            );
            assert.equal(output.stderr, "");
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 同时有界收集超量的 stdout 与 stderr", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const result = await new BashTool(workspaceRoot, { truncationMode: "tail" }).execute({
            actionId: "action-both-streams",
            input: {
                command: "printf 'a%.0s' {1..20000}; printf 'b%.0s' {1..20000} >&2",
            },
        });

        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            const output = result.output as { stdout: string; stderr: string };
            assert.match(output.stdout, /^\[\.\.\. omitted 10000 leading characters \.\.\.\]/);
            assert.equal(
                output.stdout.slice(-BASH_MAX_OUTPUT_CHARS),
                "a".repeat(BASH_MAX_OUTPUT_CHARS),
            );
            assert.match(output.stderr, /^\[\.\.\. omitted 10000 leading characters \.\.\.\]/);
            assert.equal(
                output.stderr.slice(-BASH_MAX_OUTPUT_CHARS),
                "b".repeat(BASH_MAX_OUTPUT_CHARS),
            );
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 达到输出预算后继续运行直到命令退出", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const result = await new BashTool(workspaceRoot, { truncationMode: "tail" }).execute({
            actionId: "action-run-to-completion",
            input: {
                command: "printf 'a%.0s' {1..20000}; echo TAIL_MARKER",
            },
        });

        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            const output = result.output as { stdout: string };
            assert.match(output.stdout, /^\[\.\.\. omitted 10012 leading characters \.\.\.\]/);
            assert.ok(output.stdout.endsWith("TAIL_MARKER\n"));
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 截断多字节 UTF-8 输出时不产生损坏字符", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-"));

    try {
        const result = await new BashTool(workspaceRoot, { truncationMode: "tail" }).execute({
            actionId: "action-utf8-truncate",
            input: {
                command: "printf 'a\\xf0\\x9f\\x98\\x80'; printf 'b%.0s' {1..9999}",
            },
        });

        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            const output = result.output as { stdout: string };
            assert.equal(
                output.stdout,
                `[... omitted 3 leading characters ...]\n${"b".repeat(9999)}`,
            );
            assert.equal(
                Buffer.from(output.stdout, "utf8").toString("utf8"),
                output.stdout,
            );
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 在 workspaceRoot 无法解析时传播基础设施异常", async () => {
    const missingRoot = join(
        tmpdir(),
        `lazygoal-bash-missing-${process.pid}`,
    );

    await assert.rejects(() =>
        new BashTool(missingRoot).execute({
            actionId: "action-missing-root",
            input: { command: "echo hello" },
        })
    );
});

test("BashTool 阻断重复失败命令并在修改文件后允许重试", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-repeat-"));
    const { EditFileTool } = await import("../src/index");
    const { writeFile } = await import("node:fs/promises");
    await writeFile(join(workspaceRoot, "demo.txt"), "hello", "utf8");

    try {
        const bashTool = new BashTool(workspaceRoot, { enableSeatbelt: false });
        const editTool = new EditFileTool(workspaceRoot);

        // 1. 首次执行失败命令
        const first = await bashTool.execute({
            actionId: "act-fail-1",
            input: { command: "exit 1" },
        });
        assert.equal(first.kind, "failure");
        assert.equal(first.code, "COMMAND_FAILED");

        // 2. 未修改文件时，重复完全相同失败命令立即被阻断
        const second = await bashTool.execute({
            actionId: "act-fail-2",
            input: { command: "exit 1" },
        });
        assert.equal(second.kind, "failure");
        assert.equal(second.code, "REPEATED_COMMAND_BLOCKED");

        // 3. 执行不同命令不会被阻断
        const third = await bashTool.execute({
            actionId: "act-ok-1",
            input: { command: "echo ok" },
        });
        assert.equal(third.kind, "success");

        // 4. 修改文件后，原先失败命令允许再次重试
        await editTool.execute({
            actionId: "act-edit",
            input: { path: "demo.txt", oldString: "hello", newString: "world" },
        });

        const fourth = await bashTool.execute({
            actionId: "act-fail-retry",
            input: { command: "exit 1" },
        });
        assert.equal(fourth.kind, "failure");
        assert.equal(fourth.code, "COMMAND_FAILED"); // 重新执行，而不是被阻断
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("BashTool 在 head_tail 模式下保留首部与尾部并折叠中间超量输出", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-head-tail-"));

    try {
        const bashTool = new BashTool(workspaceRoot, {
            enableSeatbelt: false,
            truncationMode: "head_tail",
        });

        const result = await bashTool.execute({
            actionId: "act-ht-1",
            input: {
                command: "printf 'HEAD_START'; printf 'a%.0s' {1..9990}; printf 'b%.0s' {1..9990}; printf 'TAIL_END'",
            },
        });

        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            const output = result.output as { stdout: string };
            assert.ok(output.stdout.startsWith("HEAD_START"));
            assert.ok(output.stdout.endsWith("TAIL_END"));
            assert.match(output.stdout, /\[\.\.\. omitted \d+ middle characters \.\.\.\]/);
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("head_tail 在单个流块内越过预算时也收集被截断的中间失败", () => {
    const output = createHeadTailCollector(100, 100);
    const noise = "noise line\n".repeat(30);
    const failure = "FAILED tests/test_sampled.py::test_required_columns - ValueError: missing col";
    output.push(`HEAD_START\n${noise}${failure}\n${noise}TAIL_END`);
    const result = output.result();
    assert.match(result, /^HEAD_START/);
    assert.match(result, /=== Failures from omitted output ===/);
    assert.ok(result.includes(failure));
    assert.match(result, /TAIL_END$/);
});

test("head_tail 从任意流块边界拼回一整条失败断言，并保留未截断的输出", () => {
    const output = createHeadTailCollector(100, 100);
    const noise = "noise line\n".repeat(30);
    for (const chunk of [`HEAD_START\n${noise}FA`, "IL", "ED tests/test_x.py::test_expected", " - expected 1\n", `${noise}TAIL_END`]) {
        output.push(chunk);
    }
    assert.match(output.result(), /\nFAILED tests\/test_x\.py::test_expected - expected 1\n/);

    const short = createHeadTailCollector(100, 100);
    short.push("FA");
    short.push("ILED tests/test_x.py");
    assert.equal(short.result(), "FAILED tests/test_x.py");
});

test("head_tail 不复制仍可见的失败，且能够提取跨越尾部的无换行断言", () => {
    const visible = createHeadTailCollector(100, 100);
    const noise = "noise line\n".repeat(30);
    visible.push(`FAILED in head\n${noise}${noise}FAILED in tail`);
    assert.doesNotMatch(visible.result(), /Failures from omitted output/);

    const unfinished = createHeadTailCollector(100, 100);
    unfinished.push(`HEAD_START\n${noise}FAILED without a newline ${"x".repeat(12000)}`);
    const result = unfinished.result();
    assert.match(result, /\nFAILED without a newline x+\n/);
    const excerpt = result.split("\n").find((line) => line.startsWith("FAILED"));
    assert.equal(excerpt?.length, 200);
});

test("BashTool 在 head_tail 模式下智能提取中间被截断的 pytest 失败断言行", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-bash-pytest-extract-"));

    try {
        const bashTool = new BashTool(workspaceRoot, {
            enableSeatbelt: false,
            truncationMode: "head_tail",
        });

        // 构造首部 + 中间超量垃圾输出 + 关键 FAILED 节点断言 + 尾部（超过 10,000 字符预算）
        const command = `printf 'HEAD_START\\n'; printf 'noise_line_%.0s\\n' {1..1200}; printf 'FAILED tests/test_sampled.py::test_required_columns - ValueError: missing col\\n'; printf 'noise_line_%.0s\\n' {1..1200}; printf 'TAIL_END\\n'`;

        const result = await bashTool.execute({
            actionId: "act-ht-pytest",
            input: { command },
        });

        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            const output = result.output as { stdout: string };
            assert.ok(output.stdout.includes("HEAD_START"));
            assert.ok(output.stdout.includes("TAIL_END"));
            assert.ok(output.stdout.includes("=== Failures from omitted output ==="));
            assert.ok(output.stdout.includes("FAILED tests/test_sampled.py::test_required_columns"));
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("Bash reports bounded output loss for successful and failed commands", async t => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-bash-truncation-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const tool = new BashTool(root);
    const success = await tool.execute({
        actionId: "large-output",
        input: { command: "printf 'a%.0s' {1..20000}; printf 'b%.0s' {1..15000} >&2" },
    });
    assert.equal(success.kind, "success");
    if (success.kind === "success") {
        const output = success.output as {
            outputTruncation?: { stdout?: { totalCharacters: number; omittedCharacters: number }; stderr?: { totalCharacters: number; omittedCharacters: number } };
        };
        assert.deepEqual(output.outputTruncation, {
            stdout: { totalCharacters: 20000, omittedCharacters: 10000 },
            stderr: { totalCharacters: 15000, omittedCharacters: 5000 },
        });
    }

    const failed = await tool.execute({
        actionId: "failed-output",
        input: { command: "printf 'x%.0s' {1..20000}; exit 2" },
    });
    assert.equal(failed.kind, "failure");
    if (failed.kind === "failure") {
        assert.deepEqual((failed.details as { outputTruncation?: unknown } | undefined)?.outputTruncation, {
            stdout: { totalCharacters: 20000, omittedCharacters: 10000 },
        });
    }
});

test("Bash preserves the start, end and intervening failures by default", async t => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-bash-default-output-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const result = await new BashTool(root).execute({
        actionId: "default-output",
        input: {
            command: "printf 'START\\n'; printf 'noise%.0s' {1..3000}; printf '\\nFAILED important assertion\\n'; printf 'noise%.0s' {1..3000}; printf '\\nEND\\n'",
        },
    });
    assert.equal(result.kind, "success");
    if (result.kind === "success") {
        const output = result.output as { stdout: string };
        assert.ok(output.stdout.startsWith("START"));
        assert.ok(output.stdout.includes("FAILED important assertion"));
        assert.ok(output.stdout.endsWith("END\n"));
    }
});
