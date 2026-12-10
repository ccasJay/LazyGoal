#!/usr/bin/env node

import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** 精确版本号；范围或标签规范返回 `undefined`，因为无法在不解析语义化版本的前提下判定是否满足。 */
function exactVersion(spec) {
    return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(spec) ? spec : undefined;
}

/**
 * 列出需要校验的安装根：仓库根与每个自带 `package-lock.json` 的 app。
 *
 * @remarks
 * `packages/*` 与 `apps/goal-server` 不独立安装，其依赖由上层 `node_modules` 解析，
 * 因此不参与校验。没有 lock 的目录同样排除，避免把「从未声明依赖」误报成缺失。
 */
async function installRoots(projectRoot) {
    const roots = [projectRoot];
    const apps = join(projectRoot, "apps");
    if (existsSync(apps)) {
        const entries = await readdir(apps, { withFileTypes: true });
        for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
            if (!entry.isDirectory()) continue;
            const directory = join(apps, entry.name);
            if (existsSync(join(directory, "package-lock.json"))) roots.push(directory);
        }
    }
    return roots;
}

/**
 * 读取安装根声明的依赖与 lock 锁定的版本。
 *
 * @remarks
 * 只取 `dependencies` 与 `devDependencies`。`optionalDependencies` 允许按平台或安装结果缺席，
 * `peerDependencies` 由消费方提供，两者都不属于该根必须就绪的包。
 */
async function declaredDependencies(directory) {
    const manifest = JSON.parse(await readFile(join(directory, "package.json"), "utf8"));
    const lock = JSON.parse(await readFile(join(directory, "package-lock.json"), "utf8"));
    const optional = manifest.optionalDependencies ?? {};
    const declared = {};
    for (const [name, spec] of Object.entries({ ...manifest.dependencies, ...manifest.devDependencies })) {
        if (optional[name] === undefined) declared[name] = spec;
    }
    return { declared, locked: lock.packages ?? {} };
}

/** 读取磁盘上已安装的版本；包目录或其清单不可读时返回 `undefined`，即视为未安装。 */
async function installedVersion(directory, name) {
    try {
        const manifest = await readFile(join(directory, "node_modules", name, "package.json"), "utf8");
        return JSON.parse(manifest).version;
    } catch {
        return undefined;
    }
}

/** 生成在该安装根补齐依赖的命令，供诊断行直接复制执行。 */
function installCommand(projectRoot, directory) {
    const path = relative(projectRoot, directory);
    return path === "" ? "npm install" : `npm --prefix ${path.split(sep).join("/")} install`;
}

/**
 * 校验桌面构建链所依赖的安装根是否与各自 `package.json` 和 `package-lock.json` 一致。
 *
 * @remarks
 * 判定只覆盖会让构建因缺少模块而失败的两种状态：声明了但磁盘上没有，以及精确锁定版本未落地。
 * 范围声明（`^`、`~`）只校验存在性；具体满足性由 npm 负责，在此复算语义化版本会与安装结果冲突。
 * 传递依赖同样不递归校验，缺失时由各自的构建与测试暴露。
 *
 * @param projectRoot - 仓库根目录。
 * @returns `errors` 为可读问题行，`roots` 与 `dependencies` 为参与校验的数量。
 *
 * @example
 * ```ts
 * const { errors } = await checkInstall(process.cwd());
 * if (errors.length > 0) process.exitCode = 1;
 * ```
 */
export async function checkInstall(projectRoot) {
    const roots = await installRoots(projectRoot);
    const errors = [];
    let dependencies = 0;

    for (const directory of roots) {
        const label = relative(projectRoot, directory) || ".";
        const { declared, locked } = await declaredDependencies(directory);
        const absent = [];
        const mismatched = [];
        const stale = [];

        for (const [name, spec] of Object.entries(declared)) {
            dependencies += 1;
            const pin = exactVersion(spec);
            const lockedVersion = locked[`node_modules/${name}`]?.version;
            const actual = await installedVersion(directory, name);

            if (actual === undefined) {
                absent.push(lockedVersion === undefined ? name : `${name}@${lockedVersion}`);
            } else if (pin !== undefined && lockedVersion !== undefined && lockedVersion !== pin) {
                stale.push(`${name} 声明 ${pin}，package-lock.json 锁定 ${lockedVersion}`);
            } else if (pin !== undefined && actual !== pin) {
                mismatched.push(`${name} 声明 ${pin}，已安装 ${actual}`);
            }
        }

        if (absent.length + mismatched.length + stale.length === 0) continue;
        for (const name of absent) errors.push(`${label} 未安装依赖 ${name}`);
        for (const line of mismatched) errors.push(`${label} ${line}`);
        for (const line of stale) errors.push(`${label} ${line}`);
        errors.push(`修复：${installCommand(projectRoot, directory)}`);
    }

    return { errors, roots: roots.length, dependencies };
}

async function main() {
    const projectRoot = resolve(process.argv[2] ?? defaultRoot);
    const { errors, roots, dependencies } = await checkInstall(projectRoot);
    if (errors.length > 0) {
        process.stderr.write(`${errors.join("\n")}\n`);
        process.stderr.write(`依赖安装校验未通过：${roots} 个安装根，${dependencies} 个声明依赖未全部就绪。\n`);
        process.exitCode = 1;
        return;
    }
    process.stdout.write(`依赖安装校验通过：${roots} 个安装根，${dependencies} 个声明依赖。\n`);
}

const invokedPath = process.argv[1] === undefined
    ? undefined
    : pathToFileURL(process.argv[1]).href;

if (invokedPath === import.meta.url) {
    main().catch((error) => {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
    });
}
