import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

import {
    createBrowserArchitectureRoutes,
    createBrowserSessionAccess,
    type BrowserArchitectureGraph,
    type BrowserArchitectureReferencePreview,
} from "../src/index";
import type { CrapRefreshResult } from "../src/archviewer/crap-refresh";
import { writeCrapSnapshot, readCrapSnapshots, type CrapSnapshot } from "../src/archviewer/crap-snapshot";
import { hashSource } from "../src/archviewer/source-fingerprint";
import { createHttpService } from "../../http/src/index";

const REPOSITORY_ROOT = resolve(import.meta.dirname, "../../..");
const APP_ONLY_RULES = JSON.stringify({
    schemaVersion: 1,
    appDependencies: {
        "goal-board": ["web-contracts"],
    },
}, null, 2) + "\n";
const VIOLATION_RULES = JSON.stringify({
    schemaVersion: 1,
    appDependencies: {
        "goal-board": ["web-contracts"],
    },
    packageDependencies: {
        contracts: [],
        runtime: [],
        unused: [],
        "web-contracts": [],
    },
}, null, 2) + "\n";
const PACKAGE_VIOLATION_RULES = JSON.stringify({
    schemaVersion: 1,
    packageDependencies: {
        contracts: [],
        runtime: [],
        "web-contracts": ["contracts"],
    },
}, null, 2) + "\n";

const EXPECTED_GRAPH: BrowserArchitectureGraph = {
    components: [
        { id: "apps/goal-board", name: "goal-board", kind: "app", sourceRoot: "apps/goal-board/src", collectable: true },
        { id: "packages/unused", name: "unused", kind: "package", sourceRoot: "packages/unused/src", collectable: true },
        { id: "packages/web-contracts", name: "web-contracts", kind: "package", sourceRoot: "packages/web-contracts/src", collectable: true },
    ],
    files: [
        { path: "apps/goal-board/src/api.ts", componentId: "apps/goal-board" },
        { path: "apps/goal-board/src/local.ts", componentId: "apps/goal-board" },
        { path: "packages/unused/src/index.ts", componentId: "packages/unused" },
        { path: "packages/web-contracts/src/helper.ts", componentId: "packages/web-contracts" },
        { path: "packages/web-contracts/src/index.ts", componentId: "packages/web-contracts" },
    ],
    dependencies: [
        { from: "apps/goal-board/src/api.ts", to: "apps/goal-board/src/local.ts" },
        { from: "apps/goal-board/src/api.ts", to: "packages/web-contracts/src/index.ts" },
        { from: "apps/goal-board/src/local.ts", to: "packages/web-contracts/src/index.ts" },
        { from: "packages/web-contracts/src/index.ts", to: "packages/web-contracts/src/helper.ts" },
    ],
};

async function createRulesFixture(rules: string | null = VIOLATION_RULES): Promise<string> {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-rules-")));
    await mkdir(join(root, "apps", "goal-board", "src"), { recursive: true });
    await mkdir(join(root, "packages", "web-contracts", "src"), { recursive: true });
    await mkdir(join(root, "packages", "runtime", "src"), { recursive: true });
    await writeFile(
        join(root, "apps", "goal-board", "src", "api.ts"),
        [
            'import { contracts } from "../../../packages/web-contracts/src";',
            'import { runtime } from "../../../packages/runtime/src";',
            "export const value = contracts + runtime;",
        ].join("\n"),
    );
    await writeFile(
        join(root, "packages", "web-contracts", "src", "index.ts"),
        "export const contracts = 1;\n",
    );
    await writeFile(
        join(root, "packages", "runtime", "src", "index.ts"),
        "export const runtime = 1;\n",
    );
    if (rules !== null) {
        await writeFile(join(root, "architecture-rules.json"), rules);
    }
    return root;
}

async function createPackageRulesFixture(
    rules: string | null = PACKAGE_VIOLATION_RULES,
): Promise<string> {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-packages-")));
    await mkdir(join(root, "packages", "web-contracts", "src"), { recursive: true });
    await mkdir(join(root, "packages", "contracts", "src"), { recursive: true });
    await mkdir(join(root, "packages", "runtime", "src"), { recursive: true });
    await writeFile(
        join(root, "packages", "web-contracts", "src", "index.ts"),
        [
            'export { contract } from "../../contracts/src/index";',
            'export { runtime } from "../../runtime/src/index";',
            'export { helper } from "./helper";',
        ].join("\n"),
    );
    await writeFile(
        join(root, "packages", "web-contracts", "src", "helper.ts"),
        "export const helper = 1;\n",
    );
    await writeFile(
        join(root, "packages", "contracts", "src", "index.ts"),
        "export const contract = 1;\n",
    );
    await writeFile(
        join(root, "packages", "runtime", "src", "index.ts"),
        "export const runtime = 1;\n",
    );
    if (rules !== null) {
        await writeFile(join(root, "architecture-rules.json"), rules);
    }
    return root;
}

