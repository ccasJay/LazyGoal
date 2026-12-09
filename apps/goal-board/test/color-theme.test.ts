import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { themePalettes, contrast } from "../style-inventory/color-contrast.mjs";

const style = await readFile(new URL("../src/ui.css", import.meta.url), "utf8");
const palettes = themePalettes(style) as Record<string, Record<string, string>>;

function assertPair(foreground: string, background: string, minimum: number) {
  for (const [theme, variables] of Object.entries(palettes)) {
    assert.ok(variables[foreground] && variables[background], `${theme}: unresolved ${foreground} or ${background}`);
    const ratio = contrast(variables[foreground], variables[background]);
    assert.ok(ratio >= minimum, `${theme} ${foreground} on ${background}: ${ratio.toFixed(2)} < ${minimum}`);
  }
}

test("色板按主题解析字面量及别名，拒绝循环、缺失或未合成的透明色", () => {
  const palettes = themePalettes(':root { --base: #fff; --ink: var(--base); } [data-theme="night"] { --base: hsl(0 0% 0%); }');
  assert.equal(contrast(palettes.day["--ink"], palettes.night["--ink"]), 21);
  assert.equal(contrast("hsl(120deg, 100%, 50%)", "rgb(0, 255, 0)"), 1);
  assert.throws(() => themePalettes(':root { --a: var(--b); } [data-theme="night"] {}'), /缺失/);
  assert.throws(() => themePalettes(':root { --a: var(--a); } [data-theme="night"] {}'), /成环/);
  assert.throws(() => contrast("rgba(0,0,0,0.5)", "#fff"), /无法解析/);
  assert.throws(() => contrast("hsl(0, 0% 0%)", "#fff"), /无法解析/);
});

test("界面文字在背景、交互状态和状态底色上达到 WCAG AA 对比度", () => {
  const pairs: [string, string[]][] = [
    ["--text", ["--panel", "--surface", "--surface-raised", "--surface-hover", "--surface-active", "--accent-selected"]],
    ["--muted", ["--panel", "--surface", "--surface-raised", "--surface-hover"]],
    ["--accent-ink", ["--panel", "--surface", "--surface-raised", "--accent-soft"]],
    ["--accent-contrast", ["--accent", "--accent-hover"]],
    ["--accent-selected-ink", ["--accent-selected"]],
    ["--success", ["--panel", "--surface", "--success-soft"]],
    ["--warning", ["--panel", "--surface", "--warning-soft"]],
    ["--danger", ["--panel", "--surface", "--danger-soft"]],
    ["--event-model", ["--panel", "--event-model-soft"]],
    ["--solid-contrast", ["--danger-solid", "--danger-hover"]],
  ];
  for (const [foreground, backgrounds] of pairs) {
    for (const background of backgrounds) {
      assertPair(foreground, background, 4.5);
    }
  }
});

test("输入边框与聚焦环在相邻表面上保持可辨识", () => {
  for (const background of ["--panel", "--surface", "--surface-raised", "--accent-selected"]) {
    assertPair("--focus-ring", background, 3);
  }
  for (const background of ["--panel", "--surface", "--surface-raised", "--accent-selected"]) {
    assertPair("--field-border", background, 3);
  }
  assertPair("--field-border-hover", "--surface-hover", 3);
});
