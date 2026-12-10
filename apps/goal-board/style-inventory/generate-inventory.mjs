#!/usr/bin/env node
/**
 * 清单生成脚本（防漂移）。
 *
 * 从 ../src/ui.css 提取 :root 与 [data-theme="night"] 令牌块、从 ../src/patterns.css
 * 提取 ui- 原语定义，注入单文件 index.html（零外部依赖，file:// 直开可评审）。
 *
 * 模式：
 *   node generate-inventory.mjs                默认：index.html 存在时先做自校验——
 *                                               内嵌 CSS 副本与源不一致即非零退出（防漂移）；
 *                                               一致时按模板重写（幂等，diff 为空）。
 *   node generate-inventory.mjs --regenerate   跳过校验，无条件重新生成。
 *
 * 幂等性：生成是纯函数（源 CSS + 行数据 → HTML），无时间戳/随机数，重跑字节不变。
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const UI_CSS = join(HERE, "..", "src", "ui.css");
const PATTERNS_CSS = join(HERE, "..", "src", "patterns.css");
const OUT = join(HERE, "index.html");
const STYLE_ID = "inv-css";
const REGENERATE = process.argv.includes("--regenerate");

/* ---------- 1. 提取源 CSS ---------- */

function extractBlock(css, selectorRe) {
  const m = css.match(new RegExp(String.raw`(^\s*${selectorRe}\s*\{[^}]*\})`, "m"));
  if (!m) throw new Error(`源中未找到块: ${selectorRe}`);
  return m[1].trim();
}

const uiCss = readFileSync(UI_CSS, "utf8");
const patternsCss = readFileSync(PATTERNS_CSS, "utf8");
const rootBlock = extractBlock(uiCss, ":root");
const nightBlock = extractBlock(uiCss, String.raw`\[data-theme="night"\]`);
const embeddedCss = [
  "/* ===== 源副本：ui.css 语义令牌（day） ===== */",
  rootBlock,
  "/* ===== 源副本：ui.css 语义令牌（night） ===== */",
  nightBlock,
  "/* ===== 源副本：patterns.css 共享原语 ===== */",
  patternsCss.trim(),
].join("\n");

/* ---------- 2. 行数据（清单内容） ---------- */

const swatch = (token, label) =>
  `<span class="inv-swatch"><span class="inv-swatch-chip" style="background:${token}"></span><code>${token}</code><small>${label}</small></span>`;
const swatches = (list) => `<span class="inv-swatches">${list.join("")}</span>`;

/** 令牌行：[组名, demo, 说明, 示例代码, 场景, 映射] */
const TOKEN_COLOR_ROWS = [
  ["面板与表面", swatches([
    swatch("var(--panel)", "panel"), swatch("var(--surface)", "surface"), swatch("var(--surface-raised)", "raised"),
    swatch("var(--surface-hover)", "hover"), swatch("var(--surface-active)", "active"), swatch("var(--surface-wash)", "wash"),
  ]), "页面、卡片、浮层与交互态的暖纸底色阶；night 主题整体切换为深色阶", "background: var(--surface-raised)", "body 底、卡片底、列表 hover、按下 active、轻提示 wash", "body / .timeline / .queued-input-item"],
  ["线与控件边框", swatches([
    swatch("var(--line)", "line"), swatch("var(--control-border)", "control-border"), swatch("var(--control-border-hover)", "control-border-hover"),
  ]), "分隔线用 --line，控件外框用 --control-border（hover 加深一档）；边框宽度统一 --border-width: 0.5px", "border: var(--border-width) solid var(--control-border)", "卡片描边、分隔线、输入框与下拉外框", ".goal-info-panel / .ui-input"],
  ["accent 主色（紫罗兰）", swatches([
    swatch("var(--accent)", "accent"), swatch("var(--accent-hover)", "accent-hover"), swatch("var(--accent-ink)", "accent-ink"),
    swatch("var(--accent-contrast)", "accent-contrast"), swatch("var(--accent-soft)", "accent-soft"),
    swatch("var(--accent-selected)", "accent-selected"), swatch("var(--accent-border)", "accent-border"), swatch("var(--focus-ring)", "focus-ring"),
  ]), "紫罗兰为默认主题色：实底、悬浮、文字（ink）、底上反白、软底、选中底、描边与焦点环各一档", "background: var(--accent); color: var(--accent-contrast)", "主按钮、选中项、焦点环、running 状态", ".primary / .history-unread / .loading-mark"],
  ["文字", swatches([
    swatch("var(--text)", "text"), swatch("var(--text-secondary)", "text-secondary"), swatch("var(--muted)", "muted"), swatch("var(--subtle)", "subtle"), swatch("var(--solid-contrast)", "solid-contrast"),
  ]), "正文、次级文字、弱化文字与实底反白；day 深墨、night 暖白，均达 AA", "color: var(--muted)", "正文、标题、辅助说明、实底按钮文字", "h1 / .timeline-fact / .stream-state"],
  ["success 语义色", swatches([
    swatch("var(--success)", "success"), swatch("var(--success-soft)", "success-soft"), swatch("var(--success-border)", "success-border"),
  ]), "成功结果：图标与文字用实色，徽章横幅用 soft 底 + border 描边", "background: var(--success-soft); color: var(--success)", "通过横幅、diff 新增行；Run Finished 不使用此色", ".ui-chip-ok"],
  ["warning 语义色", swatches([
    swatch("var(--warning)", "warning"), swatch("var(--warning-soft)", "warning-soft"), swatch("var(--warning-border)", "warning-border"),
  ]), "等待/需输入态：amber 系；night 下为亮金，soft 底加深保证 AA", "background: var(--warning-soft); color: var(--warning)", "needs-input 状态点、审批横幅、等待行", ".list-notice / .floating-approval-guide"],
  ["danger 语义色", swatches([
    swatch("var(--danger)", "danger"), swatch("var(--danger-soft)", "danger-soft"), swatch("var(--danger-border)", "danger-border"),
    swatch("var(--danger-solid)", "danger-solid"), swatch("var(--danger-hover)", "danger-hover"),
  ]), "失败/危险态：实色文字、soft 徽章底与 solid 实底按钮两个档位", "background: var(--danger-solid); color: var(--solid-contrast)", "failed 状态点、删除按钮、错误横幅", ".page-error / .status-dot.failed"],
  ["事件模型色", swatches([swatch("var(--event-model)", "event-model"), swatch("var(--event-model-soft)", "event-model-soft")]), "模型事件标识色，与 accent 同族但语义独立；night soft 底加深至 AA", "color: var(--event-model)", "轨迹模型事件、模型标签", ".timeline-run-status.running / .event-model 徽章"],
];

