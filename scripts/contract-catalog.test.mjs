import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
    collectEnabledContractEntries,
    contractArtifactPaths,
    loadContractCatalog,
    queryContractCatalog,
    queryContractCatalogIndex,
    validateContractCatalog,
} from "./contract-catalog.mjs";
import { generateContractArtifacts } from "./generate-contracts.mjs";

test("catalog registers only generated boundary roots and carries no migration ledger", async () => {
    const catalog = await loadContractCatalog();
    assert.deepEqual(Object.keys(catalog), ["schemaVersion", "boundaries", "dynamicCompositions", "entries"]);
    assert.ok(catalog.entries.length > 0);
    assert.equal(collectEnabledContractEntries(catalog).length, catalog.entries.length);
    assert.deepEqual(
        catalog.boundaries.map(({ boundary, entry, root }) => `${boundary}: ${entry ?? root}`).sort(),
        [
            "web: Browser HTTP routes",
            "web: Browser API",
            "web: Metrics/Activity/Trajectory read",
            "durable: Goal Snapshot",
            "durable: Trajectory JSONL",
            "durable: 模型输入记录",
            "durable: Process Session",
            "durable: Retrieval Index Sidecar",
            "durable: Agent Profile 文件",
            "durable: Tool / Sandbox Grant 账本",
            "durable: Model Preference / Project Permission Profile",
            "durable: Model Call Metrics JSONL",
            "durable: Diagnostic Trace JSONL",
            "durable: ACP 客户端/Agent",
        ].sort(),
    );
    assert.equal(catalog.dynamicCompositions.length, 3);
    for (const entry of catalog.entries) {
        assert.ok(!("status" in entry) && !("disposition" in entry) && !("inventory" in entry), entry.key);
        assert.ok(!("currentPath" in entry.source), entry.key);
        assert.ok(!("inventoryValue" in entry.protocol.identity) && !("inventoryValue" in entry.protocol.version), entry.key);
        assert.equal(entry.generation.state, "enabled", entry.key);
        assert.equal(entry.definitionKind, "native-ts", entry.key);
    }
    for (const boundary of catalog.boundaries) assert.ok(!("inventory" in boundary), boundary.entry ?? boundary.root);
});

test("catalog index lists modules whose fragments own exactly those registrations", async () => {
    const repositoryRoot = path.resolve(import.meta.dirname, "..");
    const index = JSON.parse(await readFile(path.join(repositoryRoot, "contracts/catalog.json"), "utf8"));
    assert.deepEqual(Object.keys(index), ["schemaVersion", "boundaries", "dynamicCompositions", "modules"]);
    assert.ok(index.modules.length > 0);

    const fragmentDirectory = path.join(repositoryRoot, "contracts/catalog");
    const fileNames = (await readdir(fragmentDirectory)).filter(name => name.endsWith(".json")).sort();
    assert.deepEqual(fileNames, index.modules.map(module => `${module}.json`).sort());

    const fragmentKeys = [];
    for (const module of index.modules) {
        const fragment = JSON.parse(await readFile(path.join(fragmentDirectory, `${module}.json`), "utf8"));
        assert.equal(fragment.module, module);
        assert.ok(fragment.entries.length > 0);
        for (const entry of fragment.entries) {
            assert.equal(entry.module, module, entry.key);
            fragmentKeys.push(entry.key);
        }
    }

    const catalog = await loadContractCatalog({ repositoryRoot });
    assert.deepEqual(catalog.entries.map(entry => entry.key), fragmentKeys);
    assert.equal(new Set(catalog.entries.map(entry => entry.key)).size, catalog.entries.length);
});

