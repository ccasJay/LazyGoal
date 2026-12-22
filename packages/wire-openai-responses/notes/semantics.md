# OpenAI Responses 线格式语义表

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| 推理计量 | 提取实报的推理子集。 | [OpenAI Responses 线格式](../README.md) | [源码](../src/index.ts) |
| Responses 流终态 | 完整终态授权模型响应进入执行处理；`max_output_tokens` 不完整响应成为带输出分类与用量的类型化截断，其余不完整原因保持普通失败。 | [Responses 线格式](../README.md) | [SSE 执行入口](../src/index.ts) |
| 函数结果 | 使用供应商 call_id 回传本地工具结果 | [Responses 线格式](../README.md) | [请求投影](../src/index.ts) |
| 公开推理块 | 每项只发布一个来源；非套餐支持 `reasoning_text`，终态缺少增量时按原序交付整块。 | [Responses 线格式](../README.md) | [SSE 执行入口](../src/index.ts) |
| ChatGPT 套餐思考摘要 | 请求 `summary: auto`，只发布公开 summary 增量，保留加密推理项续接，不公开原始推理文本。 | [Responses 线格式](../README.md) | [SSE 执行入口](../src/index.ts) |
| 函数参数片段 | 按 output_index 归属到已登记的调用，作为带工具名的增量内容块交付；终态仍为可执行参数的唯一来源。 | [Responses 线格式](../README.md) | [SSE 执行入口](../src/index.ts) |
| 套餐请求约束 | 将授权宿主提供的访问令牌与预览请求格式应用于每次调用 | [Responses 线格式](../README.md) | [连接契约](../src/index.ts) |
| 套餐额度错误 | HTTP 和 SSE 统一区分额度耗尽与额度查询暂不可用。 | [Responses 线格式](../README.md) | [错误分类](../src/index.ts) |
