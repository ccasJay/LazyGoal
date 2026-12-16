import type { Dirent } from "node:fs";
import { lstat, opendir, readdir, readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { Hono } from "hono";
import { withVerifiedWorkspaceEntry, WorkspaceEntryError } from "../../../sandbox/src/index";
import { GoalFileError, protectedFilePath, readBoundedGoalText, readGoalText, type BoundGoalFileRoot } from "../goal-file-reader";
import { resolveGoalFileScope, type GoalFileRoot } from "../browser-goal-files";

import type {
    BrowserArchitectureComponent,
    BrowserArchitectureDependency,
    BrowserArchitectureFile,
    BrowserArchitectureGraph,
    BrowserArchitectureMetricsRefreshStatus,
    BrowserArchitectureReferencePreview,
    BrowserArchitectureSourceRevision,
} from "../../../web-contracts/src/index";
import { browserArchitectureMetricsRefreshRequestBinding } from "../../../web-contracts/src/index";
import type { GoalStore } from "../../../runtime/src/index";

import {
    APP_DEPENDENCY_RULE,
    PACKAGE_DEPENDENCY_RULE,
    isAppDependencyAllowed,
    isPackageDependencyAllowed,
    readArchitectureRules,
    type ArchitectureRulesReadResult,
} from "./architecture-rules.mjs";
import { extractModuleAnalysis, extractModuleReferences, extractTauriInvocations } from "./module-specifiers.mjs";
import { isCollectableScope, type CrapRefreshResult } from "./crap-refresh";
import { attachArchitectureQuality } from "./architecture-quality";
import { reviewArchitectureProposal, type ReviewedProposal } from "./architecture-proposal";
import { buildRustModuleTree, indexRustModules, resolveRustModuleFile, resolveRustUsePath } from "./rust-modules";
import type { RustLibraryCrate, RustModuleRecord, RustModuleRoot, RustModuleTree } from "./rust-modules";
import { readRustPackageInfo, type RustPackageInfo } from "./cargo-manifest";
import {
    extractRustModuleDeclarations,
    extractRustPublicFunctions,
    extractRustTraitImplementations,
    extractRustTraitNames,
    extractRustUseDeclarations,
    extractTauriCommandNames,
} from "./rust-source";
import type { RustTraitImplementation, RustUseDeclaration } from "./rust-source";
import { hashSource } from "./source-fingerprint";
import { attachFunctionAnchors } from "./function-anchors";
import {
    ArchviewerConfigError,
    resolveWorkspaceComponents,
    type ArchitectureDirectories,
    type ArchviewerLanguage,
    type DiscoveredComponent,
} from "./workspace-sources";

const REFERENCE_CONTEXT_LINES = 3;
const EVIDENCE_FILE_LIMIT = 5_000;
const EVIDENCE_ENTRY_LIMIT = 30_000;
const EVIDENCE_SOURCE_BYTES_LIMIT = 1024 * 1024;
const EVIDENCE_BYTES_LIMIT = 24 * 1024 * 1024;

class ArchitectureScanLimit extends GoalFileError {
    constructor() { super("architecture_scan_limit", 413); }
}

/** 已授权的单个源码超限；相对路径仅可在重新确认同一项目／执行根后返回。 */
export class ArchitectureSourceTooLarge extends GoalFileError {
    constructor(readonly relativePath: string) { super("architecture_source_too_large", 413); }
}

/**
 * 已由宿主确认的物理工作区与当前消费者的证据隔离身份。
 * @example
 * const scope: ArchitectureEvidenceScope = { root: boundRoot, binding: projectGoalIdentity, signal };
 */
export interface ArchitectureEvidenceScope {
    /** 已获授权的执行根；读取每个文件仍复核节点和路径。 */
    readonly root: BoundGoalFileRoot;
    /** 由宿主提供的项目、Goal 与执行根绑定；不暴露给模型或界面。 */
    readonly binding: string;
    /** 上层取消时停止后续枚举或读取。 */
    readonly signal?: AbortSignal;
}

interface WorkspaceSourceIndex {
    readonly root: string;
    readonly components: readonly DiscoveredComponent[];
    readonly files: readonly BrowserArchitectureFile[];
    readonly absolutePathByFile: ReadonlyMap<string, string>;
    readonly languageByFile: ReadonlyMap<string, ArchviewerLanguage>;
    readonly readSource: (file: string) => Promise<string>;
    readonly stamp: (file: string) => Promise<string>;
}

/** 架构扫描读取指标快照所需的工作区数据目录。 */
export interface ArchitectureScanOptions {
    /** 非空时以已授权的根读取和限制扫描，并签发证据版本。 */
    readonly evidenceScope?: ArchitectureEvidenceScope;
    /** 查询模式只计算结构，不读取无关质量报告。 */
    readonly omitQuality?: boolean;
    /** 仅已鉴权的 Goal 级查询提供；签发绑定同一源文件指纹、成员与行号的预览凭据。 */
    readonly signFunction?: (path: string, hash: string, identity: string, line: number) => string | undefined;
    /** 当前工作区的数据目录；省略时仅可读取项目自己的 .metrics 报告。 */
    readonly workspaceDataDirectory?: string;
}

/**
 * 架构路由的快照读取目录与可选采集能力。
 *
 * @remarks
 * `workspaceDataDirectory` 只控制读取已有指标快照；只有明确注入 `refreshMetrics`
 * 时才允许 HTTP 启动采集。省略采集端口时，启动和状态查询都返回
 * `metrics_refresh_unavailable`。
 *
 * @example
 * ```ts
 * createBrowserArchitectureRoutes(workspaceRoot, {
 *     workspaceDataDirectory,
 *     refreshMetrics: (scope) => refreshArchitectureCrap({ workspaceRoot, scope, workspaceDataDirectory }),
 * });
 * ```
 */
export interface ArchitectureRouteOptions extends ArchitectureScanOptions {
    /** 已明确授权的指标采集入口；省略时 HTTP 不启动采集。 */
    readonly refreshMetrics?: (scope: string) => Promise<CrapRefreshResult>;
}

/**
 * 扫描当前工作区中的应用与包，建立组件、源文件归属和相对导入依赖。
 *
 * @remarks
 * 默认发现工作区根 `src/`、`apps/<name>/src` 与 `packages/<name>/src` 下的
 * TypeScript / TSX 生产源文件；工作区根存在 `archviewer.json` 时，配置的
 * `sources` 取代约定发现并成为完整扫描清单：`typescript` 扫描 JavaScript 与
 * TypeScript 源文件（`.ts`、`.tsx`、`.js`、`.jsx`、`.mjs`、`.cjs`），`rust` 扫描
 * `.rs`，两者都跳过 `node_modules`。显式列出的约定根保留原组件身份，其余根与
 * Rust 根以工作区相对路径作为工作区组件。工作区根先规范化为真实路径；符号链接的
 * 源码根入口与源文件不进入索引，因此指向工作区外部的链接不会出现在图中。相对说明符
 * 按源文件目录解析：明确扩展名的引用只匹配同名文件，`.js` / `.jsx` 先匹配同名文件
 * 再回退到 `.ts` / `.tsx`；省略扩展名时依次尝试 TS/TSX、JS/JSX 与目录入口。只有
 * 解析到已扫描文件时才产生依赖；外部包、非相对说明符与工作区外路径被忽略。
 * 同一解析还为每个 TypeScript / JavaScript 文件提取顶层函数、函数型变量、类（含
 * 构造函数与方法）、接口与类型别名的声明名、类别、行号与导出名，以及
 * `export … from` 转导出；两类条目都为空时省略 `members`。
 * TypeScript / JavaScript 源码中来自 `@tauri-apps/api/core` 的 `invoke("命令名")`
 * 调用与已扫描 Rust 文件中唯一的 `#[tauri::command]` 声明按命令名匹配，产生
 * `kind: "tauri-command"` 的文件边；动态命令名、缺少声明或同名声明多处时省略。
 * 每个 Rust 根还从 `lib.rs` / `main.rs` 沿文件级 `mod name;` 声明构建模块树，
 * 产生 `kind: "rust-module"` 的文件边；`name.rs` 与 `name/mod.rs` 同时存在、都
 * 不存在或目标不在索引范围时不产生边。结果按路径排序，同一文件对同一关系只返回
 * 一次。依赖规则只作用于已解析的 `app → package` 与 `package → package` 导入边；
 * 同包引用豁免，Rust 边与 Tauri 边不参与违规判定。规则文件缺失或无效时只返回
 * `ruleStatus`，不产生违规标记。读取或解析失败直接抛错，不返回部分图。
 *
 * @param workspaceRoot - 服务端解析后的工作区绝对路径；读取前规范化为真实路径。
 * @returns 当前工作区的组件、文件归属、成员摘要与文件级依赖。
 * @throws 读取源文件或解析 TypeScript / TSX 失败时抛出异常；`archviewer.json`
 * 无效时抛出 {@link ArchviewerConfigError}。
 * @example
 * ```ts
 * const graph = await scanWorkspaceArchitecture("/path/to/workspace");
 * ```
 */
export async function scanWorkspaceArchitecture(
    workspaceRoot: string,
    options: ArchitectureScanOptions = {},
): Promise<BrowserArchitectureGraph> {
    const evidence = options.evidenceScope;
    if (evidence && workspaceRoot !== evidence.root.path) throw new Error("Architecture root mismatch");
    const readConfig = evidence === undefined ? undefined : (file: string) => readEvidenceConfig(evidence, file);
    const index = await buildWorkspaceSourceIndex(workspaceRoot, evidence, readConfig);
    const rules = await readArchitectureRules(index.root, readConfig);
    const sourceRevision = await sourceRevisionOfIndex(index, readConfig, rules);
    const componentById = new Map(
        index.components.map(({ component }) => [component.id, component]),
    );
    const componentIdByFile = new Map(
        index.files.map((file) => [file.path, file.componentId]),
    );

    const dependencyKeys = new Map<string, BrowserArchitectureDependency>();
    const sourceHashes = new Map<string, string>();
    const sourceByFile = new Map<string, string>();
    const publicFunctionsByFile = new Map<string, BrowserArchitectureFile["publicFunctions"]>();
    const membersByFile = new Map<string, BrowserArchitectureFile["members"]>();
    const traitNamesByFile = new Map<string, ReadonlySet<string>>();
    const useDeclarationsByFile = new Map<string, readonly RustUseDeclaration[]>();
    const rustCommandFiles = new Map<string, string[]>();
    const tauriCalls: { readonly from: string; readonly command: string }[] = [];
    for (const file of index.files) {
        const sourceText = await index.readSource(file.path);
        sourceHashes.set(file.path, hashSource(sourceText));
        sourceByFile.set(file.path, sourceText);
        if (index.languageByFile.get(file.path) === "rust") {
            const commands = new Set(extractTauriCommandNames(sourceText));
            for (const command of commands) {
                const declaringFiles = rustCommandFiles.get(command);
                if (declaringFiles === undefined) rustCommandFiles.set(command, [file.path]);
                else declaringFiles.push(file.path);
            }
            const publicFunctions = extractRustPublicFunctions(sourceText);
            if (publicFunctions.length > 0) {
                publicFunctionsByFile.set(file.path, publicFunctions.map((fn) => ({
                    name: fn.name,
                    line: lineNumberAt(sourceText, fn.start),
                    ...(commands.has(fn.name) ? { tauriCommand: true } : {}),
                })));
            }
            const traitNames = extractRustTraitNames(sourceText);
            if (traitNames.length > 0) traitNamesByFile.set(file.path, new Set(traitNames));
            useDeclarationsByFile.set(file.path, extractRustUseDeclarations(sourceText));
            continue;
        }
        const analysis = extractModuleAnalysis(sourceText, file.path);
        const { declarations, reExports } = analysis.members;
        if (declarations.length > 0 || reExports.length > 0) {
            membersByFile.set(file.path, { declarations, reExports });
        }
        for (const reference of analysis.references) {
            if (!isRelativeSpecifier(reference.specifier)) continue;
            const target = resolveRelativeImport(file.path, reference.specifier, index.absolutePathByFile);
            if (target === undefined) continue;
            const violation = dependencyViolation(
                file.path,
                target,
                componentIdByFile,
                componentById,
                rules,
            );
            const key = `${file.path}\u0000${target}\u0000import`;
            dependencyKeys.set(key, {
                from: file.path,
                to: target,
                ...(violation === undefined ? {} : { violation }),
            });
        }
        for (const invocation of analysis.tauriInvocations) {
            tauriCalls.push({ from: file.path, command: invocation.command });
        }
    }

    for (const call of tauriCalls) {
        const declaringFiles = rustCommandFiles.get(call.command);
        if (declaringFiles === undefined || declaringFiles.length !== 1) continue;
        const target = declaringFiles[0];
        if (target === undefined) continue;
        const key = `${call.from}\u0000${target}\u0000tauri-command`;
        if (dependencyKeys.has(key)) continue;
        dependencyKeys.set(key, { from: call.from, to: target, kind: "tauri-command" });
    }

    const rustModel = await buildRustWorkspaceModel(index, sourceByFile, readConfig);
    const moduleTree = rustModel.tree;
    for (const edge of moduleTree.edges) {
        const key = `${edge.from}\u0000${edge.to}\u0000rust-module`;
        dependencyKeys.set(key, { from: edge.from, to: edge.to, kind: "rust-module" });
    }

    const modulesByCrate = indexRustModules(moduleTree.records);
    const recordsByFile = new Map<string, RustModuleRecord[]>();
    for (const record of moduleTree.records) {
        const records = recordsByFile.get(record.file);
        if (records === undefined) recordsByFile.set(record.file, [record]);
        else records.push(record);
    }
    for (const file of index.files) {
        if (index.languageByFile.get(file.path) !== "rust") continue;
        const contexts = recordsByFile.get(file.path);
        const sourceText = sourceByFile.get(file.path);
        if (contexts === undefined || sourceText === undefined) continue;
        const component = componentById.get(componentIdByFile.get(file.path) ?? "");
        const library = component === undefined
            ? undefined
            : packageLibrary(rustModel.packages.get(component.sourceRoot));
        const uses = useDeclarationsByFile.get(file.path) ?? [];
        for (const declaration of uses) {
            const targets = new Set<string>();
            for (const context of contexts) {
                const target = resolveRustUsePath(declaration.path, context, modulesByCrate, library);
                if (target !== undefined && target !== file.path) targets.add(target);
            }
            if (targets.size !== 1) continue;
            const [target] = targets;
            if (target === undefined) continue;
            const key = `${file.path}\u0000${target}\u0000rust-use`;
            dependencyKeys.set(key, { from: file.path, to: target, kind: "rust-use" });
        }
        for (const implementation of extractRustTraitImplementations(sourceText)) {
            const target = resolveImplementationTarget(
                implementation,
                contexts,
                modulesByCrate,
                library,
                uses,
                traitNamesByFile,
                file.path,
            );
            if (target === undefined || target === file.path) continue;
            const key = `${file.path}\u0000${target}\u0000rust-implements`;
            dependencyKeys.set(key, { from: file.path, to: target, kind: "rust-implements" });
        }
    }

    const externalReferences = new Map<string, {
        readonly componentId: string;
        readonly alias: string;
        readonly package: string;
        readonly files: Set<string>;
    }>();
    for (const file of index.files) {
        if (index.languageByFile.get(file.path) !== "rust") continue;
        const component = componentById.get(componentIdByFile.get(file.path) ?? "");
        const packageInfo = component === undefined
            ? undefined
            : rustModel.packages.get(component.sourceRoot);
        if (component === undefined || packageInfo === undefined) continue;
        for (const declaration of useDeclarationsByFile.get(file.path) ?? []) {
            const alias = declaration.path[0];
            if (alias === undefined) continue;
            const packageName = packageInfo.dependencies.get(alias);
            if (packageName === undefined) continue;
            const key = `${component.id}\u0000${alias}`;
            let reference = externalReferences.get(key);
            if (reference === undefined) {
                reference = { componentId: component.id, alias, package: packageName, files: new Set() };
                externalReferences.set(key, reference);
            }
            reference.files.add(file.path);
        }
    }
    const externalCrates = [...externalReferences.values()]
        .map((reference) => ({
            id: `external:${reference.componentId}:${reference.alias}`,
            componentId: reference.componentId,
            alias: reference.alias,
            package: reference.package,
            referencedBy: [...reference.files].sort(compareText),
        }))
        .sort((left, right) => compareText(left.componentId, right.componentId)
            || compareText(left.alias, right.alias));

    const dependencies = [...dependencyKeys.values()].sort(
        (left, right) => compareText(left.from, right.from) || compareText(left.to, right.to),
    );
    const indexedFiles = index.files.map((file) => {
        const publicFunctions = publicFunctionsByFile.get(file.path);
        const members = membersByFile.get(file.path);
        if (publicFunctions === undefined && members === undefined) return file;
        const entry = {
            ...file,
            ...(publicFunctions === undefined ? {} : { publicFunctions }),
            ...(members === undefined ? {} : { members }),
        };
        const hash = sourceHashes.get(file.path);
        const sign = options.signFunction;
        return sign === undefined || hash === undefined ? entry : attachFunctionAnchors(entry,
            (identity, line) => sign(file.path, hash, identity, line));
    });
    const { files, issues } = options.omitQuality ? { files: indexedFiles, issues: undefined }
        : await attachArchitectureQuality(index.root, indexedFiles, sourceByFile, sourceHashes, options.workspaceDataDirectory);
    const components = index.components.map(({ component }) => component);
    if (evidence && await readWorkspaceSourceRevision(workspaceRoot, evidence) !== sourceRevision) {
        throw new GoalFileError("architecture_scan_changed", 409);
    }
    const contextRevision = evidence === undefined ? undefined : hashSource(JSON.stringify([
        evidence.binding, components, [...sourceHashes], rules, dependencies, externalCrates,
    ]));

    return {
        ...(issues === undefined ? {} : { qualityIssues: issues }),
        ...(rules.state === "loaded" ? {} : { ruleStatus: rules.state }),
        sourceRevision,
        ...(contextRevision === undefined ? {} : { contextRevision }),
        components,
        files,
        dependencies,
        ...(externalCrates.length === 0 ? {} : { externalCrates }),
    };
}

function dependencyViolation(
    fromFile: string,
    toFile: string,
    componentIdByFile: ReadonlyMap<string, string>,
    componentById: ReadonlyMap<string, BrowserArchitectureComponent>,
    rules: ArchitectureRulesReadResult,
): typeof APP_DEPENDENCY_RULE | typeof PACKAGE_DEPENDENCY_RULE | undefined {
    if (rules.state !== "loaded") return undefined;
    const fromComponent = componentById.get(componentIdByFile.get(fromFile) ?? "");
    const toComponent = componentById.get(componentIdByFile.get(toFile) ?? "");
    if (fromComponent === undefined || toComponent === undefined) return undefined;
    if (fromComponent.kind === "app" && toComponent.kind === "package") {
        return isAppDependencyAllowed(rules.appDependencies, fromComponent.name, toComponent.name)
            ? undefined
            : APP_DEPENDENCY_RULE;
    }
    if (fromComponent.kind === "package" && toComponent.kind === "package") {
        return isPackageDependencyAllowed(
            rules.packageDependencies,
            fromComponent.name,
            toComponent.name,
        )
            ? undefined
            : PACKAGE_DEPENDENCY_RULE;
    }
    return undefined;
}

/**
 * 两个已扫描源文件之间第一处相对导入的只读源码预览读取结果。
 *
 * @remarks
 * `reference_not_found` 表示文件对在后来的源码修改中不再有解析到目标的相对导入；
 * `reference_unavailable` 表示请求路径不在扫描范围内或指向工作区之外。
 *
 * @example
 * ```ts
 * const result = await readArchitectureReference(root, "apps/a/src/api.ts", "packages/b/src/index.ts");
 * ```
 */
export type ArchitectureReferencePreviewResult =
    | { readonly ok: true; readonly preview: BrowserArchitectureReferencePreview }
    | { readonly ok: false; readonly error: "reference_not_found" | "reference_unavailable" };

/** 文件边关系；省略时按源文件语言推断。 */
export type ArchitectureReferenceKind =
    | "tauri-command"
    | "rust-module"
    | "rust-use"
    | "rust-implements";

type ResolvedSourceFile =
    | { readonly ok: true; readonly path: string }
    | { readonly ok: false; readonly error: "reference_not_found" | "reference_unavailable" };

/**
 * 读取两个已扫描源文件之间第一处依赖的只读预览。
 *
 * @remarks
 * `fromFile` 与 `toFile` 是扫描范围内的仓库相对 POSIX 路径。请求先按真实路径构建
 * 当前工作区源码索引，用同一索引验证两个文件。`kind` 指定要定位的关系；省略时
 * Rust → Rust 推断为 `rust-module`，TypeScript → Rust 推断为 `tauri-command`，其余
 * 按相对导入处理。`rust-module` 取导入方第一处解析到目标的文件级 `mod` 声明，
 * 复用扫描的候选规则；`tauri-command` 取命令名唯一对应目标声明的 `invoke` 调用；
 * 相对导入取第一处解析到 `toFile` 的说明符。目标文件只用于校验，不读取正文。
 * 符号链接的源码根入口与源文件不在索引中，因此指向工作区外部的链接不会被读取。
 * 调用、声明、模块声明或导入已消失时返回 `reference_not_found`。
 *
 * @param workspaceRoot - 服务端解析后的工作区绝对路径；读取前规范化为真实路径。
 * @param fromFile - 导入、调用或声明方源文件的仓库相对 POSIX 路径。
 * @param toFile - 被导入方、命令所在或模块源文件的仓库相对 POSIX 路径。
 * @param kind - 要定位的关系；省略时按源文件语言推断。
 * @returns 引用存在时的行号与有限源码片段，或可区分的失败原因。
 * @throws 导入方文件读取或解析失败时抛出异常；文件不存在时返回 `reference_not_found`。
 *
 * @example
 * ```ts
 * const result = await readArchitectureReference(root, "src/main.ts", "src-tauri/src/commands.rs");
 * ```
 */
export async function readArchitectureReference(
    workspaceRoot: string,
    fromFile: string,
    toFile: string,
    kind?: ArchitectureReferenceKind,
    evidence?: ArchitectureEvidenceScope,
): Promise<ArchitectureReferencePreviewResult> {
    const readConfig = evidence === undefined ? undefined : (file: string) => readEvidenceConfig(evidence, file);
    let index: WorkspaceSourceIndex;
    try {
        index = await buildWorkspaceSourceIndex(workspaceRoot, evidence, readConfig);
    } catch (error) {
        if (isMissingDirectory(error)) return { ok: false, error: "reference_not_found" };
        throw error;
    }

    const from = await resolveIndexedSourceFile(index, fromFile);
    if (!from.ok) return from;
    const to = await resolveIndexedSourceFile(index, toFile);
    if (!to.ok) return to;

    let sourceText: string;
    try {
        sourceText = await index.readSource(fromFile);
    } catch (error) {
        if (isMissingDirectory(error) || (error instanceof GoalFileError && error.status === 404)) return { ok: false, error: "reference_not_found" };
        throw error;
    }

    let referenceStart: number | undefined;
    const relation = kind ?? inferReferenceKind(
        index.languageByFile.get(fromFile),
        index.languageByFile.get(toFile),
    );
    if (relation === "tauri-command") {
        referenceStart = await findTauriReferenceStart(index, fromFile, sourceText, toFile);
    } else if (relation === "rust-module" || relation === "rust-use" || relation === "rust-implements") {
        const model = await buildRustWorkspaceModel(index, undefined, readConfig);
        if (relation === "rust-module") {
            referenceStart = findModuleReferenceStart(index, moduleEntryFiles(model), fromFile, sourceText, toFile);
        } else if (relation === "rust-use") {
            referenceStart = findUseReferenceStart(index, model, fromFile, sourceText, toFile);
        } else {
            referenceStart = await findImplementsReferenceStart(index, model, fromFile, sourceText, toFile);
        }
    } else if (index.languageByFile.get(fromFile) === "typescript") {
        referenceStart = findReferenceStart(
            fromFile,
            sourceText,
            toFile,
            index.absolutePathByFile,
        );
    }
    if (referenceStart === undefined) return { ok: false, error: "reference_not_found" };

    return { ok: true, preview: buildReferencePreview(sourceText, referenceStart) };
}

/**
 * 创建当前工作区源码架构图与引用预览的只读路由。
 *
 * @remarks
 * 提供 `GET /api/project/architecture`、`GET /api/project/architecture/source-revision`
 * 与 `GET /api/project/architecture/reference`。
 * 路由复用工作区绝对路径与扫描结果，外层须挂载 BrowserSessionAccess。架构扫描失败
 * 返回稳定的 503 `architecture_unavailable`，不返回部分图；规则文件缺失或无效时仍在
 * 图中返回 `ruleStatus`，且不产生违规标记。源码版本检查只枚举扫描范围并读取文件
 * 元数据，不解析源码、不读取规则或指标快照；失败同样返回 503，由页面下次重试。引用预览对扫描范围外的
 * 路径返回 400 `reference_unavailable`，对已消失的文件、导入、调用或模块声明返回
 * 404 `reference_not_found`，读取或解析失败返回 503 `reference_unavailable`。
 * 可选的 `kind` 参数选择 `tauri-command`、`rust-module`、`rust-use` 或 `rust-implements`，省略时按源文件语言推断。
 *
 * @param workspaceRoot - Composition Root 解析后的绝对执行工作目录。
 * @returns 提供架构图与引用预览的路由。
 *
 * @example
 * ```ts
 * httpService.mount("/", createBrowserArchitectureRoutes(root.workspaceRoot));
 * ```
 */
export function createBrowserArchitectureRoutes(
    workspaceRoot: string | (() => Promise<string>),
    options: ArchitectureRouteOptions = {},
): Hono {
    /** 每次请求都解析当前根目录；传入静态路径时保持原有语义。 */
    const resolveRouteRoot = async (): Promise<string> =>
        typeof workspaceRoot === "string" ? workspaceRoot : await workspaceRoot();
    const workspaceDataDirectory = options.workspaceDataDirectory;
    const refreshMetrics = options.refreshMetrics;
    const scanOptions: ArchitectureScanOptions = workspaceDataDirectory === undefined
        ? {}
        : { workspaceDataDirectory };
    const metricsStatuses = new Map<string, BrowserArchitectureMetricsRefreshStatus>();
    let activeMetricsScope: string | undefined;

    const routes = new Hono();

    routes.post("/api/project/architecture/metrics/refresh", async (context) => {
        if (refreshMetrics === undefined) {
            return context.json({ error: "metrics_refresh_unavailable" }, 503);
        }
        let body: unknown;
        try {
            body = await context.req.json();
        } catch {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        const parsed = browserArchitectureMetricsRefreshRequestBinding.read(body, "strip");
        if (!parsed.ok || !isCollectableScope(parsed.data.scope)) {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        let collectable: boolean;
        try {
            collectable = await isCollectableComponent(await resolveRouteRoot(), parsed.data.scope);
        } catch {
            return context.json({ error: "metrics_refresh_unavailable" }, 503);
        }
        if (!collectable) {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        if (activeMetricsScope !== undefined) {
            return context.json({ error: "metrics_refresh_in_progress" }, 409);
        }

        const scope = parsed.data.scope;
        activeMetricsScope = scope;
        const running: BrowserArchitectureMetricsRefreshStatus = { scope, state: "running" };
        metricsStatuses.set(scope, running);
        void runMetricsRefresh(scope, refreshMetrics, metricsStatuses, () => {
            if (activeMetricsScope === scope) activeMetricsScope = undefined;
        });
        return context.json(running, 202);
    });

    routes.get("/api/project/architecture/metrics/refresh", (context) => {
        if (refreshMetrics === undefined) {
            return context.json({ error: "metrics_refresh_unavailable" }, 503);
        }
        const scope = context.req.query("scope");
        if (scope === undefined || !isCollectableScope(scope)) {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        const status = metricsStatuses.get(scope) ?? { scope, state: "idle" };
        return context.json(status satisfies BrowserArchitectureMetricsRefreshStatus);
    });

    routes.get("/api/project/architecture", async (context) => {
        try {
            const graph = await scanWorkspaceArchitecture(await resolveRouteRoot(), scanOptions);
            return context.json(graph satisfies BrowserArchitectureGraph);
        } catch (error) {
            return error instanceof ArchviewerConfigError
                ? context.json({ error: "architecture_unavailable", message: error.message }, 503)
                : context.json({ error: "architecture_unavailable" }, 503);
        }
    });

    routes.get("/api/project/architecture/source-revision", async (context) => {
        try {
            const sourceRevision = await readWorkspaceSourceRevision(await resolveRouteRoot());
            return context.json({ sourceRevision } satisfies BrowserArchitectureSourceRevision);
        } catch {
            return context.json({ error: "architecture_unavailable" }, 503);
        }
    });

    routes.get("/api/project/architecture/reference", async (context) => {
        const fromFile = context.req.query("from");
        const toFile = context.req.query("to");
        if (fromFile === undefined || toFile === undefined) {
            return context.json({ error: "reference_unavailable" }, 400);
        }
        const kind = parseReferenceKind(context.req.query("kind"));
        if (kind === "invalid") {
            return context.json({ error: "reference_unavailable" }, 400);
        }
        try {
            const result = await readArchitectureReference(await resolveRouteRoot(), fromFile, toFile, kind);
            if (!result.ok) {
                return context.json(
                    { error: result.error },
                    result.error === "reference_not_found" ? 404 : 400,
                );
            }
            return context.json(result.preview satisfies BrowserArchitectureReferencePreview);
        } catch {
            return context.json({ error: "reference_unavailable" }, 503);
        }
    });

    return routes;
}

/**
 * Goal 级架构路由的依赖。
 *
 * @remarks
 * 扫描根不在这里给出：每条请求都从 Goal 快照的授权工作区解析执行目录，因此切换项目
 * 主目录不会把旧 Goal 的请求指向别的位置。`workspaceDataDirectory` 只控制读取已有指标
 * 快照；只有注入 `refreshMetrics` 时才允许 HTTP 启动采集。
 *
 * @example
 * ```ts
 * const options: GoalArchitectureRouteOptions = {
 *     workspaceDataDirectory,
 *     refreshMetrics: (executionRoot, scope) => refreshArchitectureCrap({ workspaceRoot: executionRoot, scope }),
 * };
 * ```
 */
export interface GoalArchitectureRouteOptions {
    /** Desktop 已登记的 Goal 执行目录；使用它绑定可分享的架构证据。 */
    readonly goalFileRoot?: (goalId: string) => Promise<GoalFileRoot>;
    /** 读取项目内该 Goal 已提交并结算的提案；不读取用户传入的分组或边。 */
    readonly readProposal?: (goalId: string, runId: string, sequence: number) => Promise<ReviewedProposal | undefined>;
    /** 仅在目标 Goal 的当前执行根仍获授权时提供签发器；没有授权则不附加函数入口。 */
    readonly functionAnchors?: (goalId: string, root: string) => Promise<ArchitectureScanOptions["signFunction"]>;

    /** 该项目的数据目录；架构图从这里附带 CRAP 指标快照。 */
    readonly workspaceDataDirectory: string;
    /**
     * 在 Goal 的实际执行目录启动指标采集。
     *
     * @param executionRoot - 本请求解析出的执行目录绝对路径。
     * @param scope - 已通过扫描范围校验的组件身份。
     */
    readonly refreshMetrics?: (executionRoot: string, scope: string) => Promise<CrapRefreshResult>;
}

/** 一条 Goal 架构请求解析出的执行目录。 */
type GoalExecutionSource =
    | { readonly ok: true; readonly root: string; readonly evidence?: ArchitectureEvidenceScope }
    | {
        readonly ok: false;
        readonly status: 400 | 403 | 404 | 409 | 413 | 415 | 503;
        readonly body: { readonly error: string; readonly directory?: string };
    };

/**
 * 创建按 Goal 实际执行目录读取架构数据与引用预览的只读路由。
 *
 * @remarks
 * 提供 `GET /api/goals/{goalId}/architecture`、
 * `GET /api/goals/{goalId}/architecture/source-revision`、
 * `GET /api/goals/{goalId}/architecture/reference`、
 * `POST /api/goals/{goalId}/architecture/metrics/refresh` 与读取采集状态的同名 GET。
 * 扫描根取 Goal 快照的 `authorization.workspace.executionRoot`：本地执行读取原目录，
 * worktree 执行读取该 worktree。执行目录不存在或不是目录时返回
 * 503 `architecture_source_missing` 并带上原目录，不退化为项目根；Goal 不存在返回
 * 404 `goal_not_found`；快照没有授权工作区时返回 503 `architecture_source_missing`
 * 且不带目录。指标采集按 Goal 串行：同一 Goal 已有采集时返回 409
 * `metrics_refresh_in_progress`，不同 Goal 可以并行。扫描、引用与采集的其余状态码与
 * {@link createBrowserArchitectureRoutes} 一致。外层须挂载会话访问控制，并把它挂到
 * 项目作用域子应用的 `/api` 前缀下。
 *
 * @param goals - 项目正式 Goal Store 的读取端口；只用于解析执行目录。
 * @param options - 指标快照目录与可选的采集入口。
 * @returns 挂载到项目子应用的路由。
 * @example
 * ```ts
 * httpService.mount("/", createBrowserGoalArchitectureRoutes(goalStore, {
 *     workspaceDataDirectory: projectDataDirectory,
 *     refreshMetrics: (root, scope) => refreshArchitectureCrap({ workspaceRoot: root, scope }),
 * }));
 * ```
 */
export function createBrowserGoalArchitectureRoutes(
    goals: Pick<GoalStore, "restore">,
    options: GoalArchitectureRouteOptions,
): Hono {
    const scanOptions: ArchitectureScanOptions = { workspaceDataDirectory: options.workspaceDataDirectory };
    const refreshMetrics = options.refreshMetrics;
    const metricsStatuses = new Map<string, BrowserArchitectureMetricsRefreshStatus>();
    const activeScopeByGoal = new Map<string, string>();

    const routes = new Hono();

    /**
     * 解析请求目标 Goal 的执行目录。
     *
     * @param goalId - URL 路径中的 Goal 身份。
     * @returns 执行目录，或需要直接返回的 404／503 拒绝体。
     */
    const readExecutionSource = async (goalId: string): Promise<GoalExecutionSource> => {
        let executionRoot: string | undefined;
        try {
            const goal = await goals.restore(goalId);
            if (goal === undefined) return { ok: false, status: 404, body: { error: "goal_not_found" } };
            executionRoot = goal.definition.triggerContext?.authorization.workspace.executionRoot;
        } catch {
            return { ok: false, status: 503, body: { error: "architecture_unavailable" } };
        }
        if (executionRoot === undefined) {
            return { ok: false, status: 503, body: { error: "architecture_source_missing" } };
        }
        try {
            if (options.goalFileRoot) {
                const scope = await resolveGoalFileScope(options.goalFileRoot, goalId);
                if (scope.root.path !== executionRoot) return { ok: false, status: 403, body: { error: "file_access_denied" } };
                return { ok: true, root: executionRoot, evidence: { root: scope.root,
                    binding: architectureContextBinding(options.workspaceDataDirectory, scope.scope) } };
            }
            if ((await stat(executionRoot)).isDirectory()) return { ok: true, root: executionRoot };
        } catch (error) {
            if (error instanceof GoalFileError && error.code !== "goal_root_missing") {
                return { ok: false, status: error.status, body: { error: error.code } };
            }
        }
        return {
            ok: false,
            status: 503,
            body: { error: "architecture_source_missing", directory: executionRoot },
        };
    };

    routes.post("/goals/:goalId/architecture/metrics/refresh", async (context) => {
        if (refreshMetrics === undefined) {
            return context.json({ error: "metrics_refresh_unavailable" }, 503);
        }
        const goalId = context.req.param("goalId");
        const source = await readExecutionSource(goalId);
        if (!source.ok) return context.json(source.body, source.status);
        let body: unknown;
        try {
            body = await context.req.json();
        } catch {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        const parsed = browserArchitectureMetricsRefreshRequestBinding.read(body, "strip");
        if (!parsed.ok || !isCollectableScope(parsed.data.scope)) {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        let collectable: boolean;
        try {
            collectable = await isCollectableComponent(source.root, parsed.data.scope);
        } catch {
            return context.json({ error: "metrics_refresh_unavailable" }, 503);
        }
        if (!collectable) {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        if (activeScopeByGoal.has(goalId)) {
            return context.json({ error: "metrics_refresh_in_progress" }, 409);
        }

        const scope = parsed.data.scope;
        const key = metricsKey(goalId, scope);
        activeScopeByGoal.set(goalId, scope);
        const running: BrowserArchitectureMetricsRefreshStatus = { scope, state: "running" };
        metricsStatuses.set(key, running);
        void runGoalMetricsRefresh({
            goalId,
            scope,
            executionRoot: source.root,
            refresh: refreshMetrics,
            statuses: metricsStatuses,
            activeScopeByGoal,
        });
        return context.json(running, 202);
    });

    routes.get("/goals/:goalId/architecture/metrics/refresh", async (context) => {
        if (refreshMetrics === undefined) {
            return context.json({ error: "metrics_refresh_unavailable" }, 503);
        }
        const goalId = context.req.param("goalId");
        const scope = context.req.query("scope");
        if (scope === undefined || !isCollectableScope(scope)) {
            return context.json({ error: "metrics_scope_invalid" }, 400);
        }
        const source = await readExecutionSource(goalId);
        if (!source.ok) return context.json(source.body, source.status);
        const status = metricsStatuses.get(metricsKey(goalId, scope)) ?? { scope, state: "idle" };
        return context.json(status satisfies BrowserArchitectureMetricsRefreshStatus);
    });

    routes.get("/goals/:goalId/architecture", async (context) => {
        const source = await readExecutionSource(context.req.param("goalId"));
        if (!source.ok) return context.json(source.body, source.status);
        try {
            const goalId = context.req.param("goalId");
            const signFunction = await options.functionAnchors?.(goalId, source.root);
            const graph = await scanWorkspaceArchitecture(source.root, { ...scanOptions,
                ...(signFunction === undefined ? {} : { signFunction }),
                ...(source.evidence === undefined ? {} : { evidenceScope: { ...source.evidence, signal: context.req.raw.signal } }) });
            if (source.evidence && !await recheckEvidence(options, goalId, source.evidence)) {
                return context.json({ error: "architecture_unavailable" }, 503);
            }
            return context.json(graph satisfies BrowserArchitectureGraph);
        } catch (error) {
            if (error instanceof ArchitectureSourceTooLarge) {
                const failure = await architectureSourceLimitBody(options, context.req.param("goalId"), source, error);
                return failure ? context.json(failure, 413) : context.json({ error: "architecture_unavailable" }, 503);
            }
            if (error instanceof GoalFileError) return context.json({ error: error.code }, error.status);
            return error instanceof ArchviewerConfigError
                ? context.json({ error: "architecture_unavailable", message: error.message }, 503)
                : context.json({ error: "architecture_unavailable" }, 503);
        }
    });

    routes.get("/goals/:goalId/architecture/proposal", async (context) => {
        const goalId = context.req.param("goalId");
        const runId = context.req.query("runId");
        const sequenceText = context.req.query("sequence");
        const sequence = Number(sequenceText);
        if (!runId || !/^[A-Za-z0-9_-]{1,256}$/u.test(runId) || !sequenceText || !/^[1-9][0-9]{0,15}$/u.test(sequenceText)
            || !Number.isSafeInteger(sequence)) return context.json({ error: "architecture_proposal_invalid" }, 400);
        const source = await readExecutionSource(goalId);
        if (!source.ok) return context.json(source.body, source.status);
        if (!source.evidence || !options.readProposal) return context.json({ error: "architecture_unavailable" }, 503);
        try {
            const proposal = await options.readProposal(goalId, runId, sequence);
            if (!proposal) return context.json({ error: "architecture_proposal_not_found" }, 404);
            const graph = await scanWorkspaceArchitecture(source.root, {
                omitQuality: true, evidenceScope: { ...source.evidence, signal: context.req.raw.signal },
            });
            const review = reviewArchitectureProposal(proposal, graph, proposal.implementationAllowed);
            if (!await recheckEvidence(options, goalId, source.evidence)) return context.json({ error: "architecture_unavailable" }, 503);
            return context.json(review);
        } catch (error) {
            if (error instanceof ArchitectureSourceTooLarge) {
                const failure = await architectureSourceLimitBody(options, goalId, source, error);
                return failure ? context.json(failure, 413) : context.json({ error: "architecture_unavailable" }, 503);
            }
            if (error instanceof GoalFileError) return context.json({ error: error.code }, error.status);
            return context.json({ error: "architecture_unavailable" }, 503);
        }
    });

    routes.get("/goals/:goalId/architecture/source-revision", async (context) => {
        const source = await readExecutionSource(context.req.param("goalId"));
        if (!source.ok) return context.json(source.body, source.status);
        try {
            const evidence = source.evidence && { ...source.evidence, signal: context.req.raw.signal };
            const sourceRevision = await readWorkspaceSourceRevision(source.root, evidence);
            if (evidence && !await recheckEvidence(options, context.req.param("goalId"), evidence)) {
                return context.json({ error: "architecture_unavailable" }, 503);
            }
            return context.json({ sourceRevision } satisfies BrowserArchitectureSourceRevision);
        } catch (error) {
            if (error instanceof GoalFileError) return context.json({ error: error.code }, error.status);
            return context.json({ error: "architecture_unavailable" }, 503);
        }
    });

    routes.get("/goals/:goalId/architecture/reference", async (context) => {
        const fromFile = context.req.query("from");
        const toFile = context.req.query("to");
        if (fromFile === undefined || toFile === undefined) {
            return context.json({ error: "reference_unavailable" }, 400);
        }
        const kind = parseReferenceKind(context.req.query("kind"));
        if (kind === "invalid") {
            return context.json({ error: "reference_unavailable" }, 400);
        }
        const source = await readExecutionSource(context.req.param("goalId"));
        if (!source.ok) return context.json(source.body, source.status);
        try {
            const evidence = source.evidence && { ...source.evidence, signal: context.req.raw.signal };
            const result = await readArchitectureReference(source.root, fromFile, toFile, kind, evidence);
            if (evidence && !await recheckEvidence(options, context.req.param("goalId"), evidence)) {
                return context.json({ error: "reference_unavailable" }, 503);
            }
            if (!result.ok) {
                return context.json(
                    { error: result.error },
                    result.error === "reference_not_found" ? 404 : 400,
                );
            }
            return context.json(result.preview satisfies BrowserArchitectureReferencePreview);
        } catch (error) {
            if (error instanceof ArchitectureSourceTooLarge) {
                const failure = await architectureSourceLimitBody(options, context.req.param("goalId"), source, error);
                return failure ? context.json(failure, 413) : context.json({ error: "reference_unavailable" }, 503);
            }
            if (error instanceof ArchitectureScanLimit) return context.json({ error: error.code }, 413);
            return context.json({ error: "reference_unavailable" }, 503);
        }
    });

    return routes;
}

async function architectureSourceLimitBody(options: GoalArchitectureRouteOptions, goalId: string,
    source: Extract<GoalExecutionSource, { ok: true }>, error: ArchitectureSourceTooLarge) {
    return source.evidence && await recheckEvidence(options, goalId, source.evidence).catch(() => false)
        ? { error: error.code, path: error.relativePath }
        : undefined;
}

/** 采集状态的键：同一组件的状态按 Goal 分开保存。 */
async function recheckEvidence(options: GoalArchitectureRouteOptions, goalId: string, evidence: ArchitectureEvidenceScope) {
    if (!options.goalFileRoot) return false;
    const scope = await resolveGoalFileScope(options.goalFileRoot, goalId);
    return architectureContextBinding(options.workspaceDataDirectory, scope.scope) === evidence.binding;
}

function metricsKey(goalId: string, scope: string): string {
    return `${goalId}\u0000${scope}`;
}

/**
 * 执行一次 Goal 级指标采集并按结果更新任务状态。
 *
 * @remarks
 * 与项目级采集共用失败原因收敛规则；无论成功、失败还是抛错都会释放该 Goal 的活动
 * 任务，使后续请求可以重新开始。
 */
async function runGoalMetricsRefresh(input: {
    readonly goalId: string;
    readonly scope: string;
    readonly executionRoot: string;
    readonly refresh: (executionRoot: string, scope: string) => Promise<CrapRefreshResult>;
    readonly statuses: Map<string, BrowserArchitectureMetricsRefreshStatus>;
    readonly activeScopeByGoal: Map<string, string>;
}): Promise<void> {
    const { goalId, scope, executionRoot, refresh, statuses, activeScopeByGoal } = input;
    const key = metricsKey(goalId, scope);
    try {
        const result = await refresh(executionRoot, scope);
        statuses.set(key, result.ok
            ? { scope, state: "succeeded", collectedAt: result.collectedAt }
            : { scope, state: "failed", error: metricsFailureReason(result.error) });
    } catch (error) {
        statuses.set(key, {
            scope,
            state: "failed",
            error: metricsFailureReason(error instanceof Error ? error.message : String(error)),
        });
    } finally {
        if (activeScopeByGoal.get(goalId) === scope) activeScopeByGoal.delete(goalId);
    }
}

/**
 * 执行一次采集并按结果更新任务状态。
 *
 * @remarks
 * 失败原因只保留首行，避免把测试日志整段返回页面；无论成功、失败还是抛错都会释放
 * 活动任务，使后续请求可以重新开始。
 */
async function runMetricsRefresh(
    scope: string,
    refresh: (scope: string) => Promise<CrapRefreshResult>,
    statuses: Map<string, BrowserArchitectureMetricsRefreshStatus>,
    release: () => void,
): Promise<void> {
    try {
        const result = await refresh(scope);
        statuses.set(scope, result.ok
            ? { scope, state: "succeeded", collectedAt: result.collectedAt }
            : { scope, state: "failed", error: metricsFailureReason(result.error) });
    } catch (error) {
        statuses.set(scope, {
            scope,
            state: "failed",
            error: metricsFailureReason(error instanceof Error ? error.message : String(error)),
        });
    } finally {
        release();
    }
}

function parseReferenceKind(
    value: string | undefined,
): ArchitectureReferenceKind | undefined | "invalid" {
    if (value === undefined) return undefined;
    return value === "tauri-command"
        || value === "rust-module"
        || value === "rust-use"
        || value === "rust-implements"
        ? value
        : "invalid";
}

function metricsFailureReason(message: string): string {
    const firstLine = message
        .split("\n")
        .map((line) => line.trim())
        .find((line) => line.length > 0) ?? "Metrics refresh failed.";
    return firstLine.length <= 500 ? firstLine : `${firstLine.slice(0, 497)}...`;
}

async function isCollectableComponent(workspaceRoot: string, scope: string): Promise<boolean> {
    const root = await realpath(workspaceRoot);
    const components = await resolveWorkspaceComponents(root);
    return components.some(({ component }) => component.id === scope && component.collectable);
}

function findReferenceStart(
    fromFile: string,
    sourceText: string,
    toFile: string,
    indexedFiles: ReadonlyMap<string, string>,
): number | undefined {
    for (const reference of extractModuleReferences(sourceText, fromFile)) {
        if (!isRelativeSpecifier(reference.specifier)) continue;
        const target = resolveRelativeImport(fromFile, reference.specifier, indexedFiles);
        if (target === toFile) return reference.start;
    }
    return undefined;
}

/** 按源文件语言推断预览关系；返回 `undefined` 时按相对导入处理。 */
function inferReferenceKind(
    fromLanguage: ArchviewerLanguage | undefined,
    toLanguage: ArchviewerLanguage | undefined,
): ArchitectureReferenceKind | undefined {
    if (toLanguage !== "rust") return undefined;
    return fromLanguage === "rust" ? "rust-module" : "tauri-command";
}

interface RustWorkspaceModel {
    readonly packages: ReadonlyMap<string, RustPackageInfo>;
    readonly tree: RustModuleTree;
}

async function buildRustWorkspaceModel(
    index: WorkspaceSourceIndex,
    cache?: Map<string, string>,
    readConfig?: (path: string) => Promise<string | undefined>,
): Promise<RustWorkspaceModel> {
    const indexedFiles = new Set(index.files.map((file) => file.path));
    const packages = new Map<string, RustPackageInfo>();
    const roots: RustModuleRoot[] = [];
    for (const { component, language } of index.components) {
        if (language !== "rust") continue;
        const info = await readRustPackageInfo(index.root, component.sourceRoot, indexedFiles, readConfig);
        packages.set(component.sourceRoot, info);
        roots.push({ root: component.sourceRoot, entryFiles: [...info.entryFiles] });
    }
    const tree = await buildRustModuleTree({
        roots,
        indexedFiles,
        readSource: async (filePath) => {
            const cached = cache?.get(filePath);
            if (cached !== undefined) return cached;
            const sourceText = await index.readSource(filePath);
            cache?.set(filePath, sourceText);
            return sourceText;
        },
    });
    return { packages, tree };
}

function packageLibrary(info: RustPackageInfo | undefined): RustLibraryCrate | undefined {
    return info?.libraryName !== undefined && info.libraryEntry !== undefined
        ? { name: info.libraryName, entry: info.libraryEntry }
        : undefined;
}

function moduleEntryFiles(model: RustWorkspaceModel): ReadonlySet<string> {
    const entries = new Set<string>();
    for (const info of model.packages.values()) {
        for (const entry of info.entryFiles) entries.add(entry);
    }
    return entries;
}

/** 定位导入方中第一处解析到目标文件的 Rust `use` 路径。 */
function findUseReferenceStart(
    index: WorkspaceSourceIndex,
    model: RustWorkspaceModel,
    fromFile: string,
    sourceText: string,
    toFile: string,
): number | undefined {
    if (index.languageByFile.get(fromFile) !== "rust") return undefined;
    const modulesByCrate = indexRustModules(model.tree.records);
    const contexts = model.tree.records.filter((record) => record.file === fromFile);
    if (contexts.length === 0) return undefined;
    const sourceFile = index.files.find((file) => file.path === fromFile);
    const component = sourceFile === undefined
        ? undefined
        : index.components.find(({ component: candidate }) => candidate.id === sourceFile.componentId);
    const library = packageLibrary(
        component === undefined ? undefined : model.packages.get(component.component.sourceRoot),
    );
    for (const declaration of extractRustUseDeclarations(sourceText)) {
        const targets = new Set<string>();
        for (const context of contexts) {
            const target = resolveRustUsePath(declaration.path, context, modulesByCrate, library);
            if (target !== undefined && target !== fromFile) targets.add(target);
        }
        if (targets.size === 1 && targets.has(toFile)) return declaration.start;
    }
    return undefined;
}

/** 定位导入方中第一处解析到目标文件的文件级 `mod` 声明。 */
function findModuleReferenceStart(
    index: WorkspaceSourceIndex,
    entryFiles: ReadonlySet<string>,
    fromFile: string,
    sourceText: string,
    toFile: string,
): number | undefined {
    if (index.languageByFile.get(fromFile) !== "rust") return undefined;
    const indexedFiles = new Set(index.absolutePathByFile.keys());
    for (const declaration of extractRustModuleDeclarations(sourceText)) {
        const resolution = resolveRustModuleFile(fromFile, declaration.name, indexedFiles, entryFiles);
        if (resolution.ok && resolution.file === toFile) return declaration.start;
    }
    return undefined;
}

/**
 * 解析一条 trait 实现指向的实际 trait 声明文件。
 *
 * @remarks
 * 完整或 `crate` / `self` / `super` / 库名开头的路径直接按模块树解析；单段路径
 * 先查找同文件的直接 `use` 绑定，兼容 `as` 别名。目标文件必须声明对应 trait。
 * 多个 crate 上下文或绑定得到不同目标时视为歧义。
 */
function resolveImplementationTarget(
    implementation: RustTraitImplementation,
    contexts: readonly RustModuleRecord[],
    modulesByCrate: ReadonlyMap<string, ReadonlyMap<string, string>>,
    library: RustLibraryCrate | undefined,
    uses: readonly RustUseDeclaration[],
    traitNamesByFile: ReadonlyMap<string, ReadonlySet<string>>,
    fromFile: string,
): string | undefined {
    const candidates: { readonly path: readonly string[]; readonly declaredName: string }[] = [];
    const first = implementation.path[0];
    const anchored = implementation.path.length > 1
        || first === "crate"
        || first === "self"
        || first === "super"
        || (library !== undefined && first === library.name);
    if (anchored) {
        candidates.push({ path: implementation.path, declaredName: implementation.traitName });
    } else {
        for (const declaration of uses) {
            if (declaration.localName !== implementation.traitName) continue;
            const declaredName = localTraitNameOf(declaration.path);
            if (declaredName !== undefined) {
                candidates.push({ path: declaration.path, declaredName });
            }
        }
    }

    const targets = new Set<string>();
    for (const candidate of candidates) {
        for (const context of contexts) {
            const resolved = resolveRustUsePath(candidate.path, context, modulesByCrate, library);
            if (resolved === undefined || resolved === fromFile) continue;
            if (traitNamesByFile.get(resolved)?.has(candidate.declaredName) === true) {
                targets.add(resolved);
            }
        }
    }
    return targets.size === 1 ? [...targets][0] : undefined;
}

function localTraitNameOf(path: readonly string[]): string | undefined {
    const last = path[path.length - 1];
    return last === "self" ? path[path.length - 2] : last;
}

/** 定位导入方中第一处解析到目标 trait 实现声明。 */
async function findImplementsReferenceStart(
    index: WorkspaceSourceIndex,
    model: RustWorkspaceModel,
    fromFile: string,
    sourceText: string,
    toFile: string,
): Promise<number | undefined> {
    if (index.languageByFile.get(fromFile) !== "rust") return undefined;
    const modulesByCrate = indexRustModules(model.tree.records);
    const contexts = model.tree.records.filter((record) => record.file === fromFile);
    if (contexts.length === 0) return undefined;
    const sourceFile = index.files.find((file) => file.path === fromFile);
    const component = sourceFile === undefined
        ? undefined
        : index.components.find(({ component: candidate }) => candidate.id === sourceFile.componentId);
    const library = packageLibrary(
        component === undefined ? undefined : model.packages.get(component.component.sourceRoot),
    );
    const uses = extractRustUseDeclarations(sourceText);
    const traitNamesByFile = await collectRustTraitNames(index);
    for (const implementation of extractRustTraitImplementations(sourceText)) {
        const target = resolveImplementationTarget(
            implementation,
            contexts,
            modulesByCrate,
            library,
            uses,
            traitNamesByFile,
            fromFile,
        );
        if (target === toFile) return implementation.start;
    }
    return undefined;
}

async function collectRustTraitNames(
    index: WorkspaceSourceIndex,
): Promise<ReadonlyMap<string, ReadonlySet<string>>> {
    const traitNamesByFile = new Map<string, ReadonlySet<string>>();
    for (const file of index.files) {
        if (index.languageByFile.get(file.path) !== "rust") continue;
        const traitNames = extractRustTraitNames(await index.readSource(file.path));
        if (traitNames.length > 0) traitNamesByFile.set(file.path, new Set(traitNames));
    }
    return traitNamesByFile;
}

/**
 * 定位导入方中第一处唯一映射到目标 Rust 文件的 Tauri 调用。
 *
 * @remarks
 * 命令声明集合与架构扫描使用同一规则：只统计已配置 Rust 根中的
 * `#[tauri::command]` 声明，命令名必须恰好对应一处声明且位于 `toFile`。调用方不是
 * TypeScript / JavaScript 源码或没有匹配调用时返回 `undefined`。
 */
async function findTauriReferenceStart(
    index: WorkspaceSourceIndex,
    fromFile: string,
    sourceText: string,
    toFile: string,
): Promise<number | undefined> {
    if (index.languageByFile.get(fromFile) !== "typescript") return undefined;
    const declarations = await collectRustCommandDeclarations(index);
    for (const invocation of extractTauriInvocations(sourceText, fromFile)) {
        const declaringFiles = declarations.get(invocation.command);
        if (declaringFiles?.length === 1 && declaringFiles[0] === toFile) return invocation.start;
    }
    return undefined;
}

async function collectRustCommandDeclarations(
    index: WorkspaceSourceIndex,
): Promise<ReadonlyMap<string, readonly string[]>> {
    const declarations = new Map<string, string[]>();
    for (const file of index.files) {
        if (index.languageByFile.get(file.path) !== "rust") continue;
        const sourceText = await index.readSource(file.path);
        for (const command of extractTauriCommandNames(sourceText)) {
            const declaringFiles = declarations.get(command);
            if (declaringFiles === undefined) declarations.set(command, [file.path]);
            else declaringFiles.push(file.path);
        }
    }
    return declarations;
}

async function resolveIndexedSourceFile(
    index: WorkspaceSourceIndex,
    filePath: string,
): Promise<ResolvedSourceFile> {
    if (!isWithinSourceRoots(filePath, index.components)) {
        return { ok: false, error: "reference_unavailable" };
    }
    const absolutePath = index.absolutePathByFile.get(filePath);
    if (absolutePath !== undefined) return { ok: true, path: absolutePath };
    try {
        await lstat(path.join(index.root, filePath));
    } catch (error) {
        if (isMissingDirectory(error)) return { ok: false, error: "reference_not_found" };
        throw error;
    }
    return { ok: false, error: "reference_unavailable" };
}

function buildReferencePreview(
    sourceText: string,
    referenceStart: number,
): BrowserArchitectureReferencePreview {
    const lines = sourceText
        .split("\n")
        .map((line) => line.endsWith("\r") ? line.slice(0, -1) : line);
    const referenceLine = lineNumberAt(sourceText, referenceStart);
    const startLine = Math.max(1, referenceLine - REFERENCE_CONTEXT_LINES);
    const endLine = Math.min(lines.length, referenceLine + REFERENCE_CONTEXT_LINES);
    return {
        startLine,
        referenceLine,
        lines: lines.slice(startLine - 1, endLine),
    };
}

function lineNumberAt(sourceText: string, offset: number): number {
    const limit = Math.min(offset, sourceText.length);
    let line = 1;
    for (let index = 0; index < limit; index += 1) {
        if (sourceText[index] === "\n") line += 1;
    }
    return line;
}

function isWithinSourceRoots(
    filePath: string,
    components: readonly DiscoveredComponent[],
): boolean {
    const segments = filePath.split("/");
    if (segments.some((segment) => segment.length === 0 || segment === "." || segment === "..")) return false;
    const extension = path.posix.extname(filePath).toLowerCase();
    return components.some(({ component, sourceExtensions }) => sourceExtensions.has(extension)
        && filePath.startsWith(`${component.sourceRoot}/`));
}

/**
 * 计算当前扫描范围的源码版本。
 *
 * @remarks
 * 枚举源码范围和元数据，不解析源码文件或读取质量快照。受授权的 Goal 视图还加入
 * 生效的架构规则、源码根清单和 Rust 清单相关字段，使规则变更也提示刷新。普通
 * 工作区入口仅使用源码元数据。
 *
 * @param workspaceRoot - 服务端解析后的工作区根目录。
 * @param evidence - 本次 Goal 检查的授权和取消信号。
 * @returns 小写十六进制 SHA-256 摘要。
 * @throws 组件配置无效或文件元数据读取失败时抛出异常。
 *
 * @example
 * ```ts
 * const sourceRevision = await readWorkspaceSourceRevision(root);
 * ```
 */
export async function readWorkspaceSourceRevision(workspaceRoot: string, evidence?: ArchitectureEvidenceScope): Promise<string> {
    const readConfig = evidence === undefined ? undefined : (file: string) => readEvidenceConfig(evidence, file);
    return sourceRevisionOfIndex(await buildWorkspaceSourceIndex(workspaceRoot, evidence, readConfig), readConfig);
}

async function sourceRevisionOfIndex(index: WorkspaceSourceIndex,
    readConfig?: (file: string) => Promise<string | undefined>, knownRules?: ArchitectureRulesReadResult): Promise<string> {
    const entries: string[] = [];
    for (const file of index.files) {
        try {
            entries.push(`${file.path}\u0000${await index.stamp(file.path)}`);
        } catch (error) {
            if (isMissingDirectory(error)) continue;
            throw error;
        }
    }
    if (readConfig === undefined) return hashSource(entries.join("\n"));
    const indexedFiles = new Set(index.absolutePathByFile.keys());
    const manifests = [];
    for (const { component, language } of index.components) {
        if (language !== "rust") continue;
        const info = await readRustPackageInfo(index.root, component.sourceRoot, indexedFiles, readConfig);
        manifests.push([info.manifestPath, info.libraryName, info.libraryEntry, [...info.entryFiles], [...info.dependencies]]);
    }
    return hashSource(JSON.stringify([entries, knownRules ?? await readArchitectureRules(index.root, readConfig),
        index.components.map(({ component, language }) => [component.id, component.sourceRoot, language]), manifests]));
}

/** 绑定当前项目与已解析的 Goal 物理目录，重启不改变同一份有效证据的身份。 */
export function architectureContextBinding(projectDataDirectory: string, scope: string): string {
    return JSON.stringify([projectDataDirectory, scope]);
}

async function readEvidenceConfig(evidence: ArchitectureEvidenceScope, file: string): Promise<string | undefined> {
    evidence.signal?.throwIfAborted();
    try { return await readGoalText(evidence.root, file); }
    catch (error) {
        if (error instanceof GoalFileError && error.code === "file_not_found") return undefined;
        throw error;
    }
}

function evidenceDirectories(evidence: ArchitectureEvidenceScope): ArchitectureDirectories {
    let entries = 0;
    const readDirectory = async <T>(file: string, read: (directory: string) => Promise<T>): Promise<T | undefined> => {
        evidence.signal?.throwIfAborted();
        if (protectedFilePath(file)) return undefined;
        try {
            return await withVerifiedWorkspaceEntry(evidence.root, file, true, ({ handle, path: full }) =>
                read(process.platform === "linux" ? `/proc/self/fd/${handle.fd}` : full));
        } catch (error) {
            if (isMissingDirectory(error) || (error instanceof WorkspaceEntryError && error.code === "entry_not_regular")) return undefined;
            throw error;
        }
    };
    return {
        exists: async file => await readDirectory(file, async () => true) === true,
        list: file => readDirectory(file, async directory => {
            const result: Dirent[] = [];
            const handle = await opendir(directory);
            for await (const entry of handle) {
                evidence.signal?.throwIfAborted();
                if (++entries > EVIDENCE_ENTRY_LIMIT) throw new ArchitectureScanLimit();
                result.push(entry);
            }
            return result;
        }),
    };
}

async function buildWorkspaceSourceIndex(workspaceRoot: string, evidence?: ArchitectureEvidenceScope,
    readConfig?: (path: string) => Promise<string | undefined>): Promise<WorkspaceSourceIndex> {
    const root = evidence?.root.path ?? await realpath(workspaceRoot);
    const directories = evidence && evidenceDirectories(evidence);
    const components = (await resolveWorkspaceComponents(root, readConfig, directories))
        .filter(({ component }) => !protectedFilePath(component.sourceRoot));
    const files: BrowserArchitectureFile[] = [];
    const absolutePathByFile = new Map<string, string>();
    const languageByFile = new Map<string, ArchviewerLanguage>();
    for (const { component, absoluteSourceRoot, language, sourceExtensions, skipNodeModules } of components) {
        for (const absolutePath of await collectSourceFiles(root, absoluteSourceRoot, sourceExtensions, skipNodeModules, directories)) {
            if (evidence && files.length === EVIDENCE_FILE_LIMIT) throw new ArchitectureScanLimit();
            const relativePath = toPosixPath(path.relative(root, absolutePath));
            files.push({ path: relativePath, componentId: component.id });
            absolutePathByFile.set(relativePath, absolutePath);
            languageByFile.set(relativePath, language);
        }
    }
    files.sort((left, right) => compareText(left.path, right.path));
    let bytes = 0;
    const readSource = async (file: string) => {
        const absolutePath = absolutePathByFile.get(file);
        if (absolutePath === undefined) throw new Error("Source is outside the architecture index");
        if (evidence === undefined) return readFile(absolutePath, "utf8");
        try {
            const remaining = EVIDENCE_BYTES_LIMIT - bytes;
            const result = await readBoundedGoalText(evidence.root, file, size => {
                // 从已验证的节点预留读取额度，不先读入超出总预算的源码。
                if (size > EVIDENCE_SOURCE_BYTES_LIMIT) throw new ArchitectureSourceTooLarge(file);
                if (size > remaining) throw new ArchitectureScanLimit();
                return Math.min(EVIDENCE_SOURCE_BYTES_LIMIT, remaining);
            }, evidence.signal);
            bytes += result.byteLength;
            return result.text;
        } catch (error) {
            // 初始节点大小曾符合预算，读取期间增长不能被当作稳定的大小诊断。
            if (error instanceof GoalFileError && error.code === "file_too_large") {
                throw new GoalFileError("architecture_scan_changed", 409);
            }
            throw error;
        }
    };
    const stamp = async (file: string) => {
        const format = (info: { size: bigint | number; mtimeMs: bigint | number; ctimeMs: bigint | number }) =>
            `${info.size}\u0000${info.mtimeMs}\u0000${info.ctimeMs}`;
        return evidence === undefined
            ? format(await stat(absolutePathByFile.get(file)!))
            : withVerifiedWorkspaceEntry(evidence.root, file, false, async ({ stats }) =>
                format({ size: stats.size, mtimeMs: stats.mtimeNs, ctimeMs: stats.ctimeNs }));
    };
    return { root, components, files, absolutePathByFile, languageByFile, readSource, stamp };
}

async function collectSourceFiles(
    root: string,
    directory: string,
    sourceExtensions: ReadonlySet<string>,
    skipNodeModules: boolean,
    directories?: ArchitectureDirectories,
): Promise<string[]> {
    let entries;
    try {
        entries = directories === undefined ? await readdir(directory, { withFileTypes: true })
            : await directories.list(toPosixPath(path.relative(root, directory))) ?? [];
    } catch (error) {
        if (isMissingDirectory(error)) return [];
        throw error;
    }
    const files: string[] = [];
    for (const entry of entries) {
        const absolutePath = path.join(directory, entry.name);
        if (protectedFilePath(toPosixPath(path.relative(root, absolutePath)))) continue;
        if (entry.isDirectory()) {
            if ((skipNodeModules || directories !== undefined) && entry.name === "node_modules") continue;
            files.push(...await collectSourceFiles(root, absolutePath, sourceExtensions, skipNodeModules, directories));
        } else if (entry.isFile() && sourceExtensions.has(path.extname(entry.name).toLowerCase())) {
            files.push(absolutePath);
        }
    }
    return files.sort(compareText);
}

function relativeImportCandidates(fromFile: string, specifier: string): readonly string[] {
    const base = path.posix.normalize(
        path.posix.join(path.posix.dirname(fromFile), specifier),
    );
    if (base === ".." || base.startsWith("../") || path.posix.isAbsolute(base)) return [];

    const extension = path.posix.extname(base).toLowerCase();
    if (extension === ".ts" || extension === ".tsx" || extension === ".mjs" || extension === ".cjs") {
        return [base];
    }
    if (extension === ".js" || extension === ".jsx") {
        const withoutExtension = base.slice(0, -extension.length);
        return [base, `${withoutExtension}.ts`, `${withoutExtension}.tsx`];
    }
    return [
        base,
        `${base}.ts`,
        `${base}.tsx`,
        `${base}/index.ts`,
        `${base}/index.tsx`,
        `${base}.js`,
        `${base}.jsx`,
        `${base}/index.js`,
        `${base}/index.jsx`,
    ];
}

function resolveRelativeImport(
    fromFile: string,
    specifier: string,
    indexedFiles: ReadonlyMap<string, string>,
): string | undefined {
    return relativeImportCandidates(fromFile, specifier)
        .find((candidate) => indexedFiles.has(candidate));
}

function isRelativeSpecifier(specifier: string): boolean {
    return specifier.startsWith("./") || specifier.startsWith("../");
}

function isMissingDirectory(error: unknown): boolean {
    return error instanceof Error
        && "code" in error
        && (error.code === "ENOENT" || error.code === "ENOTDIR");
}

function toPosixPath(filePath: string): string {
    return filePath.split(path.sep).join("/");
}

function compareText(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
}
