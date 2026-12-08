# goal-board 共享样式体系执行报告（评审包）

分支 `feat/goal-board-view-adoption`（worktree `.worktrees/goal-board-view-adoption`，基于最新 dev，含 style-system 与 state-styles 全部前作）。本报告覆盖三个 spec：style-system（TODO 1-10 + 返工）、state-styles（TODO 1-8）、view-adoption（TODO 1-8 视图接入与主题入口）。

## 八、goal-board-view-adoption 增量（视图接入 · 卡片级精修 · day/night 产品入口）

### 接入映射表（旧类/元素 → 原语）

| 视图 | 元素（旧类） | 接入 | 方式 |
|---|---|---|---|
| 会话流 | Run 状态徽章 `.timeline-run-status`（run 头） | `ui-chip` + 变体（running→accent / interrupted,waiting→warn / completed→ok / failed→bad，`RUN_STATUS_CHIP` 映射） | tsx className + style.css 删 5 条被取代色规则 |
| 会话流 | execute 活动卡 `.timeline-activity[data-category=execute]` | ui-card 卡语言（radius overlay + surface 底） | CSS 精修 |
| 会话流 | thinking 卡 `.timeline-activity.timeline-thinking` | 原型 .think 卡语言（1px line 边 + overlay 圆角 + surface 底） | CSS 精修 |
| 会话流 | 结果预览块 `.action-input-full`（×3） | `ui-payload` | tsx className + CSS 视觉交原语（保留 130px 高度约束） |
| 会话流 | markdown 引用 `blockquote` | ui-quote 视觉（2px accent 左线 + 次级文字 + xs） | CSS 精修（react-markdown 无 className 钩子） |
| 会话流 | 指标行 `.session-metric` | ui-metric 语义（mono + tabular） | CSS 精修 |
| 会话流 | 文件面板 `.run-artifacts` | 原型 .files 卡语言（border + surface 底 + dashed 行 + mono 路径） | CSS 精修 |
| 会话流 | 审批卡 `.approval` | 原型 .pending 语义（warning-soft 底） | CSS 精修 |
| 轨迹 | runbar 状态 `.tr-status` | `ui-chip` 变体（failed→bad / running→accent / 其他→ok） | tsx className + CSS 删被取代声明 |
| 轨迹 | 检查器原始数据块 Raw/Input/Result `pre`（×3） | `ui-payload ui-readonly` + `tabIndex={0}`（可聚焦选择复制） | tsx className + tabindex（只读语义允许项） |
| 轨迹 | 模型输入检查器 Messages/System/Raw `pre`（×3） | 同上 | 同上 |
| 轨迹 | Timing 键值表 `dl` | `ui-fields` | tsx className |
| 轨迹 | `.tr-detail-body pre` 视觉 | 交 ui-payload（保留 margin/行高） | CSS 精修 |
| 架构 | 节点卡 `.architecture-node` | ui-card 语义（radius overlay + surface-raised 白卡底） | CSS 精修 |
| 架构 | CRAP 徽章 `.architecture-node-crap` | `ui-chip`（原型 warn pill：warning-soft 底 + warning 边字；stale→danger 系） | tsx className + CSS |
| 架构 | 详情键值表 `.architecture-file-metrics`（×2） | `ui-fields`（dashed 分隔对齐） | tsx className + CSS |
| 架构 | 文件路径 `.architecture-file-path` | `ui-code` | tsx className + CSS 精简 |
| 架构 | 箭头显隐 toggle 选中态 | 原型选中实底语义（accent 底 + accent-contrast 6.22:1） | CSS 精修 |
| 壳层 | 顶栏视图切换组 `.topbar-view-switch` | 原型 .view-switch 胶囊语言（容器 99px 胶囊 + 选中 --text 实底反白 16.48:1） | CSS 精修 |
| 壳层 | 侧栏 goal 选中行 `.project-list-goal[aria-current]` 等 6 处 | `--accent-selected-ink`（state-styles 已归位，沿用） | 无需改动 |

