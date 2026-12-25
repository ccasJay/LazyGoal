import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
    isAppDependencyAllowed,
    isPackageDependencyAllowed,
    readArchitectureRules,
} from "./architecture-rules.mjs";
import { extractModuleSpecifiers } from "./module-specifiers.mjs";

export { extractModuleSpecifiers };

const SOURCE_EXTENSION = /\.(ts|tsx|mts|cts)$/;
const ARTIFACT_SEGMENTS = new Set(["dist", "lib", "build"]);

async function collectSourceFiles(directory, root, out) {
    let entries;
    try {
        entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
        if (error?.code === "ENOENT") return out;
        throw error;
    }
    for (const entry of entries) {
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            await collectSourceFiles(full, root, out);
        } else if (entry.isFile() && SOURCE_EXTENSION.test(entry.name) && !/\.d\.[cm]?ts$/.test(entry.name)) {
            out.push({ full, relative: path.relative(root, full).split(path.sep).join("/") });
        }
    }
    return out;
}

async function discoverUnits(projectRoot) {
    const packages = [];
    const packageRoot = path.join(projectRoot, "packages");
    const packageEntries = await readdir(packageRoot, { withFileTypes: true }).catch(() => []);
    for (const entry of packageEntries.sort((left, right) => left.name.localeCompare(right.name))) {
        if (!entry.isDirectory()) continue;
        const source = path.join(packageRoot, entry.name, "src");
        if ((await readdir(source, { withFileTypes: true }).catch(() => undefined)) !== undefined) {
            packages.push(entry.name);
        }
    }
    const apps = [];
    const appsRoot = path.join(projectRoot, "apps");
    const appEntries = await readdir(appsRoot, { withFileTypes: true }).catch(() => []);
    for (const entry of appEntries.sort((left, right) => left.name.localeCompare(right.name))) {
        if (!entry.isDirectory()) continue;
        const source = path.join(appsRoot, entry.name, "src");
        if ((await readdir(source, { withFileTypes: true }).catch(() => undefined)) !== undefined) {
            apps.push(entry.name);
        }
    }
    return { packages, apps };
}

async function loadRules(projectRoot, packages) {
    const loaded = await readArchitectureRules(projectRoot);
    if (loaded.state !== "loaded") {
        throw new Error(`架构规则无法检查：${loaded.state === "missing" ? "architecture-rules.json 不存在" : "architecture-rules.json 格式无效"}`);
    }
    const missing = packages.filter(name => loaded.packageDependencies[name] === undefined);
    if (missing.length > 0) {
        throw new Error(`架构规则无法检查：packageDependencies 缺少 ${missing.map(name => `packages/${name}`).join("、")} 的规则`);
    }
    return loaded;
}

function unitOf(relativePath) {
    const segments = relativePath.split("/");
    if (segments.length >= 3 && segments[0] === "packages") return { kind: "package", name: segments[1] };
    if (segments.length >= 3 && segments[0] === "apps") return { kind: "app", name: segments[1] };
    return undefined;
}

function targetUnit(projectRoot, file, specifier) {
    const target = path.resolve(path.dirname(file), specifier);
    const relative = path.relative(projectRoot, target).split(path.sep).join("/");
    if (relative.startsWith("..")) return { artifact: undefined, unit: undefined };
    const segments = relative.split("/");
    const unit = segments.length >= 3 && segments[0] === "packages"
        ? { kind: "package", name: segments[1] }
        : segments.length >= 3 && segments[0] === "apps"
            ? { kind: "app", name: segments[1] }
            : undefined;
    return { artifact: segments.find(segment => ARTIFACT_SEGMENTS.has(segment)), unit, relative };
}

/**
 * 检查当前仓库的包与应用依赖方向、跨应用引用和构建产物导入。
 *
 * @param projectRoot - 仓库根目录。
 * @returns 排序后的违规说明列表；无违规时为空数组。
 * @throws architecture-rules.json 不存在、格式无效或缺少包规则时抛出。
 */
export async function analyzeDependencies(projectRoot) {
    const units = await discoverUnits(projectRoot);
    const rules = await loadRules(projectRoot, units.packages);
    const files = [];
    for (const packageName of units.packages) {
        await collectSourceFiles(path.join(projectRoot, "packages", packageName, "src"), projectRoot, files);
    }
    for (const appName of units.apps) {
        await collectSourceFiles(path.join(projectRoot, "apps", appName, "src"), projectRoot, files);
    }
    files.sort((left, right) => left.relative.localeCompare(right.relative));

    const violations = [];
    for (const file of files) {
        const source = unitOf(file.relative);
        if (source === undefined) continue;
        const text = await readFile(file.full, "utf8");
        for (const specifier of extractModuleSpecifiers(text, file.relative)) {
            if (!specifier.startsWith(".")) continue;
            const target = targetUnit(projectRoot, file.full, specifier);
            if (target.artifact !== undefined) {
                violations.push(`禁止导入项目产物：${file.relative} 引用 ${specifier}（${target.relative}）`);
            }
            if (target.unit === undefined || (target.unit.kind === source.kind && target.unit.name === source.name)) continue;
            if (source.kind === "package" && target.unit.kind === "package"
                && !isPackageDependencyAllowed(rules.packageDependencies, source.name, target.unit.name)) {
                violations.push(`禁止依赖方向：packages/${source.name} 不得导入 packages/${target.unit.name}（${file.relative} 引用 ${specifier}）`);
            } else if (source.kind === "package" && target.unit.kind === "app") {
                violations.push(`禁止依赖方向：packages/${source.name} 不得导入 apps/${target.unit.name}（${file.relative} 引用 ${specifier}）`);
            } else if (source.kind === "app" && target.unit.kind === "package"
                && !isAppDependencyAllowed(rules.appDependencies, source.name, target.unit.name)) {
                violations.push(`禁止依赖方向：apps/${source.name} 不得导入 packages/${target.unit.name}（${file.relative} 引用 ${specifier}）`);
            } else if (source.kind === "app" && target.unit.kind === "app") {
                violations.push(`禁止依赖方向：apps/${source.name} 不得导入 apps/${target.unit.name}（${file.relative} 引用 ${specifier}）`);
            }
        }
    }
    return [...new Set(violations)].sort();
}

/**
 * 执行依赖边界检查，存在违规时抛出带明细的错误。
 *
 * @param projectRoot - 仓库根目录。
 * @returns 扫描到的源文件数量。
 */
export async function checkDependencies(projectRoot) {
    const units = await discoverUnits(projectRoot);
    const violations = await analyzeDependencies(projectRoot);
    if (violations.length > 0) {
        throw new Error(`依赖边界校验失败：\n${violations.join("\n")}`);
    }
    let count = 0;
    for (const packageName of units.packages) {
        count += (await collectSourceFiles(path.join(projectRoot, "packages", packageName, "src"), projectRoot, [])).length;
    }
    for (const appName of units.apps) {
        count += (await collectSourceFiles(path.join(projectRoot, "apps", appName, "src"), projectRoot, [])).length;
    }
    return count;
}

async function main() {
    const projectRoot = path.resolve(process.argv[2] ?? process.cwd());
    const fileCount = await checkDependencies(projectRoot);
    process.stdout.write(`依赖边界验证通过：${fileCount} 个源文件\n`);
}

const invokedPath = process.argv[1] === undefined
    ? undefined
    : pathToFileURL(process.argv[1]).href;

if (invokedPath === import.meta.url) {
    main().catch((error) => {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
    });
}
