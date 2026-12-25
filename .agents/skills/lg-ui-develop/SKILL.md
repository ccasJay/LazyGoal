---
name: lg-ui-develop
description: 开发或审查 LazyGoal Desktop 界面、让外部 Agent 像用户一样操作并观察窗口时使用。固定流程用 wdio run 回归。
---

# LazyGoal Desktop 界面开发

设计约束由 [lg-ui](../lg-ui/SKILL.md) 定义。开发按确认方向、实现、窗口验收的顺序推进。仅要求模拟或观察时，直接按观察目标操作桌面窗口，报告实际结果。

## 确认方向

- 用户已给出修改方向、参考图或验收标准时，按确认的方向实现。界面设计仍有关键选择时，先用一个自包含草稿确认结构、层级和密度。
- 草稿沿用现有样式变量，可写入被忽略的 `apps/goal-board/ui-drafts/<slug>.html`。它服务于 Desktop 设计确认，使用静态样例并把文件路径交给用户。
- 确定目标窗口、要操作的控件、需要到达的状态及证据。涉及布局时选常用与窄窗口尺寸，涉及工作区切换时准备两个独立项目。

## 实现与轻量检查

- 界面文案以简洁为先：优先用短标签、状态和动作名表达含义。不加重复说明段、浮层脚注，也不默认用提示气泡补充说明。保留必要的警告、错误、授权和无障碍信息；影响理解的限定词放进对应标签。
- 界面在 `apps/goal-board/src`，原生窗口和进程启动在 `apps/desktop/src-tauri`。业务交互沿 [Desktop API 对齐表](../../../apps/goal-server/notes/desktop-api.md) 找到对应的宿主或项目端口。
- 改动界面后使用 Goal Board 自带的 TypeScript 做轻量检查。涉及原生宿主或 sidecar 时，按改动运行相关 Rust 或 Desktop HTTP 测试。完整窗口验收集中在候选稳定后执行。

```bash
apps/goal-board/node_modules/.bin/tsc -p apps/goal-board/tsconfig.json --noEmit
```

## Desktop 窗口验收

### 固定回归用 wdio run

需要可重复的断言时，使用[固定回归](../../../apps/desktop/README.md#固定回归)或为已复现的问题补充定向用例。通过固定回归不等于已体验新界面，人工观察也不能顶替门禁。

- 改动触及前端、sidecar、Rust 宿主或打包输入时，运行 `npm --prefix apps/desktop run test:ui-harness` 重建后验收。只有确认当前产物覆盖本轮源代码与改动时才用 `test:ui-harness:reuse`；版本戳缺失、提交不符或工作树在构建后改过时重建。
- 读取本轮 `report.json` 的提交、脏标记、构建模式、产物版本及用例结果；失败时保留首个偏离步骤与截图、日志。不要把旧产物或未运行的路径报成已通过。

## 交付

报告使用的提交和构建（含未提交改动）、实际操作、预期与观察差异、截图或帧序列所在位置，以及哪些行为仍未覆盖。需要手动复核时按 [Desktop 开发说明](../../../apps/desktop/README.md#开发) 启动；涉及正式打包时使用[打包验证](../../../apps/desktop/README.md#打包)。