test("catalog query locates web, model, tools, snapshot and dynamic composition entries", async () => {
    const catalog = await loadContractCatalog();

    const web = queryContractCatalog(catalog, "BrowserActivityPage");
    assert.ok(web.some(entry => entry.key === "web-contracts/src/wire#BrowserActivityPage"));
    assert.ok(!queryContractCatalog(catalog, "BrowserActivityPosition").length);

    const provider = queryContractCatalog(catalog, "web.providers.models.success");
    assert.ok(provider.some(entry => entry.key === "web-contracts/src/wire#BrowserProviderModels"));
    assert.equal(provider.find(entry => entry.key === "web-contracts/src/wire#BrowserProviderModels").generation.state, "enabled");

    const tools = queryContractCatalog(catalog, "ReadFileInput");
    assert.ok(tools.some(entry => entry.key === "tools/src/read-file.ts#ReadFileInput" && entry.generation.state === "enabled"));
    assert.ok(!queryContractCatalog(catalog, "READ_FILE_INPUT_CONTRACT").length);

    const snapshot = queryContractCatalog(catalog, "GoalSnapshotV1");
    assert.ok(snapshot.some(entry => entry.key === "storage/src/goal-snapshot#GoalSnapshotV1"));
    assert.ok(snapshot.some(entry => entry.role === "boundary-root"));
    assert.ok(!snapshot.some(entry => entry.key === "storage/src/goal-snapshot#GoalSnapshotV1Schema"));

    const dynamic = catalog.dynamicCompositions.find(entry =>
        entry.key === "model-contracts/model-output/bound-factory#createBoundModelOutputContractBundle");
    assert.deepEqual(dynamic.components, [
        "BoundModelOutputRequest",
        "AuthorizedToolBinding",
        "ModelOutputBindingSet",
        "ModelOutputBundle",
    ]);
    assert.equal(dynamic.conditions.length, 4);

    const dynamicMatches = queryContractCatalogIndex(catalog, "createBoundModelOutputContractBundle");
    assert.ok(dynamicMatches.dynamicCompositions.some(entry => entry.key === dynamic.key));

    const boundaryMatches = queryContractCatalogIndex(catalog, "Goal Snapshot");
    const snapshotBoundary = boundaryMatches.boundaries.find(entry => entry.root === "Goal Snapshot");
    assert.deepEqual(snapshotBoundary.catalogKeys, ["storage/src/goal-snapshot#GoalSnapshotV1"]);
});

test("catalog rejects duplicate keys, identities and artifact paths", async t => {
    const fixture = await createCatalogFixture();
    t.after(() => rm(fixture.root, { recursive: true, force: true }));

    const duplicateKey = structuredClone(fixture.catalog);
    duplicateKey.entries.push(structuredClone(duplicateKey.entries[0]));
    await assert.rejects(
        validateContractCatalog(duplicateKey, { validateSources: false }),
        /Duplicate Catalog key/,
    );

    const duplicateIdentity = structuredClone(fixture.catalog);
    duplicateIdentity.entries.push({
        ...createEntry(),
        key: "web-contracts/src/provider-settings#OtherModels",
        declaration: "OtherModels",
        generation: {
            ...createEntry().generation,
            outputDirectory: "generated/other",
            artifacts: {
                ...createEntry().generation.artifacts,
                schemaModule: "other-schema.ts",
                validator: "other-validator.mjs",
                validatorTypes: "other-validator.d.mts",
                manifest: "other-manifest.json",
                reader: "other-reader.ts",
            },
        },
    });
    await assert.rejects(
        validateContractCatalog(duplicateIdentity, { validateSources: false }),
        /Duplicate enabled contract identity and version/,
    );

    const duplicateArtifact = structuredClone(fixture.catalog);
    duplicateArtifact.entries.push({
        ...createEntry(),
        key: "web-contracts/src/provider-settings#OtherModels2",
        declaration: "OtherModels2",
        protocol: {
            identity: { state: "declared", value: "web.providers.models.other" },
            version: { state: "declared", value: 1 },
        },
    });
    await assert.rejects(
        validateContractCatalog(duplicateArtifact, { validateSources: false }),
        /Duplicate contract artifact path/,
    );
});

