function parseBlock(css, selectorRe) {
  const m = css.match(new RegExp(String.raw`${selectorRe}\s*\{([^}]*)\}`));
  if (!m) throw new Error(`ui.css 中未找到块: ${selectorRe}`);
  const tokens = {};
  for (const [, name, value] of m[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    tokens[name] = value.trim();
  }
  return tokens;
}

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
/** 根元素的夜色覆盖与日色基础声明按 CSS 层叠合成；未覆盖项继续继承。 */
export function themePalettes(css) {
  const day = parseBlock(css, ":root");
  const overrides = parseBlock(css, String.raw`\[data-theme="night"\]`);
  return { day: dereference(day), night: dereference({ ...day, ...overrides }) };
}

/* ---------- 2. sRGB -> 相对亮度 -> WCAG 对比度 ---------- */

function channelToLinear(c8) {
  const c = c8 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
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
  const fn = /^(rgb|hsl)\(([^()]+)\)$/i.exec(v);
  const raw = fn?.[2].trim() ?? "";
  const parts = raw.includes(",") ? raw.split(",").map(v => v.trim()) : raw.split(/\s+/);
  if (fn?.[1].toLowerCase() === "rgb" && parts.length === 3 && parts.every(c => /^\d+$/.test(c) && +c <= 255)) {
    return parts.map(Number);
  }
  if (fn?.[1].toLowerCase() === "hsl" && parts.length === 3 && /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:deg)?$/.test(parts[0]) &&
      parts.slice(1).every(c => /^(?:\d+(?:\.\d+)?|\.\d+)%$/.test(c) && parseFloat(c) <= 100)) {
    const h = ((parseFloat(parts[0]) % 360) + 360) % 360 / 360;
    const saturation = parseFloat(parts[1]) / 100, lightness = parseFloat(parts[2]) / 100;
    const a = saturation * Math.min(lightness, 1 - lightness);
    return [0, 8, 4].map(n => {
      const k = (n + h * 12) % 12;
      return 255 * (lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    });
  }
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

export function contrast(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}