不接入（按映射原则保留信息结构）：`.task-state`/`.stream-state`（原型同构纯文字状态）、`.status-dot` 圆点行（原型 goalrow 无对应单行形态）、`ui-btn-pill` 无产品消费点（原型胶囊语言经 `.topbar-view-switch` 落地，pill 原语保持清单演示可用）、决策卡渐变（归后续 spec）。

### 死类清理

- 扫描 5 个视图 CSS（style/trajectory/architecture/workspace/patterns）共 763 个类定义，全 src 消费者对照：**死类 0**。
- 接入策略为"旧类保留布局钩子 + 原语类叠加"，无 className 被整体删除；**被取代的声明已删 8 处**（`timeline-run-status.*` 5 条状态色规则、`.tr-status` 旧状态样式、`.action-input-full`/`.tr-detail-body pre` 被 ui-payload 取代的视觉声明、`.architecture-file-path` 被 ui-code 取代的声明）。

### 主题入口（TODO5）

- **新模块 `src/theme-preferences.ts`**：仿 workspace-preferences 的"浏览器本地偏好不写服务端"原则。**持久化 key：localStorage `lazygoal_theme`**（值 `day|night`；初版为 cookie，真机返工后改 localStorage，见下方返工段）；`readThemePreference()`（缺失/不可访问/非法返回 null）、`writeThemePreference()`（localStorage + `documentElement.dataset.theme` 即时生效）、`applyThemePreference()`。
- **SettingsPage AppearanceSection** 增 Theme 行：RadioGroup（复用 ui/radio-group + settings-segmented 用例形态）Day/Night 两项，点击即 `writeThemePreference`；设置搜索词补 "theme day night"。
- **main.tsx** `bootstrap()` 渲染前一行：`document.documentElement.dataset.theme = readThemePreference() ?? "day"`（默认 day，防闪变）。
- **冒烟（theme-smoke.mjs）**：启动默认 day ✓ → Settings→Appearance→Theme 行可见 ✓ → 点 Night 即时生效（body `rgb(25,24,22)`）✓ → 存储层 `localStorage.getItem("lazygoal_theme") === "night"` 且 cookie 无残留 ✓ → 刷新保持 night ✓ → 恢复 Day 刷新保持 + 存储层同步 day ✓。

### 冻结对照（否定性保证）

- 轨道查看器（.tr-timeline/.tr-span/.tr-viewport/.tr-lane/.tr-boundary/.tr-selection/.tr-hoverline/.tr-gridline）：git diff 相关行 **0**；trajectory.tsx 全文件仅 1 行 className 改动（tr-status 徽章）。
- archviewer 画布/详情栏布局属性（canvas/surface/edge/layout/position/width/height）：git diff 相关行 **0**。
- windowbar 与 logo：`src/components/WorkspaceShell.tsx` diff **0 行**、`src/assets/lazygoal/` diff **空**、workspace.css windowbar 相关改动 **0**。
- 业务逻辑/数据流/权限菜单键盘语义：零触碰（改动集为 className 字符串、tabIndex 只读补充、CSS）。

### 检查结果（view-adoption）

| # | 检查 | 结果 |
|---|---|---|
| 1 | build + 类消费 grep（ui-chip×7 SessionTimeline、ui-payload×3 interaction-panel 等） | ✓ 0 error |
| 2 | 轨道 DOM 结构对照（git diff：泳道相关 0 行）+ build | ✓ |
| 3 | 画布布局对照（0 行）+ build | ✓ |
| 4 | logo 资源 diff 空 + WorkspaceShell.tsx diff 0 + build | ✓ |
| 5 | 主题切换冒烟（theme-smoke.mjs 全链路 5 断言） | ✓ |
| 6 | 死类 grep 0 + build 0 error + contrast 90 对 exit 0 + generate 幂等/篡改 exit 1/还原幂等 | ✓ |
| 7 | app 4×2 复拍 8 张 + settings-theme 2 张 | ✓ 46 张齐备（读图归父代理） |

### 微调记录（view-adoption）

