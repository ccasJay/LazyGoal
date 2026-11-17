import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

import { createCompositionRoot, createDefaultToolPolicy } from "../src/composition-root";
import { resolveWorkspaceIdentityRoot } from "../src/runtime/workspace-identity";

const execFile = promisify(execFileCallback);

const agentProfile = {
    id: "default",
    systemPrompt: "System prompt",
    instructions: [],
    toolIds: [],
};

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

test("从 worktree 启动复用主仓库的 workspace manifest", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-identity-manifest-"));
    const home = join(root, "home");
    try {
        const repository = await createRepository(join(root, "project"));
        const worktree = join(root, "linked");
        await git(repository, ["worktree", "add", "-q", "-b", "side", worktree]);
        await mkdir(home, { recursive: true });
        await writeFile(join(home, "settings.json"), settingsText, { encoding: "utf8", mode: 0o600 });

        const primary = await createCompositionRoot({
            cwd: repository,
            env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
            profile: agentProfile,
            toolPolicy: createDefaultToolPolicy(),
        });
        await primary.resources.closeAll().catch(() => undefined);

        const workspaces = await readdir(join(home, "workspaces"));
        assert.equal(workspaces.length, 1);
        const manifest = JSON.parse(
            await readFile(join(home, "workspaces", workspaces[0]!, "workspace.json"), "utf8"),
        ) as { readonly workspaceRoot?: unknown };
        assert.equal(manifest.workspaceRoot, repository);

        const linked = await createCompositionRoot({
            cwd: worktree,
            env: { LAZYGOAL_HOME: home } as NodeJS.ProcessEnv,
            profile: agentProfile,
            toolPolicy: createDefaultToolPolicy(),
        });
        await linked.resources.closeAll().catch(() => undefined);
        assert.equal((await readdir(join(home, "workspaces"))).length, 1);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
