#!/usr/bin/env node

import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const defaultRepositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const defaultCatalogPath = "contracts/catalog.json";
const fragmentDirectoryName = "catalog";
const moduleNamePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const definitionKinds = new Set(["native-ts", "derived", "external", "dynamic", "other"]);
const generationStates = new Set(["enabled", "none", "runtime", "external", "dynamic", "unknown"]);
const validationStates = new Set([
    "runtime-guard",
    "runtime-schema",
    "zod",
    "hand-written",
    "sdk",
    "types-only",
    "generated-reader",
    "not-declared",
    "unknown",
]);
const protocolStates = new Set(["declared", "undeclared", "not-applicable", "unknown"]);
const roles = new Set(["boundary-root", "referenced"]);
const supportedStrategies = new Set(["typescript-json-schema", "typescript-binding"]);

/**
 * Catalog 结构或内部一致性错误。
 *
 * @remarks
 * 错误消息只描述失败类别、内部键和有界路径，不复制源码内容。
 */
export class ContractCatalogError extends Error {
    /**
     * @param message - 可供命令行展示的稳定错误描述。
     */
    constructor(message) {
        super(message);
        this.name = "ContractCatalogError";
    }
}

/**
 * 读取并校验构建期契约 Catalog。
 *
 * @remarks
 * 总入口只保存版本、边界入口、动态组合与模块清单；登记项按 `module` 存放在总入口同目录的
 * `catalog/<module>.json` 片段中。每次调用重新读取全部片段，汇总后执行一次全局校验，
 * 任一环节失败都不会返回部分结果。
 *
 * @param options - 仓库根目录、Catalog 总入口相对路径及来源校验开关。
 * @returns 已通过结构与来源校验的 Catalog，登记项按 `modules` 顺序汇总。
 * @throws 总入口或片段不可读、JSON 无效、清单与片段不一致，或登记无效时抛出 {@link ContractCatalogError}。
 *
 * @example
 * ```ts
 * const catalog = await loadContractCatalog();
 * ```
 */
export async function loadContractCatalog({
    repositoryRoot = defaultRepositoryRoot,
    catalogPath = defaultCatalogPath,
    validateSources = true,
} = {}) {
    const absoluteRoot = path.resolve(repositoryRoot);
    const absoluteCatalogPath = path.resolve(absoluteRoot, catalogPath);
    if (!isInside(absoluteRoot, absoluteCatalogPath)) {
        throw new ContractCatalogError(`Catalog path escapes the repository: ${catalogPath}`);
    }
    const index = await readCatalogJson(absoluteCatalogPath, catalogPath);
    validateCatalogIndex(index);
    const entries = await loadCatalogFragments(index, {
        catalogPath,
        absoluteCatalogPath,
    });
    const catalog = {
        schemaVersion: index.schemaVersion,
        boundaries: index.boundaries,
        dynamicCompositions: index.dynamicCompositions,
        entries,
    };
    await validateContractCatalog(catalog, { repositoryRoot: absoluteRoot, validateSources });
    return catalog;
}

async function readCatalogJson(absolutePath, relativePath) {
    let text;
    try {
        text = await readFile(absolutePath, "utf8");
    } catch {
        throw new ContractCatalogError(`Catalog file is missing: ${relativePath}`);
    }
    try {
        return JSON.parse(text);
    } catch {
        throw new ContractCatalogError(`Catalog file is not valid JSON: ${relativePath}`);
    }
}