1. `.ui-chip` radius `--radius-small(7px)` → `99px`（胶囊）：对齐已批原型 `.chip` 的 99px 胶囊语言与"胶囊形沿用 99px 惯例"决策；清单 chip 行同步更新（幂等重生成）。
2. 原型 `.quote` 左线为灰色 3px；接入统一用已交付 ui-quote 语义（2px accent-border），不做灰线变体。
3. thinking 卡为 CSS 精修加卡视觉（原型 .think 有边框卡、产品原为缩进行流）——不加 tsx 类，避免与 execute 卡的类策略不一致。
4. `.tr-status`/`.timeline-run-status` 保留旧类名作为布局钩子（gap 等微调），颜色职责整体移交 chip 变体。

### 返工：主题持久化在真实 Tauri webview 失效（R2.1 违约，WDIO 真机验收发现）

- **缺陷**：真机（WDIO harness，Tauri webview，origin `tauri://localhost` 自定义 scheme）经产品入口切 Night 后 `data-theme=night` 与夜色视觉全部正确，但 `document.cookie` 里 `lazygoal_theme` 为 null——重启后主题回退 day，违反 R2.1（重启保持）。
- **根因**：WKWebView 对自定义 scheme（非 http/https）的 `document.cookie` 写入被静默忽略，同会话读回为空。chrome headless（http 源）的冒烟全绿掩盖了该环境差异——http 源的 cookie 语义与 WKWebView 自定义 scheme 不等价。
- **修法**：`src/theme-preferences.ts` 持久化从 `document.cookie` 换成 `window.localStorage`（key 仍为 `lazygoal_theme`，值 `day|night`）；API 签名（readThemePreference/writeThemePreference/applyThemePreference）与 try/catch 语义不变（写失败不影响本会话切换）；常量更名为 `THEME_PREFERENCE_STORAGE_KEY`；文档注释记录 WKWebView 教训。`main.tsx` 早应用零改动（读同一 key）。冒烟脚本（theme-smoke.mjs）补存储层断言：`localStorage.getItem("lazygoal_theme") === "night"` 且 cookie 无该 key 残留；恢复 Day 后存储层同步断言。
- **教训**：http 源冒烟不能证明 Tauri webview 行为——持久化类特性必须在真机（自定义 scheme webview）或至少双环境矩阵下验证；模块注释已写明该教训。
- **注**：任务书指定修改 `webapp-smoke.mjs` 的主题断言，实际主题持久化断言位于 `theme-smoke.mjs`（webapp-smoke 为视图截图脚本、无主题断言），已按意图在 theme-smoke.mjs 落实。



## 七、goal-board-state-styles 增量（三态分离 · 禁用/只读 · 四态视觉规范）

### 改动摘要

