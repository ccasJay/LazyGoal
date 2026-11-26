import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
    resolveLazyGoalHomePaths,
    resolveWorkspaceHomePaths,
} from "../../../packages/config/src/index";
import { readCrapSnapshots } from "../../../packages/browser/src/archviewer/crap-snapshot";
import { runCli } from "../src/cli";

interface CliRunResult {
    readonly exitCode: number;
    readonly output: readonly string[];
    readonly errors: readonly string[];
}

async function runMetricsRefresh(
    workspace: string,
    home: string,
    scope: string,
): Promise<CliRunResult> {
    const output: string[] = [];
    const errors: string[] = [];
    const exitCode = await runCli(
        ["metrics", "refresh", "--scope", scope],
        {
            cwd: workspace,
            env: { ...process.env, LAZYGOAL_HOME: home },
            writeOutput: (message) => output.push(message),
            writeError: (message) => errors.push(message),
        },
    );
    return { exitCode, output, errors };
}

async function writeCrapFixture(workspace: string, scope: string): Promise<void> {
    await mkdir(join(workspace, scope, "src"), { recursive: true });
    await mkdir(join(workspace, scope, "test"), { recursive: true });
    await writeFile(
        join(workspace, scope, "src", "value.ts"),
        [
            "export function value(flag: boolean): number {",
            "    if (flag) return 1;",
            "    return 0;",
            "}",
        ].join("\n"),
    );
    await writeFile(
        join(workspace, scope, "test", "value.test.ts"),
        [
            'import assert from "node:assert/strict";',
            'import { test } from "node:test";',
            'import { value } from "../src/value";',
            'test("value", () => {',
            "    assert.equal(value(true), 1);",
            "    assert.equal(value(false), 0);",
            "});",
        ].join("\n"),
    );
}

async function writeModulePackageJson(workspace: string): Promise<void> {
    await writeFile(join(workspace, "package.json"), JSON.stringify({ type: "module" }) + "\n");
}

test("metrics refresh fails from an empty workspace without writing a snapshot", { timeout: 20_000 }, async () => {
    const workspace = await mkdtemp(join(tmpdir(), "lazygoal-metrics-empty-workspace-"));
    const home = await mkdtemp(join(tmpdir(), "lazygoal-metrics-empty-home-"));
    try {
        const { exitCode, output, errors } = await runMetricsRefresh(workspace, home, "packages/runtime");

        assert.equal(exitCode, 1);
        assert.match(errors.join("\n"), /No source files found for packages\/runtime\./);
        assert.deepEqual(output, []);
        await assert.rejects(readdir(join(home, "workspaces")), /ENOENT/);
    } finally {
        await rm(workspace, { recursive: true, force: true });
        await rm(home, { recursive: true, force: true });
    }
});

test("metrics refresh runs a temporary package and writes its snapshot", { timeout: 60_000 }, async () => {
    const workspace = await mkdtemp(join(tmpdir(), "lazygoal-metrics-workspace-"));
    const home = await mkdtemp(join(tmpdir(), "lazygoal-metrics-home-"));
    try {
        await writeModulePackageJson(workspace);
        await writeCrapFixture(workspace, "packages/demo");

        const { exitCode, output, errors } = await runMetricsRefresh(workspace, home, "packages/demo");
        assert.equal(exitCode, 0, errors.join("\n"));
        assert.match(output.join("\n"), /CRAP snapshot updated: packages\/demo, 1 files, 1 functions/);
        const homePaths = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: home });
        const workspacePaths = await resolveWorkspaceHomePaths(homePaths, workspace);
        const [snapshot] = await readCrapSnapshots(workspacePaths.workspaceDirectory);
        assert.equal(snapshot?.scope, "packages/demo");
        assert.equal(snapshot?.files[0]?.path, "packages/demo/src/value.ts");
    } finally {
        await rm(workspace, { recursive: true, force: true });
        await rm(home, { recursive: true, force: true });
    }
});

test("metrics refresh collects the Goal Server app next to an existing package snapshot", { timeout: 120_000 }, async () => {
    const workspace = await mkdtemp(join(tmpdir(), "lazygoal-metrics-app-workspace-"));
    const home = await mkdtemp(join(tmpdir(), "lazygoal-metrics-app-home-"));
    try {
        await writeModulePackageJson(workspace);
        await writeCrapFixture(workspace, "packages/demo");
        await writeCrapFixture(workspace, "apps/goal-server");

        const packageRun = await runMetricsRefresh(workspace, home, "packages/demo");
        assert.equal(packageRun.exitCode, 0, packageRun.errors.join("\n"));

        const homePaths = resolveLazyGoalHomePaths({ LAZYGOAL_HOME: home });
        const workspacePaths = await resolveWorkspaceHomePaths(homePaths, workspace);
        const packageSnapshotBefore = (await readCrapSnapshots(workspacePaths.workspaceDirectory))
            .find((snapshot) => snapshot.scope === "packages/demo");
        assert.ok(packageSnapshotBefore !== undefined);

        const appRun = await runMetricsRefresh(workspace, home, "apps/goal-server");
        assert.equal(appRun.exitCode, 0, appRun.errors.join("\n"));
        assert.match(
            appRun.output.join("\n"),
            /CRAP snapshot updated: apps\/goal-server, 1 files, 1 functions/,
        );

        const snapshots = await readCrapSnapshots(workspacePaths.workspaceDirectory);
        assert.deepEqual(
            snapshots.map((snapshot) => snapshot.scope),
            ["apps/goal-server", "packages/demo"],
        );
        const appSnapshot = snapshots.find((snapshot) => snapshot.scope === "apps/goal-server");
        assert.equal(appSnapshot?.files[0]?.path, "apps/goal-server/src/value.ts");
        assert.equal(appSnapshot?.files[0]?.functions[0]?.name, "value");
        const packageSnapshotAfter = snapshots.find((snapshot) => snapshot.scope === "packages/demo");
        assert.deepEqual(packageSnapshotAfter, packageSnapshotBefore);
    } finally {
        await rm(workspace, { recursive: true, force: true });
        await rm(home, { recursive: true, force: true });
    }
});

test("metrics refresh rejects a Goal Server scope linked outside the workspace", { timeout: 20_000 }, async () => {
    const workspace = await mkdtemp(join(tmpdir(), "lazygoal-metrics-link-workspace-"));
    const outside = await mkdtemp(join(tmpdir(), "lazygoal-metrics-link-outside-"));
    const home = await mkdtemp(join(tmpdir(), "lazygoal-metrics-link-home-"));
    try {
        await writeModulePackageJson(workspace);
        await mkdir(join(workspace, "apps"), { recursive: true });
        await writeCrapFixture(outside, ".");
        await symlink(outside, join(workspace, "apps", "goal-server"));

        const { exitCode, output, errors } = await runMetricsRefresh(workspace, home, "apps/goal-server");

        assert.equal(exitCode, 1);
        assert.match(
            errors.join("\n"),
            /CRAP scope "apps\/goal-server" is not a real directory inside the workspace\./,
        );
        assert.deepEqual(output, []);
        await assert.rejects(readdir(join(home, "workspaces")), /ENOENT/);
    } finally {
        await rm(workspace, { recursive: true, force: true });
        await rm(outside, { recursive: true, force: true });
        await rm(home, { recursive: true, force: true });
    }
});
