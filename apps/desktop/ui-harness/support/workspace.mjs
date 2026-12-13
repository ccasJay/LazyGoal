import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import modelScenario from "./model-scenario.cjs";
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

/** 创建隔离的 Home、两个项目与脚本化场景。 */
export async function createWorkspace(artifacts, { linkDependencies = true, includeBoardReconnect = false } = {}) {
  const root = await mkdtemp(join(tmpdir(), "lazygoal-ui-harness-"));
  const home = join(root, "home");
  const projectA = join(root, "project-a");
  const projectB = join(root, "project-b");
  const projectFile = join(root, "project-directory.txt");
  const scenarioPath = join(root, "scenario.json");
  const runtimePath = join(root, "runtime-bin");

  await mkdir(join(home, "agent-profiles"), { recursive: true });
  await mkdir(runtimePath);
  for (const executable of ["/usr/bin/git", "/bin/sh", "/bin/bash"]) {
    await symlink(executable, join(runtimePath, executable.split("/").at(-1)));
  }
  await mkdir(projectA, { recursive: true });
  await mkdir(join(projectB, "packages", "runtime", "src"), { recursive: true });
  await mkdir(join(projectB, "packages", "runtime", "test"));
  await mkdir(join(projectB, "apps", "goal-board", "src"), { recursive: true });
  await mkdir(join(projectB, "apps", "goal-board", "test"), { recursive: true });
  await mkdir(join(artifacts, "logs"), { recursive: true });
  await writeFile(projectFile, projectA);
  await writeFile(
    join(projectB, "packages", "runtime", "src", "value.ts"),
    "export function value(): number { return 1; }\n",
  );
  await writeFile(join(projectB, "package.json"), '{"type":"module"}\n');
  if (linkDependencies) await symlink(join(repositoryRoot, "node_modules"), join(projectB, "node_modules"), "dir");
  await writeFile(join(projectB, "packages", "runtime", "test", "value.test.ts"), [
    'import assert from "node:assert/strict";',
    'import { test } from "node:test";',
    'import { value } from "../src/value";',
    'test("covers value", () => { assert.equal(value(), 1); });',
  ].join("\n"));
  await writeFile(join(projectB, "apps", "goal-board", "package.json"), '{"type":"module","version":"0.1.0"}\n');
  await writeFile(
    join(projectB, "apps", "goal-board", "src", "value.ts"),
    "export function value(flag: boolean): number { return flag ? 1 : 0; }\n",
  );
  await writeFile(join(projectB, "apps", "goal-board", "test", "value.test.ts"), [
    'import assert from "node:assert/strict";',
    'import { test } from "node:test";',
    'import { value } from "../src/value";',
    'test("covers both branches", () => { assert.equal(value(true), 1); assert.equal(value(false), 0); });',
  ].join("\n"));

  const projectBId = createHash("sha256").update(await realpath(projectB), "utf8").digest("hex");
  const projectBData = join(home, "workspaces", projectBId);
  await mkdir(join(projectBData, "architecture-crap"), { recursive: true });
  await writeFile(join(projectBData, "architecture-crap", "packages%2Fruntime.json"), `${JSON.stringify({
    schemaVersion: 1,
    collectedAt: "2026-01-01T12:00:00.000Z",
    scope: "packages/runtime",
    coverage: { tool: "c8", version: "10.1.3", format: "lcov" },
    files: [{
      path: "packages/runtime/src/value.ts",
      sourceHash: createHash("sha256").update(await readFile(join(projectB, "packages/runtime/src/value.ts"))).digest("hex"),
      functions: [{
        name: "value",
        startLine: 1,
        endLine: 1,
        cyclomaticComplexity: 1,
        coverage: 1,
        coverageKind: "line",
        crap: 2,
      }],
    }],
  }, null, 2)}\n`);

  await writeFile(join(projectBData, "architecture-crap", "apps%2Fgoal-board.json"), JSON.stringify({
    schemaVersion: 1,
    collectedAt: "2026-01-01T12:00:00.000Z",
    scope: "apps/goal-board",
    coverage: { tool: "c8", version: "10.1.3", format: "lcov" },
    files: [{
      path: "apps/goal-board/src/value.ts",
      sourceHash: createHash("sha256").update(await readFile(join(projectB, "apps/goal-board/src/value.ts"))).digest("hex"),
      functions: [{
        name: "value",
        startLine: 1,
        endLine: 1,
        cyclomaticComplexity: 2,
        coverage: 0,
        coverageKind: "line",
        crap: 6,
      }],
    }],
  }, null, 2) + "\n");

  await writeFile(join(home, "agent-profiles", "default.json"), `${JSON.stringify({
    schemaVersion: 1,
    id: "default",
    name: "UI harness",
    description: "Profile used by the desktop UI harness.",
    systemPrompt: "Follow the scripted interaction.",
    instructions: ["Follow the scripted interaction."],
    toolIds: ["bash", "write_file"],
  }, null, 2)}\n`);

  const literalLines = [
    "Harness multiline LONG-OK",
    ...Array.from({ length: 9 }, (_, index) => `${index === 0 ? "\t" : ""}${index + 1}. Keep this line separate.`),
    "LOREM-77",
  ];
  literalLines[9] += " This local draft must not send until asked.".repeat(30)
    .slice(0, 1184 - literalLines.join("\n").length);
  const steerEvidenceDirectory = join(root, "steer-model-evidence");
  const reconnectEvidenceDirectory = join(root, "reconnect-model-evidence");
  await mkdir(steerEvidenceDirectory, { mode: 0o700 });
  if (includeBoardReconnect) await mkdir(reconnectEvidenceDirectory, { mode: 0o700 });
  const scenario = {
    ...(includeBoardReconnect ? { reconnect: {
      model: modelScenario.RECONNECT_MODEL,
      evidenceDirectory: reconnectEvidenceDirectory,
      intent: "Harness Board reconnect while a Goal is running",
      title: "Continue across a Board disconnection",
      frames: [
        { release: join(root, "reconnect-before-cut"), text: "Amber checkpoint reached." },
        { release: join(root, "reconnect-during-gap"), text: " Cobalt passage continued." },
        { release: join(root, "reconnect-after-link"), text: " Indigo resumes." },
        { release: join(root, "reconnect-following"), text: " Violet follows." },
        { release: join(root, "reconnect-final"), text: " Jade conclusion persisted." },
      ],
    } } : {}),
    composer: {
      literal: {
        intent: literalLines.join("\n"),
        reply: "The offline model received the literal multiline draft.",
        modelInputs: join(root, "model-inputs-literal.jsonl"),
      },
      keyboard: {
        intent: "AAA\nbbb",
        reply: "The offline model received the keyboard newline.",
        modelInputs: join(root, "model-inputs-keyboard.jsonl"),
      },
    },
    specDraft: await readFile(join(repositoryRoot, "apps", "goal-server", "test", "support", "spec-plan-draft.md"), "utf8"),
    goals: [
      {
        intent: "Harness project A streaming goal",
        partial: "Project A is starting.",
        rest: " Project A finished while another project was open.",
        summary: "Project A completed.",
        startMarker: join(root, "start-a"),
        releaseMarker: join(root, "release-a"),
        doneMarker: join(root, "done-a"),
      },
      {
        intent: "Harness project B goal",
        partial: "Project B replied immediately.",
        rest: " Project B is done.",
        summary: "Project B completed.",
        releaseMarker: null,
        doneMarker: join(root, "done-b"),
      },
      {
        intent: "Harness project B blocked goal",
        partial: "Project B is waiting for an instruction.",
        rest: " Project B resumed from its blocked wait.",
        summary: "Project B's blocked Goal completed.",
        blockedResumeText: "Resume the project B blocked Goal.",
        releaseMarker: null,
        doneMarker: join(root, "done-b-blocked"),
      },
      {
        intent: "Harness project B second blocked goal",
        partial: "Project B's second Goal is waiting for an instruction.",
        rest: " Project B's second Goal resumed.",
        summary: "Project B's second blocked Goal completed.",
        blockedResumeText: "Resume the second project B Goal.",
        modelCallsFile: join(root, "model-calls-b-second-blocked.jsonl"),
        releaseMarker: null,
        doneMarker: join(root, "done-b-second-blocked"),
      },
      {
        intent: "Harness project B Steer goal",
        model: modelScenario.STEER_MODEL,
        evidenceDirectory: steerEvidenceDirectory,
        title: "Apply the Steer instruction",
        partial: "The first response is still in flight.",
        rest: " The first completion yields to the pending Steer.",
        summary: "The Run applied the pending Steer.",
        steerText: "Prioritize the acceptance criteria and preserve the public API.",
        steerResponse: "The next model request used the Steer instruction.",
        startMarker: join(root, "start-steer"),
        releaseMarker: join(root, "release-steer"),
      },
      {
        intent: "Harness project A blocked model selection goal",
        partial: "Project A is waiting for a model choice.",
        rest: " Project A resumed with the selected model.",
        summary: "Project A's model-selection Goal completed.",
        blockedResumeText: "Resume project A after changing its model.",
        recoveryDraft: "Draft to preserve while verifying the model choice.",
        modelCallsFile: join(root, "model-calls-a-model-selection.jsonl"),
        releaseMarker: null,
        doneMarker: join(root, "done-a-model-selection"),
      },
      {
        intent: "Harness project B question with a queued follow-up",
        partial: "The saved question was answered.",
        rest: " The original Run completed.",
        summary: "The original question Run completed.",
        answer: "Use the selected model to answer the original question.",
        reportPath: "question-report.md",
        reportContent: "# Question report\n\nThe operator replied to Run 1.\n",
        queuedMessage: "Run a separate follow-up after this answer.",
        queuedResponse: "The queued message started the next Run.",
        modelCallsFile: join(root, "model-calls-b-question.jsonl"),
      },
    ],
  };
  await writeFile(scenarioPath, `${JSON.stringify(scenario, null, 2)}\n`);

  return { root, home, projectA, projectB, projectBData, projectFile, scenarioPath, runtimePath };
}

/** 按仓库既有的打包顺序构建 harness 应用。 */
export async function buildHarness(buildEnvironment = environmentWithoutLlmOverrides()) {
  run("npm", ["--prefix", join(repositoryRoot, "apps", "goal-board"), "run", "build:ui-harness"], { env: buildEnvironment });
  run("npm", ["--prefix", join(repositoryRoot, "apps", "goal-server"), "run", "build:sidecar"], { env: buildEnvironment });
  run("npm", ["--prefix", appRoot, "run", "prepare-package"], { env: buildEnvironment });
  run(join(appRoot, "node_modules", ".bin", "tauri"), [
    "build",
    "--config", "src-tauri/tauri.ui-harness.conf.json",
    "--features", "ui-harness",
    "--bundles", "app",
  ], {
    cwd: appRoot,
    env: {
      ...buildEnvironment,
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

/** 沿用开发环境的 PATH 等变量，但去掉会让应用绕过 settings.json 的模型覆盖。 */
export function environmentWithoutLlmOverrides() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("LLM_")) delete env[key];
  }
  return env;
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
