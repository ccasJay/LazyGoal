import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const harnessRoot = dirname(dirname(fileURLToPath(import.meta.url)));
export const appRoot = dirname(harnessRoot);
export const repositoryRoot = dirname(dirname(appRoot));

export const bundlePath = join(
  appRoot, "src-tauri", "target", "ui-harness", "release", "bundle", "macos", "LazyGoal Desktop UI Harness.app",
);
export const appBinary = join(bundlePath, "Contents", "MacOS", "lazygoal-desktop");
export const sidecarDirectory = join(bundlePath, "Contents", "Resources", "sidecar");
export const wdioBin = join(appRoot, "node_modules", "@wdio", "cli", "bin", "wdio.js");
const buildStampPath = join(appRoot, "src-tauri", "target", "ui-harness", ".harness-build.json");

/** 创建隔离的 Home、两个独立仓库目录和受控运行时 PATH。 */
export async function createWorkspace(artifacts) {
  const root = await mkdtemp(join(await realpath(tmpdir()), "lazygoal-ui-harness-"));
  const home = join(root, "home");
  const projectA = join(root, "project-a");
  const projectB = join(root, "project-b");
  const projectFile = join(root, "project-directory.txt");
  const runtimePath = join(root, "runtime-bin");

  await mkdir(home, { recursive: true });
  await mkdir(runtimePath);
  for (const executable of ["/usr/bin/git", "/bin/sh", "/bin/bash"]) {
    await symlink(executable, join(runtimePath, executable.split("/").at(-1)));
  }
  await mkdir(projectA, { recursive: true });
  await mkdir(projectB, { recursive: true });
  await mkdir(join(artifacts, "logs"), { recursive: true });
  await writeFile(projectFile, projectA);

  return { root, home, projectA, projectB, projectFile, runtimePath };
}

/** 按仓库既有的打包顺序构建 harness 应用。 */
export async function buildHarness() {
  run("npm", ["--prefix", join(repositoryRoot, "apps", "goal-board"), "run", "build:ui-harness"]);
  run("npm", ["--prefix", join(repositoryRoot, "apps", "goal-server"), "run", "build:sidecar"]);
  run("npm", ["--prefix", appRoot, "run", "prepare-package"]);
  run(join(appRoot, "node_modules", ".bin", "tauri"), [
    "build",
    "--config", "src-tauri/tauri.ui-harness.conf.json",
    "--features", "ui-harness",
    "--bundles", "app",
  ], {
    cwd: appRoot,
    env: {
      ...process.env,
      CARGO_TARGET_DIR: join(appRoot, "src-tauri", "target", "ui-harness"),
    },
  });
  if (!existsSync(appBinary)) {
    throw new Error(`the harness app binary was not produced at ${appBinary}`);
  }
}

/** 记录本次构建对应的源码版本，供 `--no-build` 启动时对照。 */
export async function writeBuildStamp() {
  const record = {
    builtAt: new Date().toISOString(),
    headSha: gitValue(["rev-parse", "HEAD"]),
    workingTreeDirty: (gitValue(["status", "--porcelain"]) ?? "").length > 0,
    appBinary,
  };
  await mkdir(dirname(buildStampPath), { recursive: true });
  await writeFile(buildStampPath, `${JSON.stringify(record, null, 2)}\n`);
}

/** 读取上一次构建留下的版本戳；缺失或损坏时返回 `null`。 */
export async function readBuildStamp() {
  try {
    return JSON.parse(await readFile(buildStampPath, "utf8"));
  } catch {
    return null;
  }
}

/**
 * 复用已有测试应用启动，不重新构建。
 *
 * @remarks 只报告产物与当前源码的版本差异，不阻塞运行：是否接受陈旧产物由调用者决定。
 */
export async function reuseExistingBundle(previous) {
  if (!existsSync(appBinary)) {
    throw new Error(
      `no reusable harness build at ${appBinary}; run \`npm --prefix apps/desktop run test:ui-harness\` first`,
    );
  }
  process.stdout.write("\n=== reusing the existing harness build; no rebuild ===\n");
  if (previous === null) {
    process.stdout.write("no build stamp recorded; the bundle's source revision is unknown\n");
    return;
  }
  process.stdout.write(`bundle built at ${previous.builtAt} from ${previous.headSha ?? "(unknown revision)"}\n`);
  const currentSha = gitValue(["rev-parse", "HEAD"]);
  if (previous.headSha !== currentSha) {
    process.stdout.write(`warning: the bundle was built from ${previous.headSha ?? "(unknown)"}, HEAD is ${currentSha ?? "(unknown)"}\n`);
  }
  if ((gitValue(["status", "--porcelain"]) ?? "").length > 0) {
    process.stdout.write("warning: the working tree is dirty; the bundle may predate your source changes\n");
  }
}

export function gitValue(args) {
  try {
    return execFileSync("git", ["-C", repositoryRoot, ...args], { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

function run(command, args, options) {
  process.stdout.write(`\n$ ${[command, ...args].join(" ")}\n`);
  const result = spawnSync(command, args, { stdio: "inherit", ...options });
  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} exited with ${result.status ?? result.signal}`);
  }
}

/** 让操作系统分配一个当前空闲的回环端口。 */
export function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") {
        server.close();
        reject(new Error("failed to allocate a loopback port"));
        return;
      }
      const port = address.port;
      server.close(() => resolve(port));
    });
  });
}
