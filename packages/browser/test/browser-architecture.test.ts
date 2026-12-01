import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";

import {
    createBrowserArchitectureRoutes,
    createBrowserSessionAccess,
    type BrowserArchitectureGraph,
    type BrowserArchitectureReferencePreview,
} from "../src/index";
import browserArchitectureGraphValidator from "../../web-contracts/src/generated/architecture-graph-validator.mjs";
import { refreshArchitectureCrap, type CrapRefreshResult } from "../src/archviewer/crap-refresh";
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

const EXPECTED_GRAPH: Omit<BrowserArchitectureGraph, "sourceRevision"> = {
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
        {
            path: "packages/web-contracts/src/index.ts",
            componentId: "packages/web-contracts",
            members: {
                declarations: [
                    { name: "Contract", kind: "type", line: 2, exportName: "Contract" },
                ],
                reExports: [
                    { name: "helper", from: "./helper", line: 1 },
                ],
            },
        },
    ],
    dependencies: [
        { from: "apps/goal-board/src/api.ts", to: "apps/goal-board/src/local.ts" },
        { from: "apps/goal-board/src/api.ts", to: "packages/web-contracts/src/index.ts" },
        { from: "apps/goal-board/src/local.ts", to: "packages/web-contracts/src/index.ts" },
        { from: "packages/web-contracts/src/index.ts", to: "packages/web-contracts/src/helper.ts" },
    ],
};

function assertGraphWithoutRevision(body: unknown): void {
    const { sourceRevision, ...rest } = body as BrowserArchitectureGraph;
    assert.match(sourceRevision, /^[0-9a-f]{64}$/);
    assert.deepEqual(rest, EXPECTED_GRAPH);
}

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
        assertGraphWithoutRevision(await response.json());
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