| 层 | 文件 | 改动 |
|---|---|---|
| 状态令牌 | `src/ui.css` | day/night 双块新增 5 个状态令牌：`--state-pressed`（=surface-active，中性按下底）、`--state-pressed-ink`（=text）、`--state-pressed-solid`（=accent-hover，实底按下）、`--accent-selected-ink`（day #201F1C / night #F1EFE9，选中前景显式化）、`--state-disabled-opacity: 0.5`；`@theme inline` 补 `--color-selected-ink` / `--color-state-pressed{,-ink,-solid}` 四映射（`--color-selected` 保留） |
| cva 统一 | `components/ui/button.tsx` | 基类 focus-visible 加 `ring-offset-2`、disabled 换 `disabled:cursor-not-allowed disabled:opacity-[var(--state-disabled-opacity)]`（tailwind v4 任意值经 dist 产物验证真实生成）；default 变体 `active:bg-primary-hover` → `active:bg-state-pressed-solid`；secondary/outline/ghost `active:bg-selected` → `active:bg-state-pressed` |
| cva 统一 | `components/ui/field.tsx` | 选中态补前景 `has-data-[state=checked]:text-selected-ink`；禁用 group opacity 对齐 `--state-disabled-opacity` |
| cva 统一 | `components/ui/badge.tsx` | `focus:` → `focus-visible:` 统一 ring 规范（0.5px ring-ring + offset-2） |
| cva 统一 | `components/ui/tabs.tsx` | 零改动：focus-visible ring 已合规，激活态按定稿保留页签语义（bg-background+text-foreground，与 aria-current 选中 tint 区分），disabled 未被定稿点名保持 `opacity-50` |
| 选中语义归位 | `src/workspace.css`(5) + `src/style.css`(1) | 产品侧 6 处选中态前景由借位 `var(--text-secondary)` 归位到显式令牌 `var(--accent-selected-ink)`（值相同：day #201F1C，语义唯一真值化） |
| 原语 | `src/patterns.css` | `.ui-segmented` 选中前景 → `var(--accent-selected-ink)`；新增 `.ui-disabled`（opacity 令牌 + not-allowed + pointer-events:none）与 `.ui-readonly`（user-select:text + cursor:text + :focus-visible 2px 焦点环，无淡化）；新增 `.ui-notice-stale`（warning tint 底 + **1px** dashed warning 边 + warning 文字，边宽按定稿字面采用 1px 而非 --border-width 0.5px）；`.ui-btn` 补 `:active`（→state-pressed-solid）与 `.ui-btn-ghost:active`（→state-pressed），`.ui-btn:disabled` opacity 对齐令牌 |
| 对比度 | `style-inventory/check-contrast.mjs` | 调色板解析增加 `var()` 链式解引用（新令牌为引用值）；新增状态组合对 3 对 |
| 清单 | `style-inventory/generate-inventory.mjs` | 新增状态体系 4 区块（state-three/disro/visual/matrix）；focus 匹配支持前缀（`#focus=state` 显示整个状态区、`#focus=state-three` 单块）；demo 强制态类（demo-hover/pressed/selected/focus）+ 活体验区（真实可按/可 Tab）+ skeleton 演示（surface-hover 底波动，等价组件 bg-accent 用法，prefers-reduced-motion 关动画）+ 四组件矩阵；防漂移沿用覆盖新区 |

### 状态组合对数值（check-contrast.mjs，两主题全过 exit 0）

| 组对 | day | night |
|---|---|---|
| --accent-selected-ink / --accent-selected | 12.48:1 | 10.15:1 |
| --state-pressed-ink / --state-pressed | 13.34:1 | 11.43:1 |
| --accent-contrast / --state-pressed-solid | 7.97:1 | 7.73:1 |

（与定稿预期 day 7.97 / night 7.73 一致；前作 8 组状态/令牌组合对保留复检，全量 90 配对 ✓，day 最低 4.59:1、night 最低 4.67:1；禁用态按 WCAG 豁免不计对。）

### 微调与过程记录

1. 产品侧 6 处选中态前景归位 `--accent-selected-ink`（值不变、语义显式化，CSS 层）。
2. `patterns.css` 补 `.ui-btn:active` / `.ui-btn-ghost:active` / `.ui-btn:disabled` 令牌化——原语与 cva 组件状态语义对齐（R1.1 一致性，活体验区需真实按压反馈）。
3. `.ui-notice-stale` 边框 1px dashed（定稿字面），其余边框惯例仍为 `--border-width`。
4. tabs.tsx 零改动（见上表，按定稿保留）。
5. 过程缺陷：清单 focus 前缀匹配首版把 toggle force 参数写反（匹配块被隐藏）；经 dump-dom 诊断修复并复验（focus=state 4 块全显、focus=state-three 单显、focus=color 单显）。

### 状态区截图清单（review/，8 张新增）

- `review/state-three-day.png` / `review/state-three-night.png` — 三态（默认/悬停/按下/选中/键盘焦点 + 活体验区）
- `review/state-disro-day.png` / `review/state-disro-night.png` — 禁用 vs 只读（.ui-disabled 按钮 + .ui-readonly payload 可选中复制）
- `review/state-visual-day.png` / `review/state-visual-night.png` — 四态视觉（skeleton + .ui-notice-stale + .ui-notice-bad + .ui-empty）
- `review/state-matrix-day.png` / `review/state-matrix-night.png` — 四组件状态矩阵

### view-adoption 增量截图（`review/`）

