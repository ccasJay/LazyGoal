import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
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

const projectA: RegisteredProject = { workspaceId: "a".repeat(64), workspaceRoot: "/workspace/a" };
const projectB: RegisteredProject = { workspaceId: "b".repeat(64), workspaceRoot: "/workspace/b" };

test("readProjectRegistry 在文件不存在时返回空列表", async () => {
    await withDirectory(async (directory) => {
        assert.deepEqual(await readProjectRegistry(join(directory, "projects.json")), []);
    });
});

test("writeProjectRegistry 保留添加顺序并写入 0600 权限", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeProjectRegistry(file, [projectB, projectA]);

        assert.deepEqual(await readProjectRegistry(file), [projectB, projectA]);
        const text = await readFile(file, "utf8");
        assert.equal(JSON.parse(text).schemaVersion, 1);
        if (process.platform !== "win32") {
            assert.equal((await stat(file)).mode & 0o777, 0o600);
        }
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

test("readProjectRegistry 拒绝不支持的 schemaVersion", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeFile(file, JSON.stringify({ schemaVersion: 2, projects: [] }));

        await assert.rejects(
            readProjectRegistry(file),
            (error: unknown) => error instanceof ProjectRegistryFileError,
        );
    });
});

test("readProjectRegistry 拒绝重复的 workspaceId", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeFile(file, JSON.stringify({ schemaVersion: 1, projects: [projectA, projectA] }));

        await assert.rejects(
            readProjectRegistry(file),
            (error: unknown) => error instanceof ProjectRegistryFileError,
        );
    });
});

test("writeProjectRegistry 拒绝相对路径且不改动磁盘", async () => {
    await withDirectory(async (directory) => {
        const file = join(directory, "projects.json");
        await writeProjectRegistry(file, [projectA]);

        await assert.rejects(
            writeProjectRegistry(file, [projectA, { workspaceId: projectB.workspaceId, workspaceRoot: "relative" }]),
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
