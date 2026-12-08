---
feature: goal-board-view-adoption
status: proposed
risk: medium
created_at: 2026-12-08
delivered_at: null
supersedes: []
superseded_by: null
---

# Goal Board 视图接入（原语重接线 · 卡片级精修 · day/night 产品入口）

## 目标与范围

把已交付的共享样式层真正接入产品：会话流 → 轨迹 → 架构 → 壳层四段逐视图将旧类重接线到 `ui-` 原语并按已批原型做卡片级精修（轨迹轨道查看器与 archviewer 核心布局零改动），并在 Settings 提供 day/night 主题切换入口与持久化；逐视图双主题截图读图验收。
明确不做（Non-goals）：不改 DOM 结构与布局属性（className 级重接线除外）；不动轨迹轨道查看器的泳道/边界/选择交互与 archviewer 画布布局；Radix 两处替换（窄屏检查器 Dialog/Sheet、Time/Sequence RadioGroup）另立 spec；权限菜单键盘语义保持现状；不改业务逻辑与数据流。

## 结构图

```mermaid
flowchart LR
    U["用户"] -->|"Settings 切换"| TH["主题偏好持久化<br/>+ 启动早应用"]
    TH -->|"data-theme 即时生效"| APP["goal-board 四视图<br/>会话流/轨迹/架构/壳层"]
    APP -->|"className 重接线"| PRI["patterns.css ui- 原语<br/>+ ui.css 状态令牌"]
    PROT["已批原型 prototype.html<br/>+ style-inventory"] -.->|"卡片级精修依据"| APP
    X["Radix 两处替换（后续 spec）<br/>轨道/画布布局改动"] -.->|"范围外"| APP
```

## 用户故事

- **S1** 作为会话流使用者，我希望运行状态徽章、消息卡、工具调用行、结果预览与 composer 控件消费共享原语并对齐原型精修，以便会话流与清单页视觉同一。
- **S2** 作为轨迹页使用者，我希望账本、检查器与原始数据块接入原语（原始数据可聚焦选择复制），且轨道查看器布局交互零改动，以便回放体验不变而视觉统一。
- **S3** 作为架构页使用者，我希望节点卡、详情栏与工具栏接入原语且画布布局零改动，以便架构浏览体验不变而视觉统一。
- **S4** 作为壳层使用者，我希望侧栏、顶栏、状态栏的徽章与按钮接入原语，以便壳层与会话区视觉连贯（logo 冻结不动）。
- **S5** 作为使用者，我希望在 Settings 切换 day/night 且偏好持久化、重启保持，以便按环境选主题。
- **S6** 作为产品评审者，我希望逐视图双主题截图读图验收，以便接入质量与共享体系一致。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 普遍 | 打开会话流 | 运行状态徽章→ui-chip、消息卡/工具行→ui-card 系、结果预览→ui-payload、引用→ui-quote、文件面板/composer 控件→原语；卡片级视觉对齐原型；双主题正确 | 类消费 grep + WDIO harness 真实交互截图读图 |
| R1.2 | S2 | 普遍 | 打开轨迹页 | runbar/账本行/检查器字段表/payload 重接线；原始数据块带 .ui-readonly（可聚焦选择复制）；轨道查看器泳道/边界/选择布局与交互零改动 | WDIO harness 截图读图 + 轨道 DOM 结构对照 |
| R1.3 | S3 | 普遍 | 打开架构页 | 节点卡→ui-card 系、详情栏→ui-fields/ui-code、工具栏→状态令牌；画布+详情栏布局零改动 | WDIO harness 截图读图 + 布局对照 |
| R1.4 | S4 | 普遍 | 打开壳层（侧栏/顶栏/状态栏） | 徽章、状态点、胶囊按钮接入原语；windowbar 与 logo 资源冻结不改 | WDIO harness 截图读图 + logo 资源 diff 为零 |
| R2.1 | S5 | 事件 | 在 Settings 切换 day/night | 全 app 即时切换，偏好持久化，重启后保持 | WDIO harness 经产品入口切换冒烟 + 截图 |
| R2.2 | S5 | 状态 | 应用启动 | 启动前应用持久化主题（默认 day），无主题闪变 | 启动 DOM 断言 + 截图 |
| R3.1 | S6 | 普遍 | 接入完成 | 4 视图 × 2 主题 8 张截图逐行读图通过 | WDIO harness 真实交互截图，父代理读图 |
| R3.2 | S6 | 普遍 | 重接线后 | 被原语取代且无消费者的旧类删除、无同形重复定义；build 0 error、contrast 90 对仍过、防漂移机制仍绿 | 死类 grep + 构建/对比度/生成脚本 |

