# 桌面入口与旧调用方切换条件

在已登记、已设主目录的项目中，连接就绪后直接进入 **Assistant**，从 Environment 选择或登记项目。在该环境填写目标、逐项验收条件和模型请求预算，点击 **Choose model** 选择具名连接与模型，再点击 **Delegate**。面板可查看各 Goal 的用量、候选提交与验收状态，也能批准或拒绝 Supervisor 的具体请求。Worker 停止运行不等于验收通过。未配置可用模型、挂载丢失或没有核准的独立检查，均不能报告任务已通过验收。正式 macOS 窗口可在提交 Goal 时选择 Authorize candidate checks，为每项验收标准填写绝对可执行文件及每行一个参数；只读、断网，每项最多 60 秒，绑定登记时的主目录。只有独立验收 Run 才执行；当前候选逐项结果及最新 Worker 汇报在目标下展开查看。修改标准后不使用不匹配的检查授权；需要更换检查命令时重新委托目标。检查命令必须适合只读候选，不会自动放开网络或工作区写入。

草稿由当前窗口按环境保留，切换环境或 sidecar 重连不会将 A 的输入交给 B。关闭桌面窗口不承诺保留草稿。目标、决定和待投递通知保存在独立的协调数据库；旧 Goal 不会自动搬迁或运行。权限答复绑定原 Goal、委派和操作，不等于开放该工具，也不替代沙箱。拒绝不会增加预算。

## 保留旧入口的证据门槛

当前 Assistant 已成为默认入口。旧工作台的呈现设计已归档，旧执行链、协议与底层记录暂保留。同一份旧数据只由旧实现写；新数据库不读取或覆写旧检查点。旧后端代码由对应模块维护者在以下条件各自满足后删除，而不是看到没有源码引用就删除。

模型选择仅随本 Goal 持久，Supervisor 与其 Worker 共用。不会从 GEPA 的顶层选项或第一个 Provider 猜测；设置改变导致旧选型不可用时不改派到别的连接。

| 调用方 | 仍需验收的真实入口和行为 |
| --- | --- |
| [Headless CLI](../../apps/goal-server/src/headless.ts)、[Harbor](../../integrations/harbor)、[file-search](../../benchmarks/file-search) | 调用打包的 CLI；核对输出、预算、信号、退出码和产物。旧 CLI 仍有产品 Runtime 调用方，独立核心测试不能证明可删除。 |
| [原生 Worker](../../apps/goal-server/src/runtime/worker-scheduler.ts)、[Trigger](../../packages/storage/src/trigger-store.ts) | 验证真实子进程启动、按原委派恢复、结果未知不重跑，以及迟到停止不作用于新 Run。核对现有排队和恢复记录的读者与写者，保留旧项目可启动。 |
| [Desktop](../../apps/goal-server/src/desktop-http.ts)、[Goal Board](../../apps/goal-board/src/main.tsx) | 在可执行项目的原生窗口验证接模型、目录与设置、三 Goal 委派、授权与加额、停止与恢复、未知操作确认；切换环境及重连后复核草稿、待决定和订阅。旧文件、差异、轨迹和指标已按用户新指令归档呈现，底层数据保留。Chromium、HTTP 或 Linux 启动预览不等于 macOS 原生验收。 |
| [浏览器会话](../../apps/goal-server/src/browser-session-port.ts)、[旧项目装配](../../apps/goal-server/src/project-instance.ts) | 核对导出和实际嵌入者、动态加载、SSE 创建/注销、快照恢复、重复投递和资源清理，复测跨实例接管。 |
| [管理脚本](../../scripts/reset-legacy-goal-layout.ts)、[诊断脚本](../../scripts/prune-model-inputs.ts)、[上下文评测](../../scripts/benchmark-context-retrieval.ts) | 用隔离旧数据副本执行；验证脚本不会误读或删除新协调数据，再决定迁移还是退出。 |

尚未取得原生验收时保留原有路由、事件及存储键。即使独立检查通过，也不等于允许向用户当前分支写回。

Assistant 面板的暂停、恢复和取消都携带在界面上看到的委派、Run 与运行代次；旧按钮不能控制替换后的 Run。若文件操作可能已执行但没有收据，面板允许人核对实际文件后提交所见结果。该记录只对应原操作，不会重放写入、改变验收结论或证明测试通过。其他未知工具没有通用的“继续重试”入口。

