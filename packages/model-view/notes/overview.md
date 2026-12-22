# 模型视图

本包定义发送给模型推理的只读表示：固定 Prompt 上下文、动态运行状态、真实 Conversation、Working Context、Working Memory、Context Epoch、Lookup 投影，以及历史执行单元、事件、输出预览、原生交换与 Warm 条目表示。公开入口是 [src/index.ts](../src/index.ts)。

## 表示边界

所有类型都由 Runtime State 单向投影得到，不导入 Runtime 领域类型、Projector、Reducer、模板或执行实现；从 Runtime State 到本表示的转换由 [模型上下文](../../model-context/README.md) 完成。Runtime 派生的预算快照（Step、时间与请求余量，Step、时间与请求消耗比例，近期平均耗时、请求次数估计和验证优先提示）只对本轮请求有效，由 [模型请求](../../model-request/README.md) 补入 Working Context，不从 Goal 历史恢复。View 与历史结果不承载 Goal/Run 控制权：模型不能提交 Goal、Snapshot、Step、Epoch、Todo ID、Action ID 或内部计数。

`ModelInferenceView` 由四部分组成：冻结版本与 Profile 的 [`PromptContext`](../src/model-inference-view.ts)、只由动态 section 消费的 `ModelDynamicContext`、保留 `sourceMessageIndex` 的真实 `conversation`，以及 `workingContext`、`workingMemory`、可选 `trajectoryContext`、可选 `contextLookupResult` 与 `contextEpoch`。`trajectoryContext.hot` 只包含连续完整的执行单元投影，`warm` 是可丢弃的有损条目；预算报告 `budget` 引用 [上下文预算](../../context-budget/README.md) 的契约。

`ModelWorkingContext.progress` 只携带 [Runtime](../../runtime/notes/overview.md) 从已提交事实派生的只读轮次、可选修改与检查序号及验证状态。`progress.assessment` 镜像五个独立进展维度（信息、执行、交付物、验证、质量）的状态、有界计数与事实序号；`progress.risk` 镜像有界风险信号、干预等级与显式失败标记；`progress.acceptance` 镜像 Goal 级验收条件的有界摘要（身份、来源、类型、截断标签、状态、必需要求或建议标记、修订与证据数量，最多 16 项），项目候选始终为建议未验证且不授权执行。`progress.evidenceSummary` 镜像验证证据的有界计数（总数、当前/过期/未知、通过/失败/未验证与按证明类型计数），不包含报告或命令正文。`execution.finalization` 镜像 Runtime 仅在预算/资源压力存在时派生的提前收尾客观事实：固定 `verify_and_preserve` 优先提示、可选剩余时间与预计请求数、交付物状态/计数与至多 4 条安全路径、验证状态/待复核数/未满足必需条件计数与至多 4 条短标签；预算未知或充裕以及缺少进展评估时省略对应字段，不补造未知事实。`execution.resume` 镜像 `completedRuns` 最新归档终结报告的有界恢复简报：先前交付状态、终态、终止原因、交付物与未满足条件计数及至多 4 条路径或标签、最近失败与恢复提示；它描述先前归档 Run 而非当前交付状态，不读取当前 Run 终结报告，重试清除后不复现。`assessment`、`risk`、`acceptance`、`evidenceSummary`、`finalization` 与 `resume` 只随 Decide Working Context 投影，Think 不携带，均不持久化；缺失表示本次请求未派生、没有可投影的实质进展或风险事实、预算充裕/未知或没有已归档终结报告。进展仅含既有无内容事实或验收约束时，请求投影省略 `assessment` 与 `risk`，保留既有基础 progress 字段以维持小型上下文的固定预算。除既有条件标签与安全交付物路径外，这些字段只含计数、枚举与序号，不含命令、文件正文或推理文本；提前收尾与恢复提示不改变预算、推理档位、输出上限或模型调用次数。

`ModelDynamicContext.authorizedTools` 只含本次可见的工具定义；已授权但尚未暴露的工具只在 `unexposedToolCount` 中计数，不附带 ID、描述或 Schema。

历史结果表示在 [model-history-view.ts](../src/model-history-view.ts)：`ModelExecutionUnitProjection`、`ModelTrajectoryEvent`、`ModelOutputProjection`、`NativeModelExchange`（正文回答与工具调用两种形态的判别联合，消息元组非空）与 `WarmCompactEntry`/`WarmEntryKind`/`WarmEntryStatus`。事件类型名称是本表示自身的值域，不复制 Runtime 事件载荷协议；投影器赋值时 Runtime 新增事件类型会在编译期失败，强制显式更新。

Context Lookup 投影中的检索过滤引用 [模型协议契约](../../model-contracts/README.md) 的现有定义，匹配字段引用 [上下文检索](../../context-retrieval/README.md) 的表示契约；本包不复制这些协议。

## 限制

本包不做裁剪、不做投影计算、不读取历史、不执行 I/O。哪些字段进入请求、Section 身份与渲染顺序由 [上下文组装](../../model-context/README.md) 与 [Agent 模型请求](../../agent/README.md) 决定；预算数值由 [上下文预算](../../context-budget/README.md) 计算。

Decide 的工作视图将编译结果、最新测试和指定范围的验收状态分开。读取 [Runtime 已提交证据](../../runtime/src/verification-report.ts)，不从模型正文推断通过。

压缩前最近一次完整原生交换通过 `retainedEpochExchanges` 独立投影并参与预算。压缩视图可携带从已提交轨迹派生的有界文件变更、检查与失败证据。检查的工作区印记缺失时不能认定当前工作区已验证。

## progress.criteria

[工作上下文](../src/model-inference-view.ts)展示 [Runtime 核验](../../runtime/src/acceptance.ts)的结果。模型只能通过阶段操作提出和修订阶段条件，无法写入验证结果。

## progress.acceptance

[工作上下文](../src/model-inference-view.ts)同时展示 [Runtime 验收条件账本](../../runtime/src/acceptance-ledger.ts)的有界活跃条件摘要。条件身份稳定，修订保留历史；阶段条件由模型通过已提交阶段声明提出，不能覆盖用户条件；项目发现候选标记为 `advisory` 且状态未验证，不授权执行；模型证据引用不改变状态。该字段不持久化，恢复时按同一已提交事实重建。模板只提示核对 `progress.acceptance`，不复制字段定义。

## 恢复进度

进展视图仅传递已提交的计数和序号。模型请求构造器按证据序号选择完整交换，视图不包含未提交的推理片段。
