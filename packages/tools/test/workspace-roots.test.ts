import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { isSeatbeltSupported } from "../../sandbox/src/index";
import { ApplyPatchTool } from "../src/apply-patch";
import { BashTool } from "../src/bash";
import { createDefaultToolRegistrations } from "../src/default-tools";
import { EditFileTool } from "../src/edit-file";
import { FindFilesTool } from "../src/find-files";
import { ListDirectoryTool } from "../src/list-directory";
import { ReadFileTool } from "../src/read-file";
import { WriteFileTool } from "../src/write-file";

interface WorkspaceLayout {
    readonly tempRoot: string;
    readonly projectRoot: string;
    readonly sharedRoot: string;
    readonly sharedFile: string;
    readonly unrelatedRoot: string;
    readonly unrelatedFile: string;
}

/**
 * 建立主根、附加根与第三个未绑定目录，并在主根内放置指向后两者的符号链接。
 *
 * @remarks
 * 文件类 Tool 只接受相对路径，主根内的符号链接是它们到达附加根的实际入口；
 * 未绑定的第三个目录用于确认多根不会放宽越界判定。
 */
async function createWorkspaceLayout(): Promise<WorkspaceLayout> {
    const tempRoot = await mkdtemp(join(tmpdir(), "lazygoal-workspace-roots-"));
    const projectRoot = join(tempRoot, "project");
    const sharedRoot = join(tempRoot, "shared");
    const unrelatedRoot = join(tempRoot, "unrelated");
    await mkdir(projectRoot, { recursive: true });
    await mkdir(sharedRoot, { recursive: true });
    await mkdir(unrelatedRoot, { recursive: true });
    await mkdir(join(sharedRoot, ".git"), { recursive: true });

    const sharedFile = join(sharedRoot, "shared.txt");
    await writeFile(sharedFile, "shared-content", "utf8");
    const unrelatedFile = join(unrelatedRoot, "unrelated.txt");
    await writeFile(unrelatedFile, "unrelated-content", "utf8");

    await symlink(sharedRoot, join(projectRoot, "shared-link"));
    await symlink(unrelatedRoot, join(projectRoot, "unrelated-link"));

    return { tempRoot, projectRoot, sharedRoot, sharedFile, unrelatedRoot, unrelatedFile };
}

