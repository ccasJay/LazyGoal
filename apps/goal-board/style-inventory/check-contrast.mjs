#!/usr/bin/env node
/**
 * AA 对比度检查（WCAG 2.x）
 *
 * 从 ../src/ui.css 解析 :root（day）与 [data-theme="night"]（night）两套语义调色板，
 * 对关键前景/背景配对计算对比度：
 *   - text 级（正文文字）≥ 4.5:1
 *   - graphic 级（焦点环等图形指示）≥ 3:1
 * 任一配对不达标则以非零退出码结束。
 *
 * 用法：node check-contrast.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { themePalettes, contrast } from "./color-contrast.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const UI_CSS = join(HERE, "..", "src", "ui.css");

/* ---------- 1. 解析 ui.css 的两套调色板 ---------- */

const { day: paletteDay, night: paletteNight } = themePalettes(readFileSync(UI_CSS, "utf8"));

/* ---------- 3. 关键配对清单 ---------- */

const LEVELS = { text: 4.5, graphic: 3.0 };

/** [前景令牌, 背景令牌, 等级] */
const PAIRS = [
  // 正文文字（≥ 4.5:1）
  ["--text", "--panel", "text"],
  ["--text", "--surface", "text"],
  ["--text", "--surface-raised", "text"],
  ["--text", "--surface-hover", "text"],
  ["--text", "--surface-wash", "text"],
  ["--text", "--accent-soft", "text"],
  ["--text", "--accent-selected", "text"],
  ["--text-secondary", "--surface", "text"],
  ["--muted", "--panel", "text"],
  ["--muted", "--surface", "text"],
  ["--muted", "--surface-raised", "text"],
  ["--muted", "--surface-hover", "text"],
  ["--muted", "--surface-wash", "text"],
  ["--subtle", "--panel", "text"],
  ["--subtle", "--surface-raised", "text"],
  ["--accent-ink", "--panel", "text"],
  ["--accent-ink", "--surface", "text"],
  ["--accent-ink", "--accent-soft", "text"],
  ["--accent-ink", "--accent-selected", "text"],
  ["--accent-contrast", "--accent", "text"],
  ["--accent-contrast", "--accent-hover", "text"],
  ["--solid-contrast", "--text", "text"],
  ["--solid-contrast", "--danger-solid", "text"],
  ["--solid-contrast", "--danger-hover", "text"],
  ["--success", "--panel", "text"],
  ["--success", "--surface-raised", "text"],
  ["--success", "--success-soft", "text"],
  ["--warning", "--panel", "text"],
  ["--warning", "--surface-raised", "text"],
  ["--warning", "--warning-soft", "text"],
  ["--danger", "--panel", "text"],
  ["--danger", "--surface-raised", "text"],
  ["--danger", "--danger-soft", "text"],
  ["--event-model", "--panel", "text"],
  ["--event-model", "--event-model-soft", "text"],
  // 状态组合对（跨消费组合）：
  // 选中组合 —— 侧栏/导航选中项、分段选中、权限模式选中、field 选中底上的各类前景
  ["--text", "--accent-selected", "text"],
  ["--text-secondary", "--accent-selected", "text"],
  ["--accent-ink", "--accent-selected", "text"],
  ["--accent-selected-ink", "--accent-selected", "text"],
  // 按下组合 —— Button default 变体按下态（active:bg-state-pressed-solid + text-primary-foreground）
  // 与中性变体按下态（active:bg-state-pressed，前景 --state-pressed-ink）；禁用态 WCAG 豁免不计对
  ["--accent-contrast", "--accent-hover", "text"],
  ["--accent-contrast", "--state-pressed-solid", "text"],
  ["--state-pressed-ink", "--state-pressed", "text"],
  ["--text", "--surface-active", "text"],
  // 图形/焦点指示（≥ 3:1）
  // 轨迹标记绘制在 .tr-timeline 的 --surface 上，不以卡片底色代替实际轨道底色。
  ["--trajectory-event-context", "--surface", "graphic"],
  ["--trajectory-event-model", "--surface", "graphic"],
  ["--trajectory-event-tool", "--surface", "graphic"],
  ["--trajectory-event-error", "--surface", "graphic"],
  ["--field-border", "--panel", "graphic"],
  ["--field-border", "--surface", "graphic"],
  ["--field-border", "--surface-raised", "graphic"],
  ["--field-border", "--accent-selected", "graphic"],
  ["--field-border-hover", "--surface-hover", "graphic"],
  ["--focus-ring", "--panel", "graphic"],
  ["--focus-ring", "--surface-raised", "graphic"],
];

/* ---------- 4. 输出与判定 ---------- */

let failures = 0;
const width = (s, n) => String(s).padEnd(n);

console.log(`对比度检查（ui.css 双主题语义调色板）\n`);
for (const [theme, palette] of [["day(:root)", paletteDay], ["night", paletteNight]]) {
  console.log(`—— ${theme} ——`);
  let worst = { ratio: Infinity };
  for (const [fgToken, bgToken, level] of PAIRS) {
    const fg = palette[fgToken];
    const bg = palette[bgToken];
    if (fg === undefined || bg === undefined) {
      console.error(`  缺令牌: ${fgToken}=${fg} ${bgToken}=${bg}`);
      failures++;
      continue;
    }
    const ratio = contrast(fg, bg);
    const threshold = LEVELS[level];
    const pass = ratio >= threshold;
    if (!pass) failures++;
    if (ratio < worst.ratio) worst = { ratio, fgToken, bgToken };
    console.log(
      `  ${pass ? "✓" : "✗"} ${width(fgToken, 18)}/${width(bgToken, 20)} ` +
        `${ratio.toFixed(2)}:1  (≥ ${threshold})  ${fg} on ${bg}${pass ? "" : "  <-- 不达标"}`,
    );
  }
  console.log(`  最低配对: ${worst.fgToken}/${worst.bgToken} = ${worst.ratio.toFixed(2)}:1\n`);
}

if (failures > 0) {
  console.error(`\n共 ${failures} 个配对不达标（AA 失败）`);
  process.exit(1);
}
console.log("全部配对达标：正文 ≥ 4.5:1，图形 ≥ 3.0:1（AA 通过）");
