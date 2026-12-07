import { fileURLToPath } from "node:url";

import { required } from "./support/env.mjs";

const appBinary = required("LAZYGOAL_WDIO_APP");

export const config = {
  runner: "local",
  specs: [fileURLToPath(new URL("./test/linux-preview.spec.mjs", import.meta.url))],
  maxInstances: 1,
  capabilities: [{
    browserName: "tauri",
    "tauri:options": { application: appBinary },
  }],
  services: [[
    "@wdio/tauri-service",
    {
      driverProvider: "external",
      tauriDriverPath: required("LAZYGOAL_WDIO_DRIVER"),
      appBinaryPath: appBinary,
      autoInstallTauriDriver: false,
    },
  ]],
  framework: "mocha",
  mochaOpts: { ui: "bdd", timeout: 90_000 },
  reporters: ["spec"],
  waitforTimeout: 15_000,
  connectionRetryTimeout: 25_000,
  connectionRetryCount: 0,
  logLevel: "info",
};
