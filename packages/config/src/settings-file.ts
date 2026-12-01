import { createHash, randomUUID } from "node:crypto";
import { chmod, link, mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import {
    applyEdits,
    modify,
    parse as parseJsonc,
    printParseErrorCode,
    type FormattingOptions,
    type JSONPath,
    type ParseError,
} from "jsonc-parser";

/** 按路径修改时统一采用的排版：两空格缩进、`\n` 换行，仅作用于被改动的片段。 */
const FORMATTING: FormattingOptions = { insertSpaces: true, tabSize: 2, eol: "\n" };

/** 同一文件的读改写按调用顺序串行化，避免同进程内的并发写入互相覆盖。 */
const queues = new Map<string, Promise<void>>();
const EMPTY_SETTINGS_TEXT = "{}\n";
const MISSING_SETTINGS_VERSION = { mtimeMs: 0, sha256: digestOf(EMPTY_SETTINGS_TEXT) };

/**
 * 设置文件中的字段路径。
 *
 * @remarks
 * 字符串表示对象键，数字表示数组下标，与 `jsonc-parser` 的位置语义一致；
 * 路径只定位单个字段，不表达合并规则。
 *
 * @example
 * ```ts
 * const path: SettingsPath = ["providers", "openai", "mistral", "models", 0, "contextWindow"];
 * ```
 */
export type SettingsPath = readonly (string | number)[];

/**
 * 设置文件的版本令牌。
 *
 * @remarks
 * `sha256` 是写入与冲突判定的依据；`mtimeMs` 只用于展示与排查，不参与比较。
 * 令牌由读取时返回，写回时必须原样提交。
 *
 * @example
 * ```ts
 * const snapshot = await readSettingsSnapshot(file);
 * if (snapshot !== undefined) await updateSettingsFile(file, snapshot.version, edits);
 * ```
 */
export interface SettingsFileVersion {
    /** 文件最后修改时间，毫秒。 */
    readonly mtimeMs: number;
    /** 文件内容的 SHA-256 摘要。 */
    readonly sha256: string;
}

/**
 * 一次设置文件读取结果。
 *
 * @remarks
 * `text` 是磁盘原始字节，供按路径修改复用同一基线；解析与校验由调用方在需要时执行。
 *
 * @example
 * ```ts
 * const snapshot = await readSettingsSnapshot(join(home.homeDirectory, "settings.json"));
 * const settings = snapshot === undefined ? {} : parseSettingsText(snapshot.text);
 * ```
 */
export interface SettingsFileSnapshot {
    /** 磁盘上的原始文本。 */
    readonly text: string;
    /** 与 `text` 对应的版本令牌。 */
    readonly version: SettingsFileVersion;
}

/**
 * 一次按路径的设置修改。
 *
 * @remarks
 * `value` 为 `undefined` 表示删除该字段或数组元素；其余值原样写入，不做类型判断。
 *
 * @example
 * ```ts
 * const edit: SettingsEdit = { path: ["selection"], value: { family: "openai", name: "mistral", model: "m" } };
 * ```
 */
export interface SettingsEdit {
    /** 目标字段路径。 */
    readonly path: SettingsPath;
    /** 新值；`undefined` 表示删除。 */
    readonly value: unknown;
}

/**
 * 设置文件诊断。
 *
 * @remarks
 * 行列均从 1 开始；`path` 只在结构校验能定位到具体字段时给出。
 *
 * @example
 * ```ts
 * const [diagnostic] = error.diagnostics;
 * console.log(`${diagnostic.line}:${diagnostic.column} ${diagnostic.message}`);
 * ```
 */
export interface SettingsDiagnostic {
    /** 面向用户的诊断描述。 */
    readonly message: string;
    /** 出错行，从 1 开始。 */
    readonly line: number;
    /** 出错列，从 1 开始。 */
    readonly column: number;
    /** 能定位到字段时的字段路径。 */
    readonly path?: SettingsPath;
}

/**
 * 设置文件不合法。
 *
 * @remarks
 * 语法错误、顶层不是对象、写入前自检失败时抛出；`diagnostics` 至少包含一项，
 * 调用方据此定位，不得据错误文本做分支判断。
 */
export class SettingsFileError extends Error {
    readonly code = "INVALID_SETTINGS_FILE";

    constructor(message: string, readonly diagnostics: readonly SettingsDiagnostic[]) {
        super(message);
        this.name = "SettingsFileError";
    }
}

/**
 * 设置文件的版本令牌已失效。
 *
 * @remarks
 * 提交的令牌与磁盘内容不一致，或文件在提交时不存在。写入不产生任何副作用，
 * 调用方必须重新读取后再提交。
 */
export class SettingsFileConflictError extends Error {
    readonly code = "SETTINGS_FILE_CONFLICT";

    constructor(
        readonly expected: SettingsFileVersion,
        readonly actual: SettingsFileVersion | undefined,
    ) {
        super("The settings file changed after it was read; reload it and submit the change again.");
        this.name = "SettingsFileConflictError";
    }
}

/**
 * 解析设置文件文本。
 *
 * @remarks
 * 允许注释与尾随逗号（JSONC）；顶层必须是对象。语法错误按出现顺序全部报告，
 * 不尝试修复，也不回退到默认值。
 *
 * @param text - 设置文件原始文本。
 * @returns 顶层对象。
 * @throws SettingsFileError 语法非法或顶层不是对象。
 * @example
 * ```ts
 * const settings = parseSettingsText('{\n  // 手写注释\n  "selection": { "family": "openai" },\n}\n');
 * ```
 */
export function parseSettingsText(text: string): Record<string, unknown> {
    const errors: ParseError[] = [];
    const value = parseJsonc(text, errors, { allowTrailingComma: true, disallowComments: false });
    if (errors.length > 0) {
        throw new SettingsFileError("The settings file is not valid JSONC.", diagnosticsOf(text, errors));
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw new SettingsFileError("The settings file must contain a JSON object at the top level.", [{
            message: "The top level must be an object.",
            line: 1,
            column: 1,
        }]);
    }
    return value as Record<string, unknown>;
}

/**
 * 读取设置文件。
 *
 * @remarks
 * 文件不存在时默认返回 `undefined`。读取不会创建文件，会等待同文件的在途写入，
 * 因此返回的 `text` 与 `version` 始终对应同一份内容。
 *
 * @param filePath - 设置文件绝对路径。
 * @param includeMissing - 为首次配置读取空文档和缺失版本令牌，不创建文件。
 * @returns 原始文本与版本令牌，或按 `includeMissing` 约定返回缺失状态。
 * @throws NodeJS.ErrnoException 文件存在但不可读时透传底层错误。
 * @example
 * ```ts
 * const snapshot = await readSettingsSnapshot("/home/user/.lazygoal/settings.json");
 * ```
 */
export async function readSettingsSnapshot(filePath: string, includeMissing = false): Promise<SettingsFileSnapshot | undefined> {
    return serialize(filePath, async () => {
        let text: string;
        try {
            text = await readFile(filePath, "utf8");
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") {
                return includeMissing ? { text: EMPTY_SETTINGS_TEXT, version: { ...MISSING_SETTINGS_VERSION } } : undefined;
            }
            throw error;
        }
        return { text, version: { mtimeMs: (await stat(filePath)).mtimeMs, sha256: digestOf(text) } };
    });
}

