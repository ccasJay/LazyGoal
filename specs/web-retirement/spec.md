---
feature: web-retirement
status: proposed
risk: medium
created_at: 2026-12-03
delivered_at: null
supersedes: []
superseded_by: null
---

# 退役独立浏览器端

## 目标与范围

LazyGoal 用户通过 Desktop 使用交互功能，独立浏览器客户端及其启动和服务链路退役。
Desktop 保留 WebView 与 sidecar 之间的项目级 HTTP/SSE 通信。

## 结构图

```mermaid
flowchart LR
    U["用户"] --> D["Desktop"]
    D --> W["Goal Board WebView"]
    W -->|"项目级 HTTP/SSE"| S["本地 sidecar"]
    S --> P["项目服务"]
    P -->|"刷新 Goal Board 指标"| A["后端 ArchViewer 采集"]
    A --> C[("CRAP 指标快照")]
    H["桌面 WDIO harness"] -.->|"驱动测试界面调用同一后端"| W
```

## 验收标准

| ID | 类型 | 当 | 系统应 | 验证 |
|---|---|---|---|---|
| R1 | 事件 | 用户尝试通过独立浏览器入口启动 LazyGoal | 该入口不启动独立 Web 服务，也不提供浏览器客户端。 | 检查原独立启动入口，验证其不启动监听或提供静态页面。 |
| R2 | 事件 | 用户在 Desktop 打开项目并使用 Goal | WebView 通过本地 sidecar 的项目级 HTTP/SSE 读取项目数据、提交交互并订阅 Goal 事件。 | 在临时项目打开桌面端，验证项目数据读取与 Goal 事件接收，运行受影响的会话输出、审批和模型选择接口用例。 |
| R3 | 事件 | 用户运行 `lazygoal web` | CLI 按未知命令处理并退出。 | 比较 `lazygoal web` 与普通未知命令的响应及退出状态，确认未启动 Web 服务。 |
| R4 | 事件 | 用户无参数运行 `lazygoal` | CLI 显示用法和当前可用的命令，然后退出。 | 运行无参数命令，核对帮助文本与当前命令分派，确认未启动 Web 服务。 |
| R5 | 事件 | 用户在桌面 ArchViewer 刷新工作区的 Goal Board 指标 | 项目后端执行覆盖率采集与 CRAP 计算，在结果有效时更新快照。 | 通过项目级指标接口触发刷新，核对与工作区 Goal Board 源码匹配的覆盖率、生成的快照及 ArchViewer 显示。 |
| R6 | 异常 | 后端采集失败或覆盖率缺少匹配的源记录 | 指标刷新报告失败，保留上一次成功的指标快照。 | 分别注入采集失败和无匹配源记录的覆盖率，核对失败状态与原快照。 |
| R7 | 普遍 | 维护者运行 Goal Board 的界面验收 | 使用桌面 WDIO harness 验收窗口，涉及指标刷新时调用同一项目后端。独立浏览器 E2E、Playwright 截图、调试和像素回归入口退役。 | 运行 `npm --prefix apps/desktop run test:ui-harness`，验证测试界面通过后端刷新指标，核对 Goal Board 清理后的脚本、依赖和 CI。 |
| R8 | 事件 | 用户运行已有的独立指标或评测命令 | CLI 将请求分派到对应的命令处理入口。 | 用命令分派测试覆盖指标和评测入口，避免启动实际模型评测。 |

## 决策

