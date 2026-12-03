import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";

import {
    createWorkspaceSandbox,
    matchesWorkspaceRoot,
    normalizeToWorkspaceRelative,
    EXECUTION_ABORTED_ERROR_CODE,
} from "../src/index";

describe("WorkspaceSandbox", () => {
    it("校验相对路径的静态约束", () => {
        const sandbox = createWorkspaceSandbox("/tmp");

        assert.equal(sandbox.validateRelativePath(""), "empty");
        assert.equal(sandbox.validateRelativePath("   "), "empty");
        assert.equal(sandbox.validateRelativePath("a\0b"), "nul");
        assert.equal(sandbox.validateRelativePath("/etc/passwd"), "absolute");
        assert.equal(sandbox.validateRelativePath("../file.txt"), "parent");
        assert.equal(sandbox.validateRelativePath("a/../../b"), "parent");

        assert.equal(
            sandbox.validateRelativePath(".lazygoal/run.json", {
                rejectSegments: [".lazygoal"],
            }),
            "rejected-segment",
        );

        assert.equal(sandbox.validateRelativePath("src/index.ts"), undefined);
    });

    it("词法校验接受根目录集合内的绝对路径并拒绝越界路径", () => {
        const sandbox = createWorkspaceSandbox("/workspace/project", {
            additionalRoots: ["/workspace/shared"],
        });

        // 主根与附加根自身及其子路径都合法
        assert.equal(sandbox.validateRelativePath("/workspace/project"), undefined);
        assert.equal(sandbox.validateRelativePath("/workspace/shared"), undefined);
        assert.equal(sandbox.validateRelativePath("/workspace/shared/a.txt"), undefined);

        // 未挂载目录、以及经 `..` 归一化后逃出根目录的绝对路径仍为 absolute
        assert.equal(sandbox.validateRelativePath("/workspace/unrelated/a.txt"), "absolute");
        assert.equal(sandbox.validateRelativePath("/workspace/shared/../unrelated/a.txt"), "absolute");

        // 相对路径语义保持不变
        assert.equal(sandbox.validateRelativePath("a/b"), undefined);
        assert.equal(sandbox.validateRelativePath("a/../../b"), "parent");

        // 前缀拒绝规则按根目录内的残留路径判定，绝对路径不能绕过
        assert.equal(
            sandbox.validateRelativePath("/workspace/shared/.lazygoal/run.json", {
                rejectSegments: [".lazygoal"],
            }),
            "rejected-segment",
        );
        assert.equal(
            sandbox.validateRelativePath("/workspace/project/.lazygoal/run.json", {
                rejectSegments: [".lazygoal"],
            }),
            "rejected-segment",
        );
    });

    it("解析工作区内合法文件与越界符号链接", async () => {
        const tempRoot = await mkdtemp(join(tmpdir(), "sandbox-test-"));
        const outsideDir = await mkdtemp(join(tmpdir(), "sandbox-outside-"));

        try {
            const workspaceRoot = join(tempRoot, "project");
            const outsideFile = join(outsideDir, "secret.txt");
            await writeFile(outsideFile, "top-secret");

            const sandbox = createWorkspaceSandbox(workspaceRoot);

            // 创建工作区内正常文件与越界符号链接
            const { mkdir } = await import("node:fs/promises");
            await mkdir(workspaceRoot, { recursive: true });
            const insideFile = join(workspaceRoot, "hello.txt");
            await writeFile(insideFile, "world");

            const escapeSymlink = join(workspaceRoot, "escape.txt");
            await symlink(outsideFile, escapeSymlink);

            // 1. 正常工作区内文件
            const resolvedInside = await sandbox.resolveTarget("hello.txt", {});
            assert.equal(resolvedInside.ok, true);
            if (resolvedInside.ok) {
                assert.match(resolvedInside.path, /hello\.txt$/);
            }

            // 2. 符号链接指向工作区外 -> 必须拒绝
            const resolvedEscape = await sandbox.resolveTarget("escape.txt", {});
            assert.equal(resolvedEscape.ok, false);
            if (!resolvedEscape.ok) {
                assert.equal(resolvedEscape.failure.code, "PATH_OUTSIDE_WORKSPACE");
                assert.match(resolvedEscape.failure.message, /目标不在工作区内/);
            }

            // 3. 越界符号链接通过 resolveExistingPath 也必须被拒绝
            const resolvedExistingEscape = await sandbox.resolveExistingPath("escape.txt");
            assert.equal(resolvedExistingEscape.ok, false);
            if (!resolvedExistingEscape.ok) {
                assert.equal(resolvedExistingEscape.failure.code, "PATH_OUTSIDE_WORKSPACE");
            }
        } finally {
            await rm(tempRoot, { recursive: true, force: true });
            await rm(outsideDir, { recursive: true, force: true });
        }
    });

    it("正确映射领域错误且不存在文件抛出原始错误", async () => {
        const tempRoot = await mkdtemp(join(tmpdir(), "sandbox-test-"));

        try {
            const sandbox = createWorkspaceSandbox(tempRoot);

            // 映射 ENOENT
            const resolvedMissing = await sandbox.resolveTarget("nonexistent.txt", {
                ENOENT: {
                    code: "FILE_NOT_FOUND",
                    render: (p) => `找不到文件: ${p}`,
                },
            });
            assert.equal(resolvedMissing.ok, false);
            if (!resolvedMissing.ok) {
                assert.equal(resolvedMissing.failure.code, "FILE_NOT_FOUND");
                assert.equal(resolvedMissing.failure.message, "找不到文件: nonexistent.txt");
            }

            // resolveExistingPath 遇到不存在文件应抛出原始 ENOENT
            await assert.rejects(
                () => sandbox.resolveExistingPath("nonexistent.txt"),
                (err: any) => err.code === "ENOENT",
            );
        } finally {
            await rm(tempRoot, { recursive: true, force: true });
        }
    });

    it("支持安全读写文件并在中止时抛出符合规范的中止异常", async () => {
        const tempRoot = await mkdtemp(join(tmpdir(), "sandbox-test-"));

        try {
            const sandbox = createWorkspaceSandbox(tempRoot);
            const targetFile = join(tempRoot, "data.txt");

            await sandbox.writeTextFile(targetFile, "content-123");
            const readBack = await sandbox.readTextFile(targetFile);
            assert.equal(readBack, "content-123");

            // 中止控制测试
            const controller = new AbortController();
            controller.abort();

            await assert.rejects(
                () => sandbox.resolveTarget("data.txt", {}, { signal: controller.signal }),
                (err: any) => err.name === "ExecutionAbortedError" && err.code === EXECUTION_ABORTED_ERROR_CODE,
            );

            await assert.rejects(
                () => sandbox.readTextFile(targetFile, { signal: controller.signal }),
                (err: any) => err.name === "AbortError" || err.name === "ExecutionAbortedError",
            );
        } finally {
            await rm(tempRoot, { recursive: true, force: true });
        }
    });

    it("normalizeToWorkspaceRelative 归一化容器别名与工作区绝对路径", () => {
        const root = "/workspace/project";
        const sandbox = createWorkspaceSandbox(root);
        assert.equal(sandbox.root, "/workspace/project");

        // 1. /testbed/ 别名剥离
        assert.equal(normalizeToWorkspaceRelative("/testbed/src/index.ts", root), "src/index.ts");
        assert.equal(normalizeToWorkspaceRelative("/testbed/a/b/c.py", root), "a/b/c.py");
        assert.equal(normalizeToWorkspaceRelative("/testbed", root), "");

        // 2. 工作区内绝对路径剥离
        assert.equal(normalizeToWorkspaceRelative("/workspace/project/src/index.ts", root), "src/index.ts");
        assert.equal(normalizeToWorkspaceRelative("/workspace/project/README.md", root), "README.md");

        // 3. 工作区外绝对路径保留原样供常规沙箱拦截
        assert.equal(normalizeToWorkspaceRelative("/etc/passwd", root), "/etc/passwd");
        assert.equal(normalizeToWorkspaceRelative("/other/workspace/foo.txt", root), "/other/workspace/foo.txt");

        // 4. 相对路径与常规路径保留原样
        assert.equal(normalizeToWorkspaceRelative("src/index.ts", root), "src/index.ts");
        assert.equal(normalizeToWorkspaceRelative("../outside.txt", root), "../outside.txt");
    });

    it("附加根目录内的目标可读写，未挂载目录仍越界", async () => {
        const tempRoot = await mkdtemp(join(tmpdir(), "sandbox-multi-root-"));

        try {
            const projectRoot = join(tempRoot, "project");
            const sharedRoot = join(tempRoot, "shared");
            const unrelatedRoot = join(tempRoot, "unrelated");
            await mkdir(projectRoot, { recursive: true });
            await mkdir(sharedRoot, { recursive: true });
            await mkdir(unrelatedRoot, { recursive: true });

            const sharedFile = join(sharedRoot, "data.txt");
            await writeFile(sharedFile, "shared-content", "utf8");
            const unrelatedFile = join(unrelatedRoot, "other.txt");
            await writeFile(unrelatedFile, "other.txt", "utf8");

            // 文件类 Tool 只提交相对路径，主根内指向附加根的符号链接是它们的实际入口。
            await symlink(sharedRoot, join(projectRoot, "shared-link"));
            await symlink(unrelatedRoot, join(projectRoot, "unrelated-link"));

            const sandbox = createWorkspaceSandbox(projectRoot, { additionalRoots: [sharedRoot] });
            assert.equal(sandbox.root, resolve(projectRoot));

            const resolvedShared = await sandbox.resolveTarget(sharedFile, {});
            assert.equal(resolvedShared.ok, true);
            if (resolvedShared.ok) {
                assert.equal(await sandbox.readTextFile(resolvedShared.path), "shared-content");
                await sandbox.writeTextFile(resolvedShared.path, "updated-content");
                assert.equal(await sandbox.readTextFile(resolvedShared.path), "updated-content");
            }

            const resolvedLink = await sandbox.resolveExistingPath("shared-link/data.txt");
            assert.equal(resolvedLink.ok, true);

            const resolvedUnrelated = await sandbox.resolveTarget(unrelatedFile, {});
            assert.equal(resolvedUnrelated.ok, false);
            if (!resolvedUnrelated.ok) {
                assert.equal(resolvedUnrelated.failure.code, "PATH_OUTSIDE_WORKSPACE");
            }

            const resolvedUnrelatedLink = await sandbox.resolveTarget("unrelated-link/other.txt", {});
            assert.equal(resolvedUnrelatedLink.ok, false);
            if (!resolvedUnrelatedLink.ok) {
                assert.equal(resolvedUnrelatedLink.failure.code, "PATH_OUTSIDE_WORKSPACE");
            }
        } finally {
            await rm(tempRoot, { recursive: true, force: true });
        }
    });

    it("未提供附加根目录时保持单根边界", async () => {
        const tempRoot = await mkdtemp(join(tmpdir(), "sandbox-single-root-"));

        try {
            const projectRoot = join(tempRoot, "project");
            const sharedRoot = join(tempRoot, "shared");
            await mkdir(projectRoot, { recursive: true });
            await mkdir(sharedRoot, { recursive: true });
            await writeFile(join(sharedRoot, "data.txt"), "shared-content", "utf8");
            await symlink(sharedRoot, join(projectRoot, "shared-link"));

            const sandbox = createWorkspaceSandbox(projectRoot);
            const resolved = await sandbox.resolveTarget("shared-link/data.txt", {});
            assert.equal(resolved.ok, false);
            if (!resolved.ok) {
                assert.equal(resolved.failure.code, "PATH_OUTSIDE_WORKSPACE");
            }
        } finally {
            await rm(tempRoot, { recursive: true, force: true });
        }
    });

    it("附加根目录拒绝空串与相对路径", () => {
        assert.throws(
            () => createWorkspaceSandbox("/tmp", { additionalRoots: [""] }),
            /additionalRoots entries must be non-empty/,
        );
        assert.throws(
            () => createWorkspaceSandbox("/tmp", { additionalRoots: ["   "] }),
            /additionalRoots entries must be non-empty/,
        );
        assert.throws(
            () => createWorkspaceSandbox("/tmp", { additionalRoots: ["relative/dir"] }),
            /additionalRoots entry must be an absolute path: relative\/dir/,
        );

        // 与主根重复或彼此重复的条目被忽略，不改变已绑定的边界。
        assert.doesNotThrow(
            () => createWorkspaceSandbox("/tmp", { additionalRoots: ["/tmp", "/tmp/", "/var"] }),
        );
    });
});

