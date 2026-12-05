import assert from "node:assert/strict";
import { chmod, mkdir, readFile, symlink, mkdtemp, rename, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
    ensureProjectManifest,
    ensureSecureConfigFile,
    ensureSecureHomeDirectories,
    ensureSecureProjectDirectories,
    ensureWorkspaceManifest,
    resolveLazyGoalHomePaths,
    resolveProjectHomePaths,
    resolveWorkspaceHomePaths,
    LazyGoalHomeConfigurationError,
    ProjectManifestProtocolError,
    WorkspaceManifestProtocolError,
} from "../src/index";

test("resolveLazyGoalHomePaths 默认使用 HOME/.lazygoal 且忽略 XDG_CONFIG_HOME", () => {
    const fakeHome = "/tmp/lazygoal-home-user";
    const paths = resolveLazyGoalHomePaths({
        HOME: fakeHome,
        XDG_CONFIG_HOME: "/tmp/legacy-xdg",
    });
    assert.equal(paths.homeDirectory, join(fakeHome, ".lazygoal"));
    assert.equal(paths.settingsFile, join(fakeHome, ".lazygoal", "settings.json"));
    assert.equal(paths.agentProfilesDir, join(fakeHome, ".lazygoal", "agent-profiles"));
});

test("resolveLazyGoalHomePaths 使用绝对 LAZYGOAL_HOME 覆盖默认路径", () => {
    const paths = resolveLazyGoalHomePaths({
        HOME: "/tmp/ignored-home",
        LAZYGOAL_HOME: "/tmp/custom-lazygoal",
        XDG_CONFIG_HOME: "/tmp/ignored-xdg",
    });
    assert.equal(paths.homeDirectory, "/tmp/custom-lazygoal");
});

test("resolveLazyGoalHomePaths 拒绝相对 LAZYGOAL_HOME", () => {
    assert.throws(
        () => resolveLazyGoalHomePaths({ LAZYGOAL_HOME: "relative-home" }),
        (error: unknown) => error instanceof LazyGoalHomeConfigurationError,
    );
});

test("resolveLazyGoalHomePaths 处理空白覆盖并且不创建任何路径", async () => {
    const home = await mkdtemp(join(tmpdir(), "lazygoal-home-test-"));
    const paths = resolveLazyGoalHomePaths({ HOME: home, LAZYGOAL_HOME: "  " });
    assert.equal(paths.homeDirectory, join(home, ".lazygoal"));
    await assert.rejects(stat(paths.homeDirectory));
});

test("ensureSecureHomeDirectories 创建 Home 目录并设置 POSIX 安全权限", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-home-dir-test-"));
    const paths = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: join(root, "home") });
    await ensureSecureHomeDirectories(paths);
    assert.ok((await stat(paths.homeDirectory)).isDirectory());
    assert.ok((await stat(paths.projectsDir)).isDirectory());
    if (process.platform !== "win32") {
        assert.equal((await stat(paths.homeDirectory)).mode & 0o777, 0o700);
        assert.equal((await stat(paths.agentProfilesDir)).mode & 0o777, 0o700);
    }
});

test("resolveProjectHomePaths 把项目数据放在 projects/<projectId> 下", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-project-home-test-"));
    const paths = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: join(root, "home") });
    const project = resolveProjectHomePaths(paths, "project-1");

    assert.equal(project.projectDirectory, join(paths.projectsDir, "project-1"));
    assert.equal(project.manifestFile, join(project.projectDirectory, "project.json"));
    assert.equal(project.goalsDirectory, join(project.projectDirectory, "goals"));
    assert.equal(project.worktreesDirectory, join(project.projectDirectory, "worktrees"));
    await assert.rejects(stat(project.projectDirectory));
});

test("resolveProjectHomePaths 拒绝逃出 projects 目录的项目标识", () => {
    const paths = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: "/tmp/lazygoal-project-id-test" });
    for (const projectId of ["", ".", "..", "../escape", "nested/id"]) {
        assert.throws(
            () => resolveProjectHomePaths(paths, projectId),
            (error: unknown) => error instanceof LazyGoalHomeConfigurationError,
        );
    }
});

test("ensureProjectManifest 原子创建并拒绝身份不一致", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-project-manifest-test-"));
    const home = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: join(root, "home") });
    const paths = resolveProjectHomePaths(home, "project-1");
    await ensureProjectManifest(paths);
    const manifest = JSON.parse(await readFile(paths.manifestFile, "utf8")) as {
        schemaVersion: number;
        projectId: string;
    };
    assert.deepEqual(manifest, { schemaVersion: 1, projectId: "project-1" });
    if (process.platform !== "win32") assert.equal((await stat(paths.manifestFile)).mode & 0o777, 0o600);

    await ensureProjectManifest(paths);
    await writeFile(paths.manifestFile, JSON.stringify({ schemaVersion: 1, projectId: "project-2" }));
    await assert.rejects(
        ensureProjectManifest(paths),
        (error: unknown) => error instanceof ProjectManifestProtocolError,
    );
});