test("catalog rejects missing sources and unsupported enabled registrations", async t => {
    const fixture = await createCatalogFixture();
    t.after(() => rm(fixture.root, { recursive: true, force: true }));

    const missingSource = structuredClone(fixture.catalog);
    missingSource.entries[0].source.path = "src/missing.ts";
    await assert.rejects(
        validateContractCatalog(missingSource, { repositoryRoot: fixture.root }),
        /Catalog source is missing/,
    );

    const nonGenerated = structuredClone(fixture.catalog);
    nonGenerated.entries[0].generation = { state: "none", detail: "test" };
    await assert.rejects(
        validateContractCatalog(nonGenerated, { validateSources: false }),
        /Catalog only registers generated boundary roots/,
    );

    const retiredDefinition = structuredClone(fixture.catalog);
    retiredDefinition.entries[0].definitionKind = "zod";
    await assert.rejects(
        validateContractCatalog(retiredDefinition, { validateSources: false }),
        /Invalid Catalog definition kind/,
    );

    const unsupportedDefinition = structuredClone(fixture.catalog);
    unsupportedDefinition.entries[0].definitionKind = "derived";
    await assert.rejects(
        validateContractCatalog(unsupportedDefinition, { validateSources: false }),
        /Enabled generation requires a native TypeScript contract/,
    );

    const missingReaderNames = structuredClone(fixture.catalog);
    delete missingReaderNames.entries[0].generation.reader.names;
    await assert.rejects(
        validateContractCatalog(missingReaderNames, { validateSources: false }),
        /reader names are missing/,
    );

    const missingProtocol = structuredClone(fixture.catalog);
    missingProtocol.entries[0].protocol.identity = { state: "undeclared" };
    await assert.rejects(
        validateContractCatalog(missingProtocol, { validateSources: false }),
        /requires a declared protocol identity and version/,
    );

    const unknownBoundaryKey = structuredClone(fixture.catalog);
    unknownBoundaryKey.boundaries.push({ boundary: "test", sourcePaths: [], catalogKeys: ["missing"] });
    await assert.rejects(
        validateContractCatalog(unknownBoundaryKey, { validateSources: false }),
        /Catalog boundary references an unknown key/,
    );

    const unknownCompositionKey = structuredClone(fixture.catalog);
    unknownCompositionKey.dynamicCompositions.push({
        key: "test#composition",
        entryPoint: "src/test.ts#composition",
        components: ["Test"],
        componentKeys: ["missing"],
        conditions: [{ condition: "test", effect: "test", sources: [] }],
        generation: "runtime",
    });
    await assert.rejects(
        validateContractCatalog(unknownCompositionKey, { validateSources: false }),
        /Catalog dynamic composition references an unknown key/,
    );
});

test("catalog artifact paths are unique and repository-relative", async () => {
    const catalog = await loadContractCatalog();
    const enabled = collectEnabledContractEntries(catalog);
    assert.equal(enabled.length, catalog.entries.length);
    const paths = enabled.flatMap(contractArtifactPaths);
    assert.equal(new Set(paths).size, paths.length);
    assert.ok(paths.every(item => !path.isAbsolute(item) && !item.split("/").includes("..")));
    assert.ok(paths.includes("packages/web-contracts/src/generated/provider-models-binding.ts"));
    assert.ok(paths.includes("packages/web-contracts/src/generated/goal-list-binding.ts"));
    assert.ok(paths.includes("packages/storage/src/generated/goal-snapshot-binding.ts"));
    assert.ok(paths.includes("packages/storage/src/generated/agent-profile-file-binding.ts"));
    assert.ok(paths.includes("packages/storage/src/generated/context-retrieval-index-sidecar-binding.ts"));
    assert.ok(paths.includes("packages/tools/src/generated/write-file/binding.ts"));
    assert.ok(paths.includes("packages/model-contracts/src/generated/system-ask-user-input/binding.ts"));
});

test("catalog index rejects inline entries, invalid module names and duplicate modules", async t => {
    const fixture = await createSplitCatalogFixture();
    t.after(() => rm(fixture.root, { recursive: true, force: true }));

    await writeIndex(fixture.root, {
        ...fixture.index,
        entries: [createEntry()],
    });
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Catalog index must not inline entries/,
    );

    for (const invalidModule of ["Web_Contracts", "web contracts", "", "Web"]) {
        await writeIndex(fixture.root, { ...fixture.index, modules: [invalidModule] });
        await assert.rejects(
            loadContractCatalog({ repositoryRoot: fixture.root }),
            /Invalid Catalog module name/,
        );
    }

    await writeIndex(fixture.root, { ...fixture.index, modules: ["web-contracts", "web-contracts"] });
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Duplicate Catalog module: web-contracts/,
    );

    await writeIndex(fixture.root, { ...fixture.index, modules: "web-contracts" });
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Catalog modules must be an array/,
    );

    await writeIndex(fixture.root, { ...fixture.index, schemaVersion: 2 });
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Unsupported Catalog schemaVersion: 2/,
    );
});