describe("工作区根目录集合", () => {
    it("matchesWorkspaceRoot 接受任一绑定根目录的等价写法", async () => {
        const tempRoot = await mkdtemp(join(tmpdir(), "sandbox-root-set-"));

        try {
            const projectRoot = join(tempRoot, "project");
            const sharedRoot = join(tempRoot, "shared");
            const unrelatedRoot = join(tempRoot, "unrelated");
            await mkdir(projectRoot, { recursive: true });
            await mkdir(sharedRoot, { recursive: true });
            await mkdir(unrelatedRoot, { recursive: true });

            const roots = [projectRoot, sharedRoot];
            assert.equal(await matchesWorkspaceRoot(roots, projectRoot), true);
            assert.equal(await matchesWorkspaceRoot(roots, sharedRoot), true);
            assert.equal(await matchesWorkspaceRoot(roots, unrelatedRoot), false);

            // 符号链接写法与真实路径写法互相等价。
            const projectLink = join(tempRoot, "project-link");
            await symlink(projectRoot, projectLink);
            assert.equal(await matchesWorkspaceRoot(roots, projectLink), true);
            assert.equal(await matchesWorkspaceRoot([projectLink], projectRoot), true);
        } finally {
            await rm(tempRoot, { recursive: true, force: true });
        }
    });
});