function validateCatalogIndex(index) {
    if (!isRecord(index)) throw new ContractCatalogError("Catalog index must be an object");
    if (index.schemaVersion !== 1) {
        throw new ContractCatalogError(`Unsupported Catalog schemaVersion: ${String(index.schemaVersion)}`);
    }
    if ("entries" in index) {
        throw new ContractCatalogError("Catalog index must not inline entries; register them in catalog/<module>.json");
    }
    if (!Array.isArray(index.boundaries)) throw new ContractCatalogError("Catalog boundaries must be an array");
    if (!Array.isArray(index.dynamicCompositions)) throw new ContractCatalogError("Catalog dynamicCompositions must be an array");
    if (!Array.isArray(index.modules)) throw new ContractCatalogError("Catalog modules must be an array");
    const modules = new Set();
    for (const module of index.modules) {
        if (typeof module !== "string" || !moduleNamePattern.test(module)) {
            throw new ContractCatalogError(`Invalid Catalog module name: ${String(module)}`);
        }
        if (modules.has(module)) throw new ContractCatalogError(`Duplicate Catalog module: ${module}`);
        modules.add(module);
    }
}

async function loadCatalogFragments(index, { catalogPath, absoluteCatalogPath }) {
    const absoluteDirectory = path.join(path.dirname(absoluteCatalogPath), fragmentDirectoryName);
    const relativeDirectory = path.posix.join(path.posix.dirname(catalogPath), fragmentDirectoryName);
    let fileNames;
    try {
        fileNames = await readdir(absoluteDirectory);
    } catch {
        throw new ContractCatalogError(`Catalog fragment directory is missing: ${relativeDirectory}`);
    }
    const listed = new Set(index.modules);
    for (const fileName of [...fileNames].sort()) {
        if (!fileName.endsWith(".json")) continue;
        const module = fileName.slice(0, -".json".length);
        if (!listed.has(module)) {
            throw new ContractCatalogError(
                `Catalog fragment is not listed in modules: ${path.posix.join(relativeDirectory, fileName)}`,
            );
        }
    }
    const entries = [];
    for (const module of index.modules) {
        const relativePath = path.posix.join(relativeDirectory, `${module}.json`);
        const absolutePath = path.join(absoluteDirectory, `${module}.json`);
        try {
            await access(absolutePath);
        } catch {
            throw new ContractCatalogError(`Catalog module has no fragment file: ${relativePath}`);
        }
        const fragment = await readCatalogJson(absolutePath, relativePath);
        if (!isRecord(fragment)) throw new ContractCatalogError(`Catalog fragment must be an object: ${relativePath}`);
        if (fragment.module !== module) {
            throw new ContractCatalogError(`Catalog fragment module must be ${module}: ${relativePath}`);
        }
        if (!Array.isArray(fragment.entries)) {
            throw new ContractCatalogError(`Catalog fragment entries must be an array: ${relativePath}`);
        }
        if (fragment.entries.length === 0) {
            throw new ContractCatalogError(`Catalog fragment must register at least one entry: ${relativePath}`);
        }
        for (const entry of fragment.entries) {
            if (!isRecord(entry)) throw new ContractCatalogError(`Catalog fragment entry must be an object: ${relativePath}`);
            if (entry.module !== module) {
                throw new ContractCatalogError(
                    `Catalog fragment holds an entry for another module: ${relativePath} -> ${String(entry.key)}`,
                );
            }
            entries.push(entry);
        }
    }
    return entries;
}

/**
 * 校验 Catalog 的结构、来源和生成登记冲突。
 *
 * @param catalog - 尚未信任的 Catalog 数据。
 * @param options - 仓库根目录及是否读取来源文件。
 * @returns 校验完成后的原对象。
 * @throws Catalog 不符合当前版本或存在重复、缺失、冲突登记时抛出 {@link ContractCatalogError}。
 *
 * @example
 * ```ts
 * await validateContractCatalog(catalog, { repositoryRoot: process.cwd() });
 * ```
 */
