import { chmod, link, mkdir, rename, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";

/** 同一文件的写操作队列；键为绝对路径。 */
const queues = new Map<string, Promise<unknown>>();

/**
 * 按文件路径串行执行一次读改写。
 *
 * @remarks
 * 同一路径上的写入按调用顺序执行，前一次失败不阻止后续写入。串行范围只覆盖本进程，
 * 不代替跨进程锁；需要与外部编辑器共存的文件另需版本令牌校验。
 *
 * @param filePath - 目标文件的绝对路径。
 * @param action - 在该路径独占期间执行的动作。
 * @returns `action` 的结果；失败时原样传播其错误。
 * @example
 * ```ts
 * await serializeFileWrite(file, async () => {
 *     const projects = await readProjectRegistry(file);
 *     await writeProjectRegistry(file, [...projects, entry]);
 * });
 * ```
 */
export function serializeFileWrite<Result>(
    filePath: string,
    action: () => Promise<Result>,
): Promise<Result> {
    const previous = queues.get(filePath) ?? Promise.resolve();
    const result = previous.then(action, action);
    queues.set(filePath, result.then(() => undefined, () => undefined));
    return result;
}

/**
 * 以同目录临时文件原子替换写入文件。
 *
 * @remarks
 * 临时文件以独占方式创建，权限为 `0o600`；替换后再次校正权限。失败时删除临时文件，
 * 目标文件保持原内容。`createOnly` 用于首次创建：目标已存在时通过硬链接失败而不是覆盖。
 *
 * @param filePath - 目标文件的绝对路径；父目录不存在时按 `0o700` 创建。
 * @param text - 完整文件内容。
 * @param createOnly - 为 `true` 时只在目标不存在时创建。
 * @returns 替换完成后的 Promise。
 * @throws 临时文件写入、链接或替换失败时传播底层文件系统错误。
 * @example
 * ```ts
 * await writeFileAtomic(file, `${JSON.stringify(document, null, 2)}\n`);
 * ```
 */
export async function writeFileAtomic(
    filePath: string,
    text: string,
    createOnly = false,
): Promise<void> {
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
