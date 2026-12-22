# 模型执行协调

本包把 [模型请求准备](../../model-request/README.md)、[模型调用](../../model-call/README.md) 与 [模型响应解码](../../model-response/README.md) 组合为 Runtime 可消费的阶段执行器，并拥有单代模型绑定与阶段反馈转换。它不推进 Goal、不提交状态、不执行工具，也不拥有 Adapter、Store 或流资源。公开入口是 [src/index.ts](../src/index.ts)。

## 阶段协调

[`LLMStepExecutor`](../src/llm-step-executor.ts) 实现 `StepExecutor`：`decide`、`think` 与兼容的 `execute`。每个阶段开始时从 [`ModelExecutionBindingProvider`](../src/model-execution-binding.ts) 读取一次当前绑定，并在整个异步调用中固定使用该 generation 的 Adapter、预算策略与组装器；进行中发布的新 generation 不影响本阶段。Runtime 在 Step 输入中提供本轮统一预算快照、进展与仅 Decide 的提前收尾事实/归档恢复简报（`StepExecutionInput.finalizationGuidance`／`resumeBriefing`）以及模型请求计量端口：每次 Decide 及其纠错重试把该快照、进展与两个简报写入 Working Context 的 `execution` 字段；Think 只使用计量端口，不发送预算、进展或简报。请求计量端口在实际进入适配器前完成准入与持久化记账，并在成功、流式、失败、超时与取消后记录本次耗时；准入拒绝时不调用适配器。端口提供 `admitRequest` 时，执行器一次取得请求级期限并通过 `withModelRequestDeadline` 为该次调用创建与外部控制合并的独立期限控制，超时只中止本次调用并以 `ModelRequestDeadlineError` 传播；未提供时回退到 `admit` 且不施加请求级截止。请求携带的所选推理档位与 `maxOutputTokens` 不因超时、截断或重试改变。

阶段流程为：构造请求（`buildStepRequest`）→ 单次调用与记录（`callModel`，成功响应必须来自唯一完成且已通过块序列核验）→ 使用同一请求契约解码（`classifyDecideResponse`/`decodeThinkResponse`，读视图由完整块派生）→ 组装阶段结果与 frame。执行器把可选的 `StepExecutionInput.modelLifecycle` 原样传给 `callModel`，只转发响应开始与内容无关进度，不参与请求构造、绑定选择或解码。解码失败复用同一 `callId` 记录最小诊断；请求与响应契约始终来自同一次调用，不在解码端重建 Schema。Decide 工具调用剥离未知字段的诊断写入 `model_output_diagnostic` Trace，只记录契约身份、脱敏路径与截断标记。

Tool 调用解码后按原规则分配业务动作身份：原生会话使用新生成的 `action-` 前缀身份，否则优先使用供应商 `callId`，再回退契约分配的 `actionId`。阶段结果包含 `modelContextFrame`（关联 `modelCallId` 与原生响应消息），Runtime Runner 负责提交。阶段执行器可把可选的上下文观察通道与当前绑定的输入估算器传给 `callModel`，附带该阶段请求计划的压缩/截断状态与 Goal 消息来源类别（`goal_intent` 为当前任务，其余为历史）；观察失败不影响阶段结果。

## 绑定与反馈

[`ModelExecutionBinding`](../src/model-execution-binding.ts) 将同一 provider/model 的 Think/Decide Adapter、模型能力、预算策略与组装器作为一个 generation 原子发布；`MutableModelBinding` 提供当前绑定读取。构造期校验 provider 与输入估算器、能力与预算配置；`character-v1` 模式下若模型已声明 `contextWindowTokens`，则按声明窗口比例推导字符预算并同步调整默认对话裁剪上限，未声明窗口时才回退至固定 `196,608` 字符预算。

[`toModelStageFeedback`](../src/stage-feedback.ts) 把协议错误转换为带稳定来源、路径、有界字段形状与安全提示的 `ModelStageFeedbackError`；Contract 固定类型诊断保留期望的 JSON 类型；字面量提示使用请求 Schema 提供的有界期望值，未知诊断仍使用通用提示。阶段工具中的非法 Memory Patch 字段按实际工具参数路径报告删除，不伪装成合法记忆更新。它不携带参数值或任意错误正文，不改变 strict 或 prompt_only 接受条件，由 Runtime 提交为 `runtime_feedback`。供应商明确报告 Decide 或 Think 输出达到长度上限时，只把中性截断问题码（`output_limit`、`output_limit_reasoning_only`、`output_limit_tool_arguments`、`output_limit_visible_text`）、调用身份、实报输出 Token 数、固定约束和中性类型交给 Runtime，不补齐参数、不切换协议，也不改变推理档位；工具参数、推理、可见正文与未知截断各自的约束分别要求更小的完整本地动作、不降档的最小完整动作、丢弃部分正文以及避免重复原响应。

`LLMStepExecutor` 对每次 Decide 与 Think 模型调用发送当前 Run 选择的推理档位；未配置时省略字段，由连接采用供应商默认值。截断反馈、Think 链和工具执行结果不改变选择。最终 `complete` 不产生额外模型调用：执行器只返回完整决策与公开正文块，由 Runtime 按确定性门禁提交。完成工具参数只参与决策解码，不另行转换为面向用户的临时正文。

## 限制

执行器不实现阶段循环、重试预算、检查点提交或恢复决策；不关闭 Adapter、Store 或执行流。阶段调用的生命周期与可见性完全借用模型调用层；指标与诊断失败被隔离。

Decide 与 Think 传递请求计划中的诊断替换位置和摘要。调用层据此对附件与 Skill 消息脱敏，发送给模型的请求不受影响。

仅普通工作 Agent 的 Decide / Think 请求调用宿主提供的 Skill 读取入口。可发现的工具要经过 Profile 与冻结授权，已选 Skill 的正文在每次模型请求前按当前 Goal 重新读取。模型名称摘要、上下文压缩等独立调用不消费该入口。

[无人值守决策](../src/llm-step-executor.ts)。执行器传递无人值守属性，无人值守时不声明额外 Think。交互请求保留可选 Think。

### 监督提示

Decide 透传单次监督提示与恢复反馈。网络重试复用输入，截断恢复由请求层重组上下文。具体范围见[模型请求准备](../../model-request/notes/overview.md)。

## 可选生成上限

缺少生成上限时由上下文预算策略确定输入余量，不把该余量发送为供应商生成上限。
