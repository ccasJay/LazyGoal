# Board SSE 生成中重连

从仓库根目录执行，需要已按 [Desktop 文档](../../apps/desktop/README.md) 安装依赖、Apple Silicon 与原生 WKWebView：

```bash
npm run benchmark:board-sse-reconnect
npm run benchmark:board-sse-reconnect -- --samples 3
```

首次构建专用 WDIO 应用，其余样本使用同一次构建；每次另起进程和隔离 Home。不读取用户 Home、Provider 凭据，不访问真实模型。Linux / Dot 返回 `unsupported`（退出 2），不会以 Chromium 代替原生，也不会启动 Linux 预览；后者保留自己的启动 smoke。

要求真实 Board SSE 已打开、被中断且其重试被拦下、同一 Run 的独立订阅确实收到中间帧，放行后必须建立新的 Board 订阅；原模型流继续且只出现一次，最终界面和 Snapshot 仅有一条完整顺序的回答。仅在掉线期间丢失的中间文本当前不会在新订阅打开时立即补显；报告以 `board.middleVisibleWhenLinked` 如实记录，不能把最终完整回答说成即时补播。

汇总路径输出到终端，报告保存于 Desktop 的忽略产物目录，包括提交、构建戳、模式、环境、每次成功的原始样本和失败尝试。时间取 WebView 页面单调时钟，`cutToAllow` 含人为门控与场景等待，`allowToLinked` 到探针**观察到**重连（含轮询），不是生产用户时延。至少三个通过且来源为同一干净构建的样本才给中位数；不设时间或内存阈值。堆只是浏览器 JS 估值，可标记 `unsupported`，不是进程 RSS 或峰值。
