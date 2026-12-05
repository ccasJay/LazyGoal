import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

import { resolveProjectHomePaths, resolveLazyGoalHomePaths } from "../../../packages/config/src/index";
import { LocalHost } from "../src/local-host";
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
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("同一个项目换主目录后复用项目数据目录与 project.json", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-project-manifest-"));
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
        const projectPaths = resolveProjectHomePaths(resolveLazyGoalHomePaths(env), "project-identity");
        const primaryHost = new LocalHost({ env });
        const primary = await primaryHost.openProject({ projectId: "project-identity", mainFolderRoot: repository });
        try {
            assert.equal(primary.projectId, "project-identity");
            assert.equal(primary.workspaceRoot, repository);
            assert.equal(primary.dataDirectory, projectPaths.projectDirectory);
            assert.deepEqual(await readdir(join(home, "projects")), ["project-identity"]);
            const manifest = JSON.parse(
                await readFile(join(projectPaths.projectDirectory, "project.json"), "utf8"),
            ) as { readonly projectId?: unknown };
            assert.equal(manifest.projectId, "project-identity");
        } finally {
            await primaryHost.close();
        }

        // 下一次启动换成 linked worktree 作为主目录：数据目录与清单仍属于同一个项目。
        const linkedHost = new LocalHost({ env });
        try {
            const linked = await linkedHost.openProject({ projectId: "project-identity", mainFolderRoot: worktree });
            assert.equal(linked.projectId, "project-identity");
            assert.equal(linked.workspaceRoot, await realpath(worktree));
            assert.deepEqual(await readdir(join(home, "projects")), ["project-identity"]);
        } finally {
            await linkedHost.close();
        }
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
