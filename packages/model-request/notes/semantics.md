# 模型请求准备语义表

本表只概括本模块负责的概念；字段及错误契约以模块说明引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 本轮附件输入 | 请求构造器把当前 Run 的文本快照作为不可信参考资料，放在独立的 user 消息中。 | [模型请求准备](../README.md) | [源码](../src/prompt.ts) |
| buildStepRequest | 组装与本次请求绑定的 LLM 请求、契约与 frame。 | [模型请求准备](../README.md) | [请求构造](../src/prompt.ts) |
| 阶段临时消息 | Think 历史、目标、发现结果与纠错反馈的来源标记消息。 | [模型请求准备](../README.md) | [请求构造](../src/prompt.ts) |
| 请求预算回退 | 依次裁剪 Warm、前序与压缩边界交换、压缩证据、旧 Conversation 和 Hot；必要时切换检查点。 | [模型请求准备](../README.md) | [请求构造](../src/prompt.ts) |
| 过程正文去重 | 本次请求实际包含的同身份已结算原生交换覆盖同源过程正文；覆盖按模型调用身份关联，参与预算与选择。 | [模型请求准备](../README.md) | [过程正文去重](../src/process-message-dedup.ts) |
| 原生块请求历史 | 已筛选的 compatible assistant blocks 原样进入 LLMRequest；正文与调用不在请求组装层复制。 | [模型请求准备](../README.md) | [请求构造](../src/prompt.ts) |
| Section 更新计划 | 按已提交 frame 判断完整注入、替换与失效；授权总数变化也更新工具提示。 | [模型请求准备](../README.md) | [差异算法](../src/dynamic-section-diff.ts) |
| 请求检查 | 只读判断最终控制消息是否要求检查点。 | [模型请求准备](../README.md) | [请求检查](../src/request-inspection.ts) |
| Working Context | 本轮控制消息的动态负载。Decide 重申当前 Run 最近一条已应用的 Steer，并携带 Runtime 统一预算快照的独立余量、消耗比例、调用估算、验证提示及独立的运行进展；运行进展可含五维 `assessment`、有界 `risk`、有界验收条件摘要 `acceptance`（项目候选为建议未验证）与验证证据计数 `evidenceSummary`；预算压力下的提前收尾事实 `finalization` 与最新归档恢复简报 `resume` 放在 `execution` 中，Think 不携带 progress、`finalization` 或 `resume`。 | [模型请求准备](../README.md) | [消息渲染](../src/render.ts) |
| 阶段请求绑定 | 使用该次 Run 快照生成工具与对应解码闭包。 | [模型请求准备](../README.md) | [请求构造](../src/prompt.ts) |
| Responses Decide 请求 | 业务工具可在同一回复中批量提出，系统控制调用独立提交。 | [模型请求准备](../README.md) | [请求构造](../src/prompt.ts) |
| OpenAI-compatible Decide 请求 | 发出当前可见工具 Schema、`toolChoice: auto` 与允许的结束原因；省略 strict、顶层 Schema 和用量尾部选项，恢复请求关闭并行，常规请求省略并行选项。 | [模型请求准备](../README.md) | [请求构造](../src/prompt.ts) |
| system 缓存断点 | 在最终执行 Step 请求的非空 system 前缀末尾标记单个断点。 | [模型请求准备](../README.md) | [最终请求](../src/prompt.ts) |
| 请求上下文状态 | 请求计划携带可选的压缩与截断事实，无法判定为 `null`。 | [模型请求准备](../README.md) | [请求构造](../src/prompt.ts) |
| Chat 原生过程正文 | 同一身份已结算的交换是过程正文进入 Decide 的唯一来源。 | [模型请求准备](../README.md) | [请求投影](../src/prompt.ts) |
| 恢复范围 | 即时纠错保留用户消息与关键证据单元，后续决策按未解除的截断继续聚焦。 | [model-request](../README.md) | [源码](../src/prompt.ts) |
