---
feature: goal-board-state-styles
status: proposed
risk: medium
created_at: 2026-12-08
delivered_at: null
supersedes: []
superseded_by: null
---

# Goal Board 共享状态体系（三态分离 · 禁用/只读 · 四态视觉规范）

## 目标与范围

在共享样式层建立交互状态体系：选中/按下/键盘焦点三态分别定义独立令牌对并被 Button/Field/Badge/Tabs 统一采用；禁用与只读分离（只读可聚焦、选择、复制）；加载/陈旧/失败/空态提供共享视觉规范而不持有业务状态；清单页新增可交互状态区，双主题逐样式视觉验收。
明确不做（Non-goals）：不改 DOM 结构、布局与交互逻辑（components/ui 的 cva 类字符串除外）；不动业务状态管理（Run、队列、草稿的断线保留等行为归功能层）；Radix 两处替换（窄屏轨迹/模型输入检查器改用 Dialog/Sheet、Time/Sequence 切换改用 RadioGroup，权限菜单保留"方向键只移焦点、确认才改变"语义）归后续独立 spec；不做视图级原语重接线。

## 结构图

```mermaid
flowchart LR
    U["产品评审者"] -->|"双主题切换 + 三态交互演示"| INV["清单页状态区<br/>selected/pressed/focus · disabled/readonly · 四态视觉"]
    TOK["ui.css 状态令牌对<br/>--state-pressed/-ink · --accent-selected-ink<br/>day/night 双调色板"] --> CMP["Button/Field/Badge/Tabs<br/>cva 状态类字符串统一"]
    TOK --> INV
    CMP -->|"映射消费"| APP["goal-board 视图交互态"]
    CMP -.->|"状态组合对"| CHK["check-contrast.mjs"]
    BIZ["Run/队列/草稿业务状态"] -.->|"归原功能，样式层不持有"| APP
    X["Radix 替换两处（后续 spec）"] -.->|"范围外"| CMP
```

## 用户故事

- **S1** 作为 goal-board 维护者，我希望选中、按下、键盘焦点三态在共享层分别定义并被 Button/Field/Badge/Tabs 统一采用，以便状态语义不靠同一颜色复用碰运气。
- **S2** 作为 goal-board 维护者，我希望禁用与只读分离且只读内容可聚焦、选择、复制，以便轨迹原始数据等展示内容不被误当不可操作而锁死。
- **S3** 作为 goal-board 维护者，我希望加载、陈旧、失败、空态有共享视觉规范类，以便各功能表达这些状态时视觉一致，而 Run、队列、草稿的业务状态仍由原功能管理。
- **S4** 作为产品评审者，我希望清单页有可交互的状态区并双主题逐样式验收，以便不读源码即可确认状态体系正确。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 普遍 | 任一交互控件处于选中/按下/键盘焦点 | 三态各自使用独立令牌对渲染（选中=浅紫 tint+深字、按下=加深底或中性底、焦点=统一 ring），Button/Field/Badge/Tabs 状态类字符串统一到该体系，无同色混用 | cva 类字符串 grep + 清单状态区双主题读图 |
| R1.2 | S1 | 异常 | 按下（active）与选中（selected）同时可观察 | 不出现白字浅紫底：默认变体按下=加深紫底白字 ≥AA，中性变体按下=中性底深字 ≥AA | 对比度脚本状态组合对 × 2 主题 exit 0 |
| R2.1 | S2 | 普遍 | 内容标记为只读（如轨迹原始数据语义） | 可聚焦、可选择、可复制，无禁用淡化；禁用态不可操作（opacity/cursor 规范）且两者视觉可区分 | 清单 disabled/readonly 对比样例双主题读图 + 选择复制冒烟 |
| R3.1 | S3 | 普遍 | 功能表达加载/陈旧/失败/空 | 使用共享视觉规范类（skeleton 用法、.ui-notice-stale、.ui-notice-bad、.ui-empty），样式层不持有业务状态 | 类定义 grep 唯一 + 清单四态区双主题读图 |
| R4.1 | S4 | 事件 | 评审者打开清单状态区并切换主题 | 三态可交互演示（点击/按压/键盘焦点实时可见）、disabled/readonly 对比、四态视觉样例，每行四栏齐全 | headless 双主题分块截图逐行读图 |
| R4.2 | S4 | 异常 | 状态令牌被人为改动后 | 清单生成脚本防漂移非零退出（机制沿用并覆盖状态区） | 篡改复测 exit 1 + 还原幂等 |

