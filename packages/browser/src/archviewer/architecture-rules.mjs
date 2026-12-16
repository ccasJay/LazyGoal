import { readFile } from "node:fs/promises";
import path from "node:path";

/** 应用依赖规则文件名；只从工作区根目录读取。 */
export const ARCHITECTURE_RULES_FILE = "architecture-rules.json";

/** 应用导入未列入允许列表的包时使用的稳定规则标识。 */
export const APP_DEPENDENCY_RULE = "app_dependency_not_allowed";

/** 包导入未列入允许列表的包时使用的稳定规则标识。 */
export const PACKAGE_DEPENDENCY_RULE = "package_dependency_not_allowed";

/**
 * 从工作区根目录读取应用与包的依赖允许列表。
 *
 * @remarks
 * 文件缺失返回 `missing`，无法读取或格式不受支持返回 `invalid`；两者都不产生
 * 违规标记。只有 `loaded` 结果可用于判定。`appDependencies` 与 `packageDependencies`
 * 都可以省略，省略时视为空映射；声明了来源但未出现在映射中的不参加判定。消费者
 * 按用途决定是否要求映射非空：CLI 要求 `packageDependencies` 非空，架构图允许仅应用规则。
 *
 * @param workspaceRoot - 工作区绝对路径。
 * @param {((path: string) => Promise<string | undefined>)=} readConfig - 可选的已授权读取；缺失时返回 undefined。
 * @returns 规则加载结果；两个映射只包含已校验的名称与允许目标列表。
 */
export async function readArchitectureRules(workspaceRoot, readConfig) {
    let text;
    try {
        text = readConfig === undefined ? await readFile(path.join(workspaceRoot, ARCHITECTURE_RULES_FILE), "utf8")
            : await readConfig(ARCHITECTURE_RULES_FILE);
        if (text === undefined) return { state: "missing" };
    } catch (error) {
        return { state: error?.code === "ENOENT" ? "missing" : "invalid" };
    }

    let document;
    try {
        document = JSON.parse(text);
    } catch {
        return { state: "invalid" };
    }
    if (document === null || typeof document !== "object" || Array.isArray(document)) {
        return { state: "invalid" };
    }
    if (document.schemaVersion !== 1) return { state: "invalid" };

    const appDependencies = parseDependencyMap(document.appDependencies);
    if (appDependencies === undefined) return { state: "invalid" };
    const packageDependencies = parseDependencyMap(document.packageDependencies);
    if (packageDependencies === undefined) return { state: "invalid" };
    return { state: "loaded", appDependencies, packageDependencies };
}

/**
 * 判定应用是否可以依赖指定包。
 *
 * @remarks
 * 未在允许列表中声明的应用不受本规则约束；已声明的应用只能依赖列表中的包。
 *
 * @param appDependencies - 已加载的应用依赖规则。
 * @param appName - 应用目录名。
 * @param packageName - 目标包目录名。
 * @returns 应用没有声明规则或目标包在允许列表内时返回 `true`。
 */
export function isAppDependencyAllowed(appDependencies, appName, packageName) {
    const allowed = appDependencies[appName];
    return allowed === undefined || allowed.includes(packageName);
}

/**
 * 判定包是否可以依赖另一个包。
 *
 * @remarks
 * 同包引用始终豁免；未在允许列表中声明的来源包不受本规则约束；声明为空的列表
 * 拒绝该包的所有跨包出站引用。
 *
 * @param packageDependencies - 已加载的包依赖规则。
 * @param fromPackage - 来源包目录名。
 * @param toPackage - 目标包目录名。
 * @returns 同包、来源包未声明或目标包在允许列表内时返回 `true`。
 */
export function isPackageDependencyAllowed(packageDependencies, fromPackage, toPackage) {
    if (fromPackage === toPackage) return true;
    const allowed = packageDependencies[fromPackage];
    return allowed === undefined || allowed.includes(toPackage);
}

function parseDependencyMap(source) {
    if (source === undefined) return {};
    if (source === null || typeof source !== "object" || Array.isArray(source)) {
        return undefined;
    }

    const dependencies = {};
    for (const [name, targets] of Object.entries(source)) {
        if (name.length === 0 || !Array.isArray(targets)) return undefined;
        if (!targets.every((target) => typeof target === "string" && target.length > 0)) {
            return undefined;
        }
        dependencies[name] = [...new Set(targets)];
    }
    return dependencies;
}