const TOKEN_OTHER_ROWS = [
  ["圆角 · --radius-small: 7px", `<span class="inv-radius-box" style="border-radius: var(--radius-small)">7px</span>`, "小标记、圆点容器、行内码的圆角档", "border-radius: var(--radius-small)", "状态徽章、行内 code、小图标容器", ".icon / .ui-chip"],
  ["圆角 · --radius-control: 8px", `<span class="inv-radius-box" style="border-radius: var(--radius-control)">8px</span>`, "控件、输入、横幅的圆角档", "border-radius: var(--radius-control)", "按钮、输入框、通知横幅", ".primary / .ui-input"],
  ["圆角 · --radius-overlay: 10px", `<span class="inv-radius-box inv-radius-box-lg" style="border-radius: var(--radius-overlay)">10px</span>`, "大面板与弹层的圆角档", "border-radius: var(--radius-overlay)", "模态、抽屉、大卡片", ".spec-draft-modal / .ui-card"],
  ["字体 · 正文字体栈", `<p class="inv-font-sample">系统 UI 字体栈 The quick brown fox 快捷目标</p>`, "day/night 双主题下的正文字体族：-apple-system, PingFang SC 等系统栈，无外部字体依赖", "font-family: inherit（:root 注入）", "全部视图正文", "style.css :root font-family"],
  ["字体 · --font-mono", `<p class="inv-font-mono-sample">ui-monospace · SF Mono · Menlo · 0123456789</p>`, "代码、路径、指标数字的等宽栈令牌", "font-family: var(--font-mono)", "行内码、payload 预览、diff", ".markdown-body code / .ui-code"],
  ["字体 · 字号档位", `<p><span style="font-size: var(--font-size-xs)">xs 12px</span> · <span style="font-size: var(--font-size-base)">base 14px</span> · <span style="font-size: var(--font-size-title)">title 18px</span></p>`, "三档字号令牌（12/14/18），本 spec 不改档位", "font-size: var(--font-size-xs)", "辅助文字、正文、页面标题", "全视图"],
  ["字体 · 字重档位", `<p><span style="font-weight: var(--font-weight-regular)">regular 400</span> · <span style="font-weight: var(--font-weight-medium)">medium 600</span></p>`, "两档字重令牌；标题与强调用 medium", "font-weight: var(--font-weight-medium)", "区块标题、按钮文字", ".ui-caption / .primary"],
  ["间距 · --space-1: 4px", `<span class="inv-space-rule" style="width: var(--space-1)"></span>`, "最小间距档（组内元素间隙）", "gap: var(--space-1)", "图标与文字间隙", ".composer gap"],
  ["间距 · --space-2: 8px", `<span class="inv-space-rule" style="width: var(--space-2)"></span>`, "行内元素间距档", "gap: var(--space-2)", "徽章行、按钮组", ".ui-chip gap"],
  ["间距 · --space-3: 12px", `<span class="inv-space-rule" style="width: var(--space-3)"></span>`, "卡片内边距与列表行距档", "padding: var(--space-3)", "卡片内边距、dl 行距", ".ui-fields > div padding"],
  ["间距 · --space-4: 16px", `<span class="inv-space-rule" style="width: var(--space-4)"></span>`, "区块内边距档", "padding: var(--space-4)", "卡片内边距", ".ui-card"],
  ["间距 · --space-6: 24px", `<span class="inv-space-rule" style="width: var(--space-6)"></span>`, "页面级留白档", "margin: var(--space-6)", "页面边距、分区间距", ".timeline padding"],
  ["阴影 · --shadow / --shadow-strong", `<span class="inv-shadow-box" style="box-shadow: 0 2px 8px var(--shadow)">shadow</span> <span class="inv-shadow-box" style="box-shadow: 0 4px 12px var(--shadow-strong)">shadow-strong</span>`, "浮层与卡片的投影色令牌（rgba，day 暖黑低透明、night 纯黑高透明）", "box-shadow: 0 2px 8px var(--shadow)", "弹层、抽屉、浮动提示", ".floating-approval-guide / .session .goal-info-panel"],
  ["阴影 · --shadow-overlay 与 --overlay", `<span class="inv-shadow-box" style="box-shadow: var(--shadow-overlay)">overlay 阴影</span> <span class="inv-swatch"><span class="inv-swatch-chip" style="background: var(--overlay)"></span><code>var(--overlay)</code><small>遮罩</small></span>`, "模态投影组合值与半屏遮罩色；遮罩令牌随主题适配", "box-shadow: var(--shadow-overlay)", "模态框、抽屉、全屏遮罩", ".goal-info-backdrop"],
  ["动效 · --motion-fast: 150ms", `<p>过渡时长令牌：hover/选中/展开统一 150ms；--touch-target-size: 44px 保证触控目标。</p>`, "全局动效档位与触控目标尺寸；无 keyframes 改动", "transition: background var(--motion-fast) ease", "控件 hover、分段切换", ".ui-segmented 过渡"],
];

