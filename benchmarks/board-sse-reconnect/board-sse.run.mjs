import { mkdir, mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
import { release } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";

import { runHarness } from "../../apps/desktop/ui-harness/run.mjs";
import { harnessRoot } from "../../apps/desktop/ui-harness/support/workspace.mjs";
import { timingSummary, validateEvidence, validateSample } from "./board-sse.report.mjs";

const sampleFile = "board-sse-reconnect.json";
const evidenceFile = "board-sse-reconnect-evidence.json";

function refreshCounts(report) {
  const count = status => report.attempts.filter(attempt => attempt.status === status).length;
  report.counts = {
    started: report.attempts.length,
    passed: count("passed"),
    failed: count("failed"),
    running: count("running"),
    notRun: report.requestedSamples - report.attempts.length,
  };
}

async function checkpointReport(reportPath, report) {
  refreshCounts(report);
  const pending = reportPath + ".partial";
  await writeFile(pending, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
  await rename(pending, reportPath);
}

function reject(attempt, reason) {
  attempt.status = "failed";
  attempt.reason = reason;
}

async function runAttempt(attempt, firstBuild, launch) {
  let harness;
  try {
    harness = await launch({
      reuseBundle: attempt.number > 1, boardReconnectOnly: true,
      expectedBundle: firstBuild, artifactsDirectory: attempt.artifacts,
    });
  } catch {
    return reject(attempt, "harness-error");
  }
  attempt.build = harness.bundle;
  attempt.headSha = harness.headSha;
  attempt.workingTreeDirty = harness.workingTreeDirty;
  if (harness.exitCode !== 0) {
    if (harness.failureCode === "bundle-changed") return reject(attempt, "bundle-changed");
    const spec = harness.specs[0];
    try {
      const raw = JSON.parse(await readFile(attempt.evidencePath, "utf8"));
      if (raw.status === "failed") return reject(attempt, "scenario-failed");
    } catch { /* No scene evidence. Inspect the existing WDIO report. */ }
    return reject(attempt, spec?.failure ? "wdio-test-failed" : "harness-failed");
  }

  let rawSample;
  try {
    rawSample = await readFile(attempt.samplePath, "utf8");
  } catch (error) {
    return reject(attempt, error.code === "ENOENT" ? "sample-missing" : "sample-unreadable");
  }
  try {
    const sample = JSON.parse(rawSample);
    validateSample(sample);
    attempt.sample = sample;
  } catch {
    return reject(attempt, "sample-invalid");
  }
  let rawEvidence;
  try {
    rawEvidence = await readFile(attempt.evidencePath, "utf8");
  } catch (error) {
    return reject(attempt, error.code === "ENOENT" ? "evidence-missing" : "evidence-unreadable");
  }
  try {
    const evidence = JSON.parse(rawEvidence);
    validateEvidence(attempt.sample, evidence);
  } catch {
    return reject(attempt, "evidence-invalid");
  }
  if (!harness.bundle?.builtAt || !harness.bundle?.headSha) return reject(attempt, "build-unverified");
  attempt.status = "passed";
}

export async function runBoardReconnectBenchmark(requestedSamples, {
  host = { platform: process.platform, architecture: process.arch, osRelease: release(), nodeVersion: process.version },
  artifactRoot,
  launch = runHarness,
  writeOutput = console.log,
} = {}) {
  const report = {
    schemaVersion: 1, scenario: "board-sse-reconnect", mode: "macos-native-wdio", model: "offline-scripted",
    host, requestedSamples, attempts: [],
  };
  if (host.platform !== "darwin" || host.architecture !== "arm64") {
    report.status = "unsupported";
    report.reason = "requires-apple-silicon-native-webview";
    refreshCounts(report);
    writeOutput(JSON.stringify(report, null, 2));
    return { exitCode: 2, report };
  }

  const { peakRssBytes, publishBatch } = await tsImport("../benchmark.report.ts", import.meta.url);
  const root = artifactRoot ?? join(harnessRoot, ".artifacts");
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(join(root, "board-sse-reconnect-"));
  const reportPath = join(directory, "report.json");
  report.startedAt = new Date().toISOString();
  report.status = "running";
  await checkpointReport(reportPath, report);
  writeOutput("Board SSE reconnect evidence: " + reportPath);

  for (let index = 0; index < requestedSamples; index += 1) {
    const artifacts = join(directory, "attempt-" + (index + 1));
    const attempt = {
      number: index + 1, status: "running", startedAt: new Date().toISOString(), artifacts,
      harnessReport: join(artifacts, "report.json"),
      samplePath: join(artifacts, sampleFile), evidencePath: join(artifacts, evidenceFile),
    };
    report.attempts.push(attempt);
    await checkpointReport(reportPath, report);
    const started = performance.now();
    await runAttempt(attempt, index === 0 ? undefined : report.attempts[0].build, launch);
    attempt.elapsedMs = Math.round(performance.now() - started);
    attempt.peakRssBytes = peakRssBytes();
    attempt.finishedAt = new Date().toISOString();

    if (attempt.status === "failed" || index + 1 === requestedSamples) {
      report.finishedAt = attempt.finishedAt;
      report.status = attempt.status;
      report.summary = timingSummary(report.attempts, requestedSamples);
    }
    await checkpointReport(reportPath, report);
    if (attempt.status === "failed") break;
  }
  const first = report.attempts[0];
  const html = await publishBatch({
    suite: report.scenario, batchId: basename(directory), startedAt: report.startedAt,
    mode: report.mode, model: report.model, requested: requestedSamples,
    head: first.headSha ?? null, dirty: first.workingTreeDirty ?? null,
  }, report.attempts.map(attempt => {
    const sample = attempt.status === "passed" ? attempt.sample : undefined;
    return {
      caseId: String(attempt.number), status: attempt.status, reason: attempt.reason ?? null,
      elapsedMs: attempt.elapsedMs, peakRssBytes: attempt.peakRssBytes,
      metrics: {
        cutToAllowMs: sample?.time.cutToAllow ?? null,
        allowToLinkedMs: sample?.time.allowToLinked ?? null,
        cutToLinkedMs: sample?.time.cutToLinked ?? null,
        linkedToMiddleMs: sample?.time.linkedToMiddle ?? null,
        streamingAfterLink: sample?.board.streamingAfterLink ?? null,
      },
    };
  }), artifactRoot && join(artifactRoot, ".lg-report"));
  writeOutput("Report: " + html);
  return { exitCode: report.status === "passed" ? 0 : 1, report, reportPath };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const usage = "npm run benchmark:board-sse-reconnect -- [--samples 1..10]";
  if (argv.length === 1 && argv[0] === "--help") {
    console.log(usage);
  } else if (argv.length !== 0 && (argv.length !== 2 || argv[0] !== "--samples" || !/^(?:[1-9]|10)$/.test(argv[1]))) {
    console.error(usage);
    process.exitCode = 2;
  } else {
    const result = await runBoardReconnectBenchmark(argv.length === 0 ? 1 : Number(argv[1]));
    if (result.report.status === "failed") console.error("Board SSE reconnect failed: " + result.report.attempts.at(-1)?.reason);
    process.exitCode = result.exitCode;
  }
}