test("catalog rejects fragments that are invalid, empty, misowned or unlisted", async t => {
    const fixture = await createSplitCatalogFixture();
    t.after(() => rm(fixture.root, { recursive: true, force: true }));
    const fragmentPath = path.join(fixture.root, "contracts/catalog/web-contracts.json");

    await writeFile(fragmentPath, "{ not json");
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Catalog file is not valid JSON: contracts\/catalog\/web-contracts\.json/,
    );

    await writeFile(fragmentPath, JSON.stringify({ module: "web-contracts", entries: [] }, null, 2));
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Catalog fragment must register at least one entry: contracts\/catalog\/web-contracts\.json/,
    );

    await writeFile(fragmentPath, JSON.stringify({ module: "web-contracts" }, null, 2));
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Catalog fragment entries must be an array: contracts\/catalog\/web-contracts\.json/,
    );

    await writeFile(fragmentPath, JSON.stringify([], null, 2));
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Catalog fragment must be an object: contracts\/catalog\/web-contracts\.json/,
    );

    await writeFile(
        fragmentPath,
        JSON.stringify({ module: "storage", entries: [createEntry()] }, null, 2),
    );
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Catalog fragment module must be web-contracts: contracts\/catalog\/web-contracts\.json/,
    );

    await writeFile(
        fragmentPath,
        JSON.stringify({ module: "web-contracts", entries: [{ ...createEntry(), module: "storage" }] }, null, 2),
    );
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Catalog fragment holds an entry for another module: contracts\/catalog\/web-contracts\.json/,
    );

    await writeFragment(fixture.root, "unlisted-module", {
        module: "unlisted-module",
        entries: [{ ...createEntry(), module: "unlisted-module" }],
    });
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Catalog fragment is not listed in modules: contracts\/catalog\/unlisted-module\.json/,
    );
});

test("catalog rejects a module whose fragment file is missing and loads after the pair is repaired", async t => {
    const fixture = await createSplitCatalogFixture();
    t.after(() => rm(fixture.root, { recursive: true, force: true }));

    await rm(path.join(fixture.root, "contracts/catalog/web-contracts.json"));
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Catalog module has no fragment file: contracts\/catalog\/web-contracts\.json/,
    );

    await writeFragment(fixture.root, "web-contracts", {
        module: "web-contracts",
        entries: [createEntry()],
    });
    const catalog = await loadContractCatalog({ repositoryRoot: fixture.root });
    assert.deepEqual(catalog.entries.map(entry => entry.key), [createEntry().key]);

    await writeIndex(fixture.root, { ...fixture.index, modules: [] });
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Catalog fragment is not listed in modules: contracts\/catalog\/web-contracts\.json/,
    );

    await writeIndex(fixture.root, { ...fixture.index, modules: ["web-contracts"] });
    assert.deepEqual(
        (await loadContractCatalog({ repositoryRoot: fixture.root })).entries.map(entry => entry.key),
        [createEntry().key],
    );
});

test("catalog loads references across fragments and rejects duplicate registrations", async t => {
    const fixture = await createSplitCatalogFixture();
    t.after(() => rm(fixture.root, { recursive: true, force: true }));
    const storageEntry = createEntry({
        module: "storage",
        key: "storage/src/snapshot#OtherModels",
        declaration: "OtherModels",
        identity: "storage.snapshot.sidecar",
        outputDirectory: "generated/storage",
        artifactPrefix: "storage-snapshot",
    });
    await writeIndex(fixture.root, {
        ...fixture.index,
        modules: ["storage", "web-contracts"],
        boundaries: [{
            boundary: "durable",
            section: "边界入口",
            entry: "Storage files",
            sourcePaths: [],
            catalogKeys: [storageEntry.key],
        }],
        dynamicCompositions: [{
            key: "storage#composition",
            entryPoint: "src/snapshot.ts#openSnapshot",
            components: ["OtherModels"],
            componentKeys: [storageEntry.key],
            conditions: [{ condition: "读取", effect: "校验", sources: [] }],
            generation: "runtime",
        }],
    });
    await writeFragment(fixture.root, "storage", { module: "storage", entries: [storageEntry] });

    const catalog = await loadContractCatalog({ repositoryRoot: fixture.root });
    assert.deepEqual(catalog.entries.map(entry => entry.key), [storageEntry.key, createEntry().key]);

    await writeFragment(fixture.root, "storage", {
        module: "storage",
        entries: [{ ...storageEntry, key: createEntry().key }],
    });
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Duplicate Catalog key/,
    );

    await writeFragment(fixture.root, "storage", {
        module: "storage",
        entries: [{ ...storageEntry, protocol: createEntry().protocol }],
    });
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Duplicate enabled contract identity and version/,
    );

    await writeFragment(fixture.root, "storage", {
        module: "storage",
        entries: [{
            ...storageEntry,
            generation: { ...storageEntry.generation, outputDirectory: "generated", artifacts: createEntry().generation.artifacts },
        }],
    });
    await assert.rejects(
        loadContractCatalog({ repositoryRoot: fixture.root }),
        /Duplicate contract artifact path/,
    );
});