const demoBtn = (cls, text) => `<button class="${cls}" type="button">${text}</button>`;
const chip = (cls, text) => `<span class="ui-chip ${cls}"><span class="d"></span>${text}</span>`;

/** 原语行：[类名, demo, 说明, 示例代码, 场景, 映射] */
const FAMILY_ROWS = {
  "button": [
    [".ui-btn", demoBtn("ui-btn", "主操作"), "实底主按钮：背景 --text、文字 --solid-contrast（day 深底白字 / night 浅底深字），悬浮变 accent", `<button class="ui-btn">主操作</button>`, "页面主操作、提交", ".primary（现有实底主按钮）"],
    [".ui-btn-ghost", demoBtn("ui-btn ui-btn-ghost", "次操作"), "描边按钮：透明底 + --control-border 描边，hover 浮 --surface-hover", `<button class="ui-btn ui-btn-ghost">次操作</button>`, "次要操作、取消", ".secondary"],
    [".ui-btn-danger", demoBtn("ui-btn ui-btn-danger", "危险操作"), "danger 描边按钮：--danger-soft 底 + --danger-border 描边 + --danger 文字", `<button class="ui-btn ui-btn-danger">危险操作</button>`, "删除、终止", ".failure-guidance-actions button"],
    [".ui-btn-pill", demoBtn("ui-btn ui-btn-pill", "⌘"), "99px 图标胶囊按钮（产品胶囊惯例 99px）：28px 圆形图标底", `<button class="ui-btn ui-btn-pill">⌘</button>`, "浮动图标、缩放控件", "新增"],
  ],
  "chip": [
    [".ui-chip", chip("", "默认"), "徽章基类：soft 底 + 语义色文字 + 6px 圆点 .d；radius small", `<span class="ui-chip"><span class="d"></span>标签</span>`, "状态徽章、属性标签", ".tag（项目文件夹标签）"],
    [".ui-chip-ok", chip("ui-chip-ok", "通过"), "成功徽章：--success-soft 底 + --success 文字与圆点", `<span class="ui-chip ui-chip-ok"><span class="d"></span>通过</span>`, "具体结果已通过，不表示 Run 结束", ".ui-chip-ok"],
    [".ui-chip-warn", chip("ui-chip-warn", "等待"), "等待徽章：--warning-soft 底 + --warning", `<span class="ui-chip ui-chip-warn"><span class="d"></span>等待</span>`, "needs-input 状态", ".status-dot.needs-input"],
    [".ui-chip-bad", chip("ui-chip-bad", "失败"), "失败徽章：--danger-soft 底 + --danger", `<span class="ui-chip ui-chip-bad"><span class="d"></span>失败</span>`, "failed 状态", ".status-dot.failed"],
    [".ui-chip-accent", chip("ui-chip-accent", "运行中"), "accent 徽章：--accent-soft 底 + --accent-ink", `<span class="ui-chip ui-chip-accent"><span class="d"></span>运行中</span>`, "running 状态、模型事件", ".timeline-run-status.running"],
    [".ui-chip-plain", chip("ui-chip-plain", "中性"), "中性徽章：--surface-wash 底 + --muted", `<span class="ui-chip ui-chip-plain"><span class="d"></span>中性</span>`, "无状态标签、Run Finished", ".timeline-run-status.ui-chip-plain"],
  ],
  "card": [
    [".ui-card", `<div class="ui-card" style="max-width:280px"><div class="ui-caption">卡片标题</div><p class="inv-demo-text">1px --line 描边、radius overlay、--surface-raised 底的容器卡。</p></div>`, "卡片容器：1px line 边、radius overlay、surface-raised 底，自带 16px 内边距", `<div class="ui-card">…</div>`, "面板、设置分组、审批卡", ".action-approval / .sandbox-review"],
    [".ui-card-padless", `<div class="ui-card ui-card-padless" style="max-width:280px"><div style="padding: var(--space-3)"><p class="inv-demo-text">去内边距变体：内边距交由内容区块自排（列表、表格、图表面）。</p></div></div>`, "去内边距变体：padding 0，适配通栏内容", `<div class="ui-card ui-card-padless">…</div>`, "内嵌列表、通栏内容", "新增"],
    [".ui-card-sep", `<div class="ui-card ui-card-padless" style="max-width:280px"><div style="padding: var(--space-3)"><p class="inv-demo-text">卡片内容</p></div><div class="ui-card-sep">分隔行（虚线顶边 + surface 底）</div></div>`, "虚线分隔行：dashed 顶边 + surface 底 + muted 文字", `<div class="ui-card-sep">脚注</div>`, "卡片页脚、操作行", "新增"],
  ],
  "typography": [
    [".ui-caption", `<div><div class="ui-caption">区块标题</div><p class="inv-demo-text">区块小标题：muted、字重 medium、大写间隔。</p></div>`, "区块小标题：muted 色 + medium 字重 + letter-spacing", `<div class="ui-caption">区块标题</div>`, "卡片分区、表单分组", ".project-section-hint"],
    [".ui-quote", `<p class="ui-quote">引用回复或摘要文字：左线 2px accent-border，次级文字色。</p>`, "左线引用：2px accent 左线 + 次级文字", `<blockquote class="ui-quote">…</blockquote>`, "引用回复、说明性摘录", "新增"],
    [".ui-code", `<p>行内码示例 <code class="ui-code">pnpm build</code> 与 <code class="ui-code">var(--panel)</code>。</p>`, "行内码：mono 栈 + surface-wash 底 + accent-ink 文字 + radius small", `<code class="ui-code">code</code>`, "行内代码、文件名、命令", ".markdown-body :not(pre) > code"],
    [".ui-metric", `<p>会话指标 <span class="ui-metric">12,345</span> tokens · <span class="ui-metric">98.6%</span></p>`, "mono 数字：等宽 + tabular-nums，数字列对齐", `<span class="ui-metric">12,345</span>`, "指标、计数、token 用量", ".session-metrics（现有 mono 数字）"],
  ],
  "form": [
    [".ui-input", `<input class="ui-input" placeholder="输入目标意图…" />`, "单行输入：--control-border 描边、radius control、focus 环 --focus-ring + accent-border", `<input class="ui-input" />`, "搜索框、名称输入", ".question-other-input / .goal-search"],
    [".ui-textarea", `<textarea class="ui-textarea" placeholder="多行输入…"></textarea>`, "多行输入：同输入边框体系，可纵向缩放", `<textarea class="ui-textarea"></textarea>`, "意图编辑、反馈输入", ".composer textarea"],
    [".ui-select", `<select class="ui-select"><option>选项一</option><option>选项二</option></select>`, "下拉选择：统一边框与 focus 环，保留原生箭头（随 color-scheme 主题化）", `<select class="ui-select">…</select>`, "筛选、模型选择", "[data-slot=native-select]"],
  ],
  "data": [
    [".ui-fields", `<dl class="ui-fields" style="max-width:360px"><div><dt>工作目录</dt><dd>/Users/demo/project</dd></div><div><dt>分支</dt><dd>dev</dd></div><div><dt>运行状态</dt><dd>completed</dd></div></dl>`, "dl 键值行：dashed 分隔，dt muted / dd 正文", `<dl class="ui-fields"><div><dt>键</dt><dd>值</dd></div></dl>`, "详情面板、目标信息", ".goal-info-panel 详情区"],
    [".ui-payload", `<pre class="ui-payload" style="max-width:360px">{"goalId":"style-review","runId":"run-1"}</pre>`, "mono 预览块：panel 底、radius control、滚动裁剪", `<pre class="ui-payload">…</pre>`, "请求体、模型输入预览", ".action-input-preview pre"],
    [".ui-diff", `<div class="ui-diff" style="max-width:360px"><div class="add">+ 新增一行</div><div class="del">- 删除一行</div><div>  保留行</div></div>`, "diff 着色行：.add 用 success-soft、.del 用 danger-soft", `<div class="ui-diff"><div class="add">+ …</div></div>`, "代码差异、产物对比", ".timeline diff 行"],
    [".ui-kv", `<dl class="ui-kv"><dt>运行时长</dt><dd><span class="ui-metric">2m 14s</span></dd></dl>`, "行内键值对：dt muted + dd 正文，基线对齐", `<dl class="ui-kv"><dt>键</dt><dd>值</dd></dl>`, "状态行、指标行", ".timeline-fact"],
  ],
  "feedback": [
    [".ui-notice", `<div class="ui-notice" style="max-width:360px"><span>ℹ</span><div>中性提示横幅：surface 底 + line 描边，次级文字。</div></div>`, "提示横幅基类：radius control，四栏变体着色", `<div class="ui-notice">…</div>`, "空态提示、说明横幅", ".session-intro"],
    [".ui-notice-ok", `<div class="ui-notice ui-notice-ok" style="max-width:360px"><span>✓</span><div>成功横幅：success-soft 底 + success-border 描边。</div></div>`, "成功横幅变体", `<div class="ui-notice ui-notice-ok">…</div>`, "完成提示", "新增"],
    [".ui-notice-warn", `<div class="ui-notice ui-notice-warn" style="max-width:360px"><span>⚠</span><div>等待横幅：warning-soft 底 + warning-border 描边 + warning 文字。</div></div>`, "等待/需输入横幅变体", `<div class="ui-notice ui-notice-warn">…</div>`, "审批等待、需输入", ".list-notice / .approval"],
    [".ui-notice-bad", `<div class="ui-notice ui-notice-bad" style="max-width:360px"><span>✕</span><div>错误横幅：danger-soft 底 + danger-border 描边 + danger 文字。</div></div>`, "错误横幅变体", `<div class="ui-notice ui-notice-bad">…</div>`, "失败提示、连接错误", ".page-error / .manage-error-overlay"],
    [".ui-pending", `<div class="ui-pending" style="max-width:360px"><span class="loading-mark"></span>等待模型响应…</div>`, "warn 底等待行：warning-soft 底 + warning 文字，行内等待指示", `<div class="ui-pending">等待…</div>`, "流式等待、队列行", ".floating-approval-guide（等待行）"],
    [".ui-empty", `<div class="ui-empty" style="min-height:96px"><p>暂无内容</p><small>空态引导文案</small></div>`, "空态容器（已有）：居中 muted 引导", `<div class="ui-empty">…</div>`, "空列表、空搜索结果", "已有：.session-empty 等场景"],
    [".ui-feedback", `<div class="ui-feedback" style="padding: var(--space-3)"><p class="inv-demo-text">反馈区容器（已有）：surface 底 + xs 字号的通用反馈块。</p></div>`, "反馈区容器（已有）：surface 底、xs 字号、1.5 行高", `<div class="ui-feedback">…</div>`, "工作区状态反馈", "已有"],
  ],
  "nav": [
    [".ui-tab", `<div class="inv-tab-row"><button class="ui-tab" aria-selected="true" type="button">会话</button><button class="ui-tab" type="button">轨迹</button><button class="ui-tab" type="button">架构</button></div>`, "下划线选中标签：选中 accent-ink 下划线 + medium 字重", `<button class="ui-tab" aria-selected="true">…</button>`, "视图切换、子页签", ".topbar-view-switch 按钮"],
    [".ui-crumb", `<nav class="ui-crumb"><a href="#">项目</a><span class="sep">/</span><a href="#">目标</a><span class="sep">/</span><strong>运行详情</strong></nav>`, "面包屑：链接 muted、当前项正文加粗、分隔符 subtle", `<nav class="ui-crumb">…</nav>`, "路径导航", ".breadcrumb"],
    [".ui-toolbar", `<div class="ui-toolbar" style="padding: var(--space-2) 0"><span class="inv-demo-text">工具栏（已有）：line 底边 + xs 字号的横条容器。</span></div>`, "工具栏容器（已有）：底边 line、xs 字号", `<div class="ui-toolbar">…</div>`, "列表上方操作条", "已有：.session-workspace 区"],
    [".ui-segmented", `<div class="ui-segmented"><button type="button" aria-pressed="true">日</button><button type="button">周</button><button type="button">月</button></div>`, "分段控件（已有）：line 描边胶囊容器，选中项 accent-selected 底", `<div class="ui-segmented">…</div>`, "互斥视图切换、密度切换", "已有"],
  ],
};

