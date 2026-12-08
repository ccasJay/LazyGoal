#!/usr/bin/env node
/**
 * 清单页分块截图 + 零依赖验证。
 *
 * TODO8：对 style-inventory/index.html 按 6 令牌类 + 8 原语族分块截图，
 *        两主题各一遍（URL 用 #theme= 与 #focus= 参数），
 *        产物 review/tokens-<类>-<day|night>.png、review/family-<族>-<day|night>.png。
 * TODO9：headless 打开 file:// 页面，断言：
 *        a) 渲染后 DOM 无外部 http(s) 引用（css/js/font）；
 *        b) console error 与未捕获异常计数为 0。
 * 任一断言失败以非零退出。
 *
 * 用法：node shoot-inventory.mjs
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const INVENTORY = join(HERE, "index.html");
const REVIEW_DIR = join(HERE, "review");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitUntil(fn, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await fn()) return;
    await sleep(250);
  }
  throw new Error(`等待超时: ${label}`);
}

class Cdp {
  constructor(proc) {
    this.writer = proc.stdio[3];
    this.nextId = 1;
    this.pending = new Map();
    this.eventListeners = [];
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
        } else if (message.method !== undefined) {
          for (const listener of this.eventListeners) listener(message);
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

async function main() {
  if (!existsSync(CHROME)) throw new Error(`未找到 Chrome: ${CHROME}`);
  if (!existsSync(INVENTORY)) throw new Error("未找到 index.html，先运行 generate-inventory.mjs");
  await mkdir(REVIEW_DIR, { recursive: true });
  const userDataDir = await mkdtemp(join(tmpdir(), "lg-inv-chrome-"));
  const fileUrl = `file://${INVENTORY}`;

  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--window-size=1512,1200",
    "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check",
    `--user-data-dir=${userDataDir}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  try {
    const cdp = new Cdp(chrome);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);

    /* ---------- TODO9：console error / 异常收集 + DOM 外链断言 ---------- */
    const consoleErrors = [];
    const exceptions = [];
    cdp.eventListeners.push((message) => {
      if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
        consoleErrors.push(message.params.args.map((arg) => arg.value ?? arg.description ?? "?").join(" "));
      }
      if (message.method === "Runtime.exceptionThrown") {
        exceptions.push(message.params.exceptionDetails.text);
      }
    });

    await cdp.send("Page.navigate", { url: `${fileUrl}#theme=day` }, sessionId);
    await waitUntil(async () => cdp.evaluate("document.readyState === 'complete' && document.querySelectorAll('.inv-section').length === 18", sessionId), 30_000, "清单页 14 区块渲染");
    await sleep(600);
    const domCheck = await cdp.evaluate(`(() => {
      const html = document.documentElement.outerHTML;
      const external = (html.match(/(?:src|href)="https?:\\/\\/[^"]*"/g) || []).length;
      const links = (html.match(/<link\\b/gi) || []).length;
      const scripts = document.querySelectorAll('script[src], link[href^="http"], img[src^="http"], iframe').length;
      return { external, links, scripts, sections: document.querySelectorAll('.inv-section').length, rows: document.querySelectorAll('article.inv-row').length };
    })()`, sessionId);
    console.log("零依赖断言:", JSON.stringify(domCheck));
    if (domCheck.external !== 0 || domCheck.scripts !== 0 || domCheck.links !== 0) {
      throw new Error(`清单页存在外部引用：${JSON.stringify(domCheck)}`);
    }
    const nightApplied = await cdp.evaluate(`(async () => {
      location.hash = '#theme=night';
      await new Promise(r => setTimeout(r, 200));
      return document.documentElement.dataset.theme === 'night'
        && getComputedStyle(document.body).backgroundColor === 'rgb(25, 24, 22)';
    })()`, sessionId);
    if (nightApplied !== true) throw new Error("night 主题切换未生效（body 背景非 #191816）");
    console.log("night 主题切换生效 ✓");

    /* ---------- TODO8：6 令牌类 + 8 族 × 2 主题分块截图 ---------- */
    const tokenBlocks = ["color", "radius", "font", "space", "shadow", "motion"];
    const familyBlocks = ["button", "chip", "card", "typography", "form", "data", "feedback", "nav"];
    const stateBlocks = ["three", "disro", "visual", "matrix"];
    const capture = async (name, theme, focus) => {
      await cdp.send("Page.navigate", { url: `${fileUrl}#theme=${theme}&focus=${focus}` }, sessionId);
      await waitUntil(async () => cdp.evaluate(
        `document.readyState === 'complete' && document.body.getAttribute('data-focus-mode') === 'true' && document.querySelectorAll('.inv-section:not(.inv-hidden)').length === 1`,
        sessionId), 20_000, `focus=${focus} 渲染`);
      await sleep(350);
      const { data } = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, sessionId);
      await writeFile(join(REVIEW_DIR, name), Buffer.from(data, "base64"));
      console.log(`  截图: review/${name}`);
    };
    for (const block of tokenBlocks) {
      await capture(`tokens-${block}-day.png`, "day", block);
      await capture(`tokens-${block}-night.png`, "night", block);
    }
    for (const block of familyBlocks) {
      await capture(`family-${block}-day.png`, "day", block);
      await capture(`family-${block}-night.png`, "night", block);
    }
    for (const block of stateBlocks) {
      await capture(`state-${block}-day.png`, "day", `state-${block}`);
      await capture(`state-${block}-night.png`, "night", `state-${block}`);
    }

    /* ---------- TODO9：console error 计数 ---------- */
    await sleep(500);
    console.log(`console error 计数: ${consoleErrors.length}, 未捕获异常计数: ${exceptions.length}`);
    if (consoleErrors.length > 0 || exceptions.length > 0) {
      throw new Error(`清单页有 console 错误：${JSON.stringify({ consoleErrors, exceptions })}`);
    }
    console.log("零依赖验证通过：无外链、console error = 0");
  } finally {
    chrome.kill("SIGTERM");
    await sleep(500);
    chrome.kill("SIGKILL");
    await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
