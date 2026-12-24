import { execFileSync } from "node:child_process";
import { chmod, copyFile, mkdir, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

import { build } from "esbuild";
import { packageCodex } from "./package-codex";

import { PACKAGED_RIPGREP } from "../src/packaging-paths";
import {
    REPOSITORY_ROOT,
    SIDECAR_ASSETS,
    SIDECAR_ENTRIES,
    SIDECAR_OUTPUT_DIR,
    type SidecarEntry,
} from "./sidecar-manifest";

/**
 * 构建 sidecar 与 Worker 入口并把运行时资产复制到同一目录。
 *
 * @remarks
 * 每个入口打成单文件 ESM，只把 Node 内建模块保留为外部依赖。资产复制到清单中
 * `specifier` 指定的位置，因此产物可以直接作为 Tauri 的 `bundle.resources` 目录。构建先清空输出目录，再在返回前校验每一个文件都存在
 * 且非空。函数不下载 Node 二进制；sidecar 的可执行文件由 Tauri `externalBin` 提供。
 *
 * @param options - 可选的输出目录；省略时使用 {@link SIDECAR_OUTPUT_DIR}。
 * @returns 完成校验的输出目录。
 * @throws 资产路径逃逸输出目录、打包失败、或产物缺失时抛出。
 * @example
 * ```ts
 * const outputDir = await buildSidecar();
 * ```
 */
export async function buildSidecar(options: {
    readonly outputDir?: string;
} = {}): Promise<string> {
    const outputDir = resolve(options.outputDir ?? SIDECAR_OUTPUT_DIR);
    await buildRuntimeBundles(outputDir, SIDECAR_ENTRIES);
    await packageCodex(outputDir);
    if (process.platform === "darwin") {
        execFileSync("/usr/bin/cc", [
            "-std=c11", "-D_DARWIN_C_SOURCE", "-O2", "-Wall", "-Wextra", "-Werror",
            join(REPOSITORY_ROOT, "packages/browser/src/goal-file-metadata.c"),
            "-o", join(outputDir, "bin/goal-file-metadata"),
        ], { stdio: "inherit" });
    }
    await verifySidecarBuild(outputDir);
    return outputDir;
}

/**
 * 构建指定入口及其共同运行时资源。调用方独占产物目录，旧产物会被清除。
 *
 * @param outputDir - 构建专用的绝对目录。
 * @param entries - 入口与其目标文件。
 * @example
 * ```ts
 * await buildRuntimeBundles("/tmp/example", [{ entryPoint: "/repo/cli.ts", outfile: "cli.mjs" }]);
 * ```
 */
export async function buildRuntimeBundles(outputDir: string, entries: readonly SidecarEntry[]): Promise<void> {
    await rm(outputDir, { recursive: true, force: true });
    await mkdir(outputDir, { recursive: true });

    for (const entry of entries) {
        await build({
            entryPoints: [entry.entryPoint],
            outfile: join(outputDir, entry.outfile),
            bundle: true,
            platform: "node",
            format: "esm",
            target: "node22",
            // 优先 ESM 入口：CJS/UMD 入口把 `require` 作为值传给工厂，打包后只剩
            // 运行时的相对 require，无法再被内联（例如 jsonc-parser）。
            mainFields: ["module", "main"],
            // 被内联的 CJS 依赖仍会用 require 读取 Node 内建模块；ESM 产物需要显式提供
            // 一个基于产物位置的 require。
            banner: {
                js: 'import { createRequire as __lazygoalCreateRequire } from "node:module";'
                    + " const require = __lazygoalCreateRequire(import.meta.url);",
            },
            logLevel: "warning",
        });
    }

    for (const asset of SIDECAR_ASSETS) {
        const destination = join(outputDir, asset.specifier);
        if (!destination.startsWith(`${outputDir}${sep}`)) {
            throw new Error(`Sidecar asset escapes the output directory: ${asset.specifier}`);
        }
        await mkdir(dirname(destination), { recursive: true });
        await copyFile(join(REPOSITORY_ROOT, asset.source), destination);
    }

    const ripgrepDestination = join(outputDir, PACKAGED_RIPGREP);
    await mkdir(dirname(ripgrepDestination), { recursive: true });
    await copyFile(resolveRipgrepBinary(), ripgrepDestination);
    await chmod(ripgrepDestination, 0o755);
}

/**
 * 解析随包提供的 ripgrep 二进制。
 *
 * @remarks
 * 从 `packages/tools` 的依赖解析当前平台的可选包；缺失时构建失败，不产出没有
 * 搜索二进制的产物。当前只覆盖 POSIX 平台，Windows 的平台包命名与产物名留待
 * 真正的 Windows 打包需求出现时再处理。
 *
 * @returns `rg` 可执行文件的绝对路径。
 * @throws 平台不受支持或对应平台包未安装时抛出。
 * @example
 * ```ts
 * const binary = resolveRipgrepBinary();
 * ```
 */
function resolveRipgrepBinary(): string {
    if (process.platform === "win32") {
        throw new Error("Bundled ripgrep is not packaged for win32");
    }
    const toolsRequire = createRequire(join(REPOSITORY_ROOT, "packages", "tools", "package.json"));
    const platformPackage = `@vscode/ripgrep-${process.platform}-${process.arch}`;
    try {
        return toolsRequire.resolve(`${platformPackage}/bin/rg`);
    } catch {
        throw new Error(
            `Missing ${platformPackage}; install the optional dependency for this platform before building the sidecar`,
        );
    }
}

/**
 * 校验产物中的入口与资产都存在且非空。
 *
 * @param outputDir - 待校验的产物目录；省略时使用 {@link SIDECAR_OUTPUT_DIR}。
 * @throws 任一文件缺失或为空时列出全部缺失项并抛出。
 * @example
 * ```ts
 * await verifySidecarBuild();
 * ```
 */
export async function verifySidecarBuild(outputDir: string = SIDECAR_OUTPUT_DIR): Promise<void> {
    const expected = [
        ...SIDECAR_ENTRIES.map((entry) => entry.outfile),
        ...SIDECAR_ASSETS.map((asset) => asset.specifier),
        PACKAGED_RIPGREP,
        "codex/bin/codex", "codex/codex-package.json", "licenses/codex-LICENSE", "licenses/codex-NOTICE", "licenses/a2a-LICENSE",
        ...(process.platform === "darwin" ? ["bin/goal-file-metadata"] : []),
    ];
    if (new Set(expected).size !== expected.length) {
        throw new Error("Sidecar output paths must be unique");
    }
    const missing: string[] = [];
    for (const relative of expected) {
        const stats = await stat(join(outputDir, relative)).catch(() => undefined);
        if (stats === undefined || !stats.isFile() || stats.size === 0) missing.push(relative);
    }
    if (missing.length > 0) {
        throw new Error(`Sidecar build is incomplete: ${missing.join(", ")}`);
    }
}

if (process.argv[1] !== undefined && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
    const outputDir = await buildSidecar();
    process.stdout.write(
        `Sidecar build complete: ${outputDir} `
        + `(${SIDECAR_ENTRIES.length} bundles, ${SIDECAR_ASSETS.length} assets, bundled rg)\n`,
    );
}
