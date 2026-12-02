"use strict";

const childProcess = require("node:child_process");
const { appendFileSync } = require("node:fs");
const { syncBuiltinESMExports } = require("node:module");
const { promisify } = require("node:util");

const log = process.env.UI_HARNESS_NATIVE_OPEN_LOG;
if (!log) throw new Error("UI_HARNESS_NATIVE_OPEN_LOG is required");

const nativeExecFile = childProcess.execFile;
const nativeExecFileAsync = promisify(nativeExecFile);

function execFile(file, ...args) {
  if (file === "/usr/bin/open") {
    throw new Error("The UI harness only records promisified calls to /usr/bin/open");
  }
  return nativeExecFile(file, ...args);
}

execFile[promisify.custom] = async (file, ...args) => {
  if (file !== "/usr/bin/open") return nativeExecFileAsync(file, ...args);
  appendFileSync(log, `${JSON.stringify({ file, args: args[0] })}\n`);
  return { stdout: "", stderr: "" };
};

childProcess.execFile = execFile;
syncBuiltinESMExports();
