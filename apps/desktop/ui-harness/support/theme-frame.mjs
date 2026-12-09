import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";

/** Check the captured raster, not the DOM or filename: a stale WebView frame can disagree with both. */
export function assertFramePalette({ width, height, data }, theme) {
  assert.ok(theme === "day" || theme === "night", "Unknown capture theme");
  let light = 0, dark = 0, count = 0;
  const step = Math.max(1, Math.floor(Math.min(width, height) / 120));
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 240) continue;
      const brightness = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
      if (brightness >= 175) light++;
      if (brightness <= 95) dark++;
      count++;
    }
  }
  const [surface, ink] = theme === "day" ? [light, dark] : [dark, light];
  // Paper/ink are far apart in both palettes. Allow charts, grids, and antialiasing,
  // but reject reversed, transparent, or blank frames even if the dataset changed.
  assert.ok(count > 0 && surface / count >= 0.55 && ink / count >= 0.0005,
    `Screenshot is not a populated ${theme} frame (light ${light}/${count}, dark ${dark}/${count}).`);
}

export async function assertScreenshotTheme(path, theme) {
  assertFramePalette(PNG.sync.read(await readFile(path)), theme);
}
