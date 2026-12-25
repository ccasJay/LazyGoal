# Goal Board 模块说明

## 桌面连接

[入口](../src/main.tsx) 从 Tauri 命令读取 sidecar 地址、令牌和启动实例，在异常退出时清除旧连接并等待新状态。Linux 启动预览仍只显示连接就绪，不提供项目执行入口。正式 Desktop 就绪后直接显示 [Assistant 工作区](../src/assistant/AssistantWorkspace.tsx)。

项目登记表是目录状态的权威来源。选择环境不打开旧 Goal 会话；从系统选择器登记新项目、维护主目录、增删挂载和设置 Provider 均复用宿主契约。目录移除不删除仓库或历史。主目录缺失不允许新委托。

## 环境协作

[目标面板](../src/assistant/EnvironmentDesk.tsx) 按显示中的环境查询 [协作快照](../../goal-server/notes/overview.md#环境协作执行)。模型由用户选择具名连接和 ID，目标与验收标准按环境持有。窗口内草稿在环境切换和宿主重连后保留；关闭窗口不承诺持久化。
用户可选中“Authorize candidate checks”，为每条标准输入绝对可执行文件和按行分隔的参数；“Authorize and delegate”同时提交检查授权和目标。只读、无网络、每项 60 秒；不支持隔离验收的宿主不提供新授权入口。Goal、Worker 职责和状态、最近公开汇报、候选提交和当前逐项证据分别读取；证据过期不显示为通过。同一运行的暂停、恢复和取消携带 Goal、委派、Run 和运行代次。预算、权限和验收条件只能批准对应决定；拒绝保留阻塞。未知副作用只允许提交人工观察，不重放操作。

## 共享样式体系

[主题](../src/ui.css) 持有字号、配色、间距和语义变量，[共享模式](../src/patterns.css) 与通用组件复用 shadcn/Radix。[Assistant 样式](../src/assistant/assistant.css) 只表达业务布局；窄窗口改为单列。设置可改变日夜主题，不再提供旧 Chat 或 Activity 布局偏好。

## 退出旧工作台

旧 Goal 记录、轨迹、指标、快照、收据、SSE 和后端接口不因界面归档而删除或自动迁移。旧工作台源码及专属视觉回归可从 [Git 基线](https://github.com/ccasJay/LazyGoal/tree/f3fa0b215e4e79b707449b27edc02202604f248d/apps/goal-board) 找回。新 Assistant 暂不提供旧 Goal 的直接会话、文件编辑、架构浏览或轨迹与指标查看。正式替换和后端清理是不同验收项，详见 [切换说明](../../../specs/environment-goal-coordination/cutover.md)。


### 监督环境

监督入口先登记 Responses 连接，再创建带四类角色绑定的环境。原 Projects 工作台仍可显式打开。

Assistant 建议由用户整理为草稿。保存后才能确认文件、检查程序、参数和 Turn 上限。切换环境按修订重建表单，未保存的编辑不会提交。

工作台按委派修订提交暂停、恢复和取消，可在不调用模型的情况下取消整个 Goal。
