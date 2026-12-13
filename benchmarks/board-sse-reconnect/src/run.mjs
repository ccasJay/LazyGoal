import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { release } from "node:os";
import { join } from "node:path";

import { runHarness } from "../../../apps/desktop/ui-harness/run.mjs";
import { harnessRoot } from "../../../apps/desktop/ui-harness/support/workspace.mjs";
import { timingSummary, validateSample } from "./report.mjs";

const argv = process.argv.slice(2);
const usage = "npm run benchmark:board-sse-reconnect -- [--samples 1..10]";
if (argv.length === 1 && argv[0] === "--help") {
  console.log(usage);
} else if (argv.length !== 0 && (argv.length !== 2 || argv[0] !== "--samples" || !/^(?:[1-9]|10)$/.test(argv[1]))) {
  console.error(usage);
  process.exitCode = 2;
} else {
  process.exitCode = await run(argv.length === 0 ? 1 : Number(argv[1]));
}

async function run(requestedSamples) {
  const report = {
    schemaVersion: 1, scenario: "board-sse-reconnect", mode: "macos-native-wdio", model: "offline-scripted",
    host: { platform: process.platform, architecture: process.arch, osRelease: release(), nodeVersion: process.version },
    requestedSamples, attempts: [],
  };
  if (process.platform !== "darwin" || process.arch !== "arm64") {
    console.log(JSON.stringify({ ...report, status: "unsupported", reason: "requires-apple-silicon-native-webview" }, null, 2));
    return 2; // 不构建，不启动浏览器，不把 Chromium 报为原生样本。
  }

  const root = join(harnessRoot, ".artifacts");
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(join(root, "board-sse-reconnect-"));
  const reportPath = join(directory, "report.json");
  for (let index = 0; index < requestedSamples; index += 1) {
    const attempt = { number: index + 1, status: "failed" };
    report.attempts.push(attempt);
    try {
      const harness = await runHarness({
        reuseBundle: index > 0, boardReconnectOnly: true,
        expectedBundle: index === 0 ? undefined : report.attempts[0].build,
      });
      attempt.harnessReport = harness.reportPath;
      attempt.build = harness.bundle;
      attempt.headSha = harness.headSha;
      attempt.workingTreeDirty = harness.workingTreeDirty;
      if (harness.exitCode !== 0) throw new Error("Native WDIO failed. See harnessReport for diagnostics.");
      const sample = JSON.parse(await readFile(join(harness.artifacts, "board-sse-reconnect.json"), "utf8"));
      validateSample(sample);
      attempt.sample = sample;
      attempt.status = "passed";
    } catch (error) {
      attempt.error = error instanceof Error ? error.message : String(error);
      break;
    }
  }
  const status = report.attempts.length === requestedSamples && report.attempts.every(attempt => attempt.status === "passed");
  report.status = status ? "passed" : "failed";
  report.summary = timingSummary(report.attempts, requestedSamples);
  await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  console.log("Board SSE reconnect report:", reportPath);
  return status ? 0 : 1;
}