describe("文件工具的工作区根目录集合", () => {
    it("read_file 读取附加根目录内的文件，未绑定目录越界", async () => {
        const layout = await createWorkspaceLayout();

        try {
            const tool = new ReadFileTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });
            const result = await tool.execute({
                actionId: "action-1",
                input: { path: "shared-link/shared.txt" },
            });

            assert.equal(result.kind, "success");
            if (result.kind === "success") {
                assert.equal((result.output as { text: string }).text, "shared-content");
            }

            const unrelatedResult = await tool.execute({
                actionId: "action-2",
                input: { path: "unrelated-link/unrelated.txt" },
            });
            assert.deepEqual(unrelatedResult, {
                kind: "failure",
                code: "PATH_OUTSIDE_WORKSPACE",
                message: "目标不在工作区内: unrelated-link/unrelated.txt",
                retryable: false,
            });
        } finally {
            await rm(layout.tempRoot, { recursive: true, force: true });
        }
    });

    it("write_file 写入附加根目录内的文件，未绑定目录越界", async () => {
        const layout = await createWorkspaceLayout();

        try {
            const tool = new WriteFileTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });
            const result = await tool.execute({
                actionId: "action-1",
                input: { path: "shared-link/written.txt", content: "written-through-link" },
            });

            assert.equal(result.kind, "success");
            assert.equal(
                await readFile(join(layout.sharedRoot, "written.txt"), "utf8"),
                "written-through-link",
            );

            const unrelatedResult = await tool.execute({
                actionId: "action-2",
                input: { path: "unrelated-link/written.txt", content: "denied" },
            });
            assert.equal(unrelatedResult.kind, "failure");
            if (unrelatedResult.kind === "failure") {
                assert.equal(unrelatedResult.code, "PATH_OUTSIDE_WORKSPACE");
            }
            await assert.rejects(
                () => readFile(join(layout.unrelatedRoot, "written.txt"), "utf8"),
                (error: NodeJS.ErrnoException) => error.code === "ENOENT",
            );
        } finally {
            await rm(layout.tempRoot, { recursive: true, force: true });
        }
    });

    it("createDefaultToolRegistrations 把附加根目录透传给文件工具", async () => {
        const layout = await createWorkspaceLayout();

        try {
            const registrations = createDefaultToolRegistrations(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });
            const readFile = registrations.find((item) => item.definition.id === "read_file");
            assert.ok(readFile !== undefined);

            const prepared = readFile.prepare({ path: "shared-link/shared.txt" });
            assert.equal(prepared.ok, true);
            if (prepared.ok) {
                const observation = await prepared.execute("action-1", {
                    goalId: "goal-1",
                    runId: "run-1",
                });
                assert.equal(observation.kind, "success");
                if (observation.kind === "success") {
                    assert.equal((observation.output as { text: string }).text, "shared-content");
                }
            }

            const unrelated = readFile.prepare({ path: "unrelated-link/unrelated.txt" });
            assert.equal(unrelated.ok, true);
            if (unrelated.ok) {
                const observation = await unrelated.execute("action-2", {
                    goalId: "goal-1",
                    runId: "run-1",
                });
                assert.equal(observation.kind, "failure");
                if (observation.kind === "failure") {
                    assert.equal(observation.code, "PATH_OUTSIDE_WORKSPACE");
                }
            }
        } finally {
            await rm(layout.tempRoot, { recursive: true, force: true });
        }
    });

    it("bash 在附加根目录内读写，但未绑定目录与其 .git 仍被拒绝", async (context) => {
        if (!isSeatbeltSupported()) {
            context.skip("当前环境不支持 macOS Seatbelt 沙箱");
            return;
        }

        const layout = await createWorkspaceLayout();

        try {
            const tool = new BashTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });

            const readResult = await tool.execute({
                actionId: "action-1",
                input: { command: `cat "${join(layout.sharedRoot, "shared.txt")}"` },
            });
            assert.equal(readResult.kind, "success");
            if (readResult.kind === "success") {
                assert.match((readResult.output as { stdout: string }).stdout, /shared-content/);
            }

            const writeResult = await tool.execute({
                actionId: "action-2",
                input: { command: `printf "from-bash" > "${join(layout.sharedRoot, "bash.txt")}"` },
            });
            assert.equal(writeResult.kind, "success");
            assert.equal(await readFile(join(layout.sharedRoot, "bash.txt"), "utf8"), "from-bash");

            const unrelatedResult = await tool.execute({
                actionId: "action-3",
                input: { command: `cat "${layout.unrelatedFile}"` },
            });
            assert.equal(unrelatedResult.kind, "failure");
            if (unrelatedResult.kind === "failure") {
                assert.equal(unrelatedResult.code, "COMMAND_FAILED");
                assert.match(unrelatedResult.message, /Operation not permitted/);
            }

            const gitResult = await tool.execute({
                actionId: "action-4",
                input: { command: `touch "${join(layout.sharedRoot, ".git", "hack")}"` },
            });
            assert.equal(gitResult.kind, "failure");
            if (gitResult.kind === "failure") {
                assert.equal(gitResult.code, "COMMAND_FAILED");
                assert.match(gitResult.message, /Operation not permitted/);
            }
        } finally {
            await rm(layout.tempRoot, { recursive: true, force: true });
        }
    });
});

interface AbsoluteLayout {
    readonly tempRoot: string;
    readonly projectRoot: string;
    readonly sharedRoot: string;
    readonly unrelatedRoot: string;
}

/**
 * 建立主根、附加根与第三个未绑定目录，用于绝对路径寻址。
 *
 * @remarks
 * 用例直接以绝对路径指向附加根，不依赖符号链接；未绑定的第三个目录用于确认
 * 多根不会放宽越界判定。
 */
