import { createHash } from "node:crypto";

/**
 * 计算源码正文的 SHA-256 指纹。
 *
 * @remarks
 * 指纹只绑定文件正文，不包含路径或时间；同一内容在不同运行中得到相同值。快照写入与
 * 架构扫描使用同一函数，比较结果为 `current` 或 `stale`。
 *
 * @param sourceText - 源文件的完整正文。
 * @returns 小写十六进制 SHA-256 字符串。
 *
 * @example
 * ```ts
 * const fingerprint = hashSource("export const value = 1;\n");
 * ```
 */
export function hashSource(sourceText: string): string {
    return createHash("sha256").update(sourceText, "utf8").digest("hex");
}
