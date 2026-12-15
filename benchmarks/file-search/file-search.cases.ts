import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** 固定检索范围，避免当前工作区改动、答案文件或历史记录进入模型可见目录。 */
export const revision = "8558bf07e55de12d7b15a020e9c76f1629bdd780";
const modules = ["apps/goal-board", "apps/goal-server", "packages/config", "packages/tools", "packages/sandbox"];

export type SearchCase = {
    id: string;
    source: string;
    intent: string;
    targets: { path: string; anchor: string }[];
    replay: { tool: "find_files" | "search_code"; input: { pattern: string } | { query: string } }[];
};

export function taskIntent(task: SearchCase): string {
    return [
        task.intent,
        "",
        "Locate files efficiently using the available read-only tools. Verify each submitted path with tool results.",
        "Return only a JSON array of repository-relative file paths, with no prose, Markdown or line numbers.",
    ].join("\n");
}

export const cases: SearchCase[] = [
    {
        id: "file-name",
        source: "Find the settings tests before changing the settings API.",
        intent: "I need to rerun just the settings tests in the UI. In the goal-board app, find all test files whose basename starts with settings- and ends in .test.ts or .test.tsx.",
        targets: [
            { path: "apps/goal-board/test/settings-file-api.test.ts", anchor: "settings" },
            { path: "apps/goal-board/test/settings-providers.test.tsx", anchor: "deleteConnectionConfirmation" },
            { path: "apps/goal-board/test/settings-reconciliation.test.ts", anchor: "settings" },
        ],
        replay: [{ tool: "find_files", input: { pattern: "apps/goal-board/**/settings-*.test.ts*" } }],
    },
    {
        id: "error-origin",
        source: "Provider deletion rejected in Settings (8558bf07).",
        intent: 'Deleting a provider failed with "selection references an undeclared connection". Find the source file that constructs the "references an undeclared connection" diagnostic, excluding tests and UI consumers.',
        targets: [
            { path: "packages/config/src/settings-config.ts", anchor: "references an undeclared connection" },
        ],
        replay: [{ tool: "search_code", input: { query: "references an undeclared connection" } }],
    },
    {
        id: "search-limit",
        source: "Partial search results for oversized files (6d8e290c).",
        intent: "A source text search skips files larger than 256 KiB. Which production file actually enforces that per-file limit? Exclude callers, tests and the file-name search implementation.",
        targets: [
            { path: "packages/tools/src/search-code.ts", anchor: "file.stats.size > MAX_FILE_BYTES" },
        ],
        replay: [{ tool: "search_code", input: { query: "256 * 1024" } }],
    },
    {
        id: "long-line",
        source: "Repeated segments when reading long lines (d968d4b2).",
        intent: "Reading a very long line in several pages used to return the same segment repeatedly. Find both the tool implementation that advances the offset inside a line and the regression test file that checks pagination across multiple pages of that line.",
        targets: [
            { path: "packages/tools/src/read-file.ts", anchor: "charOffsetInLine: charOffsetInLine + allowed" },
            { path: "packages/tools/test/read-file.test.ts", anchor: "长行跨多页续读" },
        ],
        replay: [{ tool: "search_code", input: { query: "charOffsetInLine" } }],
    },
    {
        id: "provider-delete",
        source: "Deletion of a connection referenced by GEPA (8558bf07).",
        intent: "Trace the fix for deleting a connection still used by GEPA. Locate exactly three files: the UI component that tells the user which selections will be cleared, the server implementation that clears them in the same write, and the server regression test that verifies unrelated selections survive.",
        targets: [
            { path: "apps/goal-board/src/components/SettingsPage.tsx", anchor: "This will also clear" },
            { path: "apps/goal-server/src/host-settings-ports.ts", anchor: "referencesDeleted(document.gepaReflection)" },
            { path: "apps/goal-server/test/settings-provider-creation.test.ts", anchor: "deleting a connection clears only its GEPA selections" },
        ],
        replay: [
            { tool: "search_code", input: { query: "This will also clear" } },
            { tool: "search_code", input: { query: "gepaReflection" } },
            { tool: "search_code", input: { query: "deleting a connection clears" } },
        ],
    },
];

export function corpus() {
    const roots = modules.flatMap(name => [`${name}/src`, `${name}/test`]);
    const tree = execFileSync("git", ["ls-tree", "-rz", revision, "--", ...roots], { encoding: "utf8" });
    const files = tree.split("\0").flatMap(entry => {
        const [metadata, path] = entry.split("\t");
        if (!metadata?.startsWith("100644 blob ") || !path?.match(/\.tsx?$/) || path.includes("/generated/")) return [];
        return [path];
    });
    if (!files.length) throw new Error("The pinned source corpus is empty.");
    const archive = execFileSync("git", ["archive", "--format=tar", revision, "--", ...files], {
        maxBuffer: 16 * 1024 * 1024,
    });
    return {
        size: files.length,
        unpack(workspace: string) {
            execFileSync("tar", ["-xf", "-", "-C", workspace], { input: archive });
        },
    };
}

export async function verifyTargets(task: SearchCase, workspace: string) {
    const paths = new Set(task.targets.map(target => target.path));
    if (!paths.size || paths.size !== task.targets.length) throw new Error(`${task.id}: empty or duplicate targets.`);
    for (const { path, anchor } of task.targets) {
        if (!anchor || !(await readFile(join(workspace, path), "utf8")).includes(anchor)) {
            throw new Error(`${task.id}: missing anchor in ${path}`);
        }
    }
}
