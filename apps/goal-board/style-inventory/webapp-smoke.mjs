#!/usr/bin/env node
/**
 * 真 app 4 视图 × 2 主题截图（day/night）。
 *
 * Web 模式事实链路：
 *  1. goal-board 非 Tauri 运行时的 UI 门控（DesktopShell）依赖 Tauri invoke 取后端连接；
 *     本脚本用 CDP Page.addScriptToEvaluateOnNewDocument 在页面脚本运行前注入伪造的
 *     window.__TAURI_INTERNALS__ 桥，让 invoke("backend_connection") 返回真 sidecar 的
 *     baseUrl/token/hostEpoch，并预置 cookie lazygoal_desktop_project 自动恢复上次项目。
 *  2. sidecar（apps/goal-server/src/desktop-sidecar-entry.ts，tsx 直跑）按 stdin 协议
 *     启动 HTTP API；浏览器从 URL hash 与伪造连接取同一 token，直连 API。
 *  3. LAZYGOAL_ALLOWED_ORIGINS 放行 vite dev 源；LAZYGOAL_HOME 指向脚本自建的隔离 Home。
 *  4. 通过 registry API 注册并打开临时项目，创建一个 draft goal 供四个视图取数。
 *  5. night 主题经 CDP Runtime.evaluate 设 document.documentElement.dataset.theme。
 *
 * 用法：node webapp-smoke.mjs
 * 产物：review/app-{shell|session|trajectory|arch}-{day|night}.png
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = join(HERE, "..");
const REPO_ROOT = join(APP_ROOT, "..", "..");
const SERVER_ROOT = join(REPO_ROOT, "apps", "goal-server");
const REVIEW_DIR = join(HERE, "review");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TSX = join(REPO_ROOT, "node_modules", ".bin", "tsx");
const VITE_PORT = 4173;
const VITE_ORIGIN = `http://localhost:${VITE_PORT}`;
/** --only shell,session 时只拍指定视图（复拍用）；缺省拍全部 4 视图。 */
const ONLY_VIEWS = (() => {
  const idx = process.argv.indexOf("--only");
  return idx === -1 ? null : new Set(process.argv[idx + 1].split(",").map((v) => v.trim()).filter(Boolean));
})();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readUntil(stream, prefix, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    let buffer = "";
    let timer;
    const onData = (chunk) => {
      buffer += chunk.toString("utf8");
      const idx = buffer.indexOf(prefix);
      if (idx !== -1) {
        cleanup();
        const lineEnd = buffer.indexOf("\n", idx);
        resolve(buffer.slice(idx + prefix.length, lineEnd === -1 ? undefined : lineEnd).trim());
      }
    };
    const onTimeout = () => {
      cleanup();
      reject(new Error(`等待 ${prefix} 超时；已收到输出：${buffer.slice(-400)}`));
    };
    function cleanup() {
      clearTimeout(timer);
      stream.off("data", onData);
    }
    timer = setTimeout(onTimeout, timeoutMs);
    deadline; // 保留参数语义
    stream.on("data", onData);
  });
}

async function waitUntil(fn, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  let lastError = "";
  while (Date.now() < deadline) {
    try {
      if (await fn()) return;
    } catch (error) {
      lastError = String(error);
    }
    await sleep(400);
  }
  throw new Error(`等待超时: ${label}${lastError ? `（${lastError}）` : ""}`);
}

/* ---------- CDP over --remote-debugging-pipe ---------- */

class Cdp {
  constructor(proc) {
    this.proc = proc;
    this.writer = proc.stdio[3];
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = Buffer.alloc(0);
    proc.stdio[4].on("data", (chunk) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      let idx = this.buffer.indexOf(0);
      while (idx !== -1) {
        const frame = this.buffer.subarray(0, idx).toString("utf8");
        this.buffer = this.buffer.subarray(idx + 1);
        idx = this.buffer.indexOf(0);
        let message;
        try { message = JSON.parse(frame); } catch { continue; }
        if (message.id !== undefined && this.pending.has(message.id)) {
          const { resolve, reject } = this.pending.get(message.id);
          this.pending.delete(message.id);
          if (message.error) reject(new Error(`CDP ${message.error.message}`));
          else resolve(message.result);
        }
      }
    });
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const message = { id, method, params };
    if (sessionId) message.sessionId = sessionId;
    this.writer.write(JSON.stringify(message) + "\0", "utf8");
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  async evaluate(expression, sessionId) {
    const result = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (result.exceptionDetails) throw new Error(`evaluate 失败: ${result.exceptionDetails.text} ${JSON.stringify(result.exceptionDetails.exception?.description ?? "")}`);
    return result.result.value;
  }
}

