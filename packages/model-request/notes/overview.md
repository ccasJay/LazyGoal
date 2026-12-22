# 模型请求准备

在最终执行 Step 请求的非空 system 前缀末尾标记单个断点。

本包把 Goal、[模型视图](../../model-view/README.md)、注入 Renderer 与 [已提交历史组装](../../model-context/README.md) 转换为与本次请求绑定契约的单轮 LLM 请求；它不调用 Provider、不写调用记录、不提交 frame，也不依赖执行器或默认 Bundle。公开入口是 [src/index.ts](../src/index.ts)。

## 单轮请求

[`buildStepRequest`](../src/prompt.ts) 在一次调用内完成：以 Runtime 按当前 Run 模式筛出的有效授权目录为准，按 `exposedToolIds` 取交集筛选可见工具，其余工具仅计数；投影 [模型视图](../../model-view/README.md)；按 [上下文预算](../../context-budget/README.md) 的 Conversation 裁剪或分层组装组装固定输入；渲染固定 system、动态 section 与 Working Context；并返回 `{ request, bundle, toolDeclarations, modelContextFrame, contextState }`；`contextState` 标注本次组装观察到的压缩与截断事实，无法判定时写 `null`，不从请求内容反推。请求契约与 `toolDeclarations` 由同一组可见工具与请求阶段生成，确保解析端与请求端一致。阶段声明额外绑定本次 Goal 快照中的当前阶段，由该请求独有的声明闭包解码；strict 与 prompt_only 使用同一组工具参数契约，模型不回填身份或版本。

`createStageMessages` 生成带 `source` 标记的临时阶段消息：Think 历史、Think 目标、工具发现结果与 Runtime 反馈；反馈始终移动到请求末尾，且不进入真实 Conversation。

Decide 在 Working Context 末尾重申当前 Run 最近一条已应用的 Steer，提醒模型完成补充要求，或在目标和验收条件变化时修订阶段。历史消息和原生交换保留原位。重申参与同一次请求的预算，不写入 Conversation，也不额外增加模型调用。Decide 将 Runtime 派生的统一预算快照（Step、时间与请求余量，Step、时间与请求消耗比例，近期请求均值、可用次数估计与验证优先提示）写入本轮 Working Context 的 execution。已启用的运行进展单独放在 progress，其中可携带 Runtime 从已提交事实派生的 `assessment`（五维进展）、`risk`（有界风险与干预等级）、`acceptance`（Goal 级活跃验收条件的有界摘要，项目候选为建议未验证）与 `evidenceSummary`（验证证据的有界状态/证明类型计数）；没有实质进展、验收或风险事实时省略 `assessment` 与 `risk`，只保留基础 progress 字段以保持紧凑。`execution` 在预算/资源压力存在时还可携带 `finalization`（提前收尾客观事实：优先提示、可选剩余时间/预计请求数、交付物与验证缺口的至多 4 条安全路径或短标签），以及来自最新归档终结报告的 `resume`（先前交付状态、终态/终止原因、交付物与未满足条件摘要、最近失败与恢复提示）。这些字段只含有界计数、枚举、有界标签/路径与序号，不引入额外模型调用，也按同一紧凑 JSON 计入预算；`finalization` 与 `resume` 不改变推理档位、`maxOutputTokens` 或执行限制，Think 不发送任何 progress 或这两个字段。

Chat Completions 的原生 Decide 只随已结算的原生交换回放模型过程正文。被拒候选保留在公开过程记录中，普通协议纠错追加反馈，不能将其复制为缺少原生字段的助手消息。裁剪或切换身份时不单独补回旧过程正文。用户输入和独立最终回答保留原索引。

[过程正文去重](../src/process-message-dedup.ts) 在分层组装之后、预算裁剪之前生效：只有本次请求实际包含的同身份已结算原生交换（含同 Epoch 前序 Run 的 `priorRunExchanges` 、压缩边界保留的 `retainedEpochExchanges` 与当前 Run `hot` 中的原生交换）可以覆盖同源过程正文，覆盖以模型调用身份关联而不是比较正文字符串，因此同文的用户消息、其他调用与独立答案都不受影响。除前述 Chat 原生路径外，交换未结算、被预算淘汰、协议身份切换或不存在时，过程正文按原顺序继续参与预算与裁剪。渲染请求时先按归档顺序拼接 `priorRunExchanges`、压缩边界保留的交换及当前 Run 排序后的原生交换并按全局消息位置交错插入会话，同时从尾部 `WorkingContext` JSON 中剥离 `priorRunExchanges`，并且只在存在前序 Run 工具交换时附带历史工具不构成完成证据的提示。