export async function validateContractCatalog(catalog, { repositoryRoot = defaultRepositoryRoot, validateSources = true } = {}) {
    const root = path.resolve(repositoryRoot);
    if (!isRecord(catalog)) throw new ContractCatalogError("Catalog root must be an object");
    if (catalog.schemaVersion !== 1) {
        throw new ContractCatalogError(`Unsupported Catalog schemaVersion: ${String(catalog.schemaVersion)}`);
    }
    if (!Array.isArray(catalog.entries)) throw new ContractCatalogError("Catalog entries must be an array");
    if (!Array.isArray(catalog.boundaries)) throw new ContractCatalogError("Catalog boundaries must be an array");
    if (!Array.isArray(catalog.dynamicCompositions)) throw new ContractCatalogError("Catalog dynamicCompositions must be an array");

    const keys = new Set();
    const sourceCache = new Map();
    const enabledIdentities = new Map();
    const artifactPaths = new Map();

    for (const entry of catalog.entries) {
        validateEntryShape(entry);
        if (keys.has(entry.key)) throw new ContractCatalogError(`Duplicate Catalog key: ${entry.key}`);
        keys.add(entry.key);
        await validateEntrySource(entry, { root, validateSources, sourceCache });
        if (entry.generation.state !== "enabled") {
            throw new ContractCatalogError(`Catalog only registers generated boundary roots: ${entry.key}`);
        }
        validateEnabledGeneration(entry);
        const identity = `${String(entry.protocol.identity.value)}:${String(entry.protocol.version.value)}`;
        if (enabledIdentities.has(identity)) {
            throw new ContractCatalogError(
                `Duplicate enabled contract identity and version: ${identity} (${enabledIdentities.get(identity)}, ${entry.key})`,
            );
        }
        enabledIdentities.set(identity, entry.key);
        for (const artifactPath of contractArtifactPaths(entry)) {
            if (artifactPaths.has(artifactPath)) {
                throw new ContractCatalogError(
                    `Duplicate contract artifact path: ${artifactPath} (${artifactPaths.get(artifactPath)}, ${entry.key})`,
                );
            }
            artifactPaths.set(artifactPath, entry.key);
        }
    }

    for (const boundary of catalog.boundaries) {
        if (!isRecord(boundary)) throw new ContractCatalogError("Catalog boundary must be an object");
        if (typeof boundary.boundary !== "string" || boundary.boundary.length === 0) {
            throw new ContractCatalogError("Catalog boundary must declare a boundary name");
        }
        if (!Array.isArray(boundary.sourcePaths) || boundary.sourcePaths.some(item => typeof item !== "string")) {
            throw new ContractCatalogError(`Catalog boundary has invalid sourcePaths: ${String(boundary.entry ?? boundary.root)}`);
        }
        if (!Array.isArray(boundary.catalogKeys) || boundary.catalogKeys.some(item => typeof item !== "string")) {
            throw new ContractCatalogError(`Catalog boundary has invalid catalogKeys: ${String(boundary.entry ?? boundary.root)}`);
        }
        for (const key of boundary.catalogKeys) {
            if (!keys.has(key)) {
                throw new ContractCatalogError(`Catalog boundary references an unknown key: ${key}`);
            }
        }
    }

    for (const composition of catalog.dynamicCompositions) {
        validateDynamicComposition(composition, keys);
    }

    return catalog;
}

/**
 * 按内部键、声明名、来源、模块、协议身份或消费者查询登记项。
 *
 * @param catalog - 已校验的 Catalog。
 * @param query - 大小写不敏感的子串查询。
 * @returns 命中的登记项，按内部键排序；空查询返回空数组。
 *
 * @example
 * ```ts
 * const entries = queryContractCatalog(catalog, "web.providers.models.success");
 * ```
 */
export function queryContractCatalog(catalog, query) {
    const normalized = query.trim().toLowerCase();
    if (normalized.length === 0) return [];
    return catalog.entries
        .filter(entry => {
            const protocol = [
                entry.protocol.identity.state === "declared" ? String(entry.protocol.identity.value) : "",
                entry.protocol.version.state === "declared" ? String(entry.protocol.version.value) : "",
            ].join(" ");
            const haystack = [
                entry.key,
                entry.declaration,
                entry.source.path,
                entry.owner,
                entry.module,
                entry.boundary,
                entry.definition,
                entry.generation.detail,
                protocol,
                ...entry.consumers,
                ...entry.relations.map(relation => relation.name),
            ].join("\n").toLowerCase();
            return haystack.includes(normalized);
        })
        .sort((left, right) => left.key.localeCompare(right.key));
}

