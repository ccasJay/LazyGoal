import { writeFile } from "node:fs/promises";
import { PNG } from "pngjs";

/** 保存 WebView 可视区；macOS 的嵌入式驱动可能把原生标题栏的高度附在图像底部。 */
export async function saveViewportScreenshot(path) {
  const screenshot = PNG.sync.read(await browser.saveScreenshot(path));
  const { width, height } = await browser.execute(() => ({ width: innerWidth, height: innerHeight }));
  if (width <= 0 || height <= 0) return;
  const viewportHeight = Math.round(height * screenshot.width / width);
  if (viewportHeight >= screenshot.height) return;

  const viewport = new PNG({ width: screenshot.width, height: viewportHeight });
  PNG.bitblt(screenshot, viewport, 0, 0, viewport.width, viewport.height, 0, 0);
  await writeFile(path, PNG.sync.write(viewport));
}

/** 等待元素出现在页面上。 */
export async function waitForDisplayed(selector, timeoutMs = 30_000) {
  const element = await browser.$(selector);
  await element.waitForDisplayed({ timeout: timeoutMs, timeoutMsg: `Element "${selector}" was not displayed` });
  return element;
}

/** 等待元素文字包含指定片段。 */
export async function waitForText(selector, needle, timeoutMs = 30_000) {
  await browser.waitUntil(async () => {
    const elements = await browser.$$(selector);
    for (const element of elements) {
      const text = await element.getText();
      if (text.includes(needle)) return true;
    }
    return false;
  }, { timeout: timeoutMs, interval: 200, timeoutMsg: `No element matching "${selector}" contained "${needle}"` });
}

/** 点击可见且可点击的元素。 */
export async function click(selector) {
  const element = await waitForDisplayed(selector);
  await element.waitForClickable({ timeout: 30_000, timeoutMsg: `Element "${selector}" was not clickable` });
  await element.click();
}

export async function quitApp() {
  try {
    await browser.execute(() => window.__TAURI__.core.invoke("ui_harness_quit"));
  } catch {
    // 退出过程中页面断开，属于预期结果。
  }
}