test("workspace architecture reports declarations and re-exports per TypeScript file", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-members-")));
    try {
        await mkdir(join(root, "packages", "model-catalog", "src"), { recursive: true });
        await writeFile(
            join(root, "packages", "model-catalog", "src", "index.ts"),
            [
                "export {",
                "    DefaultLlmModelCatalog as Catalog,",
                "    createLlmModelCatalog,",
                '} from "./model-catalog";',
                'export * from "./types";',
                'export type { CatalogOptions } from "./types";',
            ].join("\n"),
        );
        await writeFile(
            join(root, "packages", "model-catalog", "src", "model-catalog.ts"),
            [
                "export class DefaultLlmModelCatalog {",
                "    constructor() {}",
                "    async list() {}",
                "    private shouldDegrade() {}",
                "}",
                "export function createLlmModelCatalog() {}",
                "const helper = () => 1;",
                "export { helper as helperFn };",
                "export interface CatalogOptions {}",
                "export type CatalogId = string;",
            ].join("\n"),
        );
        await writeFile(
            join(root, "packages", "model-catalog", "src", "types.ts"),
            "export const options = 1;\n",
        );

        const routes = createBrowserArchitectureRoutes(root);
        const response = await routes.request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        const membersOf = (filePath: string) => graph.files.find((file) => file.path === filePath)?.members;

        assert.deepEqual(membersOf("packages/model-catalog/src/index.ts"), {
            declarations: [],
            reExports: [
                { name: "Catalog", from: "./model-catalog", line: 2 },
                { name: "createLlmModelCatalog", from: "./model-catalog", line: 3 },
                { name: "*", from: "./types", line: 5 },
                { name: "CatalogOptions", from: "./types", line: 6, typeOnly: true },
            ],
        });
        assert.deepEqual(membersOf("packages/model-catalog/src/model-catalog.ts"), {
            declarations: [
                {
                    name: "DefaultLlmModelCatalog",
                    kind: "class",
                    line: 1,
                    exportName: "DefaultLlmModelCatalog",
                    members: [
                        { name: "constructor", kind: "constructor", line: 2 },
                        { name: "list", kind: "method", line: 3 },
                        { name: "shouldDegrade", kind: "method", line: 4 },
                    ],
                },
                {
                    name: "createLlmModelCatalog",
                    kind: "function",
                    line: 6,
                    exportName: "createLlmModelCatalog",
                },
                {
                    name: "helper",
                    kind: "function",
                    line: 7,
                    exportName: "helperFn",
                },
                {
                    name: "CatalogOptions",
                    kind: "interface",
                    line: 9,
                    exportName: "CatalogOptions",
                },
                {
                    name: "CatalogId",
                    kind: "type",
                    line: 10,
                    exportName: "CatalogId",
                },
            ],
            reExports: [],
        });
        assert.deepEqual(membersOf("packages/model-catalog/src/types.ts"), undefined);
        assert.deepEqual(graph.dependencies, [
            { from: "packages/model-catalog/src/index.ts", to: "packages/model-catalog/src/model-catalog.ts" },
            { from: "packages/model-catalog/src/index.ts", to: "packages/model-catalog/src/types.ts" },
        ]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture members keep namespace re-exports and contract-safe names", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-member-names-")));
    try {
        await mkdir(join(root, "packages", "demo", "src"), { recursive: true });
        await writeFile(
            join(root, "packages", "demo", "src", "index.ts"),
            [
                'export * as catalog from "./catalog";',
                'export { value as "" } from "./catalog";',
                'export * from "";',
                "export class Valid {",
                '    ""() {}',
                '    " "() {}',
                "    named() {}",
                "}",
            ].join("\n"),
        );
        await writeFile(
            join(root, "packages", "demo", "src", "catalog.ts"),
            "export const value = 1;\n",
        );

        const response = await createBrowserArchitectureRoutes(root)
            .request("/api/project/architecture");
        assert.equal(response.status, 200);
        const body = await response.json();
        assert.equal(browserArchitectureGraphValidator(body), true);
        const graph = body as BrowserArchitectureGraph;
        assert.deepEqual(graph.files.find((file) => file.path === "packages/demo/src/index.ts")?.members, {
            declarations: [
                {
                    name: "Valid",
                    kind: "class",
                    line: 4,
                    exportName: "Valid",
                    members: [{ name: "named", kind: "method", line: 7 }],
                },
            ],
            reExports: [{ name: "catalog", from: "./catalog", line: 1 }],
        });
        assert.equal(
            graph.files.find((file) => file.path === "packages/demo/src/catalog.ts")?.members,
            undefined,
        );
        assert.deepEqual(graph.dependencies, [
            { from: "packages/demo/src/index.ts", to: "packages/demo/src/catalog.ts" },
        ]);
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
        assertGraphWithoutRevision(await allowed.json());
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

        const routes = createBrowserArchitectureRoutes(root, {
            workspaceDataDirectory,
            refreshMetrics: (scope) => refreshArchitectureCrap({ workspaceRoot: root, scope, workspaceDataDirectory }),
        });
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
        const status = await routes.request(
            `${METRICS_REFRESH_PATH}?scope=${encodeURIComponent("packages/web-contracts")}`,
        );
        assert.equal(status.status, 503);
        assert.deepEqual(await status.json(), { error: "metrics_refresh_unavailable" });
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

const CONFIGURED_ROOTS = JSON.stringify({
    sources: [
        { root: "frontend", language: "typescript" },
        { root: "shared", language: "typescript" },
    ],
}, null, 2) + "\n";

async function writeArchviewerConfig(root: string, config: string): Promise<void> {
    await writeFile(join(root, "archviewer.json"), config);
}

test("configured source roots replace the conventional scan roots", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-configured-")));
    try {
        await mkdir(join(root, "frontend"), { recursive: true });
        await mkdir(join(root, "shared"), { recursive: true });
        await mkdir(join(root, "src"), { recursive: true });
        await writeArchviewerConfig(root, CONFIGURED_ROOTS);
        await writeFile(
            join(root, "frontend", "main.ts"),
            [
                "const first = 0;",
                'import { model } from "../shared/model.js";',
                "export const result = first + model;",
            ].join("\n"),
        );
        await writeFile(join(root, "shared", "model.ts"), "export const model = 1;\n");
        await writeFile(join(root, "src", "ignored.ts"), "export const ignored = 1;\n");

        const routes = createBrowserArchitectureRoutes(root);
        const response = await routes.request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.components, [
            { id: "frontend", name: "frontend", kind: "workspace", sourceRoot: "frontend", collectable: false },
            { id: "shared", name: "shared", kind: "workspace", sourceRoot: "shared", collectable: false },
        ]);
        assert.deepEqual(graph.files, [
            { path: "frontend/main.ts", componentId: "frontend" },
            { path: "shared/model.ts", componentId: "shared" },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "frontend/main.ts", to: "shared/model.ts" },
        ]);

        const previewResponse = await routes.request(
            "/api/project/architecture/reference"
            + "?from=frontend%2Fmain.ts&to=shared%2Fmodel.ts",
        );
        assert.equal(previewResponse.status, 200);
        const preview = await previewResponse.json() as BrowserArchitectureReferencePreview;
        assert.equal(preview.referenceLine, 2);
        assert.match(preview.lines.join("\n"), /from "\.\.\/shared\/model\.js"/);

        const outsidePreview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fignored.ts&to=shared%2Fmodel.ts",
        );
        assert.equal(outsidePreview.status, 400);
        assert.deepEqual(await outsidePreview.json(), { error: "reference_unavailable" });
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("configured conventional source roots keep component identity and metrics eligibility", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-configured-convention-")));
    try {
        for (const directory of [
            ["apps", "goal-board", "src"],
            ["packages", "runtime", "src"],
            ["packages", "unused", "src"],
            ["src"],
        ]) {
            await mkdir(join(root, ...directory), { recursive: true });
        }
        await writeArchviewerConfig(root, JSON.stringify({
            sources: [
                { root: "apps/goal-board/src", language: "typescript" },
                { root: "packages/runtime/src", language: "typescript" },
            ],
        }, null, 2) + "\n");
        await writeFile(
            join(root, "apps", "goal-board", "src", "api.ts"),
            'import { runtime } from "../../../packages/runtime/src/index";\n'
            + "export const api = runtime;\n",
        );
        await writeFile(join(root, "packages", "runtime", "src", "index.ts"), "export const runtime = 1;\n");
        await writeFile(join(root, "packages", "unused", "src", "index.ts"), "export const unused = 1;\n");
        await writeFile(join(root, "src", "index.ts"), "export const root = 1;\n");

        const refreshes: string[] = [];
        const routes = createBrowserArchitectureRoutes(root, {
            refreshMetrics: async (scope) => {
                refreshes.push(scope);
                return {
                    ok: true,
                    scope,
                    collectedAt: "2026-01-01T00:00:00.000Z",
                    fileCount: 1,
                    functionCount: 1,
                    snapshotPath: "/tmp/snapshot.json",
                };
            },
        });

        const response = await routes.request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.components, [
            { id: "apps/goal-board", name: "goal-board", kind: "app", sourceRoot: "apps/goal-board/src", collectable: true },
            { id: "packages/runtime", name: "runtime", kind: "package", sourceRoot: "packages/runtime/src", collectable: true },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "apps/goal-board/src/api.ts", to: "packages/runtime/src/index.ts" },
        ]);

        const accepted = await postMetricsRefresh(routes, { scope: "apps/goal-board" });
        assert.equal(accepted.status, 202);
        const rejected = await postMetricsRefresh(routes, { scope: "packages/unused" });
        assert.equal(rejected.status, 400);
        assert.deepEqual(refreshes, ["apps/goal-board"]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture rejects an invalid archviewer config and names the failing item", async () => {
    const cases: readonly {
        readonly name: string;
        readonly config: string;
        readonly prepare?: (root: string) => Promise<void>;
        readonly message: RegExp;
    }[] = [
        {
            name: "malformed json",
            config: "{\n",
            message: /archviewer\.json is not valid JSON\./,
        },
        {
            name: "missing sources",
            config: "{}\n",
            message: /archviewer\.json · sources must be a non-empty array\./,
        },
        {
            name: "empty sources",
            config: JSON.stringify({ sources: [] }) + "\n",
            message: /archviewer\.json · sources must be a non-empty array\./,
        },
        {
            name: "missing language",
            config: JSON.stringify({ sources: [{ root: "frontend" }] }) + "\n",
            message: /archviewer\.json · sources\[0\]\.language must be "typescript" or "rust"\./,
        },
        {
            name: "unknown language",
            config: JSON.stringify({ sources: [{ root: "frontend", language: "javascript" }] }) + "\n",
            message: /archviewer\.json · sources\[0\]\.language must be "typescript" or "rust"\./,
        },
        {
            name: "absolute root",
            config: JSON.stringify({ sources: [{ root: "/tmp/frontend", language: "typescript" }] }) + "\n",
            message: /archviewer\.json · sources\[0\]\.root must be a workspace-relative POSIX path\./,
        },
        {
            name: "dot root",
            config: JSON.stringify({ sources: [{ root: "frontend/..", language: "typescript" }] }) + "\n",
            message: /archviewer\.json · sources\[0\]\.root must be a workspace-relative POSIX path\./,
        },
        {
            name: "duplicate root",
            config: JSON.stringify({
                sources: [
                    { root: "frontend", language: "typescript" },
                    { root: "frontend", language: "typescript" },
                ],
            }) + "\n",
            message: /archviewer\.json · sources\[1\]\.root duplicates sources\[0\]\.root\./,
        },
        {
            name: "nested root",
            config: JSON.stringify({
                sources: [
                    { root: "frontend", language: "typescript" },
                    { root: "frontend/shared", language: "typescript" },
                ],
            }) + "\n",
            prepare: async (fixtureRoot) => {
                await mkdir(join(fixtureRoot, "frontend", "shared"), { recursive: true });
            },
            message: /archviewer\.json · sources\[1\]\.root is nested inside sources\[0\]\.root\./,
        },
        {
            name: "missing root",
            config: JSON.stringify({
                sources: [{ root: "missing", language: "typescript" }],
            }) + "\n",
            message: /archviewer\.json · sources\[0\]\.root does not exist\./,
        },
    ];

    const outside = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-config-outside-")));
    try {
        for (const item of cases) {
            const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-config-")));
            try {
                await mkdir(join(root, "frontend"), { recursive: true });
                await item.prepare?.(root);
                await writeArchviewerConfig(root, item.config);
                const response = await createBrowserArchitectureRoutes(root)
                    .request("/api/project/architecture");
                assert.equal(response.status, 503, item.name);
                const body = await response.json() as { error?: string; message?: string };
                assert.equal(body.error, "architecture_unavailable", item.name);
                assert.match(body.message ?? "", item.message, item.name);
            } finally {
                await rm(root, { recursive: true, force: true });
            }
        }

        const linkedRoot = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-config-link-")));
        try {
            await writeFile(join(outside, "model.ts"), "export const model = 1;\n");
            await symlink(outside, join(linkedRoot, "linked"));
            await writeArchviewerConfig(linkedRoot, JSON.stringify({
                sources: [{ root: "linked", language: "typescript" }],
            }) + "\n");
            const response = await createBrowserArchitectureRoutes(linkedRoot)
                .request("/api/project/architecture");
            assert.equal(response.status, 503);
            const body = await response.json() as { error?: string; message?: string };
            assert.equal(body.error, "architecture_unavailable");
            assert.match(body.message ?? "", /sources\[0\]\.root must not traverse symbolic links\./);
        } finally {
            await rm(linkedRoot, { recursive: true, force: true });
        }
    } finally {
        await rm(outside, { recursive: true, force: true });
    }
});