/**
 * 同时查询声明登记项、边界入口和动态组合入口。
 *
 * @param catalog - 已校验的 Catalog。
 * @param query - 大小写不敏感的子串查询。
 * @returns 三类命中结果；未命中类别返回空数组。
 *
 * @example
 * ```ts
 * const result = queryContractCatalogIndex(catalog, "createModelOutputContractBundle");
 * ```
 */
export function queryContractCatalogIndex(catalog, query) {
    const normalized = query.trim().toLowerCase();
    if (normalized.length === 0) {
        return { entries: [], boundaries: [], dynamicCompositions: [] };
    }
    const matches = text => text.toLowerCase().includes(normalized);
    return {
        entries: queryContractCatalog(catalog, query),
        boundaries: catalog.boundaries.filter(boundary => matches([
            boundary.boundary,
            boundary.entry ?? "",
            boundary.root ?? "",
            boundary.direction ?? "",
            boundary.owner ?? "",
            boundary.contracts ?? "",
            boundary.sources ?? "",
            boundary.protocol ?? "",
            boundary.consumers ?? "",
            ...boundary.sourcePaths,
            ...boundary.catalogKeys,
        ].join("\n"))),
        dynamicCompositions: catalog.dynamicCompositions.filter(composition => matches([
            composition.key,
            composition.entryPoint,
            composition.detail ?? "",
            ...composition.components,
            ...composition.componentKeys,
            ...composition.conditions.flatMap(condition => [
                condition.condition,
                condition.effect,
                ...condition.sources,
            ]),
        ].join("\n"))),
    };
}

/**
 * 返回全部显式启用生成的登记项。
 *
 * @param catalog - 已校验的 Catalog。
 * @returns 启用项；未启用时返回空数组。
 *
 * @example
 * ```ts
 * const enabled = collectEnabledContractEntries(catalog);
 * ```
 */
export function collectEnabledContractEntries(catalog) {
    return catalog.entries.filter(entry => entry.generation.state === "enabled");
}

/**
 * 计算启用项声明的全部制品仓库相对路径。
 *
 * @param entry - 已通过启用的生成登记校验。
 * @returns 去重后的仓库相对路径。
 *
 * @example
 * ```ts
 * const paths = contractArtifactPaths(enabled[0]);
 * ```
 */
export function contractArtifactPaths(entry) {
    const names = Object.values(entry.generation.artifacts);
    return [...new Set(names.map(name => path.posix.join(entry.generation.outputDirectory, name)))];
}

