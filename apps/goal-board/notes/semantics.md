# Goal Board 语义表

| 概念 | 简明含义 | 归属模块 | 权威说明 |
| --- | --- | --- | --- |
| Assistant 入口 | 已连接的桌面窗口直接使用环境工作区。 | [Goal Board](../README.md) | [入口](../src/main.tsx)、[工作区](../src/assistant/AssistantWorkspace.tsx) |
| 环境草稿 | 本窗口按环境保存未提交委托；只有匹配原请求的回执才能清除。 | [Goal Board](../README.md) | [草稿](../src/assistant/assistant-drafts.ts) |
| 模型选择 | 在 Goal 委托前明确选择连接和模型，不能从其他环境继承。 | [Goal Board](../README.md) | [选模](../src/assistant/AssistantModelChoice.tsx) |
| 环境目录 | 登记项目目录与主目录，目录移除不删除历史。 | [Goal Board](../README.md) | [目录控件](../src/assistant/EnvironmentFolders.tsx)、[登记请求](../src/desktop-projects.ts) |
| 候选检查授权与回执 | 提交时逐项授权精确命令；结果显示当前证据与最近 Worker 汇报，不恢复旧轨迹或指标界面。 | [Goal Board](../README.md) | [环境面板](../src/assistant/EnvironmentDesk.tsx) |
| 决定与运行控制 | 显示待决、已拒绝状态，暂停、恢复、取消绑定当前委派与运行代次。 | [Goal Board](../README.md) | [环境面板](../src/assistant/EnvironmentDesk.tsx) |
| Settings | 宿主配置的脱敏读取与带版本写入。 | [Goal Board](../README.md) | [设置](../src/components/SettingsPage.tsx) |
| UI 归档 | 旧呈现与回归在 Git 基线，执行和数据尚未退役。 | [Goal Board](../README.md) | [切换说明](../../../specs/environment-goal-coordination/cutover.md) |


| 概念 | 简明含义 | 归属模块 | 权威说明 |
|---|---|---|---|
| 监督环境 | 监督入口先登记 Responses 连接，再创建带四类角色绑定的环境。原 Projects 工作台仍可显式打开。 | goal-board | [概览](./overview.md) |
| 监督委托 | Assistant 建议由用户整理为草稿。保存后才能确认文件、检查程序、参数和 Turn 上限。切换环境按修订重建表单，未保存的编辑不会提交。 | goal-board | [概览](./overview.md) |
| 定向控制 | 按当前修订操作单个委派。 | goal-board | [概览](./overview.md) |
