import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const appRoot = dirname(dirname(fileURLToPath(import.meta.url)));

/** 打包固定使用的 Node 版本。 */
export const NODE_VERSION = "22.22.2";

const binariesDir = join(appRoot, "src-tauri", "binaries");
const cacheDir = join(binariesDir, ".cache");

// 官方 SHASUMS256.txt：https://nodejs.org/dist/v22.22.2/SHASUMS256.txt
const targets = {
    "darwin-arm64": {
        triple: "aarch64-apple-darwin",
        sha256: "db4b275b83736df67533529a18cc55de2549a8329ace6c7bcc68f8d22d3c9000",
    },
    "linux-x64": {
        triple: "x86_64-unknown-linux-gnu",
        sha256: "978978a635eef872fa68beae09f0aad0bbbae6757e444da80b570964a97e62a3",
    },
};

/**
 * 下载并校验 Tauri `externalBin` 使用的 Node 运行时。
 *
 * @remarks
 * 从本机构建平台选择归档。归档按固定的官方 SHA-256 校验，缓存命中时也重新校验。
 * 每次从已验证归档提取 Node，交付可执行文件。不在此处签名。
 *
 * @returns 交付给 `bundle.externalBin` 的可执行文件绝对路径。
 * @throws 平台不受支持、下载或校验失败、或 Node 无法启动时抛出。
 * @example
 * ```js
 * const binary = await ensureNodeBinary();
 * ```
 */
export async function ensureNodeBinary() {
    const platform = `${process.platform}-${process.arch}`;
    const target = targets[platform];
    if (target === undefined) throw new Error(`No bundled Node target for ${platform}`);
    const distName = `node-v${NODE_VERSION}-${platform}`;
    const archiveName = `${distName}.tar.gz`;
    const archivePath = join(cacheDir, archiveName);
    const downloadUrl = `https://nodejs.org/dist/v${NODE_VERSION}/${archiveName}`;
    const destination = join(binariesDir, `lazygoal-node-${target.triple}`);
    await mkdir(cacheDir, { recursive: true });

    if (existsSync(archivePath) && await sha256(archivePath) !== target.sha256) {
        await rm(archivePath, { force: true });
    }
    if (!existsSync(archivePath)) {
        process.stdout.write(`Downloading ${downloadUrl}\n`);
        await download(downloadUrl, archivePath);
    }
    const actual = await sha256(archivePath);
    if (actual !== target.sha256) {
        await rm(archivePath, { force: true });
        throw new Error(`Node archive checksum mismatch: expected ${target.sha256}, got ${actual}`);
    }

    // 替换而不是写入目标文件；Linux 预览可能仍在使用上一次准备的 Node。
    const staging = await mkdtemp(join(cacheDir, "node-"));
    try {
        const nodeEntry = `${distName}/bin/node`;
        await execFileAsync("tar", ["-xzf", archivePath, "-C", staging, nodeEntry]);
        const node = join(staging, nodeEntry);
        await chmod(node, 0o755);
        await rename(node, destination);
    } finally {
        await rm(staging, { recursive: true, force: true });
    }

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
