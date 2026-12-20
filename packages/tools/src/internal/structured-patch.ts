/** 一段按原文精确匹配的更新。锚点用于定位锚点行之后的内容。 */
export interface PatchHunk {
    readonly lines: readonly string[];
    readonly anchor?: string;
    readonly endOfFile?: boolean;
}

/** 两种补丁语法解析后共用的文件操作。 */
export interface ParsedFilePatch {
    readonly oldFileName?: string | undefined;
    readonly newFileName?: string | undefined;
    readonly hunks: readonly PatchHunk[];
    readonly isBinary?: boolean;
    readonly isRename?: boolean;
    readonly isCopy?: boolean;
    readonly isCreate?: boolean;
    readonly isDelete?: boolean;
    readonly newMode?: string | number;
    readonly deleteWholeFile?: boolean;
}

/**
 * 解析带 Begin Patch 标记的补丁。保留原始行内容，所有目标仍由调用方统一预检。
 *
 * @param patch - 包含起止标记的补丁文本。
 * @returns 按输入顺序排列的文件变更。
 * @throws 补丁结构不完整、包含不支持的移动或缺少行前缀时抛出异常。
 */
export function parseStructuredPatch(patch: string): readonly ParsedFilePatch[] {
    const lines = patch.replace(/\r\n/gu, "\n").split("\n");
    while (lines[0]?.trim() === "") lines.shift();
    while (lines.at(-1)?.trim() === "") lines.pop();
    if (lines.shift() !== "*** Begin Patch" || lines.pop() !== "*** End Patch") {
        throw new Error("Structured patch requires *** Begin Patch and *** End Patch.");
    }

    const files: ParsedFilePatch[] = [];
    let index = 0;
    while (index < lines.length) {
        const headerLine = lines[index++]!;
        if (headerLine.startsWith("*** Move to:")) throw new Error("Moving files is not supported by apply_patch.");
        const header = /^\*\*\* (Add|Update|Delete) File: (.+)$/u.exec(headerLine);
        if (header === null) throw new Error(`Expected a file header at line ${index + 1}.`);
        const operation = header[1]!;
        const path = header[2]!;
        if (path.trim() !== path || path.includes("\0")) throw new Error("Invalid patch target path.");

        if (operation === "Delete") {
            files.push({ oldFileName: `a/${path}`, newFileName: "/dev/null", hunks: [], deleteWholeFile: true });
            continue;
        }

        if (operation === "Add") {
            const added: string[] = [];
            while (index < lines.length && !lines[index]!.startsWith("*** ")) {
                const line = lines[index++]!;
                if (!line.startsWith("+")) throw new Error("Added file lines must start with +.");
                added.push(line);
            }
            files.push({
                oldFileName: "/dev/null",
                newFileName: `b/${path}`,
                hunks: added.length === 0 ? [] : [{ lines: added }],
            });
            continue;
        }

        const hunks: PatchHunk[] = [];
        let current: { lines: string[]; anchor?: string; endOfFile?: boolean } | undefined;
        function finishHunk(): void {
            if (current === undefined) return;
            if (!current.lines.some(line => line.startsWith("+") || line.startsWith("-"))) {
                throw new Error("An update hunk must contain an added or removed line.");
            }
            hunks.push(current);
            current = undefined;
        }

        while (index < lines.length) {
            const line = lines[index]!;
            if (line === "*** End of File") {
                if (current === undefined) throw new Error("End of File requires an update hunk.");
                current.endOfFile = true;
                index++;
                finishHunk();
                break;
            }
            if (line.startsWith("*** ")) break;
            index++;
            if (line === "@@" || line.startsWith("@@ ")) {
                finishHunk();
                current = { lines: [], ...(line.length > 2 ? { anchor: line.slice(3) } : {}) };
                continue;
            }
            const content = line === "" ? " " : line;
            if (!/^[ +\-]/u.test(content)) throw new Error("Update lines must start with a space, + or -.");
            current ??= { lines: [] };
            current.lines.push(content);
        }
        finishHunk();
        if (hunks.length === 0) throw new Error(`Update for ${path} contains no hunks.`);
        files.push({ oldFileName: `a/${path}`, newFileName: `b/${path}`, hunks });
    }
    if (files.length === 0) throw new Error("Structured patch contains no file changes.");
    return files;
}