通过身份筛选的 OpenAI-compatible assistant 历史以 blocks-only 消息原样进入 `LLMRequest.messages`；请求组装不再复制文本、reasoning 或工具调用字段。Adapter 负责按 Chat Completions 结构投影，诊断输入则由模型调用边界单独转换。

Decide 挂载工具时沿用同一组授权声明和参数 Schema；常规 OpenAI-compatible Goal 设置 `toolChoice: "auto"` 并允许 `stop` 或 `tool_calls` 结束，不发送顶层结构化 Schema、工具 `strict`，常规请求省略 `parallel_tool_calls` 和 `stream_options.include_usage`。普通 Decide 支持直接回答、单一调用或独立业务工具批次。系统控制调用独立提交，检查点使用专门指令。`prompt_only` 非原生路径在请求内提供 `responseShapeGuide`。Think 不挂载工具与结构化输出。原生路径（`nativeConversationIdentity`）由执行器传入，动态授权 Section 的 Schema 去重规则由 Renderer/默认 Bundle 决定。

Working Context 使用紧凑 JSON，避免重复缩进消耗窗口。当提供 `modelCapabilities` 时，候选请求把原生工具声明与响应形式指引计入硬预算；按 Warm、前序 Run 原生交换、压缩边界交换、压缩证据、旧 Conversation、当前 Run Hot 的顺序回退，必要时把契约切换为 `context_checkpoint_result` 并在请求中标记 `checkpointRequired`；必需输入仍超限时在调用模型前抛出 `MODEL_CONTEXT_HARD_OVERFLOW`。

### 截断后的请求

[请求构造](../src/prompt.ts)优先展示失败条件、交付物和验证状态。即时纠错关闭并行调用，保留最近完整执行单元、信息增量、交付、验证与质量的证据单元，以及仍有效或关联证据的 Warm 条目。同身份的历史交换继续按完整原生协议组装。后续普通决策恢复批量能力，未解除的截断仍提示模型调整方案。最终请求遵守输入预算和原有推理档位。

## Section 更新计划

[`planDynamicSectionUpdates`](../src/dynamic-section-diff.ts) 只比较各 Section 的规范化 JSON 投影：接收当前渲染结果与已由 Runtime 按 Goal/Run、阶段、Epoch、Conversation 起点和 Snapshot 边界筛选的 frame。Decide 的工具投影同时包含授权总数和已暴露定义，任一变化都会替换旧提示。未变化 Section 沿用已提交消息，变化 Section 产出完整替换或失效 tombstone，并同步生成可持久化 frame 记录。投影或身份违反注册契约时抛 `DYNAMIC_SECTION_DIFF_INVALID`，请求不得继续发送；本包不读取恢复真源，也不把计划当作已提交事实。

## 请求检查

[`requestRequiresContextCheckpoint`](../src/request-inspection.ts) 只读取最终控制消息判断检查点要求，供调用方检查请求内容。

## 限制

本包不解析模型输出、不解码实际响应、不重试、不落盘。阶段结果组装、调用记录与持久化归调用方；实际响应接受条件由模型响应与执行协调组件负责。

请求构造器把当前 Run 的文本快照作为不可信参考资料，放在独立的 user 消息中。它计入固定输入与最终预算，不随历史压缩移除，不带入下一 Run。预算不足时明确拒绝，不截断正文。

普通 Decide / Think 的 Skill 目录与活动正文使用单独的临时 user 角色消息，在最终请求计量前加入。它不是用户消息或权限授予，不延长到历史、动态 section 或 frame。检查点、Spec 与协议修复请求不携带 Skill；下一次普通请求从已提交的引用重新核验。最终请求超硬预算不会静默删掉已选正文发送。