function validateEntryShape(entry) {
    if (!isRecord(entry)) throw new ContractCatalogError("Catalog entry must be an object");
    if (typeof entry.key !== "string" || entry.key.length === 0) throw new ContractCatalogError("Catalog entry key must be a non-empty string");
    if (typeof entry.declaration !== "string" || entry.declaration.length === 0) {
        throw new ContractCatalogError(`Catalog entry declaration must be a non-empty string: ${entry.key}`);
    }
    if (!isRecord(entry.source) || typeof entry.source.path !== "string" || entry.source.path.length === 0) {
        throw new ContractCatalogError(`Catalog entry source path is missing: ${entry.key}`);
    }
    if (entry.source.line !== null && (!Number.isInteger(entry.source.line) || entry.source.line <= 0)) {
        throw new ContractCatalogError(`Catalog entry source line is invalid: ${entry.key}`);
    }

    for (const field of ["owner", "module", "boundary", "definition", "section", "role"]) {
        if (typeof entry[field] !== "string" || entry[field].length === 0) {
            throw new ContractCatalogError(`Catalog entry ${field} must be a non-empty string: ${entry.key}`);
        }
    }
    if (!definitionKinds.has(entry.definitionKind)) throw new ContractCatalogError(`Invalid Catalog definition kind: ${entry.key}`);
    if (!roles.has(entry.role)) throw new ContractCatalogError(`Invalid Catalog role: ${entry.key}`);
    if (!Array.isArray(entry.consumers) || entry.consumers.some(item => typeof item !== "string")) {
        throw new ContractCatalogError(`Catalog entry consumers must be strings: ${entry.key}`);
    }
    if (!Array.isArray(entry.relations)) throw new ContractCatalogError(`Catalog entry relations must be an array: ${entry.key}`);
    if (!isRecord(entry.protocol)) throw new ContractCatalogError(`Catalog entry protocol is missing: ${entry.key}`);
    for (const field of ["identity", "version"]) {
        const value = entry.protocol[field];
        if (!isRecord(value) || !protocolStates.has(value.state)) {
            throw new ContractCatalogError(`Catalog entry protocol ${field} is invalid: ${entry.key}`);
        }
        if (value.state === "declared" && (value.value === undefined || value.value === null || value.value === "")) {
            throw new ContractCatalogError(`Catalog entry protocol ${field} declared without a value: ${entry.key}`);
        }
    }
    if (!isRecord(entry.generation) || !generationStates.has(entry.generation.state)) {
        throw new ContractCatalogError(`Catalog entry generation state is invalid: ${entry.key}`);
    }
    if (typeof entry.generation.detail !== "string") {
        throw new ContractCatalogError(`Catalog entry generation detail must be a string: ${entry.key}`);
    }
    if (!isRecord(entry.validation) || !validationStates.has(entry.validation.state)) {
        throw new ContractCatalogError(`Catalog entry validation state is invalid: ${entry.key}`);
    }
}

async function validateEntrySource(entry, { root, validateSources, sourceCache }) {
    if (!validateSources) return;
    await assertDeclarationAt(entry, entry.source.path, { root, sourceCache });
}

async function assertDeclarationAt(entry, relativePath, { root, sourceCache }) {
    const absolutePath = path.resolve(root, relativePath);
    if (!isInside(root, absolutePath)) {
        throw new ContractCatalogError(`Catalog source escapes the repository: ${entry.key} -> ${relativePath}`);
    }
    let text = sourceCache.get(absolutePath);
    if (text === undefined) {
        try {
            text = await readFile(absolutePath, "utf8");
        } catch {
            throw new ContractCatalogError(`Catalog source is missing: ${entry.key} -> ${relativePath}`);
        }
        sourceCache.set(absolutePath, text);
    }
    const escaped = entry.declaration.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`\\b${escaped}\\b`).test(text)) {
        throw new ContractCatalogError(`Catalog declaration is missing at its source: ${entry.key} -> ${relativePath}`);
    }
}