async function createEmptyAllowlistFixture(): Promise<string> {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-empty-")));
    await mkdir(join(root, "packages", "contracts", "src"), { recursive: true });
    await mkdir(join(root, "packages", "runtime", "src"), { recursive: true });
    await writeFile(
        join(root, "packages", "contracts", "src", "index.ts"),
        'export {} from "../../runtime/src/index";\n',
    );
    await writeFile(
        join(root, "packages", "runtime", "src", "index.ts"),
        "export const runtime = 1;\n",
    );
    await writeFile(
        join(root, "architecture-rules.json"),
        JSON.stringify({
            schemaVersion: 1,
            packageDependencies: { contracts: [], runtime: [] },
        }, null, 2) + "\n",
    );
    return root;
}

function runDependencyCheck(projectRoot: string): Promise<{ code: number; stdout: string; stderr: string }> {
    return new Promise((resolveResult) => {
        execFile(
            process.execPath,
            ["scripts/check-dependencies.mjs", projectRoot],
            { cwd: REPOSITORY_ROOT, encoding: "utf8" },
            (error, stdout, stderr) => {
                const errorCode = error === null
                    ? 0
                    : (error as { code?: number | string }).code;
                resolveResult({
                    code: typeof errorCode === "number" ? errorCode : 1,
                    stdout,
                    stderr,
                });
            },
        );
    });
}

async function createWorkspaceFixture(): Promise<string> {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-")));
    await mkdir(join(root, "apps", "goal-board", "src"), { recursive: true });
    await mkdir(join(root, "packages", "web-contracts", "src"), { recursive: true });
    await mkdir(join(root, "packages", "unused", "src"), { recursive: true });
    await writeFile(
        join(root, "apps", "goal-board", "src", "api.ts"),
        [
            "import {",
            "    contract,",
            '} from "../../../packages/web-contracts/src";',
            'import { local } from "./local";',
            "export const value = contract + local;",
        ].join("\n"),
    );
    await writeFile(
        join(root, "apps", "goal-board", "src", "local.ts"),
        [
            'import type { Contract } from "../../../packages/web-contracts/src/index";',
            "export const local: Contract = 1;",
        ].join("\n"),
    );
    await writeFile(
        join(root, "packages", "web-contracts", "src", "index.ts"),
        [
            'export { helper } from "./helper";',
            "export type Contract = number;",
            "export const contract = 1;",
        ].join("\n"),
    );
    await writeFile(
        join(root, "packages", "web-contracts", "src", "helper.ts"),
        "export const helper = 1;\n",
    );
    await writeFile(
        join(root, "packages", "unused", "src", "index.ts"),
        "export const unused = true;\n",
    );
    await writeFile(join(root, "architecture-rules.json"), VIOLATION_RULES);
    return root;
}