const FAMILY_LABELS = {
  button: "按钮", chip: "徽章", card: "卡片", typography: "排版",
  form: "表单", data: "数据展示", feedback: "反馈", nav: "导航",
};

/* ---------- 状态体系区行数据（三态分离 · 禁用/只读 · 四态视觉 · 组件矩阵） ---------- */

const stateDemo = (cls, label) => `<button class="ui-btn ${cls}" type="button">${label}</button>`;
const STATE_ROWS = {
  three: [[
    "三态 · 选中/按下/焦点",
    `<span class="inv-state-demo">
      ${stateDemo("", "默认")}${stateDemo("demo-hover", "悬停")}${stateDemo("demo-pressed", "按下")}${stateDemo("demo-selected", "选中")}${stateDemo("demo-focus", "键盘焦点")}
      <span class="inv-state-live"><button class="ui-btn" type="button">活体验 · 可按</button><button class="ui-btn ui-btn-ghost" type="button">活体验 · 中性可按</button></span>
    </span>`,
    "三态分离令牌对：选中=--accent-selected 浅紫 tint + --accent-selected-ink 深字；实底按下=--state-pressed-solid（day 加深紫/night 提亮紫，前景不变）；中性按下=--state-pressed 中性底 + --state-pressed-ink 深字；键盘焦点=focus-visible 统一 ring（0.5px --focus-ring + offset-2）",
    "active:bg-state-pressed-solid / active:bg-state-pressed",
    "按钮、分段控件、页签、侧栏项、field 选中卡的全部交互态",
    "Button cva / .ui-btn / .ui-segmented / .project-list-goal",
  ]],
  disro: [[
    "禁用 vs 只读",
    `<span class="inv-state-demo">
      <button class="ui-btn ui-disabled" type="button">禁用按钮</button>
      <pre class="ui-payload ui-readonly" tabindex="0">{"goalId":"demo-goal","runId":"run-1","status":"completed"}</pre>
    </span>`,
    "禁用=不可操作：opacity var(--state-disabled-opacity) + cursor not-allowed + pointer-events none；只读=可聚焦、可选择、可复制（user-select:text + cursor:text，无淡化，:focus-visible 2px 焦点环；tabindex 由使用方给）",
    `<button class="ui-btn ui-disabled">…</button><pre class="ui-payload ui-readonly" tabindex="0">…</pre>`,
    "禁用：提交中/无权限的动作；只读：轨迹原始数据、payload 展示等可复制内容",
    "Button disabled / .ui-payload 展示区",
  ]],
  visual: [[
    "四态视觉 · loading/stale/failed/empty",
    `<span class="inv-state-demo">
      <span class="inv-skeleton-group"><span class="inv-skeleton"></span><span class="inv-skeleton inv-skeleton-line"></span></span>
      <span class="ui-notice ui-notice-stale" style="max-width:250px"><span>◌</span><div>数据可能过时：上次同步 5 分钟前</div></span>
      <span class="ui-notice ui-notice-bad" style="max-width:220px"><span>✕</span><div>加载失败，无法连接后端</div></span>
      <span class="ui-empty" style="min-height:60px"><small>暂无内容</small></span>
    </span>`,
    "共享视觉规范，样式层不持有业务状态：loading=skeleton 占位（surface-hover 底波动，等价组件 bg-accent 用法）；stale=.ui-notice-stale（warning tint 底 + 1px dashed warning 边）；failed=.ui-notice-bad；empty=.ui-empty。断线保留上次 Run 属功能行为，归原功能管理",
    `<div class="ui-notice ui-notice-stale">…</div>`,
    "会话流恢复中、指标过时提示、请求失败横幅、空列表",
    ".ui-notice 族 / .ui-empty / skeleton 组件",
  ]],
  matrix: [[
    "四组件状态矩阵",
    `<div class="inv-matrix">
      <div><strong>Button</strong>：默认 accent 实底白字 · 悬停 primary-hover · 按下 default=state-pressed-solid、中性变体=state-pressed · 焦点 ring 0.5px+offset-2 · 禁用 opacity 令牌+not-allowed</div>
      <div><strong>Field</strong>：选中 bg-selected+text-selected-ink · 禁用 group opacity 令牌</div>
      <div><strong>Badge</strong>：focus-visible ring 统一 · 无交互态（只读徽标）</div>
      <div><strong>Tabs</strong>：激活=bg-background+text-foreground（页签选中语义，与 aria-current tint 区分）· 焦点 ring · 禁用 opacity-50</div>
    </div>`,
    "Button/Field/Badge/Tabs 的状态类字符串全部映射到状态令牌体系；Tabs 激活保留页签语义（实底+正文色），与 aria-current 选中 tint（浅紫+深字）语义区分",
    "cva: active:bg-state-pressed-solid · has-data-[state=checked]:bg-selected has-data-[state=checked]:text-selected-ink",
    "四组件全状态一致性审查的对照表",
    "components/ui/{button,field,badge,tabs}.tsx",
  ]],
};

