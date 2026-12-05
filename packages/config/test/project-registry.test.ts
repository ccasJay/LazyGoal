import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
    normalizeProjectName,
    ProjectRegistryFileError,
    readProjectRegistry,
    serializeFileWrite,
    writeProjectRegistry,
    type RegisteredProject,
} from "../src/index";

async function withDirectory(run: (directory: string) => Promise<void>): Promise<void> {
    const directory = await mkdtemp(join(tmpdir(), "lg-project-registry-"));
    try {
        await run(directory);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
}

const projectA: RegisteredProject = {
    projectId: "project-a",
    name: "Desktop Suite",
    mainFolderId: "folder-a",
    folders: [{ folderId: "folder-a", path: "/workspace/a" }],
};
const projectB: RegisteredProject = {
    projectId: "project-b",
    name: "Backend",
    mainFolderId: null,
    folders: [],
};

test("readProjectRegistry 在文件不存在时返回空列表", async () => {
    await withDirectory(async (directory) => {
        assert.deepEqual(await readProjectRegistry(join(directory, "projects.json")), []);
    });
});

test("writeProjectRegistry 保留创建顺序并写入 0600 权限", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeProjectRegistry(file, [projectB, projectA]);

        assert.deepEqual(await readProjectRegistry(file), [projectB, projectA]);
        const text = await readFile(file, "utf8");
        assert.equal(JSON.parse(text).schemaVersion, 2);
        if (process.platform !== "win32") {
            assert.equal((await stat(file)).mode & 0o777, 0o600);
        }
    });
});

test("writeProjectRegistry 保存没有目录的项目", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeProjectRegistry(file, [projectB]);

        const [stored] = await readProjectRegistry(file);
        assert.deepEqual(stored, { projectId: "project-b", name: "Backend", mainFolderId: null, folders: [] });
    });
});

test("readProjectRegistry 拒绝无法解析的登记表", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeFile(file, "{ not json");

        await assert.rejects(
            readProjectRegistry(file),
            (error: unknown) => error instanceof ProjectRegistryFileError,
        );
    });
});

test("readProjectRegistry 拒绝不支持的 schemaVersion 并报告实际版本", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeFile(file, JSON.stringify({ schemaVersion: 1, projects: [] }));

        await assert.rejects(
            readProjectRegistry(file),
            (error: unknown) => error instanceof ProjectRegistryFileError && /: 1$/u.test(error.message),
        );
    });
});

test("readProjectRegistry 拒绝重复的 projectId", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeFile(file, JSON.stringify({ schemaVersion: 2, projects: [projectA, projectA] }));

        await assert.rejects(
            readProjectRegistry(file),
            (error: unknown) => error instanceof ProjectRegistryFileError,
        );
    });
});

test("readProjectRegistry 拒绝引用不存在 folder 的 mainFolderId", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeFile(file, JSON.stringify({
            schemaVersion: 2,
            projects: [{ ...projectA, mainFolderId: "folder-missing" }],
        }));

        await assert.rejects(
            readProjectRegistry(file),
            (error: unknown) => error instanceof ProjectRegistryFileError,
        );
    });
});

test("readProjectRegistry 拒绝同一项目内重复的 folderId 与路径", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        const duplicateFolderId = {
            ...projectA,
            folders: [{ folderId: "folder-a", path: "/workspace/a" }, { folderId: "folder-a", path: "/workspace/b" }],
        };
        await writeFile(file, JSON.stringify({ schemaVersion: 2, projects: [duplicateFolderId] }));
        await assert.rejects(
            readProjectRegistry(file),
            (error: unknown) => error instanceof ProjectRegistryFileError,
        );

        const duplicatePath = {
            ...projectA,
            folders: [{ folderId: "folder-a", path: "/workspace/a" }, { folderId: "folder-b", path: "/workspace/a" }],
        };
        await writeFile(file, JSON.stringify({ schemaVersion: 2, projects: [duplicatePath] }));
        await assert.rejects(
            readProjectRegistry(file),
            (error: unknown) => error instanceof ProjectRegistryFileError,
        );
    });
});

test("readProjectRegistry 拒绝空名字和缺少首尾空白规范化的名字", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeFile(file, JSON.stringify({ schemaVersion: 2, projects: [{ ...projectA, name: "   " }] }));
        await assert.rejects(
            readProjectRegistry(file),
            (error: unknown) => error instanceof ProjectRegistryFileError,
        );

        await writeFile(file, JSON.stringify({ schemaVersion: 2, projects: [{ ...projectA, name: " Padded " }] }));
        await assert.rejects(
            readProjectRegistry(file),
            (error: unknown) => error instanceof ProjectRegistryFileError,
        );
    });
});

test("normalizeProjectName 去掉首尾空白", () => {
    assert.equal(normalizeProjectName("  Desktop Suite "), "Desktop Suite");
});

test("writeProjectRegistry 拒绝相对路径且不改动磁盘", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeProjectRegistry(file, [projectA]);

        await assert.rejects(
            writeProjectRegistry(file, [projectA, {
                ...projectB,
                folders: [{ folderId: "folder-b", path: "relative" }],
            }]),
            (error: unknown) => error instanceof ProjectRegistryFileError,
        );
        assert.deepEqual(await readProjectRegistry(file), [projectA]);
    });
});

test("serializeFileWrite 让并发读改写都保留在登记表中", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        const added = [projectA, projectB];

        await Promise.all(added.map((project) => serializeFileWrite(file, async () => {
            const current = await readProjectRegistry(file);
            await writeProjectRegistry(file, [...current, project]);
        })));

        assert.deepEqual(await readProjectRegistry(file), added);
    });
});
