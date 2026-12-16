# 模型协议契约

本包定义模型输出协议、TS 单源、生成绑定组合与 Provider 投影。Agent 构造请求并验证决策，Runtime 决定是否接受、提交与恢复；本包不运行模型或持久化 Goal。

## 输出与投影

[公开入口](../src/index.ts) 导出决策、工作记忆及上下文检索类型，以及请求级契约包、原生工具声明与生成决策校验。结构化 Provider Schema 由同源生成绑定投影；调用方仍需校验模型的实际响应，不把 Schema 约束当作完成证据。

普通 Run 的模型输出不再包含完成工具或结构化完成决策。模型输出的普通正文在无后续工具调用时由 Runtime 转换为内部 `complete`，保存为答复并结束 Run；它不要求模型选择 evidence sequence。内部 `complete` 类型仍被持久化状态转换使用。

`ask_user` 一次提交 1 至 4 个问题。每题可提供 0 至 3 个预设选项，空列表用于自由回答。客户端提供自填入口，自填文本与预设选项分别使用答案中的 `otherText` 与 `optionIds`。

## TS 单源与生成绑定

[TS 契约类型](../src/model-output/schema-types.ts) 是模型 canonical 输出与全部 system tool 输入字段、可选性和约束的单源；[绑定集合接口](../src/model-output/bindings.ts) 固定模型线从生成能力线接收的 `ContractBinding` 边界。模型根契约已按 `typescript-binding` 生成 Schema、Ajv standalone 校验器、Manifest 与绑定，产物位于 [`src/generated`](../src/generated)，并由 [generated-bindings.ts](../src/model-output/generated-bindings.ts) 装配为 `modelOutputBindings`。canonical `ToolCallAgentDecision` 的开放 `JsonValue` 输入不进入生成；`tool_call` 使用封闭的 `ToolCallDecisionEnvelope` 外壳并在组合时插入工具绑定。模型请求、原生工具声明、响应解码与 [Runtime 决策校验](../src/model-output/decision-validation.ts) 均消费这些生成绑定。

[绑定组合器](../src/model-output/bound-factory.ts) 按请求种类与授权工具集合组合 Provider Schema、原生工具声明和解码。业务工具输入来自工具线提供的同一绑定；模型线不维护工具字段表。Executing 决策契约始终包含 `goal_plan_update` 分支，统一执行流的工具声明集合始终提供 `system_update_goal_plan`。未知字段在分支确定后剥离，并通过可选 `onDiagnostic` 回报契约身份与有界路径；未声明键名统一替换为 `*`。已知字段、判别值、未授权工具和领域约束错误直接拒绝，不返回部分数据。原生工具参数省略可选字段时按 `null` 占位补齐，再复用同一 wire 解码；生成数组与整数注解保留在 Provider Schema 与本地解码中。

[Trigger 准入判断契约](../src/trigger-admission.ts) 定义 Supervisor 慢路径的接受或忽略结果及 shared/worktree 策略选择；模型不生成或改写 Goal 意图，原始 work material 保持唯一工作来源。模型结果不授予动作权限，生成绑定用于 Provider 结构投影与模型响应校验。

[Supervisor 权限判断契约](../src/trigger-permission-decision.ts) 只表达当前 Worker Action 的 approve/reject 决定。Wire 类型使用字符串枚举和显式 `null` 以满足可移植 Provider Schema；消费端再校验批准与拒绝的互斥字段组合。该结果不授予持续 Grant，也不改变工具输入或沙箱范围。

## 对话续接

[模型消息协议](../src/model-conversation.ts) 区分 system、user、assistant 和配对 tool 消息。`ModelContentBlock` 是文本、reasoning 与工具调用的共享有序词表，也用于 `LLMResponse.blocks`。常规 OpenAI-compatible Goal 的 `ModelBlockAssistantMessage` 只保存 `blocks` 与身份续接字段；正文、工具调用和可回放 reasoning 不另存副本。OpenAI Chat Completions 及 Gemini 使用 `ModelLegacyAssistantMessage`，避免改变其原生历史形状；Gemini 原始 Part 顺序和不透明签名仍由 continuation 保存。无原生续接载荷的扁平诊断快照保留完整工具调用批次；这不改变原生会话的工具调用校验或续接。

OpenAI Responses 用共享有序块承载执行视图，并在续接字段中保留原始消息、推理项和函数调用项。推理项保留 `summary`、可选的 `content`（仅接受 `reasoning_text` 文本）及不透明的 `encrypted_content`。可回放不代表可展示；公开块由 [Responses 适配器](../../wire-openai-responses/notes/overview.md)按连接生成。校验器核对每个函数调用的 ID、名称及参数。

原生续接身份包含 provider、端点、模型和协议；只有身份一致且响应已被 Runtime 接受并提交时，才可回放续接字段。OpenAI-compatible Adapter 从共享块构造 Chat Completions 历史，只回传来源为 `reasoning_content` 的块；`thought` 留在生成记录中，不进入续接请求。不支持的 Gemini 多模态 Part 在供应商边界拒绝。

`system_context_lookup` 仅查询 Goal 对话与执行历史，不搜索工作区文件。声明明确未命中不能证明仓库对象不存在，查询事件不能直接作为 Fact 或完成证据；需要仓库内容时使用获授权的业务工具。

## 阶段控制声明

阶段模型入口由 `createBoundRunStageToolDeclarations` 按请求快照生成：无执行中阶段时提供 `system_start_run_stage`，执行中提供 `system_revise_run_stage` 与 `system_complete_run_stage`。阶段是可选工作记录，不再是业务工具的前置条件；阶段完成由模型作出决定后直接记录，不额外调用模型审查。阶段工具不接受 Memory Patch，身份与版本由 Runtime 绑定。


## Spec Mode 草案提交

`system_submit_spec` 是只在 Spec Run 声明并接受的系统工具，输入为合法 feature 与完整 `spec.md` 正文。Spec Run 的输出组合以 `submit_spec` 替换普通完成、等待、Plan 与阶段分支；普通 Run 的组合不接受该决策。