| 决策 | 理由 | 放弃 |
|---|---|---|
| 按调用方退役独立浏览器链路，保留桌面使用的前端与项目级 HTTP/SSE。 | Desktop 继续依赖这些组件提供项目与 Goal 交互。 | 迁移桌面传输协议。 |
| 删除 `web` 子命令。退役后的行为以 R3 为准。 | CLI 对已移除子命令使用统一的未知命令处理。 | [桌面对齐 Spec 的 R10](../desktop-ui-alignment-repair/spec.md#验收标准) 中为 `web` 保留停用提示的做法。 |
| 无参数入口显示 CLI 用法和可用命令。 | 默认入口用于发现 CLI 命令。 | 桌面对齐 Spec 的 R10 中为无参数入口添加 Desktop 引导的做法。 |
| ArchViewer 指标由项目后端统一采集、计算和写入。WDIO 通过桌面测试界面调用同一套后端能力。 | 常规刷新和桌面测试共享指标结果的来源。 | 从指标刷新入口启动浏览器测试或 WDIO harness。 |
| 退役 Goal Board 的 Playwright 工具和独立浏览器 E2E，窗口验收归桌面 WDIO harness。 | 验收所支持的桌面交互形态。 | 保留 Playwright 作为并行使用的界面调试和视觉回归工具。 |

## 风险与否定性保证

| 等级 | 理由 | 关键操作 |
|---|---|---|
| medium | 独立浏览器入口与 Desktop 共享前端产物和部分服务组件，移除 Playwright 会影响 Goal Board 的现有覆盖率来源。 | 无 |

指标采集、计算与快照写入归项目后端。验收保留桌面使用的接口覆盖。

## 任务

- [x] //TODO 1. 在项目后端替换 Goal Board 采集对 Playwright 的调用，沿用源码关联与 CRAP 快照更新 → R5、R6；检查：运行后端指标刷新的成功、采集失败和缺少源记录用例。
- [x] //TODO 2. 通过桌面 WDIO 验收指标界面与项目后端采集的接线 → R5、R7；检查：运行指标刷新的桌面场景并核对显示结果与后端快照。
- [x] //TODO 3. 将仍服务于桌面的接口验收切到项目级 HTTP/SSE，退役独立浏览器 E2E 及 Playwright 工具、脚本和 CI → R2、R7；检查：运行迁移的接口用例并核对剩余 CI 入口。
- [x] //TODO 4. 删除独立浏览器服务装配和 CLI 启动分派，接通默认帮助，保留现有独立命令 → R1、R3、R4、R8；检查：运行 CLI 分派用例并验证旧入口不启动 Web 服务。
- [x] //TODO 5. 删除 Goal Board 的独立浏览器启动分支，更新桌面构建与当前说明 → R1、R2、R7；检查：构建桌面前端并运行文档检查。

## 执行记录

- 状态：passed
- 验证：e922df47 · 2026-12-03T15:57:48+08:00
- 结果：R1：无参数入口 exit 0 只输出用法，web 子命令 exit 2 报未知命令；cli.ts 不再含 httpService.start，静态页面与 healthz 路由已删除，入口不监听端口。R2：项目级只读路由用例 2/2 通过；desktop-http 的会话输出、审批、模型选择用例 3/3 通过；goal-board 单测 441/441 通过，build:web 通过。R3：lazygoal web 与普通未知命令同为 exit 2 且无输出监听地址。R4：无参数输出 Usage 与 metrics/eval/grade/load/gepa/harness2 分派。R5：metrics-command 8/8 通过（含 Goal Board 范围 c8 采集与快照写入）；项目级 metrics/refresh 用例 2/2 通过；WDIO 指标场景显示 CRAP 6.0→2.0 并核对 apps%2Fgoal-board.json 的 coverage.tool=c8、coverage=1、crap=2。R6：测试失败与缺少匹配源码记录均返回失败并保留上一份快照，metrics-command 覆盖两种注入。R7：npm --prefix apps/desktop run test:ui-harness exit 0（headSha e922df47，工作树干净，双 spec 通过）；check:docs 51 模块 185 说明通过，check:dependencies 653 源文件通过，仓库内无 Playwright 引用与相关脚本。R8：entrypoint 分派用例 6/6 通过（eval/grade 入口与指标分派，无模型评测）。
- 未决：基线分支既有 tsc 错误未处理：apps/goal-server/src/desktop-project-registry-port.ts(126) 与 apps/goal-server/test/runtime-composition.integration.test.ts(719)；随独立浏览器入口退役，其专用验收用例（session-output、browser-session、goal-list-unreadable-snapshots、healthz、session-output-approval）一并移除，会话输出/审批/模型选择由项目级用例承接；未跑全量回归。