const STATE_SECTIONS = [
  { id: "state-three", focus: "state-three", title: "状态体系 · 三态（selected / pressed / focus）", key: "three" },
  { id: "state-disro", focus: "state-disro", title: "状态体系 · 禁用 vs 只读", key: "disro" },
  { id: "state-visual", focus: "state-visual", title: "状态体系 · 四态视觉（loading / stale / failed / empty）", key: "visual" },
  { id: "state-matrix", focus: "state-matrix", title: "状态体系 · 四组件状态矩阵", key: "matrix" },
];
const TOKEN_SECTIONS = [
  { id: "tokens-color", focus: "color", title: "令牌 · 色彩", rows: TOKEN_COLOR_ROWS },
  { id: "tokens-radius", focus: "radius", title: "令牌 · 圆角", rows: TOKEN_OTHER_ROWS.slice(0, 3) },
  { id: "tokens-font", focus: "font", title: "令牌 · 字体", rows: TOKEN_OTHER_ROWS.slice(3, 7) },
  { id: "tokens-space", focus: "space", title: "令牌 · 间距", rows: TOKEN_OTHER_ROWS.slice(7, 12) },
  { id: "tokens-shadow", focus: "shadow", title: "令牌 · 阴影", rows: TOKEN_OTHER_ROWS.slice(12, 14) },
  { id: "tokens-motion", focus: "motion", title: "令牌 · 动效", rows: TOKEN_OTHER_ROWS.slice(14, 15) },
];

