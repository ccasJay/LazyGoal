import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const CJK_PATTERN = /[\u4e00-\u9fff]/u;
const CHECKED_TOOL_FILES = [
    "bash.ts",
    "edit-file.ts",
    "write-file.ts",
    "read-file.ts",
] as const;

test("tool validation and runtime error messages contain no CJK text", () => {
    const srcRoot = join(import.meta.dirname, "..", "src");
    const violations: string[] = [];

    for (const file of CHECKED_TOOL_FILES) {
        const lines = readFileSync(join(srcRoot, file), "utf8").split("\n");
        lines.forEach((line, index) => {
            const trimmed = line.trim();
            if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return;
            const code = line.replace(/\/\/.*$/u, "");
            if (/(?:invalidInput\(|message:|render:|summary:|alternativePathHint\s*=)/u.test(code) && CJK_PATTERN.test(code)) {
                violations.push(`${file}:${index + 1}: ${trimmed}`);
            }
        });
    }

    assert.deepEqual(violations, [], `Found CJK text in tool error/validation messages:\n${violations.join("\n")}`);
});
