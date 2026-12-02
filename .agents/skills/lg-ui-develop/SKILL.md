---
name: lg-ui-develop
description: 在 LazyGoal Desktop 中开发界面或用 WebdriverIO 模拟用户操作与观察窗口时使用。涵盖需求确认、轻量检查、macOS 测试应用验收，以及布局、焦点、流式正文等实际表现的取证。
---

# LazyGoal Desktop 界面开发

设计约束由 [lg-ui](../lg-ui/SKILL.md) 定义。开发按确认方向、实现、窗口验收的顺序推进。仅要求模拟或观察时，直接按观察目标操作桌面窗口，报告实际结果。

## 确认方向

- 用户已给出修改方向、参考图或验收标准时，按确认的方向实现。界面设计仍有关键选择时，先用一个自包含草稿确认结构、层级和密度。
- 草稿沿用现有样式变量，可写入被忽略的 `apps/goal-board/ui-drafts/<slug>.html`。它服务于 Desktop 设计确认，使用静态样例并把文件路径交给用户。
- 确定目标窗口、要操作的控件、需要到达的状态及证据。涉及布局时选常用与窄窗口尺寸，涉及工作区切换时准备两个独立项目。

## 实现与轻量检查

- 界面在 `apps/goal-board/src`，原生窗口和进程启动在 `apps/desktop/src-tauri`。业务交互沿 [Desktop API 对齐表](../../../apps/goal-server/notes/desktop-api.md) 找到对应的宿主或项目端口。
- 改动界面后使用 Goal Board 自带的 TypeScript 做轻量检查。涉及原生宿主或 sidecar 时，按改动运行相关 Rust 或 Desktop HTTP 测试。完整窗口验收集中在候选稳定后执行。

```bash
apps/goal-board/node_modules/.bin/tsc -p apps/goal-board/tsconfig.json --noEmit
```

## Desktop 窗口验收

从仓库根目录执行 [Desktop WebdriverIO 入口](../../../apps/desktop/README.md#ui-验收webdriverio)。

```bash
npm --prefix apps/desktop run test:ui-harness
```

- 入口构建测试 `.app`，使用独立 Home、项目和脚本化模型。为改动涉及的用户路径复用或补充定向断言。安装要求与测试应用边界见入口说明。
- 从真实窗口点击、输入、按键和滚动。优先按可访问角色、名称或稳定标识定位，并等待控件、焦点或文本的可观察变化。
- 验证裁切、遮挡、空白和浮层时，保存 WebView 可视区截图，必要时测量元素边界并记录窗口尺寸。当前 harness 的截图与日志保存在 `apps/desktop/ui-harness/.artifacts/<timestamp>/`。
- 验证流式正文、加载态、位移或闪烁时，在触发操作前采集初态，再用有时间或帧数上限的布局采样、截图或录像记录过程。使用关键帧或相对时间说明捕获到的变化，未捕获的阶段列为未验证。
- 失败时从首个偏离步骤、截图和 sidecar／WDIO 日志定位原因。根据证据修复行为或测试，保留原有验收要求。测试环境不可用时记录未覆盖的窗口行为。

## 交付

- 报告改动位置、实际操作、断言结果和关键证据。区分功能结果、视觉结果及采集限制。
- 需要手动复核时按 [Desktop 开发说明](../../../apps/desktop/README.md#开发) 启动当前版本。涉及正式打包时使用 [打包验证](../../../apps/desktop/README.md#打包)。草稿、截图和日志留在忽略目录。