- `review/app-shell-day.png` / `review/app-shell-night.png` — 壳层（接入后复拍）
- `review/app-session-day.png` / `review/app-session-night.png` — 会话流（接入后复拍，含 chip 状态徽章与卡片精修）
- `review/app-trajectory-day.png` / `review/app-trajectory-night.png` — 轨迹（接入后复拍，含 ui-payload/ui-readonly）
- `review/app-arch-day.png` / `review/app-arch-night.png` — 架构（接入后复拍，含 ui-card/ui-chip/ui-fields）
- `review/settings-theme-day.png` — Settings → Appearance 分区，Theme 行（Day/Night RadioGroup）可见
- `review/settings-theme-night.png` — 经产品入口点击 Night 后即时生效的 Settings 夜色（非注入）

### 检查结果（state-styles）

| # | 检查 | 结果 |
|---|---|---|
| 1 | `pnpm build` + 令牌 grep（day/night 5 令牌 + @theme 4 映射） | ✓ 0 error，令牌逐字命中 |
| 2 | cva 类字符串 grep（`active:bg-selected`/`active:bg-primary-hover` 残留 0；badge `focus:ring` 残留 0；field `text-selected-ink` 命中）+ build + dist 产物验证 `opacity:var(--state-disabled-opacity)` 真实生成 | ✓ |
| 3 | `.ui-disabled`/`.ui-readonly` 类名唯一 + build | ✓ PASS |
| 4 | `.ui-notice-stale` 类名唯一 + build | ✓ PASS |
| 5 | `node check-contrast.mjs`（90 配对含状态组合对 ×2 主题） | ✓ exit 0 |
| 6 | 生成器幂等（重跑 diff 空）+ 篡改 `--panel` exit 1 + 还原幂等 + 18 区块断言 + 状态区引用类存在校验 | ✓ |
| 7 | 状态区 4 块 × 双主题 8 张 + app 4 视图 × 2 主题 8 张复拍（交互态修复后） | ✓ 44 张齐备（读图归父代理） |
| — | 清单零依赖：external/link/script-src = 0、console error 0、异常 0、night 切换生效 | ✓ |

## 一、改动摘要

| 层 | 文件 | 改动 |
|---|---|---|
| 令牌 | `apps/goal-board/src/ui.css` | `:root` 的 `var(--gray-*)` 映射整体替换为 day 字面值（暖纸底 + 紫罗兰 accent + `--radius-*` 升为 7/8/10 + 阴影/遮罩改 rgba 暖黑）；新增 `[data-theme="night"]` 夜色板块（`color-scheme: dark`，同一批语义令牌全覆盖）；新增 `--font-mono` 令牌。`@radix-ui/colors` 的 `@import` 按要求保留（已无引用，构建不报错）；`@theme inline` 块未动；`--border-width`、字号/间距/字重、`--motion-fast`、`--touch-target-size`、`--shadow-overlay` 未动 |
| 字体 | `apps/goal-board/src/style.css` | `:root` font-family 由 `"Avenir Next",…` 换为系统栈 `-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`；`color-scheme: light` 保持 day 默认 |
| 圆角 | `style.css`(33) / `trajectory.css`(13) / `workspace.css`(4) / `archviewer/architecture.css`(1) | 51 处 `border-radius: 0` 逐处按语义换 `var(--radius-control)`（控件/输入/横幅/代码块/卡片）、`var(--radius-small)`（小标记/圆点容器/行内码/头像/列表行）、`var(--radius-overlay)`（大面板/模态）。两处特殊：style.css `.activity-dock-plan` 的复合角 `0 0 small small` 改写为等价 logical properties（`border-end-start/end-end-radius`）；workspace.css 的 3 处全屏/贴边布局区（`.workspace-canvas`、`.workspace-sidebar-dialog`、媒体查询内 `.workspace-canvas`）删除与默认值相同的冗余零声明（视觉零变化）。四文件 `border-radius: 0` 计数归零 |
| 原语 | `apps/goal-board/src/patterns.css` | 保留既有 `.ui-toolbar/.ui-segmented/.ui-empty/.ui-feedback`，新增 8 族 31 类 `ui-` 原语（按钮 4 / 徽章 7 / 卡片 3 / 排版 4 / 表单 3 / 数据展示 4 / 反馈 5 / 导航 4 + 变体），全部只消费语义令牌，颜色零硬编码 |
| 清单 | `apps/goal-board/style-inventory/` | 新增 `check-contrast.mjs`（AA 对比度）、`generate-inventory.mjs`（清单生成 + 防漂移自校验）、`index.html`（单文件零依赖清单页产物）、`webapp-smoke.mjs`（真 app 截图）、`shoot-inventory.mjs`（分块截图 + 零依赖验证）、`review/`（36 张截图）、本报告 |

