#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { killProcessesContaining, processesContaining, waitFor } from "./support/processes.mjs";
import {
  appBinary, buildHarness, createWorkspace, environmentWithoutLlmOverrides, freePort, gitValue,
  harnessRoot, readBuildStamp, reuseExistingBundle, sidecarDirectory, wdioBin, writeBuildStamp,
} from "./support/workspace.mjs";
import { reserveNative } from "./session/lease.mjs";

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const artifacts = join(harnessRoot, ".artifacts", stamp);
const reportPath = join(artifacts, "report.json");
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
  specs: [
    ["picker", "project picker"],
    ["flow", "project flow"],
  ].map(([id, name]) => ({
    name,
    spec: join(harnessRoot, "test", `${id}.spec.mjs`),
    logs: join(artifacts, "wdio", id),
    status: "not-run",
  })),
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

  const [picker, flow] = report.specs;
  if (await runSpec(picker) === 0) exitCode = await runSpec(flow);
  else flow.reason = "project picker failed";
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error);
} finally {
  killProcessesContaining(appBinary);
  killProcessesContaining(sidecarDirectory);
  await mkdir(artifacts, { recursive: true });
  report.exitCode = exitCode;
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
}

if (exitCode === 0) {
  await rm(workspace.root, { recursive: true, force: true });
  process.stdout.write(`\nUI harness passed.\nReport: ${reportPath}\nArtifacts: ${artifacts}\n`);
} else {
  const failed = report.specs.find(spec => spec.status !== "not-run" && spec.status !== 0);
  const problem = failed?.failure?.message ?? failed?.error ?? report.error ?? "The WDIO runner failed before reporting a test error.";
  const firstLine = problem.split(/\r?\n/, 1)[0];
  const step = failed?.failure?.step || failed?.name || "startup";
  const screenshot = failed?.failure?.screenshot ?? "Not recorded";
  const skipped = report.specs.filter(spec => spec.status === "not-run")
    .map(spec => `Not run: ${spec.name} (${spec.reason ?? "regression did not start"})\n`).join("");
  process.stderr.write(`\nUI harness failed at ${step}: ${firstLine}\nScreenshot: ${screenshot}\n`
    + `Report: ${reportPath}\n`
    + (failed ? `WDIO logs: ${failed.logs}\n` : "")
    + skipped + `Workspace kept at ${workspace?.root ?? "(not created)"}\n`);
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
async function runSpec(record) {
  const { name, spec, logs } = record;
  const port = await freePort();
  await mkdir(logs, { recursive: true });
  const start = performance.now();
  record.port = port;
  process.stdout.write(`\n=== ${name} (WebDriver port ${port}) ===\n`);
  const result = spawnSync(process.execPath, [wdioBin, "run", join(harnessRoot, "wdio.conf.mjs")], {
    cwd: harnessRoot,
    env: {
      ...environmentWithoutLlmOverrides(),
      UI_HARNESS_APP_BINARY: appBinary,
      UI_HARNESS_SIDECAR_DIRECTORY: sidecarDirectory,
      UI_HARNESS_ARTIFACTS: artifacts,
      UI_HARNESS_WDIO_LOGS: logs,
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
  record.status = result.status ?? 1;
  record.durationMs = Math.round(performance.now() - start);
  if (result.error) record.error = result.error.message;
  else if (result.signal) record.error = `WDIO runner terminated with ${result.signal}.`;
  if (record.status !== 0) {
    try {
      record.failure = JSON.parse(await readFile(join(logs, "failure.json"), "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") record.error ??= `Could not read the WDIO failure record: ${error.message}`;
    }
  }
  killProcessesContaining(appBinary);
  killProcessesContaining(sidecarDirectory);
  return record.status;
}