function validateEnabledGeneration(entry) {
    if (entry.definitionKind !== "native-ts") {
        throw new ContractCatalogError(
            `Enabled generation requires a native TypeScript contract, got ${entry.definitionKind}: ${entry.key}`,
        );
    }
    if (entry.protocol.identity.state !== "declared" || entry.protocol.version.state !== "declared") {
        throw new ContractCatalogError(`Enabled generation requires a declared protocol identity and version: ${entry.key}`);
    }
    if (!supportedStrategies.has(entry.generation.strategy)) {
        throw new ContractCatalogError(`Unsupported generation strategy: ${String(entry.generation.strategy)} (${entry.key})`);
    }
    if (typeof entry.generation.rootType !== "string" || entry.generation.rootType.length === 0) {
        throw new ContractCatalogError(`Enabled generation requires a rootType: ${entry.key}`);
    }
    if (!Array.isArray(entry.generation.declaredTypes) || entry.generation.declaredTypes.length === 0) {
        throw new ContractCatalogError(`Enabled generation requires declaredTypes: ${entry.key}`);
    }
    if (!entry.generation.declaredTypes.includes(entry.generation.rootType)) {
        throw new ContractCatalogError(`Enabled generation rootType must be included in declaredTypes: ${entry.key}`);
    }
    if (typeof entry.generation.outputDirectory !== "string" || entry.generation.outputDirectory.length === 0) {
        throw new ContractCatalogError(`Enabled generation requires an outputDirectory: ${entry.key}`);
    }
    if (path.isAbsolute(entry.generation.outputDirectory) || entry.generation.outputDirectory.split("/").includes("..")) {
        throw new ContractCatalogError(`Enabled generation outputDirectory must be repository-relative: ${entry.key}`);
    }
    if (!isRecord(entry.generation.artifacts) || Object.keys(entry.generation.artifacts).length === 0) {
        throw new ContractCatalogError(`Enabled generation requires artifact names: ${entry.key}`);
    }
    for (const [name, artifact] of Object.entries(entry.generation.artifacts)) {
        if (typeof artifact !== "string" || artifact.length === 0 || path.isAbsolute(artifact) || artifact.split("/").includes("..")) {
            throw new ContractCatalogError(`Invalid artifact name ${name}: ${entry.key}`);
        }
    }
    if (entry.generation.strategy === "typescript-json-schema") {
        validateReaderBinding(entry);
    } else {
        validateGeneratedBinding(entry);
    }
    if (!/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(String(entry.protocol.identity.value))) {
        throw new ContractCatalogError(`Enabled generation identity is not a stable protocol identity: ${entry.key}`);
    }
    if (!Number.isInteger(entry.protocol.version.value) || entry.protocol.version.value <= 0) {
        throw new ContractCatalogError(`Enabled generation version must be a positive integer: ${entry.key}`);
    }
}

function validateReaderBinding(entry) {
    for (const field of ["schemaModule", "validator", "validatorTypes", "manifest", "reader"]) {
        if (typeof entry.generation.artifacts[field] !== "string" || entry.generation.artifacts[field].length === 0) {
            throw new ContractCatalogError(`Enabled generation artifact ${field} is missing: ${entry.key}`);
        }
    }
    if (!isRecord(entry.generation.reader)) {
        throw new ContractCatalogError(`Enabled generation requires reader binding metadata: ${entry.key}`);
    }
    for (const field of ["module", "dataType", "dataTypeModule", "functionName", "diagnosticType", "resultType"]) {
        if (typeof entry.generation.reader[field] !== "string" || entry.generation.reader[field].length === 0) {
            throw new ContractCatalogError(`Enabled generation reader ${field} is missing: ${entry.key}`);
        }
    }
    validateGeneratedNames(entry, entry.generation.reader.names, "reader");
}

function validateGeneratedBinding(entry) {
    for (const field of ["schemaModule", "validator", "validatorTypes", "manifest", "binding"]) {
        if (typeof entry.generation.artifacts[field] !== "string" || entry.generation.artifacts[field].length === 0) {
            throw new ContractCatalogError(`Enabled generation artifact ${field} is missing: ${entry.key}`);
        }
    }
    if (!isRecord(entry.generation.binding)) {
        throw new ContractCatalogError(`Enabled generation requires binding metadata: ${entry.key}`);
    }
    for (const field of ["module", "dataType", "dataTypeModule", "exportName"]) {
        if (typeof entry.generation.binding[field] !== "string" || entry.generation.binding[field].length === 0) {
            throw new ContractCatalogError(`Enabled generation binding ${field} is missing: ${entry.key}`);
        }
    }
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(entry.generation.binding.exportName)) {
        throw new ContractCatalogError(`Enabled generation binding exportName is invalid: ${entry.key}`);
    }
    validateGeneratedNames(entry, entry.generation.binding.names, "binding");
}

