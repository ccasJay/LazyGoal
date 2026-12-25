import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** 仓库根目录；{@link SidecarAsset.source} 相对于它解析。 */
export const REPOSITORY_ROOT = resolve(appRoot, "..", "..");

/** sidecar 打包产物的默认输出目录；已被 `.gitignore` 的 `build/` 覆盖。 */
export const SIDECAR_OUTPUT_DIR = join(appRoot, "build", "sidecar");

export const SIDECAR_ENTRIES = [
    {entryPoint:join(appRoot,"src/desktop-sidecar-entry.ts"),outfile:"desktop-sidecar.mjs"},
];
export const SIDECAR_ASSETS = ["database-worker.mjs","ledger.mjs","collaboration.mjs","conversation.mjs"].map(name=>({
    source:"apps/goal-server/src/supervision/"+name,
    specifier:"./"+name
}));
