import assert from "node:assert/strict";
import { test } from "node:test";
import { launchEnvironment } from "../src/view-registry";

for (const viewport of [{ width: 1280, height: 840 }, { width: 390, height: 740 }]) {
  test(`a small upward wheel movement pauses following when activity grows at ${viewport.width}x${viewport.height}`, { timeout: 30_000 }, async () => {
    const env = await launchEnvironment({ view: "session" });
    const { page } = env;
    try {
      await page.setViewportSize(viewport);
      const timeline = page.locator(".timeline");
      await timeline.evaluate(element => {
        const spacer = document.createElement("div");
        spacer.id = "scroll-test-spacer";
        spacer.style.height = "1600px";
        element.querySelector(".session-timeline-feed")!.append(spacer);
      });
      await page.waitForFunction(() => {
        const element = document.querySelector<HTMLElement>(".timeline")!;
        return element.scrollHeight - element.clientHeight - element.scrollTop < 2;
      });
      await timeline.hover();
      await page.mouse.wheel(0, -30);
      await page.getByRole("button", { name: "Jump to latest" }).waitFor({ state: "visible" });
      const before = await timeline.evaluate(element => {
        const items = [...element.querySelectorAll<HTMLElement>("[data-item-id]")]
          .filter(item => item.getBoundingClientRect().top < element.getBoundingClientRect().top);
        const anchor = items.at(-1);
        return {
          scrollTop: element.scrollTop,
          anchorId: anchor?.dataset.itemId,
          anchorOffset: anchor === undefined ? undefined
            : anchor.getBoundingClientRect().top - element.getBoundingClientRect().top,
        };
      });
      await page.locator("#scroll-test-spacer").evaluate(element => { element.style.height = "1800px"; });
      await page.waitForTimeout(200);
      const after = await timeline.evaluate((element, anchorId) => {
        const anchor = anchorId === undefined
          ? undefined
          : [...element.querySelectorAll<HTMLElement>("[data-item-id]")]
            .find(item => item.dataset.itemId === anchorId);
        return {
          scrollTop: element.scrollTop,
          anchorOffset: anchor === undefined ? undefined
            : anchor.getBoundingClientRect().top - element.getBoundingClientRect().top,
        };
      }, before.anchorId);
      assert.ok(Math.abs(after.scrollTop - before.scrollTop) < 2,
        `reading position changed from ${before.scrollTop} to ${after.scrollTop}`);
      if (before.anchorOffset !== undefined && after.anchorOffset !== undefined) {
        assert.ok(Math.abs(after.anchorOffset - before.anchorOffset) <= 2,
          `anchored item moved from ${before.anchorOffset} to ${after.anchorOffset}`);
      }
      await page.getByRole("button", { name: "Jump to latest" }).click();
      await page.waitForFunction(() => {
        const element = document.querySelector<HTMLElement>(".timeline")!;
        return element.scrollHeight - element.clientHeight - element.scrollTop < 2;
      });
    } finally {
      await env.cleanup();
    }
  });
}
