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

const HERE = dirname(fileURLToPath(import.meta.url));
const UI_CSS = join(HERE, "..", "src", "ui.css");

/* ---------- 1. 解析 ui.css 的两套调色板 ---------- */

function parseBlock(css, selectorRe) {
  const m = css.match(new RegExp(String.raw`${selectorRe}\s*\{([^}]*)\}`));
  if (!m) throw new Error(`ui.css 中未找到块: ${selectorRe}`);
  const tokens = {};
  for (const [, name, value] of m[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    tokens[name] = value.trim();
  }
  return tokens;
}

const css = readFileSync(UI_CSS, "utf8");
const day = parseBlock(css, ":root");
const night = parseBlock(css, String.raw`\[data-theme="night"\]`);

/** 把 `var(--x)` 引用解析到同块内的字面值（支持链式引用与环检测）。 */
function dereference(palette) {
  const resolved = {};
  for (const [name, value] of Object.entries(palette)) {
    let current = value;
    const seen = new Set([name]);
    while (true) {
      const m = current.match(/^var\((--[\w-]+)\)$/);
      if (m === null) break;
      const target = m[1];
      if (seen.has(target)) throw new Error(`令牌引用成环: ${[...seen, target].join(" -> ")}`);
      seen.add(target);
      current = palette[target];
      if (current === undefined) throw new Error(`令牌引用缺失: ${name} -> ${target}`);
    }
    resolved[name] = current;
  }
  return resolved;
}
const paletteDay = dereference(day);
const paletteNight = dereference(night);

/* ---------- 2. sRGB -> 相对亮度 -> WCAG 对比度 ---------- */

function channelToLinear(c8) {
  const c = c8 / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function parseColor(value) {
  const v = value.trim();
  let m = v.match(/^#([0-9a-fA-F]{6})$/);
  if (m) {
    const hex = m[1];
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }
  m = v.match(/^#([0-9a-fA-F]{3})$/);
  if (m) {
    const h = m[1];
    return [0, 1, 2].map((i) => parseInt(h[i] + h[i], 16));
  }
  m = v.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*[\d.]+\s*)?\)$/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  throw new Error(`无法解析颜色值: ${value}`);
}

function luminance(value) {
  const [r, g, b] = parseColor(value);
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

function contrast(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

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