function validateGeneratedNames(entry, names, label) {
    if (!isRecord(names)) {
        throw new ContractCatalogError(`Enabled generation ${label} names are missing: ${entry.key}`);
    }
    for (const field of ["schema", "metadata", "validator"]) {
        const value = names[field];
        if (typeof value !== "string" || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(value)) {
            throw new ContractCatalogError(`Enabled generation ${label} name ${field} is invalid: ${entry.key}`);
        }
    }
}

function validateDynamicComposition(composition, keys) {
    if (!isRecord(composition)) throw new ContractCatalogError("Catalog dynamic composition must be an object");
    if (typeof composition.key !== "string" || composition.key.length === 0) {
        throw new ContractCatalogError("Catalog dynamic composition key must be a non-empty string");
    }
    if (typeof composition.entryPoint !== "string" || composition.entryPoint.length === 0) {
        throw new ContractCatalogError(`Catalog dynamic composition entryPoint is missing: ${composition.key}`);
    }
    if (!Array.isArray(composition.components) || composition.components.some(item => typeof item !== "string")) {
        throw new ContractCatalogError(`Catalog dynamic composition components are invalid: ${composition.key}`);
    }
    if (!Array.isArray(composition.conditions) || composition.conditions.length === 0) {
        throw new ContractCatalogError(`Catalog dynamic composition conditions are missing: ${composition.key}`);
    }
    for (const condition of composition.conditions) {
        if (!isRecord(condition) || typeof condition.condition !== "string" || typeof condition.effect !== "string") {
            throw new ContractCatalogError(`Catalog dynamic composition condition is invalid: ${composition.key}`);
        }
        if (!Array.isArray(condition.sources) || condition.sources.some(item => typeof item !== "string")) {
            throw new ContractCatalogError(`Catalog dynamic composition condition sources are invalid: ${composition.key}`);
        }
    }
    for (const key of composition.componentKeys ?? []) {
        if (!keys.has(key)) {
            throw new ContractCatalogError(`Catalog dynamic composition references an unknown key: ${key}`);
        }
    }
}

function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isInside(root, candidate) {
    const relative = path.relative(root, candidate);
    return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function summarize(entry) {
    return {
        key: entry.key,
        declaration: entry.declaration,
        source: entry.source.path,
        line: entry.source.line,
        owner: entry.owner,
        module: entry.module,
        boundary: entry.boundary,
        definition: entry.definition,
        definitionKind: entry.definitionKind,
        protocol: entry.protocol,
        generation: {
            state: entry.generation.state,
            detail: entry.generation.detail,
            ...(entry.generation.state === "enabled" ? {
                strategy: entry.generation.strategy,
                outputDirectory: entry.generation.outputDirectory,
                artifacts: entry.generation.artifacts,
            } : {}),
        },
        validation: entry.validation,
        role: entry.role,
        consumers: entry.consumers,
        ...(entry.consumerNote === undefined ? {} : { consumerNote: entry.consumerNote }),
    };
}

async function run() {
    const args = process.argv.slice(2);
    if (args.length !== 2 || args[0] !== "query") {
        console.error("Usage: node scripts/contract-catalog.mjs query <key|declaration|source|protocol|module|composition>");
        process.exitCode = 2;
        return;
    }
    try {
        const catalog = await loadContractCatalog();
        const matches = queryContractCatalogIndex(catalog, args[1]);
        if (matches.entries.length === 0 && matches.boundaries.length === 0 && matches.dynamicCompositions.length === 0) {
            console.error(`No Catalog entry matches: ${args[1]}`);
            process.exitCode = 1;
            return;
        }
        console.log(JSON.stringify({
            entries: matches.entries.map(summarize),
            boundaries: matches.boundaries,
            dynamicCompositions: matches.dynamicCompositions,
        }, null, 2));
    } catch (error) {
        console.error(error instanceof Error ? error.message : String(error));
        process.exitCode = 1;
    }
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await run();
}