组件 DOM 结构、类名引用与交互逻辑零改动；LazyGoal logo 资源与品牌样式零改动；specs/ 未动。

## 二、night 值微调记录（day 值零改动）

| 令牌 | 初始稿 | 微调后 | 原因 |
|---|---|---|---|
| `--event-model-soft` | `#2C2850` | `#232050` | `--event-model: #8B80F5` 文字在其 soft 底上对比度 4.26:1 < AA 4.5:1，加深一档后 4.67:1 达标 |

微调后两主题最低配对：day 4.59:1（`--warning`/`--warning-soft`）、night 4.67:1（`--event-model`/`--event-model-soft`）。day 调色板为已定稿值，逐字采用、未做任何修改。

## 二b、返工修复：白字浅紫底 R1.2 违约（评审返工）

**缺陷**：day 主题下"白字压浅紫底"（`--accent-contrast` 白 / `--color-selected` = `--accent-selected` #E2DDF6）约 1.4:1，违反 R1.2（AA）。**根因**：交付时 check-contrast.mjs 只查令牌对，未查跨消费组合；且选中态组合在令牌层各自达标、组合后违约。

**审计与修复（8 处，均"改前景为深色"或"改底为加深紫"）**：

| # | 文件 | 位置 | 修复 |
|---|---|---|---|
| 1 | `src/ui.css` | `@theme` `--color-sidebar-accent-foreground` | `var(--accent-contrast)` → `var(--text-secondary)`（修正 sidebar 组件选中/hover/active 前景） |
| 2 | `src/components/ui/button.tsx` | default 变体 cva | `active:bg-selected` → `active:bg-primary-hover`（按下态 = 悬停加深紫 #4940AF，白字 7.97:1；类字符串级，不动 DOM/交互） |
| 3 | `src/style.css` | `.permission-modes label.selected` | 前景 `var(--accent-contrast)` → `var(--text-secondary)` |
| 4 | `src/workspace.css` | `.workspace-new-goal[aria-current="page"]` | 同上 |
| 5 | `src/workspace.css` | `.workspace-recent button[aria-current="page"]` | 同上 |
| 6 | `src/workspace.css` | `.project-list-goal[aria-current="true"]`（侧栏选中项） | 同上 |
| 7 | `src/workspace.css` | `.workspace-settings[aria-current="page"]` | 同上 |
| 8 | `src/workspace.css` | `.settings-nav button[aria-current="page"]` | 同上 |

不违约、经审计确认保持不动：`.primary/.send/.approval-primary`（白字压 `--accent` 深紫 6.22:1）、badge/tooltip/native-select/checkbox（`bg-primary` 深紫底白字）、field.tsx `has-data-[state=checked]:bg-selected`（前景为深字 ≈12:1）、button outline/secondary/ghost 变体 `active:bg-selected`（前景本为深色，留状态体系 spec 统一设计）。

**验证收口（check-contrast.mjs 扩展）**：新增"状态组合对"两组 × 两主题（此前只查令牌对，此为漏网原因）：
- 选中组合：text/accent-selected 12.48:1（day）/ 10.15:1（night）；text-secondary/accent-selected 12.48:1 / 10.15:1；accent-ink/accent-selected 4.71:1 / 6.77:1
- 按下组合：accent-contrast/accent-hover 7.97:1 / 7.73:1；text/surface-active 13.34:1 / 11.43:1
全部 ≥4.5:1，脚本 exit 0。

