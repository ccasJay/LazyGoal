# 执行控制

本包提供跨模块中止和模型请求故障的轻量契约，不拥有 Runtime 的状态或重试次数。

## 取消与失败

[ExecutionControl 与 ExecutionAbortedError](../src/execution-control.ts) 使调用方在开始新工作前检查取消。取消作为控制流传播，不写成失败 Step；[TransientModelRequestFailure](../src/model-request-failure.ts) 标示供应商限流、连接或超时等可分类的暂时性请求故障；[ContextWindowRejectedError](../src/model-request-failure.ts) 标示供应商明确以超出上下文窗口拒绝的请求，Runtime 据此决定一次工作窗口整理与一次重试。[ModelRequestFailure](../src/model-request-failure.ts) 表示已确认、不可通过协议纠错解决的请求失败，只携带适配器生成的安全诊断，不授予重试资格。是否重试、恢复或提交事实由 Runtime 决定。

[请求期限控制](../src/request-deadline.ts) 为单次模型调用提供 `withModelRequestDeadline`：创建独立 `AbortController` 定时器并与外部控制信号合并，到期时以 `ModelRequestDeadlineError` 中止派生信号；父信号提前中止时原样传播父原因，保持用户取消与 Run 总预算中止的优先语义。`dispose()` 清理计时器与父监听，未提供正有限期限时原样沿用父控制；`readModelRequestDeadline` 仅从已因期限中止的信号读取该错误，供模型调用层区分请求超时与外部取消。