test("catalog publishes no partial result and generates no artifact on failure", async t => {
    const fixture = await createGenerationFixture();
    t.after(() => rm(fixture.root, { recursive: true, force: true }));

    const fragmentPath = path.join(fixture.root, "contracts/catalog/samples.json");

    await writeFile(fragmentPath, "{ not json");
    await assert.rejects(
        generateContractArtifacts({ repositoryRoot: fixture.root }),
        /Catalog file is not valid JSON/,
    );
    assert.deepEqual(await listGeneratedFiles(fixture.root), []);

    await writeFragment(fixture.root, "samples", {
        module: "samples",
        entries: [fixture.entries[0], { ...fixture.entries[1], key: fixture.entries[0].key }],
    });
    await assert.rejects(
        generateContractArtifacts({ repositoryRoot: fixture.root }),
        /Duplicate Catalog key/,
    );
    assert.deepEqual(await listGeneratedFiles(fixture.root), []);

    await writeFragment(fixture.root, "samples", { module: "samples", entries: fixture.entries });
    await assert.rejects(
        generateContractArtifacts({ repositoryRoot: fixture.root }),
        /non-negative integer/,
    );
    assert.deepEqual(await listGeneratedFiles(fixture.root), []);
});

async function createCatalogFixture() {
    const root = await mkdtemp(path.join(tmpdir(), "lazygoal-contract-catalog-"));
    const sourcePath = path.join(root, "src/provider-settings.ts");
    await mkdir(path.dirname(sourcePath), { recursive: true });
    await writeFile(sourcePath, "export interface BrowserProviderModels { ok: true; }\n");
    await mkdir(path.join(root, "generated"), { recursive: true });
    const catalog = {
        schemaVersion: 1,
        boundaries: [],
        dynamicCompositions: [],
        entries: [createEntry()],
    };
    return { root, catalog };
}

async function createSplitCatalogFixture() {
    const root = await mkdtemp(path.join(tmpdir(), "lazygoal-contract-catalog-split-"));
    const sourcePath = path.join(root, "src/provider-settings.ts");
    await mkdir(path.dirname(sourcePath), { recursive: true });
    await writeFile(
        sourcePath,
        "export interface BrowserProviderModels { ok: true; }\nexport interface OtherModels { ok: true; }\n",
    );
    const index = {
        schemaVersion: 1,
        boundaries: [],
        dynamicCompositions: [],
        modules: ["web-contracts"],
    };
    await writeIndex(root, index);
    await writeFragment(root, "web-contracts", { module: "web-contracts", entries: [createEntry()] });
    return { root, index };
}

async function createGenerationFixture() {
    const root = await mkdtemp(path.join(tmpdir(), "lazygoal-contract-catalog-generation-"));
    const sourcePath = path.join(root, "src/samples.ts");
    await mkdir(path.dirname(sourcePath), { recursive: true });
    await writeFile(sourcePath, [
        "export interface GoodSample {",
        "    /** 名称。",
        "     * @minLength 1",
        "     */",
        "    name: string;",
        "}",
        "",
        "export interface BadSample {",
        "    /** 名称。",
        "     * @minLength -1",
        "     */",
        "    name: string;",
        "}",
        "",
    ].join("\n"));
    await writeFile(path.join(root, "tsconfig.json"), JSON.stringify({
        compilerOptions: { strict: true },
        include: ["src/**/*.ts"],
    }, null, 2));
    const entries = [
        createBindingEntry({ key: "samples/src/samples#GoodSample", declaration: "GoodSample", identity: "sample.good" }),
        createBindingEntry({ key: "samples/src/samples#BadSample", declaration: "BadSample", identity: "sample.bad" }),
    ];
    await writeIndex(root, {
        schemaVersion: 1,
        boundaries: [],
        dynamicCompositions: [],
        modules: ["samples"],
    });
    await writeFragment(root, "samples", { module: "samples", entries });
    return { root, entries };
}