**复拍**：`app-shell-day/night.png`、`app-session-day/night.png` 4 张同名覆盖（session 视图侧栏选中项 `.project-list-goal[aria-current]` 深字浅紫底可见，读图归父代理）。`webapp-smoke.mjs` 增 `--only <views>` 参数支持部分复拍。

## 三、检查命令与结果

| # | 检查 | 命令 | 结果 |
|---|---|---|---|
| 基线 | 构建基线 | `cd apps/goal-board && pnpm build`（tsc --noEmit && vite build） | 通过（先以 `npm install` 装独立 lock；见环境注记） |
| 1 | 双调色板 | `pnpm build` + grep 抽查 `:root` / `[data-theme="night"]` 关键值 + `grep -c "var(--gray-" src/ui.css` | build ✓；day/night 关键值逐字命中；gray 直引 0 |
| 2 | 圆角归一 | `grep -c "border-radius: 0"` × 4 文件 + `pnpm build` | 0/0/0/0 ✓，build ✓ |
| 3 | 原语唯一 | 类名定义全局 grep（python 精确断言 31 类仅在 patterns.css）+ `pnpm build` | PASS(31 类) ✓，build ✓ |
| 4 | app 截图 | `node style-inventory/webapp-smoke.mjs` | 产出 8 张（4 视图 × 2 主题）；读图验收归父代理 |
| 5 | AA 对比度 | `node style-inventory/check-contrast.mjs` | 全部配对 ≥4.5（正文）/≥3.0（图形），exit 0 |
| 6 | 防漂移 | `node generate-inventory.mjs` ×2 后 diff；改 `--panel` 一位后重跑；还原后重跑 | 重跑 diff 空 ✓；漂移时 exit 1 ✓；还原幂等 ✓ |
| 7 | 清单内容 | 生成物结构统计 | 14 区块（6 令牌类 + 8 族）✓；58 内容行；映射栏 58 行全非空（53 行标注现有产品类 + 5 行“新增”）≥10 ✓ |
| 8 | 分块截图 | `node style-inventory/shoot-inventory.mjs` | 28 张（14 区块 × 2 主题）✓ |
| 9 | 零依赖 | headless CDP：DOM 断言 `external/links/scripts=0`、`Runtime.consoleAPICalled(error)` 与 `exceptionThrown` 计数 | external 0 / link 0 / script-src 0；console error 0；异常 0；night 切换生效（body 背景 `rgb(25,24,22)`）✓ |

## 四、截图清单（相对 `apps/goal-board/style-inventory/`）

### 真 app 4 视图 × 2 主题（`review/`）

- `review/app-shell-day.png` / `review/app-shell-night.png` — 壳层（项目概览）
- `review/app-session-day.png` / `review/app-session-night.png` — 会话（选中 draft goal）
- `review/app-trajectory-day.png` / `review/app-trajectory-night.png` — 轨迹
- `review/app-arch-day.png` / `review/app-arch-night.png` — 架构

### 清单分块 6 令牌类 × 2（`review/`）

- `review/tokens-color-day.png` / `review/tokens-color-night.png`
- `review/tokens-radius-day.png` / `review/tokens-radius-night.png`
- `review/tokens-font-day.png` / `review/tokens-font-night.png`
- `review/tokens-space-day.png` / `review/tokens-space-night.png`
- `review/tokens-shadow-day.png` / `review/tokens-shadow-night.png`
- `review/tokens-motion-day.png` / `review/tokens-motion-night.png`

### 清单分块 8 原语族 × 2（`review/`）

- `review/family-button-day.png` / `review/family-button-night.png`
- `review/family-chip-day.png` / `review/family-chip-night.png`
- `review/family-card-day.png` / `review/family-card-night.png`
- `review/family-typography-day.png` / `review/family-typography-night.png`
- `review/family-form-day.png` / `review/family-form-night.png`
- `review/family-data-day.png` / `review/family-data-night.png`
- `review/family-feedback-day.png` / `review/family-feedback-night.png`
- `review/family-nav-day.png` / `review/family-nav-night.png`