/**
 * 按路径修改设置文件文本。
 *
 * @remarks
 * 每个编辑只重写命中的片段，未被改动的字节（含注释、键顺序与换行风格）保持不变。
 * 多次编辑按给定顺序依次应用，前一次的结果作为后一次的基线。
 *
 * @param text - 原始文本。
 * @param edits - 需要应用的编辑。
 * @param allowCreation - 接受从缺失文件读取的版本令牌，原子创建首次配置。
 * @returns 修改后的文本；不校验结构合法性。
 * @example
 * ```ts
 * const next = applySettingsEdits(snapshot.text, [{ path: ["selection", "model"], value: "gpt-4o" }]);
 * ```
 */
export function applySettingsEdits(text: string, edits: readonly SettingsEdit[]): string {
    let current = text;
    for (const edit of edits) {
        const changes = modify(current, edit.path as JSONPath, edit.value, { formattingOptions: FORMATTING });
        current = applyEdits(current, changes);
    }
    return current;
}

/**
 * 整体写入设置文件。
 *
 * @remarks
 * 写入前先自检文本可解析，避免留下无法读取的文件；写入通过同目录临时文件加原子替换完成，
 * 文件权限固定为 `0600`，父目录按 `0700` 创建。
 *
 * @param filePath - 设置文件绝对路径。
 * @param text - 完整文本。
 * @returns 写入后的版本令牌。
 * @throws SettingsFileError 文本不可解析。
 * @throws NodeJS.ErrnoException 底层写入失败时透传。
 * @example
 * ```ts
 * await writeSettingsFile("/home/user/.lazygoal/settings.json", '{ "selection": { "family": "openai" } }\n');
 * ```
 */
