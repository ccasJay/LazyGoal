# 通过对话委托任务

## 开始对话

在首页直接输入需求。按 Enter 发送，Shift+Enter 换行。没有环境时可以先选 **Choose folder** 或 **Connect model**。此时按发送只打开设置，配置完成后再发送一次。

在 **Connections** 登录 ChatGPT、选择 OpenCode Go 或登记自定义 Responses 连接。使用 OpenCode Go 时填写 API Key，在 **New environment** 中从模型目录选择模型。其他连接需要填写模型 ID。默认所有角色共用一个模型。勾选 **Choose models by role** 可分别设置。

在已有环境中，点击输入框右下角的模型名，选好连接和模型后点击 **Save models**。切换前需等 Assistant 回复结束，且环境中没有未结束的 Goal。切换后保留对话和任务历史，待确认提案和文件读取授权失效。后续对话上下文会发往所选连接。

## 核对和授权

普通讨论不会启动 Goal。若 Assistant 要了解仓库，先核对只读文件、基线和目标连接，再选 **Allow read** 或 **Decline read**。只读授权仅用于这次请求。决定后仍可展开 **Read request** 查看当时的范围。

提案列出验收条件、可写文件、Turn 上限和数据去向。展开 **Checks and connections** 核对仓库、基线、角色连接和检查参数。用 **Revise** 说明修改要求，确认当前版本后选 **Confirm and start**。若要更换目标，先决定原任务是否继续，再单独确认新提案。

## 跟进工作

点击左上角的 LazyGoal 返回首页。**Recent goals** 列出最近创建的三个 Goal。左侧 **Environments** 旁的加号可新建环境。点击文件夹或环境名称展开、折叠该组，不切换当前对话。点环境行右侧的写字图标或组内 **Assistant** 进入对应主对话。点省略号查看任务数量和仓库路径，展开 **Environment settings** 查看模型和并发设置。

按 ⌘K 或 Ctrl+K 可跨环境搜索任务标题或环境名称，点任务直接进入对应环境的 Goal 对话。选择 **Show more** 查看更早的任务。切换环境时，后台任务继续运行。点击 **Review requests** 可定位待处理的请求。

在 Goal 对话中追问进度或补充指导。点击 Worker 展开时间线，点击事件查看详情。向上滚动时保留阅读位置，选择 **Latest** 回到最新事件。只有你能批准追加额度或写入新文件。**Activity** 展开宿主记录，**Details** 可查看或控制单项委派，也可以取消整个 Goal。发出取消请求后，等状态从 **Stopping** 变为 **Cancelled** 才能确认已停止。

Worker 交付后仍须独立检查和 Supervisor 裁决。若候选被退回，进度会回到执行阶段。看到 **Accepted** 后选 **View evidence** 查看候选提交和检查结果。用 **View results** 预览文件，选 **Save file** 保存当前文件或 **Save all as patch** 导出全部变更。[第一个 Goal](../../../README.md#第一个-goal) 包含核对候选内容的命令。

切换环境或重开窗口会恢复已提交的对话、提案和决定，草稿在当前窗口按环境与任务分别保留，关闭窗口后清除。刷新暂时失败时显示旧快照、禁用提交，不会后台代答或重试请求。连接恢复后先查看对应 Goal 的最新记录；中断回复会明确提示。
