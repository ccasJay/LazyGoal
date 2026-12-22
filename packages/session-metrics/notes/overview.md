# 会话指标

从已提交 Goal 和模型调用事实投影用量及覆盖状态。本文描述当前实现、使用边界与限制；[公开入口](../src/index.ts)。


## 职责

`@lazygoal/session-metrics` 将当前 Goal Snapshot 与持久化模型调用事实归约为只读 Goal/Run 指标快照。它不缓存累计值，不修改 Goal，也不参与 Runtime 恢复。

## 数据流与覆盖状态

`LLMStepExecutor` 通过 Runtime `ModelCallMetricsRecorder` 写入调用开始和结束事实；`@lazygoal/storage` 将它们保存为按 Goal/Run 隔离的 JSONL，并单独保存接入覆盖标记和已知写入缺口。查询时服务读取 Goal 的当前及已完成 Run，再读取对应调用事实，按 `callId` 汇总 token、缓存命中率、端到端输出速率、Step 数和轮数。

[`projectModelCallDetails`](../src/session-metrics-service.ts) 以同一去重、身份核验与缺口标记规则投影逐调用明细（开始/结束事实与 `gap`），供外部诊断按 `callId` 读取；同类事实冲突仍按 `SessionMetricsProjectionError` 拒绝。Goal 的输入和输出 Token 分别累加当前与已完成 Run 中已记录且由供应商上报用量的模型调用，包括截断失败调用。系统指令和历史上下文每次随请求发送都会计入；这不是用户输入长度、单次窗口占用或账单。标题生成和上下文压缩摘要等未经过记录器的请求不计入。缺少供应商用量的失败、取消、非活动但未结算调用及采集缺口都可能成为已知未计入调用；估算只用于 Context 占用。新 Goal 从完整采集起点开始，无覆盖标记的历史 Goal 不保证完整。

缓存命中率按可测调用的命中输入总数除以同一批调用的总输入。快照分别提供 `cachedInputTokens` 和 `cacheMeasuredInputTokens`；无可测调用时均为 `null`。已明确上报的 0 是可测值；缺失、超出输入量或输入总量为零的缓存样本排除。命中分母可能小于全部已上报输入，命中率也不是计费折扣。

端到端输出速率只纳入成功调用中同时具有供应商确认输出 token 和有效请求耗时的样本，按输出 token 总和除以请求耗时总秒数计算；请求耗时从适配器调用开始到完整响应消费结束，包含等待和传输时间。缺少任一输入的已结束调用计入速率排除数，仍在进行的调用不进入速率计数；速率覆盖与 Token 用量覆盖分别解释。

上下文容量优先取用户配置的 `[context].epoch_limit_tokens`，否则取模型标称窗口；`contextCapacity` 独立于模型调用状态返回。用于界面展示的 `contextUsage` 只依据主工作窗口调用，并在当前 Run 调用进行中/失败，或同一 Epoch 内同模型新 Run 尚未结算时，保留同模型最近一次已结算占用（`inputTokens + outputTokens` 占容量比例）；当归档的 Compact 来源 Run 在 `originOpenedAtSequence` 之后已提交新 Epoch 进度时允许承接其末次已结算占用，若尚未产生 Compact 后进度、切换模型、或最新成功调用的供应商/估算用量均不可用则返回 `null`。调用开始事实保存当时的模型 ID 与阶段，避免模型切换污染当前工作窗口读数。供应商未上报用量时，调用记录会携带本地估算的输入 token 并标记为估算；没有可用已结算用量时 `contextUsage` 为 `null`，但已知容量仍由 `contextCapacity` 提供给界面。该占用不预测下一次请求，也不累加跨调用历史。

阈值压缩只通过 `readSettledContextOccupancy(goalId)` 读取当前 Run 最后一次主工作窗口模型调用的严格已结算占用。调用进行中、失败、用量不可用、模型不匹配或当前 Run 尚无主工作窗口调用时一律返回 `null`，绝不回退到更早步骤或历史 Run；`contextCapacity` 仅用于显示模型窗口或配置容量。

调用事实写入失败会尽力持久化缺口并保留当前进程的缺口状态，不改变 Goal 执行。本进程写入模型调用事实，或宿主报告 Goal 快照已保存时，订阅者会收到重新归约的快照。Web 独立 Worker 在发起和结束模型调用时通过 Supervisor 的 `notifyModelCallStarted` / `notifyModelCallFinished` 注册外部活跃调用并立即唤醒指标订阅刷新，从而在跨进程运行期间避免进行中调用被误判为缺失并实时推送结算用量；Worker 退出或终态释放时通过 `clearExternalActiveCalls` 清理残留活跃标记，使异常崩溃遗留的未结束调用准确计入缺失。订阅取消不影响 Runtime。

## 查询路由

模块提供只读 JSON 快照和 SSE 更新路由，并将其作为 Hono 子应用交给通用 [`HTTP Host`](../../http/notes/overview.md) 挂载。路由只接受 GET，检查回环 Host；`Origin` 默认必须与 Host 同源，调用方可通过 `allowOrigin` 注入其他 allowlist（桌面 sidecar）。路由本身不添加 CORS 响应头；SSE 连接断开或写入超时会取消对应订阅。

## 生成明细

`totalGenerationTokens` 等于 `outputTokens`。`totalTokens` 累加输入和总生成，缓存和推理不重复计入。所有已计入调用都报告推理用量时才汇总 `reasoningTokens` 和 `nonReasoningOutputTokens`。后者包括工具参数，不能当成用户可见正文。覆盖缺口单独报告。
