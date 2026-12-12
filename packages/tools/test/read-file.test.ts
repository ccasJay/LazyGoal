import { ExecutionAbortedError } from "../../execution-control/src/index";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { JsonValue } from "../../contracts/src/index";
import {
    createToolRegistration,
    InMemoryToolRegistry,
    type Tool,
    type ToolDefinition,
    type ToolExecutionRequest,
    type ToolObservation,
    type ToolValidationResult,
} from "../../tool-core/src/index";
import {
    ReadFileTool,
    READ_FILE_TOOL_ID,
    type ReadFileOutput,
} from "../src/index";
import { computeCanonicalDigest, encodeCursor } from "../src/internal/cursor";

function asJsonValue(value: unknown): JsonValue {
    return JSON.parse(JSON.stringify(value)) as JsonValue;
}

test("ReadFileTool 读取工作区内文件并返回结构化输出", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-file-"));

    try {
        await mkdir(join(workspaceRoot, "nested"));
        await writeFile(
            join(workspaceRoot, "nested", "README.md"),
            "line1\nline2\nline3\n",
            "utf8",
        );

        const tool = new ReadFileTool(workspaceRoot);
        const result = await tool.execute({
            actionId: "action-1",
            input: { path: "nested/README.md" },
        });

        assert.equal(tool.definition.id, READ_FILE_TOOL_ID);
        assert.equal(tool.replayPolicy, "safe");
        assert.deepEqual(tool.validate({ path: "nested/README.md" }), { ok: true });
        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            const output = result.output as unknown as ReadFileOutput;
            assert.deepEqual(output, {
                path: "nested/README.md",
                text: "line1\nline2\nline3\n",
                startLine: 1,
                endLine: 3,
                eof: true,
                truncated: false,
            });
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("ReadFileTool 支持行范围 startLine 与 endLine 读取", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-file-"));

    try {
        await writeFile(
            join(workspaceRoot, "test.txt"),
            "1\n2\n3\n4\n5\n",
            "utf8",
        );

        const tool = new ReadFileTool(workspaceRoot);
        const result = await tool.execute({
            actionId: "action-2",
            input: { path: "test.txt", startLine: 2, endLine: 4 },
        });

        assert.equal(result.kind, "success");
        if (result.kind === "success") {
            const output = result.output as unknown as ReadFileOutput;
            assert.equal(output.text, "2\n3\n4\n");
            assert.equal(output.startLine, 2);
            assert.equal(output.endLine, 4);
            assert.equal(output.eof, false);
            assert.equal(output.truncated, false);
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("ReadFileTool 字符截断与行内续读游标", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-file-"));

    try {
        const longLine = "a".repeat(100);
        await writeFile(join(workspaceRoot, "long.txt"), `${longLine}\nsecond\n`, "utf8");

        const tool = new ReadFileTool(workspaceRoot);
        // 限制 maxChars: 50
        const page1 = await tool.execute({
            actionId: "act-p1",
            input: { path: "long.txt", maxChars: 50 },
        });

        assert.equal(page1.kind, "success");
        let cursor: string | undefined;
        if (page1.kind === "success") {
            const out1 = page1.output as unknown as ReadFileOutput;
            assert.equal(out1.truncated, true);
            assert.equal(out1.eof, false);
            assert.equal(out1.text, "a".repeat(50));
            assert.ok(out1.nextCursor);
            cursor = out1.nextCursor;
        }

        assert.ok(cursor !== undefined);
        const page2 = await tool.execute({
            actionId: "act-p2",
            input: { path: "long.txt", maxChars: 60, cursor },
        });

        assert.equal(page2.kind, "success");
        if (page2.kind === "success") {
            const out2 = page2.output as unknown as ReadFileOutput;
            assert.equal(out2.text.startsWith("a".repeat(50)), true);
            assert.equal(out2.text.includes("second"), true);
            assert.equal(out2.eof, true);
            assert.equal(out2.truncated, false);
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("ReadFileTool 长行跨多页续读时游标逐页推进，换行后从行首继续", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-file-"));

    try {
        const tool = new ReadFileTool(workspaceRoot);
        const path = "long.txt";
        for (const ending of ["\n", "\r\n", ""]) {
            const suffix = ending ? ending + "尾行" : "";
            await writeFile(join(workspaceRoot, path), "skip\n甲乙丙丁戊己庚辛" + suffix, "utf8");
            const pages = ending ? ["甲乙丙", "丁戊己", "庚辛\n", "尾行"] : ["甲乙丙", "丁戊己", "庚辛"];
            const cursors = new Set<string>();
            let cursor: string | undefined;
            let line = 2;
            for (const [index, text] of pages.entries()) {
                const result = await tool.execute({
                    actionId: "page-" + index,
                    input: { path, startLine: 2, maxChars: 3, ...(cursor ? { cursor } : {}) },
                });
                assert.equal(result.kind, "success");
                const output = result.output as unknown as ReadFileOutput;
                const last = index === pages.length - 1;
                assert.equal(output.text, text);
                assert.equal(output.startLine, line);
                assert.equal(output.endLine, line);
                assert.equal(output.eof, last);
                assert.equal(output.truncated, !last);
                cursor = output.nextCursor;
                if (last) {
                    assert.equal(cursor, undefined);
                } else {
                    assert.ok(cursor && !cursors.has(cursor));
                    cursors.add(cursor);
                }
                if (text.endsWith("\n")) line++;
            }
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("ReadFileTool 检测并拒绝包含 NUL 字节的二进制文件", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-file-"));

    try {
        const binaryBuffer = Buffer.from([0x68, 0x65, 0x00, 0x6c, 0x6f]);
        await writeFile(join(workspaceRoot, "bin.dat"), binaryBuffer);

        const tool = new ReadFileTool(workspaceRoot);
        const result = await tool.execute({
            actionId: "act-bin",
            input: { path: "bin.dat" },
        });

        assert.equal(result.kind, "failure");
        if (result.kind === "failure") {
            assert.equal(result.code, "BINARY_FILE_DETECTED");
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("ReadFileTool 拒绝非法输入且不访问文件系统", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-file-"));

    try {
        const tool = new ReadFileTool(workspaceRoot);
        const registration = createToolRegistration(tool);
        const invalidInputs: unknown[] = [
            null,
            [],
            {},
            { path: "" },
            { path: "../secret.txt" },
            { path: "nested/../../secret.txt" },
            { path: "/tmp/secret.txt" },
            { path: "C:\\secret.txt" },
        ];

        for (const input of invalidInputs) {
            const result = registration.prepare(asJsonValue(input));

            assert.equal(result.ok, false);
            if (!result.ok) {
                assert.equal(result.error.code, "INVALID_TOOL_INPUT");
            }
        }

        const stripped = registration.prepare(asJsonValue({ path: "README.md", extra: true }));
        assert.equal(stripped.ok, true);
        if (stripped.ok) {
            assert.deepEqual(stripped.input, { path: "README.md" });
            assert.deepEqual(stripped.inputDiagnostic?.paths, ["/*"]);
        }
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("ReadFileTool rejects an already-aborted execution before filesystem access", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-file-"));

    try {
        const controller = new AbortController();
        controller.abort();
        const tool = new ReadFileTool(workspaceRoot);

        await assert.rejects(
            () => tool.execute(
                {
                    actionId: "action-aborted",
                    input: { path: "missing.txt" },
                },
                { signal: controller.signal },
            ),
            (error: unknown) => error instanceof ExecutionAbortedError,
        );
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("ReadFileTool 将缺失文件作为领域 failure Observation", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-file-"));

    try {
        const result = await new ReadFileTool(workspaceRoot).execute({
            actionId: "action-missing",
            input: { path: "missing.txt" },
        });

        assert.deepEqual(result, {
            kind: "failure",
            code: "FILE_NOT_FOUND",
            message: "File not found: missing.txt",
            retryable: false,
        });
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("ReadFileTool 解析符号链接后拒绝工作区外目标", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-file-"));
    const outsideRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-file-outside-"));

    try {
        const secretPath = join(outsideRoot, "secret.txt");
        await writeFile(secretPath, "不应暴露", "utf8");
        await symlink(secretPath, join(workspaceRoot, "link.txt"));

        const result = await new ReadFileTool(workspaceRoot).execute({
            actionId: "action-link",
            input: { path: "link.txt" },
        });

        assert.deepEqual(result, {
            kind: "failure",
            code: "PATH_OUTSIDE_WORKSPACE",
            message: "目标不在工作区内: link.txt",
            retryable: false,
        });
        assert.equal(await (await import("node:fs/promises")).readFile(secretPath, "utf8"), "不应暴露");
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
        await rm(outsideRoot, { recursive: true, force: true });
    }
});

test("ReadFileTool 支持倒置行号自愈、路径归一化与损坏游标平滑降级", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-healing-"));

    try {
        const filePath = join(workspaceRoot, "demo.txt");
        const lines = Array.from({ length: 30 }, (_, i) => `Line ${i + 1}`).join("\n") + "\n";
        await writeFile(filePath, lines, "utf8");

        const tool = new ReadFileTool(workspaceRoot);

        // 1. 行号倒置自愈：startLine: 10, endLine: 5 -> 自动读取 5-10
        assert.deepEqual(tool.validate({ path: "demo.txt", startLine: 10, endLine: 5 }), { ok: true });
        const invertedResult = await tool.execute({
            actionId: "act-inverted",
            input: { path: "demo.txt", startLine: 10, endLine: 5 },
        });
        assert.equal(invertedResult.kind, "success");
        if (invertedResult.kind === "success") {
            const output = invertedResult.output as unknown as ReadFileOutput;
            assert.equal(output.startLine, 5);
            assert.equal(output.endLine, 10);
            assert.ok(output.text.includes("Line 5\n"));
            assert.ok(output.text.includes("Line 10\n"));
            assert.ok(!output.text.includes("Line 4\n"));
        }

        // 2. 路径归一化：工作区绝对路径
        const absResult = await tool.execute({
            actionId: "act-abs",
            input: { path: filePath, startLine: 1, endLine: 2 },
        });
        assert.equal(absResult.kind, "success");
        if (absResult.kind === "success") {
            const output = absResult.output as unknown as ReadFileOutput;
            assert.equal(output.path, "demo.txt");
            assert.equal(output.startLine, 1);
            assert.equal(output.endLine, 2);
        }

        // 3. 损坏游标平滑降级：不抛 INVALID_CURSOR，退回到按 startLine 正常读取
        const range = { path: "demo.txt", startLine: 3, endLine: 4 };
        const binding = { toolId: READ_FILE_TOOL_ID, queryDigest: computeCanonicalDigest(range) };
        for (const cursor of [
            "corrupted-cursor-payload",
            encodeCursor({ ...binding, nextLine: 2, charOffsetInLine: 0 }),
            encodeCursor({ ...binding, nextLine: 5, charOffsetInLine: 0 }),
            encodeCursor({ ...binding, nextLine: 3, charOffsetInLine: -1 }),
            encodeCursor({ ...binding, nextLine: 3, charOffsetInLine: "1" }),
        ]) {
            const degradedResult = await tool.execute({
                actionId: "act-corrupted-cursor",
                input: { ...range, cursor },
            });
            assert.equal(degradedResult.kind, "success");
            const output = degradedResult.output as unknown as ReadFileOutput;
            assert.equal(output.text, "Line 3\nLine 4\n");
            assert.equal(output.startLine, 3);
            assert.equal(output.endLine, 4);
            assert.match(degradedResult.summary ?? "", /cursor degraded to line range/);
        }

        // 4. 倒置行号截断产生有效游标并支持后续顺畅续读
        const cursorGenResult = await tool.execute({
            actionId: "act-inv-cursor",
            input: { path: "demo.txt", startLine: 10, endLine: 5, maxChars: 25 },
        });
        assert.equal(cursorGenResult.kind, "success");
        const nextCursor = (cursorGenResult.output as any)?.nextCursor;
        assert.ok(nextCursor);

        const continueResult = await tool.execute({
            actionId: "act-inv-continue",
            input: { path: "demo.txt", startLine: 10, endLine: 5, maxChars: 100, cursor: nextCursor },
        });
        assert.equal(continueResult.kind, "success");
        if (continueResult.kind === "success") {
            const output = continueResult.output as unknown as ReadFileOutput;
            assert.ok(output.text.length > 0);
            assert.equal(output.endLine, 10);
        }

        // 5. /testbed/ 容器别名前缀读取
        const testbedResult = await tool.execute({
            actionId: "act-testbed",
            input: { path: "/testbed/demo.txt", startLine: 1, endLine: 2 },
        });
        assert.equal(testbedResult.kind, "success");
        if (testbedResult.kind === "success") {
            assert.equal((testbedResult.output as any).path, "demo.txt");
        }

        // 6. 目录读取自愈为 TARGET_IS_DIRECTORY 并附带文件条目引导
        const dirResult = await tool.execute({
            actionId: "act-dir",
            input: { path: "." },
        });
        assert.equal(dirResult.kind, "failure");
        if (dirResult.kind === "failure") {
            assert.equal(dirResult.code, "TARGET_IS_DIRECTORY");
            assert.ok(dirResult.message.includes("demo.txt"));
        }

        // 7. startLine 超过总行数自愈为 EOF 友好返回
        const beyondResult = await tool.execute({
            actionId: "act-beyond",
            input: { path: "demo.txt", startLine: 9999 },
        });
        assert.equal(beyondResult.kind, "success");
        if (beyondResult.kind === "success") {
            assert.equal((beyondResult.output as any).text, "");
            assert.ok(beyondResult.summary.includes("beyond the total lines"));
        }

        // 8. 不存在文件返回父目录相似候选建议
        const missingResult = await tool.execute({
            actionId: "act-miss-1",
            input: { path: "demo_typo.txt" },
        });
        assert.equal(missingResult.kind, "failure");
        assert.equal(missingResult.code, "FILE_NOT_FOUND");
        assert.ok(missingResult.message.includes("demo.txt"));

        // 9. 重复读取相同不存在路径触发 REPEATED_FILE_NOT_FOUND 熔断
        const repeatedMissResult = await tool.execute({
            actionId: "act-miss-2",
            input: { path: "demo_typo.txt" },
        });
        assert.equal(repeatedMissResult.kind, "failure");
        assert.equal(repeatedMissResult.code, "REPEATED_FILE_NOT_FOUND");
        assert.ok(repeatedMissResult.message.includes("already confirmed missing"));
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("ReadFileTool 检测并提示冗余/重复目录前缀的真实存在路径", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-prefix-"));
    try {
        const subDir = join(workspaceRoot, "pkg", "core");
        await mkdir(subDir, { recursive: true });
        await writeFile(join(subDir, "target.py"), "print('hello')", "utf8");

        const tool = new ReadFileTool(workspaceRoot);

        // 模型多传入了一级冗余前缀 pkg/pkg/core/target.py
        const redundantResult = await tool.execute({
            actionId: "act-redundant-1",
            input: { path: "pkg/pkg/core/target.py" },
        });
        assert.equal(redundantResult.kind, "failure");
        assert.equal(redundantResult.code, "FILE_NOT_FOUND");
        assert.ok(redundantResult.message.includes("pkg/core/target.py"));
        assert.ok(redundantResult.message.includes("redundant directory prefix") || redundantResult.message.includes("duplicated root directory prefix"));
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});

test("ReadFileTool 检测并提示同名 Python 模块包目录的 __init__.py", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "lazygoal-read-pkg-"));
    try {
        const pkgDir = join(workspaceRoot, "astropy", "coordinates", "quantity_helper");
        await mkdir(pkgDir, { recursive: true });
        await writeFile(join(pkgDir, "__init__.py"), "# package init", "utf8");

        const tool = new ReadFileTool(workspaceRoot);

        // 模型请求 quantity_helper.py，实际存在 quantity_helper/__init__.py
        const res = await tool.execute({
            actionId: "act-pkg-1",
            input: { path: "astropy/coordinates/quantity_helper.py" },
        });
        assert.equal(res.kind, "failure");
        assert.equal(res.code, "FILE_NOT_FOUND");
        assert.ok(res.message.includes("astropy/coordinates/quantity_helper/__init__.py"));
        assert.ok(res.message.includes("matching Python package"));
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
    }
});



