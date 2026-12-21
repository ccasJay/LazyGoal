# 模型上下文组装

本包把 Runtime 提供的 Goal、Profile、授权 ToolDefinition、Working Memory、Context Lookup 结果与 committed Trajectory 投影为 [模型视图](../../model-view/README.md)，并按 [上下文预算](../../context-budget/README.md) 的配额组装 Hot/Warm。它只读取注入的 `TrajectoryStore` 与当前快照，不推进 Goal、不执行模型调用、不写任何持久化边界。公开入口是 [src/index.ts](../src/index.ts)。

## 投影与来源筛选

[`ModelInferenceProjector`](../src/model-inference-projector.ts) 从 Goal 生成深冻结的 `ModelInferenceView`：固定 `PromptContext`、动态运行状态（含当前活动阶段与权限）、真实 Conversation、Working Memory、Context Epoch 与可选 Lookup 结果。工具投影只复制[请求构造器](../../model-request/src/prompt.ts)提供的可见定义和未暴露授权数量，不从 Profile 推算总数。它把 Goal 领域的 Step、Pending Action、GoalPlan 与 Run 阶段投影为模型可见 DTO；不修改输入 Goal，也不分配 Runtime ID。

[`TrajectoryExecutionUnitAdapter`](../src/trajectory-execution-unit-adapter.ts) 读取 committed Trajectory 并构建完整执行单元：忽略提交边界外的 tail，严格校验边界内事件的序号、Goal/Run 身份、执行阶段与单元连续性；Tool 单元必须包含 Decision、已批准 Action、Tool 开始/结果与 Observation；批准可以是同一单元的 `approved` staging，也可以是同单元的 `action_approved` 事实。不完整单元被排除而不是拆分，结构矛盾抛出 `MODEL_CONTEXT_SOURCE_ERROR`。`HotWindowSelector` 从最新单元向旧选择连续后缀，遇到首个无法整体容纳的单元即停止。

[`TrajectoryEventProjector`](../src/trajectory-event-projector.ts) 把事件投影为有界模型 DTO：大型成功 Observation 以 SHA-256 与 prefix/suffix preview 替代完整载荷，Artifact 解析器只能返回已有引用，无引用时标记 `artifactAvailability: "unavailable"`。 [`collectNativeModelExchanges`](../src/native-model-history.ts) 按已提交的产出形态重建原生交换：正文回答只投影该 assistant 消息，工具调用回答在供应商调用 ID 与 Action 对应后连同已提交结果一起投影；审批等待与未结算调用不进入下一请求，切换 provider/端点/模型/协议结束旧续接段。OpenAI-compatible 响应保留同一份 `ModelContentBlock` 到 `LLMRequest.messages`。一次回复包含多个业务工具调用时，使用 Runtime 批次中按原顺序保存的 Action 身份配对每个结果，全部结算后才把原始回复与结果作为一个交换交给适配器。OpenAI 官方与 Gemini 继续使用各自既有消息投影，Gemini 签名仍随原始 Parts 回放。

[`TrajectoryModelContextAssembler`](../src/trajectory-model-context-assembler.ts) 在一次调用内完成：按提交边界、Goal/Run、阶段、Epoch 与 Conversation 起点筛选已提交 frame；在当前 Run 内按 `contextEpoch.openedAtSequence` 切断 Compact 之前的旧执行单元并选择 Hot 连续后缀；用 `WarmReducer` 归约省略单元派生的有损 Warm 条目；在提供 `nativeConversationIdentity` 时通过 [`resolveEpochPriorRunSlices`](../src/epoch-trajectory-window.ts) 读取同一 Epoch 内前序归档 Run（`completed`/`cancelled`/`failed`）中已结算且原生身份连续的交换作为 `priorRunExchanges`（切换模型或跨过 Epoch 原点时截断，不将旧 Run 工具结果倒灌进当前 Run `hot` 或 `WorkingContext` JSON），并按剩余历史预算保留连续后缀；压缩边界另保留同身份最近一次完整原生交换，同样参与历史预算；把固定输入计量与 Hot/Warm 配额写入预算报告。Epoch 切换、历史裁剪或缺少有效基线时 Section 当前投影会重新完整注入；必需内容超限时在调用前抛出 `MODEL_CONTEXT_HARD_OVERFLOW`。

[`context-lookup-projection`](../src/context-lookup-projection.ts) 与 [`goal-context-navigation`](../src/goal-context-navigation.ts) 把 Runtime Lookup 结果、阶段路线与重要信息目录投影为带来源范围与时效提示的模型 DTO。目标工作导航只消费 Runtime 已按各 `(goalId, runId)` 提交水位重建的瞬时历史阶段与 notes 投影，不自行读取旧 Run 的 Trajectory，也不把旧 Run 事实升级为当前 Run 的完成证据。

## 组件单元

渲染机制、Section 注册与默认内容分别归 Prompt 渲染与 Prompt Bundle 包（本 Spec 后续任务拆出）；模型请求、响应解码与执行协调在 Agent 拆包任务完成后分别归对应包。本包不读取模板，也不解析模型输出。

## 限制

Assembler 按 `(goalId, runId)` 保留至多两个进程内 committed 前缀、执行单元投影与 Hot/Warm 计量缓存；同一 boundary、Epoch 与 native identity 直接复用，boundary 前进时只读取并适配后缀，Run/Epoch/native identity 变化或边界回退时回退全量读取。缓存不持久化、不跨进程，也不替代 Snapshot 与 Trajectory 的恢复权威；调用结束、等待、中断与进程退出都可以丢弃其结果。Conversation 必须已按当前 Context Epoch 裁剪，Assembler 不会再次改变它。Warm 只是可丢弃的有损上下文，不替代 Goal Task、Working Memory 或 Cold Trajectory。

[压缩证据投影](../src/compaction-evidence.ts) 从压缩来源 Run 的已提交事件派生最近文件版本、实际 Node 测试结果与失败引用。后续文件变更使相关旧版本退出投影，检查保留工作区印记并标明是否出现后续已记录的文件变更。证据列表有界，模型请求超预算时可裁剪；原始轨迹仍是权威来源。长 Bash 输出的折叠保留有限的中间诊断行。

`tool_finished` 信封上的 `workspaceDelta` 工作区增量元数据不是模型输入、检索正文或压缩证据来源；事件投影只复制 payload 与有界 Observation 摘要，压缩证据继续只消费精确 `fileChanges`。增量中的路径、摘要与原因编码不会因上下文组装或压缩进入模型请求。Runtime 从已提交证据与增量派生的进展 `assessment` 与 `risk` 只含有界计数、枚举和事实序号，由请求组装写入 Decide Working Context；本包不读取原始增量元数据，也不把路径或命令加入这些投影。