/* ---------- 3. 校验行数据与源一致 ---------- */

const definedClasses = new Set();
for (const m of (patternsCss + uiCss).matchAll(/\.((?:ui-)?[a-z][a-z0-9-]*)/g)) definedClasses.add(m[1]);
for (const rows of Object.values(FAMILY_ROWS)) {
  for (const [cls] of rows) {
    const name = cls.replace(/^\./, "");
    if (!definedClasses.has(name)) throw new Error(`行数据引用了源中不存在的类: ${name}`);
  }
}
// 状态区 demo 引用的原语类也必须真实存在于源
for (const needed of ["ui-btn", "ui-btn-ghost", "ui-disabled", "ui-readonly", "ui-payload", "ui-notice", "ui-notice-stale", "ui-notice-bad", "ui-empty"]) {
  if (!definedClasses.has(needed)) throw new Error(`状态区引用了源中不存在的类: ${needed}`);
}

/* ---------- 4. 生成 HTML ---------- */

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function row(demo, desc, code, usage, map) {
  return `<article class="inv-row"><div class="inv-cell inv-demo">${demo}</div>`
    + `<div class="inv-cell inv-desc">${desc}</div>`
    + `<div class="inv-cell inv-code"><code>${esc(code)}</code></div>`
    + `<div class="inv-cell inv-usage">${usage}</div>`
    + `<div class="inv-cell inv-map">${map}</div></article>`;
}

const rowHead = `<div class="inv-row inv-row-head"><div class="inv-cell">活体实例</div><div class="inv-cell">说明</div><div class="inv-cell">示例代码</div><div class="inv-cell">适用场景</div><div class="inv-cell">替换映射</div></div>`;

function section(id, focus, title, body) {
  return `<section class="inv-section" id="${id}" data-focus="${focus}"><h2>${title}</h2>${body}</section>`;
}

