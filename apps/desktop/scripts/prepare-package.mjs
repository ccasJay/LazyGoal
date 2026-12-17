import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { ensureNodeBinary } from "./fetch-node.mjs";

const execFileAsync = promisify(execFile);

const appRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repositoryRoot = dirname(dirname(appRoot));
const sidecarBin = join(repositoryRoot, "apps", "goal-server", "build", "sidecar", "bin");
const ripgrep = join(sidecarBin, "rg");

/**
 * 准备 Tauri 打包所需的可执行文件。
 *
 * @remarks
 * Node 由 {@link ensureNodeBinary} 下载、校验并复制为 `externalBin` 产物；随 sidecar
 * 分发的 `rg` 和文件元数据辅助程序在 macOS 上在此完成 ad-hoc 签名，因为 Tauri 只签 `Contents/MacOS` 下的二进制，
 * 资源的签名必须提前完成。Node 与应用的签名、entitlements 由 Tauri 打包时统一
 * 处理。sidecar 产物必须先构建，否则直接失败并提示构建命令。重复执行结果一致。
 *
 * @returns 无返回值；成功时打印下一步的打包命令。
 * @throws sidecar 产物缺失或签名失败时抛出。
 * @example
 * ```sh
 * npm --prefix apps/goal-server run build:sidecar
 * npm --prefix apps/desktop run prepare-package
 * ```
 */
async function preparePackage() {
    const node = await ensureNodeBinary();
    if (!existsSync(ripgrep)) {
        throw new Error(
            `sidecar build is missing ${ripgrep}; run \`npm --prefix apps/goal-server run build:sidecar\` first`,
        );
    }
    if (process.platform === "darwin") {
        for (const binary of [ripgrep, join(sidecarBin, "goal-file-metadata")]) {
            await execFileAsync("codesign", ["--force", "--sign", "-", binary]);
            await execFileAsync("codesign", ["--verify", "--strict", binary]);
        }
    }
    await execFileAsync(ripgrep, ["--version"]);
    const bundle = process.platform === "linux" ? "deb" : "app";
    process.stdout.write(
        `Packaging inputs are ready.\n  Node: ${node}\n  rg: ${ripgrep}\n`
        + `Next: npm --prefix apps/desktop run tauri -- build --bundles ${bundle}\n`,
    );
}

await preparePackage();