test("configured custom root coexists with conventional apps and previews cross-root imports", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-configured-mixed-")));
    try {
        await mkdir(join(root, "frontend"), { recursive: true });
        await mkdir(join(root, "apps", "goal-board", "src"), { recursive: true });
        await mkdir(join(root, "packages", "unused", "src"), { recursive: true });
        await writeArchviewerConfig(root, JSON.stringify({
            sources: [
                { root: "frontend", language: "typescript" },
                { root: "apps/goal-board/src", language: "typescript" },
            ],
        }, null, 2) + "\n");
        await writeFile(
            join(root, "apps", "goal-board", "src", "api.ts"),
            [
                "const first = 0;",
                'import { model } from "../../../frontend/main";',
                "export const api = first + model;",
            ].join("\n"),
        );
        await writeFile(
            join(root, "frontend", "main.ts"),
            'import { api } from "../apps/goal-board/src/api";\n'
            + "export const model = 1;\n",
        );
        await writeFile(join(root, "packages", "unused", "src", "index.ts"), "export const unused = 1;\n");

        const routes = createBrowserArchitectureRoutes(root);
        const graph = await (await routes.request("/api/project/architecture")).json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.components, [
            { id: "apps/goal-board", name: "goal-board", kind: "app", sourceRoot: "apps/goal-board/src", collectable: true },
            { id: "frontend", name: "frontend", kind: "workspace", sourceRoot: "frontend", collectable: false },
        ]);
        assert.deepEqual(graph.files, [
            { path: "apps/goal-board/src/api.ts", componentId: "apps/goal-board" },
            { path: "frontend/main.ts", componentId: "frontend" },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "apps/goal-board/src/api.ts", to: "frontend/main.ts" },
            { from: "frontend/main.ts", to: "apps/goal-board/src/api.ts" },
        ]);

        const previewResponse = await routes.request(
            "/api/project/architecture/reference"
            + "?from=apps%2Fgoal-board%2Fsrc%2Fapi.ts&to=frontend%2Fmain.ts",
        );
        assert.equal(previewResponse.status, 200);
        const preview = await previewResponse.json() as BrowserArchitectureReferencePreview;
        assert.equal(preview.referenceLine, 2);
        assert.ok(preview.lines.some((line) => line.includes("frontend/main")));
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("configured JS and TS roots resolve .js imports to the emitted JavaScript file", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-js-priority-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await writeArchviewerConfig(root, JSON.stringify({
            sources: [{ root: "src", language: "typescript" }],
        }, null, 2) + "\n");
        await writeFile(
            join(root, "src", "main.ts"),
            [
                "const first = 0;",
                'import { model } from "./model.js";',
                "export const result = first + model;",
            ].join("\n"),
        );
        await writeFile(join(root, "src", "model.js"), "export const model = 1;\n");
        await writeFile(join(root, "src", "model.ts"), "export const model = 2;\n");

        const routes = createBrowserArchitectureRoutes(root);
        const response = await routes.request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.components, [
            { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
        ]);
        assert.deepEqual(graph.files, [
            { path: "src/main.ts", componentId: "src" },
            { path: "src/model.js", componentId: "src" },
            { path: "src/model.ts", componentId: "src" },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "src/main.ts", to: "src/model.js" },
        ]);

        const previewResponse = await routes.request(
            "/api/project/architecture/reference?from=src%2Fmain.ts&to=src%2Fmodel.js",
        );
        assert.equal(previewResponse.status, 200);
        const preview = await previewResponse.json() as BrowserArchitectureReferencePreview;
        assert.equal(preview.referenceLine, 2);
        assert.match(preview.lines.join("\n"), /from "\.\/model\.js"/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("configured JS roots scan ESM and CommonJS files and preview require calls", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-js-project-")));
    try {
        await mkdir(join(root, "src", "node_modules", "vendor"), { recursive: true });
        await writeArchviewerConfig(root, JSON.stringify({
            sources: [{ root: "src", language: "typescript" }],
        }, null, 2) + "\n");
        await writeFile(
            join(root, "src", "server.cjs"),
            [
                'const { handler } = require("./handler.cjs");',
                "module.exports = { handler };",
            ].join("\n"),
        );
        await writeFile(join(root, "src", "handler.cjs"), "exports.handler = () => 1;\n");
        await writeFile(
            join(root, "src", "main.mjs"),
            [
                'import { routes } from "./routes.mjs";',
                "export const app = routes;",
            ].join("\n"),
        );
        await writeFile(join(root, "src", "routes.mjs"), "export const routes = [];\n");
        await writeFile(
            join(root, "src", "view.jsx"),
            [
                'import { routes } from "./routes.mjs";',
                "export const view = <div>{routes.length}</div>;",
            ].join("\n"),
        );
        await writeFile(
            join(root, "src", "legacy.js"),
            [
                'const { handler } = require("./handler.cjs");',
                "module.exports = { handler };",
            ].join("\n"),
        );
        await writeFile(
            join(root, "src", "modern.js"),
            [
                'import { routes } from "./routes.mjs";',
                "export const modern = routes;",
            ].join("\n"),
        );
        await writeFile(
            join(root, "src", "node_modules", "vendor", "index.js"),
            'import { routes } from "../../routes.mjs";\nexport const vendor = routes;\n',
        );

        const routes = createBrowserArchitectureRoutes(root);
        const response = await routes.request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.files, [
            { path: "src/handler.cjs", componentId: "src" },
            { path: "src/legacy.js", componentId: "src" },
            { path: "src/main.mjs", componentId: "src" },
            { path: "src/modern.js", componentId: "src" },
            { path: "src/routes.mjs", componentId: "src" },
            { path: "src/server.cjs", componentId: "src" },
            { path: "src/view.jsx", componentId: "src" },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "src/legacy.js", to: "src/handler.cjs" },
            { from: "src/main.mjs", to: "src/routes.mjs" },
            { from: "src/modern.js", to: "src/routes.mjs" },
            { from: "src/server.cjs", to: "src/handler.cjs" },
            { from: "src/view.jsx", to: "src/routes.mjs" },
        ]);

        const previewResponse = await routes.request(
            "/api/project/architecture/reference?from=src%2Fserver.cjs&to=src%2Fhandler.cjs",
        );
        assert.equal(previewResponse.status, 200);
        const preview = await previewResponse.json() as BrowserArchitectureReferencePreview;
        assert.equal(preview.referenceLine, 1);
        assert.match(preview.lines.join("\n"), /require\("\.\/handler\.cjs"\)/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("configured roots keep mapping .js imports to .ts sources when JavaScript is absent", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-js-fallback-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await writeArchviewerConfig(root, JSON.stringify({
            sources: [{ root: "src", language: "typescript" }],
        }, null, 2) + "\n");
        await writeFile(
            join(root, "src", "main.ts"),
            'import { model } from "./model.js";\nexport const result = model;\n',
        );
        await writeFile(join(root, "src", "model.ts"), "export const model = 2;\n");

        const response = await createBrowserArchitectureRoutes(root)
            .request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.files, [
            { path: "src/main.ts", componentId: "src" },
            { path: "src/model.ts", componentId: "src" },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "src/main.ts", to: "src/model.ts" },
        ]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("conventional source roots keep the TypeScript-only scan without configuration", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-js-conventional-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await writeFile(
            join(root, "src", "app.ts"),
            'import { helper } from "./helper.js";\nexport const app = helper;\n',
        );
        await writeFile(join(root, "src", "helper.js"), "export const helper = 1;\n");
        await writeFile(join(root, "src", "tool.js"), "export const tool = 1;\n");

        const response = await createBrowserArchitectureRoutes(root)
            .request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.files, [
            { path: "src/app.ts", componentId: "src" },
        ]);
        assert.deepEqual(graph.dependencies, []);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

const TAURI_ROOTS_CONFIG = JSON.stringify({
    sources: [
        { root: "src", language: "typescript" },
        { root: "src-tauri/src", language: "rust" },
    ],
}, null, 2) + "\n";

test("architecture links Tauri invocations to annotated Rust commands and previews the call", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-tauri-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await mkdir(join(root, "src-tauri", "src"), { recursive: true });
        await writeArchviewerConfig(root, TAURI_ROOTS_CONFIG);
        await writeFile(
            join(root, "src", "main.ts"),
            [
                'import { invoke } from "@tauri-apps/api/core";',
                'export const run = () => invoke<string>("read_text");',
            ].join("\n"),
        );
        await writeFile(
            join(root, "src-tauri", "src", "commands.rs"),
            [
                "#[tauri::command]",
                "pub async fn read_text(path: String) -> Result<String, String> {",
                "    Ok(path)",
                "}",
            ].join("\n"),
        );

        const routes = createBrowserArchitectureRoutes(root);
        const response = await routes.request("/api/project/architecture");
        assert.equal(response.status, 200);
        const graph = await response.json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.components, [
            { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
            {
                id: "src-tauri/src",
                name: "src-tauri/src",
                kind: "workspace",
                sourceRoot: "src-tauri/src",
                collectable: false,
            },
        ]);
        assert.deepEqual(graph.files, [
            {
                path: "src-tauri/src/commands.rs",
                componentId: "src-tauri/src",
                publicFunctions: [{ name: "read_text", line: 2, tauriCommand: true }],
            },
            {
                path: "src/main.ts",
                componentId: "src",
                members: {
                    declarations: [{ name: "run", kind: "function", line: 2, exportName: "run" }],
                    reExports: [],
                },
            },
        ]);
        assert.deepEqual(graph.dependencies, [
            {
                from: "src/main.ts",
                to: "src-tauri/src/commands.rs",
                kind: "tauri-command",
            },
        ]);

        const previewResponse = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fmain.ts&to=src-tauri%2Fsrc%2Fcommands.rs",
        );
        assert.equal(previewResponse.status, 200);
        const preview = await previewResponse.json() as BrowserArchitectureReferencePreview;
        assert.equal(preview.referenceLine, 2);
        assert.match(preview.lines.join("\n"), /invoke<string>\("read_text"\)/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

async function createTauriFixture(options: {
    readonly frontendFiles: Readonly<Record<string, string>>;
    readonly rustFiles: Readonly<Record<string, string>>;
}): Promise<string> {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-tauri-")));
    await mkdir(join(root, "src"), { recursive: true });
    await mkdir(join(root, "src-tauri", "src"), { recursive: true });
    await writeArchviewerConfig(root, TAURI_ROOTS_CONFIG);
    for (const [file, content] of Object.entries(options.frontendFiles)) {
        const absolutePath = join(root, "src", file);
        await mkdir(dirname(absolutePath), { recursive: true });
        await writeFile(absolutePath, content);
    }
    for (const [file, content] of Object.entries(options.rustFiles)) {
        const absolutePath = join(root, "src-tauri", "src", file);
        await mkdir(dirname(absolutePath), { recursive: true });
        await writeFile(absolutePath, content);
    }
    return root;
}

test("architecture links aliased invokes and skips dynamic or shadowed calls", async () => {
    const root = await createTauriFixture({
        frontendFiles: {
            "aliased.ts": [
                'import { invoke as callTauri } from "@tauri-apps/api/core";',
                'export const run = () => callTauri("read_text");',
            ].join("\n"),
            "dynamic.ts": [
                'import { invoke } from "@tauri-apps/api/core";',
                "export const run = (name: string) => invoke(name);",
            ].join("\n"),
            "shadowed.ts": [
                'import { invoke } from "@tauri-apps/api/core";',
                "export function run(invoke: (name: string) => void) {",
                '    return invoke("read_text");',
                "}",
            ].join("\n"),
            "local.ts": [
                'import { invoke } from "@tauri-apps/api/core";',
                'function local() { return invoke("read_text"); }',
                "export function run() {",
                "    const invoke = (name: string) => name;",
                '    return local() + invoke("read_text");',
                "}",
            ].join("\n"),
            "outside.ts": [
                'import { invoke } from "@tauri-apps/api/core";',
                'export function run(invoke: (name: string) => void) { return invoke("read_text"); }',
                'export function other() { return invoke("read_text"); }',
            ].join("\n"),
        },
        rustFiles: {
            "commands.rs": [
                "#[tauri::command]",
                "pub async fn read_text() -> String {",
                "    String::new()",
                "}",
            ].join("\n"),
        },
    });
    try {
        const graph = await (await createBrowserArchitectureRoutes(root)
            .request("/api/project/architecture")).json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.dependencies, [
            { from: "src/aliased.ts", to: "src-tauri/src/commands.rs", kind: "tauri-command" },
            { from: "src/local.ts", to: "src-tauri/src/commands.rs", kind: "tauri-command" },
            { from: "src/outside.ts", to: "src-tauri/src/commands.rs", kind: "tauri-command" },
        ]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture skips a Tauri command with duplicate declarations", async () => {
    const root = await createTauriFixture({
        frontendFiles: {
            "main.ts": [
                'import { invoke } from "@tauri-apps/api/core";',
                'export const run = () => invoke("read_text");',
            ].join("\n"),
        },
        rustFiles: {
            "first.rs": "#[tauri::command]\npub fn read_text() {}\n",
            "second.rs": "#[tauri::command]\npub async fn read_text() {}\n",
        },
    });
    try {
        const routes = createBrowserArchitectureRoutes(root);
        const graph = await (await routes.request("/api/project/architecture"))
            .json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.dependencies, []);

        const previewResponse = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fmain.ts&to=src-tauri%2Fsrc%2Ffirst.rs",
        );
        assert.equal(previewResponse.status, 404);
        assert.deepEqual(await previewResponse.json(), { error: "reference_not_found" });
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture extracts Rust commands lexically and ignores commented or quoted annotations", async () => {
    const root = await createTauriFixture({
        frontendFiles: {
            "main.ts": [
                'import { invoke } from "@tauri-apps/api/core";',
                'export const run = () => [',
                '    invoke("read_text"),',
                '    invoke("other_command"),',
                '    invoke("fake_command"),',
                "]",
            ].join("\n"),
            "ignored.rs": "const IGNORED: &str = \"export const ignored = 1;\";\n",
        },
        rustFiles: {
            "commands.rs": [
                "const QUOTE: char = '\"';",
                "const LIFETIME: &'static str = \"value\";",
                "#[tauri::command]",
                "pub(crate) async fn read_text() -> String {",
                "    String::new()",
                "}",
                "",
                "#[tauri::command]",
                'unsafe extern "C" fn other_command() {}',
            ].join("\n"),
            "fake.rs": [
                "// #[tauri::command]",
                "// fn fake_command() {}",
                'const DOC: &str = "#[tauri::command] fn fake_command() {}";',
            ].join("\n"),
            "ignored.ts": "export const ignored = 1;\n",
        },
    });
    try {
        const graph = await (await createBrowserArchitectureRoutes(root)
            .request("/api/project/architecture")).json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.files, [
            { path: "src-tauri/src/commands.rs", componentId: "src-tauri/src" },
            { path: "src-tauri/src/fake.rs", componentId: "src-tauri/src" },
            {
                path: "src/main.ts",
                componentId: "src",
                members: {
                    declarations: [{ name: "run", kind: "function", line: 2, exportName: "run" }],
                    reExports: [],
                },
            },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "src/main.ts", to: "src-tauri/src/commands.rs", kind: "tauri-command" },
        ]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture reference preview returns 404 after the call or declaration disappears", async () => {
    const root = await createTauriFixture({
        frontendFiles: {
            "main.ts": [
                'import { invoke } from "@tauri-apps/api/core";',
                'export const run = () => invoke("read_text");',
            ].join("\n"),
        },
        rustFiles: {
            "commands.rs": [
                "#[tauri::command]",
                "pub fn read_text() {}",
            ].join("\n"),
        },
    });
    const query = "?from=src%2Fmain.ts&to=src-tauri%2Fsrc%2Fcommands.rs";
    try {
        const routes = createBrowserArchitectureRoutes(root);
        assert.equal((await routes.request(`/api/project/architecture/reference${query}`)).status, 200);

        await writeFile(join(root, "src", "main.ts"), "export const run = () => 1;\n");
        const missingCall = await routes.request(`/api/project/architecture/reference${query}`);
        assert.equal(missingCall.status, 404);
        assert.deepEqual(await missingCall.json(), { error: "reference_not_found" });

        await writeFile(
            join(root, "src", "main.ts"),
            'import { invoke } from "@tauri-apps/api/core";\n'
            + 'export const run = () => invoke("read_text");\n',
        );
        await writeFile(
            join(root, "src-tauri", "src", "commands.rs"),
            "pub fn read_text() {}\n",
        );
        const missingDeclaration = await routes.request(`/api/project/architecture/reference${query}`);
        assert.equal(missingDeclaration.status, 404);
        assert.deepEqual(await missingDeclaration.json(), { error: "reference_not_found" });
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture links Rust module declarations and previews the mod line", async () => {
    const root = await createTauriFixture({
        frontendFiles: {
            "main.ts": [
                'import { invoke } from "@tauri-apps/api/core";',
                'export const run = () => invoke("read_text");',
            ].join("\n"),
        },
        rustFiles: {
            "lib.rs": "pub mod commands;\n",
            "commands.rs": [
                "mod io;",
                "",
                "#[tauri::command]",
                "pub fn read_text() {}",
            ].join("\n"),
            "commands/io.rs": "pub fn read() {}\n",
        },
    });
    try {
        const routes = createBrowserArchitectureRoutes(root);
        const graph = await (await routes.request("/api/project/architecture"))
            .json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.dependencies, [
            {
                from: "src-tauri/src/commands.rs",
                to: "src-tauri/src/commands/io.rs",
                kind: "rust-module",
            },
            {
                from: "src-tauri/src/lib.rs",
                to: "src-tauri/src/commands.rs",
                kind: "rust-module",
            },
            { from: "src/main.ts", to: "src-tauri/src/commands.rs", kind: "tauri-command" },
        ]);

        const libPreview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src-tauri%2Fsrc%2Flib.rs&to=src-tauri%2Fsrc%2Fcommands.rs"
            + "&kind=rust-module",
        );
        assert.equal(libPreview.status, 200);
        const libPreviewBody = await libPreview.json() as BrowserArchitectureReferencePreview;
        assert.equal(libPreviewBody.referenceLine, 1);
        assert.match(libPreviewBody.lines.join("\n"), /pub mod commands;/);

        const nestedPreview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src-tauri%2Fsrc%2Fcommands.rs&to=src-tauri%2Fsrc%2Fcommands%2Fio.rs"
            + "&kind=rust-module",
        );
        assert.equal(nestedPreview.status, 200);
        const nestedPreviewBody = await nestedPreview.json() as BrowserArchitectureReferencePreview;
        assert.equal(nestedPreviewBody.referenceLine, 1);
        assert.match(nestedPreviewBody.lines.join("\n"), /^mod io;$/m);

        const callPreview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fmain.ts&to=src-tauri%2Fsrc%2Fcommands.rs",
        );
        assert.equal(callPreview.status, 200);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture follows name/mod.rs Rust layouts and nested modules", async () => {
    const root = await createTauriFixture({
        frontendFiles: {},
        rustFiles: {
            "main.rs": "mod server;\n",
            "server/mod.rs": "mod handler;\n",
            "server/handler.rs": "pub fn handle() {}\n",
        },
    });
    try {
        const graph = await (await createBrowserArchitectureRoutes(root)
            .request("/api/project/architecture")).json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.dependencies, [
            {
                from: "src-tauri/src/main.rs",
                to: "src-tauri/src/server/mod.rs",
                kind: "rust-module",
            },
            {
                from: "src-tauri/src/server/mod.rs",
                to: "src-tauri/src/server/handler.rs",
                kind: "rust-module",
            },
        ]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture omits ambiguous Rust module declarations", async () => {
    const root = await createTauriFixture({
        frontendFiles: {},
        rustFiles: {
            "lib.rs": "mod commands;\n",
            "commands.rs": "pub fn first() {}\n",
            "commands/mod.rs": "pub fn second() {}\n",
            "orphan.rs": "mod outside;\n",
            "outside.rs": "pub fn outside() {}\n",
        },
    });
    try {
        const routes = createBrowserArchitectureRoutes(root);
        const graph = await (await routes.request("/api/project/architecture"))
            .json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.dependencies, []);

        const preview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src-tauri%2Fsrc%2Flib.rs&to=src-tauri%2Fsrc%2Fcommands.rs"
            + "&kind=rust-module",
        );
        assert.equal(preview.status, 404);
        assert.deepEqual(await preview.json(), { error: "reference_not_found" });
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("Rust module preview returns 404 after the declaration disappears", async () => {
    const root = await createTauriFixture({
        frontendFiles: {},
        rustFiles: {
            "lib.rs": "pub mod commands;\n",
            "commands.rs": "pub fn run() {}\n",
        },
    });
    const query = "?from=src-tauri%2Fsrc%2Flib.rs&to=src-tauri%2Fsrc%2Fcommands.rs"
        + "&kind=rust-module";
    try {
        const routes = createBrowserArchitectureRoutes(root);
        assert.equal((await routes.request(`/api/project/architecture/reference${query}`)).status, 200);

        await writeFile(join(root, "src-tauri", "src", "lib.rs"), "pub fn other() {}\n");
        const missing = await routes.request(`/api/project/architecture/reference${query}`);
        assert.equal(missing.status, 404);
        assert.deepEqual(await missing.json(), { error: "reference_not_found" });
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture resolves Rust use paths to module files and previews each relation", async () => {
    const root = await createTauriFixture({
        frontendFiles: {},
        rustFiles: {
            "lib.rs": "mod commands;\nmod config;\n",
            "config.rs": "pub struct Config;\n",
            "commands.rs": [
                "use crate::config::Config;",
                "use self::io::read;",
                "mod io;",
                "mod helper;",
            ].join("\n"),
            "commands/helper.rs": "pub fn parse() {}\n",
            "commands/io.rs": [
                "use super::helper::parse;",
                "pub fn read() {}",
            ].join("\n"),
        },
    });
    try {
        const routes = createBrowserArchitectureRoutes(root);
        const graph = await (await routes.request("/api/project/architecture"))
            .json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.dependencies, [
            {
                from: "src-tauri/src/commands.rs",
                to: "src-tauri/src/commands/helper.rs",
                kind: "rust-module",
            },
            {
                from: "src-tauri/src/commands.rs",
                to: "src-tauri/src/commands/io.rs",
                kind: "rust-module",
            },
            {
                from: "src-tauri/src/commands.rs",
                to: "src-tauri/src/commands/io.rs",
                kind: "rust-use",
            },
            {
                from: "src-tauri/src/commands.rs",
                to: "src-tauri/src/config.rs",
                kind: "rust-use",
            },
            {
                from: "src-tauri/src/commands/io.rs",
                to: "src-tauri/src/commands/helper.rs",
                kind: "rust-use",
            },
            { from: "src-tauri/src/lib.rs", to: "src-tauri/src/commands.rs", kind: "rust-module" },
            { from: "src-tauri/src/lib.rs", to: "src-tauri/src/config.rs", kind: "rust-module" },
        ]);

        const previews: readonly {
            readonly query: string;
            readonly line: number;
            readonly text: RegExp;
        }[] = [
            {
                query: "?from=src-tauri%2Fsrc%2Fcommands.rs&to=src-tauri%2Fsrc%2Fconfig.rs"
                    + "&kind=rust-use",
                line: 1,
                text: /use crate::config::Config;/,
            },
            {
                query: "?from=src-tauri%2Fsrc%2Fcommands.rs&to=src-tauri%2Fsrc%2Fcommands%2Fio.rs"
                    + "&kind=rust-use",
                line: 2,
                text: /use self::io::read;/,
            },
            {
                query: "?from=src-tauri%2Fsrc%2Fcommands%2Fio.rs"
                    + "&to=src-tauri%2Fsrc%2Fcommands%2Fhelper.rs&kind=rust-use",
                line: 1,
                text: /use super::helper::parse;/,
            },
            {
                query: "?from=src-tauri%2Fsrc%2Fcommands.rs&to=src-tauri%2Fsrc%2Fcommands%2Fio.rs"
                    + "&kind=rust-module",
                line: 3,
                text: /^mod io;$/m,
            },
        ];
        for (const preview of previews) {
            const response = await routes.request(
                `/api/project/architecture/reference${preview.query}`,
            );
            assert.equal(response.status, 200, preview.query);
            const body = await response.json() as BrowserArchitectureReferencePreview;
            assert.equal(body.referenceLine, preview.line, preview.query);
            assert.match(body.lines.join("\n"), preview.text, preview.query);
        }
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture expands Rust use groups and aliases", async () => {
    const root = await createTauriFixture({
        frontendFiles: {},
        rustFiles: {
            "lib.rs": "mod commands;\nmod config;\nmod helper;\n",
            "config.rs": "pub struct Config;\npub struct Settings;\n",
            "helper.rs": "pub fn parse() {}\n",
            "commands.rs": [
                "use crate::{",
                "    config::{Config as C, Settings},",
                "    helper::parse as parse_helper,",
                "};",
        ].join("\n"),
        },
    });
    try {
        const graph = await (await createBrowserArchitectureRoutes(root)
            .request("/api/project/architecture")).json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.dependencies, [
            { from: "src-tauri/src/commands.rs", to: "src-tauri/src/config.rs", kind: "rust-use" },
            { from: "src-tauri/src/commands.rs", to: "src-tauri/src/helper.rs", kind: "rust-use" },
            { from: "src-tauri/src/lib.rs", to: "src-tauri/src/commands.rs", kind: "rust-module" },
            { from: "src-tauri/src/lib.rs", to: "src-tauri/src/config.rs", kind: "rust-module" },
            { from: "src-tauri/src/lib.rs", to: "src-tauri/src/helper.rs", kind: "rust-module" },
        ]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture ignores external or unresolved Rust use paths", async () => {
    const root = await createTauriFixture({
        frontendFiles: {},
        rustFiles: {
            "lib.rs": "mod commands;\nmod config;\n",
            "config.rs": "pub struct Config;\n",
            "commands.rs": [
                "use serde::Serialize;",
                "use crate::missing::Thing;",
                "use crate::config::*;",
                "use super::outside::Thing;",
                "// use crate::config::Config;",
                'const DOC: &str = "use crate::config::Config;";',
                "pub fn run() {}",
            ].join("\n"),
        },
    });
    try {
        const graph = await (await createBrowserArchitectureRoutes(root)
            .request("/api/project/architecture")).json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.dependencies, [
            { from: "src-tauri/src/lib.rs", to: "src-tauri/src/commands.rs", kind: "rust-module" },
            { from: "src-tauri/src/lib.rs", to: "src-tauri/src/config.rs", kind: "rust-module" },
        ]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("Rust use preview returns 404 after the use declaration disappears", async () => {
    const root = await createTauriFixture({
        frontendFiles: {},
        rustFiles: {
            "lib.rs": "mod commands;\n",
            "commands.rs": "use crate::missing::Thing;\npub fn run() {}\n",
        },
    });
    try {
        const routes = createBrowserArchitectureRoutes(root);
        await writeFile(
            join(root, "src-tauri", "src", "lib.rs"),
            "mod commands;\nmod missing;\n",
        );
        await writeFile(
            join(root, "src-tauri", "src", "missing.rs"),
            "pub struct Thing;\n",
        );
        const query = "?from=src-tauri%2Fsrc%2Fcommands.rs&to=src-tauri%2Fsrc%2Fmissing.rs"
            + "&kind=rust-use";
        assert.equal((await routes.request(`/api/project/architecture/reference${query}`)).status, 200);

        await writeFile(
            join(root, "src-tauri", "src", "commands.rs"),
            "pub fn run() {}\n",
        );
        const missing = await routes.request(`/api/project/architecture/reference${query}`);
        assert.equal(missing.status, 404);
        assert.deepEqual(await missing.json(), { error: "reference_not_found" });
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture honors Cargo library entries and sibling modules", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-cargo-lib-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await writeArchviewerConfig(root, JSON.stringify({
            sources: [{ root: "src", language: "rust" }],
        }, null, 2) + "\n");
        await writeFile(
            join(root, "Cargo.toml"),
            [
                "[package]",
                'name = "demo"',
                "",
                "[lib]",
                'name = "demo_core"',
                'path = "src/entry.rs"',
            ].join("\n") + "\n",
        );
        await writeFile(
            join(root, "src", "entry.rs"),
            ["pub mod storage;", "", "pub fn run() {}"].join("\n"),
        );
        await writeFile(join(root, "src", "storage.rs"), "pub fn open() {}\n");
        await writeFile(
            join(root, "src", "main.rs"),
            ["use demo_core::run;", "", "fn main() { run(); }"].join("\n"),
        );

        const routes = createBrowserArchitectureRoutes(root);
        const graph = await (await routes.request("/api/project/architecture"))
            .json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.components, [
            { id: "src", name: "src", kind: "workspace", sourceRoot: "src", collectable: false },
        ]);
        assert.deepEqual(graph.files, [
            {
                path: "src/entry.rs",
                componentId: "src",
                publicFunctions: [{ name: "run", line: 3 }],
            },
            { path: "src/main.rs", componentId: "src" },
            {
                path: "src/storage.rs",
                componentId: "src",
                publicFunctions: [{ name: "open", line: 1 }],
            },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "src/entry.rs", to: "src/storage.rs", kind: "rust-module" },
            { from: "src/main.rs", to: "src/entry.rs", kind: "rust-use" },
        ]);

        const modulePreview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fentry.rs&to=src%2Fstorage.rs&kind=rust-module",
        );
        assert.equal(modulePreview.status, 200);
        const moduleBody = await modulePreview.json() as BrowserArchitectureReferencePreview;
        assert.equal(moduleBody.referenceLine, 1);
        assert.match(moduleBody.lines.join("\n"), /pub mod storage;/);

        const usePreview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fmain.rs&to=src%2Fentry.rs&kind=rust-use",
        );
        assert.equal(usePreview.status, 200);
        const useBody = await usePreview.json() as BrowserArchitectureReferencePreview;
        assert.equal(useBody.referenceLine, 1);
        assert.match(useBody.lines.join("\n"), /use demo_core::run;/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture lists public Rust functions and links trait implementations", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-rust-members-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await writeArchviewerConfig(root, JSON.stringify({
            sources: [{ root: "src", language: "rust" }],
        }, null, 2) + "\n");
        await writeFile(join(root, "src", "lib.rs"), "mod storage;\nmod store;\n");
        await writeFile(join(root, "src", "store.rs"), "pub trait Store {\n    fn get(&self);\n}\n");
        await writeFile(
            join(root, "src", "storage.rs"),
            [
                "pub fn open() {}",
                "pub(crate) fn helper() {}",
                "impl crate::store::Store for DiskStore {}",
                "",
                "#[tauri::command]",
                "pub fn read_text() {}",
            ].join("\n"),
        );

        const routes = createBrowserArchitectureRoutes(root);
        const graph = await (await routes.request("/api/project/architecture"))
            .json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.files, [
            { path: "src/lib.rs", componentId: "src" },
            {
                path: "src/storage.rs",
                componentId: "src",
                publicFunctions: [
                    { name: "open", line: 1 },
                    { name: "read_text", line: 6, tauriCommand: true },
                ],
            },
            { path: "src/store.rs", componentId: "src" },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "src/lib.rs", to: "src/storage.rs", kind: "rust-module" },
            { from: "src/lib.rs", to: "src/store.rs", kind: "rust-module" },
            { from: "src/storage.rs", to: "src/store.rs", kind: "rust-implements" },
        ]);

        const preview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fstorage.rs&to=src%2Fstore.rs&kind=rust-implements",
        );
        assert.equal(preview.status, 200);
        const body = await preview.json() as BrowserArchitectureReferencePreview;
        assert.equal(body.referenceLine, 3);
        assert.match(body.lines.join("\n"), /impl crate::store::Store for DiskStore/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture resolves trait implementations through direct use aliases", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-rust-impl-use-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await writeArchviewerConfig(root, JSON.stringify({
            sources: [{ root: "src", language: "rust" }],
        }, null, 2) + "\n");
        await writeFile(join(root, "src", "lib.rs"), "mod storage;\nmod store;\n");
        await writeFile(join(root, "src", "store.rs"), "pub trait Store {\n    fn get(&self);\n}\n");
        await writeFile(
            join(root, "src", "storage.rs"),
            [
                "use crate::store::Store as StoreTrait;",
                "impl StoreTrait for DiskStore {}",
            ].join("\n"),
        );

        const routes = createBrowserArchitectureRoutes(root);
        const graph = await (await routes.request("/api/project/architecture"))
            .json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.dependencies, [
            { from: "src/lib.rs", to: "src/storage.rs", kind: "rust-module" },
            { from: "src/lib.rs", to: "src/store.rs", kind: "rust-module" },
            { from: "src/storage.rs", to: "src/store.rs", kind: "rust-use" },
            { from: "src/storage.rs", to: "src/store.rs", kind: "rust-implements" },
        ]);

        const usePreview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fstorage.rs&to=src%2Fstore.rs&kind=rust-use",
        );
        const useBody = await usePreview.json() as BrowserArchitectureReferencePreview;
        assert.equal(useBody.referenceLine, 1);
        assert.match(useBody.lines.join("\n"), /use crate::store::Store as StoreTrait;/);

        const implPreview = await routes.request(
            "/api/project/architecture/reference"
            + "?from=src%2Fstorage.rs&to=src%2Fstore.rs&kind=rust-implements",
        );
        const implBody = await implPreview.json() as BrowserArchitectureReferencePreview;
        assert.equal(implBody.referenceLine, 2);
        assert.match(implBody.lines.join("\n"), /impl StoreTrait for DiskStore/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture omits unresolved or inherent Rust implementations", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-rust-impl-unresolved-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await writeArchviewerConfig(root, JSON.stringify({
            sources: [{ root: "src", language: "rust" }],
        }, null, 2) + "\n");
        await writeFile(join(root, "src", "lib.rs"), "mod a;\nmod b;\nmod storage;\n");
        await writeFile(join(root, "src", "a.rs"), "pub trait Store {}\n");
        await writeFile(join(root, "src", "b.rs"), "pub trait Store {}\n");
        await writeFile(
            join(root, "src", "storage.rs"),
            [
                "impl Store for DiskStore {}",
                "impl DiskStore {}",
                "impl Missing for DiskStore {}",
            ].join("\n"),
        );

        const graph = await (await createBrowserArchitectureRoutes(root)
            .request("/api/project/architecture")).json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.dependencies, [
            { from: "src/lib.rs", to: "src/a.rs", kind: "rust-module" },
            { from: "src/lib.rs", to: "src/b.rs", kind: "rust-module" },
            { from: "src/lib.rs", to: "src/storage.rs", kind: "rust-module" },
        ]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("architecture shows external crates referenced by Rust source", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-rust-externals-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await writeArchviewerConfig(root, JSON.stringify({
            sources: [{ root: "src", language: "rust" }],
        }, null, 2) + "\n");
        await writeFile(
            join(root, "Cargo.toml"),
            [
                "[package]",
                'name = "demo"',
                "",
                "[dependencies]",
                'serde = { version = "1", features = ["derive"] }',
                'wire = { package = "serde", version = "1" }',
                'unused = "1"',
            ].join("\n") + "\n",
        );
        await writeFile(join(root, "src", "lib.rs"), "mod config;\n");
        await writeFile(
            join(root, "src", "config.rs"),
            ["use wire::Serialize;", "pub fn run() {}"].join("\n"),
        );

        const routes = createBrowserArchitectureRoutes(root);
        const graph = await (await routes.request("/api/project/architecture"))
            .json() as BrowserArchitectureGraph;
        assert.deepEqual(graph.files, [
            {
                path: "src/config.rs",
                componentId: "src",
                publicFunctions: [{ name: "run", line: 2 }],
            },
            { path: "src/lib.rs", componentId: "src" },
        ]);
        assert.deepEqual(graph.dependencies, [
            { from: "src/lib.rs", to: "src/config.rs", kind: "rust-module" },
        ]);
        assert.deepEqual(graph.externalCrates, [
            {
                id: "external:src:wire",
                componentId: "src",
                alias: "wire",
                package: "serde",
                referencedBy: ["src/config.rs"],
            },
        ]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("source revision tracks indexed files without rescanning the graph response", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "lazygoal-architecture-revision-")));
    try {
        await mkdir(join(root, "src"), { recursive: true });
        await writeFile(join(root, "src", "value.ts"), "export const value = 1;\n");
        await writeFile(
            join(root, "src", "main.ts"),
            [
                'import { value } from "./value.js";',
                "const first = 0;",
                "export const main = first + value;",
            ].join("\n"),
        );
        await writeFile(join(root, "notes.txt"), "outside the scan scope\n");

        const routes = createBrowserArchitectureRoutes(root);
        const graphResponse = await routes.request("/api/project/architecture");
        assert.equal(graphResponse.status, 200);
        const graph = await graphResponse.json() as BrowserArchitectureGraph;
        assert.match(graph.sourceRevision, /^[0-9a-f]{64}$/);

        const firstRevision = await readSourceRevision(routes);
        assert.equal(firstRevision, graph.sourceRevision);

        await delay(25);
        await writeFile(
            join(root, "src", "main.ts"),
            [
                'import { value } from "./value.js";',
                "const first = 1;",
                "export const main = first + value;",
            ].join("\n"),
        );
        const sameLengthRevision = await readSourceRevision(routes);
        assert.notEqual(sameLengthRevision, firstRevision);
        assert.equal(graph.sourceRevision, firstRevision);

        await delay(25);
        await writeFile(join(root, "src", "extra.ts"), "export const extra = 1;\n");
        const addedRevision = await readSourceRevision(routes);
        assert.notEqual(addedRevision, sameLengthRevision);

        await delay(25);
        await rm(join(root, "src", "extra.ts"));
        const removedRevision = await readSourceRevision(routes);
        assert.notEqual(removedRevision, addedRevision);

        await delay(25);
        await rename(join(root, "src", "value.ts"), join(root, "src", "values.ts"));
        const renamedRevision = await readSourceRevision(routes);
        assert.notEqual(renamedRevision, removedRevision);

        await delay(25);
        await writeFile(join(root, "notes.txt"), "outside the scan scope, edited\n");
        assert.equal(await readSourceRevision(routes), renamedRevision);

        await writeFile(join(root, "archviewer.json"), "{broken");
        const invalid = await routes.request("/api/project/architecture/source-revision");
        assert.equal(invalid.status, 503);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

async function readSourceRevision(routes: ReturnType<typeof createBrowserArchitectureRoutes>): Promise<string> {
    const response = await routes.request("/api/project/architecture/source-revision");
    assert.equal(response.status, 200);
    const body = await response.json() as { readonly sourceRevision: string };
    return body.sourceRevision;
}

function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