**复验方式。** 从仓库根运行 `node --import tsx --test apps/goal-server/test/desktop-assistant*.test.ts apps/goal-board/test/assistant-drafts.test.ts`。它会在临时目录启动正常 Desktop HTTP 服务和独立 Worker 子进程，不使用个人模型凭据。传输回归显式选择 localhost 脚本模型：Worker 读随机文件、用尽一次预算、收到追加预算后在原连接读到工具结果。断言共两次模型请求、用户分支不变、结果仍未经独立验收。手动点击路径：Desktop 启动 → Assistant → 在 A 填入草稿 → 切 B 填另一份 → 切回 A 选择连接与模型后委托 → 拒绝 A 的预算请求 → 切回 B，确认文本保留且列表没有 A 的 Goal。生产 Board + Chromium + 真实测试 sidecar 已走过该路径；原生 Tauri 连接与重启仍须在同一提交的 macOS 包验证。点“核对结果”只可提交已观察的事实，不要把范围扩大到别的操作。


## 旧工作台归档范围与恢复

用户于 2026-12-24 明确选择归档整个旧工作台 UI、保留底层数据。本轮只改变桌面呈现：旧主页面、Dock、直接 Goal 聊天与交互、文件树/内嵌编辑器、架构、差异、完整 Activity/轨迹与指标视图及其专属视觉回归。旧 Board SSE 视觉 benchmark 的显示目标也随该界面归档；服务端 SSE、指标生成、轨迹、文件、底层运行控制等不删除。新 Assistant 仍显示必要的请求预算、Worker 状态、候选提交和验收结果，这些不是旧指标仪表板。

完整可恢复基线：[dev@f3fa0b21](https://github.com/ccasJay/LazyGoal/commit/f3fa0b215e4e79b707449b27edc02202604f248d)（包含 #140 及后续两笔修复）。源码保留在 Git，不复制另一份 legacy 源码。需要复核旧版时，从仓库根运行：

```sh
git worktree add --detach ../LazyGoal-workbench-baseline f3fa0b215e4e79b707449b27edc02202604f248d
```

在独立目录按原提交说明构建。使用独立 `LAZYGOAL_HOME`；要查看旧记录先关闭相关宿主，再用备份数据副本。切换前请先在旧版本停妥旧 Goal，并保存尚未写盘的编辑器草稿；Git 基线不是旧窗口内存草稿的备份。本轮不改写旧检查点，不自动迁移或接管已有旧 Goal；恢复旧入口不等于能让两个宿主同时写同一份状态。

本轮产品方向已授权切换默认 UI；原生 macOS 完整验收及 TODO 10/12 的旧角色、路由、存储迁移仍是未完成项。保留约束不变。


本轮候选在 Dot Linux：生产 Board 构建后，Chromium 接正常 Desktop HTTP 服务、临时 Git 项目与本机脚本模型。点开两个目录、Settings、按环境保存草稿、显式选模后提交真实委派；一次请求耗尽预算，从 UI 拒绝，切换往返仍可看到拒绝且另一环境保留草稿。另在第三个环境通过真实登记请求创建项目、添加两个目录、换主目录、取消及确认移除非主目录，保留另两个项目与仓库文件。原 Git 分支与工作目录不变；1150×780 和 650×760 观察无横向溢出。原生 macOS 窗口与系统目录选择器未运行，不能替代 TODO 11 的原生验收。


定向回归：Goal Board、Desktop Assistant、独立 Worker 与 Headless CLI 共 250/250 通过；WDIO Session 的确定性测试 43/43 通过；Goal Server 和 Board 类型检查、生产 Vite 构建、文档与依赖边界检查通过。未执行远端 CI。用同一 Dot Node 与依赖对照精确基线和候选，契约生成检查都报告完全相同的 19 个既有 validator 漂移；未改写生成物。项目记忆中已归档界面的 active 条目标记待复核，当前和基线的 `memory:check` 同样先报原先已缺失的 `apps/goal-board/e2e/board.test.mjs`，不扩大本轮修改。


## 候选验收闭环复验

新增检查授权、当前证据与 Worker 汇报后，从生产 Board 在 Chromium 上通过真实 Desktop HTTP 入口提交合成版本文件任务。实现 Worker 发布版本 1，独立验收失败，Supervisor 按证据退回原 Worker，原 Worker 用新 Run 发布版本 2，另一独立验收 Run 记录通过，Supervisor 接受当前提交；页面展示逐项结果及公开汇报。执行器为真实独立子进程，模型响应与只读检查结果由 Linux 测试端口提供，不使用外部模型。原用户分支与工作区未变化；重新打开 sidecar 后独立测试确认验收状态与授权仍可查询。

HTTP 集成用例同时提供 macOS 原生只读检查版本（实际执行授权的 grep），在 Linux 跳过。仍须在正式 macOS 应用上验证用户授权检查、原生重连与恢复，以及真实模型的派工与返工。TODO 10–12 暂不勾选，旧调用者及底层历史保留。