test("workspace architecture resolves relative imports and directory entries in source order", async () => {
    const root = await createWorkspaceFixture();
    try {
        const response = await createBrowserArchitectureRoutes(root).request("/api/project/architecture");
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), EXPECTED_GRAPH);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("workspace architecture indexes root src sources and previews their imports", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-root-src-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await writeFile(
            join(root, "src", "main.ts"),
            [
                "const first = 0;",
                'import { value } from "./value.js";',
                "export const result = first + value;",
            ].join("\n"),
        );
        await writeFile(join(root, "src", "value.ts"), "export const value = 1;\n");

        const routes = createBrowserArchitectureRoutes(root);
        const response = await routes.request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as {
            components: readonly Record<string, unknown>[];
            files: readonly Record<string, unknown>[];
            dependencies: readonly Record<string, unknown>[];
        };
        assert.deepEqual(graph.components, [
            { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
        ]);
        assert.deepEqual(graph.files, [
            { path: "src/main.ts", componentId: "src" },
            { path: "src/value.ts", componentId: "src" },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "src/main.ts", to: "src/value.ts" },
        ]);

        const previewResponse = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fmain.ts&to=src%2Fvalue.ts",
        );
        assert.equal(previewResponse.status, 200);
        const preview = await previewResponse.json() as BrowserArchitectureReferencePreview;
        assert.equal(preview.referenceLine, 2);
        assert.match(preview.lines.join("\n"), /from "\.\/value\.js"/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("workspace architecture keeps root src alongside apps and packages", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-mixed-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await mkdir(join(root, "apps", "goal-board", "src"), { recursive: true });
        await mkdir(join(root, "packages", "web-contracts", "src"), { recursive: true });
        await writeFile(
            join(root, "src", "main.ts"),
            [
                "const first = 0;",
                'import { api } from "../apps/goal-board/src/api";',
                'import { value } from "./value";',
                "export const result = first + api + value;",
            ].join("\n"),
        );
        await writeFile(join(root, "src", "value.ts"), "export const value = 1;\n");
        await writeFile(
            join(root, "apps", "goal-board", "src", "api.ts"),
            [
                'import { contract } from "../../../packages/web-contracts/src/index";',
                "export const api = contract;",
            ].join("\n"),
        );
        await writeFile(
            join(root, "packages", "web-contracts", "src", "index.ts"),
            "export const contract = 1;\n",
        );

        const routes = createBrowserArchitectureRoutes(root);
        const response = await routes.request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as {
            components: readonly Record<string, unknown>[];
            files: readonly Record<string, unknown>[];
            dependencies: readonly Record<string, unknown>[];
        };
        assert.deepEqual(graph.components, [
            { id: "apps/goal-board", name: "goal-board", kind: "app", sourceRoot: "apps/goal-board/src", collectable: true },
            { id: "packages/web-contracts", name: "web-contracts", kind: "package", sourceRoot: "packages/web-contracts/src", collectable: true },
            { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
        ]);
        assert.deepEqual(graph.files, [
            { path: "apps/goal-board/src/api.ts", componentId: "apps/goal-board" },
            { path: "packages/web-contracts/src/index.ts", componentId: "packages/web-contracts" },
            { path: "src/main.ts", componentId: "src" },
            { path: "src/value.ts", componentId: "src" },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "apps/goal-board/src/api.ts", to: "packages/web-contracts/src/index.ts" },
            { from: "src/main.ts", to: "apps/goal-board/src/api.ts" },
            { from: "src/main.ts", to: "src/value.ts" },
        ]);

        const previewResponse = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fmain.ts&to=apps%2Fgoal-board%2Fsrc%2Fapi.ts",
        );
        assert.equal(previewResponse.status, 200);
        const preview = await previewResponse.json() as BrowserArchitectureReferencePreview;
        assert.equal(preview.referenceLine, 2);
        assert.match(preview.lines.join("\n"), /from "\.\.\/apps\/goal-board\/src\/api"/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("workspace architecture excludes a root src symlink outside the workspace", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-root-link-")));
    const outside = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-root-outside-")));
    try {
        await writeFile(join(outside, "main.ts"), "export const value = 1;\n");
        await symlink(outside, join(root, "src"));

        const routes = createBrowserArchitectureRoutes(root);
        const response = await routes.request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as {
            components: readonly Record<string, unknown>[];
            files: readonly Record<string, unknown>[];
            dependencies: readonly Record<string, unknown>[];
        };
        assert.deepEqual(graph.components, []);
        assert.deepEqual(graph.files, []);
        assert.deepEqual(graph.dependencies, []);

        const previewResponse = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fmain.ts&to=src%2Fmain.ts",
        );
        assert.equal(previewResponse.status, 400);
        assert.deepEqual(await previewResponse.json(), { error: "reference_unavailable" });
    } finally {
        await rm(root, { recursive: true, force: true });
        await rm(outside, { recursive: true, force: true });
    }
});

test("architecture marks only the app dependency that the shared rules reject", async () => {
    const root = await createRulesFixture();
    try {
        const response = await createBrowserArchitectureRoutes(root).request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        const contractsEdge = graph.dependencies.find(
            (dependency) => dependency.to === "packages/web-contracts/src/index.ts",
        );
        const runtimeEdge = graph.dependencies.find(
            (dependency) => dependency.to === "packages/runtime/src/index.ts",
        );
        assert.ok(contractsEdge);
        assert.ok(runtimeEdge);
        assert.equal(contractsEdge.violation, undefined);
        assert.equal(runtimeEdge.violation, "app_dependency_not_allowed");
        assert.equal(graph.ruleStatus, undefined);

        const cli = await runDependencyCheck(root);
        assert.equal(cli.code, 1);
        assert.match(
            cli.stderr,
            /禁止依赖方向：apps\/goal-board 不得导入 packages\/runtime/,
        );
        assert.doesNotMatch(
            cli.stderr,
            /apps\/goal-board 不得导入 packages\/web-contracts/,
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture accepts app-only rules while the CLI requires package rules", async () => {
    const root = await createRulesFixture(APP_ONLY_RULES);
    try {
        const response = await createBrowserArchitectureRoutes(root).request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        assert.equal(graph.ruleStatus, undefined);
        const contractsEdge = graph.dependencies.find(
            (dependency) => dependency.to === "packages/web-contracts/src/index.ts",
        );
        const runtimeEdge = graph.dependencies.find(
            (dependency) => dependency.to === "packages/runtime/src/index.ts",
        );
        assert.ok(contractsEdge);
        assert.ok(runtimeEdge);
        assert.equal(contractsEdge.violation, undefined);
        assert.equal(runtimeEdge.violation, "app_dependency_not_allowed");

        const cli = await runDependencyCheck(root);
        assert.equal(cli.code, 1);
        assert.match(
            cli.stderr,
            /架构规则无法检查：packageDependencies 缺少 packages\/runtime、packages\/web-contracts 的规则/,
        );
        assert.doesNotMatch(cli.stderr, /禁止依赖方向：apps\/goal-board/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture marks disallowed package dependencies while allowing same-package edges", async () => {
    const root = await createPackageRulesFixture();
    try {
        const response = await createBrowserArchitectureRoutes(root).request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        const contractsEdge = graph.dependencies.find(
            (dependency) => dependency.to === "packages/contracts/src/index.ts",
        );
        const runtimeEdge = graph.dependencies.find(
            (dependency) => dependency.to === "packages/runtime/src/index.ts",
        );
        const internalEdge = graph.dependencies.find(
            (dependency) => dependency.to === "packages/web-contracts/src/helper.ts",
        );
        assert.ok(contractsEdge);
        assert.ok(runtimeEdge);
        assert.ok(internalEdge);
        assert.equal(contractsEdge.violation, undefined);
        assert.equal(runtimeEdge.violation, "package_dependency_not_allowed");
        assert.equal(internalEdge.violation, undefined);

        const cli = await runDependencyCheck(root);
        assert.equal(cli.code, 1);
        assert.match(
            cli.stderr,
            /禁止依赖方向：packages\/web-contracts 不得导入 packages\/runtime/,
        );
        assert.doesNotMatch(
            cli.stderr,
            /packages\/web-contracts 不得导入 packages\/contracts/,
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("empty package allowlist rejects every cross-package import", async () => {
    const root = await createEmptyAllowlistFixture();
    try {
        const response = await createBrowserArchitectureRoutes(root).request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        const runtimeEdge = graph.dependencies.find(
            (dependency) => dependency.to === "packages/runtime/src/index.ts",
        );
        assert.ok(runtimeEdge);
        assert.equal(runtimeEdge.violation, "package_dependency_not_allowed");

        const cli = await runDependencyCheck(root);
        assert.equal(cli.code, 1);
        assert.match(
            cli.stderr,
            /禁止依赖方向：packages\/contracts 不得导入 packages\/runtime/,
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture shows the graph without violation markers when rules are missing", async () => {
    const root = await createRulesFixture(null);
    try {
        const response = await createBrowserArchitectureRoutes(root).request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        assert.equal(graph.ruleStatus, "missing");
        assert.ok(graph.dependencies.every((dependency) => dependency.violation === undefined));
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture reports malformed rules without rejecting the graph", async () => {
    const root = await createRulesFixture("{ invalid");
    try {
        const response = await createBrowserArchitectureRoutes(root).request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        assert.equal(graph.ruleStatus, "invalid");
        assert.ok(graph.dependencies.every((dependency) => dependency.violation === undefined));
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("workspace architecture route requires the browser session token", async () => {
    const root = await createWorkspaceFixture();
    const access = createBrowserSessionAccess();
    const service = createHttpService({ middleware: access.middleware });
    service.mount("/", createBrowserArchitectureRoutes(root));
    const address = await service.start(0);
    access.bindOrigin(address.origin);
    const token = new URL(access.createLaunchUrl(address.origin)).hash.slice(1);
    const referenceQuery = "?from=apps%2Fgoal-board%2Fsrc%2Fapi.ts"
        + "&to=packages%2Fweb-contracts%2Fsrc%2Findex.ts";
    try {
        const denied = await fetch(`${address.origin}/api/project/architecture`);
        assert.equal(denied.status, 401);
        const deniedReference = await fetch(`${address.origin}/api/project/architecture/reference${referenceQuery}`);
        assert.equal(deniedReference.status, 401);
        const deniedMetricsStatus = await fetch(
            `${address.origin}/api/project/architecture/metrics/refresh?scope=packages%2Fweb-contracts`,
        );
        assert.equal(deniedMetricsStatus.status, 401);
        const deniedMetricsStart = await fetch(`${address.origin}/api/project/architecture/metrics/refresh`, {
            method: "POST",
            headers: { "content-type": "application/json", origin: address.origin },
            body: JSON.stringify({ scope: "packages/web-contracts" }),
        });
        assert.equal(deniedMetricsStart.status, 401);
        const allowed = await fetch(`${address.origin}/api/project/architecture`, {
            headers: { authorization: `Bearer ${token}` },
        });
        assert.equal(allowed.status, 200);
        assert.deepEqual(await allowed.json(), EXPECTED_GRAPH);
        const allowedReference = await fetch(
            `${address.origin}/api/project/architecture/reference${referenceQuery}`,
            { headers: { authorization: `Bearer ${token}` } },
        );
        assert.equal(allowedReference.status, 200);
    } finally {
        await service.close();
        await rm(root, { recursive: true, force: true });
    }
});

test("workspace architecture attaches the highest CRAP function from the workspace snapshot", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-crap-")));
    const workspaceDataDirectory = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-crap-data-")));
    try {
        await mkdir(join(root, "packages", "runtime", "src"), { recursive: true });
        await writeFile(
            join(root, "packages", "runtime", "src", "value.ts"),
            "export const value = 1;\n",
        );
        const snapshot: CrapSnapshot = {
            schemaVersion: 1,
            collectedAt: "2026-01-01T12:00:00.000Z",
            scope: "packages/runtime",
            coverage: { tool: "c8", version: "10.1.3", format: "lcov" },
            files: [{
                path: "packages/runtime/src/value.ts",
                functions: [
                    {
                        name: "cheap",
                        startLine: 1,
                        endLine: 1,
                        cyclomaticComplexity: 2,
                        coverage: 1,
                        coverageKind: "line",
                        crap: 2,
                    },
                    {
                        name: "expensive",
                        startLine: 1,
                        endLine: 1,
                        cyclomaticComplexity: 4,
                        coverage: 0.25,
                        coverageKind: "branch",
                        crap: 10.75,
                    },
                ],
            }],
        };
        await writeCrapSnapshot(workspaceDataDirectory, snapshot);

        const response = await createBrowserArchitectureRoutes(root, {
            workspaceDataDirectory,
        }).request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        const file = graph.files.find((candidate) => candidate.path === "packages/runtime/src/value.ts");
        assert.deepEqual(file?.crap, {
            functionName: "expensive",
            crap: 10.75,
            cyclomaticComplexity: 4,
            coverage: 0.25,
            coverageKind: "branch",
            collectedAt: "2026-01-01T12:00:00.000Z",
            scope: "packages/runtime",
            freshness: "unknown",
        });
    } finally {
        await rm(root, { recursive: true, force: true });
        await rm(workspaceDataDirectory, { recursive: true, force: true });
    }
});

test("workspace architecture attaches metrics from separate package and app snapshots", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-scopes-")));
    const workspaceDataDirectory = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-scopes-data-")));
    try {
        await mkdir(join(root, "packages", "runtime", "src"), { recursive: true });
        await mkdir(join(root, "apps", "goal-server", "src"), { recursive: true });
        await writeFile(
            join(root, "packages", "runtime", "src", "value.ts"),
            "export const value = 1;\n",
        );
        await writeFile(
            join(root, "apps", "goal-server", "src", "value.ts"),
            "export const value = 2;\n",
        );
        const packageSnapshot: CrapSnapshot = {
            schemaVersion: 1,
            collectedAt: "2026-01-01T12:00:00.000Z",
            scope: "packages/runtime",
            coverage: { tool: "c8", version: "10.1.3", format: "lcov" },
            files: [{
                path: "packages/runtime/src/value.ts",
                functions: [{
                    name: "runtimeValue",
                    startLine: 1,
                    endLine: 1,
                    cyclomaticComplexity: 2,
                    coverage: 0.5,
                    coverageKind: "line",
                    crap: 3,
                }],
            }],
        };
        const appSnapshot: CrapSnapshot = {
            schemaVersion: 1,
            collectedAt: "2026-02-02T12:00:00.000Z",
            scope: "apps/goal-server",
            coverage: { tool: "c8", version: "10.1.3", format: "lcov" },
            files: [{
                path: "apps/goal-server/src/value.ts",
                functions: [{
                    name: "appValue",
                    startLine: 1,
                    endLine: 1,
                    cyclomaticComplexity: 3,
                    coverage: 0.25,
                    coverageKind: "branch",
                    crap: 12,
                }],
            }],
        };
        await writeCrapSnapshot(workspaceDataDirectory, packageSnapshot);
        await writeCrapSnapshot(workspaceDataDirectory, appSnapshot);

        const response = await createBrowserArchitectureRoutes(root, {
            workspaceDataDirectory,
        }).request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        const runtimeFile = graph.files.find((file) => file.path === "packages/runtime/src/value.ts");
        assert.deepEqual(runtimeFile?.crap, {
            functionName: "runtimeValue",
            crap: 3,
            cyclomaticComplexity: 2,
            coverage: 0.5,
            coverageKind: "line",
            collectedAt: "2026-01-01T12:00:00.000Z",
            scope: "packages/runtime",
            freshness: "unknown",
        });
        const goalServerFile = graph.files.find((file) => file.path === "apps/goal-server/src/value.ts");
        assert.deepEqual(goalServerFile?.crap, {
            functionName: "appValue",
            crap: 12,
            cyclomaticComplexity: 3,
            coverage: 0.25,
            coverageKind: "branch",
            collectedAt: "2026-02-02T12:00:00.000Z",
            scope: "apps/goal-server",
            freshness: "unknown",
        });
    } finally {
        await rm(root, { recursive: true, force: true });
        await rm(workspaceDataDirectory, { recursive: true, force: true });
    }
});

test("workspace architecture reports CRAP freshness from source fingerprints", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-freshness-")));
    const workspaceDataDirectory = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-freshness-data-")));
    try {
        await mkdir(join(root, "packages", "runtime", "src"), { recursive: true });
        const source = "export function value(): number {\n    return 1;\n}\n";
        await writeFile(join(root, "packages", "runtime", "src", "value.ts"), source);
        const snapshot = (sourceHash?: string): CrapSnapshot => ({
            schemaVersion: 1,
            collectedAt: "2026-03-01T00:00:00.000Z",
            scope: "packages/runtime",
            coverage: { tool: "c8", version: "10.1.3", format: "lcov" },
            files: [{
                path: "packages/runtime/src/value.ts",
                ...(sourceHash === undefined ? {} : { sourceHash }),
                functions: [{
                    name: "value",
                    startLine: 1,
                    endLine: 3,
                    cyclomaticComplexity: 1,
                    coverage: 1,
                    coverageKind: "line",
                    crap: 1,
                }],
            }],
        });

        const readSummary = async () => {
            const response = await createBrowserArchitectureRoutes(root, {
                workspaceDataDirectory,
            }).request("/api/project/architecture");
            assert.equal(response.status, 200);
            const graph = await response.json() as BrowserArchitectureGraph;
            return graph.files.find((file) => file.path === "packages/runtime/src/value.ts")?.crap;
        };

        await writeCrapSnapshot(workspaceDataDirectory, snapshot(hashSource(source)));
        const current = await readSummary();
        assert.equal(current?.freshness, "current");
        assert.equal(current?.crap, 1);

        await writeFile(
            join(root, "packages", "runtime", "src", "value.ts"),
            "export function value(): number {\n    return 2;\n}\n",
        );
        const stale = await readSummary();
        assert.equal(stale?.freshness, "stale");
        assert.equal(stale?.crap, 1);
        assert.equal(stale?.collectedAt, "2026-03-01T00:00:00.000Z");

        await writeCrapSnapshot(workspaceDataDirectory, snapshot());
        const unknown = await readSummary();
        assert.equal(unknown?.freshness, "unknown");
    } finally {
        await rm(root, { recursive: true, force: true });
        await rm(workspaceDataDirectory, { recursive: true, force: true });
    }
});

test("architecture reference preview locates the first import in source order", async () => {
    const root = await createWorkspaceFixture();
    try {
        const routes = createBrowserArchitectureRoutes(root);
        const response = await routes.request(
            "/api/project/architecture/reference"
            + "?from=apps%2Fgoal-board%2Fsrc%2Fapi.ts"
            + "&to=packages%2Fweb-contracts%2Fsrc%2Findex.ts",
        );
        assert.equal(response.status, 200);
        const preview = await response.json() as BrowserArchitectureReferencePreview;
        assert.equal(preview.startLine, 1);
        assert.equal(preview.referenceLine, 3);
        assert.deepEqual(preview.lines, [
            "import {",
            "    contract,",
            '} from "../../../packages/web-contracts/src";',
            'import { local } from "./local";',
            "export const value = contract + local;",
        ]);

        const localResponse = await routes.request(
            "/api/project/architecture/reference"
            + "?from=apps%2Fgoal-board%2Fsrc%2Fapi.ts"
            + "&to=apps%2Fgoal-board%2Fsrc%2Flocal.ts",
        );
        assert.equal(localResponse.status, 200);
        const localPreview = await localResponse.json() as BrowserArchitectureReferencePreview;
        assert.equal(localPreview.referenceLine, 4);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture reference preview reports an import that disappeared", async () => {
    const root = await createWorkspaceFixture();
    try {
        await writeFile(
            join(root, "apps", "goal-board", "src", "api.ts"),
            'import { local } from "./local";\nexport const value = local;\n',
        );
        const response = await createBrowserArchitectureRoutes(root).request(
            "/api/project/architecture/reference"
            + "?from=apps%2Fgoal-board%2Fsrc%2Fapi.ts"
            + "&to=packages%2Fweb-contracts%2Fsrc%2Findex.ts",
        );
        assert.equal(response.status, 404);
        assert.deepEqual(await response.json(), { error: "reference_not_found" });
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture reference preview rejects paths outside the scanned sources", async () => {
    const root = await createWorkspaceFixture();
    try {
        const routes = createBrowserArchitectureRoutes(root);
        const queries = [
            "from=..%2Foutside.ts&to=packages%2Fweb-contracts%2Fsrc%2Findex.ts",
            "from=scripts%2Ftool.ts&to=packages%2Fweb-contracts%2Fsrc%2Findex.ts",
            "from=apps%2Fgoal-board%2Fsrc%2Fapi.ts&to=README.md",
        ];
        for (const query of queries) {
            const response = await routes.request(`/api/project/architecture/reference?${query}`);
            assert.equal(response.status, 400, query);
            assert.deepEqual(await response.json(), { error: "reference_unavailable" });
        }
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture reference preview does not follow symlinks outside the workspace", async () => {
    const root = await createWorkspaceFixture();
    const outside = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-outside-")));
    try {
        await writeFile(join(outside, "secret.ts"), "export const secret = 1;\n");
        await symlink(
            join(outside, "secret.ts"),
            join(root, "apps", "goal-board", "src", "linked.ts"),
        );
        const response = await createBrowserArchitectureRoutes(root).request(
            "/api/project/architecture/reference"
            + "?from=apps%2Fgoal-board%2Fsrc%2Flinked.ts"
            + "&to=packages%2Fweb-contracts%2Fsrc%2Findex.ts",
        );
        assert.equal(response.status, 400);
        assert.deepEqual(await response.json(), { error: "reference_unavailable" });
    } finally {
        await rm(root, { recursive: true, force: true });
        await rm(outside, { recursive: true, force: true });
    }
});

test("architecture excludes source roots linked outside the workspace and keeps previews aligned", async () => {
    const root = await createWorkspaceFixture();
    const outside = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-outside-root-")));
    try {
        await mkdir(join(root, "apps", "external"), { recursive: true });
        await mkdir(join(outside, "src"), { recursive: true });
        await writeFile(
            join(outside, "src", "index.ts"),
            'import { contract } from "../../../packages/web-contracts/src/index";\n'
            + "export const external = contract;\n",
        );
        await symlink(join(outside, "src"), join(root, "apps", "external", "src"));

        const routes = createBrowserArchitectureRoutes(root);
        const response = await routes.request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;

        assert.equal(graph.components.some((component) => component.id === "apps/external"), false);
        assert.equal(graph.files.some((file) => file.path.startsWith("apps/external/")), false);
        assert.equal(
            graph.dependencies.some((dependency) => dependency.from.startsWith("apps/external/")),
            false,
        );
        assert.ok(graph.dependencies.some(
            (dependency) => dependency.from === "apps/goal-board/src/api.ts"
                && dependency.to === "packages/web-contracts/src/index.ts",
        ));

        const outsidePreview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=apps%2Fexternal%2Fsrc%2Findex.ts"
            + "&to=packages%2Fweb-contracts%2Fsrc%2Findex.ts",
        );
        assert.equal(outsidePreview.status, 400);
        assert.deepEqual(await outsidePreview.json(), { error: "reference_unavailable" });

        const insidePreview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=apps%2Fgoal-board%2Fsrc%2Fapi.ts"
            + "&to=packages%2Fweb-contracts%2Fsrc%2Findex.ts",
        );
        assert.equal(insidePreview.status, 200);
        const preview = await insidePreview.json() as BrowserArchitectureReferencePreview;
        assert.equal(preview.referenceLine, 3);
        assert.ok(preview.lines.some((line) => line.includes("packages/web-contracts/src")));
    } finally {
        await rm(root, { recursive: true, force: true });
        await rm(outside, { recursive: true, force: true });
    }
});

type ArchitectureRoutes = ReturnType<typeof createBrowserArchitectureRoutes>;

const METRICS_REFRESH_PATH = "/api/project/architecture/metrics/refresh";

async function postMetricsRefresh(routes: ArchitectureRoutes, body: unknown): Promise<Response> {
    return routes.request(METRICS_REFRESH_PATH, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: typeof body === "string" ? body : JSON.stringify(body),
    });
}

async function readMetricsRefresh(
    routes: ArchitectureRoutes,
    scope: string,
): Promise<Record<string, unknown>> {
    const response = await routes.request(`${METRICS_REFRESH_PATH}?scope=${encodeURIComponent(scope)}`);
    assert.equal(response.status, 200);
    return await response.json() as Record<string, unknown>;
}

async function waitForMetricsRefresh(
    routes: ArchitectureRoutes,
    scope: string,
    state: string,
): Promise<Record<string, unknown>> {
    for (let attempt = 0; attempt < 100; attempt += 1) {
        const status = await readMetricsRefresh(routes, scope);
        if (status.state === state) return status;
        await new Promise((resolveWait) => setTimeout(resolveWait, 10));
    }
    throw new Error(`metrics refresh did not reach ${state}`);
}

test("metrics refresh starts once and reports running, success and failure", { timeout: 10_000 }, async () => {
    const root = await createWorkspaceFixture();
    try {
        let calls = 0;
        const completions: Array<(result: CrapRefreshResult) => void> = [];
        const routes = createBrowserArchitectureRoutes(root, {
            refreshMetrics: (scope: string) => {
                calls += 1;
                return new Promise<CrapRefreshResult>((resolveCompletion) => {
                    completions.push(resolveCompletion);
                });
            },
        });
        const scope = "packages/web-contracts";

        const started = await postMetricsRefresh(routes, { scope });
        assert.equal(started.status, 202);
        assert.deepEqual(await started.json(), { scope, state: "running" });
        assert.deepEqual(await readMetricsRefresh(routes, scope), { scope, state: "running" });

        const duplicate = await postMetricsRefresh(routes, { scope });
        assert.equal(duplicate.status, 409);
        assert.deepEqual(await duplicate.json(), { error: "metrics_refresh_in_progress" });
        assert.equal(calls, 1);

        completions[0]?.({
            ok: true,
            scope,
            collectedAt: "2026-03-01T00:00:00.000Z",
            fileCount: 1,
            functionCount: 1,
            snapshotPath: "/tmp/snapshot.json",
        });
        assert.deepEqual(
            await waitForMetricsRefresh(routes, scope, "succeeded"),
            { scope, state: "succeeded", collectedAt: "2026-03-01T00:00:00.000Z" },
        );

        const second = await postMetricsRefresh(routes, { scope });
        assert.equal(second.status, 202);
        assert.equal(calls, 2);
        completions[1]?.({
            ok: false,
            error: "CRAP tests failed for packages/web-contracts (exit code 1).\nfirst failing assertion",
        });
        assert.deepEqual(
            await waitForMetricsRefresh(routes, scope, "failed"),
            {
                scope,
                state: "failed",
                error: "CRAP tests failed for packages/web-contracts (exit code 1).",
            },
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("metrics refresh reports a failed state when collection throws", { timeout: 10_000 }, async () => {
    const root = await createWorkspaceFixture();
    try {
        const routes = createBrowserArchitectureRoutes(root, {
            refreshMetrics: async () => {
                throw new Error("collector exploded");
            },
        });
        const scope = "packages/web-contracts";
        const started = await postMetricsRefresh(routes, { scope });
        assert.equal(started.status, 202);
        const failed = await waitForMetricsRefresh(routes, scope, "failed");
        assert.equal(failed.state, "failed");
        assert.match(String(failed.error), /collector exploded/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("metrics refresh rejects unsupported scopes and malformed requests without collecting", { timeout: 10_000 }, async () => {
    const root = await createWorkspaceFixture();
    try {
        let calls = 0;
        const routes = createBrowserArchitectureRoutes(root, {
            refreshMetrics: async () => {
                calls += 1;
                return { ok: false, error: "unexpected" };
            },
        });
        const cases: Array<[unknown, number]> = [
            [{ scope: "src" }, 400],
            [{ scope: "apps/unknown" }, 400],
            [{ scope: "packages/missing" }, 400],
            [{ scope: 42 }, 400],
            [{}, 400],
            ["{ invalid json", 400],
        ];
        for (const [body, status] of cases) {
            const response = await postMetricsRefresh(routes, body);
            assert.equal(response.status, status, JSON.stringify(body));
            assert.deepEqual(await response.json(), { error: "metrics_scope_invalid" });
        }
        const invalidQuery = await routes.request(`${METRICS_REFRESH_PATH}?scope=${encodeURIComponent("src")}`);
        assert.equal(invalidQuery.status, 400);
        assert.equal(calls, 0);
        assert.deepEqual(await readMetricsRefresh(routes, "packages/web-contracts"), {
            scope: "packages/web-contracts",
            state: "idle",
        });
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("metrics refresh reports the shared no-score failure and keeps the snapshot", { timeout: 60_000 }, async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-no-score-")));
    const workspaceDataDirectory = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-no-score-data-")));
    try {
        await mkdir(join(root, "packages", "demo", "src"), { recursive: true });
        await mkdir(join(root, "packages", "demo", "test"), { recursive: true });
        await mkdir(join(root, "packages", "other", "src"), { recursive: true });
        await writeFile(join(root, "package.json"), JSON.stringify({ type: "module" }) + "\n");
        await writeFile(
            join(root, "packages", "demo", "src", "value.ts"),
            [
                "export function value(flag: boolean): number {",
                "    if (flag) return 1;",
                "    return 0;",
                "}",
            ].join("\n"),
        );
        await writeFile(
            join(root, "packages", "other", "src", "value.ts"),
            "export function value(flag: boolean): number { return flag ? 2 : 3; }\n",
        );
        await writeFile(
            join(root, "packages", "demo", "test", "value.test.ts"),
            [
                'import assert from "node:assert/strict";',
                'import { test } from "node:test";',
                'import { value } from "../../other/src/value";',
                'test("imports another package", () => {',
                "    assert.equal(value(true), 2);",
                "});",
            ].join("\n"),
        );
        const previous: CrapSnapshot = {
            schemaVersion: 1,
            collectedAt: "2026-01-01T00:00:00.000Z",
            scope: "packages/demo",
            coverage: { tool: "c8", version: "10.1.3", format: "lcov" },
            files: [],
        };
        await writeCrapSnapshot(workspaceDataDirectory, previous);

        const routes = createBrowserArchitectureRoutes(root, { workspaceDataDirectory });
        const started = await postMetricsRefresh(routes, { scope: "packages/demo" });
        assert.equal(started.status, 202);
        const failed = await waitForMetricsRefresh(routes, "packages/demo", "failed");
        assert.match(String(failed.error), /No CRAP scores found for packages\/demo\/src\./);
        const [preserved] = await readCrapSnapshots(workspaceDataDirectory);
        assert.deepEqual(preserved, previous);
    } finally {
        await rm(root, { recursive: true, force: true });
        await rm(workspaceDataDirectory, { recursive: true, force: true });
    }
});

test("metrics refresh is unavailable without a workspace data directory", { timeout: 10_000 }, async () => {
    const root = await createWorkspaceFixture();
    try {
        const routes = createBrowserArchitectureRoutes(root);
        const response = await postMetricsRefresh(routes, { scope: "packages/web-contracts" });
        assert.equal(response.status, 503);
        assert.deepEqual(await response.json(), { error: "metrics_refresh_unavailable" });
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("workspace architecture marks collectable components", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-collectable-")));
    try {
        await mkdir(join(root, "apps", "goal-board", "src"), { recursive: true });
        await mkdir(join(root, "apps", "other", "src"), { recursive: true });
        await mkdir(join(root, "packages", "runtime", "src"), { recursive: true });
        await mkdir(join(root, "src"), { recursive: true });
        await writeFile(join(root, "apps", "goal-board", "src", "index.ts"), "export const goalBoard = 1;\n");
        await writeFile(join(root, "apps", "other", "src", "index.ts"), "export const other = 1;\n");
        await writeFile(join(root, "packages", "runtime", "src", "index.ts"), "export const runtime = 1;\n");
        await writeFile(join(root, "src", "index.ts"), "export const root = 1;\n");

        const response = await createBrowserArchitectureRoutes(root).request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        const collectable = new Map(graph.components.map((component) => [component.id, component.collectable]));
        assert.equal(collectable.get("apps/goal-board"), true);
        assert.equal(collectable.get("packages/runtime"), true);
        assert.equal(collectable.get("apps/other"), false);
        assert.equal(collectable.get("src"), false);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
