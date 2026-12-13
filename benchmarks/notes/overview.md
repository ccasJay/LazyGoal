# 产品 Benchmark 概览

[根入口](../README.md)管理手动样本与报告。真正的桌面操作、SSE 探针和隔离启动由 [Desktop UI Harness](../../apps/desktop/README.md) 维护。`npm test` 仅发现独立的逻辑断言，不触发这个原生场景。

[Board SSE 重连](../board-sse-reconnect/README.md)分别记录断线内容的首次补显和重连后新片段的流式显示。报告核对同一 Run 的页面时间戳、独立订阅和最终持久化结果，分开统计可见性和耗时。
