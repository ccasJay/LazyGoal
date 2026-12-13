#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { killProcessesContaining, processesContaining, waitFor } from "./support/processes.mjs";
import {
  appBinary, buildHarness, createWorkspace, environmentWithoutLlmOverrides, freePort, gitValue,
  harnessRoot, readBuildStamp, reuseExistingBundle, sidecarDirectory, wdioBin, writeBuildStamp,
} from "./support/workspace.mjs";
import { reserveNative } from "./session/lease.mjs";

const preloadPath = join(harnessRoot, "support", "scripted-stream.cjs");

export async function runHarness({ reuseBundle = false, boardReconnectOnly = false, expectedBundle, artifactsDirectory } = {}) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const artifacts = artifactsDirectory ?? join(harnessRoot, ".artifacts", stamp);
  const reportPath = join(artifacts, "report.json");
  const releaseNative = await reserveNative();
  try {
    const previousBuild = reuseBundle ? await readBuildStamp() : null;
    const worktreeStatus = gitValue(["status", "--porcelain"]);
    const report = {
      startedAt: new Date().toISOString(),
      artifacts, reportPath, appBinary,
      buildMode: reuseBundle ? "reuse" : "build",
      bundle: previousBuild,
      headSha: gitValue(["rev-parse", "HEAD"]),
      workingTreeDirty: worktreeStatus === null ? null : worktreeStatus.length > 0,
      specs: (boardReconnectOnly
        ? [["board-sse-reconnect", "Board SSE reconnect"]]
        : [["picker", "project picker"], ["flow", "project flow"]]).map(([id, name]) => ({
          name, spec: join(harnessRoot, "test", id + ".spec.mjs"),
          logs: join(artifacts, "wdio", id), status: "not-run",
        })),
      exitCode: 1,
    };
    let workspace;
    try {
      if (expectedBundle !== undefined && (
        previousBuild?.builtAt !== expectedBundle.builtAt ||
        previousBuild?.headSha !== expectedBundle.headSha
      )) {
        report.failureCode = "bundle-changed";
        throw new Error("The benchmark bundle changed between samples.");
      }
      workspace = await createWorkspace(artifacts, { includeBoardReconnect: boardReconnectOnly });
      if (reuseBundle) {
        await reuseExistingBundle(previousBuild);
      } else {
        await buildHarness();
        await writeBuildStamp();
        report.bundle = await readBuildStamp();
      }
      await stopStaleProcesses();

      report.exitCode = 0;
      for (const spec of report.specs) {
        if (report.exitCode === 0) report.exitCode = await runSpec(spec, workspace, artifacts);
        else spec.reason = "previous spec failed";
      }
    } catch (error) {
      report.exitCode = 1;
      report.error = error instanceof Error ? error.message : String(error);
    } finally {
      killProcessesContaining(appBinary);
      killProcessesContaining(sidecarDirectory);
      await mkdir(artifacts, { recursive: true });
      if (report.exitCode !== 0) report.workspace = workspace?.root;
      await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n");
    }
    if (report.exitCode === 0) await rm(workspace.root, { recursive: true, force: true });
    return report;
  } finally {
    await releaseNative();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== "--no-build")) {
    process.stderr.write("Usage: node ui-harness/run.mjs [--no-build]\n");
    process.exitCode = 2;
  } else {
    const report = await runHarness({ reuseBundle: args.includes("--no-build") });
    if (report.exitCode === 0) {
      console.log("UI harness passed. Report:", report.reportPath);
    } else {
      const failed = report.specs.find(spec => spec.status !== "not-run" && spec.status !== 0);
      console.error("UI harness failed:", failed?.failure?.message ?? failed?.error ?? report.error ?? "startup");
      console.error("Report:", report.reportPath, "Workspace:", report.workspace ?? "(not created)");
      if (failed?.failure?.screenshot) console.error("Screenshot:", failed.failure.screenshot);
    }
    process.exitCode = report.exitCode;
  }
}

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
async function runSpec(record, workspace, artifacts) {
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
