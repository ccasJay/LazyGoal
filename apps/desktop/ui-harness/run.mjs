#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { killProcessesContaining, processesContaining, waitFor } from "./support/processes.mjs";
import {
  appBinary, buildHarness, createWorkspace, environmentWithoutLlmOverrides, freePort, gitValue,
  harnessRoot, readBuildStamp, reuseExistingBundle, sidecarDirectory, wdioBin, writeBuildStamp,
} from "./support/workspace.mjs";
import { reserveNative } from "./session/lease.mjs";

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const artifacts = join(harnessRoot, ".artifacts", stamp);
const preloadPath = join(harnessRoot, "support", "scripted-stream.cjs");

const args = process.argv.slice(2);
const unsupported = args.filter(arg => arg !== "--no-build");
if (unsupported.length > 0) {
  process.stderr.write(`Usage: node ui-harness/run.mjs [--no-build]\n`);
  process.exit(2);
}

/** 不构建时复用 `src-tauri/target/ui-harness/` 中已有的测试应用，版本差异交给调用者判断。 */
const reuseBundle = args.includes("--no-build");
const previousBuild = reuseBundle ? await readBuildStamp() : null;

// 固定回归会清理旧测试进程，绝不能和交互会话争用同一个测试应用。
const releaseNative = await reserveNative();
let workspace;
let exitCode = 1;

const report = {
  startedAt: new Date().toISOString(),
  artifacts,
  appBinary,
  buildMode: reuseBundle ? "reuse" : "build",
  bundle: previousBuild,
  headSha: gitValue(["rev-parse", "HEAD"]),
  workingTreeDirty: (gitValue(["status", "--porcelain"]) ?? "").length > 0,
  specs: [],
  exitCode: 1,
};

try {
  workspace = await createWorkspace(artifacts);
  if (reuseBundle) {
    await reuseExistingBundle(previousBuild);
  } else {
    await buildHarness();
    await writeBuildStamp();
  }
  await stopStaleProcesses();

  const picker = await runSpec("project picker", join(harnessRoot, "test", "picker.spec.mjs"));
  const flow = picker === 0 ? await runSpec("project flow", join(harnessRoot, "test", "flow.spec.mjs")) : 1;
  exitCode = picker === 0 && flow === 0 ? 0 : 1;
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
} finally {
  killProcessesContaining(appBinary);
  killProcessesContaining(sidecarDirectory);
  await mkdir(artifacts, { recursive: true });
  report.exitCode = exitCode;
  await writeFile(join(artifacts, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
}

if (exitCode === 0) {
  await rm(workspace.root, { recursive: true, force: true });
  process.stdout.write(`\nUI harness passed.\nArtifacts: ${artifacts}\n`);
} else {
  process.stderr.write(`\nUI harness failed.\nArtifacts: ${artifacts}\nWorkspace kept at ${workspace?.root ?? "(not created)"}\n`);
}
await releaseNative();
process.exit(exitCode);

/** 清理上一次运行可能留下的 harness 进程，避免单实例插件聚焦旧窗口。 */
async function stopStaleProcesses() {
  killProcessesContaining(appBinary);
  killProcessesContaining(sidecarDirectory);
  await waitFor(
    () => processesContaining(appBinary).length === 0 && processesContaining(sidecarDirectory).length === 0,
    { timeoutMs: 10_000, message: "stale harness processes did not exit" },
  );
}

/** 用一条 WDIO 命令运行一个 spec，并使用独立的回环端口。 */
async function runSpec(label, spec) {
  const port = await freePort();
  process.stdout.write(`\n=== ${label} (WebDriver port ${port}) ===\n`);
  const result = spawnSync(process.execPath, [wdioBin, "run", join(harnessRoot, "wdio.conf.mjs")], {
    cwd: harnessRoot,
    env: {
      ...environmentWithoutLlmOverrides(),
      UI_HARNESS_APP_BINARY: appBinary,
      UI_HARNESS_SIDECAR_DIRECTORY: sidecarDirectory,
      UI_HARNESS_ARTIFACTS: artifacts,
      UI_HARNESS_HOME: workspace.home,
      UI_HARNESS_PROJECT_FILE: workspace.projectFile,
      UI_HARNESS_PROJECT_A: workspace.projectA,
      UI_HARNESS_PROJECT_B: workspace.projectB,
      UI_HARNESS_PROJECT_B_DATA: workspace.projectBData,
      UI_HARNESS_SCENARIO: workspace.scenarioPath,
      UI_HARNESS_RUNTIME_PATH: workspace.runtimePath,
      UI_HARNESS_PRELOAD: preloadPath,
      UI_HARNESS_EMBEDDED_PORT: String(port),
      UI_HARNESS_SPEC: spec,
    },
    stdio: "inherit",
  });
  if (result.error !== undefined) throw result.error;
  const status = result.status ?? 1;
  report.specs.push({ name: label, spec, port, status });
  killProcessesContaining(appBinary);
  killProcessesContaining(sidecarDirectory);
  return status;
}