async function writeIndex(root, index) {
    await mkdir(path.join(root, "contracts"), { recursive: true });
    await writeFile(path.join(root, "contracts/catalog.json"), JSON.stringify(index, null, 2));
}

async function writeFragment(root, module, fragment) {
    await mkdir(path.join(root, "contracts/catalog"), { recursive: true });
    await writeFile(path.join(root, "contracts/catalog", `${module}.json`), JSON.stringify(fragment, null, 2));
}

async function listGeneratedFiles(root) {
    const collected = [];
    async function walk(directory) {
        let items;
        try {
            items = await readdir(directory, { withFileTypes: true });
        } catch {
            return;
        }
        for (const item of items) {
            const absolutePath = path.join(directory, item.name);
            if (item.isDirectory()) {
                await walk(absolutePath);
                continue;
            }
            collected.push(path.relative(root, absolutePath));
        }
    }
    await walk(path.join(root, "generated"));
    return collected.sort();
}

function createEntry({
    module = "web-contracts",
    key = "web-contracts/src/provider-settings#BrowserProviderModels",
    declaration = "BrowserProviderModels",
    identity = "web.providers.models.success",
    outputDirectory = "generated",
    artifactPrefix = "provider-models",
} = {}) {
    return {
        key,
        declaration,
        source: { path: "src/provider-settings.ts", line: 1 },
        owner: "@lazygoal/web-contracts",
        module,
        boundary: "web",
        section: "test",
        definition: "原生 TS",
        definitionKind: "native-ts",
        relations: [],
        consumers: [],
        protocol: {
            identity: { state: "declared", value: identity },
            version: { state: "declared", value: 1 },
        },
        generation: {
            state: "enabled",
            detail: "test",
            strategy: "typescript-json-schema",
            rootType: declaration,
            declaredTypes: [declaration],
            outputDirectory,
            artifacts: {
                schemaModule: `${artifactPrefix}-schema.ts`,
                validator: `${artifactPrefix}-validator.mjs`,
                validatorTypes: `${artifactPrefix}-validator.d.mts`,
                manifest: `${artifactPrefix}-manifest.json`,
                reader: `${artifactPrefix}-reader.ts`,
            },
            reader: {
                module: "../contract-reader",
                dataType: declaration,
                dataTypeModule: "../types",
                functionName: "readBrowserProviderModels",
                diagnosticType: "BrowserProviderModelsUnknownFieldDiagnostic",
                resultType: "BrowserProviderModelsReadResult",
                names: {
                    schema: "browserProviderModelsSchema",
                    metadata: "browserProviderModelsMetadata",
                    validator: "validateBrowserProviderModels",
                },
            },
        },
        validation: { state: "runtime-schema", detail: "test" },
        role: "boundary-root",
    };
}

function createBindingEntry({ key, declaration, identity }) {
    const slug = declaration.replace(/[^A-Za-z0-9]/g, "-").toLowerCase();
    return {
        key,
        declaration,
        source: { path: "src/samples.ts", line: 1 },
        owner: "@lazygoal/contract-binding",
        module: "samples",
        boundary: "test",
        section: "isolated sample",
        definition: "原生 TS",
        definitionKind: "native-ts",
        relations: [],
        consumers: [],
        protocol: {
            identity: { state: "declared", value: identity },
            version: { state: "declared", value: 1 },
        },
        generation: {
            state: "enabled",
            detail: "isolated binding sample",
            strategy: "typescript-binding",
            rootType: declaration,
            declaredTypes: [declaration],
            outputDirectory: `generated/${slug}`,
            artifacts: {
                schemaModule: "schema.ts",
                validator: "validator.mjs",
                validatorTypes: "validator.d.mts",
                manifest: "manifest.json",
                binding: "binding.ts",
            },
            binding: {
                module: "../../src/index.ts",
                dataType: declaration,
                dataTypeModule: "../../src/samples.ts",
                exportName: `${declaration.charAt(0).toLowerCase()}${declaration.slice(1)}Binding`,
                names: {
                    schema: `${declaration.charAt(0).toLowerCase()}${declaration.slice(1)}Schema`,
                    metadata: `${declaration.charAt(0).toLowerCase()}${declaration.slice(1)}Metadata`,
                    validator: `validate${declaration}`,
                },
            },
        },
        validation: { state: "runtime-schema", detail: "generated binding" },
        role: "boundary-root",
    };
}
