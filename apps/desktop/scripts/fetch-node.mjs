import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { chmod, copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const appRoot = dirname(dirname(fileURLToPath(import.meta.url)));

/** 打包固定使用的 Node 版本。 */
export const NODE_VERSION = "22.22.2";

const TARGET_TRIPLE = "aarch64-apple-darwin";
const DIST_NAME = `node-v${NODE_VERSION}-darwin-arm64`;
const ARCHIVE_NAME = `${DIST_NAME}.tar.gz`;
// node-v22.22.2-darwin-arm64.tar.gz from https://nodejs.org/dist/v22.22.2/SHASUMS256.txt.
const ARCHIVE_SHA256 = "db4b275b83736df67533529a18cc55de2549a8329ace6c7bcc68f8d22d3c9000";
const DOWNLOAD_URL = `https://nodejs.org/dist/v${NODE_VERSION}/${ARCHIVE_NAME}`;

const binariesDir = join(appRoot, "src-tauri", "binaries");
const cacheDir = join(binariesDir, ".cache");
const archivePath = join(cacheDir, ARCHIVE_NAME);
const extractedBinary = join(cacheDir, DIST_NAME, "bin", "node");
const destination = join(binariesDir, `lazygoal-node-${TARGET_TRIPLE}`);

/**
 * 下载并校验 Tauri `externalBin` 使用的 Node 运行时。
 *
 * @remarks
 * 只支持 macOS arm64。归档按官方 SHA-256 校验后才解压；缓存命中时重新校验归档，
 * 失败就丢弃并重新下载。复制出的二进制保持可执行权限；签名与 JIT entitlement 由
 * Tauri 打包时统一处理，这里不预签。重复执行结果一致。
 *
 * @returns 交付给 `bundle.externalBin` 的可执行文件绝对路径。
 * @throws 平台不受支持、下载或校验失败、或 Node 无法启动时抛出。
 * @example
 * ```js
 * const binary = await ensureNodeBinary();
 * ```
 */
export async function ensureNodeBinary() {
    if (process.platform !== "darwin" || process.arch !== "arm64") {
        throw new Error(`packaging is only implemented for macOS arm64, found ${process.platform} ${process.arch}`);
    }
    await mkdir(cacheDir, { recursive: true });

    if (existsSync(archivePath) && await sha256(archivePath) !== ARCHIVE_SHA256) {
        await rm(archivePath, { force: true });
    }
    if (!existsSync(archivePath)) {
        process.stdout.write(`Downloading ${DOWNLOAD_URL}\n`);
        await download(DOWNLOAD_URL, archivePath);
    }
    const actual = await sha256(archivePath);
    if (actual !== ARCHIVE_SHA256) {
        await rm(archivePath, { force: true });
        throw new Error(`Node archive checksum mismatch: expected ${ARCHIVE_SHA256}, got ${actual}`);
    }

    if (!existsSync(extractedBinary)) {
        await execFileAsync("tar", ["-xzf", archivePath, "-C", cacheDir]);
    }

    await mkdir(binariesDir, { recursive: true });
    await copyFile(extractedBinary, destination);
    await chmod(destination, 0o755);

    const { stdout } = await execFileAsync(destination, ["--version"], { encoding: "utf8" });
    if (stdout.trim() !== `v${NODE_VERSION}`) {
        throw new Error(`Node runtime reported ${stdout.trim()}, expected v${NODE_VERSION}`);
    }
    return destination;
}

async function download(url, file) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Node download failed with HTTP ${response.status}`);
    await writeFile(file, Buffer.from(await response.arrayBuffer()));
}

async function sha256(file) {
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    return hash.digest("hex");
}

if (process.argv[1] !== undefined && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
    const binary = await ensureNodeBinary();
    process.stdout.write(`Node ${NODE_VERSION} is ready at ${binary}\n`);
}