const sections = [];
for (const s of TOKEN_SECTIONS) {
  const rows = s.rows;
  sections.push(section(s.id, s.focus, s.title, rowHead + rows.map((r) => row(r[1], r[2], r[3], r[4], r[5])).join("\n")));
}
for (const [family, rows] of Object.entries(FAMILY_ROWS)) {
  sections.push(section(`family-${family}`, family, `原语 · ${FAMILY_LABELS[family]}`, rowHead + rows.map((r) => row(r[1], r[2], r[3], r[4], r[5])).join("\n")));
}
for (const s of STATE_SECTIONS) {
  const rows = STATE_ROWS[s.key];
  sections.push(section(s.id, s.focus, s.title, rowHead + rows.map((r) => row(r[1], r[2], r[3], r[4], r[5])).join("\n")));
}

const familyLinks = Object.entries(FAMILY_LABELS).map(([k, v]) => `<a href="#focus=${k}">${v}</a>`).join("");
const tokenLinks = TOKEN_SECTIONS.map((s) => `<a href="#focus=${s.focus}">${s.title.replace("令牌 · ", "")}</a>`).join("");
const stateLinks = `<a href="#focus=state">状态体系</a>`;

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>goal-board 共享样式清单 · day/night</title>
<style id="${STYLE_ID}">
${embeddedCss}
</style>
<style id="inv-page-css">
/* ===== 清单页自身布局样式（仅本页，不进产品） ===== */
:root { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif; font-size: var(--font-size-base); color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; padding: 0 0 64px; background: var(--panel); color: var(--text); }
.inv-header { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 24px; background: var(--surface); border-bottom: var(--border-width) solid var(--line); }
.inv-header h1 { margin: 0; font-size: var(--font-size-title); font-weight: var(--font-weight-medium); }
.inv-header .inv-links { display: flex; gap: 10px; flex-wrap: wrap; font-size: var(--font-size-xs); }
.inv-header a { color: var(--muted); text-decoration: none; padding: 2px 6px; border-radius: var(--radius-small); }
.inv-header a:hover { background: var(--surface-hover); color: var(--text); }
.inv-theme-toggle { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border: var(--border-width) solid var(--control-border); border-radius: var(--radius-control); background: var(--surface-raised); color: var(--text); font-size: var(--font-size-xs); cursor: pointer; }
.inv-theme-toggle:hover { border-color: var(--control-border-hover); }
.inv-intro { padding: 16px 24px; color: var(--muted); font-size: var(--font-size-xs); line-height: 1.7; }
.inv-section { margin: 0 24px 28px; border: var(--border-width) solid var(--line); border-radius: var(--radius-overlay); background: var(--surface-raised); overflow: hidden; }
.inv-section h2 { margin: 0; padding: 12px 16px; border-bottom: var(--border-width) solid var(--line); background: var(--surface); color: var(--text-secondary); font-size: var(--font-size-base); font-weight: var(--font-weight-medium); }
.inv-row { display: grid; grid-template-columns: minmax(240px, 1.1fr) 1.4fr 1fr 1fr 0.9fr; gap: 12px; padding: 12px 16px; border-bottom: var(--border-width) dashed var(--line); }
.inv-row:last-child { border-bottom: 0; }
.inv-row-head { padding-block: 8px; background: var(--surface-wash); color: var(--muted); font-size: var(--font-size-xs); font-weight: var(--font-weight-medium); }
.inv-cell { min-width: 0; font-size: var(--font-size-xs); line-height: 1.6; overflow-wrap: anywhere; }
.inv-demo { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.inv-desc { color: var(--text-secondary); }
.inv-code code { font-family: var(--font-mono); color: var(--accent-ink); background: var(--surface-wash); padding: 1px 4px; border-radius: var(--radius-small); }
.inv-usage { color: var(--muted); }
.inv-map { color: var(--text-secondary); }
.inv-swatches { display: flex; flex-wrap: wrap; gap: 8px; }
.inv-swatch { display: inline-flex; flex-direction: column; align-items: flex-start; gap: 2px; }
.inv-swatch-chip { display: inline-block; width: 52px; height: 30px; border: var(--border-width) solid var(--control-border); border-radius: var(--radius-small); }
.inv-swatch code { font-size: 10px; }
.inv-swatch small { color: var(--muted); font-size: 10px; }
.inv-radius-box { display: inline-flex; align-items: center; justify-content: center; min-width: 96px; height: 40px; background: var(--accent-soft); border: var(--border-width) solid var(--accent-border); color: var(--accent-ink); font-size: var(--font-size-xs); }
.inv-radius-box-lg { min-width: 140px; height: 52px; }
.inv-font-sample { margin: 0; }
.inv-font-mono-sample { margin: 0; font-family: var(--font-mono); font-size: var(--font-size-xs); }
.inv-space-rule { display: inline-block; height: 12px; background: var(--accent-ink); vertical-align: middle; }
.inv-shadow-box { display: inline-flex; align-items: center; justify-content: center; min-width: 110px; height: 44px; margin: 4px; background: var(--surface-raised); border-radius: var(--radius-control); color: var(--text-secondary); font-size: var(--font-size-xs); }
.inv-demo-text { margin: 0; }
.inv-tab-row { display: flex; gap: 2px; }
.inv-state-demo { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.inv-state-demo .ui-btn { pointer-events: none; }
.inv-state-demo .demo-hover { background: var(--accent-hover) !important; }
.inv-state-demo .demo-pressed { background: var(--state-pressed-solid) !important; }
.inv-state-demo .demo-selected { background: var(--accent-selected) !important; border-color: transparent !important; color: var(--accent-selected-ink) !important; }
.inv-state-demo .demo-focus { outline: 2px solid var(--focus-ring) !important; outline-offset: 2px !important; }
.inv-state-live { display: inline-flex; flex-wrap: wrap; gap: 8px; padding-left: 10px; border-left: var(--border-width) dashed var(--line); }
.inv-state-live .ui-btn { pointer-events: auto; }
.inv-skeleton-group { display: inline-flex; flex-direction: column; gap: 0; }
.inv-skeleton { display: block; width: 96px; height: 12px; border-radius: var(--radius-small); background: var(--surface-hover); animation: inv-pulse 1.6s ease-in-out infinite; }
.inv-skeleton-line { width: 140px; margin-top: 6px; }
@keyframes inv-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) { .inv-skeleton { animation: none; } }
.inv-matrix { display: grid; gap: 6px; font-size: 11px; color: var(--text-secondary); line-height: 1.6; }
.inv-matrix strong { color: var(--text); font-weight: var(--font-weight-medium); }
.inv-hidden { display: none !important; }
.inv-focus-banner { display: none; margin: 12px 24px 0; padding: 8px 12px; border: var(--border-width) solid var(--accent-border); border-radius: var(--radius-control); background: var(--accent-soft); color: var(--accent-ink); font-size: var(--font-size-xs); }
[data-focus-mode="true"] .inv-focus-banner { display: block; }
</style>
</head>
<body>
<header class="inv-header">
  <h1>goal-board 共享样式清单</h1>
  <div class="inv-links">${tokenLinks}${familyLinks}${stateLinks}</div>
  <button class="inv-theme-toggle" type="button" data-action="toggle-theme">🌗 切换 day / night</button>
</header>
<p class="inv-intro">单文件零依赖清单：内嵌 ui.css 语义令牌（:root = day，[data-theme="night"] = night）与 patterns.css 全部 ui- 原语副本，由 generate-inventory.mjs 从源注入。URL 支持 <code>#theme=night</code> 与 <code>#focus=&lt;族名&gt;</code>（如 focus=chip、focus=color、focus=state，仅显示该区块，便于分块截图；focus=state 显示整个状态体系区）。切换主题即时生效。</p>
<div class="inv-focus-banner">焦点模式：当前只显示 <span id="inv-focus-name"></span> 区块。<a href="#" data-action="clear-focus">显示全部</a></div>
<main id="inv-main">
${sections.join("\n")}
</main>
<script>
(function () {
  var root = document.documentElement;
  function applyHash() {
    var hash = window.location.hash.replace(/^#/, "");
    var params = {};
    hash.split("&").forEach(function (part) {
      var eq = part.indexOf("=");
      if (eq !== -1) params[part.slice(0, eq)] = decodeURIComponent(part.slice(eq + 1));
    });
    if (params.theme === "night" || params.theme === "day") root.dataset.theme = params.theme;
    var focus = params.focus;
    var mode = false;
    if (focus) {
      mode = true;
      document.querySelectorAll(".inv-section").forEach(function (section) {
        section.classList.toggle("inv-hidden", (() => { const f = section.getAttribute("data-focus"); return !(f === focus || f.startsWith(focus + "-")); })());
      });
      var name = document.getElementById("inv-focus-name");
      if (name) name.textContent = focus;
    } else {
      document.querySelectorAll(".inv-section").forEach(function (section) { section.classList.remove("inv-hidden"); });
    }
    document.body.setAttribute("data-focus-mode", mode ? "true" : "false");
  }
  window.addEventListener("hashchange", applyHash);
  document.querySelector("[data-action=toggle-theme]").addEventListener("click", function () {
    var next = root.dataset.theme === "night" ? "day" : "night";
    var hash = window.location.hash.replace(/^#/, "");
    var params = {};
    hash.split("&").forEach(function (part) {
      var eq = part.indexOf("=");
      if (eq !== -1) params[part.slice(0, eq)] = part.slice(eq + 1);
    });
    params.theme = next;
    window.location.hash = Object.keys(params).map(function (key) { return key + "=" + encodeURIComponent(params[key]); }).join("&");
  });
  var clearLink = document.querySelector("[data-action=clear-focus]");
  if (clearLink) clearLink.addEventListener("click", function (event) {
    event.preventDefault();
    var hash = window.location.hash.replace(/^#/, "");
    var kept = hash.split("&").filter(function (part) { return part.indexOf("focus=") === -1 && part.length > 0; });
    window.location.hash = kept.join("&");
  });
  applyHash();
})();
</script>
</body>
</html>
`;

/* ---------- 5. 防漂移自校验与写出 ---------- */

if (existsSync(OUT) && !REGENERATE) {
  const existing = readFileSync(OUT, "utf8");
  const styleMatch = existing.match(new RegExp(String.raw`<style id="${STYLE_ID}">\n([\s\S]*?)\n</style>`));
  if (styleMatch === null || styleMatch[1] !== embeddedCss) {
    console.error("清单与源漂移：index.html 内嵌 CSS 副本与 ui.css/patterns.css 当前内容不一致。");
    console.error("确认源改动是有意为之后，运行 node generate-inventory.mjs --regenerate 重新生成清单。");
    process.exit(1);
  }
  if (existing !== html) writeFileSync(OUT, html);
  console.log("自校验通过；清单已按当前模板刷新（幂等）。");
} else {
  writeFileSync(OUT, html);
  console.log(REGENERATE ? "已强制重新生成 index.html。" : "已生成 index.html。");
}
