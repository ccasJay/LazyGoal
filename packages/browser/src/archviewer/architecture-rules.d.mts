/**
 * 依赖规则文件读取结果。
 *
 * @remarks
 * `loaded` 携带已校验的应用→包与包→包允许列表；缺失的映射视为空映射。
 * `missing` 表示工作区没有规则文件；`invalid` 表示文件无法读取或格式不受支持。
 * 调用方在非 `loaded` 状态下不得生成违规标记。
 *
 * @example
 * ```ts
 * const rules = await readArchitectureRules("/workspace");
 * if (rules.state === "loaded") {
 *   console.log(rules.packageDependencies["contracts"]);
 * }
 * ```
 */
export type ArchitectureRulesReadResult =
    | {
        readonly state: "loaded";
        readonly appDependencies: Readonly<Record<string, readonly string[]>>;
        readonly packageDependencies: Readonly<Record<string, readonly string[]>>;
    }
    | { readonly state: "missing" | "invalid" };

/** 应用依赖规则文件名；只从工作区根目录读取。 */
export const ARCHITECTURE_RULES_FILE: string;

/** 应用导入未列入允许列表的包时使用的稳定规则标识。 */
export const APP_DEPENDENCY_RULE: "app_dependency_not_allowed";

/** 包导入未列入允许列表的包时使用的稳定规则标识。 */
export const PACKAGE_DEPENDENCY_RULE: "package_dependency_not_allowed";

/**
 * 从工作区根目录读取应用与包的依赖允许列表。
 *
 * @remarks
 * `appDependencies` 与 `packageDependencies` 都可以省略；声明了来源但未出现在
 * 映射中的不参加判定。
 *
 * @param workspaceRoot - 工作区绝对路径。
 * @returns 规则加载结果；缺失与格式错误都不产生违规标记。
 */
export function readArchitectureRules(workspaceRoot: string, readConfig?: (path: string) => Promise<string | undefined>): Promise<ArchitectureRulesReadResult>;

/**
 * 判定应用是否可以依赖指定包。
 *
 * @remarks
 * 未在允许列表中声明的应用不受本规则约束。
 *
 * @param appDependencies - 已加载的应用依赖规则。
 * @param appName - 应用目录名。
 * @param packageName - 目标包目录名。
 * @returns 应用没有声明规则或目标包在允许列表内时返回 `true`。
 *
 * @example
 * ```ts
 * const allowed = isAppDependencyAllowed(rules.appDependencies, "goal-board", "runtime");
 * ```
 */
export function isAppDependencyAllowed(
    appDependencies: Readonly<Record<string, readonly string[]>>,
    appName: string,
    packageName: string,
): boolean;

/**
 * 判定包是否可以依赖另一个包。
 *
 * @remarks
 * 同包引用始终豁免；未声明的来源包不受约束；空列表拒绝所有跨包出站引用。
 *
 * @param packageDependencies - 已加载的包依赖规则。
 * @param fromPackage - 来源包目录名。
 * @param toPackage - 目标包目录名。
 * @returns 同包、来源包未声明或目标包在允许列表内时返回 `true`。
 *
 * @example
 * ```ts
 * const allowed = isPackageDependencyAllowed(
 *   rules.packageDependencies,
 *   "web-contracts",
 *   "contracts",
 * );
 * ```
 */
export function isPackageDependencyAllowed(
    packageDependencies: Readonly<Record<string, readonly string[]>>,
    fromPackage: string,
    toPackage: string,
): boolean;
