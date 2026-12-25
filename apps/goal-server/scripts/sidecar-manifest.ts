import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PACKAGED_DELEGATION_ENTRY, PACKAGED_DESKTOP_ENTRY, PACKAGED_WORKER_ENTRY } from "../src/packaging-paths";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** 仓库根目录；{@link SidecarAsset.source} 相对于它解析。 */
export const REPOSITORY_ROOT = resolve(appRoot, "..", "..");

/** sidecar 打包产物的默认输出目录；已被 `.gitignore` 的 `build/` 覆盖。 */
export const SIDECAR_OUTPUT_DIR = join(appRoot, "build", "sidecar");

/**
 * 打包时生成的一个独立 Node 进程入口。
 *
 * @example
 * ```ts
 * const entry: SidecarEntry = {
 *     entryPoint: "/repo/apps/goal-server/src/worker-process-entry.ts",
 *     outfile: "worker-process-entry.mjs",
 * };
 * ```
 */
export interface SidecarEntry {
    /** 源码入口的绝对路径。 */
    readonly entryPoint: string;
    /** 产物文件名，位于输出目录根部。 */
    readonly outfile: string;
}

/**
 * 各入口必须放在同一目录：Worker 由 sidecar 以同目录的 `.mjs` 作为入口启动，
 * 并且各入口读取同一份资产。
 */
export const SIDECAR_ENTRIES: readonly SidecarEntry[] = [
    {
        entryPoint: join(appRoot, "src", "desktop-sidecar-entry.ts"),
        outfile: PACKAGED_DESKTOP_ENTRY,
    },
    {
        entryPoint: join(appRoot, "src", "runtime", "delegation-worker-process.ts"),
        outfile: PACKAGED_DELEGATION_ENTRY,
    },
    {
        entryPoint: join(appRoot, "src", "worker-process-entry.ts"),
        outfile: PACKAGED_WORKER_ENTRY,
    },
];

/**
 * 运行时通过 `new URL(specifier, import.meta.url)` 读取的资产。
 *
 * @remarks
 * bundle 之后 `import.meta.url` 指向产物文件本身，因此所有 specifier 都相对于
 * 输出目录而不是源码目录。`specifier` 必须与源码中的字面量逐字一致，资源不能在
 * 产物中保留源码的子目录结构。
 *
 * @example
 * ```ts
 * const asset: SidecarAsset = {
 *     source: "packages/sandbox/src/program-worker.cjs",
 *     specifier: "./program-worker.cjs",
 * };
 * ```
 */
export interface SidecarAsset {
    /** 源文件，相对仓库根目录。 */
    readonly source: string;
    /** 产物中的相对路径，以 `./` 开头且不含 `..`。 */
    readonly specifier: string;
}

/** 当前运行时读取的全部 bundle 资产。 */
export const SIDECAR_ASSETS: readonly SidecarAsset[] = [
    { source: "apps/goal-server/src/supervision/ledger.mjs", specifier: "./ledger.mjs" },
    { source: "apps/goal-server/src/supervision/collaboration.mjs", specifier: "./collaboration.mjs" },
    { source: "apps/goal-server/src/supervision/database-worker.mjs", specifier: "./database-worker.mjs" },
    {
        source: "packages/prompt-bundle/src/global-system-prompt/global-overview@1.njk",
        specifier: "./global-overview@1.njk",
    },
    {
        source: "packages/prompt-bundle/src/step-prompt/agent-decision@1.njk",
        specifier: "./agent-decision@1.njk",
    },
    {
        source: "packages/prompt-bundle/src/step-prompt/agent-think@1.njk",
        specifier: "./agent-think@1.njk",
    },
    {
        source: "packages/prompt-bundle/src/context-compaction/context-compaction@1.njk",
        specifier: "./context-compaction@1.njk",
    },
    {
        source: "packages/prompt-bundle/src/prompting/profile@1.njk",
        specifier: "./prompting/profile@1.njk",
    },
    {
        source: "packages/prompt-bundle/src/prompting/authorized-tools@1.njk",
        specifier: "./prompting/authorized-tools@1.njk",
    },
    {
        source: "packages/prompt-bundle/src/prompting/run-mode@1.njk",
        specifier: "./prompting/run-mode@1.njk",
    },
    {
        source: "packages/prompt-bundle/src/prompting/goal-plan@1.njk",
        specifier: "./prompting/goal-plan@1.njk",
    },
    {
        source: "packages/prompt-bundle/src/prompting/working-memory@1.njk",
        specifier: "./prompting/working-memory@1.njk",
    },
    {
        source: "packages/prompt-bundle/src/prompting/goal-context-navigation@1.njk",
        specifier: "./prompting/goal-context-navigation@1.njk",
    },
    {
        source: "packages/spec-writing/src/assets/spec-probes.md",
        specifier: "./assets/spec-probes.md",
    },
    {
        source: "packages/spec-writing/src/assets/spec-prompt.md",
        specifier: "./assets/spec-prompt.md",
    },
    {
        source: "packages/spec-writing/src/assets/spec-template.md",
        specifier: "./assets/spec-template.md",
    },
    {
        source: "packages/browser/src/goal-file-commit.mjs",
        specifier: "./goal-file-commit.mjs",
    },
    {
        source: "packages/sandbox/src/program-worker.cjs",
        specifier: "./program-worker.cjs",
    },
];