组合：WDIO harness 真实 goal 会话跑通 4 视图 × 2 主题（产品入口切夜）+ 重启持久化断言（一次跑通 R1.1–R1.4/R2.1/R2.2）。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 重接线方式 = className 级替换，DOM 结构与布局属性零改动 | 保护布局与交互 | 重写组件结构 |
| 旧类无消费者即删（死样式清理） | 单一真值防漂移 | 保留死样式 |
| 主题入口 = Settings RadioGroup（复用现有组件）+ 偏好持久化 + 启动早应用，默认 day | 与设置页控件一致；防闪变 | 自动跟随系统（避免意外切换） |
| 卡片级精修依据 = 已批原型 + style-inventory 原语语义 | 评审过的真值 | 自创样式 |
| 轨道查看器/archviewer 布局冻结 | 用户明确约束 | 无 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | 触及四视图 className 与样式，面广；行为与布局零改动由 DOM 对照与截图把关 | 无（worktree 隔离 + 构建与读图回归） |
| low | 主题早应用时机不当会闪变 | 无（启动前应用并断言） |

否定性保证：不改业务逻辑与数据流；不改 DOM 结构与布局属性（className 重接线除外）；logo 资源与品牌样式冻结（R1.4）；权限菜单键盘语义保持现状（见 Non-goals）。

## 任务

- [x] //TODO 1. 会话流接入：徽章/消息卡/工具行/结果预览/引用/文件面板/composer 控件重接线原语 + 原型精修 → R1.1；检查：类消费 grep + 构建成功
- [x] //TODO 2. 轨迹接入：runbar/账本/检查器重接线，原始数据 .ui-readonly，轨道查看器零改动断言 → R1.2；检查：轨道 DOM 对照 + 构建成功
- [x] //TODO 3. 架构接入：节点卡/详情栏/工具栏重接线，布局零改动断言 → R1.3；检查：布局对照 + 构建成功
- [x] //TODO 4. 壳层接入：侧栏/顶栏/状态栏徽章与按钮重接线，logo diff 为零 → R1.4；检查：logo 资源 git diff 空 + 构建成功
- [x] //TODO 5. Settings 主题入口（RadioGroup）+ 偏好持久化 + 启动早应用 → R2.1,R2.2；检查：切换冒烟 + 重启保持断言
- [x] //TODO 6. 死类清理 + 全局 grep + build + contrast + 生成脚本复绿 → R3.2；检查：死类 grep 0 + 三脚本 exit 0
- [x] //TODO 7. app 4 视图 × 2 主题复拍 + 主题切换冒烟截图 → R3.1,R2.1；检查：8 张 + 冒烟截图齐备（读图归父代理）
- [x] //TODO 8. REPORT.md 增量与评审包更新 → R3.1；检查：报告含接入映射与检查结果

## 执行记录

- 状态：passed
- 验证：e786ffa1 · 2026-12-08T17:50:18+08:00
- 结果：WDIO 真机验收通过：真实 goal（Go TODO CLI 任务，deepseek 模型）跑通后 4 视图（session/trajectory/arch/shell）× day/night 双主题逐张读图 10/10 通过；轨迹泳道结构（Context/Model/Tools lanes）与 archviewer 核心布局原样保留；产品入口 Settings→Appearance 切夜生效（02-day/03-night 截图中 Night 选中，插桩 localStorage=night、cookie 残留 false）；五对 day/night 截图 MD5 互异。返工修复：主题持久化 cookie→localStorage（WKWebView 自定义 scheme 忽略 document.cookie，commit 8dbdc155）；发现并规避 harness 快照时序缺陷（真实 goal 后 WKWebView 帧提交延迟数秒，takeSnapshot 需先 execute 往返）。客观检查复跑全绿：build 0 error、contrast 90 对 exit 0、generate-inventory 篡改检出 exit 1、logo 资源 diff 空、死类 0、checkboxes 8/8、day 最低对比 4.59:1、night 4.67:1。
- 未决：无
