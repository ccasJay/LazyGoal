import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { refreshArchitectureCrap } from "../src/archviewer/crap-refresh";
import { readCrapSnapshots } from "../src/archviewer/crap-snapshot";

test("CRAP refresh writes a snapshot and a failed refresh keeps the previous one", { timeout: 60_000 }, async () => {
    const workspaceRoot = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-crap-refresh-")));
    const workspaceDataDirectory = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-crap-refresh-data-")));
    try {
        await mkdir(join(workspaceRoot, "packages", "demo", "src"), { recursive: true });
        await mkdir(join(workspaceRoot, "packages", "demo", "test"), { recursive: true });
        await writeFile(join(workspaceRoot, "package.json"), JSON.stringify({ type: "module" }) + "\n");
        await writeFile(
            join(workspaceRoot, "packages", "demo", "src", "value.ts"),
            [
                "export function value(flag: boolean): number {",
                "    if (flag) return 1;",
                "    return 0;",
                "}",
            ].join("\n"),
        );
        const testPath = join(workspaceRoot, "packages", "demo", "test", "value.test.ts");
        const passingTest = [
            'import assert from "node:assert/strict";',
            'import { test } from "node:test";',
            'import { value } from "../src/value";',
            'test("returns both branches", () => {',
            "    assert.equal(value(true), 1);",
            "    assert.equal(value(false), 0);",
            "});",
        ].join("\n");
        await writeFile(testPath, passingTest);

        const first = await refreshArchitectureCrap({
            workspaceRoot,
            scope: "packages/demo",
            workspaceDataDirectory,
        });
        assert.equal(first.ok, true, first.ok ? "" : first.error);
        if (!first.ok) return;
        const [snapshot] = await readCrapSnapshots(workspaceDataDirectory);
        assert.ok(snapshot);
        assert.equal(snapshot.scope, "packages/demo");
        const file = snapshot.files.find((candidate) => candidate.path === "packages/demo/src/value.ts");
        assert.ok(file);
        assert.deepEqual(file.functions.map(({ name, cyclomaticComplexity, coverage, crap }) => ({
            name,
            cyclomaticComplexity,
            coverage,
            crap,
        })), [
            { name: "value", cyclomaticComplexity: 2, coverage: 1, crap: 2 },
        ]);

        await writeFile(testPath, passingTest.replace("value(false), 0", "value(false), 2"));
        const second = await refreshArchitectureCrap({
            workspaceRoot,
            scope: "packages/demo",
            workspaceDataDirectory,
        });
        assert.equal(second.ok, false);
        const [preserved] = await readCrapSnapshots(workspaceDataDirectory);
        assert.equal(preserved?.collectedAt, first.collectedAt);
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
        await rm(workspaceDataDirectory, { recursive: true, force: true });
    }
});