async function createAbsoluteLayout(): Promise<AbsoluteLayout> {
    const tempRoot = await mkdtemp(join(tmpdir(), "lazygoal-absolute-roots-"));
    const projectRoot = join(tempRoot, "project");
    const sharedRoot = join(tempRoot, "shared");
    const unrelatedRoot = join(tempRoot, "unrelated");
    await mkdir(join(projectRoot, "src"), { recursive: true });
    await mkdir(join(sharedRoot, "nested"), { recursive: true });
    await mkdir(unrelatedRoot, { recursive: true });

    await writeFile(join(projectRoot, "src", "main.ts"), "main\n", "utf8");
    await writeFile(join(sharedRoot, "shared.txt"), "shared-content", "utf8");
    await writeFile(join(sharedRoot, "nested", "child.txt"), "child-content", "utf8");
    await writeFile(join(unrelatedRoot, "unrelated.txt"), "unrelated-content", "utf8");

    return { tempRoot, projectRoot, sharedRoot, unrelatedRoot };
}

describe("绝对路径寻址附加根目录", () => {
    it("read_file 与 write_file 用附加根绝对路径读写", async () => {
        const layout = await createAbsoluteLayout();

        try {
            const sharedFile = join(layout.sharedRoot, "shared.txt");
            const readTool = new ReadFileTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });

            assert.deepEqual(readTool.validate({ path: sharedFile }), { ok: true });
            const readResult = await readTool.execute({
                actionId: "action-1",
                input: { path: sharedFile },
            });
            assert.equal(readResult.kind, "success");
            if (readResult.kind === "success") {
                assert.equal((readResult.output as { text: string }).text, "shared-content");
            }

            const writtenPath = join(layout.sharedRoot, "written.txt");
            const writeTool = new WriteFileTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });

            assert.deepEqual(writeTool.validate({ path: writtenPath, content: "absolute-write" }), { ok: true });
            const writeResult = await writeTool.execute({
                actionId: "action-2",
                input: { path: writtenPath, content: "absolute-write" },
            });
            assert.equal(writeResult.kind, "success");
            assert.equal(await readFile(writtenPath, "utf8"), "absolute-write");

            // 绝对路径不能绕过 `.lazygoal` 保护：前缀按根目录内的残留路径判定。
            assert.equal(
                writeTool.validate({ path: join(layout.sharedRoot, ".lazygoal", "run.json"), content: "x" }).ok,
                false,
            );
        } finally {
            await rm(layout.tempRoot, { recursive: true, force: true });
        }
    });

    it("edit_file 与 apply_patch 用附加根绝对路径改写文件", async () => {
        const layout = await createAbsoluteLayout();

        try {
            const sharedFile = join(layout.sharedRoot, "shared.txt");
            const editTool = new EditFileTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });

            assert.deepEqual(editTool.validate({
                path: sharedFile,
                oldString: "shared-content",
                newString: "edited-content",
            }), { ok: true });
            const editResult = await editTool.execute({
                actionId: "action-1",
                input: { path: sharedFile, oldString: "shared-content", newString: "edited-content" },
            });
            assert.equal(editResult.kind, "success");
            assert.equal(await readFile(sharedFile, "utf8"), "edited-content");

            const patchedPath = join(layout.sharedRoot, "nested", "patched.txt");
            const patchTool = new ApplyPatchTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });
            const patchResult = await patchTool.execute({
                actionId: "action-2",
                input: {
                    patch: [
                        "--- /dev/null",
                        `+++ ${patchedPath}`,
                        "@@ -0,0 +1 @@",
                        "+patched-content",
                        "",
                    ].join("\n"),
                },
            });
            assert.equal(patchResult.kind, "success");
            assert.equal(await readFile(patchedPath, "utf8"), "patched-content\n");
        } finally {
            await rm(layout.tempRoot, { recursive: true, force: true });
        }
    });

    it("list_directory 与 find_files 用附加根绝对路径列出内容", async () => {
        const layout = await createAbsoluteLayout();

        try {
            const listTool = new ListDirectoryTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });

            assert.deepEqual(listTool.validate({ path: layout.sharedRoot }), { ok: true });
            const listResult = await listTool.execute({
                actionId: "action-1",
                input: { path: layout.sharedRoot },
            });
            assert.equal(listResult.kind, "success");
            if (listResult.kind === "success") {
                const names = (listResult.output as { entries: readonly { name: string }[] })
                    .entries.map((entry) => entry.name);
                assert.deepEqual(names, ["nested", "shared.txt"]);
            }

            const findTool = new FindFilesTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });

            assert.deepEqual(findTool.validate({ pattern: "**/*.txt", path: layout.sharedRoot }), { ok: true });
            const findResult = await findTool.execute({
                actionId: "action-2",
                input: { pattern: "**/*.txt", path: layout.sharedRoot },
            });
            assert.equal(findResult.kind, "success");
            if (findResult.kind === "success") {
                const paths = (findResult.output as { paths: readonly string[] }).paths;
                assert.ok(paths.includes(join(layout.sharedRoot, "shared.txt")), paths.join(", "));
                assert.ok(paths.includes(join(layout.sharedRoot, "nested", "child.txt")), paths.join(", "));
            }
        } finally {
            await rm(layout.tempRoot, { recursive: true, force: true });
        }
    });

    it("未挂载目录的绝对路径在校验与执行阶段都被拒绝", async () => {
        const layout = await createAbsoluteLayout();

        try {
            const unrelatedFile = join(layout.unrelatedRoot, "unrelated.txt");
            const readTool = new ReadFileTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });

            const validation = readTool.validate({ path: unrelatedFile });
            assert.equal(validation.ok, false);
            if (!validation.ok) {
                assert.equal(validation.error.code, "INVALID_TOOL_INPUT");
                assert.equal(validation.error.message, "read_file.path must be a relative path");
            }

            // 绕过模型校验直接执行时，真实路径判定仍必须拦住。
            const executed = await readTool.execute({
                actionId: "action-1",
                input: { path: unrelatedFile },
            });
            assert.deepEqual(executed, {
                kind: "failure",
                code: "PATH_OUTSIDE_WORKSPACE",
                message: `目标不在工作区内: ${unrelatedFile}`,
                retryable: false,
            });

            const listTool = new ListDirectoryTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });
            assert.equal(listTool.validate({ path: layout.unrelatedRoot }).ok, false);

            const findTool = new FindFilesTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });
            assert.equal(findTool.validate({ pattern: "*.txt", path: layout.unrelatedRoot }).ok, false);

            const writeTool = new WriteFileTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });
            assert.equal(
                writeTool.validate({ path: join(layout.unrelatedRoot, "written.txt"), content: "denied" }).ok,
                false,
            );
        } finally {
            await rm(layout.tempRoot, { recursive: true, force: true });
        }
    });

    it("附加根内绝对路径经符号链接逃逸时仍被执行阶段拒绝", async () => {
        const layout = await createAbsoluteLayout();

        try {
            const escapePath = join(layout.sharedRoot, "escape.txt");
            await symlink(join(layout.unrelatedRoot, "unrelated.txt"), escapePath);

            const readTool = new ReadFileTool(layout.projectRoot, {
                additionalRoots: [layout.sharedRoot],
            });

            // 词法上位于附加根内，因此静态校验通过。
            assert.deepEqual(readTool.validate({ path: escapePath }), { ok: true });

            const executed = await readTool.execute({
                actionId: "action-1",
                input: { path: escapePath },
            });
            assert.equal(executed.kind, "failure");
            if (executed.kind === "failure") {
                assert.equal(executed.code, "PATH_OUTSIDE_WORKSPACE");
            }
        } finally {
            await rm(layout.tempRoot, { recursive: true, force: true });
        }
    });
});
