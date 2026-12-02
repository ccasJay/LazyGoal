import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { required } from "./support/env.mjs";
import { saveViewportScreenshot } from "./support/ui.mjs";

const appBinary = required("UI_HARNESS_APP_BINARY");
const artifacts = required("UI_HARNESS_ARTIFACTS");
const port = Number(required("UI_HARNESS_EMBEDDED_PORT"));
const nativeOpenPreload = fileURLToPath(new URL("./support/record-native-open.cjs", import.meta.url));

/** 将脚本化模型和文件操作记录限于测试应用启动的 Node 进程。 */
const appEnvironment = {
  PATH: required("UI_HARNESS_RUNTIME_PATH"),
  LAZYGOAL_HOME: required("UI_HARNESS_HOME"),
  LAZYGOAL_DESKTOP_LOG_DIR: join(artifacts, "logs"),
  LAZYGOAL_UI_HARNESS_PROJECT_FILE: required("UI_HARNESS_PROJECT_FILE"),
  NODE_OPTIONS: `--require "${required("UI_HARNESS_PRELOAD")}" --require "${nativeOpenPreload}"`,
  UI_HARNESS_SCENARIO: required("UI_HARNESS_SCENARIO"),
  UI_HARNESS_NATIVE_OPEN_LOG: join(artifacts, "native-open.jsonl"),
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
      logDir: join(artifacts, "wdio"),
      env: appEnvironment,
    },
  ]],
  framework: "mocha",
  mochaOpts: { ui: "bdd", timeout: 300_000 },
  reporters: ["spec"],
  waitforTimeout: 30_000,
  connectionRetryTimeout: 120_000,
  connectionRetryCount: 1,
  logLevel: "info",
  afterTest: async function (_test, _context, result) {
    if (result.error === undefined) return;
    await saveViewportScreenshot(join(artifacts, `failure-${Date.now()}.png`)).catch(() => {});
  },
};