组合：app 4 视图 × 2 主题复拍（交互态修复后）+ 清单状态区打开（一次冒烟覆盖 R1.1/R4.1）。

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 三态分离令牌：新增 --state-pressed/-ink 与 --accent-selected-ink；选中沿用 --accent-selected 但消费方前景统一深色 | 评审证实单值 --color-selected 同时服务选中与按下是白字浅紫底根因 | 继续单值复用（状态混用根因） |
| 按下语义=瞬时反馈：默认变体 active=primary-hover 加深，中性变体 active=中性加深底 | 按下不是选中，不该跳选中浅紫 | 按下复用选中色（违约来源） |
| 修改面限定 cva 类字符串 + CSS：components/ui 允许类字符串级改动，DOM/布局/交互不动 | 类字符串即共享原语的样式层 | 改组件结构（越界） |
| 执行基底：叠在 feat/goal-board-style-system 分支（含其修复）之上，合并审批覆盖两 spec | 状态体系依赖已建令牌层与清单机制 | 基于 dev 重做（丢失依赖） |
| Radix 两处替换（窄屏检查器 Dialog/Sheet、Time/Sequence RadioGroup；权限菜单保留方向键只移焦点、确认才改变）归后续独立 spec | 用户已定序：先状态样式后组件替换 | 无 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | 触碰四个共享 UI 组件的状态渲染，影响全 app 交互态；纯样式层无行为改动 | 无（worktree + 构建 + 双主题截图回归把关） |
| low | 新增状态组合对存在 AA 不达标风险 | 无（对比度脚本状态组合对把关） |

否定性保证：不改组件 DOM 结构、布局属性与交互逻辑（cva 类字符串除外）；不动 Run、队列、草稿等业务状态管理（R3.1）；权限菜单的键盘语义（方向键只移焦点、确认才改变）保持现状（见决策 Radix 行）。

## 任务

- [x] //TODO 1. ui.css 双主题状态令牌对（--state-pressed/-ink、--accent-selected-ink、disabled 规范令牌） → R1.1,R1.2；检查：构建成功 + 令牌 grep
- [x] //TODO 2. Button/Field/Badge/Tabs cva 状态类字符串统一（pressed/selected/focus-visible/disabled 对齐状态令牌） → R1.1；检查：类字符串 grep + 构建成功
- [x] //TODO 3. .ui-readonly 原语与 disabled/readonly 分离规范入 patterns.css → R2.1；检查：类名唯一 + 构建成功
- [x] //TODO 4. 四态视觉规范类（.ui-notice-stale 及 skeleton/empty 用法规范） → R3.1；检查：类名唯一 + 构建成功
- [x] //TODO 5. 对比度脚本扩展状态组合对 × 2 主题 → R1.2；检查：脚本 exit 0
- [x] //TODO 6. 清单生成器扩展状态区（可交互三态演示 + disabled/readonly + 四态样例）并重新生成 → R4.1,R4.2；检查：幂等 + 篡改 exit 1
- [x] //TODO 7. 状态区分块截图 × 双主题 + app 8 张复拍（交互态修复后） → R1.1,R4.1；检查：截图齐备（读图归父代理）
- [x] //TODO 8. REPORT.md 增量与评审包更新 → R4.1；检查：报告含状态区与检查结果

## 执行记录

- 状态：passed
- 验证：6e7b56c5 · 2026-12-08T17:15:08+08:00
- 结果：R1.1,R1.2,R2.1,R3.1,R4.1,R4.2 全部通过：构建 0 error；对比度脚本两主题 90 配对全达标（新增状态组合对 selected-ink 12.48/10.15、pressed-ink 13.34/11.43、solid 7.97/7.73）；防漂移篡改 --state-pressed exit 1、还原幂等；cva 类字符串 grep 确认 default→state-pressed-solid、中性变体→state-pressed、无 active:bg-selected 残留；.ui-readonly/.ui-disabled/.ui-notice-stale 类名唯一；父代理读图 17 张（状态区 4 块×双主题 + app 8 张复拍 + nav 复拍抽检）：三态分离、禁用/只读分离、四态视觉双主题均正确，选中≠按下≠焦点、无白字浅紫底回归；其余 26 张复拍为同值令牌交换（--accent-selected-ink 值不变、.ui-btn:active 仅活体验区可见），抽检 nav 块确认一致
- 未决：无
