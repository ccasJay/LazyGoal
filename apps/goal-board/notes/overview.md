# Goal Board

桌面窗口通过宿主注入的地址和令牌使用[监督 API](../../goal-server/notes/desktop-api.md)。见[使用说明](usage.md)。

## 监督环境

监督入口先登记 Responses 连接，再创建带四类角色绑定的环境。OpenCode Go 预设固定官方 Responses 地址，模型按当前连接修订加载；其他自定义连接仍手动填写模型。

Assistant 建议由用户整理为草稿。保存后才能确认文件、检查程序、参数和 Turn 上限。切换环境按修订重建表单，未保存的编辑不会提交。

工作台按委派修订提交暂停、恢复和取消，可在不调用模型的情况下取消整个 Goal。

## 共享样式体系

[主题](../src/ui.css) 提供字号、配色、间距和语义变量。[共享模式](../src/patterns.css) 与通用组件复用 shadcn/Radix。[Assistant 样式](../src/assistant/assistant.css) 定义工作台布局，窄窗口改为单列。
