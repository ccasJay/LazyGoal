# Desktop 宿主语义表

本表只概括本模块当前负责的概念；字段与行为以引用的源码为准。

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 桌面宿主 | Tauri 2 应用边界；当前只创建探针窗口并暴露端口查询命令，不承载业务接口。 | [Desktop 宿主](../README.md) | [模块说明](./overview.md)、[应用入口](../src-tauri/src/main.rs) |
| 探针端口交付 | Rust 从环境变量读取回声服务端口，解析失败时命令返回错误，页面不发起请求。 | [Desktop 宿主](../README.md) | [应用入口](../src-tauri/src/main.rs) |
| 直连探针 | 在 `tauri://localhost` 页面内验证带凭证的跨源请求、预检、SSE 分块与 CSP；结果回传启动器。 | [Desktop 宿主](../README.md) | [探针页](../probe/probe.js)、[模块说明](./overview.md) |
| 回声与报告服务 | 仅开发使用；回显请求来源与预检观测，按 100ms 推送 3 条 SSE，并打印页面报告。 | [Desktop 宿主](../README.md) | [回声服务](../scripts/probe-server.mjs) |
| 探针启动器 | 串行启动回声服务与 `tauri dev`，交付端口并在收到报告后关闭两者。 | [Desktop 宿主](../README.md) | [启动器](../scripts/probe.mjs) |
