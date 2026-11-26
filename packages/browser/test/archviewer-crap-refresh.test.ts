import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { refreshArchitectureCrap } from "../src/archviewer/crap-refresh";
import { readCrapSnapshots } from "../src/archviewer/crap-snapshot";

test("CRAP refresh keeps the previous snapshot when no function has a CRAP score", { timeout: 120_000 }, async () => {
    const workspaceRoot = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-crap-no-score-")));
    const workspaceDataDirectory = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-crap-no-score-data-")));
    try {
        await mkdir(join(workspaceRoot, "packages", "demo", "src"), { recursive: true });
        await mkdir(join(workspaceRoot, "packages", "demo", "test"), { recursive: true });
        await mkdir(join(workspaceRoot, "packages", "other", "src"), { recursive: true });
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
        await writeFile(
            join(workspaceRoot, "packages", "other", "src", "value.ts"),
            [
                "export function value(flag: boolean): number {",
                "    return flag ? 2 : 3;",
                "}",
            ].join("\n"),
        );
        const testPath = join(workspaceRoot, "packages", "demo", "test", "value.test.ts");
        const coveredTest = [
            'import assert from "node:assert/strict";',
            'import { test } from "node:test";',
            'import { value } from "../src/value";',
            'test("covers value", () => {',
            "    assert.equal(value(true), 1);",
            "    assert.equal(value(false), 0);",
            "});",
        ].join("\n");
        const otherOnlyTest = [
            'import assert from "node:assert/strict";',
            'import { test } from "node:test";',
            'import { value } from "../../other/src/value";',
            'test("imports another package", () => {',
            "    assert.equal(value(true), 2);",
            "});",
        ].join("\n");
        const uncoveredSource = [
            "export const marker = 1;",
            'if (process.env.LG_NEVER === "1") {',
            "    function value(flag: boolean): number {",
            "        if (flag) return 1;",
            "        return 0;",
            "    }",
            "    void value;",
            "}",
        ].join("\n");
        const uncoveredTest = [
            'import { test } from "node:test";',
            'import { marker } from "../src/value";',
            'test("loads without calling", () => {',
            '    if (marker !== 1) throw new Error("missing marker");',
            "});",
        ].join("\n");

        await writeFile(testPath, coveredTest);
        const first = await refreshArchitectureCrap({
            workspaceRoot,
            scope: "packages/demo",
            workspaceDataDirectory,
        });
        assert.equal(first.ok, true, first.ok ? "" : first.error);
        const [covered] = await readCrapSnapshots(workspaceDataDirectory);
        assert.ok(covered);
        assert.equal(covered.files[0]?.functions[0]?.coverage, 1);
        assert.equal(covered.files[0]?.sourceHash?.length, 64);

        await writeFile(testPath, otherOnlyTest);
        const second = await refreshArchitectureCrap({
            workspaceRoot,
            scope: "packages/demo",
            workspaceDataDirectory,
        });
        assert.equal(second.ok, false);
        if (second.ok) return;
        assert.match(second.error, /No CRAP scores found for packages\/demo\/src\./);
        const [preserved] = await readCrapSnapshots(workspaceDataDirectory);
        assert.deepEqual(preserved, covered);

        await writeFile(testPath, uncoveredTest);
        await writeFile(join(workspaceRoot, "packages", "demo", "src", "value.ts"), uncoveredSource);
        const third = await refreshArchitectureCrap({
            workspaceRoot,
            scope: "packages/demo",
            workspaceDataDirectory,
        });
        assert.equal(third.ok, true, third.ok ? "" : third.error);
        const [zeroCoverage] = await readCrapSnapshots(workspaceDataDirectory);
        assert.ok(zeroCoverage !== undefined);
        assert.notEqual(zeroCoverage.collectedAt, covered.collectedAt);
        const value = zeroCoverage.files
            .find((file) => file.path === "packages/demo/src/value.ts")
            ?.functions.find((fn) => fn.name === "value");
        assert.equal(value?.coverage, 0);
        assert.equal(value?.coverageKind, "line");
        assert.equal(value?.crap, 6);
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
        await rm(workspaceDataDirectory, { recursive: true, force: true });
    }
});

test("CRAP refresh rejects source changes that happen during collection", { timeout: 120_000 }, async () => {
    const workspaceRoot = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-crap-changing-source-")));
    const workspaceDataDirectory = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-crap-changing-source-data-")));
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
        await writeFile(
            testPath,
            [
                'import assert from "node:assert/strict";',
                'import { test } from "node:test";',
                'import { value } from "../src/value";',
                'test("covers value", () => {',
                "    assert.equal(value(true), 1);",
                "});",
            ].join("\n"),
        );
        const first = await refreshArchitectureCrap({
            workspaceRoot,
            scope: "packages/demo",
            workspaceDataDirectory,
        });
        assert.equal(first.ok, true, first.ok ? "" : first.error);
        const [covered] = await readCrapSnapshots(workspaceDataDirectory);
        assert.ok(covered);

        await writeFile(
            testPath,
            [
                'import assert from "node:assert/strict";',
                'import { test } from "node:test";',
                'import { writeFile } from "node:fs/promises";',
                'import { join } from "node:path";',
                'import { value } from "../src/value";',
                'test("mutates source", async () => {',
                '    await writeFile(join(import.meta.dirname, "../src/value.ts"), "export function value(flag: boolean): number {\\n    return flag ? 5 : 6;\\n}\\n");',
                '    assert.equal(typeof value, "function");',
                "});",
            ].join("\n"),
        );
        const second = await refreshArchitectureCrap({
            workspaceRoot,
            scope: "packages/demo",
            workspaceDataDirectory,
        });
        assert.equal(second.ok, false);
        if (second.ok) return;
        assert.match(second.error, /Source files for packages\/demo changed during metrics collection\./);
        const [preserved] = await readCrapSnapshots(workspaceDataDirectory);
        assert.deepEqual(preserved, covered);
    } finally {
        await rm(workspaceRoot, { recursive: true, force: true });
        await rm(workspaceDataDirectory, { recursive: true, force: true });
    }
});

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
