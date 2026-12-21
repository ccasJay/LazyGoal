# 模型调用

从 Goal 身份注入亲和值，同一 Goal 跨 Run 保持一致。启用上下文观察时，请求携带本次调用的随机 UUID 与反馈序号组成的诊断标识，普通请求序号为零。截断失败在绑定调用身份时保留协议确认的输出分类、实报用量与中性截断事实，不复制任何部分响应内容。

本包拥有一次模型调用的完整生命周期：应用输出上限、记录输入诊断投影、记录调用开始/结束、调用 `generate` 或消费 `stream`、发布既有可见性事件，并返回最终响应与调用身份；它不选择模型、不持有可变 Binding、不重试、不解码业务结果，也不关闭借用资源。公开入口是 [src/index.ts](../src/index.ts)。

## 调用生命周期

[`callModel`](../src/model-call.ts) 接收 [`ModelCallContext`](../src/model-call.ts)（Goal/Run 身份、Step 序号、模型标识、真实 Conversation、执行单元、Section 正文与阶段输出）与已准备请求。顺序固定为：取消检查 → 输入记录（失败阻止 Adapter 调用）→ 请求诊断 → `call_started` 指标 → Adapter 调用或流消费 → 取消检查 → `call_finished` 指标与响应诊断。

`model_started` 公开调用阶段（decide、think）与调用身份，供观察者区分下一步选择与显式分析；阶段不是工作流 Stage。

[`ModelCallInput.modelLifecycle`](../src/model-call.ts) 是 Runtime 定义的窄生命周期观察端口：非流式与流式调用开始时报告一次 `ModelResponseStarted`，流式块开始、增量、完成与响应完成以及整块响应完成报告 `ModelResponseProgress`；进度只含阶段、块下标与类型、增量类别、长度或块数、工具调用存在标记与完成响应时供应商实报的 `outputTokens`（缺失省略，不补零），不包含推理、正文或工具参数。端口回调异常被隔离，不改变请求、流、指标或取消结果。

`generate` 路径发布一次 `model_started`、整块内容与 `model_completed`；`stream` 路径逐事件映射到同一可见性分类，必须收到唯一 `completed` 响应。结构化 JSON 的整块与增量均只进入诊断流。公开正文增量携带块内起始位置，按已发布的未截断正文长度累计；失败或取消时为已开启但未完成的公开正文块逐块发布 `model_block_invalidated`，使源头可确定地释放临时正文。若调用方提供 `contextObserver` 与 `contextEstimator`，在 `call_started` 之后、Adapter 调用之前对最终可见请求做一次上下文估算回调：按系统提示、工具定义、当前任务、历史消息、工具观察与其他互斥计量，同时记录消息/工具数量与压缩截断状态；来源歧义或无法归属的消息计入其他，缺失状态为 `null`，只输出数值与枚举。计量或回调失败被隔离，不修改请求与响应。指标失败与诊断失败被隔离，不改变调用结果；取消在 Adapter 调用前、调用期间与流消费中均生效，并抛出 `ExecutionAbortedError`。若调用控制的信号以 `ModelRequestDeadlineError` 为原因中止，`callModel` 抛出该请求期限错误而不是取消错误，失败结束指标记为 `failed`，缺失的供应商用用量保持不可用；只有外部控制以自身原因中止时才按取消传播。

## 记录与来源

长度截断若携带供应商已报告的用量，失败的调用结束事实仍保留该用量。缺失时记录为不可用，截断响应不会成为可执行的结果。

输入记录的 `messages.source` 沿用原规则：`native_history`、`system`、`request`（反馈与阶段消息）、`working_context`（末尾控制消息）、`conversation`（真实会话）与 `section`（动态 Section 正文）。助手历史在输入记录和 Trace 中只投影正文与工具调用。受限推理及原生续接载荷留在 Adapter 请求。Adapter 收到的请求仍保留共享 blocks，回放真源是 Runtime 提交的 `model_response_received` 轨迹。调用身份 `callId` 同时用于指标、输入记录与诊断关联；阶段输出与 frame 的 `modelCallId` 由调用方使用返回的 `callId` 填充。

[`llm-diagnostic-trace`](../src/llm-diagnostic-trace.ts) 提供有界脱敏的请求、响应、工具 schema 与错误诊断：Trace 为 best effort、超限标记截断，不保证供应商 HTTP wire 原文，也不参与恢复。

## 限制

调用依赖均为借用：本包不注册进程信号、不创建 Goal、不提交状态、不实现模型选择或会话切换。

附件与 Skill 可在同次调用中分别脱敏。附件在 Model Input 和请求 Trace 中只记录来源及数量，不记录文件名或正文。

Skill 输入的诊断位置由请求构造器以真实消息对象身份指定。模型收到原始本轮输入；Model Input 和请求 Trace 只保留目录数量以及活动 Skill 的 ID、版本，不留正文。不会按文本前缀全局替换用户或助手的同形文本。
