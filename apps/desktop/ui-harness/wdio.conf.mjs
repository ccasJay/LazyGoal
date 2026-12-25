import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { required } from "./support/env.mjs";
import { saveViewportScreenshot } from "./support/ui.mjs";

const appBinary = required("UI_HARNESS_APP_BINARY");
const artifacts = required("UI_HARNESS_ARTIFACTS");
const outputDir = required("UI_HARNESS_WDIO_LOGS");
const failurePath = join(outputDir, "failure.json");
const port = Number(required("UI_HARNESS_EMBEDDED_PORT"));
/** 测试应用只读取隔离 Home、日志目录和受控目录选择替身。 */
const appEnvironment = {
  PATH: required("UI_HARNESS_RUNTIME_PATH"),
  LAZYGOAL_HOME: required("UI_HARNESS_HOME"),
  LAZYGOAL_DESKTOP_LOG_DIR: join(artifacts, "logs"),
  LAZYGOAL_UI_HARNESS_PROJECT_FILE: required("UI_HARNESS_PROJECT_FILE"),
};

export const config = {
  runner: "local",
  specs: [required("UI_HARNESS_SPEC")],
  maxInstances: 1,
  capabilities: [{
    browserName: "tauri",
    "tauri:options": { application: appBinary },
  }],
  services: [[
    "@wdio/tauri-service",
    {
      driverProvider: "embedded",
      embeddedPort: port,
      appBinaryPath: appBinary,
      startTimeout: 120_000,
      captureBackendLogs: true,
      env: appEnvironment,
    },
  ]],
  framework: "mocha",
  mochaOpts: { ui: "bdd", timeout: 300_000 },
  reporters: ["spec"],
  waitforTimeout: 30_000,
  connectionRetryTimeout: 120_000,
  connectionRetryCount: 1,
  // WDIO routes launcher and worker diagnostics to files while the reporter still shows test results.
  outputDir,
  logLevel: "info",
  afterTest: async function (test, _context, { error }) {
    if (!error || existsSync(failurePath)) return;
    const failure = {
      step: [test.parent, test.title].filter(Boolean).join(" > "),
      message: error.message ?? String(error),
      stack: error.stack,
    };
    const screenshot = join(outputDir, "failure.png");
    try {
      await saveViewportScreenshot(screenshot);
      failure.screenshot = screenshot;
    } catch (cause) {
      failure.screenshotError = cause.message ?? String(cause);
    }
    await writeFile(failurePath, `${JSON.stringify(failure, null, 2)}\n`);
  },
};
