# Goal Board

桌面窗口通过宿主注入的地址和令牌使用[监督 API](../../goal-server/notes/desktop-api.md)。见[使用说明](usage.md)。

## 监督环境

监督入口先登记 Responses 连接，再创建带四类角色绑定的环境。OpenCode Go 预设固定官方 Responses 地址，模型按当前连接修订加载；其他自定义连接仍手动填写模型。

每个环境默认聚焦 Assistant 对话。普通提问不启动 Goal；需要了解仓库时，对话内先核对读取文件、提交基线和模型连接。提案展示写入范围、验收、额度与数据去向，用户可用自然语言修订，再确认同一版本。按 Goal 展开 Worker 和验收证据；进度刷新不重建输入框。

工作台按委派修订提交暂停、恢复和取消，可在不调用模型的情况下取消整个 Goal。

## 共享样式体系

[主题](../src/ui.css) 提供字号、配色、间距和语义变量。[共享模式](../src/patterns.css) 与通用组件复用 shadcn/Radix。[Assistant 样式](../src/assistant/assistant.css) 定义工作台布局，窄窗口改为单列。
