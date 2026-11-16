import { watch, type FSWatcher } from "node:fs";
import { basename, dirname } from "node:path";

import {
    parseSettingsDocument,
    readSettingsSnapshot,
    SettingsConfigurationError,
    SettingsFileError,
    toProviderDeclarations,
    type RuntimeProviderDeclaration,
} from "../../../../packages/config/src/index";

/** 文件事件聚合窗口；一次原子替换会产生多个事件，合并为一次重载。 */
const DEFAULT_DEBOUNCE_MS = 100;

/**
 * 一次热加载失败的可定位诊断。
 *
 * @remarks
 * `path` 对语法错误是 `行:列`，对结构错误是字段路径，对读取或监视失败是设置文件路径；
 * 面向用户展示，不用于分支判断。
 *
 * @example
 * ```ts
 * for (const diagnostic of root.settingsDiagnostics() ?? []) {
 *     console.warn(`${diagnostic.path}: ${diagnostic.message}`);
 * }
 * ```
 */
export interface SettingsReloadDiagnostic {
    /** 出错位置：`行:列`、字段路径或设置文件路径。 */
    readonly path: string;
    /** 面向用户的问题描述。 */
    readonly message: string;
}

/**
 * 启动设置文件热加载所需的依赖。
 *
 * @remarks
 * `apply` 只在解析与结构校验全部成功后调用，参数是不含凭据的供应商声明；
 * 调用方据此替换解析视图。重载失败不回滚已应用的视图，也不写回文件。
 *
 * @example
 * ```ts
 * const reloader = startSettingsReloader({
 *     settingsFile: homePaths.settingsFile,
 *     knownProviderFamilies: providerRegistry.ids(),
 *     acceptsEndpointOverride,
 *     apply: declarations => { declaredProviders = declarations; },
 * });
 * ```
 */
export interface SettingsReloaderOptions {
    /** 设置文件绝对路径。 */
    readonly settingsFile: string;
    /** 已注册的供应商家族；用于结构校验。 */
    readonly knownProviderFamilies: readonly string[];
    /** 家族是否接受连接级端点覆盖；由适配器注册表提供。 */
    readonly acceptsEndpointOverride: (family: string) => boolean;
    /** 完整解析成功后应用新的供应商声明。 */
    readonly apply: (declarations: readonly RuntimeProviderDeclaration[]) => void;
    /** 文件事件去抖窗口，默认 100 毫秒。 */
    readonly debounceMs?: number;
}

/**
 * 设置文件热加载器。
 *
 * @remarks
 * 监视设置文件所在目录的变更事件，去抖后重新读取并完整校验；同一时刻只运行一次重载，
 * 期间到达的事件会合并为一次后续重载。解析或校验失败只记录诊断，不抛出到进程，
 * 内存中的上一版视图继续可用。
 *
 * @example
 * ```ts
 * const reloader = startSettingsReloader(options);
 * reloader.settingsDiagnostics();
 * reloader.close();
 * ```
 */
export interface SettingsReloader {
    /**
     * 读取最近一次重载失败的可定位诊断。
     *
     * @returns 失败时返回非空诊断列表；最近一次重载成功时返回 `undefined`。
     */
    settingsDiagnostics(): readonly SettingsReloadDiagnostic[] | undefined;
    /** 停止监视并取消等待中的重载；重复调用没有副作用。 */
    close(): void;
}

/**
 * 启动设置文件热加载。
 *
 * @remarks
 * 监视目录而不是文件本身：设置写入通过临时文件加原子替换完成，直接监视文件会在
 * 替换后失去目标。只有完整解析与结构校验成功才调用 `apply`；任一步失败都保留
 * 上一版视图与文件内容，只更新诊断。
 *
 * @param options - 设置文件路径、校验判定与应用回调。
 * @returns 可读取诊断并可关闭的热加载器。
 * @example
 * ```ts
 * const reloader = startSettingsReloader(options);
 * resources.register({ close: () => reloader.close() });
 * ```
 */
export function startSettingsReloader(options: SettingsReloaderOptions): SettingsReloader {
    const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
    const directory = dirname(options.settingsFile);
    const fileName = basename(options.settingsFile);

    let diagnostics: readonly SettingsReloadDiagnostic[] | undefined;
    let timer: NodeJS.Timeout | undefined;
    let watcher: FSWatcher | undefined;
    let closed = false;
    let queued = false;
    let running: Promise<void> | undefined;

    const reloadOnce = async (): Promise<void> => {
        let text: string | undefined;
        try {
            const snapshot = await readSettingsSnapshot(options.settingsFile);
            if (snapshot === undefined) {
                diagnostics = [{
                    path: options.settingsFile,
                    message: "The settings file no longer exists; the last successfully parsed configuration stays in effect.",
                }];
                return;
            }
            text = snapshot.text;
        } catch (error) {
            diagnostics = [{ path: options.settingsFile, message: describeFailure(error) }];
            return;
        }

        try {
            const document = parseSettingsDocument(text, {
                knownProviderFamilies: options.knownProviderFamilies,
                acceptsEndpointOverride: options.acceptsEndpointOverride,
            });
            options.apply(toProviderDeclarations(document));
            diagnostics = undefined;
        } catch (error) {
            diagnostics = diagnosticsOf(error, options.settingsFile);
        }
    };

    const drain = (): void => {
        if (running !== undefined || closed) return;
        running = (async () => {
            while (queued && !closed) {
                queued = false;
                await reloadOnce();
            }
        })().finally(() => {
            running = undefined;
        });
    };

    const schedule = (): void => {
        if (closed) return;
        if (timer !== undefined) clearTimeout(timer);
        timer = setTimeout(() => {
            timer = undefined;
            queued = true;
            drain();
        }, debounceMs);
    };

    try {
        watcher = watch(directory, { persistent: false }, (_event, changed) => {
            // 同目录的其它文件（包括原子写入的临时文件）不触发重载。
            if (changed === null || changed === fileName) schedule();
        });
        watcher.on("error", (error: unknown) => {
            diagnostics = [{ path: options.settingsFile, message: `Settings file watch failed: ${describeFailure(error)}` }];
        });
    } catch (error) {
        diagnostics = [{ path: options.settingsFile, message: `Settings file watch failed: ${describeFailure(error)}` }];
    }

    return {
        settingsDiagnostics: () => diagnostics,
        close: () => {
            if (closed) return;
            closed = true;
            if (timer !== undefined) {
                clearTimeout(timer);
                timer = undefined;
            }
            watcher?.close();
            watcher = undefined;
        },
    };
}

function diagnosticsOf(error: unknown, settingsFile: string): readonly SettingsReloadDiagnostic[] {
    if (error instanceof SettingsFileError) {
        return error.diagnostics.map((diagnostic) => ({
            path: diagnostic.path === undefined
                ? `${diagnostic.line}:${diagnostic.column}`
                : diagnostic.path.map(segment => String(segment)).join("."),
            message: diagnostic.message,
        }));
    }
    if (error instanceof SettingsConfigurationError) {
        return error.issues.map(issue => ({ path: issue.path, message: issue.message }));
    }
    return [{ path: settingsFile, message: describeFailure(error) }];
}

function describeFailure(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