test("ensureProjectManifest 拒绝损坏的项目清单", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-project-manifest-corrupt-test-"));
    const home = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: join(root, "home") });
    const paths = resolveProjectHomePaths(home, "project-1");
    await mkdir(paths.projectDirectory, { recursive: true });
    await writeFile(paths.manifestFile, "{invalid-json");

    await assert.rejects(
        ensureProjectManifest(paths),
        (error: unknown) => error instanceof ProjectManifestProtocolError,
    );
});

test("ensureSecureProjectDirectories 创建项目运行目录", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-project-dirs-test-"));
    const home = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: join(root, "home") });
    const paths = resolveProjectHomePaths(home, "project-1");
    await ensureSecureProjectDirectories(paths);

    assert.ok((await stat(paths.goalsDirectory)).isDirectory());
    assert.ok((await stat(paths.worktreesDirectory)).isDirectory());
    assert.ok((await stat(paths.benchmarksDirectory)).isDirectory());
    assert.ok((await stat(paths.gepaDirectory)).isDirectory());
    if (process.platform !== "win32") {
        assert.equal((await stat(paths.projectDirectory)).mode & 0o777, 0o700);
    }
});

test("ensureSecureConfigFile 设置 POSIX 敏感文件安全权限", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-home-file-test-"));
    const filePath = join(root, "config.toml");
    await writeFile(filePath, "[llm]\n");
    await chmod(filePath, 0o644);
    await ensureSecureConfigFile(filePath);
    if (process.platform !== "win32") assert.equal((await stat(filePath)).mode & 0o777, 0o600);
});

test("resolveWorkspaceHomePaths 对同一 realpath 生成稳定 workspace ID", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-workspace-test-"));
    const link = join(root, "link");
    await symlink(root, link, "dir");
    const home = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: join(root, "home") });
    const first = await resolveWorkspaceHomePaths(home, root);
    const second = await resolveWorkspaceHomePaths(home, link);
    assert.equal(first.workspaceId, second.workspaceId);
    assert.equal(first.workspaceDirectory, second.workspaceDirectory);
    assert.equal(first.goalsDirectory, join(first.workspaceDirectory, "goals"));
});

test("resolveWorkspaceHomePaths 为不同 checkout 隔离并在路径移动后生成新 ID", async () => {
    const parent = await mkdtemp(join(tmpdir(), "lazygoal-workspace-identity-test-"));
    const firstRoot = join(parent, "first");
    const secondRoot = join(parent, "second");
    const movedRoot = join(parent, "moved");
    await mkdir(firstRoot);
    await mkdir(secondRoot);
    const home = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: join(parent, "home") });

    const first = await resolveWorkspaceHomePaths(home, firstRoot);
    const second = await resolveWorkspaceHomePaths(home, secondRoot);
    assert.notEqual(first.workspaceId, second.workspaceId);

    await rename(firstRoot, movedRoot);
    const moved = await resolveWorkspaceHomePaths(home, movedRoot);
    assert.notEqual(first.workspaceId, moved.workspaceId);
});

test("ensureWorkspaceManifest 原子创建并拒绝身份不一致", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-manifest-test-"));
    const home = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: join(root, "home") });
    const paths = await resolveWorkspaceHomePaths(home, root);
    await ensureWorkspaceManifest(paths, root);
    const manifest = JSON.parse(await readFile(paths.manifestFile, "utf8")) as { schemaVersion: number; workspaceRoot: string };
    assert.deepEqual(manifest, { schemaVersion: 1, workspaceRoot: root });
    if (process.platform !== "win32") assert.equal((await stat(paths.manifestFile)).mode & 0o777, 0o600);
    await assert.rejects(
        ensureWorkspaceManifest(paths, "/different/workspace"),
        (error: unknown) => error instanceof WorkspaceManifestProtocolError,
    );
});

test("ensureWorkspaceManifest 拒绝损坏的身份清单", async () => {
    const root = await mkdtemp(join(tmpdir(), "lazygoal-manifest-corrupt-test-"));
    const home = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: join(root, "home") });
    const paths = await resolveWorkspaceHomePaths(home, root);
    await mkdir(paths.workspaceDirectory, { recursive: true });
    await writeFile(paths.manifestFile, "{invalid-json");

    await assert.rejects(
        ensureWorkspaceManifest(paths, root),
        (error: unknown) => error instanceof WorkspaceManifestProtocolError,
    );
});
