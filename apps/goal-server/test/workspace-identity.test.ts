import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

import { LocalHost } from "../src/local-host";
import { resolveLocalProjectIdentity } from "../src/project-instance";
import { resolveWorkspaceIdentityRoot } from "../src/runtime/workspace-identity";

const execFile = promisify(execFileCallback);

const settingsText = `{
  "providers": {
    "openai": {
      "main": {
        "baseUrl": "https://gateway.example/v1",
        "apiKey": "sk-test",
        "models": [{ "id": "test-model", "contextWindow": 128000, "maxOutputTokens": 8192 }]
      }
    }
  },
  "selection": { "family": "openai", "name": "main", "model": "test-model" }
}
`;

async function git(cwd: string, args: readonly string[]): Promise<void> {
    await execFile("git", ["-C", cwd, ...args], { encoding: "utf8" });
}

async function createRepository(root: string): Promise<string> {
    await mkdir(root, { recursive: true });
    await git(root, ["init", "-q"]);
    await git(root, ["-c", "user.email=test@example.com", "-c", "user.name=Test", "commit", "--allow-empty", "-q", "-m", "init"]);
    return realpath(root);
}

test("非 Git 目录以自身作为身份根", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-identity-plain-"));
    try {
        assert.equal(await resolveWorkspaceIdentityRoot(root), await realpath(root));
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("仓库根与子目录解析到同一身份根", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-identity-repo-"));
    try {
        const repository = await createRepository(join(root, "project"));
        const subdirectory = join(repository, "apps");
        await mkdir(subdirectory, { recursive: true });
        assert.equal(await resolveWorkspaceIdentityRoot(repository), repository);
        assert.equal(await resolveWorkspaceIdentityRoot(subdirectory), repository);

        // 子目录执行根与仓库根共用存储与所有权锁所需的稳定标识。
        const env = { LAZYGOAL_HOME: join(root, "home") } as NodeJS.ProcessEnv;
        const [repositoryIdentity, subdirectoryIdentity] = await Promise.all([
            resolveLocalProjectIdentity(repository, env),
            resolveLocalProjectIdentity(subdirectory, env),
        ]);
        assert.equal(subdirectoryIdentity.workspaceId, repositoryIdentity.workspaceId);
        assert.equal(subdirectoryIdentity.workspaceIdentityRoot, repositoryIdentity.workspaceIdentityRoot);
        assert.equal(subdirectoryIdentity.workspaceRoot, await realpath(subdirectory));
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("linked worktree 解析到主仓库根", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-identity-worktree-"));
    try {
        const repository = await createRepository(join(root, "project"));
        const worktree = join(root, "linked");
        await git(repository, ["worktree", "add", "-q", "-b", "side", worktree]);
        assert.equal(await resolveWorkspaceIdentityRoot(worktree), repository);

        const env = { LAZYGOAL_HOME: join(root, "home") } as NodeJS.ProcessEnv;
        const [repositoryIdentity, worktreeIdentity] = await Promise.all([
            resolveLocalProjectIdentity(repository, env),
            resolveLocalProjectIdentity(worktree, env),
        ]);
        assert.equal(worktreeIdentity.workspaceId, repositoryIdentity.workspaceId);
        assert.equal(worktreeIdentity.workspaceRoot, await realpath(worktree));
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("从 worktree 启动复用主仓库的 workspace manifest", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-identity-manifest-"));
    const home = join(root, "home");
    const profileDirectory = join(home, "agent-profiles");
    try {
        const repository = await createRepository(join(root, "project"));
        const worktree = join(root, "linked");
        await git(repository, ["worktree", "add", "-q", "-b", "side", worktree]);
        await mkdir(profileDirectory, { recursive: true });
        await writeFile(join(profileDirectory, "default.json"), JSON.stringify({
            schemaVersion: 1,
            id: "default",
            name: "Test",
            description: "Test",
            systemPrompt: "System prompt",
            instructions: [],
            toolIds: [],
        }));
        await writeFile(join(home, "settings.json"), settingsText, { encoding: "utf8", mode: 0o600 });

        const env = { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv;
        const identity = await resolveLocalProjectIdentity(repository, env);
        const primaryHost = new LocalHost({ env });
        const primary = await primaryHost.openProject(repository);
        try {
            assert.equal(primary.workspaceId, identity.workspaceId);
            assert.equal(primary.workspaceRoot, repository);
            assert.deepEqual(await readdir(join(home, "workspaces")), [identity.workspaceId]);
            const manifest = JSON.parse(
                await readFile(join(home, "workspaces", identity.workspaceId, "workspace.json"), "utf8"),
            ) as { readonly workspaceRoot?: unknown };
            assert.equal(manifest.workspaceRoot, repository);
        } finally {
            await primaryHost.close();
        }

        // 下一次启动从 linked worktree 打开：身份与 manifest 仍属于主仓库，不新建工作区目录。
        const linkedHost = new LocalHost({ env });
        try {
            const linked = await linkedHost.openProject(worktree);
            assert.equal(linked.workspaceId, identity.workspaceId);
            assert.equal(linked.workspaceRoot, await realpath(worktree));
            assert.deepEqual(await readdir(join(home, "workspaces")), [identity.workspaceId]);
        } finally {
            await linkedHost.close();
        }
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