/* ---------- 主流程 ---------- */

const children = [];
async function main() {
  if (!existsSync(CHROME)) throw new Error(`未找到 Chrome: ${CHROME}`);
  await mkdir(REVIEW_DIR, { recursive: true });

  const root = await mkdtemp(join(tmpdir(), "lg-style-webapp-"));
  const home = join(root, "home");
  const project = join(root, "project");
  const userDataDir = join(root, "chrome-profile");
  const profilesDir = join(home, "agent-profiles");
  await Promise.all([mkdir(profilesDir, { recursive: true }), mkdir(project, { recursive: true })]);
  await writeFile(join(profilesDir, "default.json"), JSON.stringify({
    schemaVersion: 1, id: "default", name: "Style Review", description: "Style review",
    systemPrompt: "Ask the user one question, then wait for input.",
    instructions: ["Follow the requested interaction."], toolIds: ["bash"],
  }));
  await writeFile(join(home, "settings.json"), JSON.stringify({
    providers: { "openai-compatible": { primary: { apiKey: "sk-style-review", baseUrl: "http://127.0.0.1:9/v1", models: [{ id: "gpt-4o-mini", contextWindow: 16000, maxOutputTokens: 4096 }] } } },
    selection: { family: "openai-compatible", name: "primary", model: "gpt-4o-mini" },
  }, null, 2) + "\n", { mode: 0o600 });
  await writeFile(join(project, "README.md"), "# Style Review Project\n\ngoal-board day/night 主题截图项目。\n");

  // 1. sidecar（token：32 字节 base64url = 43 字符，见 desktop-sidecar.ts TOKEN_PATTERN）
  const token = randomBytes(32).toString("base64url");
  const sidecarEnv = { ...process.env, LAZYGOAL_HOME: home, LAZYGOAL_ALLOWED_ORIGINS: VITE_ORIGIN };
  for (const key of Object.keys(sidecarEnv)) if (key.startsWith("LLM_")) delete sidecarEnv[key];
  const sidecar = spawn(TSX, ["src/desktop-sidecar-entry.ts"], { cwd: SERVER_ROOT, env: sidecarEnv, stdio: ["pipe", "pipe", "pipe"] });
  children.push({ proc: sidecar, name: "sidecar" });
  let sidecarErr = "";
  sidecar.stderr.on("data", (chunk) => { sidecarErr += chunk.toString("utf8"); });
  sidecar.stdin.write(JSON.stringify({ kind: "start", protocol: 1, token }) + "\n");
  const readyLine = await readUntil(sidecar.stdout, "LAZYGOAL_SIDECAR_READY ");
  const backend = JSON.parse(readyLine);
  const baseUrl = `http://127.0.0.1:${backend.port}`;
  console.log(`sidecar 就绪: ${baseUrl}`);

  // 2. 注册项目 + 打开 + draft goal
  const api = async (path, method = "GET", body) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    const json = text.length > 0 ? JSON.parse(text) : {};
    if (!response.ok) throw new Error(`${method} ${path} -> ${response.status}: ${text}`);
    return json;
  };
  const createdProject = await api("/api/project-registry", "POST", { name: "style-review" });
  const projectId = createdProject.project.projectId;
  const addedFolder = await api(`/api/project-registry/${projectId}/folders`, "POST", { directory: project });
  const folder = (addedFolder.project.folders ?? []).find((entry) => entry.path === project)
    ?? addedFolder.project.folders?.[0];
  if (folder === undefined) throw new Error(`添加目录失败: ${JSON.stringify(addedFolder)}`);
  await api(`/api/project-registry/${projectId}/main-folder`, "PUT", { folderId: folder.folderId });
  const opened = await api(`/api/project-registry/${projectId}/open`, "POST");
  console.log(`项目已打开: ${projectId}`);
  await waitUntil(async () => {
    try {
      await api(`/api/projects/${projectId}/goals`, "POST", {
        goalId: "style-review-goal", inputId: "style-review-seed",
        intent: "Review the goal-board style system in day and night themes.",
        name: "primary", modelId: "gpt-4o-mini",
      });
      return true;
    } catch (error) {
      if (String(error).includes("409") || String(error).includes("already")) return true;
      throw error;
    }
  }, 30_000, "创建 draft goal");
  console.log("draft goal 已创建: style-review-goal");

  // 3. vite dev（直跑 bin，避免包管理器注入）
  const vite = spawn(join(APP_ROOT, "node_modules", ".bin", "vite"), ["--port", String(VITE_PORT), "--strictPort"], { cwd: APP_ROOT, stdio: ["ignore", "pipe", "pipe"] });
  children.push({ proc: vite, name: "vite" });
  let viteErr = "";
  vite.stderr.on("data", (chunk) => { viteErr += chunk.toString("utf8"); });
  vite.stdout.on("data", (chunk) => { viteErr += chunk.toString("utf8"); });
  await waitUntil(async () => {
    try { return (await fetch(VITE_ORIGIN)).ok; } catch { return false; }
  }, 60_000, `vite dev 起服（${viteErr.slice(-400)}）`);
  console.log(`vite dev 就绪: ${VITE_ORIGIN}`);

  // 4. chrome headless (CDP pipe)
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--window-size=1512,982",
    "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check",
    `--user-data-dir=${userDataDir}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  children.push({ proc: chrome, name: "chrome" });
  const cdp = new Cdp(chrome);
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Runtime.enable", {}, sessionId);

  const bridge = `(function(){
    window.isTauri = true;
    window.__TAURI_INTERNALS__ = {
      invoke: function (cmd) {
        if (cmd === "backend_connection") return Promise.resolve({
          baseUrl: ${JSON.stringify(baseUrl)}, accessToken: ${JSON.stringify(token)}, hostEpoch: "style-webapp-smoke",
        });
        if (cmd === "plugin:event|listen") return Promise.resolve(1);
        return Promise.resolve(null);
      },
      transformCallback: function () { return 1; },
      unregisterCallback: function () { return undefined; },
    };
    document.cookie = "lazygoal_desktop_project=${projectId}; path=/; max-age=3600; samesite=strict";
  })();`;
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: bridge }, sessionId);
  await cdp.send("Page.navigate", { url: `${VITE_ORIGIN}/#${token}` }, sessionId);
  await waitUntil(async () => cdp.evaluate("document.querySelector('.workspace-shell') !== null", sessionId), 90_000, "workspace-shell 渲染");
  console.log("workspace-shell 已渲染（项目概览）");

  const capture = async (name) => {
    const { data } = await cdp.send("Page.captureScreenshot", { format: "png" }, sessionId);
    await writeFile(join(REVIEW_DIR, name), Buffer.from(data, "base64"));
    console.log(`  截图: review/${name}`);
  };
  const setTheme = async (theme) => {
    await cdp.evaluate(`document.documentElement.dataset.theme = ${JSON.stringify(theme)};`, sessionId);
    await sleep(400);
  };
  const shootPair = async (view) => {
    await setTheme("day");
    await capture(`app-${view}-day.png`);
    await setTheme("night");
    await capture(`app-${view}-night.png`);
    await setTheme("day");
  };
  const clickAndStabilize = async (expression, selector, label) => {
    await cdp.evaluate(expression, sessionId);
    await waitUntil(async () => cdp.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`, sessionId), 30_000, label);
    await sleep(700);
  };

  const want = (view) => ONLY_VIEWS === null || ONLY_VIEWS.has(view);

  // shell（项目概览）
  if (want("shell")) await shootPair("shell");

  // session（会话：选 draft goal；桌面分支侧栏为 ProjectList，goal 行为 .project-list-goal）
  if (want("session") || want("trajectory") || want("arch")) {
    await clickAndStabilize(
      "(() => { const b = document.querySelector('.project-list-goal') || document.querySelector('.workspace-recent button'); if (!b) return false; b.click(); return true; })()",
      ".composer", "会话视图渲染",
    );
    if (want("session")) await shootPair("session");

    // trajectory（轨迹 tab）
    if (want("trajectory")) {
      await clickAndStabilize(
        "(() => { const b = document.querySelector('[aria-label=\"Trajectory\"]'); if (!b) return false; b.click(); return true; })()",
        ".trajectory-view", "轨迹视图渲染",
      );
      await shootPair("trajectory");
    }

    // arch（架构视图）
    if (want("arch")) {
      await clickAndStabilize(
        "(() => { const b = [...document.querySelectorAll('[aria-label=\"Goal view\"] button')].find(x => (x.textContent || '').includes('Architecture')); if (!b) return false; b.click(); return true; })()",
        ".architecture-canvas", "架构视图渲染",
      );
      await shootPair("arch");
    }
  }

  console.log(ONLY_VIEWS === null ? "全部 8 张 app 视图截图完成" : `指定视图截图完成: ${[...ONLY_VIEWS].join(", ")}`);
}

try {
  await main();
} finally {
  for (const child of children) {
    try { child.proc.kill("SIGTERM"); } catch { /* 尽力清理 */ }
  }
  await sleep(800);
  for (const child of children) {
    try { child.proc.kill("SIGKILL"); } catch { /* 尽力清理 */ }
  }
}
process.exit(0);
