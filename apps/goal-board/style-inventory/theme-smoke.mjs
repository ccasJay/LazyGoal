#!/usr/bin/env node
/**
 * Settings 主题入口冒烟：产品入口切换 day/night + 重启保持断言。
 *
 * 链路复用 webapp-smoke.mjs（sidecar + vite + CDP 伪造桥）。断言：
 *  1. 打开 Settings → Appearance 区出现 Theme 行（Day/Night RadioGroup）；
 *  2. 点击 Night → documentElement.dataset.theme === "night"（即时生效）；
 *  3. 存储层：localStorage.getItem("lazygoal_theme") === "night" 且 cookie 中无该 key；
 *  4. 刷新页面 → 仍为 night（localStorage 持久化 + main.tsx 启动早应用）；
 *  5. 点击 Day 恢复 → dataset.theme === "day"，localStorage 同步为 day，刷新保持 day。
 * 用法：node theme-smoke.mjs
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
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TSX = join(REPO_ROOT, "node_modules", ".bin", "tsx");
const VITE_BIN = join(APP_ROOT, "node_modules", ".bin", "vite");
const VITE_PORT = 4174;
const VITE_ORIGIN = `http://localhost:${VITE_PORT}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitUntil(fn, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  let lastError = "";
  while (Date.now() < deadline) {
    try { if (await fn()) return; } catch (error) { lastError = String(error); }
    await sleep(400);
  }
  throw new Error(`等待超时: ${label}${lastError ? `（${lastError}）` : ""}`);
}

async function readUntil(stream, prefix, timeoutMs = 60_000) {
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
    const onTimeout = () => { cleanup(); reject(new Error(`等待 ${prefix} 超时`)); };
    function cleanup() { clearTimeout(timer); stream.off("data", onData); }
    timer = setTimeout(onTimeout, timeoutMs);
    stream.on("data", onData);
  });
}

class Cdp {
  constructor(proc) {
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
    if (result.exceptionDetails) throw new Error(`evaluate 失败: ${JSON.stringify(result.exceptionDetails)}`);
    return result.result.value;
  }
}

const children = [];
async function main() {
  if (!existsSync(CHROME)) throw new Error(`未找到 Chrome: ${CHROME}`);
  const root = await mkdtemp(join(tmpdir(), "lg-theme-smoke-"));
  const home = join(root, "home");
  const project = join(root, "project");
  const profilesDir = join(home, "agent-profiles");
  await Promise.all([mkdir(profilesDir, { recursive: true }), mkdir(project, { recursive: true })]);
  await writeFile(join(profilesDir, "default.json"), JSON.stringify({
    schemaVersion: 1, id: "default", name: "Theme Smoke", description: "Theme smoke",
    systemPrompt: "Ask the user one question, then wait for input.",
    instructions: ["Follow the requested interaction."], toolIds: ["bash"],
  }));
  await writeFile(join(home, "settings.json"), JSON.stringify({
    providers: { "openai-compatible": { primary: { apiKey: "sk-theme-smoke", baseUrl: "http://127.0.0.1:9/v1", models: [{ id: "gpt-4o-mini", contextWindow: 16000, maxOutputTokens: 4096 }] } } },
    selection: { family: "openai-compatible", name: "primary", model: "gpt-4o-mini" },
  }, null, 2) + "\n", { mode: 0o600 });
  await writeFile(join(project, "README.md"), "# Theme smoke\n");

  const token = randomBytes(32).toString("base64url");
  const sidecarEnv = { ...process.env, LAZYGOAL_HOME: home, LAZYGOAL_ALLOWED_ORIGINS: VITE_ORIGIN };
  for (const key of Object.keys(sidecarEnv)) if (key.startsWith("LLM_")) delete sidecarEnv[key];
  const sidecar = spawn(TSX, ["src/desktop-sidecar-entry.ts"], { cwd: SERVER_ROOT, env: sidecarEnv, stdio: ["pipe", "pipe", "pipe"] });
  children.push(sidecar);
  sidecar.stdin.write(JSON.stringify({ kind: "start", protocol: 1, token }) + "\n");
  const readyLine = await readUntil(sidecar.stdout, "LAZYGOAL_SIDECAR_READY ");
  const baseUrl = `http://127.0.0.1:${JSON.parse(readyLine).port}`;

  const api = async (path, method = "GET", body) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${path} -> ${response.status}: ${text}`);
    return text.length > 0 ? JSON.parse(text) : {};
  };
  const projectId = (await api("/api/project-registry", "POST", { name: "theme-smoke" })).project.projectId;
  const addedFolder = await api(`/api/project-registry/${projectId}/folders`, "POST", { directory: project });
  const folder = (addedFolder.project.folders ?? []).find((entry) => entry.path === project) ?? addedFolder.project.folders[0];
  await api(`/api/project-registry/${projectId}/main-folder`, "PUT", { folderId: folder.folderId });
  await api(`/api/project-registry/${projectId}/open`, "POST");
  await api(`/api/projects/${projectId}/goals`, "POST", {
    goalId: "theme-smoke-goal", inputId: "seed", intent: "Theme smoke.",
    name: "primary", modelId: "gpt-4o-mini",
  });

  const vite = spawn(VITE_BIN, ["--port", String(VITE_PORT), "--strictPort"], { cwd: APP_ROOT, stdio: ["ignore", "pipe", "pipe"] });
  children.push(vite);
  await waitUntil(async () => { try { return (await fetch(VITE_ORIGIN)).ok; } catch { return false; } }, 60_000, "vite dev");

  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--window-size=1512,982",
    "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check",
    `--user-data-dir=${join(root, "chrome-profile")}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  children.push(chrome);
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
          baseUrl: ${JSON.stringify(baseUrl)}, accessToken: ${JSON.stringify(token)}, hostEpoch: "theme-smoke",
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
  await sleep(500);

  // 1. 启动默认 day（无偏好时）
  const initial = await cdp.evaluate("document.documentElement.dataset.theme", sessionId);
  console.log(`启动主题（预期 day）: ${initial}`);

  // 2. 打开 Settings → Appearance
  await cdp.evaluate("document.querySelector('.workspace-settings')?.click()", sessionId);
  await waitUntil(async () => cdp.evaluate("document.querySelector('.settings-dialog') !== null || document.querySelector('.settings-page') !== null", sessionId), 20_000, "Settings 打开");
  await waitUntil(async () => cdp.evaluate("document.querySelector('.settings-nav') !== null", sessionId), 20_000, "Settings 分区导航出现");
  await cdp.evaluate(String.raw`(() => { const nav = [...document.querySelectorAll('.settings-nav button')].find(b => (b.textContent || '').includes('Appearance')); if (!nav) return false; nav.click(); return true; })()`, sessionId);
  await waitUntil(async () => cdp.evaluate("document.body.textContent.includes('Theme') && document.querySelector('[role=radio][value=\"night\"]') !== null", sessionId), 20_000, "Appearance 分区 Theme 行出现");
  console.log("Settings → Appearance 分区，Theme 行可见 ✓");

  const capture = async (name) => {
    const { data } = await cdp.send("Page.captureScreenshot", { format: "png" }, sessionId);
    await writeFile(join(HERE, "review", name), Buffer.from(data, "base64"));
    console.log(`  截图: review/${name}`);
  };
  await capture("settings-theme-day.png");


  // 3. 点 Night → 即时生效
  const nightClicked = await cdp.evaluate(String.raw`(() => { const night = document.querySelector('[role=radio][value="night"]'); if (!night) return false; night.click(); return true; })()`, sessionId);
  await waitUntil(async () => cdp.evaluate("document.documentElement.dataset.theme === 'night'", sessionId), 10_000, "night 即时生效");
  const nightBody = await cdp.evaluate("getComputedStyle(document.body).backgroundColor", sessionId);
  console.log(`Night 即时生效 ✓ body=${nightBody}（预期 rgb(25, 24, 22)）`);
  const nightStorage = await cdp.evaluate(String.raw`(() => JSON.stringify({
    stored: window.localStorage.getItem("lazygoal_theme"),
    cookieLeak: document.cookie.includes("lazygoal_theme"),
  }))()`, sessionId);
  const nightStorageParsed = JSON.parse(nightStorage);
  console.log(`存储层: localStorage=${nightStorageParsed.stored}（预期 night）、cookie 残留=${nightStorageParsed.cookieLeak}（预期 false）`);
  if (nightStorageParsed.stored !== "night" || nightStorageParsed.cookieLeak !== false) {
    throw new Error(`主题持久化存储层断言失败: ${nightStorage}`);
  }
  await capture("settings-theme-night.png");

  // 4. 刷新 → 保持 night（cookie + 启动早应用）
  await cdp.send("Page.navigate", { url: `${VITE_ORIGIN}/#${token}` }, sessionId);
  await waitUntil(async () => cdp.evaluate("document.readyState === 'complete' && document.documentElement.dataset.theme === 'night'", sessionId), 30_000, "刷新后 night 保持");
  console.log("刷新后 night 保持 ✓（持久化 + 启动早应用）");

  // 5. 恢复 day → 刷新保持 day
  await cdp.evaluate("document.querySelector('.workspace-settings')?.click()", sessionId);
  await waitUntil(async () => cdp.evaluate("document.body.textContent.includes('Theme')", sessionId), 20_000, "Settings 再开");
  const dayClicked = await cdp.evaluate(String.raw`(() => { const day = document.querySelector('[role=radio][value="day"]'); if (!day) return false; day.click(); return true; })()`, sessionId);
  await waitUntil(async () => cdp.evaluate("document.documentElement.dataset.theme === 'day'", sessionId), 10_000, "day 即时生效");
  const dayStorage = await cdp.evaluate(String.raw`(() => window.localStorage.getItem("lazygoal_theme"))()`, sessionId);
  console.log(`恢复后存储层: localStorage=${dayStorage}（预期 day）`);
  if (dayStorage !== "day") throw new Error(`恢复 Day 后存储层断言失败: ${dayStorage}`);
  await cdp.send("Page.navigate", { url: `${VITE_ORIGIN}/#${token}` }, sessionId);
  await waitUntil(async () => cdp.evaluate("document.readyState === 'complete' && document.documentElement.dataset.theme === 'day'", sessionId), 30_000, "刷新后 day 保持");
  console.log("恢复 Day 并刷新保持 ✓");
  console.log("主题入口冒烟全部通过");
}

try {
  await main();
} finally {
  for (const child of children) { try { child.kill("SIGTERM"); } catch { /* 尽力 */ } }
  await sleep(800);
  for (const child of children) { try { child.kill("SIGKILL"); } catch { /* 尽力 */ } }
}
process.exit(0);