## 五、app 截图方法（web 模式全链路）

1. **依赖装配（worktree 内）**：root `pnpm install`（根工具链 tsx/typescript 等）；`apps/goal-board` 为独立 npm 项目，用 `npm install` 按其 `package-lock.json` 锁定安装（root pnpm 装到的 typescript 7 与 app 锁定的 5.9 不兼容，独立安装避免 TS5102）；`packages/` 下 11 个声明外部依赖的包逐个 `npm install --omit=dev`（tsx 直跑 sidecar 时 Node 需逐包解析 `html-to-text` 等外部依赖；`packages/permission` 仅依赖内部 `@lazygoal/*`、实际走相对 import，跳过）。`pnpm-workspace.yaml` 为本地环境文件（`allowBuilds: esbuild: true`，修复 pnpm 11 verify-deps-before-run 拦截），git 未跟踪、未提交。
2. **sidecar**：`tsx src/desktop-sidecar-entry.ts` 直跑（cwd=apps/goal-server），stdin 写入 `{"kind":"start","protocol":1,"token":"<43 字符 base64url>"}`，读 stdout `LAZYGOAL_SIDECAR_READY` 行取端口。环境：`LAZYGOAL_HOME` 指向脚本自建隔离 Home（`agent-profiles/default.json` + `settings.json`（0600，openai-compatible 假端点 `http://127.0.0.1:9/v1`））；`LAZYGOAL_ALLOWED_ORIGINS=http://localhost:4173` 放行 vite dev 源的 CORS。
3. **项目与 goal**：按 registry API 注册并打开临时项目目录（`POST /api/project-registry` → `POST …/folders` → `PUT …/main-folder` → `POST …/open`），再 `POST /api/projects/:id/goals` 创建一个不执行的 draft goal 供会话/轨迹/架构视图取数。
4. **web 门控突破（关键）**：`main.tsx` 的 DesktopShell 在纯浏览器（非 Tauri）会卡在 "Cannot connect" 门控。脚本用 CDP `Page.addScriptToEvaluateOnNewDocument` 在任何页面脚本运行前注入伪造的 `window.__TAURI_INTERNALS__` 桥：`invoke("backend_connection")` 返回真 sidecar 的 `{baseUrl, accessToken, hostEpoch}`，`plugin:event|listen` 返回事件 id；同时预置 cookie `lazygoal_desktop_project=<projectId>`，让页面自动恢复并打开项目。API 请求本身仍以真 Bearer token 直连真 sidecar HTTP 端点（token 同时经 URL hash 提供，`readAccessToken` 双通道一致）。
5. **截图驱动**：Chrome `--headless=new --remote-debugging-pipe`（CDP over pipe，Node 零依赖手写客户端：JSON 消息以 NUL 分帧）；vite dev 起 4173；视图导航用 `Runtime.evaluate` 触发元素 `.click()`（React 合成事件正常响应）：侧栏 `.project-list-goal` → 会话；`[aria-label="Trajectory"]` tab → 轨迹；`[aria-label="Goal view"]` 内 Architecture 按钮 → 架构。night 主题经 `Runtime.evaluate` 设 `document.documentElement.dataset.theme="night"`（清单页另支持 `#theme=` / `#focus=` URL 参数，分块截图即用此参数）。

## 六、阻塞点与环境注记

- **无未解决阻塞**。全部 10 项任务完成并过基本检查。
- 任务书提到的现成模板 `apps/desktop/ui-harness/.artifacts/2026-12-07-ux-lab/shared/project-template` 在 worktree 中不存在（主 checkout 的未跟踪产物，worktree 不共享）；未触碰主 checkout，改为参照 `apps/goal-server/test` 集成测试 fixture 的 Home/settings 结构自建隔离环境，链路验证等效。
- `@radix-ui/colors` 的 `@import` 按 spec 要求保留；当前已无 `--gray-*` 引用（grep 0），vite 构建正常。
- 分块截图使用 `Page.captureScreenshot` 的 `captureBeyondViewport`，focus 区块整段可见；截图均由父代理读图验收（执行代理按纪律不读取图片）。