export async function writeSettingsFile(filePath: string, text: string): Promise<SettingsFileVersion> {
    return serialize(filePath, async () => {
        parseSettingsText(text);
        await writeAtomic(filePath, text);
        return { mtimeMs: (await stat(filePath)).mtimeMs, sha256: digestOf(text) };
    });
}

/**
 * 校验版本令牌后按路径修改设置文件。
 *
 * @remarks
 * 这是界面写入与外部编辑共存的唯一写入口：先读当前字节比对令牌，再把编辑应用到该基线，
 * 再自检结果，最后原子替换。任一步失败都不改动磁盘。
 *
 * @param filePath - 设置文件绝对路径。
 * @param expected - 调用方读取时得到的版本令牌。
 * @param edits - 需要应用的编辑。
 * @returns 写入后的版本令牌。
 * @throws SettingsFileConflictError 令牌与磁盘不一致或文件已不存在。
 * @throws SettingsFileError 修改结果不可解析。
 * @example
 * ```ts
 * await updateSettingsFile(file, snapshot.version, [{ path: ["context", "epochLimitTokens"], value: 96000 }]);
 * ```
 */
export async function updateSettingsFile(
    filePath: string,
    expected: SettingsFileVersion,
    edits: readonly SettingsEdit[],
    allowCreation = false,
): Promise<SettingsFileVersion> {
    return serialize(filePath, async () => {
        const create = allowCreation && expected.mtimeMs === MISSING_SETTINGS_VERSION.mtimeMs
            && expected.sha256 === MISSING_SETTINGS_VERSION.sha256;
        const existing = await readFile(filePath, "utf8").catch((error: unknown) => {
            if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
            return undefined;
        });
        if (existing === undefined && !create) throw new SettingsFileConflictError(expected, undefined);
        if (existing !== undefined && (create || digestOf(existing) !== expected.sha256)) {
            throw new SettingsFileConflictError(expected, {
                mtimeMs: (await stat(filePath)).mtimeMs,
                sha256: digestOf(existing),
            });
        }
        const next = applySettingsEdits(existing ?? EMPTY_SETTINGS_TEXT, edits);
        parseSettingsText(next);
        try {
            await writeAtomic(filePath, next, create);
        } catch (error) {
            if (create && (error as NodeJS.ErrnoException).code === "EEXIST") {
                throw new SettingsFileConflictError(expected, undefined);
            }
            throw error;
        }
        return { mtimeMs: (await stat(filePath)).mtimeMs, sha256: digestOf(next) };
    });
}

function serialize<Result>(filePath: string, action: () => Promise<Result>): Promise<Result> {
    const previous = queues.get(filePath) ?? Promise.resolve();
    const result = previous.then(action, action);
    queues.set(filePath, result.then(() => undefined, () => undefined));
    return result;
}

function digestOf(text: string): string {
    return createHash("sha256").update(text, "utf8").digest("hex");
}

async function writeAtomic(filePath: string, text: string, createOnly = false): Promise<void> {
    await mkdir(dirname(filePath), { recursive: true, mode: 0o700 });
    const temporary = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
    try {
        await writeFile(temporary, text, { encoding: "utf8", mode: 0o600, flag: "wx" });
        if (createOnly) await link(temporary, filePath);
        else await rename(temporary, filePath);
        if (process.platform !== "win32") await chmod(filePath, 0o600);
    } finally {
        await unlink(temporary).catch(() => undefined);
    }
}

function diagnosticsOf(text: string, errors: readonly ParseError[]): readonly SettingsDiagnostic[] {
    return errors.map((error) => ({
        message: printParseErrorCode(error.error),
        ...positionOf(text, error.offset),
    }));
}

function positionOf(text: string, offset: number): { readonly line: number; readonly column: number } {
    const line = text.slice(0, offset).split("\n").length;
    return { line, column: offset - text.lastIndexOf("\n", offset - 1) };
}
