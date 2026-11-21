---
feature: ui-harness-observation
status: proposed
risk: medium
created_at: 2026-11-20
delivered_at: null
supersedes: []
superseded_by: null
---

# UI Harness 关键帧与录制可靠性

## 目标与范围

LLM 可从一次内置流程录制复核控件位移和正式答复出现前的正文增长。范围限于 Harness 的录制、CLI 和本地报告。

## 结构图

```mermaid
flowchart LR
    CLI["observe CLI"] --> Flow["内置流程"]
    Flow --> Browser["Chromium 与 Fixture"]
    Browser --> Capture["串行采样与首尾截图"]
    Capture --> Report["Manifest 与关键帧索引"]
    Capture -->|采集失败| Report
```

## 用户故事

- **S1** 作为使用 Harness 的 LLM，我希望区分交互结果与录制结果，以便判断证据是否可用。
- **S2** 作为审查动态界面的 LLM，我希望找到关键画面并核对控件位置和正文变化。

## 验收标准

| ID | 故事 | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|---|
| R1.1 | S1 | 事件 | 页面就绪且中间帧耗尽 | 保留初始和最终截图，标记预算用尽并继续执行流程 | UI Harness 测试覆盖两帧上限 |
| R1.2 | S1 | 异常 | 步骤、截图或页面采集失败 | 分别报告流程与采集结果，保留已有证据，清理资源并退出非零 | UI Harness 失败路径测试 |
| R1.3 | S1 | 异常 | 帧数或间隔无效 | 在启动浏览器前拒绝参数 | CLI 参数测试 |
| R2.1 | S2 | 事件 | 内置发送流程完成 | 索引发送前、运行、首段、首次增长、正式答复、终态的可用帧，输出控件差值和可见正文增长 | Chromium 执行 send-message，核对 manifest 和 PNG |

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 从可见 DOM 采样并派生摘要 | 截图与证据共用浏览器视角 | 单独维护一份业务状态 |
| 用现有 JSON 报告附加字段 | 保留完整逐帧数据与现有流程入口 | 另建报告格式 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | 本地机器可读报告变更，采样有时序边界 | 无 |

增长计数只表示录制观察到的变化。验收使用 Fixture，无外部模型请求。

## 任务

- [x] //TODO 1. 保留首尾证据并报告采集失败 → R1.1、R1.2、R1.3。检查：npm run check:ui-harness
- [x] //TODO 2. 生成关键帧索引、控件位移与正文增长证据 → R2.1。检查：npm run check:ui-harness

## 执行记录

- 状态：passed
- 验证：23de8820 · 2026-11-20T21:57:28+08:00
- 结果：R1.1–R1.3：两帧预算保留首尾、错误报告和资源回收通过。R2.1：Chromium 录制 36 帧，六个索引均指向 PNG，三组控件位移为 0 CSS px，正式答复前观察到正文增长。72 项 UI Harness、4 项视觉回归及 npm test 通过。
- 未决：无
